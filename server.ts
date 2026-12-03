import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import PDFDocument from 'pdfkit';
import { DEFAULT_PORTFOLIO } from './src/data/defaultPortfolio.ts';
import type { ContactMessage, PortfolioData } from './src/types/portfolio.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'portfolio.db');
const OWNER_EMAIL = 'rakesh45khs@gmail.com';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Ephemeral fallback signing key when SESSION_SECRET is not provided in environment
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS portfolio_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    draft_json TEXT NOT NULL,
    published_json TEXT NOT NULL,
    published_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS owner_auth (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    email TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0
  );
`);

const OLD_DEFAULT_PORTRAIT = '/src/assets/images/hero_rakesh_portrait_1796235873155.jpg';
const NEW_USER_PORTRAIT = '/assets/aistudio/WhatsApp_Image_2026-12-03_at_12.07.38_AM_f4bde789.jpeg';

const existingState = db.prepare('SELECT id, draft_json, published_json FROM portfolio_state WHERE id = 1').get() as
  | { id: number; draft_json: string; published_json: string }
  | undefined;
if (!existingState) {
  const initialJson = JSON.stringify(DEFAULT_PORTFOLIO);
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO portfolio_state (id, draft_json, published_json, published_at, updated_at) VALUES (1, ?, ?, ?, ?)',
  ).run(initialJson, initialJson, now, now);
} else {
  const draftParsed = JSON.parse(existingState.draft_json) as PortfolioData;
  const pubParsed = JSON.parse(existingState.published_json) as PortfolioData;
  let changed = false;
  if (draftParsed.profile?.profilePhotoUrl === OLD_DEFAULT_PORTRAIT) {
    draftParsed.profile.profilePhotoUrl = NEW_USER_PORTRAIT;
    changed = true;
  }
  if (pubParsed.profile?.profilePhotoUrl === OLD_DEFAULT_PORTRAIT) {
    pubParsed.profile.profilePhotoUrl = NEW_USER_PORTRAIT;
    changed = true;
  }
  if (draftParsed.theme?.presetId === 'crimson-emerald') {
    draftParsed.theme = { ...DEFAULT_PORTFOLIO.theme };
    changed = true;
  }
  if (pubParsed.theme?.presetId === 'crimson-emerald') {
    pubParsed.theme = { ...DEFAULT_PORTFOLIO.theme };
    changed = true;
  }
  if (changed) {
    db.prepare('UPDATE portfolio_state SET draft_json = ?, published_json = ? WHERE id = 1').run(
      JSON.stringify(draftParsed),
      JSON.stringify(pubParsed),
    );
  }
}

// Security Helpers
function getEnvPasscode(): string {
  return (process.env.OWNER_ADMIN_PASSCODE || '').trim();
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyScryptPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function signSessionToken(email: string): string {
  const payload = {
    email,
    role: 'owner',
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 24, // 24 hours
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifySessionToken(token: string): { valid: boolean; email?: string } {
  if (!token || typeof token !== 'string') return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      email?: string;
      role?: string;
      exp?: number;
    };
    if (parsed.role !== 'owner' || parsed.email !== OWNER_EMAIL || !parsed.exp || parsed.exp < Date.now()) {
      return { valid: false };
    }
    return { valid: true, email: parsed.email };
  } catch {
    return { valid: false };
  }
}

// In-memory rate limiter for auth endpoints
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    authAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 12) return false;
  entry.count += 1;
  return true;
}

function extractBearerToken(req: express.Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function requireOwnerAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (!verified.valid) {
    res.status(401).json({ error: 'Unauthorized. Valid owner authentication is required.' });
    return;
  }
  next();
}

// Safe URL sanitization (blocks javascript:, data:, vbscript:, etc.)
function sanitizeUrl(value: unknown, allowRelative = true): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (
    allowRelative &&
    (trimmed.startsWith('/api/files/') ||
      trimmed.startsWith('/api/resume/') ||
      trimmed.startsWith('/src/assets/') ||
      trimmed.startsWith('/assets/'))
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

function sanitizePortfolioData(input: unknown): PortfolioData {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<PortfolioData>;
  const def = DEFAULT_PORTFOLIO;
  const rawProfile = (raw.profile && typeof raw.profile === 'object' ? raw.profile : {}) as Partial<PortfolioData['profile']>;

  const areasOfInterest = Array.isArray(rawProfile.areasOfInterest)
    ? rawProfile.areasOfInterest
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim().slice(0, 60))
        .slice(0, 15)
    : def.profile.areasOfInterest;

  const validSkillCategories = new Set(['Technical', 'Cloud & Data', 'Development', 'Soft Skills']);
  const skills = Array.isArray(raw.skills)
    ? raw.skills
        .filter((s) => s && typeof s === 'object')
        .slice(0, 40)
        .map((s, idx) => ({
          id: sanitizeText(s.id, 64, `skill-${idx}`),
          name: sanitizeText(s.name, 80, 'Skill'),
          category: validSkillCategories.has(String(s.category))
            ? (s.category as PortfolioData['skills'][number]['category'])
            : 'Technical',
          focusNote: sanitizeText(s.focusNote, 240, ''),
          iconKey: sanitizeText(s.iconKey, 32, 'code'),
        }))
    : def.skills;

  const projects = Array.isArray(raw.projects)
    ? raw.projects
        .filter((p) => p && typeof p === 'object')
        .slice(0, 30)
        .map((p, idx) => ({
          id: sanitizeText(p.id, 64, `proj-${idx}`),
          title: sanitizeText(p.title, 120, 'Untitled Project'),
          summary: sanitizeText(p.summary, 280, ''),
          description: sanitizeText(p.description, 2500, ''),
          imageUrl: sanitizeUrl(p.imageUrl, true),
          technologies: Array.isArray(p.technologies)
            ? p.technologies
                .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
                .map((t) => t.trim().slice(0, 40))
                .slice(0, 12)
            : [],
          githubUrl: sanitizeUrl(p.githubUrl, false),
          liveUrl: sanitizeUrl(p.liveUrl, false),
          isPlaceholder: Boolean(p.isPlaceholder),
          category: sanitizeText(p.category, 60, 'Engineering'),
          order: typeof p.order === 'number' && Number.isFinite(p.order) ? p.order : idx,
        }))
        .sort((a, b) => a.order - b.order)
    : def.projects;

  const education = Array.isArray(raw.education)
    ? raw.education
        .filter((e) => e && typeof e === 'object')
        .slice(0, 15)
        .map((e, idx) => ({
          id: sanitizeText(e.id, 64, `edu-${idx}`),
          institution: sanitizeText(e.institution, 160, ''),
          degree: sanitizeText(e.degree, 160, ''),
          field: sanitizeText(e.field, 160, ''),
          specialization: sanitizeText(e.specialization, 180, ''),
          timeframe: sanitizeText(e.timeframe, 100, ''),
          location: sanitizeText(e.location, 120, ''),
          highlights: sanitizeText(e.highlights, 600, ''),
        }))
    : def.education;

  const certificates = Array.isArray(raw.certificates)
    ? raw.certificates
        .filter((c) => c && typeof c === 'object')
        .slice(0, 40)
        .map((c, idx) => ({
          id: sanitizeText(c.id, 64, `cert-${idx}`),
          title: sanitizeText(c.title, 160, 'Certificate'),
          issuer: sanitizeText(c.issuer, 140, ''),
          issueDate: sanitizeText(c.issueDate, 60, ''),
          verificationUrl: sanitizeUrl(c.verificationUrl, false),
          fileUrl: sanitizeUrl(c.fileUrl, true),
          fileType: c.fileType === 'pdf' ? ('pdf' as const) : ('image' as const),
        }))
    : def.certificates;

  const rawTheme = (raw.theme && typeof raw.theme === 'object' ? raw.theme : {}) as Partial<PortfolioData['theme']>;
  const rawVis = (raw.visibility && typeof raw.visibility === 'object' ? raw.visibility : {}) as Partial<PortfolioData['visibility']>;

  return {
    profile: {
      name: sanitizeText(rawProfile.name, 100, def.profile.name),
      heroGreeting: sanitizeText(rawProfile.heroGreeting, 140, def.profile.heroGreeting),
      heroHeadline: sanitizeText(rawProfile.heroHeadline, 180, def.profile.heroHeadline),
      heroSubheadline: sanitizeText(rawProfile.heroSubheadline, 240, def.profile.heroSubheadline),
      professionalTitle: sanitizeText(rawProfile.professionalTitle, 220, def.profile.professionalTitle),
      location: sanitizeText(rawProfile.location, 120, def.profile.location),
      email: sanitizeText(rawProfile.email, 140, def.profile.email),
      phone: sanitizeText(rawProfile.phone, 40, def.profile.phone),
      showPhonePublic: Boolean(rawProfile.showPhonePublic),
      profilePhotoUrl: sanitizeUrl(rawProfile.profilePhotoUrl, true) || def.profile.profilePhotoUrl,
      aboutIntro: sanitizeText(rawProfile.aboutIntro, 1500, def.profile.aboutIntro),
      aboutJourney: sanitizeText(rawProfile.aboutJourney, 2000, def.profile.aboutJourney),
      careerObjective: sanitizeText(rawProfile.careerObjective, 1500, def.profile.careerObjective),
      careerGoal: sanitizeText(rawProfile.careerGoal, 1500, def.profile.careerGoal),
      areasOfInterest,
      githubUrl: sanitizeUrl(rawProfile.githubUrl, false),
      linkedinUrl: sanitizeUrl(rawProfile.linkedinUrl, false),
      twitterUrl: sanitizeUrl(rawProfile.twitterUrl, false),
      websiteUrl: sanitizeUrl(rawProfile.websiteUrl, false),
      resumeUrl: sanitizeUrl(rawProfile.resumeUrl, true) || '/api/resume/preview',
      resumeFilename: sanitizeText(rawProfile.resumeFilename, 140, 'Rakesh_DK_Resume.pdf'),
      resumeUpdatedAt: sanitizeText(rawProfile.resumeUpdatedAt, 40, new Date().toISOString().slice(0, 10)),
      isCustomResumeUploaded: Boolean(rawProfile.isCustomResumeUploaded),
    },
    skills,
    projects,
    education,
    certificates,
    theme: {
      presetId: sanitizeText(rawTheme.presetId, 50, def.theme.presetId),
      primaryColor: sanitizeHexColor(rawTheme.primaryColor, def.theme.primaryColor),
      secondaryColor: sanitizeHexColor(rawTheme.secondaryColor, def.theme.secondaryColor),
      pinkTintColor: sanitizeHexColor(rawTheme.pinkTintColor, def.theme.pinkTintColor),
    },
    visibility: {
      about: rawVis.about !== undefined ? Boolean(rawVis.about) : true,
      skills: rawVis.skills !== undefined ? Boolean(rawVis.skills) : true,
      projects: rawVis.projects !== undefined ? Boolean(rawVis.projects) : true,
      education: rawVis.education !== undefined ? Boolean(rawVis.education) : true,
      certificates: rawVis.certificates !== undefined ? Boolean(rawVis.certificates) : true,
      resume: rawVis.resume !== undefined ? Boolean(rawVis.resume) : true,
      contact: rawVis.contact !== undefined ? Boolean(rawVis.contact) : true,
    },
    updatedAt: new Date().toISOString(),
  };
}

function getPortfolioRow(): { draft: PortfolioData; published: PortfolioData; publishedAt: string; updatedAt: string } {
  const row = db
    .prepare('SELECT draft_json, published_json, published_at, updated_at FROM portfolio_state WHERE id = 1')
    .get() as { draft_json: string; published_json: string; published_at: string; updated_at: string };
  return {
    draft: JSON.parse(row.draft_json) as PortfolioData,
    published: JSON.parse(row.published_json) as PortfolioData,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  };
}

function redactForPublic(data: PortfolioData): PortfolioData {
  return {
    ...data,
    profile: {
      ...data.profile,
      phone: data.profile.showPhonePublic ? data.profile.phone : '',
    },
  };
}

// Magic byte inspection for uploaded files (blocks disguised SVG/HTML/JS)
function detectSafeFileType(buffer: Buffer): { ext: string; mime: string } | null {
  if (buffer.length < 12) return null;
  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  // PNG
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { ext: '.png', mime: 'image/png' };
  }
  // WebP (RIFF....WEBP)
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  // PDF (%PDF-)
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { ext: '.pdf', mime: 'application/pdf' };
  }
  return null;
}

function buildGeneratedResumePdf(portfolio: PortfolioData, res: express.Response, asDownload: boolean): void {
  const p = portfolio.profile;
  const doc = new PDFDocument({ size: 'A4', margin: 48 });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const filename = (p.resumeFilename || 'Rakesh_DK_Resume.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Disposition', `${asDownload ? 'attachment' : 'inline'}; filename="${filename}"`);
  doc.pipe(res);

  // Header
  doc.font('Helvetica-Bold').fontSize(22).fillColor('#18181B').text(p.name);
  doc.moveDown(0.2);
  doc.font('Helvetica').fontSize(10.5).fillColor('#E11D48').text(p.professionalTitle);
  doc.moveDown(0.3);

  const contactParts = [p.location, p.email];
  if (p.showPhonePublic && p.phone) contactParts.push(p.phone);
  if (p.githubUrl) contactParts.push(p.githubUrl);
  if (p.linkedinUrl) contactParts.push(p.linkedinUrl);

  doc.font('Helvetica').fontSize(9.5).fillColor('#52525B').text(contactParts.filter(Boolean).join('  |  '));
  doc.moveDown(0.6);
  doc.moveTo(48, doc.y).lineTo(547, doc.y).lineWidth(1).strokeColor('#E4E4E7').stroke();
  doc.moveDown(0.8);

  const sectionHeading = (title: string) => {
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#E11D48').text(title.toUpperCase());
    doc.moveDown(0.25);
  };

  // Career Objective
  sectionHeading('Career Objective');
  doc.font('Helvetica').fontSize(10).fillColor('#27272A').text(p.careerObjective, { lineGap: 3 });
  doc.moveDown(0.7);

  // Education
  if (portfolio.education.length > 0) {
    sectionHeading('Education');
    for (const edu of portfolio.education) {
      doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#18181B').text(`${edu.degree} — ${edu.field}`);
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#059669')
        .text(`${edu.institution}  |  ${edu.specialization}  |  ${edu.timeframe}`);
      if (edu.highlights) {
        doc.moveDown(0.15);
        doc.font('Helvetica').fontSize(9.5).fillColor('#3F3F46').text(edu.highlights, { lineGap: 2 });
      }
      doc.moveDown(0.45);
    }
    doc.moveDown(0.3);
  }

  // Skills
  const techSkills = portfolio.skills.filter((s) => s.category !== 'Soft Skills');
  const softSkills = portfolio.skills.filter((s) => s.category === 'Soft Skills');

  sectionHeading('Skills & Interests');
  if (techSkills.length > 0) {
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#18181B')
      .text('Technical Skills: ', { continued: true })
      .font('Helvetica')
      .fillColor('#3F3F46')
      .text(techSkills.map((s) => s.name).join(', '));
    doc.moveDown(0.25);
  }
  if (p.areasOfInterest.length > 0) {
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#18181B')
      .text('Areas of Interest: ', { continued: true })
      .font('Helvetica')
      .fillColor('#3F3F46')
      .text(p.areasOfInterest.join(', '));
    doc.moveDown(0.25);
  }
  if (softSkills.length > 0) {
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#18181B')
      .text('Soft Skills: ', { continued: true })
      .font('Helvetica')
      .fillColor('#3F3F46')
      .text(softSkills.map((s) => s.name).join(', '));
    doc.moveDown(0.5);
  }

  // Real (non-placeholder) Projects
  const realProjects = portfolio.projects.filter((proj) => !proj.isPlaceholder);
  if (realProjects.length > 0) {
    doc.moveDown(0.2);
    sectionHeading('Projects');
    for (const proj of realProjects) {
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#18181B').text(proj.title);
      if (proj.technologies.length > 0) {
        doc.font('Helvetica').fontSize(8.5).fillColor('#059669').text(proj.technologies.join(' · '));
      }
      doc.font('Helvetica').fontSize(9.5).fillColor('#3F3F46').text(proj.summary || proj.description, { lineGap: 2 });
      doc.moveDown(0.4);
    }
  }

  // Certificates
  if (portfolio.certificates.length > 0) {
    doc.moveDown(0.2);
    sectionHeading('Certifications');
    for (const cert of portfolio.certificates) {
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#18181B')
        .text(`${cert.title}`, { continued: true })
        .font('Helvetica')
        .fillColor('#52525B')
        .text(` — ${cert.issuer}${cert.issueDate ? ` (${cert.issueDate})` : ''}`);
      doc.moveDown(0.2);
    }
  }

  // Career Goal
  doc.moveDown(0.3);
  sectionHeading('Career Goal');
  doc.font('Helvetica').fontSize(9.5).fillColor('#3F3F46').text(p.careerGoal, { lineGap: 2 });

  doc.end();
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// ========================
// PUBLIC API ROUTES
// ========================

app.get('/api/portfolio', (_req, res) => {
  const { published } = getPortfolioRow();
  res.json(redactForPublic(published));
});

app.get('/api/files/:filename', (req, res) => {
  const filename = req.params.filename;
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const ext = path.extname(resolved).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.pdf': 'application/pdf',
  };
  const contentType = mimeMap[ext];
  if (!contentType) {
    res.status(403).json({ error: 'Unsupported file type.' });
    return;
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  if (req.query.download === '1') {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  }
  fs.createReadStream(resolved).pipe(res);
});

app.get('/api/resume/:mode', (req, res) => {
  const mode = req.params.mode;
  if (mode !== 'download' && mode !== 'preview') {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  const asDownload = mode === 'download';
  const { published } = getPortfolioRow();
  const publicPortfolio = redactForPublic(published);

  if (
    publicPortfolio.profile.isCustomResumeUploaded &&
    publicPortfolio.profile.resumeUrl.startsWith('/api/files/')
  ) {
    const filePart = publicPortfolio.profile.resumeUrl.replace('/api/files/', '').split('?')[0];
    if (/^[a-zA-Z0-9._-]+$/.test(filePart)) {
      const resolved = path.resolve(UPLOADS_DIR, filePart);
      if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
        const cleanName = (publicPortfolio.profile.resumeFilename || 'Rakesh_DK_Resume.pdf').replace(
          /[^a-zA-Z0-9._-]/g,
          '_',
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', `${asDownload ? 'attachment' : 'inline'}; filename="${cleanName}"`);
        fs.createReadStream(resolved).pipe(res);
        return;
      }
    }
  }

  buildGeneratedResumePdf(publicPortfolio, res, asDownload);
});

app.post('/api/contact', (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  // Honeypot check
  if (typeof body.company === 'string' && body.company.trim().length > 0) {
    res.status(200).json({ ok: true, message: 'Thank you for your message.' });
    return;
  }

  const name = sanitizeText(body.name, 100);
  const email = sanitizeText(body.email, 140);
  const subject = sanitizeText(body.subject, 160);
  const message = sanitizeText(body.message, 3000);

  if (name.length < 2) {
    res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (subject.length < 2) {
    res.status(400).json({ error: 'Please enter a subject.' });
    return;
  }
  if (message.length < 10) {
    res.status(400).json({ error: 'Please write a message of at least 10 characters.' });
    return;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO contact_messages (id, name, email, subject, message, created_at, is_read) VALUES (?, ?, ?, ?, ?, ?, 0)',
  ).run(id, name, email, subject, message, createdAt);

  res.status(201).json({
    ok: true,
    message: 'Your message has been received. Rakesh will respond via email soon.',
  });
});

// ========================
// OWNER AUTHENTICATION ROUTES
// ========================

app.get('/api/owner/auth-status', (req, res) => {
  const envPasscode = getEnvPasscode();
  const ownerRow = db.prepare('SELECT id FROM owner_auth WHERE id = 1').get();
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);

  res.json({
    authenticated: verified.valid,
    setupRequired: !envPasscode && !ownerRow,
    envManaged: Boolean(envPasscode),
    ownerEmail: OWNER_EMAIL,
  });
});

app.post('/api/owner/setup', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
    return;
  }

  if (getEnvPasscode()) {
    res.status(403).json({ error: 'Owner authentication is already configured via server secrets.' });
    return;
  }

  const existingOwner = db.prepare('SELECT id FROM owner_auth WHERE id = 1').get();
  if (existingOwner) {
    res.status(403).json({ error: 'Owner account has already been claimed. Please sign in.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  const { salt, hash } = hashPassword(password);
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO owner_auth (id, email, password_salt, password_hash, created_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)',
  ).run(OWNER_EMAIL, salt, hash, now, now);

  const token = signSessionToken(OWNER_EMAIL);
  res.status(201).json({ token, ownerEmail: OWNER_EMAIL });
});

app.post('/api/owner/login', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) {
    res.status(400).json({ error: 'Password is required.' });
    return;
  }

  const envPasscode = getEnvPasscode();
  if (envPasscode) {
    if (!timingSafeCompareStrings(password, envPasscode)) {
      res.status(401).json({ error: 'Invalid owner credentials.' });
      return;
    }
    const token = signSessionToken(OWNER_EMAIL);
    res.json({ token, ownerEmail: OWNER_EMAIL });
    return;
  }

  const ownerRow = db
    .prepare('SELECT email, password_salt, password_hash FROM owner_auth WHERE id = 1')
    .get() as { email: string; password_salt: string; password_hash: string } | undefined;

  if (!ownerRow) {
    res.status(400).json({ error: 'Owner account has not been set up yet.' });
    return;
  }

  if (!verifyScryptPassword(password, ownerRow.password_salt, ownerRow.password_hash)) {
    res.status(401).json({ error: 'Invalid owner credentials.' });
    return;
  }

  const token = signSessionToken(OWNER_EMAIL);
  res.json({ token, ownerEmail: OWNER_EMAIL });
});

app.post('/api/owner/change-password', requireOwnerAuth, (req, res) => {
  if (getEnvPasscode()) {
    res.status(400).json({ error: 'Password is managed by OWNER_ADMIN_PASSCODE environment secret.' });
    return;
  }
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
    return;
  }

  const ownerRow = db
    .prepare('SELECT password_salt, password_hash FROM owner_auth WHERE id = 1')
    .get() as { password_salt: string; password_hash: string } | undefined;

  if (!ownerRow || !verifyScryptPassword(currentPassword, ownerRow.password_salt, ownerRow.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const { salt, hash } = hashPassword(newPassword);
  db.prepare('UPDATE owner_auth SET password_salt = ?, password_hash = ?, updated_at = ? WHERE id = 1').run(
    salt,
    hash,
    new Date().toISOString(),
  );
  res.json({ ok: true });
});

// ========================
// PROTECTED OWNER MANAGEMENT ROUTES
// ========================

app.get('/api/owner/portfolio', requireOwnerAuth, (_req, res) => {
  const { draft, published, publishedAt } = getPortfolioRow();
  const hasUnpublishedChanges = JSON.stringify({ ...draft, updatedAt: '' }) !== JSON.stringify({ ...published, updatedAt: '' });
  res.json({
    draft,
    published,
    hasUnpublishedChanges,
    publishedAt,
  });
});

app.put('/api/owner/draft', requireOwnerAuth, (req, res) => {
  const sanitized = sanitizePortfolioData(req.body);
  const now = new Date().toISOString();
  sanitized.updatedAt = now;

  db.prepare('UPDATE portfolio_state SET draft_json = ?, updated_at = ? WHERE id = 1').run(
    JSON.stringify(sanitized),
    now,
  );

  const { published, publishedAt } = getPortfolioRow();
  const hasUnpublishedChanges =
    JSON.stringify({ ...sanitized, updatedAt: '' }) !== JSON.stringify({ ...published, updatedAt: '' });

  res.json({
    draft: sanitized,
    published,
    hasUnpublishedChanges,
    publishedAt,
  });
});

app.post('/api/owner/publish', requireOwnerAuth, (req, res) => {
  const { draft } = getPortfolioRow();
  const payload = req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0 ? sanitizePortfolioData(req.body) : draft;
  const now = new Date().toISOString();
  payload.updatedAt = now;
  const json = JSON.stringify(payload);

  db.prepare('UPDATE portfolio_state SET draft_json = ?, published_json = ?, published_at = ?, updated_at = ? WHERE id = 1').run(
    json,
    json,
    now,
    now,
  );

  res.json({
    draft: payload,
    published: payload,
    hasUnpublishedChanges: false,
    publishedAt: now,
  });
});

app.post('/api/owner/discard-draft', requireOwnerAuth, (_req, res) => {
  const { published, publishedAt } = getPortfolioRow();
  const now = new Date().toISOString();
  db.prepare('UPDATE portfolio_state SET draft_json = ?, updated_at = ? WHERE id = 1').run(
    JSON.stringify(published),
    now,
  );
  res.json({
    draft: published,
    published,
    hasUnpublishedChanges: false,
    publishedAt,
  });
});

app.post('/api/owner/upload', requireOwnerAuth, upload.single('file'), (req, res) => {
  if (!req.file || !req.file.buffer) {
    res.status(400).json({ error: 'No file provided.' });
    return;
  }
  const detected = detectSafeFileType(req.file.buffer);
  if (!detected) {
    res.status(400).json({ error: 'Only JPEG, PNG, WebP images and PDF documents are allowed.' });
    return;
  }

  const kind = typeof req.body?.kind === 'string' ? req.body.kind : 'asset';
  if (kind === 'resume' && detected.mime !== 'application/pdf') {
    res.status(400).json({ error: 'Resume uploads must be a valid PDF document.' });
    return;
  }
  if ((kind === 'avatar' || kind === 'project') && detected.mime === 'application/pdf') {
    res.status(400).json({ error: 'Image slots accept JPEG, PNG, or WebP images only.' });
    return;
  }

  const safeFilename = `${kind.replace(/[^a-zA-Z0-9_-]/g, '')}-${crypto.randomUUID()}${detected.ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination.' });
    return;
  }

  fs.writeFileSync(targetPath, req.file.buffer);
  res.status(201).json({
    url: `/api/files/${safeFilename}`,
    filename: req.file.originalname.slice(0, 120),
    mime: detected.mime,
    fileType: detected.mime === 'application/pdf' ? 'pdf' : 'image',
  });
});

app.get('/api/owner/messages', requireOwnerAuth, (_req, res) => {
  const rows = db
    .prepare('SELECT id, name, email, subject, message, created_at, is_read FROM contact_messages ORDER BY created_at DESC LIMIT 200')
    .all() as Array<{
    id: string;
    name: string;
    email: string;
    subject: string;
    message: string;
    created_at: string;
    is_read: number;
  }>;

  const formatted: ContactMessage[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    subject: r.subject,
    message: r.message,
    createdAt: r.created_at,
    isRead: Boolean(r.is_read),
  }));
  res.json(formatted);
});

app.patch('/api/owner/messages/:id', requireOwnerAuth, (req, res) => {
  const id = req.params.id;
  const isRead = req.body?.isRead ? 1 : 0;
  db.prepare('UPDATE contact_messages SET is_read = ? WHERE id = ?').run(isRead, id);
  res.json({ ok: true });
});

app.delete('/api/owner/messages/:id', requireOwnerAuth, (req, res) => {
  const id = req.params.id;
  db.prepare('DELETE FROM contact_messages WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ========================
// VITE / STATIC SPA SERVING
// ========================

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Portfolio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

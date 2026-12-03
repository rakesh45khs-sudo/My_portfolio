import { ArrowDownRight, Download, Github, Globe, Linkedin, Mail, MapPin, Send } from 'lucide-react';
import { motion } from 'motion/react';
import React, { useState } from 'react';
import type { PortfolioProfile, ThemeSettings } from '../types/portfolio';
import { isSafeLink } from '../utils/url';
import { Hero3DScene } from './Hero3DScene';

interface HeroSectionProps {
  profile: PortfolioProfile;
  theme: ThemeSettings;
  showProjects: boolean;
  showResume: boolean;
  showContact: boolean;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  profile,
  theme,
  showProjects,
  showResume,
  showContact,
}) => {
  const [imgError, setImgError] = useState(false);
  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0, glowX: 50, glowY: 50 });

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePortraitMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    setCardTilt({
      rx: -(ny - 0.5) * 14,
      ry: (nx - 0.5) * 14,
      glowX: nx * 100,
      glowY: ny * 100,
    });
  };

  return (
    <section
      id="home"
      className="relative overflow-hidden pt-12 pb-16 sm:pt-20 sm:pb-24 bg-white dark:bg-[#050507]"
    >
      {/* Ambient Color Glows */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -top-32 -right-24 h-[520px] w-[520px] rounded-full opacity-55 dark:opacity-30 blur-3xl"
          style={{
            background: `radial-gradient(circle, var(--accent-tint) 0%, ${theme.primaryColor}33 55%, transparent 100%)`,
          }}
        />
        <div
          className="absolute top-1/2 -left-32 h-[440px] w-[440px] rounded-full opacity-45 dark:opacity-25 blur-3xl"
          style={{
            background: `radial-gradient(circle, ${theme.secondaryColor}30 0%, var(--accent-tint) 60%, transparent 100%)`,
          }}
        />
      </div>

      {/* Interactive 3D WebGL Sculpture Layer */}
      <Hero3DScene primaryColor={theme.primaryColor} secondaryColor={theme.secondaryColor} />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Typographic Hierarchy */}
          <div className="lg:col-span-7 space-y-6">
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="font-mono text-xs sm:text-sm font-medium tracking-[0.18em] uppercase"
              style={{ color: 'var(--accent-primary)' }}
            >
              {profile.heroGreeting}
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08 }}
              className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08] text-zinc-950 dark:text-white text-balance"
            >
              <span
                className="animated-gradient-text bg-clip-text text-transparent"
                style={{
                  backgroundImage: `linear-gradient(120deg, ${theme.primaryColor} 0%, ${theme.secondaryColor} 50%, ${theme.primaryColor} 100%)`,
                }}
              >
                {profile.heroHeadline}
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.16 }}
              className="text-base sm:text-lg text-zinc-700 dark:text-zinc-300 max-w-2xl leading-relaxed"
            >
              {profile.heroSubheadline}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.22 }}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-600 dark:text-zinc-400"
            >
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                {profile.location}
              </span>
              <span aria-hidden="true">·</span>
              <span>{profile.professionalTitle}</span>
            </motion.div>

            {/* Primary & Secondary Action Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.28 }}
              className="flex flex-wrap items-center gap-3 pt-2"
            >
              {showProjects && (
                <button
                  type="button"
                  onClick={() => scrollTo('projects')}
                  className="inline-flex items-center gap-2 min-h-[44px] px-6 py-3 rounded-xl text-sm font-semibold text-white shadow-sm transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    background: `linear-gradient(135deg, ${theme.primaryColor} 0%, ${theme.secondaryColor} 140%)`,
                  }}
                >
                  View My Projects
                  <ArrowDownRight className="h-4 w-4" />
                </button>
              )}

              {showResume && (
                <a
                  href="/api/resume/download"
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-3 rounded-xl text-sm font-semibold border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 text-zinc-900 dark:text-zinc-100 hover:border-zinc-400 dark:hover:border-zinc-700 transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <Download className="h-4 w-4" style={{ color: 'var(--accent-secondary)' }} />
                  Download Resume
                </a>
              )}

              {showContact && (
                <button
                  type="button"
                  onClick={() => scrollTo('contact')}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-3 rounded-xl text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <Send className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  Contact Me
                </button>
              )}
            </motion.div>

            {/* Social Links Row */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.35 }}
              className="flex items-center gap-3 pt-2"
            >
              <a
                href={`mailto:${profile.email}`}
                aria-label="Send email to Rakesh D K"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 text-zinc-700 dark:text-zinc-300 hover:-translate-y-0.5 transition-transform"
              >
                <Mail className="h-4 w-4" />
              </a>
              {isSafeLink(profile.githubUrl) && (
                <a
                  href={profile.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="GitHub profile"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 text-zinc-700 dark:text-zinc-300 hover:-translate-y-0.5 transition-transform"
                >
                  <Github className="h-4 w-4" />
                </a>
              )}
              {isSafeLink(profile.linkedinUrl) && (
                <a
                  href={profile.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn profile"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 text-zinc-700 dark:text-zinc-300 hover:-translate-y-0.5 transition-transform"
                >
                  <Linkedin className="h-4 w-4" />
                </a>
              )}
              {isSafeLink(profile.websiteUrl) && (
                <a
                  href={profile.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Personal website"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 text-zinc-700 dark:text-zinc-300 hover:-translate-y-0.5 transition-transform"
                >
                  <Globe className="h-4 w-4" />
                </a>
              )}
            </motion.div>
          </div>

          {/* Right Column: Studio Editorial 3D Portrait Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex justify-center lg:justify-end"
          >
            <motion.div
              animate={{ y: [0, -7, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              onMouseMove={handlePortraitMove}
              onMouseLeave={() => setCardTilt({ rx: 0, ry: 0, glowX: 50, glowY: 50 })}
              style={{
                transform: `perspective(1100px) rotateX(${cardTilt.rx}deg) rotateY(${cardTilt.ry}deg)`,
                transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                transformStyle: 'preserve-3d',
              }}
              className="relative w-full max-w-[300px] sm:max-w-[340px] aspect-[4/5] cursor-pointer"
            >
              {/* Deep Backlight Halo */}
              <motion.div
                aria-hidden="true"
                animate={{ opacity: [0.45, 0.75, 0.45], scale: [0.97, 1.03, 0.97] }}
                transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute -inset-6 rounded-[2.5rem] blur-3xl"
                style={{
                  background: `radial-gradient(circle at 30% 20%, ${theme.primaryColor}66, transparent 60%), radial-gradient(circle at 80% 85%, ${theme.secondaryColor}66, transparent 60%)`,
                }}
              />

              {/* Offset Floating Accent Frame Behind Card */}
              <div
                aria-hidden="true"
                className="absolute inset-0 translate-x-3 translate-y-3 rounded-[1.75rem] border border-zinc-200 dark:border-zinc-800/90 bg-zinc-100/50 dark:bg-zinc-900/40"
                style={{ transform: 'translateZ(-16px)' }}
              />

              {/* Sleek Metallic Studio Bezel */}
              <div
                className="relative h-full w-full rounded-[1.75rem] p-[2px] shadow-2xl"
                style={{
                  background: `linear-gradient(145deg, ${theme.primaryColor} 0%, rgba(255,255,255,0.22) 48%, ${theme.secondaryColor} 100%)`,
                  transform: 'translateZ(18px)',
                }}
              >
                <div className="relative h-full w-full overflow-hidden rounded-[calc(1.75rem-2px)] bg-zinc-950">
                  {!imgError && isSafeLink(profile.profilePhotoUrl) ? (
                    <motion.img
                      key={profile.profilePhotoUrl}
                      initial={{ scale: 1.05, opacity: 0.85 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.6 }}
                      src={profile.profilePhotoUrl}
                      alt={`${profile.name} portrait`}
                      referrerPolicy="no-referrer"
                      onError={() => setImgError(true)}
                      className="h-full w-full object-cover object-top brightness-[0.96] contrast-[1.06] saturate-[0.9] transition-transform duration-500 hover:scale-[1.04]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-950 to-emerald-950/40 p-6 text-center">
                      <span className="font-display text-5xl font-bold" style={{ color: 'var(--accent-primary)' }}>
                        RDK
                      </span>
                      <span className="mt-2 text-sm font-medium text-zinc-400">
                        {profile.name}
                      </span>
                    </div>
                  )}

                  {/* Measured Studio Vignette & Bottom Scrim so portrait blends seamlessly into dark theme */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/25"
                  />

                  {/* Dynamic Cursor Specular Sheen */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-35 mix-blend-soft-light transition-opacity duration-300"
                    style={{
                      background: `radial-gradient(circle at ${cardTilt.glowX}% ${cardTilt.glowY}%, rgba(255,255,255,0.65), transparent 55%)`,
                    }}
                  />

                  {/* Clean Integrated Editorial Nameplate inside Scrim */}
                  <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                    <p className="font-display text-lg font-bold text-white leading-tight">
                      {profile.name}
                    </p>
                    <p className="mt-1 text-xs text-zinc-300">
                      B.Tech CSE (AI & ML) · REVA University
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>

        {/* Full-Width Verified Academic & Technical Snapshot Strip */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.35 }}
          className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-8"
        >
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Institution</p>
            <p className="mt-1 font-display text-base font-semibold text-zinc-950 dark:text-white">
              REVA University, Bengaluru
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Degree & Branch</p>
            <p className="mt-1 font-display text-base font-semibold text-zinc-950 dark:text-white">
              B.Tech CSE · AI & ML
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Academic Standing</p>
            <p className="mt-1 font-display text-base font-semibold text-zinc-950 dark:text-white">
              2nd Year Undergraduate
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Core Focus</p>
            <p className="mt-1 font-display text-base font-semibold text-zinc-950 dark:text-white">
              Python · SQL · Cloud · AI
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

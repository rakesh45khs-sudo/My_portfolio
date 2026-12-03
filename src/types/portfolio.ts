export type SkillCategory = 'Technical' | 'Cloud & Data' | 'Development' | 'Soft Skills';

export interface SkillItem {
  id: string;
  name: string;
  category: SkillCategory;
  focusNote: string;
  iconKey: string;
}

export interface ProjectItem {
  id: string;
  title: string;
  summary: string;
  description: string;
  imageUrl: string;
  technologies: string[];
  githubUrl: string;
  liveUrl: string;
  isPlaceholder: boolean;
  category: string;
  order: number;
}

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  field: string;
  specialization: string;
  timeframe: string;
  location: string;
  highlights: string;
}

export interface CertificateItem {
  id: string;
  title: string;
  issuer: string;
  issueDate: string;
  verificationUrl: string;
  fileUrl: string;
  fileType: 'image' | 'pdf';
}

export interface ThemeSettings {
  presetId: string;
  primaryColor: string;
  secondaryColor: string;
  pinkTintColor: string;
}

export interface SectionVisibility {
  about: boolean;
  skills: boolean;
  projects: boolean;
  education: boolean;
  certificates: boolean;
  resume: boolean;
  contact: boolean;
}

export interface PortfolioProfile {
  name: string;
  heroGreeting: string;
  heroHeadline: string;
  heroSubheadline: string;
  professionalTitle: string;
  location: string;
  email: string;
  phone: string;
  showPhonePublic: boolean;
  profilePhotoUrl: string;
  aboutIntro: string;
  aboutJourney: string;
  careerObjective: string;
  careerGoal: string;
  areasOfInterest: string[];
  githubUrl: string;
  linkedinUrl: string;
  twitterUrl: string;
  websiteUrl: string;
  resumeUrl: string;
  resumeFilename: string;
  resumeUpdatedAt: string;
  isCustomResumeUploaded: boolean;
}

export interface PortfolioData {
  profile: PortfolioProfile;
  skills: SkillItem[];
  projects: ProjectItem[];
  education: EducationItem[];
  certificates: CertificateItem[];
  theme: ThemeSettings;
  visibility: SectionVisibility;
  updatedAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
  isRead: boolean;
}

export interface OwnerAuthStatus {
  authenticated: boolean;
  setupRequired: boolean;
  envManaged: boolean;
  ownerEmail: string;
}

export interface OwnerPortfolioResponse {
  draft: PortfolioData;
  published: PortfolioData;
  hasUnpublishedChanges: boolean;
  publishedAt: string;
}

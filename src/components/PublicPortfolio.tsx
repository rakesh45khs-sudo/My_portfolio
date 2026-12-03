import React, { useEffect, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import type { PortfolioData } from '../types/portfolio';
import { AboutSection } from './AboutSection';
import { CertificatesSection } from './CertificatesSection';
import { ContactSection } from './ContactSection';
import { EducationSection } from './EducationSection';
import { Footer } from './Footer';
import { HeroDotsSection } from './HeroDotsSection';
import { Navbar } from './Navbar';
import { ProjectsSection } from './ProjectsSection';
import { ResumeSection } from './ResumeSection';
import { SkillsSection } from './SkillsSection';

interface PublicPortfolioProps {
  portfolio: PortfolioData;
  hasBackendApi?: boolean;
  isPreviewBanner?: boolean;
  isAuthenticatedOwner?: boolean;
  onOpenOwner?: () => void;
}

export const PublicPortfolio: React.FC<PublicPortfolioProps> = ({
  portfolio,
  hasBackendApi = true,
  isPreviewBanner = false,
  isAuthenticatedOwner = false,
  onOpenOwner,
}) => {
  const { applyBrandTheme } = useTheme();
  const [activeSection, setActiveSection] = useState('home');

  useEffect(() => {
    applyBrandTheme(portfolio.theme);
  }, [portfolio.theme, applyBrandTheme]);

  useEffect(() => {
    const sectionIds = ['home', 'about', 'skills', 'projects', 'education', 'certificates', 'resume', 'contact'];
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: '-30% 0px -55% 0px', threshold: 0.01 },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [portfolio.visibility]);

  const { visibility } = portfolio;

  return (
    <div className="min-h-screen bg-white dark:bg-[#050507] text-zinc-900 dark:text-zinc-100">
      {isPreviewBanner && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-900 px-4 py-2 text-center text-xs font-semibold text-amber-900 dark:text-amber-200">
          Draft Preview Mode — Changes shown here are not live until you click Save & Publish.
        </div>
      )}

      <Navbar brandName={portfolio.profile.name} visibility={visibility} activeSection={activeSection} />

      <main>
        <HeroDotsSection />

        {visibility.about && <AboutSection profile={portfolio.profile} />}
        {visibility.skills && <SkillsSection skills={portfolio.skills} />}
        {visibility.projects && <ProjectsSection projects={portfolio.projects} />}
        {visibility.education && <EducationSection education={portfolio.education} />}
        {visibility.certificates && <CertificatesSection certificates={portfolio.certificates} />}
        {visibility.resume && <ResumeSection portfolio={portfolio} hasBackendApi={hasBackendApi} />}
        {visibility.contact && <ContactSection profile={portfolio.profile} hasBackendApi={hasBackendApi} />}
      </main>

      <Footer
        name={portfolio.profile.name}
        location={portfolio.profile.location}
        visibility={visibility}
        onOpenOwner={onOpenOwner}
      />

      {isAuthenticatedOwner && onOpenOwner && !isPreviewBanner && (
        <button
          type="button"
          onClick={onOpenOwner}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold text-white shadow-lg hover:opacity-95 cursor-pointer"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          Edit Portfolio (Owner)
        </button>
      )}
    </div>
  );
};

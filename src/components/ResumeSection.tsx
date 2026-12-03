import { Download, ExternalLink, FileText } from 'lucide-react';
import { motion } from 'motion/react';
import React, { useState } from 'react';
import type { PortfolioData } from '../types/portfolio';
import { withBase } from '../utils/url';

interface ResumeSectionProps {
  portfolio: PortfolioData;
  hasBackendApi?: boolean;
}

export const ResumeSection: React.FC<ResumeSectionProps> = ({ portfolio, hasBackendApi = true }) => {
  const [viewMode, setViewMode] = useState<'summary' | 'pdf'>('summary');
  const { profile, education, skills } = portfolio;

  const techSkills = skills.filter((s) => s.category !== 'Soft Skills');
  const softSkills = skills.filter((s) => s.category === 'Soft Skills');

  const staticResumeHref = withBase('resume.pdf');
  const downloadHref = hasBackendApi ? '/api/resume/download' : staticResumeHref;
  const previewHref = hasBackendApi ? '/api/resume/preview' : staticResumeHref;
  const iframeSrc = hasBackendApi
    ? `/api/resume/preview?v=${encodeURIComponent(profile.resumeUpdatedAt || '1')}`
    : staticResumeHref;

  return (
    <section
      id="resume"
      className="py-20 sm:py-24 bg-white dark:bg-[#050507] border-t border-zinc-200/70 dark:border-zinc-800/70"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45 }}
            className="max-w-2xl"
          >
            <p className="font-mono text-xs font-medium tracking-wider uppercase" style={{ color: 'var(--accent-primary)' }}>
              06. Resume
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white text-balance">
              Curriculum Vitae & Academic Dossier.
            </h2>
          </motion.div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setViewMode('summary')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'summary'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Formatted View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pdf')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'pdf'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                PDF Preview
              </button>
            </div>

            <a
              href={downloadHref}
              download={!hasBackendApi ? profile.resumeFilename || 'Rakesh_DK_Resume.pdf' : undefined}
              className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-xl text-sm font-semibold text-white shadow-xs hover:opacity-90 whitespace-nowrap"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <Download className="h-4 w-4" />
              Download Resume
            </a>

            <a
              href={previewHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-emerald-400 whitespace-nowrap"
            >
              <ExternalLink className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Open PDF
            </a>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.45 }}
          className="mt-10 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 shadow-sm overflow-hidden"
        >
          {viewMode === 'pdf' ? (
            <div className="bg-zinc-100 dark:bg-zinc-950 p-3 sm:p-6">
              <iframe
                src={iframeSrc}
                title={`${profile.name} Resume PDF`}
                className="w-full h-[680px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white"
              />
            </div>
          ) : (
            <div className="p-6 sm:p-10 space-y-8">
              {/* Resume Sheet Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-6">
                <div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-white">
                    {profile.name}
                  </h3>
                  <p className="mt-1 text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>
                    {profile.professionalTitle}
                  </p>
                  <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {profile.location} · {profile.email}
                    {profile.showPhonePublic && profile.phone ? ` · ${profile.phone}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{profile.resumeFilename}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-7 space-y-6">
                  <div>
                    <h4 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Career Objective
                    </h4>
                    <p className="mt-2 text-sm sm:text-base leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {profile.careerObjective}
                    </p>
                  </div>

                  <div>
                    <h4 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Education
                    </h4>
                    <div className="mt-3 space-y-4">
                      {education.map((edu) => (
                        <div key={edu.id}>
                          <p className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                            {edu.degree} — {edu.field}
                          </p>
                          <p className="text-sm text-emerald-700 dark:text-emerald-400">
                            {edu.institution} · {edu.specialization} · {edu.timeframe}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-6">
                  <div>
                    <h4 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Technical Skills
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {techSkills.map((s) => s.name).join(' · ')}
                    </p>
                  </div>

                  <div>
                    <h4 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Areas of Interest
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {profile.areasOfInterest.join(' · ')}
                    </p>
                  </div>

                  <div>
                    <h4 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Soft Skills
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {softSkills.map((s) => s.name).join(' · ')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </section>
  );
};

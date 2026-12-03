import { Compass, GraduationCap, Mail, MapPin, Phone, Target } from 'lucide-react';
import { motion } from 'motion/react';
import React from 'react';
import type { PortfolioProfile } from '../types/portfolio';

interface AboutSectionProps {
  profile: PortfolioProfile;
}

export const AboutSection: React.FC<AboutSectionProps> = ({ profile }) => {
  return (
    <section
      id="about"
      className="relative py-20 sm:py-24 bg-gradient-to-b from-rose-50/45 via-white to-white dark:from-[#09090d] dark:via-[#050507] dark:to-[#050507] border-t border-zinc-200/70 dark:border-zinc-800/70"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45 }}
          className="max-w-3xl"
        >
          <p className="font-mono text-xs font-medium tracking-wider uppercase" style={{ color: 'var(--accent-primary)' }}>
            01. About Me
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white text-balance">
            Engineering curiosity grounded in Python, AI, and structured systems.
          </h2>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Primary Narrative & Journey */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="glass-surface rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-6 sm:p-8 shadow-xs">
              <h3 className="font-display text-xl font-semibold text-zinc-950 dark:text-white">
                Introduction & Technical Journey
              </h3>
              <p className="mt-4 text-base leading-relaxed text-zinc-700 dark:text-zinc-300">
                {profile.aboutIntro}
              </p>
              <p className="mt-4 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                {profile.aboutJourney}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-6 shadow-xs">
                <div className="flex items-center gap-2.5 text-zinc-950 dark:text-white">
                  <Compass className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
                  <h3 className="font-display text-lg font-semibold">Career Objective</h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {profile.careerObjective}
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-6 shadow-xs">
                <div className="flex items-center gap-2.5 text-zinc-950 dark:text-white">
                  <Target className="h-5 w-5" style={{ color: 'var(--accent-secondary)' }} />
                  <h3 className="font-display text-lg font-semibold">Career Goal</h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {profile.careerGoal}
                </p>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Areas of Interest & Profile Facts */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-5 space-y-6"
          >
            <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-gradient-to-br from-rose-50/70 via-white to-emerald-50/40 dark:from-zinc-900 dark:via-zinc-900/90 dark:to-emerald-950/20 p-6 sm:p-8 shadow-xs">
              <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-white">
                Areas of Interest
              </h3>
              <ul className="mt-4 divide-y divide-zinc-200/70 dark:divide-zinc-800">
                {profile.areasOfInterest.map((interest, idx) => (
                  <li
                    key={`${interest}-${idx}`}
                    className="flex items-center justify-between py-3 text-sm font-medium text-zinc-800 dark:text-zinc-200"
                  >
                    <span>{interest}</span>
                    <span className="font-mono text-xs text-zinc-400 tabular-nums">
                      0{idx + 1}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-6 space-y-4 shadow-xs">
              <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-white">
                Profile Details
              </h3>
              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-3 text-zinc-700 dark:text-zinc-300">
                  <GraduationCap className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>B.Tech CSE (AI & ML) — REVA University, 2nd Year</span>
                </div>
                <div className="flex items-start gap-3 text-zinc-700 dark:text-zinc-300">
                  <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>{profile.location}</span>
                </div>
                <div className="flex items-start gap-3 text-zinc-700 dark:text-zinc-300">
                  <Mail className="h-4 w-4 mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
                  <a href={`mailto:${profile.email}`} className="hover:underline break-all">
                    {profile.email}
                  </a>
                </div>
                {profile.showPhonePublic && profile.phone && (
                  <div className="flex items-start gap-3 text-zinc-700 dark:text-zinc-300">
                    <Phone className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span className="font-mono tabular-nums">{profile.phone}</span>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

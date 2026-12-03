import { Calendar, GraduationCap, MapPin } from 'lucide-react';
import { motion } from 'motion/react';
import React from 'react';
import type { EducationItem } from '../types/portfolio';

interface EducationSectionProps {
  education: EducationItem[];
}

export const EducationSection: React.FC<EducationSectionProps> = ({ education }) => {
  return (
    <section
      id="education"
      className="py-20 sm:py-24 bg-white dark:bg-[#050507] border-t border-zinc-200/70 dark:border-zinc-800/70"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45 }}
          className="max-w-2xl"
        >
          <p className="font-mono text-xs font-medium tracking-wider uppercase" style={{ color: 'var(--accent-primary)' }}>
            04. Education
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white text-balance">
            Academic foundation in Computer Science and Artificial Intelligence.
          </h2>
        </motion.div>

        <div className="mt-12 relative">
          {/* Vertical timeline spine */}
          <div
            aria-hidden="true"
            className="hidden sm:block absolute left-6 top-2 bottom-2 w-px bg-gradient-to-b from-rose-400 via-emerald-400 to-zinc-200 dark:to-zinc-800"
          />

          <div className="space-y-8">
            {education.map((item, idx) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, x: -16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                className="relative sm:pl-16"
              >
                {/* Timeline node */}
                <div
                  aria-hidden="true"
                  className="hidden sm:flex absolute left-0 top-6 h-12 w-12 items-center justify-center rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-zinc-900 shadow-xs"
                >
                  <GraduationCap className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
                </div>

                <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-gradient-to-br from-white via-white to-rose-50/40 dark:from-zinc-900/80 dark:via-zinc-900/70 dark:to-emerald-950/15 p-6 sm:p-8 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1.5 font-mono font-medium text-emerald-700 dark:text-emerald-400">
                      <Calendar className="h-3.5 w-3.5" />
                      {item.timeframe}
                    </span>
                    {item.location && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-rose-500" />
                        {item.location}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 font-display text-2xl font-bold text-zinc-950 dark:text-white">
                    {item.institution}
                  </h3>

                  <p className="mt-1.5 text-base font-semibold text-zinc-800 dark:text-zinc-200">
                    {item.degree} — {item.field}
                  </p>

                  {item.specialization && (
                    <p className="mt-1 text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>
                      Specialization: {item.specialization}
                    </p>
                  )}

                  {item.highlights && (
                    <p className="mt-4 text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {item.highlights}
                    </p>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

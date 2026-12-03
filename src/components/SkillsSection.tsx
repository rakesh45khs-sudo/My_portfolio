import { motion } from 'motion/react';
import React, { useMemo, useState } from 'react';
import type { SkillCategory, SkillItem } from '../types/portfolio';
import { renderSkillIcon } from '../utils/icons';

interface SkillsSectionProps {
  skills: SkillItem[];
}

const CATEGORIES: Array<'All' | SkillCategory> = [
  'All',
  'Technical',
  'Cloud & Data',
  'Development',
  'Soft Skills',
];

export const SkillsSection: React.FC<SkillsSectionProps> = ({ skills }) => {
  const [activeCategory, setActiveCategory] = useState<'All' | SkillCategory>('All');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (activeCategory === 'All') return skills;
    return skills.filter((s) => s.category === activeCategory);
  }, [skills, activeCategory]);

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = { All: skills.length };
    for (const cat of CATEGORIES) {
      if (cat !== 'All') {
        map[cat] = skills.filter((s) => s.category === cat).length;
      }
    }
    return map;
  }, [skills]);

  return (
    <section
      id="skills"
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
              02. Skills & Capabilities
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white text-balance">
              Core programming foundations, cloud curiosity, and collaborative strengths.
            </h2>
          </motion.div>

          {/* Interactive Category Filter Buttons */}
          <div
            role="tablist"
            aria-label="Filter skills by category"
            className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 self-start"
          >
            {CATEGORIES.map((category) => {
              const isActive = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveCategory(category)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 ${
                    isActive
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  {category}{' '}
                  <span className="ml-1 font-mono text-[11px] opacity-65 tabular-nums">
                    {countsByCategory[category] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Skill Domain Visualization Strip (No invented percentages) */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="mt-10 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-gradient-to-r from-rose-50/70 via-white to-emerald-50/60 dark:from-zinc-900/90 dark:via-zinc-950 dark:to-emerald-950/20 p-5 sm:p-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                title: 'Python & Logic',
                detail: 'Python Programming · Problem Solving',
                accent: 'var(--accent-primary)',
              },
              {
                title: 'Cloud & Data',
                detail: 'Cloud Computing · SQL & MySQL',
                accent: 'var(--accent-secondary)',
              },
              {
                title: 'Software Craft',
                detail: 'Software & Application Development',
                accent: 'var(--accent-primary)',
              },
              {
                title: 'Engineering Mindset',
                detail: 'Teamwork · Adaptability · Critical Thinking',
                accent: 'var(--accent-secondary)',
              },
            ].map((pillar, i) => (
              <div key={pillar.title} className="flex items-start gap-3">
                <div
                  className="mt-1 h-8 w-8 shrink-0 rounded-lg flex items-center justify-center font-mono text-xs font-semibold text-white tabular-nums"
                  style={{ backgroundColor: pillar.accent }}
                >
                  0{i + 1}
                </div>
                <div>
                  <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-white">
                    {pillar.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">{pillar.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Animated 3D Skill Cards Grid */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((skill, idx) => {
            const isHovered = hoveredId === skill.id;
            const isEmerald = skill.category === 'Cloud & Data' || skill.category === 'Soft Skills';
            return (
              <motion.div
                key={skill.id}
                layout
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                whileHover={{ rotateX: 3, rotateY: -3, translateY: -6, scale: 1.015 }}
                transition={{ duration: 0.35, delay: Math.min(idx * 0.04, 0.24) }}
                style={{ transformPerspective: 900 }}
                onMouseEnter={() => setHoveredId(skill.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="group relative rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-6 transition-shadow duration-200 hover:shadow-xl dark:hover:border-zinc-700"
              >
                <div className="flex items-start justify-between gap-4">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105"
                    style={{
                      backgroundColor: isEmerald ? 'rgba(5, 150, 105, 0.12)' : 'rgba(225, 29, 72, 0.10)',
                      color: isEmerald ? 'var(--accent-secondary)' : 'var(--accent-primary)',
                    }}
                  >
                    {renderSkillIcon(skill.iconKey, 'h-5 w-5')}
                  </div>
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {skill.category}
                  </span>
                </div>

                <h3 className="mt-5 font-display text-lg font-semibold text-zinc-950 dark:text-white">
                  {skill.name}
                </h3>

                {skill.focusNote && (
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {skill.focusNote}
                  </p>
                )}

                {/* Subtle animated accent bar on hover (non-numeric visual feedback) */}
                <div className="mt-5 h-0.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <motion.div
                    initial={false}
                    animate={{ scaleX: isHovered ? 1 : 0.22 }}
                    transition={{ duration: 0.25 }}
                    className="h-full origin-left rounded-full"
                    style={{
                      backgroundColor: isEmerald ? 'var(--accent-secondary)' : 'var(--accent-primary)',
                    }}
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

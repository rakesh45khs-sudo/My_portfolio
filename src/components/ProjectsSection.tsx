import { ArrowUpRight, ExternalLink, FolderGit2, Github, Layers, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useState } from 'react';
import type { ProjectItem } from '../types/portfolio';
import { isSafeLink } from '../utils/url';

interface ProjectsSectionProps {
  projects: ProjectItem[];
}

const TiltProjectCard: React.FC<{
  project: ProjectItem;
  index: number;
  onSelect: (project: ProjectItem) => void;
}> = ({ project, index, onSelect }) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [imgError, setImgError] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 6, ry: x * 6 });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.45, delay: Math.min(index * 0.08, 0.24) }}
      onMouseMove={handleMouseMove}
      onMouseLeave={resetTilt}
      style={{
        transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 shadow-xs hover:shadow-lg dark:hover:border-zinc-700"
    >
      {/* 4:3 Media Frame */}
      <div className="relative aspect-4/3 w-full overflow-hidden bg-zinc-100 dark:bg-zinc-900">
        {!imgError && isSafeLink(project.imageUrl) ? (
          <img
            src={project.imageUrl}
            alt={project.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-rose-50 via-white to-emerald-50 dark:from-zinc-900 dark:via-zinc-950 dark:to-emerald-950/30 p-6 text-center">
            <Layers className="h-8 w-8 text-rose-500/70" />
            <span className="mt-2 font-display text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              {project.title}
            </span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-6">
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span>{project.category || 'Engineering'}</span>
          {project.isPlaceholder && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-rose-600 dark:text-rose-400 font-medium">Editable Placeholder</span>
            </>
          )}
        </div>

        <h3 className="mt-2 font-display text-xl font-semibold text-zinc-950 dark:text-white">
          {project.title}
        </h3>

        <p className="mt-2.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 line-clamp-3">
          {project.summary || project.description}
        </p>

        {/* Unboxed Tech Metadata */}
        {project.technologies.length > 0 && (
          <p className="mt-4 font-mono text-xs text-emerald-700 dark:text-emerald-400">
            {project.technologies.join(' · ')}
          </p>
        )}

        <div className="mt-auto pt-6 flex items-center justify-between gap-3 border-t border-zinc-100 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={() => onSelect(project)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            View Details
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>

          <div className="flex items-center gap-2">
            {isSafeLink(project.githubUrl) && (
              <a
                href={project.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`GitHub repository for ${project.title}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
              >
                <Github className="h-4 w-4" />
              </a>
            )}
            {isSafeLink(project.liveUrl) && (
              <a
                href={project.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Live demo for ${project.title}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>
      </div>
    </motion.article>
  );
};

export const ProjectsSection: React.FC<ProjectsSectionProps> = ({ projects }) => {
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedProject(null);
    };
    if (selectedProject) {
      window.addEventListener('keydown', onKeyDown);
    }
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProject]);

  const sorted = [...projects].sort((a, b) => a.order - b.order);

  return (
    <section
      id="projects"
      className="py-20 sm:py-24 bg-gradient-to-b from-white via-rose-50/35 to-white dark:from-[#050507] dark:via-[#09090d] dark:to-[#050507] border-t border-zinc-200/70 dark:border-zinc-800/70"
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
            03. Projects Showcase
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white text-balance">
            Selected builds and editable project showcase slots.
          </h2>
        </motion.div>

        {sorted.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-12 text-center">
            <FolderGit2 className="mx-auto h-10 w-10 text-zinc-400" />
            <p className="mt-3 font-display text-lg font-semibold text-zinc-800 dark:text-zinc-200">
              No projects published yet
            </p>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Projects added through the private Owner Dashboard will appear here.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {sorted.map((project, idx) => (
              <TiltProjectCard
                key={project.id}
                project={project}
                index={idx}
                onSelect={setSelectedProject}
              />
            ))}
          </div>
        )}
      </div>

      {/* Project Detail Modal */}
      <AnimatePresence>
        {selectedProject && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedProject(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                aria-label="Close project details"
                className="absolute top-4 right-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 hover:bg-rose-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>

              {isSafeLink(selectedProject.imageUrl) && (
                <div className="aspect-16/9 w-full overflow-hidden bg-zinc-100 dark:bg-zinc-950">
                  <img
                    src={selectedProject.imageUrl}
                    alt={selectedProject.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              <div className="p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>{selectedProject.category || 'Engineering'}</span>
                  {selectedProject.isPlaceholder && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-rose-600 dark:text-rose-400 font-medium">
                        Editable Placeholder
                      </span>
                    </>
                  )}
                </div>

                <h3
                  id="project-modal-title"
                  className="font-display text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-white"
                >
                  {selectedProject.title}
                </h3>

                {selectedProject.technologies.length > 0 && (
                  <p className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
                    {selectedProject.technologies.join(' · ')}
                  </p>
                )}

                <p className="text-sm sm:text-base leading-relaxed text-zinc-700 dark:text-zinc-300 whitespace-pre-line">
                  {selectedProject.description || selectedProject.summary}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  {isSafeLink(selectedProject.githubUrl) && (
                    <a
                      href={selectedProject.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:opacity-90"
                    >
                      <Github className="h-4 w-4" />
                      View Repository
                    </a>
                  )}
                  {isSafeLink(selectedProject.liveUrl) && (
                    <a
                      href={selectedProject.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold text-white hover:opacity-90"
                      style={{ backgroundColor: 'var(--accent-secondary)' }}
                    >
                      <ExternalLink className="h-4 w-4" />
                      Open Live Demo
                    </a>
                  )}
                  {!isSafeLink(selectedProject.githubUrl) && !isSafeLink(selectedProject.liveUrl) && (
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      Repository and live demo links have not been attached to this slot yet.
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

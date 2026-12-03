import { Award, ExternalLink, FileText, Maximize2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useState } from 'react';
import type { CertificateItem } from '../types/portfolio';
import { isSafeLink } from '../utils/url';

interface CertificatesSectionProps {
  certificates: CertificateItem[];
}

export const CertificatesSection: React.FC<CertificatesSectionProps> = ({ certificates }) => {
  const [activeCert, setActiveCert] = useState<CertificateItem | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveCert(null);
    };
    if (activeCert) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeCert]);

  return (
    <section
      id="certificates"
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
            05. Certifications & Achievements
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white text-balance">
            Verified credentials, technical coursework, and earned certificates.
          </h2>
        </motion.div>

        {certificates.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45 }}
            className="mt-10 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/40 p-10 sm:p-14 text-center"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
              <Award className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-display text-lg font-semibold text-zinc-900 dark:text-white">
              Certificate Gallery Ready
            </h3>
            <p className="mt-2 mx-auto max-w-md text-sm text-zinc-600 dark:text-zinc-400">
              No certificates have been published yet. Verified course certificates and achievement documents uploaded in the Owner Dashboard will display here with full preview and verification links.
            </p>
          </motion.div>
        ) : (
          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {certificates.map((cert, idx) => (
              <motion.article
                key={cert.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{ duration: 0.4, delay: Math.min(idx * 0.06, 0.24) }}
                className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 shadow-xs hover:shadow-md transition-all"
              >
                <div className="relative aspect-4/3 w-full overflow-hidden bg-zinc-100 dark:bg-zinc-900">
                  {cert.fileType === 'image' && isSafeLink(cert.fileUrl) ? (
                    <img
                      src={cert.fileUrl}
                      alt={cert.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-rose-50 via-white to-emerald-50 dark:from-zinc-900 dark:via-zinc-950 dark:to-emerald-950/20 p-6 text-center">
                      <FileText className="h-10 w-10 text-rose-600 dark:text-rose-400" />
                      <span className="mt-2 font-mono text-xs text-zinc-600 dark:text-zinc-400">
                        PDF Credential
                      </span>
                    </div>
                  )}
                  {isSafeLink(cert.fileUrl) && (
                    <button
                      type="button"
                      onClick={() => setActiveCert(cert)}
                      aria-label={`Preview ${cert.title}`}
                      className="absolute bottom-3 right-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/95 dark:bg-zinc-900/95 text-zinc-900 dark:text-white shadow-sm hover:scale-105 transition-transform cursor-pointer"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span>{cert.issuer}</span>
                    {cert.issueDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{cert.issueDate}</span>
                      </>
                    )}
                  </div>

                  <h3 className="mt-2 font-display text-lg font-semibold text-zinc-950 dark:text-white">
                    {cert.title}
                  </h3>

                  <div className="mt-auto pt-5 flex items-center gap-3 border-t border-zinc-100 dark:border-zinc-800">
                    {isSafeLink(cert.fileUrl) && (
                      <button
                        type="button"
                        onClick={() => setActiveCert(cert)}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--accent-primary)' }}
                      >
                        View Certificate
                      </button>
                    )}
                    {isSafeLink(cert.verificationUrl) && (
                      <a
                        href={cert.verificationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        Verify
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </div>

      {/* Certificate Lightbox Modal */}
      <AnimatePresence>
        {activeCert && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveCert(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/80 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cert-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-2xl"
            >
              <div className="flex items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 px-6 py-4">
                <div>
                  <h3 id="cert-modal-title" className="font-display text-lg font-semibold text-zinc-950 dark:text-white">
                    {activeCert.title}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {activeCert.issuer} {activeCert.issueDate ? `· ${activeCert.issueDate}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCert(null)}
                  aria-label="Close certificate preview"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="bg-zinc-100 dark:bg-zinc-950 p-4 max-h-[75vh] overflow-auto flex items-center justify-center">
                {activeCert.fileType === 'pdf' ? (
                  <iframe
                    src={activeCert.fileUrl}
                    title={activeCert.title}
                    className="w-full h-[68vh] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white"
                  />
                ) : (
                  <img
                    src={activeCert.fileUrl}
                    alt={activeCert.title}
                    referrerPolicy="no-referrer"
                    className="max-h-[68vh] w-auto rounded-xl object-contain"
                  />
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

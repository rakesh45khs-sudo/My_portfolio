import { Lock } from 'lucide-react';
import React from 'react';
import type { SectionVisibility } from '../types/portfolio';

interface FooterProps {
  name: string;
  location: string;
  visibility: SectionVisibility;
  onOpenOwner?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ name, location, visibility, onOpenOwner }) => {
  const links = [
    { id: 'home', label: 'Home', visible: true },
    { id: 'about', label: 'About', visible: visibility.about },
    { id: 'skills', label: 'Skills', visible: visibility.skills },
    { id: 'projects', label: 'Projects', visible: visibility.projects },
    { id: 'education', label: 'Education', visible: visibility.education },
    { id: 'resume', label: 'Resume', visible: visibility.resume },
    { id: 'contact', label: 'Contact', visible: visibility.contact },
  ].filter((l) => l.visible);

  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#050507] py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <p className="font-display text-base font-bold text-zinc-950 dark:text-white">{name}</p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {location} · © {new Date().getFullYear()} All rights reserved.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-zinc-600 dark:text-zinc-400" aria-label="Footer navigation">
            {links.map((link) => (
              <a
                key={link.id}
                href={`#${link.id}`}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {onOpenOwner && (
            <button
              type="button"
              onClick={onOpenOwner}
              aria-label="Owner Sign In"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              Owner Sign In
            </button>
          )}
        </div>
      </div>
    </footer>
  );
};

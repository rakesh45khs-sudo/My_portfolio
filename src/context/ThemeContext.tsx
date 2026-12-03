import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ThemeSettings } from '../types/portfolio';

type ColorMode = 'light' | 'dark';

interface ThemeContextValue {
  mode: ColorMode;
  toggleMode: () => void;
  setMode: (m: ColorMode) => void;
  applyBrandTheme: (theme: ThemeSettings) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const THEME_PRESETS: Array<{
  id: string;
  label: string;
  primaryColor: string;
  secondaryColor: string;
  pinkTintColor: string;
}> = [
  {
    id: 'emerald-ruby',
    label: 'Emerald & Ruby Luxe',
    primaryColor: '#059669',
    secondaryColor: '#E11D48',
    pinkTintColor: '#FCE7F3',
  },
  {
    id: 'crimson-emerald',
    label: 'Crimson & Emerald',
    primaryColor: '#E11D48',
    secondaryColor: '#059669',
    pinkTintColor: '#FFF1F2',
  },
  {
    id: 'royal-indigo-rose',
    label: 'Royal Indigo & Rose',
    primaryColor: '#4F46E5',
    secondaryColor: '#F43F5E',
    pinkTintColor: '#EEF2FF',
  },
  {
    id: 'cinnabar-teal',
    label: 'Coral Ruby & Deep Teal',
    primaryColor: '#F43F5E',
    secondaryColor: '#0D9488',
    pinkTintColor: '#FFE4E6',
  },
];

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ColorMode>(() => {
    if (typeof document !== 'undefined' && !document.documentElement.classList.contains('dark')) {
      return 'light';
    }
    return 'dark';
  });

  const setMode = (next: ColorMode) => {
    setModeState(next);
    const root = document.documentElement;
    if (next === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('rakesh_portfolio_theme', next);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  const toggleMode = () => {
    setMode(mode === 'dark' ? 'light' : 'dark');
  };

  const applyBrandTheme = (theme: ThemeSettings) => {
    const root = document.documentElement;
    root.style.setProperty('--accent-primary', theme.primaryColor || '#059669');
    root.style.setProperty('--accent-secondary', theme.secondaryColor || '#E11D48');
    root.style.setProperty('--accent-tint', theme.pinkTintColor || '#FCE7F3');
  };

  useEffect(() => {
    const root = document.documentElement;
    if (mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [mode]);

  return (
    <ThemeContext.Provider value={{ mode, toggleMode, setMode, applyBrandTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}

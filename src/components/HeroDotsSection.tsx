import React, { useEffect, useRef, useState } from 'react';
import { withBase } from '../utils/url';
import {
  createPortraitDotsExperience,
  type EnginePhase,
  type PortraitDotsController,
} from '../webgl/portraitDotsEngine';

const RING_RADIUS = 88;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const HeroDotsSection: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<PortraitDotsController | null>(null);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<EnginePhase>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const controller = createPortraitDotsExperience(el, {
      dotsUrl: withBase('dots.bin'),
      photoUrl: withBase('photo-cutout.png'),
      bannerText: 'DEVELOPER',
      onProgress: (pct) => setProgress(pct),
      onPhaseChange: (nextPhase) => setPhase(nextPhase),
      onError: (err) => setErrorMsg(err.message),
    });
    controllerRef.current = controller;

    return () => {
      controllerRef.current = null;
      controller.dispose();
    };
  }, []);

  const isRevealedSide = phase === 'revealed' || phase === 'revealing' || phase === 'centering';
  const isTransitioning = phase === 'centering' || phase === 'revealing' || phase === 'reversing';
  const showButton = phase !== 'loading' && !errorMsg;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress / 100);

  return (
    <section
      id="home"
      className="relative h-[calc(100dvh-4rem)] min-h-[580px] w-full overflow-hidden bg-[#050507] select-none"
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />

      {/* Dark red ring preloader showing ONLY the real download percentage */}
      <div
        aria-hidden={phase !== 'loading'}
        className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center transition-opacity duration-700 ${
          phase === 'loading' ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="relative flex items-center justify-center" style={{ transform: 'translateY(-3vh)' }}>
          <svg
            width="220"
            height="220"
            viewBox="0 0 220 220"
            className="-rotate-90"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <circle
              cx="110"
              cy="110"
              r={RING_RADIUS}
              fill="none"
              stroke="rgba(110, 14, 24, 0.28)"
              strokeWidth="2.5"
            />
            <circle
              cx="110"
              cy="110"
              r={RING_RADIUS}
              fill="none"
              stroke="#9e0c18"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: 'stroke-dashoffset 80ms linear' }}
            />
          </svg>
          <span
            className="absolute font-mono text-xl font-medium tracking-wider tabular-nums"
            style={{ color: '#c41624' }}
          >
            {progress}%
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="absolute inset-0 z-20 flex items-center justify-center px-6 text-center">
          <p className="text-sm text-rose-400">{errorMsg}</p>
        </div>
      )}

      {/* Single Reveal / Back to dots button (no labels or dot counts on screen) */}
      {showButton && (
        <div className="pointer-events-none absolute inset-x-0 bottom-7 z-20 flex justify-center">
          <button
            type="button"
            disabled={isTransitioning}
            onClick={() => controllerRef.current?.toggleReveal()}
            className="pointer-events-auto min-h-[44px] px-7 py-2.5 rounded-full border border-rose-800/60 bg-[#0d070a]/90 text-xs font-semibold uppercase tracking-[0.2em] text-zinc-100 transition-all duration-200 hover:border-rose-600 hover:bg-[#1a090f] disabled:opacity-55 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
          >
            {isRevealedSide ? 'Back to dots' : 'Reveal'}
          </button>
        </div>
      )}
    </section>
  );
};

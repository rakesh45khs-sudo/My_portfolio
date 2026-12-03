import { createPortraitDotsExperience, type EnginePhase } from './portraitDotsEngine';

declare global {
  interface Window {
    __PORTRAIT_DATA__?: {
      dotsBase64: string;
      photoBase64: string;
    };
  }
}

const RING_R = 88;
const RING_C = 2 * Math.PI * RING_R;

function initStandaloneHero() {
  const stage = document.getElementById('stage');
  const preloader = document.getElementById('preloader');
  const ringBar = document.getElementById('ring-bar') as SVGCircleElement | null;
  const pctLabel = document.getElementById('pct-label');
  const revealBtn = document.getElementById('reveal-btn') as HTMLButtonElement | null;
  if (!stage || !preloader || !ringBar || !pctLabel || !revealBtn) return;

  ringBar.setAttribute('stroke-dasharray', String(RING_C));
  ringBar.setAttribute('stroke-dashoffset', String(RING_C));

  const embedded = window.__PORTRAIT_DATA__;

  const controller = createPortraitDotsExperience(stage, {
    dotsBase64: embedded?.dotsBase64,
    photoBase64: embedded?.photoBase64,
    dotsUrl: './dots.bin',
    photoUrl: './photo-cutout.png',
    bannerText: 'DEVELOPER',
    onProgress: (pct) => {
      pctLabel.textContent = `${pct}%`;
      ringBar.setAttribute('stroke-dashoffset', String(RING_C * (1 - pct / 100)));
    },
    onPhaseChange: (phase: EnginePhase) => {
      if (phase === 'loading') {
        preloader.style.opacity = '1';
        revealBtn.style.display = 'none';
      } else {
        preloader.style.opacity = '0';
        revealBtn.style.display = 'inline-flex';
      }

      const isRevealedSide = phase === 'revealed' || phase === 'revealing' || phase === 'centering';
      const isTransitioning = phase === 'centering' || phase === 'revealing' || phase === 'reversing';
      revealBtn.textContent = isRevealedSide ? 'Back to dots' : 'Reveal';
      revealBtn.disabled = isTransitioning;
      revealBtn.style.opacity = isTransitioning ? '0.55' : '1';
    },
    onError: (err) => {
      pctLabel.textContent = err.message;
      pctLabel.style.fontSize = '13px';
    },
  });

  revealBtn.addEventListener('click', () => {
    controller.toggleReveal();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initStandaloneHero);
} else {
  initStandaloneHero();
}

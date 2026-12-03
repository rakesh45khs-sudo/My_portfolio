import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

async function main() {
  const result = await build({
    entryPoints: [path.resolve('src/webgl/standaloneEntry.ts')],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    write: false,
  });

  const jsBundle = result.outputFiles[0].text;
  const dotsB64 = fs.readFileSync(path.resolve('public/dots.bin')).toString('base64');
  const photoB64 = fs.readFileSync(path.resolve('public/photo-cutout.png')).toString('base64');

  const buildHtml = (inlineAssets: boolean) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Rakesh D K — Portrait in Dots</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Anton&display=swap" rel="stylesheet" />
    <style>
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #050507;
        color: #f4f4f5;
        font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
        -webkit-user-select: none;
        user-select: none;
      }
      #root {
        position: relative;
        width: 100%;
        height: 100%;
        background: #050507;
      }
      #stage {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      #preloader {
        position: absolute;
        inset: 0;
        z-index: 10;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        transition: opacity 0.7s ease;
      }
      .ring-wrap {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        transform: translateY(-3vh);
      }
      #ring-svg { transform: rotate(-90deg); }
      #pct-label {
        position: absolute;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 20px;
        font-weight: 500;
        letter-spacing: 0.08em;
        font-variant-numeric: tabular-nums;
        color: #c41624;
      }
      #btn-wrap {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 28px;
        z-index: 20;
        display: flex;
        justify-content: center;
        pointer-events: none;
      }
      #reveal-btn {
        display: none;
        align-items: center;
        justify-content: center;
        min-height: 44px;
        padding: 10px 28px;
        border-radius: 9999px;
        border: 1px solid rgba(159, 18, 57, 0.6);
        background: rgba(13, 7, 10, 0.9);
        color: #f4f4f5;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        cursor: pointer;
        pointer-events: auto;
        transition: background-color 0.2s ease, border-color 0.2s ease, opacity 0.2s ease;
      }
      #reveal-btn:hover {
        border-color: #e11d48;
        background: #1a090f;
      }
      #reveal-btn:disabled { cursor: default; }
    </style>
  </head>
  <body>
    <div id="root">
      <div id="stage"></div>
      <div id="preloader">
        <div class="ring-wrap">
          <svg id="ring-svg" width="220" height="220" viewBox="0 0 220 220">
            <circle cx="110" cy="110" r="88" fill="none" stroke="rgba(110,14,24,0.28)" stroke-width="2.5" />
            <circle id="ring-bar" cx="110" cy="110" r="88" fill="none" stroke="#9e0c18" stroke-width="3" stroke-linecap="round" style="transition: stroke-dashoffset 80ms linear;" />
          </svg>
          <span id="pct-label">0%</span>
        </div>
      </div>
      <div id="btn-wrap">
        <button id="reveal-btn" type="button">Reveal</button>
      </div>
    </div>
    ${
      inlineAssets
        ? `<script>window.__PORTRAIT_DATA__={dotsBase64:${JSON.stringify(dotsB64)},photoBase64:${JSON.stringify(photoB64)}};</script>`
        : ''
    }
    <script>${jsBundle.replace(/<\/script>/gi, '<\\/script>')}</script>
  </body>
</html>
`;

  const heroPath = path.resolve('public/portrait-hero.html');
  const standalonePath = path.resolve('public/portrait-standalone.html');
  fs.writeFileSync(heroPath, buildHtml(false));
  fs.writeFileSync(standalonePath, buildHtml(true));

  console.log('Generated standalone builds:', {
    heroHtmlKB: Math.round(fs.statSync(heroPath).size / 1024),
    standaloneHtmlKB: Math.round(fs.statSync(standalonePath).size / 1024),
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

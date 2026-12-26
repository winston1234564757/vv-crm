import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const outDir = 'public/life/icons';
await mkdir(outDir, { recursive: true });

const svg = (rounded) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#1338BE"/><stop offset="1" stop-color="#0B1D6B"/>
  </linearGradient></defs>
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#g)"/>
  <circle cx="256" cy="256" r="150" fill="none" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="20"/>
  <path d="M190 150v212h150" fill="none" stroke="#FFFFFF" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="352" cy="176" r="24" fill="#8AE234"/>
</svg>`;

const base = Buffer.from(svg(true));
await sharp(base).resize(512, 512).png().toFile(`${outDir}/icon-512.png`);
await sharp(base).resize(192, 192).png().toFile(`${outDir}/icon-192.png`);
await sharp(Buffer.from(svg(false))).png().toFile(`${outDir}/icon-maskable-512.png`);
console.log('Life OS icons generated in', outDir);

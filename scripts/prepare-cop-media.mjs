import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_ROOT = path.join(ROOT, 'public', 'cop-media');

const SOURCES = [
  { src: 'MAG_documentation/MAG_skills', dest: 'skills/mag' },
  { src: 'WAG_documentation/WAG_skills', dest: 'skills/wag' },
  { src: 'MAG_documentation/MAG_shorthands', dest: 'shorthands/mag' },
  { src: 'WAG_documentation/WAG_shorthands', dest: 'shorthands/wag' },
];

function cleanSvg(content) {
  // Remove any full-bleed white background <rect> if present, preserving all paths/strokes.
  return content.replace(/<rect\b[^>]*\bfill\s*=\s*["'](?:#fff(?:fff)?|white)["'][^>]*\/?>/gi, '');
}

let totalCopied = 0;
let totalCleaned = 0;

for (const { src, dest } of SOURCES) {
  const srcDir = path.join(ROOT, src);
  const destDir = path.join(OUT_ROOT, dest);
  if (!fs.existsSync(srcDir)) {
    console.warn(`Skipping missing source folder: ${src}`);
    continue;
  }
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });

  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const apSrc = path.join(srcDir, entry.name);
    const apDest = path.join(destDir, entry.name.toUpperCase());
    fs.mkdirSync(apDest, { recursive: true });

    for (const file of fs.readdirSync(apSrc)) {
      const lower = file.toLowerCase();
      if (!lower.endsWith('.svg') && !lower.endsWith('.webp') && !lower.endsWith('.png')) continue;
      const srcPath = path.join(apSrc, file);
      const destPath = path.join(apDest, file);
      if (lower.endsWith('.svg')) {
        const raw = fs.readFileSync(srcPath, 'utf8');
        const cleaned = cleanSvg(raw);
        if (cleaned !== raw) totalCleaned += 1;
        fs.writeFileSync(destPath, cleaned, 'utf8');
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
      count += 1;
      totalCopied += 1;
    }
  }
  console.log(`Published ${count} media files -> ${path.relative(ROOT, destDir)}`);
}

console.log(`Done: ${totalCopied} total media files published (${totalCleaned} SVGs had white background rects stripped).`);

import fs from 'node:fs';
import path from 'node:path';

const raw = fs.readFileSync(0, 'utf8').trim();
const payload = raw ? JSON.parse(raw) : {};
const args = payload?.toolCall?.args || {};
const editedPath = String(args.Path || args.path || args.TargetFile || args.file_path || '').replace(/\\/g, '/');
const repoRoot =
  payload?.cwd ||
  path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');

const EXPECTED_INDEX_IMPORTS = [
  'tailwindcss',
  './styles/fonts.css',
  './styles/theme-tokens.css',
  './styles/theme-angular.css',
  './styles/theme-aurora.css',
  './styles/theme-pop.css',
  './styles/theme-playful.css',
  './styles/theme-minimal-mono.css',
  './styles/theme-glass.css',
  './styles/theme-material.css',
  './styles/motion.css',
  './styles/chrome.css',
  './styles/cards.css',
  './styles/themed-cards.css',
  './styles/themed-overrides.css',
  './styles/themed-tones.css',
  './styles/themed-glass.css',
  './styles/themed-material.css',
];

function checkIndexCssOrder(filePath) {
  if (!fs.existsSync(filePath)) return;
  const css = fs.readFileSync(filePath, 'utf8');
  const imports = [...css.matchAll(/@import\s+"([^"]+)";/g)].map((m) => m[1]);
  const mismatch =
    imports.length !== EXPECTED_INDEX_IMPORTS.length ||
    EXPECTED_INDEX_IMPORTS.some((expected, i) => imports[i] !== expected);

  if (mismatch) {
    console.error(
      `CSS @import order violation in src/index.css.\n` +
        `Expected exact cascade order: ${EXPECTED_INDEX_IMPORTS.join(' -> ')}\n` +
        `Found: ${imports.join(' -> ')}`
    );
    process.exit(1);
  }
}

const RAW_PALETTE_RE =
  /\b(?:bg|text|border|ring|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
const ARBITRARY_HEX_RE = /\b(?:bg|text|border|ring|fill|stroke)-\[#(?:[0-9a-fA-F]{3,8})\]/g;

function checkComponentTokens(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  const rel = path.relative(repoRoot, filePath);

  const paletteMatches = [...new Set(content.match(RAW_PALETTE_RE) ?? [])];
  if (paletteMatches.length > 0) {
    console.error(
      `Raw Tailwind palette colour class(es) in ${rel}: ${paletteMatches.join(', ')}\n` +
        `Use semantic utilities (bg-canvas, bg-card, bg-inset, border-line, text-ink, bg-tone, etc.) and data-tone instead.`
    );
    process.exit(1);
  }

  const hexMatches = [...new Set(content.match(ARBITRARY_HEX_RE) ?? [])];
  if (hexMatches.length > 0) {
    console.error(
      `Arbitrary hex colour class(es) in ${rel}: ${hexMatches.join(', ')}\n` +
        `Use semantic tokens from src/styles/theme-tokens.css instead.`
    );
    process.exit(1);
  }

  if (/font-family\s*:/.test(content) || /\bfont-\[/.test(content)) {
    console.error(
      `Hardcoded font-family in ${rel}: inherit Kohei's theme font-family from src/styles/fonts.css.`
    );
    process.exit(1);
  }
}

function checkStylesCss(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  const rel = path.relative(repoRoot, filePath);

  // Raw hex colours belong only in the token files (theme-tokens.css and theme-<style>.css); chrome, cards, motion and
  // every themed-*.css rule part consume tokens.
  if (!/(?:^|\/)theme-[\w-]+\.css$/.test(rel.replace(/\\/g, '/'))) {
    const hexMatches = [...new Set(content.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [])];
    if (hexMatches.length > 0) {
      console.error(
        `Raw hex colour(s) in ${rel}: ${hexMatches.join(', ')}\n` +
          `Define palette/surface colours in src/styles/theme-tokens.css or the matching theme-<style>.css and reference CSS variables here.`
      );
      process.exit(1);
    }
  }
}

const SUPPRESSION_ALLOWLIST = {
  'src/components/modals/TrimSilenceModal.tsx': 1,
  'src/utils/excelExport.ts': 2,
  'vite.config.ts': 2,
};

const SUPPRESSION_RE = new RegExp(
  ['@ts-' + 'ignore', '@ts-' + 'expect-error', 'eslint-' + 'disable', ':\\s*' + 'any\\b', '\\bas\\s+' + 'any\\b'].join('|'),
  'g'
);

function checkSuppressions(filePath) {
  if (!fs.existsSync(filePath)) return;
  const rel = path.relative(repoRoot, filePath).replace(/\\/g, '/');
  if (rel === 'tests/invariants.test.ts') return;

  const content = fs.readFileSync(filePath, 'utf8');
  const matches = content.match(SUPPRESSION_RE) ?? [];
  if (matches.length === 0) return;

  const limit = SUPPRESSION_ALLOWLIST[rel] ?? 0;
  if (matches.length > limit) {
    console.error(
      `Anti-cheating suppression violation in ${rel}: found ${matches.length} suppression(s) (limit ${limit}): ${[...new Set(matches)].join(', ')}\n` +
        `Remove @ts-ignore, @ts-expect-error, eslint-disable, ': any', and 'as any' instead of silencing checks.`
    );
    process.exit(1);
  }
}

try {
  const normalizedPath = editedPath.replace(/\\/g, '/');
  const resolved = path.isAbsolute(normalizedPath) ? normalizedPath : path.resolve(repoRoot, normalizedPath);
  const rel = path.relative(repoRoot, resolved).replace(/\\/g, '/');

  if (rel === 'src/index.css') {
    checkIndexCssOrder(resolved);
  } else if (/^src\/components\/.*\.(?:tsx|ts)$/.test(rel) || rel === 'src/App.tsx') {
    checkComponentTokens(resolved);
  } else if (/^src\/styles\/.*\.css$/.test(rel)) {
    checkStylesCss(resolved);
  }

  if (/^(?:src|tests)\/.*\.tsx?$/.test(rel) || rel === 'vite.config.ts') {
    checkSuppressions(resolved);
  }
  process.stdout.write('{}\n');
} catch (err) {
  const msg = err?.stderr?.toString() || err?.message || String(err);
  console.error(msg);
  process.exit(1);
}

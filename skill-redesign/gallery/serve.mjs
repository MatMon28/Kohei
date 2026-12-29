/**
 * Tiny zero-dependency static server to preview skill-redesign/gallery/pilot.html locally.
 * Usage: node skill-redesign/gallery/serve.mjs [port]
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.css': 'text/css; charset=utf-8',
};

export function createGalleryServer() {
  return http.createServer((req, res) => {
    const cleanUrl = (req.url ?? '/').split('?')[0];
    const rel = cleanUrl === '/' ? 'skill-redesign/gallery/pilot.html' : decodeURIComponent(cleanUrl.replace(/^\/+/, ''));
    const fullPath = path.resolve(repoRoot, rel);
    if (!fullPath.startsWith(repoRoot) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(fullPath).pipe(res);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] ?? 4321);
  const server = createGalleryServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Pilot gallery ready at http://127.0.0.1:${port}/skill-redesign/gallery/pilot.html`);
  });
}

// Tiny static server that mimics vercel.json (per-language SPA fallback) for testing the production build,
// the service worker and the static SEO pages locally: node scripts/serve-dist.mjs [port]
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const root = 'dist/laju/browser';
const port = Number(process.argv[2] ?? 4400);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon' };

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = normalize(join(root, path));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) {
    const lang = /^\/(id|en)(\/|$)/.exec(path)?.[1] ?? 'id';
    file = extname(path) ? '' : join(root, lang, 'index.html');
  }
  if (!file || !existsSync(file)) return res.writeHead(404).end('not found');
  const headers = { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' };
  if (/ngsw|manifest/.test(file)) headers['Cache-Control'] = 'no-cache';
  res.writeHead(200, headers).end(readFileSync(file));
}).listen(port, () => console.log(`serving ${root} on http://localhost:${port}`));

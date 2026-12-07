// Serves the plain HTML samples for local development, with no dependencies:
//   npm run build && npm run serve   (at the repository root) → http://localhost:5181/samples/web/vanilla/
// Listens on 127.0.0.1 only and serves only /samples/web/ and /packages/core/dist/ from the repository.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 5181;
const PREFIXES = ['/samples/web/', '/packages/core/dist/'];
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

function send(res, status, body, type = 'text/plain; charset=utf-8', headers = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  let raw;
  let pathname;
  try {
    raw = new URL(req.url, 'http://localhost').pathname;
    pathname = decodeURIComponent(raw);
  } catch {
    return send(res, 400, 'Bad request');
  }
  if (pathname === '/') return send(res, 302, '', undefined, { Location: '/samples/web/vanilla/' });
  const normalized = path.posix.normalize(pathname);
  if (/[\0\\]/.test(normalized) || !PREFIXES.some((p) => normalized.startsWith(p))) return send(res, 404, 'Not found');

  let file = path.resolve(root, `.${normalized}`);
  if (file !== root && !file.startsWith(root + path.sep)) return send(res, 404, 'Not found');
  try {
    if (fs.statSync(file).isDirectory()) {
      if (!pathname.endsWith('/')) return send(res, 301, '', undefined, { Location: `${raw}/` });
      file = path.join(file, 'index.html');
    }
    const type = TYPES[path.extname(file).toLowerCase()];
    if (!type) return send(res, 404, 'Not found');
    const body = fs.readFileSync(file);
    send(res, 200, req.method === 'HEAD' ? undefined : body, type);
  } catch {
    send(res, 404, 'Not found');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Serving the samples on http://localhost:${port}/samples/web/vanilla/ (Ctrl+C to stop)`);
  if (!fs.existsSync(path.join(root, 'packages', 'core', 'dist'))) console.log('packages/core/dist/ is missing: run `npm run build` at the repository root first.');
});

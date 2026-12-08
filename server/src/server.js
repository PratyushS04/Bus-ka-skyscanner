// Local server: serves the web page from ../web and a JSON search API.
//   GET /api/search?from=hyderabad&to=bangalore&date=2026-12-20
// Binds to 127.0.0.1 by default: this is a learning prototype, not a public service.

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BadRequest, createSearch, createSeats } from './search.js';

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };

// Per visitor, per minute. Upstream traffic is further limited by caching and throttling.
const LIMIT_PER_MIN = 40; // searches plus seat-map taps
const hits = new Map();
function allowed(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length <= LIMIT_PER_MIN;
}

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

export function createServer({ search = createSearch(), seats = createSeats() } = {}) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname === '/api/search') {
        if (!allowed(req.socket.remoteAddress)) return send(res, 429, { error: 'Too many searches, wait a minute' });
        const q = Object.fromEntries(url.searchParams);
        return send(res, 200, await search(q));
      }
      if (url.pathname === '/api/seats') {
        if (!allowed(req.socket.remoteAddress)) return send(res, 429, { error: 'Too many requests, wait a minute' });
        try {
          return send(res, 200, await seats(Object.fromEntries(url.searchParams)));
        } catch (err) {
          if (err instanceof BadRequest) throw err;
          return send(res, 502, { error: String(err.message ?? err) });
        }
      }
      if (url.pathname === '/api/health') return send(res, 200, { ok: true });

      const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
      const file = path.resolve(WEB_ROOT, rel);
      if (!file.startsWith(WEB_ROOT + path.sep)) return send(res, 404, 'Not found', 'text/plain');
      const body = await readFile(file).catch(() => null);
      if (!body) return send(res, 404, 'Not found', 'text/plain');
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch (err) {
      if (err instanceof BadRequest) return send(res, 400, { error: err.message });
      console.error(err);
      send(res, 500, { error: 'Something went wrong' });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (Number(process.versions.node.split('.')[0]) >= 23) {
    console.warn(`Warning: Node ${process.versions.node}. redBus times out on Node 26; use Node 22 (npx -y node@22 src/server.js).`);
  }
  const port = Number(process.env.PORT ?? 8080);
  const host = process.env.HOST ?? '127.0.0.1';
  createServer().listen(port, host, () => console.log(`Bus ka Skyscanner on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
}

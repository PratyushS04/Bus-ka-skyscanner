// Polite outbound HTTP for the fare fetchers.
//
// - One normal desktop browser user agent, no rotation, no cookies, no logins.
// - At most one request at a time per host, spaced MIN_GAP_MS apart.
// - A timeout on every request.
// This is a learning prototype that calls private website endpoints. Keep traffic tiny.

import https from 'node:https';
import zlib from 'node:zlib';

export const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const MIN_GAP_MS = 1000;
const TIMEOUT_MS = 15000;

// Minimal fetch over node:https, which always speaks HTTP/1.1. Node 26's built-in fetch
// negotiates HTTP/2, and redBus drops those connections (seen 8 Dec 2026 on a Mac with Node 26;
// Node 22 was fine). Returns the parts of a fetch Response we use: ok, status, text(), json().
export function http1Fetch(url, { method = 'GET', headers = {}, body, signal } = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method, headers: { 'accept-encoding': 'gzip, deflate, br', ...headers }, signal }, (res) => {
      const enc = String(res.headers['content-encoding'] ?? '').toLowerCase();
      const stream =
        enc === 'gzip' ? res.pipe(zlib.createGunzip())
        : enc === 'deflate' ? res.pipe(zlib.createInflate())
        : enc === 'br' ? res.pipe(zlib.createBrotliDecompress())
        : res;
      const chunks = [];
      stream.on('data', (c) => chunks.push(c));
      stream.on('error', reject);
      stream.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          text: async () => text,
          json: async () => JSON.parse(text),
        });
      });
    });
    req.on('error', reject);
    if (body != null) req.write(body);
    req.end();
  });
}

const queues = new Map(); // host -> promise of the last request's end time

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Serialise requests per host with a gap between them.
async function throttled(host, fn) {
  const prev = queues.get(host) ?? Promise.resolve(0);
  let release;
  const mine = new Promise((r) => (release = r));
  queues.set(host, prev.then(() => mine));
  const lastEnd = await prev;
  const wait = lastEnd + MIN_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  try {
    return await fn();
  } finally {
    release(Date.now());
  }
}

export async function postJson(url, body, headers = {}, { fetchImpl = http1Fetch } = {}) {
  const host = new URL(url).host;
  return throttled(host, async () => {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'user-agent': USER_AGENT,
        accept: 'application/json',
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`${host} answered HTTP ${res.status}`);
    return res.json();
  });
}

// GET, returning the body as text: zingbus streams its search as several JSON objects, one per
// line, so callers parse it themselves.
export async function getText(url, headers = {}, { fetchImpl = http1Fetch } = {}) {
  const host = new URL(url).host;
  return throttled(host, async () => {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { 'user-agent': USER_AGENT, accept: 'application/json, text/plain, */*', ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`${host} answered HTTP ${res.status}`);
    return res.text();
  });
}

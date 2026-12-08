// Polite outbound HTTP for the fare fetchers.
//
// - One normal desktop browser user agent, no rotation, no cookies, no logins.
// - At most one request at a time per host, spaced MIN_GAP_MS apart.
// - A timeout on every request.
// This is a learning prototype that calls private website endpoints. Keep traffic tiny.

export const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const MIN_GAP_MS = 1000;
const TIMEOUT_MS = 15000;

// Outbound fetch: undici 7 with HTTP/2 turned off. Node 26's built-in fetch (a newer undici)
// negotiates HTTP/2 and redBus drops those streams (ERR_HTTP2_STREAM_ERROR); node:https gets
// timed out by redBus, while undici over HTTP/1.1 works (checked 8 Dec 2026 on a Mac). If the
// package isn't installed (no `npm install`), fall back to the built-in fetch, which is fine on
// Node 20 to 22.
let undiciFetch = null;
try {
  const { fetch: f, Agent } = await import('undici');
  const dispatcher = new Agent({ allowH2: false });
  undiciFetch = (url, opts) => f(url, { ...opts, dispatcher });
} catch {}
export const defaultFetch = (url, opts) => (undiciFetch ?? fetch)(url, opts);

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

export async function postJson(url, body, headers = {}, { fetchImpl = defaultFetch } = {}) {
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
export async function getText(url, headers = {}, { fetchImpl = defaultFetch } = {}) {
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

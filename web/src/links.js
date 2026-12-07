// Shared helpers for building hand-off links.

// Every outgoing link carries these so partner apps can credit bookings to us.
// redBus and IntrCity read utm_source (see docs/re/bus-apps.md).
export const UTM = {
  utm_source: 'buskaskyscanner',
  utm_medium: 'referral',
  utm_campaign: 'deeplink_mvp',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');

// Parse 'yyyy-MM-dd' (what <input type="date"> gives) into parts, without time zone surprises.
export function parseIsoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!m) throw new Error(`Bad date: ${iso}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) throw new Error(`Bad date: ${iso}`);
  return { y, m: mo, d };
}

export const fmt = {
  // 20-Dec-2026 (redBus). redBus pads the day ("07-Dec-2026") on its own site.
  ddMMMyyyy: ({ y, m, d }) => `${pad(d)}-${MONTHS[m - 1]}-${y}`,
  // 20-12-2026 (AbhiBus)
  ddMMyyyy: ({ y, m, d }) => `${pad(d)}-${pad(m)}-${y}`,
  // 20-12-2026 without padding (IntrCity web uses 7-12-2026)
  dMyyyy: ({ y, m, d }) => `${d}-${m}-${y}`,
  // 2026-12-20 (zingbus)
  iso: ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`,
};

export function slugify(name) {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// Build a URL from a base and params, then add the UTM tags.
export function buildUrl(base, params = {}) {
  const url = new URL(base);
  for (const [k, v] of Object.entries({ ...params, ...UTM })) url.searchParams.set(k, String(v));
  return url.toString();
}

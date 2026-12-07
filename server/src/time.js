// Times are kept as local India time strings 'YYYY-MM-DDTHH:MM' (no zone), which is what
// both apps show. Comparing two of them is plain minute arithmetic.

export function localFromSpace(s) {
  // '2026-12-20 21:00:00' -> '2026-12-20T21:00'
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(s ?? '');
  return m ? `${m[1]}T${m[2]}` : null;
}

export function localFromEpochIST(sec) {
  if (!Number.isFinite(sec)) return null;
  const d = new Date((sec + 5.5 * 3600) * 1000);
  return d.toISOString().slice(0, 16);
}

export function toMinutes(local) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local ?? '');
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000;
}

export function minutesBetween(a, b) {
  return toMinutes(b) - toMinutes(a);
}

export function addMinutes(local, min) {
  const t = toMinutes(local);
  if (!Number.isFinite(t)) return null;
  return new Date((t + min) * 60000).toISOString().slice(0, 16);
}

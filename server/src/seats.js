// Seat prices by type (seater / sleeper) for one bus, from each app's seat map.
// Fetched only when someone taps a bus, so it's one extra call per app per tap.

export function summarizeSeats(seats) {
  const out = {};
  for (const type of ['seater', 'sleeper']) {
    const all = seats.filter((s) => s.type === type && s.fare > 0);
    if (!all.length) continue;
    const open = all.filter((s) => s.available);
    const fares = (open.length ? open : all).map((s) => s.fare);
    out[type] = {
      min: Math.min(...fares),
      max: Math.max(...fares),
      available: open.length,
      total: all.length,
    };
  }
  return out;
}

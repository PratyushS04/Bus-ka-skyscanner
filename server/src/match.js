// Match the same bus across apps: same operator (after cleaning up the name), same AC/non-AC and
// sleeper or not, departure from the first boarding point within a few
// minutes, and a similar fare. Operators often run several buses at the same minute (BigBus has
// four 17:00 departures at ₹1,700 to ₹4,500), so among candidates the closest time and then the
// closest fare wins, and fares more than MAX_FARE_RATIO apart are never paired.
// Example from 20 Dec 2026, Hyderabad -> Bangalore: "VSR Tours and Travels" 21:00 on redBus is
// "VSR Tours & Travels" 21:00 on AbhiBus.

import { toMinutes } from './time.js';

export const MAX_GAP_MIN = 15;
export const MAX_FARE_RATIO = 1.3;

const NOISE = new Set([
  'travels', 'travel', 'tours', 'tour', 'and', 'pvt', 'ltd', 'private', 'limited',
  'bus', 'buses', 'the', 'transport', 'transports', 'roadways', 'co', 'company',
]);

export function normalizeOperator(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\(.*?\)/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !NOISE.has(w))
    .join('');
}

export function sameOperator(a, b) {
  const x = normalizeOperator(a);
  const y = normalizeOperator(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 4 && long.startsWith(short);
}

// Group buses from all providers. Returns [{ operator, busType, departure, ..., offers: [bus, ...] }]
// with at most one offer per provider in each group.
export function matchBuses(lists) {
  const groups = [];
  for (const list of lists) {
    // Candidate pairs (group, bus) for this provider, closest departure first.
    const pairs = [];
    list.forEach((bus, bi) => {
      groups.forEach((g, gi) => {
        if (g.offers.some((o) => o.provider === bus.provider)) return;
        if (g.ac !== bus.ac || g.sleeper !== bus.sleeper) return;
        if (!sameOperator(g.operator, bus.operator)) return;
        const gap = Math.abs(toMinutes(g.departure) - toMinutes(bus.departure));
        if (!(gap <= MAX_GAP_MIN)) return;
        const a = g.offers[0].price.base;
        const b = bus.price.base;
        const ratio = Math.max(a, b) / Math.min(a, b);
        // State buses (RTC) are priced differently by each app (see providers/abhibus.js), so
        // their fares can't confirm a match; time, AC and sleeper have to do.
        const rtc = g.offers[0].rtc || bus.rtc;
        if (!rtc && !(ratio <= MAX_FARE_RATIO)) return;
        // 1 minute of departure gap counts like a 1% fare difference.
        // Seater flags differ in how apps label mixed buses, so a mismatch is a penalty, not a veto.
        pairs.push({ bi, gi, cost: gap + (rtc ? 0 : (ratio - 1) * 100) + (g.seater !== bus.seater ? 10 : 0) });
      });
    });
    pairs.sort((a, b) => a.cost - b.cost);
    const usedBus = new Set();
    const usedGroup = new Set();
    for (const { bi, gi } of pairs) {
      if (usedBus.has(bi) || usedGroup.has(gi)) continue;
      usedBus.add(bi);
      usedGroup.add(gi);
      groups[gi].offers.push(list[bi]);
    }
    list.forEach((bus, bi) => {
      if (usedBus.has(bi)) return;
      groups.push({
        operator: bus.operator,
        busType: bus.busType,
        departure: bus.departure,
        arrival: bus.arrival,
        durationMin: bus.durationMin,
        ac: bus.ac,
        sleeper: bus.sleeper,
        seater: bus.seater,
        offers: [bus],
      });
    });
  }
  for (const g of groups) {
    g.offers.sort((a, b) => a.price.total - b.price.total);
    g.best = { provider: g.offers[0].provider, total: g.offers[0].price.total };
    // No saving claim when a price is known to be incomplete.
    g.caveat = g.offers.find((o) => o.caveat)?.caveat ?? null;
    g.saving = g.offers.length > 1 && !g.caveat ? g.offers[g.offers.length - 1].price.total - g.offers[0].price.total : 0;
  }
  groups.sort((a, b) => a.best.total - b.best.total || toMinutes(a.departure) - toMinutes(b.departure));
  return groups;
}

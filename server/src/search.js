import { findCity } from '../../web/src/cities.js';
import { parseIsoDate } from '../../web/src/links.js';
import { createCache } from './cache.js';
import { matchBuses } from './match.js';
import { fetchRedbus, fetchRedbusSeats } from './providers/redbus.js';
import { fetchAbhibus, fetchAbhibusSeats } from './providers/abhibus.js';
import { fetchIntrcity } from './providers/intrcity.js';
import { fetchZingbus } from './providers/zingbus.js';
import { fetchVrl } from './providers/vrl.js';

export const FARE_PROVIDERS = [
  { id: 'redbus', name: 'redBus', fetch: fetchRedbus },
  { id: 'abhibus', name: 'AbhiBus', fetch: fetchAbhibus },
  { id: 'intrcity', name: 'IntrCity SmartBus', fetch: fetchIntrcity },
  { id: 'zingbus', name: 'zingbus', fetch: fetchZingbus },
  { id: 'vrl', name: 'VRL Travels', fetch: fetchVrl },
];

export class BadRequest extends Error {}

export function createSearch({ providers = FARE_PROVIDERS, cache = createCache(), post, get } = {}) {
  const opts = { ...(post ? { post } : {}), ...(get ? { get } : {}) };
  return async function search({ from: fromSlug, to: toSlug, date: iso }) {
    const from = findCity(fromSlug);
    const to = findCity(toSlug);
    if (!from || !to) throw new BadRequest('Unknown city');
    if (from === to) throw new BadRequest('Pick two different cities');
    let date;
    try {
      date = parseIsoDate(iso);
    } catch {
      throw new BadRequest('Bad date, use yyyy-MM-dd');
    }

    const results = await Promise.allSettled(
      providers.map((p) =>
        cache.get(`${p.id}|${from.slug}|${to.slug}|${iso}`, () => p.fetch(from, to, date, opts)),
      ),
    );

    const status = {};
    const lists = [];
    results.forEach((r, i) => {
      const p = providers[i];
      if (r.status === 'fulfilled') {
        const { buses, note } = r.value.value;
        status[p.id] = { name: p.name, ok: true, count: buses.length, cached: r.value.cached, fetchedAt: new Date(r.value.at).toISOString(), note };
        lists.push(buses);
      } else {
        status[p.id] = { name: p.name, ok: false, count: 0, error: String(r.reason?.message ?? r.reason) };
      }
    });

    const buses = matchBuses(lists);
    return {
      from: { slug: from.slug, name: from.name },
      to: { slug: to.slug, name: to.name },
      date: iso,
      providers: status,
      matched: buses.filter((b) => b.offers.length > 1).length,
      buses,
    };
  };
}

// Seat prices by type for one bus on one app. Query comes from an offer's seatQuery plus the
// search's from/to/date. IDs must be plain numbers: nothing else is passed upstream.
export function createSeats({ cache = createCache({ ttlMs: 2 * 60 * 1000 }), post } = {}) {
  const opts = post ? { post } : {};
  const num = (v) => {
    if (!/^\d{1,15}$/.test(String(v ?? ''))) throw new BadRequest('Bad bus id');
    return String(v);
  };
  return async function seats(q) {
    if (q.provider === 'abhibus') {
      const serviceId = num(q.serviceId);
      const { value } = await cache.get(`abhibus|${serviceId}`, () => fetchAbhibusSeats({ serviceId }, opts));
      return { provider: 'abhibus', seats: value };
    }
    if (q.provider === 'redbus') {
      const from = findCity(q.from);
      const to = findCity(q.to);
      if (!from?.redbus || !to?.redbus) throw new BadRequest('Unknown city');
      let date;
      try {
        date = parseIsoDate(q.date);
      } catch {
        throw new BadRequest('Bad date, use yyyy-MM-dd');
      }
      const opId = num(q.opId);
      const routeId = num(q.routeId);
      const { value } = await cache.get(`redbus|${routeId}|${q.date}`, () =>
        fetchRedbusSeats(from, to, date, { opId, routeId }, opts),
      );
      return { provider: 'redbus', seats: value };
    }
    throw new BadRequest('Unknown provider');
  };
}

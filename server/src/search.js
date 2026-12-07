import { findCity } from '../../web/src/cities.js';
import { parseIsoDate } from '../../web/src/links.js';
import { createCache } from './cache.js';
import { matchBuses } from './match.js';
import { fetchRedbus } from './providers/redbus.js';
import { fetchAbhibus } from './providers/abhibus.js';

export const FARE_PROVIDERS = [
  { id: 'redbus', name: 'redBus', fetch: fetchRedbus },
  { id: 'abhibus', name: 'AbhiBus', fetch: fetchAbhibus },
];

export class BadRequest extends Error {}

export function createSearch({ providers = FARE_PROVIDERS, cache = createCache(), post } = {}) {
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
        cache.get(`${p.id}|${from.slug}|${to.slug}|${iso}`, () => p.fetch(from, to, date, post ? { post } : {})),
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

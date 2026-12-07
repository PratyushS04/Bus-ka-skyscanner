import redbus from './redbus.js';
import abhibus from './abhibus.js';
import intrcity from './intrcity.js';
import zingbus from './zingbus.js';

// A provider is a plain object:
//   id, name, androidPackage
//   searchUrl(fromCity, toCity, {y, m, d}) -> string | null   (null = no ID for one of the cities)
//
// Later, for live fares, add an optional
//   async fetchFares(fromCity, toCity, date) -> [{ operator, departure, baseFare, gst, fee, coupon, total, url }]
// and the UI can show prices next to each button. No provider fetches anything today.
//
// Not added yet: VRL Travels. Its app link (vrlbus.in/availbleroutes) has unconfirmed query params.
export const PROVIDERS = [redbus, abhibus, intrcity, zingbus];

export function buildLinks(from, to, date) {
  return PROVIDERS.map((p) => ({ provider: p, url: p.searchUrl(from, to, date) }));
}

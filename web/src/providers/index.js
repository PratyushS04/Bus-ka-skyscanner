import redbus from './redbus.js';
import abhibus from './abhibus.js';
import intrcity from './intrcity.js';
import zingbus from './zingbus.js';
import vrl from './vrl.js';

// A provider is a plain object:
//   id, name, androidPackage
//   searchUrl(fromCity, toCity, {y, m, d}) -> string | null   (null = no ID for one of the cities)
//   dateInLink (optional, default true): false when the app's link can't carry the date
//
// Later, for live fares, add an optional
//   async fetchFares(fromCity, toCity, date) -> [{ operator, departure, baseFare, gst, fee, coupon, total, url }]
// and the UI can show prices next to each button. No provider fetches anything today.
export const PROVIDERS = [redbus, abhibus, intrcity, zingbus, vrl];

export function buildLinks(from, to, date) {
  return PROVIDERS.map((p) => ({ provider: p, url: p.searchUrl(from, to, date) }));
}

import { buildUrl, fmt, slugify } from '../links.js';

// https://www.zingbus.com/bus-tickets/delhi-to-manali-bus-route?date=2026-12-20
// The app's /searchPage?fromCity=..&toCity=..&tripDate=.. link 404s on the website,
// so we use the route page, which the app also claims and which honours ?date=.
export default {
  id: 'zingbus',
  name: 'zingbus',
  androidPackage: 'com.zingbusbtoc.zingbus',
  searchUrl(from, to, date) {
    if (!from.zingbus || !to.zingbus) return null;
    return buildUrl(
      `https://www.zingbus.com/bus-tickets/${slugify(from.zingbus.name)}-to-${slugify(to.zingbus.name)}-bus-route`,
      { date: fmt.iso(date) },
    );
  },
};

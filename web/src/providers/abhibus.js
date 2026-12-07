import { buildUrl, fmt } from '../links.js';

// https://www.abhibus.com/bus_search/Hyderabad/3/Bangalore/7/20-12-2026/O  (O = one-way)
export default {
  id: 'abhibus',
  name: 'AbhiBus',
  androidPackage: 'com.app.abhibus',
  searchUrl(from, to, date) {
    if (!from.abhibus || !to.abhibus) return null;
    const seg = (s) => encodeURIComponent(s);
    return buildUrl(
      `https://www.abhibus.com/bus_search/${seg(from.abhibus.name)}/${from.abhibus.id}/${seg(to.abhibus.name)}/${to.abhibus.id}/${fmt.ddMMyyyy(date)}/O`,
    );
  },
};

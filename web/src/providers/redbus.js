import { buildUrl, fmt } from '../links.js';

// https://www.redbus.in/search?fromCityId=124&toCityId=122&fromCityName=..&toCityName=..&doj=20-Dec-2026
// Opens the redBus app (verified App Link) or the redbus.in results page.
export default {
  id: 'redbus',
  name: 'redBus',
  androidPackage: 'in.redbus.android',
  searchUrl(from, to, date) {
    if (!from.redbus || !to.redbus) return null;
    return buildUrl('https://www.redbus.in/search', {
      fromCityId: from.redbus.id,
      toCityId: to.redbus.id,
      fromCityName: from.redbus.name,
      toCityName: to.redbus.name,
      doj: fmt.ddMMMyyyy(date),
    });
  },
};

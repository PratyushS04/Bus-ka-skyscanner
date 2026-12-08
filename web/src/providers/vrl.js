import { buildUrl } from '../links.js';

// https://www.vrlbus.in/vrl-bus-from-hyderabad-to-bangalore
// VRL's website keeps the travel date out of the URL: the date lives in the server session (set
// by a JSON POST to /DataBinding.aspx/JournyModify_V2), the route page opens on today, and the
// site reads only utm_* params. So the link opens the route and the user picks the date there.
// Live fares still work: the server makes that POST itself (server/src/providers/vrl.js).
// The VRL app claims links starting with /vrl (pathPrefix in its manifest).
export default {
  id: 'vrl',
  name: 'VRL Travels',
  androidPackage: 'vrlbus.in.vrltravels',
  dateInLink: false,
  searchUrl(from, to) {
    if (!from.vrl || !to.vrl) return null;
    return buildUrl(`https://www.vrlbus.in/vrl-bus-from-${from.vrl.slug}-to-${to.vrl.slug}`);
  },
};

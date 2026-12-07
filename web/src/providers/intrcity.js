import { buildUrl, fmt } from '../links.js';

// https://www.intrcity.com/bus-booking/hyderabad-to-pune-buses?from_code=1003666&to_code=1003924&doj=20-12-2026
// The app's own /bus-selection/... link 404s on the website, so we use /bus-booking,
// which the app also claims (it's in its manifest) and which works on the web too.
export default {
  id: 'intrcity',
  name: 'IntrCity SmartBus',
  androidPackage: 'bus.tickets.intrcity',
  searchUrl(from, to, date) {
    if (!from.intrcity || !to.intrcity) return null;
    return buildUrl(`https://www.intrcity.com/bus-booking/${from.slug}-to-${to.slug}-buses`, {
      from_code: from.intrcity.id,
      to_code: to.intrcity.id,
      doj: fmt.dMyyyy(date),
    });
  },
};


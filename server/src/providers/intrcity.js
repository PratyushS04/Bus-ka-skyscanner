// IntrCity SmartBus fares from the call intrcity.com's route page makes (found 8 Dec 2026):
//   GET https://food1.railyatri.in/redbus/get-smart-bus-trips.json?source={id}&destination={id}
//       &doj=dd-MM-yyyy&device_type_id=6&is_new_reduce_basefare=1&app_type=1&new_srp=true
// (IntrCity runs on RailYatri's backend; "redbus" in the path is just their name for it.)
// No cookies, no login.
//
// Price, checked against IntrCity's own review page (the step before payment, no login) on
// 8 Dec 2026 for Hyderabad → Bangalore, 20 Dec, 23:45, seat 6G: "Bus Fare ₹1,249, GST ₹62.45,
// Payable Amount ₹1,311". The search result already carries that split per bus in
// fareDetails (baseFare, serviceTaxAbsolute, operatorServiceChargeAbsolute), so the search
// price is the checkout price. There were no guest coupons (the seat-layout coupon list was
// empty). The "Savings Card" price IntrCity preselects (10% off) needs a paid card, so it's
// not counted.
//
// Private, undocumented endpoint: learning prototype only. See server/README.md.

import { getText } from '../http.js';
import { fmt } from '../../../web/src/links.js';
import intrcityLinks from '../../../web/src/providers/intrcity.js';
import { finalPrice, GST_RATE } from '../price.js';
import { addMinutes } from '../time.js';

const SEARCH_URL = 'https://food1.railyatri.in/redbus/get-smart-bus-trips.json';

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function typeFromTiers(tiers) {
  const t = tiers ?? {};
  const out = {};
  if (t.shared_seater?.min_fare) out.seater = num(t.shared_seater.min_fare);
  const sleepers = [t.shared_sleeper?.min_fare, t.single_seater_sleeper_data?.min_fare].map(num).filter((x) => x > 0);
  if (sleepers.length) out.sleeper = Math.min(...sleepers);
  return Object.keys(out).length ? out : null;
}

export function parseTrip(t, searchUrl) {
  const details = (t.fareDetails ?? []).filter((f) => num(f.baseFare) > 0);
  const listed = [...details.map((f) => num(f.baseFare)), num(t.min_fare_value)].filter((x) => x > 0);
  if (!listed.length) return null;
  const base = Math.min(...listed);
  const fd = details.find((f) => num(f.baseFare) === base);
  const ac = String(t.AC) === 'true' || t.AC === true;
  // Tax and operator charge exactly as IntrCity lists them for this fare; 5% if the row is missing.
  const gst = fd ? num(fd.serviceTaxAbsolute) : ac ? Math.round(base * GST_RATE * 100) / 100 : 0;
  const fee = (fd ? num(fd.operatorServiceChargeAbsolute) : 0) + num(t.other_charges_amount);
  const departure = /^\d{2}:\d{2}$/.test(t.departureTime ?? '') && t.doj ? `${t.doj}T${t.departureTime}` : null;
  const durationMin = num(t.durationTime) || null;
  return {
    provider: 'intrcity',
    providerBusId: String(t.id),
    operator: t.travels || 'IntrCity SmartBus',
    busType: t.busType,
    departure,
    arrival: departure && durationMin ? addMinutes(departure, durationMin) : null,
    durationMin,
    ac,
    sleeper: !!t.sleeper,
    seater: !!t.seater,
    seatsLeft: t.availableSeats != null ? num(t.availableSeats) : null,
    rating: t.rating ?? null,
    rtc: false,
    discountLabel: null,
    price: finalPrice({ base, ac, gst, gstKnown: !!fd, fee, feeKnown: !!fd }),
    typeFrom: typeFromTiers(t.multi_tier_data),
    bookUrl: searchUrl,
    bookHint: 'Opens this route and date on IntrCity.',
    seatQuery: null,
    caveat: null,
  };
}

export async function fetchIntrcity(from, to, date, { get = getText } = {}) {
  if (!from.intrcity || !to.intrcity) return { buses: [], note: 'IntrCity has no ID for this city' };
  const q = new URLSearchParams({
    source: from.intrcity.id,
    destination: to.intrcity.id,
    doj: fmt.ddMMyyyy(date),
    device_type_id: '6',
    is_new_reduce_basefare: '1',
    app_type: '1',
    new_srp: 'true',
    bp_ids: '',
    dp_ids: '',
  });
  const res = JSON.parse(await get(`${SEARCH_URL}?${q}`));
  if (res?.success === false && !res?.availableTrips) throw new Error('IntrCity search failed');
  const searchUrl = intrcityLinks.searchUrl(from, to, date);
  const buses = (res?.availableTrips ?? []).map((t) => parseTrip(t, searchUrl)).filter(Boolean);
  return buses.length ? { buses } : { buses, note: 'no IntrCity buses on this route and date' };
}

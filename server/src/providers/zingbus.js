// zingbus fares from the call zingbus.com's route page makes (found 8 Dec 2026):
//   GET https://www.zingbus.com/v1/search/zingbus/buses/?fromCity={Name}&toCity={Name}&tripDate=yyyy-MM-dd
//       &isGdsAllowed=true&isFmcAllowed=true&demandSource=B2CWEB
// The body is several JSON objects, one per line ({tripMetaData, trips}, then {trips} per bus).
// No cookies, no login. zingbus sells its own branded buses; its "marketplace" call returned no
// other operators on Delhi → Manali or Hyderabad → Bangalore, so we skip it.
//
// Price, checked against zingbus's checkout API (GET /v1/search/bus/route/checkout, no login) on
// three Delhi → Manali buses for 20 Dec 2026:
//   gstFare (the fare before tax, despite the name) − auto coupon (EARLY, 20%) + 5% GST on the
//   rest (rounded to the rupee) + ₹49 convenience fee + ₹9 GST on it = totalPayablePrice.
//   e.g. ₹2,899 − ₹580 + ₹116 + ₹49 + ₹9 = ₹2,493.
// zingbus's own list shows a lower price because it also takes off ₹75-100 "zingprime", a paid
// membership, and leaves out GST and the fee.
//
// Private, undocumented endpoint: learning prototype only. See server/README.md.

import { getText } from '../http.js';
import { fmt } from '../../../web/src/links.js';
import zingbusLinks from '../../../web/src/providers/zingbus.js';
import { finalPrice, GST_RATE } from '../price.js';
import { localFromEpochIST } from '../time.js';

const SEARCH_URL = 'https://www.zingbus.com/v1/search/zingbus/buses/';
export const CONVENIENCE_FEE = 49;
export const CONVENIENCE_FEE_GST = 9;

// Several JSON documents, one per line. Lines that don't parse are skipped.
export function parseStream(text) {
  const trips = [];
  for (const line of String(text ?? '').split('\n')) {
    if (!line.trim()) continue;
    try {
      trips.push(...(JSON.parse(line).trips ?? []));
    } catch {}
  }
  return trips;
}

export function couponDiscount(t, base) {
  const v = Number(t.couponValue);
  if (!t.couponCode || !Number.isFinite(v) || v <= 0) return 0;
  const off = t.couponType === 'PERCENTAGE' ? Math.round((base * v) / 100) : v;
  return Math.min(off, base);
}

export function parseTrip(t, searchUrl) {
  const base = Number(t.gstFare);
  if (!Number.isFinite(base) || base <= 0) return null;
  const discount = couponDiscount(t, base);
  const ac = t.isAc !== false;
  const gst = ac ? Math.round((base - discount) * GST_RATE) : 0;
  const departure = localFromEpochIST(Number(t.startTimeInMills) / 1000);
  const arrival = localFromEpochIST(Number(t.endTimeInMills) / 1000);
  // Checked on direct zingbus trips. "First mile connecting" trips (a cab to the bus) wouldn't
  // open in the checkout API, so we price them the same way but mark the price as an estimate.
  const checked = t.tripInventoryType === 'ZINGBUS';
  return {
    provider: 'zingbus',
    providerBusId: String(t.id),
    operator: 'zingbus',
    busType: t.type ?? t.name ?? t.brandName,
    departure,
    arrival,
    durationMin: Number.isFinite(t.startTimeInMills) && Number.isFinite(t.endTimeInMills) ? Math.round((t.endTimeInMills - t.startTimeInMills) / 60000) : null,
    ac,
    sleeper: !!t.availableSeatType?.SLEEPER,
    seater: !!t.availableSeatType?.SEATER,
    seatsLeft: t.seatsAvailable ?? null,
    rating: null,
    rtc: false,
    discountLabel: discount ? `auto-applied code ${t.couponCode}` : null,
    price: finalPrice({ base, discount, ac, gst, gstKnown: checked, fee: CONVENIENCE_FEE + CONVENIENCE_FEE_GST, feeKnown: checked }),
    feeLabel: `₹${CONVENIENCE_FEE} + ₹${CONVENIENCE_FEE_GST} GST`,
    bookUrl: searchUrl,
    bookHint: 'Opens this route and date on zingbus.',
    seatQuery: null,
    caveat: null,
  };
}

export async function fetchZingbus(from, to, date, { get = getText } = {}) {
  if (!from.zingbus || !to.zingbus) return { buses: [], note: 'zingbus has no buses listed for this city' };
  const q = new URLSearchParams({
    fromCity: from.zingbus.name,
    toCity: to.zingbus.name,
    tripDate: fmt.iso(date),
    isGdsAllowed: 'true',
    isFmcAllowed: 'true',
    demandSource: 'B2CWEB',
  });
  const text = await get(`${SEARCH_URL}?${q}`);
  if (/^\s*{"statusCode":"error"/.test(text)) throw new Error('zingbus search failed');
  const searchUrl = zingbusLinks.searchUrl(from, to, date);
  const buses = parseStream(text)
    .filter((t) => t.busStatus !== 'soldout')
    .map((t) => parseTrip(t, searchUrl))
    .filter(Boolean);
  return buses.length ? { buses } : { buses, note: 'no zingbus buses on this route and date' };
}

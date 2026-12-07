// AbhiBus fares from the same call abhibus.com's search page makes (found 7 Dec 2026):
//   POST https://www.abhibus.com/buslist/v3/services
//   headers: x-app-name: nextgenweb
//   body: {source, sourceid, destination, destinationid, jdate: yyyy-MM-dd, prd: 'mobile', ...}
// No cookies, no login. fares.offerPrice is the price after offers AbhiBus applies for a guest
// (its "Flash Offer" and auto-applied coupon), so we use fare − offerPrice as the discount.
//
// Private, undocumented endpoint: learning prototype only. See server/README.md.

import { postJson } from '../http.js';
import { fmt } from '../../../web/src/links.js';
import abhibusLinks from '../../../web/src/providers/abhibus.js';
import { finalPrice } from '../price.js';
import { addMinutes, localFromEpochIST, localFromSpace } from '../time.js';

const SEARCH_URL = 'https://www.abhibus.com/buslist/v3/services';
const API_VERSION = '118'; // what the website sent on 7 Dec 2026

export function parseService(s, bookUrl, { rtc = false } = {}) {
  const f = s.fares ?? {};
  const fares = [f.fare, ...(f.fareList ?? [])].map(Number).filter((x) => Number.isFinite(x) && x > 0);
  if (!fares.length) return null;
  const base = Math.round(Math.min(...fares));
  const offer = Number(f.offerPrice);
  const discount = Number.isFinite(offer) && offer > 0 && offer < base ? base - offer : 0;
  // busTypeMapID: 1 = AC, 2 = non-AC, 3 = seater, 4 = sleeper (matches their filter list).
  const types = String(s.busTypeMapID ?? '').split(',');
  const ac = types.includes('1');
  const t = s.timings ?? {};
  const departure = localFromSpace(t.startTimeDateFormat) ?? localFromEpochIST(t.startTimestamp);
  // arriveTimestamp is not a true epoch (it's IST wall time read as UTC), so add travelTime instead.
  const tt = /^(\d+):(\d{2})/.exec(t.travelTime ?? '');
  const durationMin = tt ? Number(tt[1]) * 60 + Number(tt[2]) : null;
  const arrival = departure && durationMin != null ? addMinutes(departure, durationMin) : null;
  const coupons = Object.values(s.edgeConfig ?? {})
    .filter((e) => e.coupon && e.loginRequired === '0')
    .map((e) => e.coupon);
  const discountLabel = discount
    ? [s.discountMsg || null, coupons.length ? `auto-applied ${coupons.join(', ')}` : null].filter(Boolean).join(' · ') || 'AbhiBus offer'
    : null;
  return {
    provider: 'abhibus',
    providerBusId: String(s.serviceKey ?? s.serviceId),
    operator: s.travelerAgentName,
    busType: s.busTypeName,
    departure,
    arrival,
    durationMin,
    ac,
    sleeper: types.includes('4'),
    seater: types.includes('3'),
    seatsLeft: s.seatStats?.availableSeats ?? null,
    rating: s.rating ?? null,
    rtc,
    discountLabel,
    price: finalPrice({ base, discount, ac }),
    // Checked 7 Dec 2026: AbhiBus lists state transport (RTC) fares 15-30% below redBus for the
    // same bus, on non-AC buses too, so it isn't GST. Its seat layout has tollFee / levyFee /
    // serviceFee fields, so the checkout likely adds these. Flag it rather than claim a saving.
    caveat: rtc ? 'State bus: AbhiBus adds RTC fees (toll, levy, reservation) at checkout, so the real price is likely higher' : null,
    bookUrl,
  };
}

export async function fetchAbhibus(from, to, date, { post = postJson } = {}) {
  if (!from.abhibus || !to.abhibus) return { buses: [], note: 'AbhiBus has no ID for this city' };
  const bookUrl = abhibusLinks.searchUrl(from, to, date);
  const res = await post(
    SEARCH_URL,
    {
      source: from.abhibus.name,
      sourceid: from.abhibus.id,
      destination: to.abhibus.name,
      destinationid: to.abhibus.id,
      jdate: fmt.iso(date),
      prd: 'mobile',
      filters: '1',
      isReturnJourney: '0',
      version: API_VERSION,
    },
    { 'x-app-name': 'nextgenweb' },
  );
  if (res?.status && res.status !== 'success') throw new Error(`AbhiBus: ${res.message ?? res.status}`);
  const rtcOps = new Set(Object.entries(res?.operators ?? {}).filter(([, o]) => Number(o.isRTC) === 1 || o.isGovtOperator === '1').map(([id]) => id));
  const buses = (res?.services ?? []).map((s) => parseService(s, bookUrl, { rtc: rtcOps.has(String(s.operatorId)) || /rtc\b/i.test(s.travelerAgentName ?? '') })).filter(Boolean);
  return { buses };
}

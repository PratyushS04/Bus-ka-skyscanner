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
import { summarizeSeats } from '../seats.js';

const SEARCH_URL = 'https://www.abhibus.com/buslist/v3/services';
const SEAT_LAYOUT = 'https://www.abhibus.com/seatlayout/v1/getSeatLayout';
const API_VERSION = '118'; // what the website sent on 7 Dec 2026

// abhibus.com's search page reads ?serviceKey={serviceId} and opens that bus's seat picker
// straight away (checked 7 Dec 2026).
export function busBookUrl(searchUrl, serviceId) {
  if (!searchUrl || !serviceId) return searchUrl;
  const u = new URL(searchUrl);
  u.searchParams.set('serviceKey', serviceId);
  return u.toString();
}

// Cheapest listed fare per seat type, straight from the search result (no extra call).
export function typeFromFares(splitFares) {
  const sf = splitFares ?? {};
  const out = {};
  if (sf.seater?.fare) out.seater = Number(sf.seater.fare);
  const sleepers = [sf.singleSleeper?.fare, sf.sharedSleeper?.fare].map(Number).filter((x) => x > 0);
  if (sleepers.length) out.sleeper = Math.min(...sleepers);
  return Object.keys(out).length ? out : null;
}

export function parseService(s, searchUrl, { rtc = false } = {}) {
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
    typeFrom: typeFromFares(s.splitFares),
    bookUrl: busBookUrl(searchUrl, s.serviceId),
    bookHint: 'Opens this bus\'s seat picker on AbhiBus.',
    seatQuery: s.serviceId ? { provider: 'abhibus', serviceId: s.serviceId } : null,
    // Checked 7 Dec 2026: AbhiBus lists state transport (RTC) fares 15-30% below redBus for the
    // same bus, on non-AC buses too, so it isn't GST. Its seat layout has tollFee / levyFee /
    // serviceFee fields, so the checkout likely adds these. Flag it rather than claim a saving.
    caveat: rtc ? 'State bus: AbhiBus adds RTC fees (toll, levy, reservation) at checkout, so the real price is likely higher' : null,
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

// Seat type for each seat. The layout hash lists seats in the same order as seats.{deck}:
// e.g. lower "1L4S1L4S..." = 1 lower berth, 4 seats, ...; upper "18U" = 18 upper berths.
// L and U are sleeper berths, S is a seat; other letters (E, D, X, B) are gaps, door, driver.
function deckTypes(hash, count) {
  const types = [];
  for (const [, n, kind] of String(hash ?? '').matchAll(/(\d+)([A-Z])/g)) {
    if (!'LSU'.includes(kind)) continue;
    for (let i = 0; i < Number(n); i++) types.push(kind === 'S' ? 'seater' : 'sleeper');
  }
  return types.length === count ? types : null;
}

export function parseAbhibusSeats(res) {
  const out = [];
  for (const [deck, entries] of Object.entries(res?.seatsMap ?? {})) {
    const order = res?.seats?.[deck] ?? entries.map(([id]) => id);
    const types = deckTypes(res?.layouts?.[deck]?.hash, order.length);
    const typeOf = new Map(order.map((id, i) => [id, types?.[i]]));
    for (const [id, seat] of entries) {
      // Fallback when the hash doesn't line up: upper deck and "L"/"U" ids are berths.
      const type = typeOf.get(id) ?? (deck === 'upper' || /^[LU]|[LU]$/i.test(id) ? 'sleeper' : 'seater');
      out.push({ id, type, fare: Number(seat?.fare) || 0, available: seat?.isBooked === false });
    }
  }
  return out.filter((s) => s.fare > 0);
}

export async function fetchAbhibusSeats({ serviceId }, { post = postJson } = {}) {
  const res = await post(
    SEAT_LAYOUT,
    { serviceId: Number(serviceId), prd: 'mobile', isReturnJourney: false, version: Number(API_VERSION) },
    { 'x-app-name': 'nextgenweb' },
  );
  const seats = parseAbhibusSeats(res);
  if (!seats.length) throw new Error('AbhiBus returned no seat map for this bus');
  return summarizeSeats(seats);
}

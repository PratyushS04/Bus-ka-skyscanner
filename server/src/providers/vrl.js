// VRL Travels fares from the call vrlbus.in's own "Modify search" makes (found 8 Dec 2026):
//   POST https://www.vrlbus.in/DataBinding.aspx/JournyModify_V2
//   body {paraJournyDetails: {FromCityID, ToCityID, JourneyDate: 'dd-MM-yyyy', TripType: 0, ...}}
// The answer is {d: {isUrlExpired, data: '<JSON string>'}}, and data.data is the bus list.
// No cookies, no login: it answers the same with credentials left out. City IDs come from
// POST /DataBinding.aspx/Get_CityPair (CM_CityID of the rows with IsPickup 0).
//
// Why the Book link can't carry the date: the website keeps the date in the server session,
// set by this same POST, and the route page /vrl-bus-from-{a}-to-{b} reads only utm_* from
// its URL. A link from another site can't set that session (it needs a JSON POST with VRL's
// cookie), so the Book button opens VRL's route page and the user picks the date there.
//
// Price, checked 8 Dec 2026 against VRL's seat map (POST GetSeatArrangementDetails
// {RNumber: ReferenceNumber}, no login) for Bangalore → Hubli, 20 Dec:
//   SeatRate ₹3,392 = BaseFare ₹3,230 + GST ₹162 (5%, rounded up), OnlineCharge ₹0,
//   already after VRL's own discount (OriginalSeatRate ₹3,800, DiscountAmount ₹570 off the
//   pre-tax fare). Non-AC: SeatRate = BaseFare, no GST.
// The search lists the same numbers per seat category in six slots (AcSeat, AcSleeper,
// AcSlumber, NonAcSeat, NonAcSleeper, NonAcSlumber: Rate = Base + ServiceTax). VRL reuses
// the slots as fare tiers, so we take the cheapest non-zero one. The payment page itself
// wasn't reached (that step holds a seat), so the fee stays marked as unchecked.
//
// Private, undocumented endpoint: learning prototype only. See server/README.md.

import { postJson } from '../http.js';
import { fmt } from '../../../web/src/links.js';
import vrlLinks from '../../../web/src/providers/vrl.js';
import { finalPrice } from '../price.js';
import { addMinutes } from '../time.js';

const SEARCH_URL = 'https://www.vrlbus.in/DataBinding.aspx/JournyModify_V2';
const SLOTS = ['AcSeat', 'AcSleeper', 'AcSlumber', 'NonAcSeat', 'NonAcSleeper', 'NonAcSlumber'];
// Tax and base field names per slot (VRL abbreviates them differently).
const TAX = { AcSeat: 'AcSeatServiceTax', AcSleeper: 'AcSlpServiceTax', AcSlumber: 'AcSlmbServiceTax', NonAcSeat: 'NonAcSeatServiceTax', NonAcSleeper: 'NonAcSlpServiceTax', NonAcSlumber: 'NonAcSlmbServiceTax' };
const STRIKE = { AcSeat: 'StrikeOutACSeatFare', AcSleeper: 'StrikeOutACSleeperFare', AcSlumber: 'StrikeOutACSlumberFare', NonAcSeat: 'StrikeOutNonACSeatFare', NonAcSleeper: 'StrikeOutNonACSleeperFare', NonAcSlumber: 'StrikeOutNonACSlumberFare' };
const BASE = { AcSeat: 'BaseAcSeat', AcSleeper: 'BaseAcSlp', AcSlumber: 'BaseAcSlmb', NonAcSeat: 'BaseNonAcSeat', NonAcSleeper: 'BaseNonAcSlp', NonAcSlumber: 'BaseNonAcSlmb' };

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function requestBody(from, to, date) {
  return {
    paraJournyDetails: {
      FromCityID: from.vrl.id,
      FromCityName: '',
      ToCityID: to.vrl.id,
      ToCityName: '',
      JourneyDate: fmt.ddMMyyyy(date),
      JourneyDateR: '',
      IsBindRR: 0,
      FromCityID1: 0,
      FromCityName1: '',
      ToCityID1: 0,
      ToCityName1: '',
      JourneyDate1: '',
      TripType: 0,
      FromCityID2: 0,
      FromCityName2: '',
      ToCityID2: 0,
      ToCityName2: '',
      JourneyDate2: '',
      PickupID: 0,
      DropID: 0,
    },
  };
}

// Cheapest seat category: { rate, base, gst, strike }, or null.
export function cheapestSlot(b) {
  let best = null;
  for (const s of SLOTS) {
    const rate = num(b[`${s}Rate`]);
    if (rate <= 0 || (best && rate >= best.rate)) continue;
    const gst = num(b[TAX[s]]);
    best = { rate, base: num(b[BASE[s]]) || rate - gst, gst, strike: num(b[STRIKE[s]]) };
  }
  return best;
}

// '20-12-2026' + '21:15' -> '2026-12-20T21:15'
function local(ddMMyyyy, hhmm) {
  const d = /^(\d{2})-(\d{2})-(\d{4})$/.exec(ddMMyyyy ?? '');
  const t = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  return d && t ? `${d[3]}-${d[2]}-${d[1]}T${t[1].padStart(2, '0')}:${t[2]}` : null;
}

function to24(s) {
  const m = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(String(s ?? '').trim());
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// '2026-12-20T22:15' -> '20 Dec'
const dayMonth = (local) => `${Number(local.slice(8, 10))} ${MONTHS[Number(local.slice(5, 7)) - 1]}`;

function durationFrom(text) {
  const m = /(\d+)\s*h\s*(\d+)\s*m/i.exec(text ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function parseBus(b, bookUrl) {
  const slot = cheapestSlot(b);
  if (!slot) return null;
  const departure = local(b.BookingDate, b.CityTime24 || to24(b.CityTime));
  const durationMin = num(b.DurationMinutes) || durationFrom(b.Duration);
  const ac = num(b.BusType) === 0;
  const seatType = num(b.BusSeatType); // 1 seater, 2 sleeper, 3 both
  return {
    provider: 'vrl',
    providerBusId: String(b.ReferenceNumber ?? `${b.RouteID}-${b.RouteTimeID}`),
    operator: b.CompanyName || 'VRL Travels',
    busType: String(b.BusTypeName ?? '').trim(),
    departure,
    arrival: departure && durationMin ? addMinutes(departure, durationMin) : null,
    durationMin,
    ac,
    sleeper: seatType === 2 || seatType === 3,
    seater: seatType === 1 || seatType === 3,
    seatsLeft: b.EmptySeats != null ? num(b.EmptySeats) : null,
    rating: num(b.RatingAVG) || null,
    rtc: false,
    // VRL's fare is already after its own discount; nothing more for a guest to apply.
    discountLabel: slot.strike > slot.rate ? `VRL's own sale price (was ₹${slot.strike.toLocaleString('en-IN')})` : null,
    price: finalPrice({ base: slot.base, ac, gst: slot.gst, gstKnown: true, fee: 0, feeKnown: false }),
    bookUrl,
    bookHint: departure
      ? `Opens this route on VRL, which can't take the date from a link: pick ${dayMonth(departure)} there, then the ${departure.slice(11, 16)} bus.`
      : "Opens this route on VRL. VRL's site can't take the date from a link, so pick the date there.",
    seatQuery: null,
    caveat: null,
  };
}

export function parseResponse(res) {
  const d = res?.d;
  if (!d || d.isUrlExpired) throw new Error('VRL search failed');
  if (!d.data) return [];
  const parsed = typeof d.data === 'string' ? JSON.parse(d.data) : d.data;
  return Array.isArray(parsed?.data) ? parsed.data : [];
}

export async function fetchVrl(from, to, date, { post = postJson } = {}) {
  if (!from.vrl?.id || !to.vrl?.id) return { buses: [], note: "VRL doesn't serve this city" };
  const res = await post(SEARCH_URL, requestBody(from, to, date), {
    origin: 'https://www.vrlbus.in',
    referer: vrlLinks.searchUrl(from, to) ?? 'https://www.vrlbus.in/',
  });
  const bookUrl = vrlLinks.searchUrl(from, to, date);
  const buses = parseResponse(res)
    .filter((b) => num(b.EmptySeats) > 0)
    .map((b) => parseBus(b, bookUrl))
    .filter(Boolean);
  return buses.length ? { buses } : { buses, note: 'no VRL buses on this route and date' };
}

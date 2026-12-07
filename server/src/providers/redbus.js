// redBus fares from the same call redbus.in's search page makes (found 7 Dec 2026):
//   POST https://www.redbus.in/rpw/api/searchResults?fromCity={id}&toCity={id}&DOJ={dd-MMM-yyyy}&limit=100&offset=N&groupId=0...
//   body: {}   (no cookies, no login)
// State transport buses (KSRTC, TGSRTC...) come back collapsed into "groups"; each group is
// fetched with groupId={operatorId}.
//
// Private, undocumented endpoint: learning prototype only. See server/README.md.

import { postJson } from '../http.js';
import { fmt } from '../../../web/src/links.js';
import redbusLinks from '../../../web/src/providers/redbus.js';
import { finalPrice } from '../price.js';
import { localFromSpace, minutesBetween } from '../time.js';

const BASE = 'https://www.redbus.in/rpw/api/searchResults';
const PAGE = 100;
const MAX_PAGES = 3; // up to 300 private buses
const MAX_GROUPS = 4; // state transport groups

function url(from, to, date, { offset = 0, groupId = 0 } = {}) {
  const q = new URLSearchParams({
    fromCity: from.redbus.id,
    toCity: to.redbus.id,
    DOJ: fmt.ddMMMyyyy(date),
    limit: PAGE,
    offset,
    meta: 'true',
    groupId,
    sectionId: 0,
    sort: 0,
    sortOrder: 0,
    from: 'initialLoad',
    getUuid: 'true',
    bT: 1,
    isFilterApplied: 'false',
  });
  return `${BASE}?${q}`;
}

// Best discount redBus gives a guest on the cheapest seat. Campaigns marked isLoggedIn are
// for signed-in users only, so they are skipped.
export function publicDiscount(inv, base) {
  let best = { amount: 0, label: null };
  for (const c of inv.operatorOfferCampaign?.CmpgList ?? []) {
    if (c.isLoggedIn) continue;
    let amount = 0;
    const i = (c.OriginalPrices ?? []).indexOf(base);
    if (i >= 0 && Number.isFinite(c.DiscountedPrices?.[i])) amount = base - c.DiscountedPrices[i];
    else if (c.CampaignType === 'PERCENT' && c.DiscountUnit) amount = Math.round((base * c.DiscountUnit) / 100);
    if (amount > best.amount) best = { amount, label: c.CampaignDesc ?? 'redBus deal' };
  }
  return best;
}

export function parseInventory(inv, bookUrl, { rtc = false } = {}) {
  const fares = (inv.fareList ?? []).filter((f) => Number.isFinite(f) && f > 0);
  if (!fares.length) return null;
  const base = Math.round(Math.min(...fares));
  const ac = inv.isAc === true || (inv.isNonAc !== true && /\bA\/?C\b/i.test(inv.busType ?? '') && !/non[- ]?a\/?c/i.test(inv.busType ?? ''));
  const { amount, label } = publicDiscount(inv, base);
  // firstBpTime is when the bus leaves its first boarding point; that's what AbhiBus shows too.
  const departure = localFromSpace(inv.firstBpTime) ?? localFromSpace(inv.departureTime);
  const arrival = localFromSpace(inv.arrivalTime);
  return {
    provider: 'redbus',
    providerBusId: String(inv.serviceId ?? inv.routeId),
    operator: inv.travelsName,
    busType: inv.busType,
    departure,
    arrival,
    durationMin: departure && arrival ? minutesBetween(departure, arrival) : inv.journeyDurationMin,
    ac,
    sleeper: !!inv.isSleeper,
    seater: !!inv.isSeater || /seater/i.test(inv.busType ?? '') || !inv.isSleeper,
    seatsLeft: inv.availableSeats ?? null,
    rating: inv.totalRatings ?? null,
    rtc,
    discountLabel: label,
    price: finalPrice({ base, discount: amount, ac }),
    bookUrl,
  };
}

export async function fetchRedbus(from, to, date, { post = postJson } = {}) {
  if (!from.redbus || !to.redbus) return { buses: [], note: 'redBus has no ID for this city' };
  const bookUrl = redbusLinks.searchUrl(from, to, date);
  const inventories = [];

  const first = await post(url(from, to, date));
  if (first?.success === false) throw new Error('redBus search failed');
  inventories.push(...(first?.data?.inventories ?? []));
  const section = first?.data?.metaData?.sections?.[0];
  const privateCount = section?.privateCount ?? 0;

  for (let page = 1; page < MAX_PAGES && inventories.length < privateCount; page++) {
    const next = await post(url(from, to, date, { offset: page * PAGE }));
    const got = next?.data?.inventories ?? [];
    if (!got.length) break;
    inventories.push(...got);
  }

  for (const g of (section?.groups ?? []).slice(0, MAX_GROUPS)) {
    const res = await post(url(from, to, date, { groupId: g.operatorId }));
    for (const inv of res?.data?.inventories ?? []) inventories.push({ ...inv, __rtc: true });
  }

  const seen = new Set();
  const buses = [];
  for (const inv of inventories) {
    const bus = parseInventory(inv, bookUrl, { rtc: !!inv.__rtc || /rtc\b/i.test(inv.travelsName ?? '') });
    if (!bus) continue;
    const key = `${inv.routeId}|${inv.serviceId}|${bus.departure}`;
    if (seen.has(key)) continue;
    seen.add(key);
    buses.push(bus);
  }
  return { buses };
}

# Server: live fare comparison (learning prototype)

> **For learning only. Not for a public launch.** This server calls the private, undocumented
> endpoints that redbus.in, abhibus.com, intrcity.com, zingbus.com and vrlbus.in use for their own search pages. They aren't offered to
> third parties, their terms don't permit this kind of reuse, and they can change or block us at
> any time. The launch path is official partner access: redBus **SeatSeller**, **AbhiBus**
> partner/affiliate access, and the operator platforms **ITS** and **Bitla** (see
> [`phase0/outreach/`](../phase0/outreach/)). Swap each provider file for its partner API when
> access comes through; the rest of the app stays the same.

What it does: you search a route and date, it fetches redBus, AbhiBus, IntrCity, zingbus and VRL Travels
results at the same time, matches the same bus across both apps, works out the final price on each, and returns one
list sorted cheapest first. "Book" opens that app's search for the route and date (the deep links
from [`web/`](../web/README.md)).

What it never does: log in, use or store anyone's account, send cookies, rotate user agents or
IPs, or try to get around blocking.

## Run it

**Node 20 to 22**, no dependencies. Node 26 doesn't work: redBus times out every request from it
(checked 8 Dec 2026 on a Mac; same code answers in 0.45 s on Node 22, so it's likely Node 26's TLS
handshake). `server/.nvmrc` says 22. Without nvm, run `npx -y node@22 src/server.js` instead of
`npm start`.

```sh
cd server
npm start          # http://127.0.0.1:8080  (serves the web page and the API)
npm test           # runs on saved responses, no network needed
```

API: `GET /api/search?from=hyderabad&to=bangalore&date=2026-12-20`. City slugs are the ones in
[`web/src/cities.js`](../web/src/cities.js).

It listens on 127.0.0.1 only. Run it from a normal home connection in India; cloud/datacenter IPs
are often refused by these sites.

## Where the fares come from (found 7 Dec 2026 by watching each website's own search)

| App | Call | Notes |
|---|---|---|
| redBus | `POST https://www.redbus.in/rpw/api/searchResults?fromCity={id}&toCity={id}&DOJ={dd-MMM-yyyy}&limit=100&offset={n}&groupId=0&...` with body `{}` | 100 buses per page; we read at most 3 pages. State buses (KSRTC, TGSRTC...) come back as "groups"; each is one more call with `groupId={operatorId}` (at most 4). |
| AbhiBus | `POST https://www.abhibus.com/buslist/v3/services`, header `x-app-name: nextgenweb`, body `{source, sourceid, destination, destinationid, jdate: yyyy-MM-dd, prd: 'mobile', version: '118', ...}` | One call returns every bus for the day. |
| IntrCity (added 8 Dec) | `GET https://food1.railyatri.in/redbus/get-smart-bus-trips.json?source={id}&destination={id}&doj=dd-MM-yyyy&device_type_id=6&is_new_reduce_basefare=1&app_type=1&new_srp=true` | IntrCity runs on RailYatri's backend. One call. Each bus has `fareDetails` (base fare, GST, operator charge) and `multi_tier_data` (cheapest seater / sleeper / private sleeper). |
| zingbus (added 8 Dec) | `GET https://www.zingbus.com/v1/search/zingbus/buses/?fromCity={Name}&toCity={Name}&tripDate=yyyy-MM-dd&isGdsAllowed=true&isFmcAllowed=true&demandSource=B2CWEB` | One call; the body is one JSON object per line. Only zingbus's own buses (its "marketplace" call came back empty on the routes tried). |
| VRL Travels (added 8 Dec) | `POST https://www.vrlbus.in/DataBinding.aspx/JournyModify_V2`, body `{paraJournyDetails: {FromCityID, ToCityID, JourneyDate: dd-MM-yyyy, TripType: 0, ...}}` | The call VRL's own "Modify search" makes; answers with no cookies. City IDs from `POST /DataBinding.aspx/Get_CityPair`. VRL's own buses only. **Book** opens VRL's route page without the date (see below). |

**Why VRL's Book link has no date:** vrlbus.in keeps the travel date in its server session, set by
the POST above, and the route page `/vrl-bus-from-{a}-to-{b}` reads only `utm_*` from its URL. A
link from another site can't set that session, so the user picks the date on VRL. The VRL app's
links (`/vrl`, `/availbleroutes`, `/seatchart`) don't take a date either. A dated link needs VRL
or its platform (ITS) to add one, or partner access.

Per bus (added 7 Dec 2026):

| App | Book link | Seat map (loaded when you tap "Show seater / sleeper prices") |
|---|---|---|
| redBus | search link + `&opId={operatorId}&routeId={routeId}`: opens that bus's seat selection directly. | `POST /rpw/api/connectingSeatLayout`, body `{legs:[{doj, fromCity, toCity, opId, routeId, ...}]}`. Each seat has `fares.seatType` (SEATER/SLEEPER), `fares.amount` and `IsAvailable`. |
| AbhiBus | search link + `?serviceKey={serviceId}`: opens that bus's seat picker directly. | `POST /seatlayout/v1/getSeatLayout`, body `{serviceId, prd, version}`. Seat type comes from the layout hash (`1L4S...` = 1 berth then 4 seats; `18U` = 18 upper berths), in the same order as `seats.{deck}`. |

The search result also gives AbhiBus's cheapest fare per seat type (`splitFares`), shown as
"Seater from ₹X · Sleeper from ₹Y" with no extra call. On a CMR Express seater/sleeper bus both
apps listed the same seat fares (seats ₹990 to ₹1,090, berths ₹1,500 to ₹1,850).

The teardown in `docs/re/` only had these names roughly (redBus's paths are built at runtime in
the app); the shapes above were read off the websites' network traffic.

## Keeping traffic low

- **Cache:** results are kept 5 minutes per app, route and date. Two people searching the same
  route at the same moment share one fetch.
- **Throttle:** one request at a time per site, at least 1 second apart. A search is about 4 to 6
  redBus calls and 1 call each to AbhiBus, IntrCity, zingbus and VRL, only when the cache is empty.
- **Rate limit:** 40 requests a minute per visitor (searches plus seat-map taps). Seat maps are
  cached 2 minutes and fetched only when you tap a bus.
- One ordinary desktop browser user agent. No cookies.

## Final price

```
final = fare of the cheapest seat − offer the app gives without login + GST + convenience fee
```

On 8 Dec 2026 each app was taken to its last page before payment (no login, nothing booked)
and its "amount to pay" compared with this formula. Prices that match carry a **Checkout price**
tag in the UI; the rest show "≈".

| App | Offer counted | GST | Fee | Checked against checkout |
|---|---|---|---|---|
| AbhiBus | Flash Offer, `fares.discounts.edgeOffer` | 5% of the fare **before** the offer | none | **Exact.** ACLS Navigator, seat U11: ₹2,039 + ₹101.95 GST − ₹100 = ₹2,040.95, same as checkout. |
| IntrCity | none for guests (the preselected "Savings Card" price needs a paid card) | as listed in `fareDetails` (5%) | `operatorServiceChargeAbsolute` (₹0 seen) | **Exact.** 23:45 bus, seat 6G: ₹1,249 + ₹62.45 = payable ₹1,311. |
| zingbus | auto-applied code (EARLY, 20%) | 5% of the fare **after** the coupon, rounded | ₹49 + ₹9 GST | **Exact** on direct zingbus buses, from its checkout API on 3 buses (e.g. ₹2,899 − ₹580 + ₹116 + ₹58 = ₹2,493). Cab-connected trips use the same formula but stay "≈". |
| VRL Travels | VRL's own sale price is already in the fare (e.g. ₹3,800 → ₹3,392) | as listed per fare tier (5% on AC, 0 on non-AC) | ₹0 online charge in the seat map (**payment page not checked**) | **Fare and GST exact** against VRL's seat map (Volvo 09:00 Bangalore → Hubli: SeatRate ₹3,392 = ₹3,230 + ₹162). Shown as "≈" because the payment step holds a seat, so we stop before it. |
| redBus | operator deals not marked `isLoggedIn` | 5% on AC (**estimate**) | ₹0 in the seat layout (**estimate**) | **Not exact.** redBus says "Taxes will be added in the next step", and that step needs a name, age and phone and holds the seat, so we stop before it. |

What changed on 8 Dec: AbhiBus's `fares.offerPrice` also subtracts a ₹50 "coFund" coupon
(RETURN500W). Its checkout didn't apply that to a one-way ticket, so we now count only the Flash
Offer. zingbus's own list looks cheaper than its checkout because it subtracts ₹75 to ₹100 of
"zingprime" (a paid membership) and leaves out GST and the fee.

Per seat: tapping "Show seater / sleeper prices" on an AbhiBus bus now also shows "pay from",
the checkout price of the cheapest open seat of each type (its seat map has GST and the Flash
Offer per seat).

Not counted: login-only deals, wallet cash (AbhiCash, zingcash, IC Cash), paid memberships
(zingprime, IntrCity Savings Card) and coupon codes you'd have to type.

**State buses (RTC):** AbhiBus lists KSRTC/TGSRTC fares 15 to 30% below redBus for the same bus,
non-AC too, so it isn't GST. Its seat layout has toll, levy and service-fee fields, so its checkout
probably adds them. TGSRTC seat maps failed to load on AbhiBus on 8 Dec ("Upstream service request
failed"), so this is still unchecked. These rows show "≈" and a warning, and never claim a saving.

## Matching the same bus across apps

Same operator (names cleaned up: "VSR Tours and Travels" = "VSR Tours & Travels"), same AC/non-AC
and sleeper, departure from the first boarding point within 15 minutes, and fares within 30% of
each other (except RTC, see above). When an operator runs several buses at the same minute
(BigBus had four at 17:00), the closest time and then the closest fare wins. redBus's
`firstBpTime` lines up with AbhiBus's start time; its `departureTime` often doesn't.

On Hyderabad → Bangalore for 20 Dec 2026 (captured 7 Dec): redBus 316 buses, AbhiBus 311,
228 matched. Most matched buses list the **same base fare** on both apps; the difference comes
from each app's no-login offers. Misses are mostly operators whose name or departure time differ
between the apps (for example "GR TRANS (GRT)" vs "GRT Trans", or November Travels leaving about
2 hours apart because each app starts the clock at a different boarding point).

## Files

- `src/providers/redbus.js`, `abhibus.js`, `intrcity.js`, `zingbus.js`, `vrl.js`: fetch and parse one app.
- `src/price.js`: final price. `src/match.js`: cross-app matching. `src/search.js`: runs both
  apps in parallel, caches, merges. `src/http.js`: throttled outbound requests. `src/server.js`:
  HTTP server.
- `test/fixtures/`: trimmed real responses from 7 Dec 2026 (plus one made-up non-AC row, named
  "Sample Non AC Travels"), and IntrCity (Hyderabad → Bangalore) and zingbus (Delhi → Manali)
  from 8 Dec 2026, and VRL (Bangalore → Hubli) from 8 Dec 2026.

## Next steps

1. redBus tax: find a call that quotes GST before passenger details (or get it from SeatSeller).
2. RTC fees on AbhiBus once its state-bus seat maps load again.
3. Best public coupon code per app.
4. More apps: other ITS/Bitla operator sites (VRL is in; SRS, Orange and others run on the same platforms).
5. Save every fetched fare (the "save from day 1" decision), which would also feed the Phase 0
   gap numbers.

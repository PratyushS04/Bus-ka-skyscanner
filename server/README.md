# Server: live fare comparison (learning prototype)

> **For learning only. Not for a public launch.** This server calls the private, undocumented
> endpoints that redbus.in and abhibus.com use for their own search pages. They aren't offered to
> third parties, their terms don't permit this kind of reuse, and they can change or block us at
> any time. The launch path is official partner access: redBus **SeatSeller**, **AbhiBus**
> partner/affiliate access, and the operator platforms **ITS** and **Bitla** (see
> [`phase0/outreach/`](../phase0/outreach/)). Swap each provider file for its partner API when
> access comes through; the rest of the app stays the same.

What it does: you search a route and date, it fetches redBus and AbhiBus results at the same
time, matches the same bus across both apps, works out the final price on each, and returns one
list sorted cheapest first. "Book" opens that app's search for the route and date (the deep links
from [`web/`](../web/README.md)).

What it never does: log in, use or store anyone's account, send cookies, rotate user agents or
IPs, or try to get around blocking.

## Run it

Node 20 or newer, no dependencies.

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

Per bus (added 7 Dec 2026):

| App | Book link | Seat map (loaded when you tap "Show seater / sleeper prices") |
|---|---|---|
| redBus | search link + `&opId={operatorId}`: redBus shows only that operator's buses. redBus keeps the seat view in page state, so there's no link to one bus's seats. | `POST /rpw/api/connectingSeatLayout`, body `{legs:[{doj, fromCity, toCity, opId, routeId, ...}]}`. Each seat has `fares.seatType` (SEATER/SLEEPER), `fares.amount` and `IsAvailable`. |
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
  redBus calls and 1 AbhiBus call, only when the cache is empty.
- **Rate limit:** 40 requests a minute per visitor (searches plus seat-map taps). Seat maps are
  cached 2 minutes and fetched only when you tap a bus.
- One ordinary desktop browser user agent. No cookies.

## Final price

```
final = fare of the cheapest seat − offer the app gives without login + GST + convenience fee
```

| Part | redBus | AbhiBus |
|---|---|---|
| Fare | lowest of `fareList` | lowest of `fares.fare` / `fareList` |
| Offer (no login) | operator deals in `operatorOfferCampaign` that aren't marked `isLoggedIn` | `fare − offerPrice` (Flash Offer and auto-applied coupons such as `RETURN500W`) |
| GST | 5% on AC buses, 0 on non-AC (**estimate**) | same (**estimate**; AbhiBus's seat layout shows `gst` = 5% of the seat fare, on top of it) |
| Convenience fee | ₹0 on search (**estimate**) | ₹0 on search, zero-fee promo (**estimate**) |

Not counted: login-only deals, wallet cash (AbhiCash etc.) and coupon codes you'd have to type.
Codes like redBus's `RAPIDOTRAVEL` have their own conditions; adding a "best typed coupon" is a
next step. The UI marks estimates with ≈.

**State buses (RTC):** AbhiBus lists KSRTC/TGSRTC fares 15 to 30% below redBus for the same bus,
non-AC too, so it isn't GST. Its seat layout has toll, levy and service-fee fields, so its checkout
probably adds them. These rows show "≈" and a warning, and never claim a saving.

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

- `src/providers/redbus.js`, `src/providers/abhibus.js`: fetch and parse one app.
- `src/price.js`: final price. `src/match.js`: cross-app matching. `src/search.js`: runs both
  apps in parallel, caches, merges. `src/http.js`: throttled outbound requests. `src/server.js`:
  HTTP server.
- `test/fixtures/`: trimmed real responses from 7 Dec 2026 (plus one made-up non-AC row, named
  "Sample Non AC Travels").

## Next steps

1. Exact checkout price per seat type (the seat maps above already carry per-seat GST on AbhiBus).
2. Best public coupon code per app.
3. More apps: IntrCity, zingbus, and ITS/Bitla operator sites (VRL and others).
4. Save every fetched fare (the "save from day 1" decision), which would also feed the Phase 0
   gap numbers.

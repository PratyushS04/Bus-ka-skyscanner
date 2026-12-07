# Web: deep-link MVP

Pick a from city, a to city and a date. You get one button per bus app, and each opens that app's search for the route and date. No fares are fetched and nobody logs in anywhere.

Every link is a verified Android App Link (see [`docs/re/bus-apps.md`](../docs/re/bus-apps.md) on the research branch), so on a phone with the app installed it opens the app, and otherwise the app's website. Every link carries `utm_source=buskaskyscanner&utm_medium=referral&utm_campaign=deeplink_mvp` so partners can credit bookings to us.

Plain HTML and JavaScript modules, no build step and no dependencies. It can be wrapped in the Android app later (WebView or a native screen that reuses the same link rules).

## Run it

```sh
cd web
npm start        # serves on http://localhost:8080
npm test         # link-format tests (Node 20+)
```

## Link formats (checked on the live websites, 7 Dec 2026)

| App | Link | City key |
|---|---|---|
| redBus | `https://www.redbus.in/search?fromCityId=124&toCityId=122&fromCityName=Hyderabad&toCityName=Bengaluru&doj=20-Dec-2026` | numeric ID |
| AbhiBus | `https://www.abhibus.com/bus_search/Hyderabad/3/Bangalore/7/20-12-2026/O` | numeric ID |
| IntrCity | `https://www.intrcity.com/bus-booking/hyderabad-to-pune-buses?from_code=1003666&to_code=1003924&doj=20-12-2026` | numeric ID |
| zingbus | `https://www.zingbus.com/bus-tickets/delhi-to-manali-bus-route?date=2026-12-20` | city name |

Two differ from the research notes on purpose. The app-only links for IntrCity (`/bus-selection/...`) and zingbus (`/searchPage?...`) return 404 on the website, so people without the app would land on an error page. The links above open the app too (both paths are in the apps' manifests) and work in a browser.

VRL Travels is left out: its link format (`vrlbus.in/availbleroutes?...`) isn't confirmed yet.

## City table

[`src/cities.js`](src/cities.js) has 38 cities, covering all 20 Phase 0 routes. Where an app has no ID for a city (for example IntrCity doesn't serve Kolkata), its button says "not available for this route" instead of opening a broken search.

- **redBus:** `sourceId` on `redbus.in/bus-tickets/{from}-to-{to}` pages.
- **AbhiBus:** `assets/routes.json` inside the AbhiBus APK. [`tools/abhibus_city_ids.py`](../tools/abhibus_city_ids.py) prints IDs from it.
- **IntrCity:** `city_id` on `intrcity.com/booking/{city}-bus-tickets` pages.
- **zingbus:** city names from the zingbus website's city list.

To add a city, add a row and run `npm test`.

## Adding live fares later

Each app is one file in [`src/providers/`](src/providers/) with a `searchUrl(from, to, date)` function. A provider can later gain an `async fetchFares(...)` that returns rows with base fare, GST, fee, coupon and total, and the UI can show prices next to the buttons. Where the fares come from (partner APIs or otherwise) is still the post-Phase-0 terms review.

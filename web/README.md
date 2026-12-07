# Web: search page

Pick a from city, a to city and a date, then **Search buses**. You get one list of buses with live
fares from redBus and AbhiBus, matched across both apps and sorted by final price, with a "Book"
button per app. The fares come from the local server in [`server/`](../server/README.md)
(learning prototype; read its warning). IntrCity, zingbus and VRL still get an "Open in…" button
each, since we don't fetch their fares yet. Nobody logs in anywhere.

![Hyderabad to Bangalore, 20 Dec 2026](../docs/live-fares-screenshot.png)

Every link is a verified Android App Link (see [`docs/re/bus-apps.md`](../docs/re/bus-apps.md) on the research branch), so on a phone with the app installed it opens the app, and otherwise the app's website. Every link carries `utm_source=buskaskyscanner&utm_medium=referral&utm_campaign=deeplink_mvp` so partners can credit bookings to us.

Plain HTML and JavaScript modules, no build step and no dependencies. It can be wrapped in the Android app later (WebView or a native screen that reuses the same link rules).

## Run it

```sh
cd web
npm start        # starts ../server: page + fare API on http://127.0.0.1:8080
npm test         # link-format tests (Node 20+)
```

Opened without the server (e.g. as static files), the page still shows the app buttons and says
it couldn't load fares.

## Link formats (checked on the live websites, 7 Dec 2026)

| App | Link | City key |
|---|---|---|
| redBus | `https://www.redbus.in/search?fromCityId=124&toCityId=122&fromCityName=Hyderabad&toCityName=Bengaluru&doj=20-Dec-2026` | numeric ID |
| AbhiBus | `https://www.abhibus.com/bus_search/Hyderabad/3/Bangalore/7/20-12-2026/O` | numeric ID |
| IntrCity | `https://www.intrcity.com/bus-booking/hyderabad-to-pune-buses?from_code=1003666&to_code=1003924&doj=20-12-2026` | numeric ID |
| zingbus | `https://www.zingbus.com/bus-tickets/delhi-to-manali-bus-route?date=2026-12-20` | city name |
| VRL Travels | `https://www.vrlbus.in/vrl-bus-from-hyderabad-to-bangalore` | city name, **no date** |

Two differ from the research notes on purpose. The app-only links for IntrCity (`/bus-selection/...`) and zingbus (`/searchPage?...`) return 404 on the website, so people without the app would land on an error page. The links above open the app too (both paths are in the apps' manifests) and work in a browser.

VRL's website has no way to put the date in a link: its route page always opens on today and reads only `utm_*` from the URL. So the VRL button opens the route and says "Pick your date on VRL". VRL lists 17 of our 38 cities. A listed pair it doesn't run (for example Chennai to Raipur) opens with "0 Buses Found". Date-level links or fares need a partner deal with VRL or its platform, ITS.

## City table

[`src/cities.js`](src/cities.js) has 38 cities, covering all 20 Phase 0 routes. Where an app has no ID for a city (for example IntrCity doesn't serve Kolkata), its button says "not available for this route" instead of opening a broken search.

- **redBus:** `sourceId` on `redbus.in/bus-tickets/{from}-to-{to}` pages.
- **AbhiBus:** `assets/routes.json` inside the AbhiBus APK. [`tools/abhibus_city_ids.py`](../tools/abhibus_city_ids.py) prints IDs from it.
- **IntrCity:** `city_id` on `intrcity.com/booking/{city}-bus-tickets` pages.
- **zingbus:** city names from the zingbus website's city list.
- **VRL:** cities in the VRL website's city list.

To add a city, add a row and run `npm test`.

## Live fares

Fetching happens in [`server/src/providers/`](../server/src/providers/), one file per app; the
links here are reused as each app's "Book" button.

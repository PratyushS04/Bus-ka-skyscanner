# Bus ka Skyscanner

An Android app that compares intercity bus fares across Indian booking apps (redBus, AbhiBus, Paytm, MakeMyTrip, own-fleet brands) and shows the **true final price**: fare plus convenience fee and GST, minus the best public coupon. A deep link then opens the winning app on that bus.

## Status

**Phase 0: measuring the fare gap by hand (1–14 Dec 2026).** No product code yet. Everything for this phase is in [`phase0/`](phase0/README.md).

| Phase | Goal | Gate |
|---|---|---|
| 0 | Measure the price gap by hand on 20 routes | Gate 1: is the gap big enough? (14 Dec 2026) |
| 1+ | MVP: one search, matched buses, true final price, deep link | Decided after Gate 1 |

**Deep-link prototype:** [`web/`](web/README.md) has a no-fares search page: pick a route and date, get one button per app (redBus, AbhiBus, IntrCity, zingbus, VRL) that opens that search.

## Decisions so far (1 Dec 2026)

- It's a business, not a side project.
- Android app first. Web later, mainly for SEO route pages.
- Price alerts are not in the MVP, but every fetched fare is saved from day 1.
- Operator trust score is not a priority.
- Affiliate and booking-site terms are reviewed after Phase 0.
- No logins to redBus or other apps through our app. We deep-link instead.

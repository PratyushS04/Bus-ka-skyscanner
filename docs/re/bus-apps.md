# Bus booking apps — reverse-engineering notes

Analyzed 7 Dec 2026 with `.claude/skills/android-reverse-engineering`
(jadx 1.5.1), from APKs Animesh pulled off their phone with `adb`.
Purpose: interoperability research for Bus ka Skyscanner (deep links, city IDs,
fare model, coupon sources). No decompiled code, APKs or keys are in this repo.
Nothing here was tested against live servers.

## TL;DR

- **Every app has a working "open this search" deep link**, and all five are
  verified `https` App Links (`autoVerify=true`). That's exactly what our
  hand-off needs: a web URL that opens the app on that route and date if
  installed, and the website if not.
- **City IDs differ per app.** redBus, AbhiBus and IntrCity use **numeric IDs**
  (different numbering in each); zingbus uses **city names**; redBus also
  accepts a **name slug** URL. We need a per-provider city-mapping table.
- **AbhiBus ships its whole route list in the app** (`assets/routes.json`,
  38,410 routes with city-ID pairs, e.g. Hyderabad=3, Bangalore=7, Chennai=6).
  That's a ready seed for their city IDs.
- **Fare model is the same shape everywhere:** base fare + operator GST +
  convenience fee (+ its GST) − coupon/wallet discounts = total. Field names in
  the table below. This confirms the "true final price" formula in the README.
- **VRL runs on a white-label platform (ITS, `*.itspl.net`)** that many other
  operators share. One adapter for that platform could cover several
  operator-direct apps.

## 1. Deep links (search results page)

| App | Package | Search deep link | IDs / date format | Source |
|---|---|---|---|---|
| **redBus** | `in.redbus.android` | `https://www.redbus.in/search?fromCityId={id}&toCityId={id}&fromCityName={name}&toCityName={name}&doj={d-MMM-yyyy}` | numeric city IDs; date e.g. `20-Dec-2026` | `IntentHelperV2.h()`, `DateOfJourneyData.parse()` |
| redBus (alt) | | `https://www.redbus.in/bus-tickets/{from}-to-{to}` | city **name slug**; opens today, app resolves names via an SEO lookup | `IntentHelperV2.e()` |
| **AbhiBus** | `com.app.abhibus` | `https://www.abhibus.com/bus_search/{From}/{fromId}/{To}/{toId}/{dd-MM-yyyy}/O` | numeric IDs (Hyderabad=3, Bangalore=7); `O` = one-way | `ABMainActivity` builds this exact URL |
| **IntrCity** | `bus.tickets.intrcity` | `https://www.intrcity.com/bus-selection/{fromId}/{fromName}/{toId}/{toName}/{yyyy-MM-ddTHH:mm:ss}/{passengers}` | numeric IDs; date may also be `null` (= tomorrow) or `nil` | `DeepLinkingHandler` case 107 |
| **zingbus** | `com.zingbusbtoc.zingbus` | `https://www.zingbus.com/searchPage?fromCity={Name}&toCity={Name}&tripDate={yyyy-MM-dd}&inventoryType={?}` | city **names**; params are read **by position**, so keep this order | `SplashActivity` |
| zingbus (alt) | | `https://www.zingbus.com/bus-tickets/{from}-to-{to}-bus-route?date={yyyy-MM-dd}` | name slug | `HomeActivity` |
| **VRL Travels** | `vrlbus.in.vrltravels` | `https://www.vrlbus.in/availbleroutes?…` (sic, "availble") | query params **not confirmed** (they're in the Hermes JS bundle) | manifest |

Other useful deep links:
- redBus: `/BusSelect/Index?fromCityId=&toCityId=&doj=` (older form), `offercode` param exists for offers.
- IntrCity: `/bus-quick-book/{coupon_id}`, `/Bus-Trip-Details`, `/offer-in-app`.
- zingbus: `/offers-all`, `/seatUpgrade/{bookingType}/{pnr}`.
- VRL: `/seatchart?…`, `/offersanddeals`.

Partner/affiliate hints: IntrCity reads `utm`, `utm_source` and `referrer`
query params and stores them as the booking source; redBus reads
`utm_source/medium/campaign` and `gclid`; redBus also uses AppsFlyer OneLink
(`redbus.onelink.me`), IntrCity uses Branch (`*.app.link`), zingbus uses
Singular (`zingbus.sng.link`). Adding UTM params to our hand-off links is how
these apps would attribute the booking to us.

## 2. Stack per app

| App | Framework | Network | Notes |
|---|---|---|---|
| redBus | Kotlin + Jetpack Compose | Retrofit, OkHttp, Ktor | Multi-country (IN, SG, MY, ID, PE, CO, VN, KH). Hosts `capi.redbus.com`, `m.redbus.in`. Dynamic feature splits (rails, metro, hotels). |
| AbhiBus | Kotlin + Compose | Retrofit, OkHttp, Ktor, Volley | Owned by ixigo (ixigo SDK inside). REST under `/app/{version}/…`. Bundled `routes.json`. |
| IntrCity | Kotlin | Retrofit, OkHttp | Built on the RailYatri codebase (`com.railyatri.in.*`). Hosts `busapi.intrcity.com`, `magnus.railyatri.in`. |
| zingbus | Java/Kotlin | OkHttp, Volley | All endpoints hard-coded in one constants class, `https://www.zingbus.com/v1/…`. Also sells other operators' buses ("marketplace"/GDS inventory). |
| VRL | React Native (Hermes) | fetch/axios in JS | White-label ITS platform: `apiappib2crest.itspl.net`, `b2c1.itspl.net`, OTA bundle updates from `codupush-prod.itspl.net`. |

## 3. Search, seats, coupons: endpoints (names only)

| App | Search | Seat layout | Fare/checkout | Coupons/offers |
|---|---|---|---|---|
| redBus | `capi.redbus.com` (paths built at runtime, not mapped) | ? | `fareBreakup`, `convenienceFee` models | `offercode` deep-link param |
| AbhiBus | `POST /app/{v}/GetBusList` | `POST /app/{v}/GetSeatLayout` | `GET buslist/v3/bus/{serviceId}` | `GET /app/{v}/getAllOffers`, `POST /app/{v}/getOffers`, `POST /app/{v}/ValidateCoupon` |
| IntrCity | built at runtime (not mapped); city search `api/search-cities?q=` | ? | `api/booking/block-ticket`, `api/booking/cashback-calculation` | `api/booking/offer-lists`, `/ic-srp-page-offer-lists`, `/api/booking/payment-offers` |
| zingbus | `GET /v1/search/zingbus/buses?fromCity=&toCity=&tripDate=&demandSource=B2CANDROID`, marketplace: `/v1/search/marketplace/buses/` | `/v1/search/bus/seatlayout/` | `/v1/search/bus/route/checkout` | `/v1/coupon/offerings`, `/v1/coupon/fetchCoupons`, `/v1/coupon` |
| VRL (ITS) | `GetAvailableRoutes`, `GetAllRouteBusList` | `GetSeatArrangementDetails`, `GetITSSeatList` | `GetSeatFare`, `GetServiceTaxList`, `GetOrderAmount` | `GetCouponOffers`, `GetCouponCode`, `GetDiscountScheme`, `ApplyDefaultDiscount` |

City lists: AbhiBus `assets/routes.json` (offline); zingbus `/v1/cities`,
`/v1/cities/popular`; IntrCity `api/search-cities?q=`; VRL `GetCityMaster`,
`GetCityListData`; redBus caches cities in memory (`MemCache.getCityByCityId`).

## 4. Fare composition (model fields)

| App | Fields |
|---|---|
| IntrCity `TicketFareBreakUp` / `FareSummary` | `base_fare`, `bus_fare_gst`, `convenience_fee`, `gst_fee`, `tax_fee`, `total_tax`, `pickup_point_charge` / `dropout_point_charge` (+ their GST and discounts), `coupon_code`, `coupon_discount`, `rycash_applied`, `smartcard_discount`, `total_discount`, `total_fare`, `payable_amount` |
| zingbus (checkout JSON) | `fare`, `gstFare`, `convenienceFeeAmount`, `convenienceFeeGst`, `discountFare`, `zingCashDiscount`, `zingpassDiscount`, `routePassDiscount`, `gdsDiscount`, `discountedTotalPrice` |
| AbhiBus | `baseFare`, `totalBaseFare`, `serviceTax` / `gstAmount`, `totalAmount`, `netAmount`, `discounts`, `offerPrice`, `appliedOffers`, `abhiCash`; they run a "zero convenience fee" promo (`static.abhibus.com/zerofc`) |
| redBus | `baseFare`, `totalBaseFare`, `convenienceFee`, `gstType`, `serviceTaxValue`, `totalFare`, `fareBreakupList` |
| VRL (ITS) | `GetBaseFareList`, `GetServiceTaxList`, `GetDiscountAmount`, `GetTotalSeatDiscountAmount`, `GetOrderAmount` |

Takeaway for our "true final price":
`total = base fare + operator GST + convenience fee + GST on fee + boarding/drop
point charges − coupon − wallet`. Wallet discounts (RYCash, ZingCash,
AbhiCash) are user-specific; leave them out of the MVP like personal coupons.

## 5. What this means for Bus ka Skyscanner

1. **Hand-off is solved for 4 of 5.** We can build the search deep link for
   redBus, AbhiBus, IntrCity and zingbus from (from city, to city, date) once
   we have each app's city ID. VRL needs one more look (or use its website URL).
2. **Build a city-mapping table early**: our city → redBus ID, AbhiBus ID,
   IntrCity ID, zingbus name. AbhiBus's bundled `routes.json` gives their IDs
   for free; the others have city-search endpoints.
3. **Fare data** still needs a legitimate source (partner APIs, see
   `phase0/outreach/`). The endpoints above show what each app exposes, but
   calling them directly is a terms-of-use question for the post-Phase-0
   review, same as for Toastr. This doc is not a green light to scrape.
4. **Attribution:** add `utm_source=<us>` to every hand-off link; IntrCity and
   redBus read it.

## 6. Gaps

- VRL search deep-link query params: in the Hermes bytecode bundle; I didn't
  run a Hermes decompiler. Checking the VRL website's search URL would answer it.
- redBus and IntrCity search API paths are assembled at runtime; not mapped
  (not needed for deep links).
- AbhiBus decompile stalled on ~50 huge classes; everything above came from the
  rest.

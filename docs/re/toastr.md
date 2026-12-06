# Toastr (com.atinnovations.toastr) — reverse-engineering notes

Analyzed 6 Dec 2026 with `.claude/skills/android-reverse-engineering` (jadx 1.5.1).
Purpose: learning / interoperability research for Bus ka Skyscanner.
No decompiled code, APKs or keys are stored in this repo. Where the APK holds a
key or client ID, these notes say only that it exists.

## TL;DR

- **Toastr is a Flutter app.** All business logic is Dart, compiled into
  `libapp.so`, which lives in the `arm64-v8a` config split. The APK we have is
  only the **base split** (`requiredSplitTypes="base__abi,base__density"`), so
  the Dart code, the backend hostnames and the exact Zomato/Swiggy endpoints are
  **not in this file**. Everything below comes from the Android manifest, the
  plugin registrant, the Java side of the plugins, and the bundled list of Dart
  package licenses (`NOTICES.Z`), which names every Dart dependency.
- **Account linking is not OAuth.** Zomato and Swiggy have no public consumer
  OAuth for third parties, and nothing in the APK points to one. The evidence
  points to Toastr **logging in to Zomato/Swiggy as if it were their own
  client**: you type your phone number into Toastr, Toastr asks Zomato/Swiggy
  to send an OTP, reads the OTP (SMS autofill), and submits it to their login
  API. Zomato then sees a real new login on your account, which is why you get
  the official "new login" email. Toastr ends up holding your Zomato/Swiggy
  session token and uses it to fetch menus, prices, fees and coupons **as you**.
- **Checkout is a hand-off.** Toastr does not process payments (its own store
  listing says so). It opens the winning app via its URL scheme (`zomato://`,
  `swiggy://`, `blinkit://`, `zepto://`, `bigbasket://`, `flipkart://`) or a web
  link.

## 1. App structure and tech stack

| Area | What Toastr uses | Evidence |
|---|---|---|
| UI framework | Flutter (embedding v2), plain `MainActivity extends FlutterActivity`, no custom native code | manifest, `MainActivity.java` |
| Version | 2.1.30 (code 85), min SDK 24, target SDK 36 | manifest |
| HTTP | `dio` + `native_dio_adapter` + `cronet_http` (Android) / `cupertino_http` (iOS), also `http`, `web_socket` | NOTICES |
| Request templates | `curl_parser` (parses `curl ...` command strings into requests) | NOTICES |
| HTML parsing | `html`, `xml` | NOTICES |
| Embedded browser | `flutter_inappwebview` (full WebView with cookie manager and JS injection) | plugin registrant, manifest |
| OTP | `pinput` (OTP input boxes) + `smart_auth` (Android SMS User Consent / SMS Retriever) | NOTICES, `fman.ge.smart_auth.SmartAuthPlugin` |
| Crypto | `sodium` / `sodium_libs` (libsodium), `crypto` | NOTICES, plugin registrant |
| Own login | Google Sign-In, Sign in with Apple | plugin registrant |
| Storage | `shared_preferences`, `sqflite`, `flutter_cache_manager` | plugin registrant |
| State / models | `rxdart`, `equatable`, `freezed_annotation`, `json_annotation` | NOTICES |
| Hand-off | `external_app_launcher`, `url_launcher` + manifest `<queries>` for 6 apps | manifest |
| Location | `geolocator`, `geocoding` | plugin registrant |
| Voice search | `speech_to_text`, `RECORD_AUDIO` | manifest |
| Backend-as-a-service | Firebase (Analytics, Remote Config, Messaging, Installations), Mixpanel | manifest |
| App protection | Google Play **PairIP** (`com.pairip.application.Application`, `LicenseActivity`): anti-tamper, license check, Play Integrity | manifest |
| Other | in-app review, in-app update, share_plus, lottie, NeoPOP UI kit (CRED's open-source design system), liquid_glass, shimmer | NOTICES |

Notes:
- **No inbound deep links.** Only the launcher intent filter. Toastr links
  *out*, never in.
- **Package visibility:** declares `<queries>` for `com.application.zomato`,
  `in.swiggy.android`, `com.grofers.customerapp` (Blinkit), `com.zeptoconsumerapp`,
  `com.bigbasket.mobileapp`, `com.flipkart.android`, plus their URL schemes. This
  lets it check which apps are installed and launch them.
- **Firebase Remote Config** is wired in. Combined with `curl_parser`, the likely
  design is that provider request shapes (URL, headers, body) are fetched from
  Remote Config or Toastr's backend as `curl` strings, so Toastr can fix a
  broken Zomato/Swiggy integration without shipping an app update. This is an
  inference from the dependency list; confirming it needs `libapp.so`.
- **Cronet** means requests go out over Chrome's network stack, so the TLS and
  HTTP/2 fingerprint looks like Chrome rather than a typical Dart client.
  Providers' bot detection often keys on that fingerprint.

## 2. How it talks to backends

Two kinds of traffic, inferred from the stack:

1. **Toastr's own backend** (hostname is in `libapp.so`, not available here):
   Toastr account (Google/Apple sign-in), search history, analytics, probably
   matching restaurants/products across apps and serving coupon data. Firebase
   handles push, remote config and analytics; Mixpanel handles product analytics.
2. **Provider APIs called from the user's phone**, with the user's own
   Zomato/Swiggy session: menu, item prices, delivery fee, packaging fee, taxes,
   applicable coupons. Running this on-device means each request comes from the
   user's own IP and account, not from a data center, which is much harder for
   providers to rate-limit or block than server-side scraping.

To get the real endpoint table (Tier 1 in the skill), we need the `arm64-v8a`
split, then run `blutter` on `libapp.so` (or `strings` it). See "Next steps".

## 3. How Zomato/Swiggy account linking works

What the user sees: Toastr asks for your phone number for Zomato and for
Swiggy, you get an OTP, and Zomato then emails you about a new login.

What the code supports (most likely flow):

```
Toastr UI (pinput)        Toastr (dio over Cronet)          Zomato / Swiggy auth
  phone number  ───────►  POST "send OTP" (their API)  ───►  SMS OTP to user
  OTP auto-read ◄── smart_auth (SMS User Consent)      ◄───  SMS arrives
  OTP submitted ───────►  POST "verify OTP"            ───►  new session created
                          ◄── session token / cookies  ◄───  "new login" email
  token stored locally (sqflite / prefs, maybe libsodium-encrypted,
  maybe also synced to Toastr's backend)
  later: menu/cart/fee calls with that token, from the phone
```

Why this reading and not the others:

- **Not OAuth.** OAuth would show a Zomato/Swiggy consent screen in a browser
  or their app, and would need a partner client ID from them. There is no such
  redirect scheme in the manifest, no AppAuth library, and neither company runs
  a public third-party OAuth program for consumer accounts. The Google OAuth
  client ID in the APK is for **Toastr's own** Google sign-in.
- **Phone + OTP inside Toastr's UI.** `pinput` is a native OTP-box widget; if
  the login were a Zomato web page in a WebView, Toastr wouldn't need its own
  OTP widget. `smart_auth`'s **SMS User Consent API** can read any OTP SMS
  (including Zomato's) after a one-tap "allow" prompt, which matches.
- **The email.** Zomato emails on a new session. Any client that completes
  Zomato's OTP login (their app, their website, or a third party replaying the
  same calls) creates one. The email proves a real Zomato login happened, not
  that Zomato and Toastr have an integration.
- **WebView as fallback.** `flutter_inappwebview` gives Toastr a real browser
  with cookie access and JS injection. It's probably used where the provider
  login needs a browser (captcha, bot challenge, web-only flow), or to read
  cookies after a web login. Which provider uses which path can't be told
  without `libapp.so`.
- **libsodium** suggests the captured tokens are encrypted, either at rest on
  the device or before being sent to Toastr's server.

**Terms-of-use flag.** This approach means a third-party app holds a full
session to the user's Zomato/Swiggy account and calls their private APIs. That
very likely conflicts with the platforms' terms (unauthorized access through
non-official interfaces, automated access) and puts users' accounts at risk if
the tokens leak. It also breaks whenever the provider changes their login. This
needs the legal/terms review the README plans for after Phase 0, not copying.

## 4. Multi-provider comparison, as wired

1. User links each provider once (OTP flow above). Toastr keeps one session
   per provider.
2. User searches (text, voice or location).
3. App fans out provider calls in parallel from the device, using each session.
4. Results are normalized into common models (`freezed`/`json_serializable`),
   matched across providers (same restaurant / same item), and priced
   "true final": item price + delivery + packaging + taxes − best coupon.
5. The winner is opened in the provider app via URL scheme / app launcher for
   checkout. Toastr never touches payment.

## 5. What the equivalent looks like for bus apps

Good news: buses need far less of this than food.

- **Bus search is public.** Fares, seat availability and operator lists on
  redBus, AbhiBus, IntrCity, VRL, zingbus etc. are shown **without login**.
  Food apps need login because prices, fees and coupons depend on your address,
  membership and account. So the Toastr-style "connect your account" step is
  mostly unnecessary for us, which fits the existing decision in the README:
  **no logins through our app, deep-link instead.**
- **Where login does change price:** user-specific coupons, wallet cashback,
  loyalty tiers (e.g. redBus/AbhiBus wallet offers). Handle these as "public
  best coupon" in the MVP and leave personal offers out.

Recommended architecture, mirroring the useful parts of Toastr:

| Toastr piece | Bus ka Skyscanner equivalent |
|---|---|
| Flutter app | Flutter or Kotlin; Flutter if web/iOS come soon |
| Per-provider adapters, templates in Remote Config | Per-provider adapter: search → normalized `Trip` (operator, bus type, departure, arrival, boarding/dropping points, seats, base fare, fees, GST) |
| On-device fetching with user session | Prefer, in order: (1) official partner/affiliate APIs (redBus SeatSeller, AbhiBus partner, see `phase0/outreach/`), (2) aggregator APIs, (3) public search pages, only after the terms review |
| Cross-provider matching | Match on operator + departure time ± 15 min + route + bus type |
| True final price | fare + convenience fee + GST − best public coupon (Phase 0 measures this) |
| Hand-off by URL scheme | Deep link into the winning app's search or trip page; web URL fallback |
| Remote Config kill switches | Same: turn a provider off without an app release |

The skill's checklist (deep-link format, city IDs, fare composition, coupon
source) is the next thing to run, on the bus apps' own APKs.

## 6. Next steps to confirm

1. Get the `arm64-v8a` split for Toastr 2.1.30 (from the phone with
   `adb shell pm path com.atinnovations.toastr` + `adb pull`, or the `.apks`
   bundle it was downloaded as), then run `blutter` on `libapp.so` to recover
   Dart class names, Toastr's backend hosts and the provider endpoints.
2. Optional dynamic check on a test phone: a proxy (mitmproxy) will mostly be
   blocked by PairIP and certificate pinning; not worth it for learning.
3. Run the skill on redBus, AbhiBus, IntrCity, VRL and zingbus APKs for deep
   links and fare models, which matter more for our product.

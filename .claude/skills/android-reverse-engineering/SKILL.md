---
name: android-reverse-engineering
description: Decompile and reverse engineer Android APK/XAPK/JAR/AAR files with jadx or Vineflower, fingerprint the app framework, extract HTTP API endpoints (Retrofit, OkHttp, Ktor, Volley), map deep links, and trace call flows from UI to network. Use when asked to decompile or analyze an Android app, find its API endpoints or deep-link scheme, or understand how a booking app (redBus, AbhiBus, Paytm, MakeMyTrip, operator apps) builds fares, fees and coupons.
---

# Android Reverse Engineering

Adapted from [SimoneAvogadro/android-reverse-engineering-skill](https://github.com/SimoneAvogadro/android-reverse-engineering-skill)
(Apache-2.0, commit `0c7cf89`). The `scripts/` and `references/` folders are
copied unchanged from that repo; this SKILL.md is a condensed and modified
version with a section added for Bus ka Skyscanner. See `LICENSE` and
`NOTICE.md` in this folder.

All paths below are relative to this skill folder:
`.claude/skills/android-reverse-engineering/` (call it `$SKILL`).

## Ground rules for this project

- Only analyze APKs we are allowed to analyze, for interoperability research.
  Booking-site terms are reviewed after Phase 0 (see the repo README); flag
  anything that looks like it needs that review instead of acting on it.
- Never extract, store, or commit secrets, API keys, signing keys or user
  tokens found in an APK. Note *that* a key or signature exists, not its value.
- Don't commit decompiled sources or APKs. Work in a scratch directory outside
  the repo (for example `/tmp/re/<app>`), and commit only written findings.
- Our product decision is "no logins through our app, deep-link instead", so
  the highest-value outputs are deep-link formats and the public fare/fee
  model, not authenticated endpoints.

## Workflow

### 0. Fingerprint first

```bash
bash $SKILL/scripts/fingerprint.sh <file.apk|file.xapk>
```

Prints framework (Flutter / React Native / Cordova / Xamarin / native),
HTTP stack, DI/serialization libs, obfuscation level, notable SDKs, native
libs across splits, and a recommended next step. If the app is Flutter, RN,
Cordova or Xamarin, Java decompilation won't show the real logic: follow the
script's suggestion (for example `strings libapp.so`, or extract
`index.android.bundle`) instead of steps 2 to 5.

### 1. Check and install tools

```bash
bash $SKILL/scripts/check-deps.sh          # INSTALL_REQUIRED:<dep> / INSTALL_OPTIONAL:<dep>
bash $SKILL/scripts/install-dep.sh <dep>   # jadx, vineflower, dex2jar, ...
```

Needs Java 17+ and jadx; Vineflower and dex2jar are optional. Install
without sudo where possible; if it exits 2, show the user the printed manual
command. Windows: the matching `.ps1` scripts. Details:
`references/setup-guide.md`.

### 2. Decompile

```bash
bash $SKILL/scripts/decompile.sh [-o DIR] [--deobf] [--no-res] [--engine jadx|fernflower|both] <file>
```

- First pass: `jadx` (default). Large app overview: `--no-res`.
- Broken jadx output, heavy lambdas/generics, or JAR/AAR: `fernflower` or `both`.
- Obfuscated: add `--deobf`.
- XAPK and bundle-wrapper APKs are unpacked automatically; real code ends up
  in `<out>/base/sources/`.

CLI references: `references/jadx-usage.md`, `references/fernflower-usage.md`.

### 3. Read the structure

1. `resources/AndroidManifest.xml`: launcher Activity, Application class,
   services/receivers, permissions, and every `<intent-filter>` with
   `<data android:scheme/host/pathPrefix>`: these are the deep links.
2. Every `BuildConfig.java` (rarely obfuscated; base URLs, flavors, flags):
   `find <out>/sources -name BuildConfig.java -exec grep -H '=' {} \;`
3. Packages named `api`, `network`, `data`, `repository`, `service`; tell app
   code from libraries (`references/third_party_hosts.txt` helps filter).
4. Architecture: MVP (Presenter), MVVM (ViewModel/StateFlow), Clean (domain/data).

Obfuscated Kotlin app? Recover real class names from Kotlin metadata first:

```bash
bash $SKILL/scripts/recover-kotlin-names.sh <out>/sources <out>/mapping
bash $SKILL/scripts/lookup-name.sh <out>/mapping --grep '"/api/' <out>/sources
```

See `references/kotlin-name-recovery.md`.

### 4. Trace call flows

Application.onCreate (HTTP client, base URL, DI) → Activity/Fragment click
handler → ViewModel/Presenter → Repository → API interface → HTTP call.
With Dagger/Hilt, read `@Module` classes to see which implementation backs
which interface. When names are mangled, anchor on string literals, Retrofit
annotations and URL strings, which survive obfuscation.
More grep recipes: `references/call-flow-analysis.md`.

### 5. Extract APIs

```bash
bash $SKILL/scripts/find-api-calls.sh <out>/sources/            # everything
bash $SKILL/scripts/find-api-calls.sh <out>/sources/ --retrofit # or --urls, --auth, --paths
```

Document in two tiers:

**Tier 1, always:** one table of every endpoint, `?` where unknown.

| Host | Method | Path | Auth | Source file |
|------|--------|------|------|-------------|

**Tier 2, at most ~10 endpoints unless asked:** detail only for the flows
that matter (search, seat layout, fare/fee breakdown, coupon validation,
checkout handoff, anything with custom signing):

```markdown
### `METHOD /path`
- Source: `com.example.api.ApiService` (ApiService.java:42)
- Base URL / path params / query params / headers (names only, no secret values)
- Request body / response type
- Called from: `SearchActivity → SearchViewModel → BusRepository → ApiService`
```

Library-specific patterns: `references/api-extraction-patterns.md`.

## Bus ka Skyscanner: what to look for

When the target is a bus booking app, prioritize:

1. **Deep links** into a specific search or bus: scheme/host from the
   manifest, the Activity that handles it, and which extras or query params
   it reads (source/destination city IDs, date, operator, trip/service ID).
   Give one example URL per app.
2. **City and route identifiers**: are city IDs numeric, slugs or codes?
   Is there a bundled city list (assets/raw JSON, Room seed DB)?
3. **Fare composition**: where the app adds convenience fee, GST, and
   discounts. Find the model class for the fare breakdown and list its fields.
4. **Coupons/offers**: endpoint or remote-config key that lists public offers.
5. **Partner/affiliate hints**: affiliate IDs, UTM handling, partner SDKs.

## Output

1. Architecture summary (framework, pattern, main packages).
2. Tier 1 endpoint table, plus Tier 2 for key flows.
3. Call-flow map for the main feature (for bus apps: search → fare).
4. For bus apps: the deep-link format and fare-composition notes above.

Save written findings under `docs/re/<app>.md` in the repo; keep decompiled
output out of git.

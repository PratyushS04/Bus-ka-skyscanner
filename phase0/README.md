# Phase 0: measure the fare gap by hand

**Dates:** Tue 1 Dec – Mon 14 Dec 2026 (2 weeks)
**Question to answer:** for the same bus on the same day, how much does the checkout total differ across booking apps?
**Output:** the Gate 1 verdict (GO / GREY ZONE / PIVOT) on the Summary tab of [`phase0_tracker.xlsx`](phase0_tracker.xlsx), plus a fee table per platform and replies (or not) from two partner teams.

No code gets written in Phase 0. Every fare is checked by a person on their own phone.

## What's in this folder

| File | What it is |
|---|---|
| `phase0_tracker.xlsx` | The shared sheet. Upload it to Google Drive and open it with Google Sheets. All formulas work there |
| `tools/build_tracker.py` | Rebuilds an empty tracker. Only run it before data entry starts: it overwrites the file |
| `outreach/redbus-seatseller.md` | Draft email to the redBus SeatSeller partner team |
| `outreach/abhibus-partner.md` | Draft email to the AbhiBus partner team |

### Tracker tabs

| Tab | Who edits | Purpose |
|---|---|---|
| Read me | Nobody | Step-by-step check method, colour legend, example row |
| Observations | Checkers | One row per bus per platform. Yellow columns are typed, grey columns are formulas |
| Summary | Settings only | Gate 1 settings, headline results, verdict, per-platform table |
| Routes | Checkers | The 20 routes, travel dates, who checks what, progress, per-route gap |
| Fee rules | One owner | Fee rule per platform, backed by averages from Observations |
| Platforms | Rarely | Platform → group lookup and dropdown lists |

## The 20 routes

| Hub | Routes |
|---|---|
| Hyderabad | Bangalore, Chennai, Vijayawada, Pune, Nagpur |
| Pune | Mumbai, Goa, Nagpur, Bangalore |
| Nagpur | Mumbai, Indore, Raipur |
| Other major cities | Bangalore–Chennai, Bangalore–Goa, Mumbai–Ahmedabad, Mumbai–Goa, Delhi–Jaipur, Delhi–Lucknow, Delhi–Manali, Chennai–Coimbatore |

All routes are checked one way (from the hub, or the first city listed).

**Who checks what.** There are 4 checkers with 5 routes each. Routes are grouped by region so each person keeps seeing the same operators, which makes matching buses easier. To set real names, edit the checker table on the Routes tab (columns Q–U), and every assigned route updates with it.

| Checker | Routes |
|---|---|
| Checker 1 | Hyderabad to Bangalore, Chennai, Vijayawada, Pune, Nagpur |
| Checker 2 | Pune to Mumbai, Goa, Nagpur, Bangalore · Mumbai–Goa |
| Checker 3 | Nagpur to Mumbai, Indore, Raipur · Mumbai–Ahmedabad · Delhi–Jaipur |
| Checker 4 | Bangalore–Chennai · Bangalore–Goa · Chennai–Coimbatore · Delhi–Lucknow · Delhi–Manali |

Each checker does 10 route-date checks in Round 1 (about 3 hours) and 5 in Round 2.

**Travel dates (same for every route):**
- **Date A: Wed 9 Dec 2026.** Midweek, about one week ahead.
- **Date B: Fri 18 Dec 2026.** Weekend peak, about two and a half weeks ahead. It is close to the Christmas rush, so expect some fares to be higher.

Change them on the Routes tab if the team prefers other dates.

**Platforms per route:** redBus, AbhiBus, Paytm, MakeMyTrip, and one own-fleet brand (zingbus, IntrCity, FlixBus or Fresh Bus, whichever serves the route). Goibibo, ixigo, EaseMyTrip and the state RTC portal are optional extras.

## Schedule

| When | What | Owner |
|---|---|---|
| Tue 1 Dec | Agree the Gate 1 thresholds (Summary tab). Assign routes to checkers (Routes tab). Create the shared Drive folder for screenshots. Do one route together as a dry run | Team |
| Tue 1 Dec | Send the two partner emails in `outreach/` | Animesh |
| Tue 1 – Sat 5 Dec | **Round 1:** every route, both dates. About 40 route-date checks | Checkers |
| Sat 5 Dec | Fill in the Fee rules tab from Round 1 rows | Fee owner |
| Mon 7 – Thu 10 Dec | **Round 2:** re-check Date B (Fri 18 Dec) on every route, using the same buses, to see how fares move as the date gets closer. Enter with Round = 2 | Checkers |
| Thu 10 Dec | Re-check fee rules (weekly) and chase partner replies | Fee owner, Animesh |
| Mon 14 Dec | **Gate 1 review.** Read the verdict, scan the per-route and per-platform tables, decide | Team |

**Effort:** one route-date takes about 15–20 minutes (3–5 buses × 5 apps). Round 1 is about 10–13 person-hours. Round 2 is about half that. Split across 3–4 people, that is roughly an hour a day each.

## How to check one route and date

The full steps are on the **Read me** tab. The ones that matter most:

1. **Same 30-minute window.** Check every app for one route and date back to back, so fares don't move between apps.
2. **Android app, logged in.** Phase 1 is an Android app, and some fees and offers only show in the app or when logged in.
3. **Payment page, then stop.** Pick the same seat type on each app, untick optional insurance and donations, apply the best coupon any user could use, screenshot, and back out. **Never pay.**
4. **Same spelling for the operator** on every row for the same bus. The sheet matches rows on Round + Route + Date + Operator + Departure + Bus type (case and extra spaces don't matter).
5. **Record missing buses too.** If a bus isn't listed or is sold out on an app, add the row without a fare and say so in Notes. Coverage gaps are a finding as well.

Bank, card and UPI offers go in their own column and are left out of the totals, because they depend on the user. They are the v2 "My offers" feature, so we still want to see how big they are.

## Gate 1

These are starting points. The team agrees or changes them on Day 1 in the blue cells on the Summary tab.

| Setting | Proposed | Why |
|---|---|---|
| Minimum buses compared | 100 | About 20 routes × 2 dates × 2–3 matched buses |
| **GO** if median gap ≥ | ₹50 | The market study says the value is small if most routes differ by under ₹30 |
| …and another app beats redBus on ≥ | 40% of buses | redBus is the default app. If it is almost always cheapest, users don't need us |
| **PIVOT** if median gap < | ₹30 | Change the pitch to alerts and trust rather than price |
| Otherwise | GREY ZONE | Look at the per-route table. The gap may be real on some routes or bus types only |

"Gap" means the most expensive checkout total minus the cheapest, for one bus. The Summary tab also shows the gap across groups (the MakeMyTrip group vs everyone else), because apps inside one group may share fares.

## Data access work during Phase 0

- **Partner emails (Day 1).** Drafts are in `outreach/`. Fill in the placeholders and send from a company address, not a personal one. Log replies in the table below.
- **Affiliate and booking-site terms** are reviewed after Phase 0, as agreed on 1 Dec. During Phase 0, just note anything you see in the apps' terms or affiliate pages that looks relevant.

| Partner | Sent | Reply | Next step |
|---|---|---|---|
| redBus SeatSeller | | | |
| AbhiBus | | | |

## Rules

- Hand checks only. No scripts, bots or scrapers against booking sites in Phase 0.
- Never complete a payment.
- Don't store anyone else's personal data. Crop names and phone numbers out of screenshots.

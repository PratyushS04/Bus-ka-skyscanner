"""Build the Phase 0 fare-gap tracker workbook.

Usage:
    python phase0/tools/build_tracker.py [output.xlsx]

The workbook is the "shared sheet" from the roadmap. Upload it to Google Drive
and open with Google Sheets (all formulas work there), or use it in Excel.
Re-running this script overwrites the output file, so only re-run it before
the team has started entering data.
"""

import datetime as dt
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "phase0_tracker.xlsx"

N_ROWS = 1500          # data-entry rows on Observations
FIRST, LAST = 2, N_ROWS + 1

DATE_A = dt.date(2026, 12, 9)   # Wed: midweek, ~1 week lead time
DATE_B = dt.date(2026, 12, 18)  # Fri: weekend peak, ~2.5 weeks lead time

FONT = "Arial"
F_BODY = Font(name=FONT, size=10)
F_BOLD = Font(name=FONT, size=10, bold=True)
F_HEAD = Font(name=FONT, size=10, bold=True, color="000000")
F_TITLE = Font(name=FONT, size=14, bold=True)
F_SUB = Font(name=FONT, size=11, bold=True)
F_NOTE = Font(name=FONT, size=9, italic=True, color="555555")
F_INPUT = Font(name=FONT, size=10, color="0000FF")
FILL_INPUT_HEAD = PatternFill("solid", fgColor="FFE699")   # yellow: you fill these
FILL_AUTO_HEAD = PatternFill("solid", fgColor="D9D9D9")    # grey: formula, don't edit
FILL_INPUT = PatternFill("solid", fgColor="FFF2CC")
FILL_VERDICT = PatternFill("solid", fgColor="DDEBF7")
THIN = Side(style="thin", color="BFBFBF")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
WRAP = Alignment(wrap_text=True, vertical="top")
RUPEE = '"₹"#,##0;-"₹"#,##0;"₹"0'
PCT = "0.0%"

# ---------------------------------------------------------------- reference data

ROUTES = [
    # id, hub, from, to
    ("HYD-BLR", "Hyderabad", "Hyderabad", "Bangalore"),
    ("HYD-MAA", "Hyderabad", "Hyderabad", "Chennai"),
    ("HYD-VJA", "Hyderabad", "Hyderabad", "Vijayawada"),
    ("HYD-PNQ", "Hyderabad", "Hyderabad", "Pune"),
    ("HYD-NAG", "Hyderabad", "Hyderabad", "Nagpur"),
    ("PNQ-BOM", "Pune", "Pune", "Mumbai"),
    ("PNQ-GOI", "Pune", "Pune", "Goa (Panaji)"),
    ("PNQ-NAG", "Pune", "Pune", "Nagpur"),
    ("PNQ-BLR", "Pune", "Pune", "Bangalore"),
    ("NAG-BOM", "Nagpur", "Nagpur", "Mumbai"),
    ("NAG-IDR", "Nagpur", "Nagpur", "Indore"),
    ("NAG-RPR", "Nagpur", "Nagpur", "Raipur"),
    ("BLR-MAA", "Other major cities", "Bangalore", "Chennai"),
    ("BLR-GOI", "Other major cities", "Bangalore", "Goa (Panaji)"),
    ("BOM-AMD", "Other major cities", "Mumbai", "Ahmedabad"),
    ("BOM-GOI", "Other major cities", "Mumbai", "Goa (Panaji)"),
    ("DEL-JAI", "Other major cities", "Delhi", "Jaipur"),
    ("DEL-LKO", "Other major cities", "Delhi", "Lucknow"),
    ("DEL-MNL", "Other major cities", "Delhi", "Manali"),
    ("MAA-CBE", "Other major cities", "Chennai", "Coimbatore"),
]

# 4 checkers x 5 routes, grouped by region so each person keeps seeing the same operators.
CHECKERS = [
    ("Checker 1", "Hyderabad hub: Bangalore, Chennai, Vijayawada, Pune, Nagpur"),
    ("Checker 2", "Pune hub + Mumbai–Goa"),
    ("Checker 3", "Nagpur hub + Mumbai–Ahmedabad + Delhi–Jaipur"),
    ("Checker 4", "South + North: Bangalore–Chennai, Bangalore–Goa, Chennai–Coimbatore, Delhi–Lucknow, Delhi–Manali"),
]
ASSIGN = {  # route id -> checker number
    "HYD-BLR": 1, "HYD-MAA": 1, "HYD-VJA": 1, "HYD-PNQ": 1, "HYD-NAG": 1,
    "PNQ-BOM": 2, "PNQ-GOI": 2, "PNQ-NAG": 2, "PNQ-BLR": 2, "BOM-GOI": 2,
    "NAG-BOM": 3, "NAG-IDR": 3, "NAG-RPR": 3, "BOM-AMD": 3, "DEL-JAI": 3,
    "BLR-MAA": 4, "BLR-GOI": 4, "MAA-CBE": 4, "DEL-LKO": 4, "DEL-MNL": 4,
}
assert sorted(ASSIGN) == sorted(r[0] for r in ROUTES)

PLATFORMS = [
    # name, group, must check in Phase 0?
    ("redBus", "MakeMyTrip group", "Yes"),
    ("AbhiBus", "ixigo group", "Yes"),
    ("Paytm", "Paytm", "Yes"),
    ("MakeMyTrip", "MakeMyTrip group", "Yes"),
    ("zingbus", "Own fleet (direct)", "One own-fleet brand per route"),
    ("IntrCity", "Own fleet (direct)", "One own-fleet brand per route"),
    ("FlixBus", "Own fleet (direct)", "One own-fleet brand per route"),
    ("Fresh Bus", "Own fleet (direct)", "One own-fleet brand per route"),
    ("Goibibo", "MakeMyTrip group", "Optional"),
    ("ixigo", "ixigo group", "Optional"),
    ("EaseMyTrip", "Independent", "Optional"),
    ("State RTC portal", "Government", "Optional"),
    ("Other", "Other", "Optional"),
]

BUS_TYPES = ["AC Sleeper", "AC Seater", "AC Seater/Sleeper", "Non-AC Sleeper",
             "Non-AC Seater", "Non-AC Seater/Sleeper", "Electric AC Seater", "Other"]
SEAT_TYPES = ["Sleeper lower", "Sleeper upper", "Seater window", "Seater aisle", "Seater any"]

# ---------------------------------------------------------------- Observations columns
# (header, kind, width, note). kind: "in" = typed by checker, "auto" = formula.
OBS = [
    ("Checked at (IST)", "in", 17, "Date and time you reached the payment page, e.g. 02/12/2026 19:40. In Google Sheets: Ctrl+Alt+Shift+; inserts now."),
    ("Checker", "in", 11, "Pick your name from the list (names are set in the checker table on the Routes tab)."),
    ("Round", "in", 7, "1 = first pass (week 1), 2 = re-check (week 2). Part of the bus key, so the same bus in two rounds is compared separately."),
    ("Route ID", "in", 10, "Pick from the list (Routes tab)."),
    ("Route", "auto", 24, None),
    ("Travel date", "in", 11, "Departure date of the bus (the Date A or Date B from the Routes tab)."),
    ("Lead days", "auto", 7, None),
    ("Platform", "in", 13, "App you are checking. Use the Android app, not the website."),
    ("Group", "auto", 17, None),
    ("Operator", "in", 22, "Type the SAME spelling on every platform for the same bus, or the rows won't match."),
    ("Departure", "in", 9, "Departure time from the first boarding point, 24h, e.g. 21:30."),
    ("Bus type", "in", 17, "Pick from the list."),
    ("Seat type", "in", 13, "Seat you selected. Try to pick the same seat type on every platform."),
    ("Bus key", "auto", 30, None),
    ("Listed fare ₹", "in", 10, "Fare shown on the search results card, before opening seats."),
    ("Seat fare ₹", "in", 10, "Fare for the seat you selected, as shown on the review/checkout page before fees."),
    ("Platform fee ₹", "in", 10, "Convenience / platform / service fee. 0 if none."),
    ("GST & other charges ₹", "in", 11, "GST on the fee, insurance or other add-ons you could NOT untick. Untick optional insurance/donations first."),
    ("Auto discount ₹", "in", 10, "Discount applied without entering any code."),
    ("Best public coupon", "in", 13, "Best code any user can apply (from the app's offers list). Skip new-user-only and bank/UPI-only codes; note them in Notes."),
    ("Coupon saving ₹", "in", 10, "₹ saved by that coupon at this fare."),
    ("Checkout total ₹", "auto", 11, None),
    ("Bank/UPI offer seen", "in", 18, "Payment-method offers shown, e.g. 'HDFC CC 10% up to ₹150'. Not used in the totals."),
    ("Extra saving with offer ₹", "in", 11, "₹ that offer would save on this booking, if clear."),
    ("Screenshot link", "in", 18, "Link to the checkout screenshot in the shared Drive folder."),
    ("Notes", "in", 26, None),
    # ---- automatic analysis columns
    ("Platforms for this bus", "auto", 10, None),
    ("Cheapest for bus ₹", "auto", 10, None),
    ("Dearest for bus ₹", "auto", 10, None),
    ("Gap ₹", "auto", 9, None),
    ("Gap %", "auto", 8, None),
    ("Above cheapest ₹", "auto", 10, None),
    ("Is cheapest", "auto", 8, None),
    ("First row of bus", "auto", 8, None),
    ("Bus gap ₹ (once)", "auto", 10, None),
    ("Bus gap % (once)", "auto", 10, None),
    ("redBus total ₹ (once)", "auto", 11, None),
    ("Saving vs redBus ₹ (once)", "auto", 11, None),
    ("Cross-group gap ₹ (once)", "auto", 11, None),
    ("Fee % of seat fare", "auto", 9, None),
]
COL = {h: get_column_letter(i + 1) for i, (h, *_rest) in enumerate(OBS)}


def rng(header, sheet="Observations"):
    c = COL[header]
    prefix = f"{sheet}!" if sheet else ""
    return f"{prefix}${c}${FIRST}:${c}${LAST}"


def obs_formulas(r):
    """Return {header: formula} for row r of Observations."""
    c = {h: f"{COL[h]}{r}" for h in COL}
    R = lambda h: rng(h, sheet=None)  # noqa: E731  same-sheet absolute range
    key, tot, n = c["Bus key"], c["Checkout total ₹"], c["Platforms for this bus"]
    cheap, first = c["Cheapest for bus ₹"], c["First row of bus"]
    mmt = '"MakeMyTrip group"'
    return {
        "Route": f'=IF({c["Route ID"]}="","",IFERROR(INDEX(Routes!$C$2:$C$21,MATCH({c["Route ID"]},Routes!$A$2:$A$21,0))&" → "&INDEX(Routes!$D$2:$D$21,MATCH({c["Route ID"]},Routes!$A$2:$A$21,0)),"Unknown route"))',
        "Lead days": f'=IF(OR({c["Checked at (IST)"]}="",{c["Travel date"]}=""),"",{c["Travel date"]}-INT({c["Checked at (IST)"]}))',
        "Group": f'=IF({c["Platform"]}="","",IFERROR(INDEX(Platforms!$B$2:$B${len(PLATFORMS)+1},MATCH({c["Platform"]},Platforms!$A$2:$A${len(PLATFORMS)+1},0)),"Other"))',
        "Bus key": (f'=IF(OR({c["Route ID"]}="",{c["Travel date"]}="",{c["Operator"]}="",{c["Departure"]}=""),"",'
                    f'"R"&{c["Round"]}&"|"&{c["Route ID"]}&"|"&TEXT({c["Travel date"]},"yyyy-mm-dd")&"|"&LOWER(TRIM({c["Operator"]}))'
                    f'&"|"&TEXT({c["Departure"]},"hh:mm")&"|"&{c["Bus type"]})'),
        "Checkout total ₹": (f'=IF({c["Seat fare ₹"]}="","",{c["Seat fare ₹"]}+N({c["Platform fee ₹"]})+N({c["GST & other charges ₹"]})'
                             f'-N({c["Auto discount ₹"]})-N({c["Coupon saving ₹"]}))'),
        "Platforms for this bus": f'=IF(OR({key}="",{tot}=""),"",COUNTIFS({R("Bus key")},{key},{R("Checkout total ₹")},">0"))',
        "Cheapest for bus ₹": f'=IF({n}="","",_xlfn.MINIFS({R("Checkout total ₹")},{R("Bus key")},{key}))',
        "Dearest for bus ₹": f'=IF({n}="","",_xlfn.MAXIFS({R("Checkout total ₹")},{R("Bus key")},{key}))',
        "Gap ₹": f'=IF({n}="","",IF({n}<2,"",{c["Dearest for bus ₹"]}-{cheap}))',
        "Gap %": f'=IF({c["Gap ₹"]}="","",IF({cheap}=0,"",{c["Gap ₹"]}/{cheap}))',
        "Above cheapest ₹": f'=IF({n}="","",IF({n}<2,"",{tot}-{cheap}))',
        "Is cheapest": f'=IF({n}="","",IF({n}<2,"",IF({tot}={cheap},1,0)))',
        "First row of bus": (f'=IF({n}="",0,IF({n}<2,0,IF(COUNTIFS(${COL["Bus key"]}${FIRST}:{key},{key},'
                             f'${COL["Checkout total ₹"]}${FIRST}:{tot},">0")=1,1,0)))'),
        "Bus gap ₹ (once)": f'=IF({first}=1,{c["Gap ₹"]},"")',
        "Bus gap % (once)": f'=IF({first}=1,{c["Gap %"]},"")',
        "redBus total ₹ (once)": (f'=IF({first}<>1,"",IF(COUNTIFS({R("Bus key")},{key},{R("Platform")},"redBus",{R("Checkout total ₹")},">0")=0,"",'
                                  f'_xlfn.MINIFS({R("Checkout total ₹")},{R("Bus key")},{key},{R("Platform")},"redBus")))'),
        "Saving vs redBus ₹ (once)": f'=IF({c["redBus total ₹ (once)"]}="","",{c["redBus total ₹ (once)"]}-{cheap})',
        "Cross-group gap ₹ (once)": (
            f'=IF({first}<>1,"",IF(OR(COUNTIFS({R("Bus key")},{key},{R("Group")},{mmt},{R("Checkout total ₹")},">0")=0,'
            f'COUNTIFS({R("Bus key")},{key},{R("Group")},"<>"&{mmt},{R("Checkout total ₹")},">0")=0),"",'
            f'ABS(_xlfn.MINIFS({R("Checkout total ₹")},{R("Bus key")},{key},{R("Group")},{mmt})'
            f'-_xlfn.MINIFS({R("Checkout total ₹")},{R("Bus key")},{key},{R("Group")},"<>"&{mmt},{R("Checkout total ₹")},">0"))))'),
        "Fee % of seat fare": f'=IF(OR({c["Seat fare ₹"]}="",{c["Platform fee ₹"]}=""),"",IF({c["Seat fare ₹"]}=0,"",{c["Platform fee ₹"]}/{c["Seat fare ₹"]}))',
    }


RUPEE_COLS = {h for h, *_ in OBS if "₹" in h}
PCT_COLS = {"Gap %", "Bus gap % (once)", "Fee % of seat fare"}


# ---------------------------------------------------------------- helpers

def style_header(ws, row, headers_kinds, widths=None):
    for i, (h, kind) in enumerate(headers_kinds, start=1):
        cell = ws.cell(row=row, column=i, value=h)
        cell.font = F_HEAD
        cell.fill = FILL_INPUT_HEAD if kind == "in" else FILL_AUTO_HEAD
        cell.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
        cell.border = BOX
        if widths:
            ws.column_dimensions[get_column_letter(i)].width = widths[i - 1]


def put(ws, ref, value, font=F_BODY, fmt=None, fill=None, align=None):
    cell = ws[ref]
    cell.value = value
    cell.font = font
    if fmt:
        cell.number_format = fmt
    if fill:
        cell.fill = fill
    if align:
        cell.alignment = align
    return cell


# ---------------------------------------------------------------- build

wb = Workbook()

# ---- Read me
ws = wb.active
ws.title = "Read me"
ws.column_dimensions["A"].width = 3
ws.column_dimensions["B"].width = 120
lines = [
    ("Bus fare comparison: Phase 0 fare-gap tracker", F_TITLE),
    ("Goal: measure how much the checkout total for the SAME bus differs across booking apps, before we write any code. Gate 1 (Summary tab) uses this data.", F_BODY),
    ("", F_BODY),
    ("Colour legend", F_SUB),
    ("YELLOW header = you type here.   GREY header = formula, do not edit or overwrite.   Blue-text cells on Summary/Routes are settings you may change.", F_BODY),
    ("", F_BODY),
    ("How to check one route + date (about 15–20 minutes)", F_SUB),
    ("1. Pick a route and travel date from the Routes tab (assigned to you in the 'Checker' column).", F_BODY),
    ("2. Do all platforms for that route + date within one 30-minute window, on your Android phone, logged in to each app.", F_BODY),
    ("3. Choose 3–5 buses that appear on at least 2 apps: the cheapest you see, a big operator (e.g. VRL, SRS, Orange, Neeta), and the own-fleet brand if it serves the route.", F_BODY),
    ("4. For each bus on each app: pick a seat of the same type, go to the payment page, untick optional insurance/donations, and STOP. Never pay.", F_BODY),
    ("5. Apply the best coupon that any user could use. Do not count new-user-only or bank/UPI-only codes in the totals; write them in 'Bank/UPI offer seen' or Notes.", F_BODY),
    ("6. Screenshot the payment page, save it to the shared Drive folder as ROUTE_DATE_PLATFORM_OPERATOR_TIME.png, and paste the link.", F_BODY),
    ("7. Enter one row per bus per platform on the Observations tab. Spell the operator the same way on every row for that bus, or the rows will not be matched.", F_BODY),
    ("8. If a bus is sold out or missing on an app, add a row with only the inputs up to 'Seat type' and write 'not listed' or 'sold out' in Notes. Leave the fare blank.", F_BODY),
    ("", F_BODY),
    ("Example row (format only, do not copy into Observations)", F_SUB),
]
for i, (text, font) in enumerate(lines, start=1):
    put(ws, f"B{i}", text, font=font, align=Alignment(wrap_text=True, vertical="top"))
ex_row = len(lines) + 1
example = [
    ("Checked at (IST)", "02/12/2026 19:40"), ("Checker", "Animesh"), ("Round", "1"),
    ("Route ID", "HYD-BLR"), ("Travel date", "09/12/2026"), ("Platform", "AbhiBus"),
    ("Operator", "Orange Travels"), ("Departure", "21:30"), ("Bus type", "AC Sleeper"),
    ("Seat type", "Sleeper lower"), ("Listed fare ₹", "1,199"), ("Seat fare ₹", "1,249"),
    ("Platform fee ₹", "35"), ("GST & other charges ₹", "6"), ("Auto discount ₹", "0"),
    ("Best public coupon", "BUS100"), ("Coupon saving ₹", "100"),
    ("Checkout total ₹ (auto)", "1,190"), ("Bank/UPI offer seen", "ICICI CC 10% up to ₹150"),
    ("Extra saving with offer ₹", "119"), ("Screenshot link", "drive.google.com/…"),
    ("Notes", "Window seat was ₹50 more"),
]
for j, (k, v) in enumerate(example):
    put(ws, f"B{ex_row + j}", f"{k}:  {v}", font=F_INPUT if "(auto)" not in k else F_BODY)
r = ex_row + len(example) + 1
more = [
    ("What the numbers mean", F_SUB),
    ("Checkout total = Seat fare + Platform fee + GST & other charges − Auto discount − Coupon saving. Payment-method (bank/UPI) offers are NOT included, because they depend on the user.", F_BODY),
    ("Bus key = Round | Route | Travel date | Operator | Departure | Bus type. Rows with the same key are treated as the same bus.", F_BODY),
    ("Gap = most expensive minus cheapest checkout total for one bus across apps. Saving vs redBus = redBus total minus cheapest total (what a redBus user would save).", F_BODY),
    ("Cross-group gap = cheapest in the MakeMyTrip group (redBus, MakeMyTrip, Goibibo) vs cheapest everywhere else. Apps in the same group may share inventory and fares.", F_BODY),
    ("", F_BODY),
    ("Rules", F_SUB),
    ("Check by hand only. No scripts or bots against the booking sites during Phase 0.", F_BODY),
    ("Never complete a payment and never store anyone else's personal data. Crop names/phone numbers out of screenshots.", F_BODY),
    ("Gate thresholds on the Summary tab are starting points for the team to agree on Day 1, not final.", F_BODY),
]
for j, (text, font) in enumerate(more):
    put(ws, f"B{r + j}", text, font=font, align=Alignment(wrap_text=True, vertical="top"))

# ---- Routes
wr = wb.create_sheet("Routes")
heads = [("Route ID", "auto"), ("Hub", "auto"), ("From", "auto"), ("To", "auto"),
         ("Date A (Wed)", "in"), ("Date B (Fri)", "in"), ("Own-fleet brand to check", "in"),
         ("Checker", "in"), ("Round 1 done (Y/N)", "in"), ("Round 2 done (Y/N)", "in"),
         ("Rows entered", "auto"), ("Buses compared", "auto"), ("Avg gap ₹", "auto"),
         ("Max gap ₹", "auto"), ("Buses with gap ≥ threshold", "auto")]
style_header(wr, 1, heads, [9, 18, 11, 13, 12, 12, 20, 12, 10, 10, 9, 10, 10, 10, 12])
wr["E1"].comment = Comment("Default travel dates: Wed 9 Dec 2026 (midweek) and Fri 18 Dec 2026 (weekend peak). Change if the team agrees other dates.", "Phase 0")
wr["G1"].comment = Comment("Whichever of zingbus / IntrCity / FlixBus / Fresh Bus actually runs this route. Leave blank if none.", "Phase 0")
for i, (rid, hub, frm, to) in enumerate(ROUTES, start=2):
    for col, val in zip("ABCD", (rid, hub, frm, to)):
        put(wr, f"{col}{i}", val)
    put(wr, f"E{i}", DATE_A, font=F_INPUT, fmt="ddd dd-mmm-yy", fill=FILL_INPUT)
    put(wr, f"F{i}", DATE_B, font=F_INPUT, fmt="ddd dd-mmm-yy", fill=FILL_INPUT)
    for col in "GIJ":
        put(wr, f"{col}{i}", None, font=F_INPUT, fill=FILL_INPUT)
    # Checker: points at the name table, so renaming a checker updates all their routes.
    put(wr, f"H{i}", f"=$R${1 + ASSIGN[rid]}", fill=FILL_INPUT)
    put(wr, f"K{i}", f'=COUNTIF({rng("Route ID")},A{i})', fmt="0")
    put(wr, f"L{i}", f'=COUNTIFS({rng("Route ID")},A{i},{rng("First row of bus")},1)', fmt="0")
    put(wr, f"M{i}", f'=IF(L{i}=0,"–",AVERAGEIFS({rng("Bus gap ₹ (once)")},{rng("Route ID")},A{i},{rng("First row of bus")},1))', fmt=RUPEE)
    put(wr, f"N{i}", f'=IF(L{i}=0,"–",_xlfn.MAXIFS({rng("Bus gap ₹ (once)")},{rng("Route ID")},A{i},{rng("First row of bus")},1))', fmt=RUPEE)
    put(wr, f"O{i}", f'=COUNTIFS({rng("Route ID")},A{i},{rng("Bus gap ₹ (once)")},">="&Summary!$C$7)', fmt="0")
wr["H1"].comment = Comment("Filled from the checker table on the right (columns Q–U). Rename people there. "
                           "To move one route to someone else, overwrite this cell with =$R$2, =$R$3, =$R$4 or =$R$5.",
                           "Phase 0", width=260, height=100)

# checker table: 4 checkers x 5 routes, grouped by region
for j, (h, kind) in enumerate([("Checker #", "auto"), ("Name (edit here)", "in"), ("Routes", "auto"),
                               ("Rows entered", "auto"), ("Round 1 routes done", "auto")]):
    c = wr.cell(row=1, column=17 + j, value=h)
    c.font = F_HEAD
    c.fill = FILL_INPUT_HEAD if kind == "in" else FILL_AUTO_HEAD
    c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
    c.border = BOX
for col, w in zip("PQRSTU", (3, 9, 16, 8, 9, 10)):
    wr.column_dimensions[col].width = w
for k, (name, area) in enumerate(CHECKERS, start=1):
    r = 1 + k
    put(wr, f"Q{r}", k, fmt="0")
    put(wr, f"R{r}", name, font=F_INPUT, fill=FILL_INPUT)
    wr[f"R{r}"].comment = Comment(f"Routes: {area}", "Phase 0", width=240, height=60)
    put(wr, f"S{r}", f"=COUNTIF($H$2:$H$21,R{r})", fmt="0")
    put(wr, f"T{r}", f'=IF(R{r}="",0,COUNTIF({rng("Checker")},R{r}))', fmt="0")
    put(wr, f"U{r}", f'=COUNTIFS($H$2:$H$21,R{r},$I$2:$I$21,"Y")', fmt="0")
put(wr, "Q7", "Each checker does both dates for their 5 routes in Round 1 (10 route-date checks, about 3 hours) "
    "and Date B again in Round 2 (5 checks).", font=F_NOTE)

wr.freeze_panes = "B2"
yn = DataValidation(type="list", formula1='"Y,N"', allow_blank=True)
wr.add_data_validation(yn)
yn.add("I2:J21")

# ---- Platforms
wp = wb.create_sheet("Platforms")
style_header(wp, 1, [("Platform", "auto"), ("Group", "auto"), ("Check in Phase 0?", "auto")], [18, 20, 30])
for i, row in enumerate(PLATFORMS, start=2):
    for col, val in zip("ABC", row):
        put(wp, f"{col}{i}", val)
note_r = len(PLATFORMS) + 3
put(wp, f"A{note_r}", "Groups follow the market study: redBus, MakeMyTrip and Goibibo are one group; ixigo owns AbhiBus (since 2021). "
    "Fares inside one group may match, so cross-group gaps matter most.", font=F_NOTE)
put(wp, f"A{note_r+1}", "Lists for dropdowns (bus type, seat type):", font=F_BOLD)
for i, bt in enumerate(BUS_TYPES):
    put(wp, f"E{i+2}", bt)
for i, st in enumerate(SEAT_TYPES):
    put(wp, f"F{i+2}", st)
put(wp, "E1", "Bus types", font=F_HEAD, fill=FILL_AUTO_HEAD)
put(wp, "F1", "Seat types", font=F_HEAD, fill=FILL_AUTO_HEAD)
wp.column_dimensions["E"].width = 22
wp.column_dimensions["F"].width = 16

# ---- Observations
wo = wb.create_sheet("Observations", 1)
style_header(wo, 1, [(h, k) for h, k, *_ in OBS], [w for _, _, w, _ in OBS])
wo.row_dimensions[1].height = 54
for h, kind, _w, note in OBS:
    cell = wo[f"{COL[h]}1"]
    if note:
        cell.comment = Comment(note, "Phase 0", width=260, height=110)
    elif kind == "auto":
        cell.comment = Comment("Formula. Don't type here.", "Phase 0")

for r in range(FIRST, LAST + 1):
    f = obs_formulas(r)
    for h, kind, *_ in OBS:
        cell = wo[f"{COL[h]}{r}"]
        cell.font = F_BODY if kind == "auto" else F_INPUT
        if kind == "auto":
            cell.value = f[h]
        if h in RUPEE_COLS:
            cell.number_format = RUPEE
        elif h in PCT_COLS:
            cell.number_format = PCT
        elif h == "Checked at (IST)":
            cell.number_format = "dd-mmm-yy hh:mm"
        elif h == "Travel date":
            cell.number_format = "ddd dd-mmm-yy"
        elif h == "Departure":
            cell.number_format = "hh:mm"
        elif h in ("Lead days", "Platforms for this bus", "Is cheapest", "First row of bus", "Round"):
            cell.number_format = "0"

wo.freeze_panes = f"{COL['Route']}2"
wo.auto_filter.ref = f"A1:{get_column_letter(len(OBS))}{LAST}"


def dv_list(formula, header, error):
    dv = DataValidation(type="list", formula1=formula, allow_blank=True, showErrorMessage=True,
                        errorTitle="Pick from the list", error=error)
    wo.add_data_validation(dv)
    dv.add(f"{COL[header]}{FIRST}:{COL[header]}{LAST}")


dv_list("Routes!$A$2:$A$21", "Route ID", "Use a Route ID from the Routes tab.")
dv_chk = DataValidation(type="list", formula1="Routes!$R$2:$R$5", allow_blank=True, showErrorMessage=True,
                        errorStyle="warning", errorTitle="Unknown checker",
                        error="Pick a name from the checker table on the Routes tab so your rows are counted.")
wo.add_data_validation(dv_chk)
dv_chk.add(f"{COL['Checker']}{FIRST}:{COL['Checker']}{LAST}")
dv_list(f"Platforms!$A$2:$A${len(PLATFORMS)+1}", "Platform", "Use a platform from the Platforms tab (or 'Other').")
dv_list(f"Platforms!$E$2:$E${len(BUS_TYPES)+1}", "Bus type", "Use a bus type from the list.")
dv_list(f"Platforms!$F$2:$F${len(SEAT_TYPES)+1}", "Seat type", "Use a seat type from the list.")
dv_list('"1,2"', "Round", "Round is 1 or 2.")
for h in ("Listed fare ₹", "Seat fare ₹", "Platform fee ₹", "GST & other charges ₹", "Auto discount ₹", "Coupon saving ₹", "Extra saving with offer ₹"):
    dv = DataValidation(type="decimal", operator="between", formula1="0", formula2="100000", allow_blank=True,
                        showErrorMessage=True, errorTitle="Rupees only", error="Enter a rupee amount (numbers only, no ₹ sign).")
    wo.add_data_validation(dv)
    dv.add(f"{COL[h]}{FIRST}:{COL[h]}{LAST}")

# highlight the cheapest row of each matched bus in green
green = PatternFill("solid", fgColor="E2EFDA")
wo.conditional_formatting.add(
    f"A{FIRST}:{COL['Checkout total ₹']}{LAST}",
    FormulaRule(formula=[f'${COL["Is cheapest"]}{FIRST}=1'], fill=green))

# ---- Fee rules
wf = wb.create_sheet("Fee rules")
fheads = [("Platform", "auto"), ("Rows seen", "auto"), ("Avg platform fee ₹", "auto"), ("Min fee ₹", "auto"),
          ("Max fee ₹", "auto"), ("Avg fee % of seat fare", "auto"), ("Rule as we understand it", "in"),
          ("Fee type (Flat/%/Slab/None)", "in"), ("GST on fee? (Y/N)", "in"), ("Last checked", "in"),
          ("Evidence link", "in"), ("Notes", "in")]
style_header(wf, 1, fheads, [16, 9, 11, 9, 9, 11, 40, 14, 10, 12, 22, 30])
wf.row_dimensions[1].height = 40
for i, (name, _g, _c) in enumerate(PLATFORMS, start=2):
    put(wf, f"A{i}", name)
    put(wf, f"B{i}", f'=COUNTIFS({rng("Platform")},A{i},{rng("Platform fee ₹")},"<>")', fmt="0")
    put(wf, f"C{i}", f'=IF(B{i}=0,"–",AVERAGEIFS({rng("Platform fee ₹")},{rng("Platform")},A{i}))', fmt=RUPEE)
    put(wf, f"D{i}", f'=IF(B{i}=0,"–",_xlfn.MINIFS({rng("Platform fee ₹")},{rng("Platform")},A{i},{rng("Platform fee ₹")},"<>"))', fmt=RUPEE)
    put(wf, f"E{i}", f'=IF(B{i}=0,"–",_xlfn.MAXIFS({rng("Platform fee ₹")},{rng("Platform")},A{i}))', fmt=RUPEE)
    put(wf, f"F{i}", f'=IF(COUNTIFS({rng("Platform")},A{i},{rng("Fee % of seat fare")},">=0")=0,"–",AVERAGEIFS({rng("Fee % of seat fare")},{rng("Platform")},A{i}))', fmt=PCT)
    for col in "GHIJKL":
        put(wf, f"{col}{i}", None, font=F_INPUT, fill=FILL_INPUT)
    wf[f"J{i}"].number_format = "dd-mmm-yy"
fn = len(PLATFORMS) + 3
put(wf, f"A{fn}", "Fill the yellow columns once per platform after Round 1, then re-check weekly. This becomes the fee table the app uses for 'true final price'.", font=F_NOTE)
wf.freeze_panes = "B2"

# ---- Summary
wsum = wb.create_sheet("Summary", 1)
wsum.column_dimensions["A"].width = 3
wsum.column_dimensions["B"].width = 46
for col in "CDEFGH":
    wsum.column_dimensions[col].width = 15
put(wsum, "B1", "Phase 0 summary and Gate 1", font=F_TITLE)
put(wsum, "B2", "Everything below updates as rows are added to Observations. A 'bus' = one bus key seen on 2+ platforms.", font=F_NOTE)

put(wsum, "B4", "Gate 1 settings (team to agree, Day 1)", font=F_SUB)
settings = [
    ("Minimum buses compared before deciding", 100, "0", "About 20 routes × 2 dates × 2–3 buses. Below this the verdict says NOT ENOUGH DATA."),
    ("GO if median gap is at least (₹)", 50, RUPEE, "Proposed starting point. Market study: 'if most routes differ by under ₹30, the value is small.'"),
    ("Gap threshold for 'meaningful' bus (₹)", 50, RUPEE, "Used for the share-of-buses metrics and the Routes tab."),
    ("…and redBus is NOT the cheapest on at least", 0.40, PCT, "Share of buses quoted on redBus where another app is cheaper. redBus is the default app most users open."),
    ("PIVOT if median gap is below (₹)", 30, RUPEE, "Below this, change the pitch to alerts and trust rather than price (Roadmap, Gate 1)."),
]
for j, (label, val, fmt, note) in enumerate(settings):
    r = 5 + j
    put(wsum, f"B{r}", label)
    put(wsum, f"C{r}", val, font=F_INPUT, fmt=fmt, fill=FILL_INPUT)
    wsum[f"C{r}"].comment = Comment(note, "Phase 0", width=280, height=90)
MIN_N, GO_MED, THR, GO_SHARE, PIV_MED = "$C$5", "$C$6", "$C$7", "$C$8", "$C$9"

put(wsum, "B11", "Results", font=F_SUB)
gap1 = rng("Bus gap ₹ (once)")
gapp = rng("Bus gap % (once)")
sav = rng("Saving vs redBus ₹ (once)")
xg = rng("Cross-group gap ₹ (once)")
results = [
    ("Rows entered", f'=COUNT({rng("Checkout total ₹")})', "0"),
    ("Buses compared (2+ platforms)", f'=SUM({rng("First row of bus")})', "0"),
    ("Median gap ₹ (dearest − cheapest app)", f'=IFERROR(MEDIAN({gap1}),"–")', RUPEE),
    ("Average gap ₹", f'=IFERROR(AVERAGE({gap1}),"–")', RUPEE),
    ("Median gap %", f'=IFERROR(MEDIAN({gapp}),"–")', PCT),
    ("Share of buses with gap ≥ threshold", f'=IF(C13=0,"–",COUNTIF({gap1},">="&{THR})/C13)', PCT),
    ("Share of buses with gap ≥ ₹100", f'=IF(C13=0,"–",COUNTIF({gap1},">=100")/C13)', PCT),
    ("Buses quoted on redBus", f'=COUNT({sav})', "0"),
    ("Share where another app beats redBus", f'=IF(C19=0,"–",COUNTIF({sav},">0")/C19)', PCT),
    ("Median saving vs redBus ₹", f'=IFERROR(MEDIAN({sav}),"–")', RUPEE),
    ("Buses seen in and outside MakeMyTrip group", f'=COUNT({xg})', "0"),
    ("Median cross-group gap ₹", f'=IFERROR(MEDIAN({xg}),"–")', RUPEE),
]
for j, (label, formula, fmt) in enumerate(results):
    r = 12 + j
    put(wsum, f"B{r}", label)
    put(wsum, f"C{r}", formula, fmt=fmt)
# rows: 12 rows,13 buses,14 median,15 avg,16 med%,17 share thr,18 share100,19 redbus n,20 share beats,21 med saving,22 xg n,23 med xg

put(wsum, "B25", "Gate 1 verdict", font=F_SUB)
verdict = (f'=IF(C13<{MIN_N},"NOT ENOUGH DATA ("&C13&" of "&{MIN_N}&" buses)",'
           f'IF(C14<{PIV_MED},"PIVOT: gaps too small, pitch alerts and trust instead of price",'
           f'IF(AND(C14>={GO_MED},N(C20)>={GO_SHARE}),"GO: build the MVP",'
           f'"GREY ZONE: gaps exist but below GO bar, discuss as a team")))')
put(wsum, "B26", verdict, font=Font(name=FONT, size=12, bold=True), fill=FILL_VERDICT,
    align=Alignment(wrap_text=True, vertical="center"))
wsum.merge_cells("B26:E26")
wsum.row_dimensions[26].height = 30
put(wsum, "B27", "GO needs both: median gap ≥ GO bar AND another app beats redBus often enough. PIVOT if median gap < PIVOT bar. Anything else is a grey zone.", font=F_NOTE)

put(wsum, "B29", "By platform", font=F_SUB)
ph = ["Platform", "Rows", "Rows in matched buses", "Times cheapest", "Cheapest rate", "Avg above cheapest ₹", "Avg platform fee ₹"]
for j, h in enumerate(ph):
    c = wsum.cell(row=30, column=2 + j, value=h)
    c.font = F_HEAD
    c.fill = FILL_AUTO_HEAD
    c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
    c.border = BOX
wsum.row_dimensions[30].height = 30
for i, (name, _g, _c) in enumerate(PLATFORMS):
    r = 31 + i
    put(wsum, f"B{r}", name)
    put(wsum, f"C{r}", f'=COUNTIFS({rng("Platform")},B{r},{rng("Checkout total ₹")},">0")', fmt="0")
    put(wsum, f"D{r}", f'=COUNTIFS({rng("Platform")},B{r},{rng("Platforms for this bus")},">=2")', fmt="0")
    put(wsum, f"E{r}", f'=COUNTIFS({rng("Platform")},B{r},{rng("Is cheapest")},1)', fmt="0")
    put(wsum, f"F{r}", f'=IF(D{r}=0,"–",E{r}/D{r})', fmt=PCT)
    put(wsum, f"G{r}", f'=IF(D{r}=0,"–",AVERAGEIFS({rng("Above cheapest ₹")},{rng("Platform")},B{r},{rng("Platforms for this bus")},">=2"))', fmt=RUPEE)
    put(wsum, f"H{r}", f'=IF(COUNTIFS({rng("Platform")},B{r},{rng("Platform fee ₹")},"<>")=0,"–",AVERAGEIFS({rng("Platform fee ₹")},{rng("Platform")},B{r}))', fmt=RUPEE)
end = 31 + len(PLATFORMS)
put(wsum, f"B{end+1}", "Ties count as cheapest for every tied app, so 'Times cheapest' can add up to more than the number of buses. Per-route numbers are on the Routes tab.", font=F_NOTE)

wb.save(OUT)
print(f"wrote {OUT}")

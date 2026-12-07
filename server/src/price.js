// "True final price" for one seat: what you'd pay at checkout, as far as we can know it
// without logging in.
//
//   total = base fare − public discount + GST + convenience fee
//
// - base fare: the cheapest seat's fare as the app lists it.
// - public discount: only discounts the app applies for a guest (no login, no code to type).
//   Login-only deals and personal wallet cash are left out.
// - GST: 5% on AC buses, 0 on non-AC (India GST on passenger road transport).
//   Checked on AbhiBus: its seat layout lists gst = 5% of the seat fare on top of the fare.
//   For redBus we assume the same and mark it as an estimate.
// - convenience fee: both apps show ₹0 on search today (AbhiBus runs a zero-fee promo; redBus
//   returns convenienceFee: 0). Marked as an estimate because it can appear at checkout.

export const GST_RATE_AC = 0.05;

export function finalPrice({ base, discount = 0, ac, gstKnown = false, fee = 0, feeKnown = false }) {
  const gst = ac ? Math.round(base * GST_RATE_AC) : 0;
  const total = base - discount + gst + fee;
  return {
    base,
    discount,
    gst,
    fee,
    total,
    // Which parts are estimates, so the UI can say so.
    estimated: { gst: ac && !gstKnown, fee: !feeKnown },
  };
}

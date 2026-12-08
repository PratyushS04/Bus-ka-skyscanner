// Final price for the cheapest seat: what you'd pay at checkout without logging in.
//
//   total = fare − guest offer + GST + convenience fee
//
// Each app was walked to its checkout page on 8 Dec 2026 (no login, no booking) and its real
// "amount to pay" compared with what this formula gives from the search result:
//
// | App      | GST                                   | Fee           | Matches checkout?                  |
// |----------|---------------------------------------|---------------|------------------------------------|
// | AbhiBus  | 5% of the fare BEFORE the offer       | none          | yes: ₹2,039 + ₹101.95 − ₹100       |
// | IntrCity | 5% of the fare (search lists it)      | none          | yes: ₹1,249 + ₹62.45 = ₹1,311      |
// | zingbus  | 5% of the fare AFTER the auto coupon  | ₹49 + ₹9 GST  | yes, on 3 buses (checkout API)     |
// | redBus   | not shown until passenger details     | ₹0 in layout  | no: GST stays an estimate          |
//
// redBus only adds tax after you type a name, age and phone number (that step holds the seat),
// so we stop short of it and keep its GST marked as an estimate.

export const GST_RATE = 0.05;

const paise = (n) => Math.round(n * 100) / 100;

// base: cheapest seat's listed fare. discount: offer a guest gets automatically.
// gst: give it when the app states it; otherwise 5% on AC (on the fare, or on fare − discount
// when gstOnNet), 0 on non-AC. gstKnown / feeKnown: checked against the app's checkout.
export function finalPrice({ base, discount = 0, ac, gst = null, gstOnNet = false, gstKnown = false, fee = 0, feeKnown = false }) {
  const tax = gst ?? (ac ? Math.round((gstOnNet ? base - discount : base) * GST_RATE * 100) / 100 : 0);
  const estimated = { gst: !gstKnown && (ac || gst != null), fee: !feeKnown };
  return {
    base,
    discount,
    gst: paise(tax),
    fee: paise(fee),
    total: paise(base - discount + tax + fee),
    estimated,
    exact: !estimated.gst && !estimated.fee,
  };
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSearch, createSeats } from '../src/search.js';
import { createCache } from '../src/cache.js';
import { normalizeOperator, sameOperator } from '../src/match.js';
import { finalPrice } from '../src/price.js';
import { createServer } from '../src/server.js';

// Fixtures are trimmed real responses from 7 Dec 2026 (Hyderabad -> Bangalore, 20 Dec 2026),
// except the "Sample Non AC Travels" row in abhibus-search.json, added to cover non-AC buses.
const fx = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));

function fakePost() {
  const calls = [];
  const post = async (url, body, headers) => {
    calls.push({ url, body, headers });
    if (url.includes('abhibus.com')) return fx('abhibus-search.json');
    const u = new URL(url);
    const group = u.searchParams.get('groupId');
    if (group === '33000') return fx('redbus-group-ksrtc.json');
    if (group !== '0') return fx('redbus-group-empty.json');
    if (u.searchParams.get('offset') === '0') return fx('redbus-search.json');
    return fx('redbus-group-empty.json');
  };
  return { post, calls };
}

const q = { from: 'hyderabad', to: 'bangalore', date: '2026-12-20' };

test('final price: base − discount + 5% GST on AC', () => {
  assert.deepEqual(finalPrice({ base: 2089, discount: 50, ac: true }), {
    base: 2089, discount: 50, gst: 104, fee: 0, total: 2143, estimated: { gst: true, fee: true },
  });
  assert.equal(finalPrice({ base: 900, ac: false }).total, 900);
});

test('operator names match across apps', () => {
  assert.ok(sameOperator('VSR Tours and Travels', 'VSR Tours & Travels'));
  assert.ok(sameOperator('KSRTC (Karnataka)', 'KSRTC'));
  assert.ok(!sameOperator('LVP Travels', 'VSR Tours & Travels'));
  assert.equal(normalizeOperator('GR TRANS (GRT)'), 'grtrans');
  // spelling variants seen live on 7 Dec 2026
  assert.ok(sameOperator('Gurukripa Travels', 'Gurukrupa Travels.'));
  assert.ok(sameOperator('GEE PEE TRAVELS', 'Geepee Travels'));
  assert.ok(sameOperator('FRESHBUS', 'Fresh Bus Electric'));
  assert.ok(sameOperator('BSR Tours And Travels', 'BSR Travels Grand'));
  assert.ok(sameOperator('Tanaaz Travel & Cargo', 'Tanaaz Travel Agency'));
  assert.ok(sameOperator('S B Travels', 'SB Travels and Cargo'));
  // ...but short or clearly different names don't match
  assert.ok(!sameOperator('KBN Travels', 'KPN Travels'));
  assert.ok(!sameOperator('Sri Krishna Travels', 'Sri Krishnaveni Travels'));
});

test('redBus request uses the website search call, with no cookies', async () => {
  const { post, calls } = fakePost();
  await createSearch({ post })(q);
  const rb = calls.filter((c) => c.url.includes('redbus.in'));
  const first = new URL(rb[0].url);
  assert.equal(first.pathname, '/rpw/api/searchResults');
  assert.equal(first.searchParams.get('fromCity'), '124');
  assert.equal(first.searchParams.get('toCity'), '122');
  assert.equal(first.searchParams.get('DOJ'), '20-Dec-2026');
  // fixture says 277 private buses but page 2 is empty, so: page 1, page 2, then 2 RTC groups
  assert.equal(rb.length, 4);
  for (const c of calls) assert.ok(!JSON.stringify(c.headers ?? {}).toLowerCase().includes('cookie'));
});

test('AbhiBus request body', async () => {
  const { post, calls } = fakePost();
  await createSearch({ post })(q);
  const ab = calls.find((c) => c.url.includes('abhibus.com'));
  assert.equal(ab.url, 'https://www.abhibus.com/buslist/v3/services');
  assert.equal(ab.body.sourceid, 3);
  assert.equal(ab.body.destinationid, 7);
  assert.equal(ab.body.jdate, '2026-12-20');
  assert.equal(ab.headers['x-app-name'], 'nextgenweb');
});

test('same bus on both apps is merged and priced', async () => {
  const { post } = fakePost();
  const r = await createSearch({ post })(q);
  assert.equal(r.providers.redbus.ok, true);
  assert.equal(r.providers.abhibus.ok, true);

  const vsr = r.buses.find((b) => /VSR/.test(b.operator));
  assert.equal(vsr.departure, '2026-12-20T21:00');
  const abVsr = vsr.offers.find((o) => o.provider === 'abhibus');
  assert.equal(abVsr.arrival, '2026-12-21T07:00');
  assert.equal(abVsr.durationMin, 600);
  assert.deepEqual(vsr.offers.map((o) => o.provider), ['abhibus', 'redbus']);
  // AbhiBus: 2089 − 50 auto coupon + 104 GST; redBus: 2089 + 104 GST
  assert.deepEqual(vsr.offers.map((o) => o.price.total), [2143, 2193]);
  assert.equal(vsr.best.provider, 'abhibus');
  assert.equal(vsr.saving, 50);

  // LVP runs two buses (19:30 and 21:00); each matches its own twin.
  const lvp = r.buses.filter((b) => /LVP/.test(b.operator));
  assert.equal(lvp.length, 2);
  for (const b of lvp) assert.equal(b.offers.length, 2);

  // ACLS: redBus's 11% deal is login-only, so it is not counted.
  const acls = r.buses.find((b) => /ACLS/.test(b.operator));
  const rb = acls.offers.find((o) => o.provider === 'redbus');
  assert.equal(rb.price.discount, 0);
  const ab = acls.offers.find((o) => o.provider === 'abhibus');
  assert.equal(ab.price.discount, 150);

  // GR TRANS: public redBus deal (10% off) is counted.
  const gr = r.buses.find((b) => /GR TRANS/.test(b.operator));
  assert.equal(gr.offers[0].price.discount, 285);

  // Non-AC bus has no GST; state buses from the redBus group call are included.
  assert.equal(r.buses.find((b) => /Non AC/.test(b.operator)).best.total, 900);
  assert.ok(r.buses.some((b) => /KSRTC/.test(b.operator)));
  // State buses on AbhiBus carry a caveat and never claim a saving.
  const tg = r.buses.find((b) => /TGSRTC/.test(b.operator));
  assert.match(tg.caveat, /RTC fees/);
  assert.equal(tg.saving, 0);

  // Sorted by final price
  const totals = r.buses.map((b) => b.best.total);
  assert.deepEqual(totals, [...totals].sort((a, b) => a - b));
  assert.equal(r.matched, 4);
});

test('book links point at the bus itself', async () => {
  const { post } = fakePost();
  const r = await createSearch({ post })(q);
  const vsr = r.buses.find((b) => /VSR/.test(b.operator));
  const rb = new URL(vsr.offers.find((o) => o.provider === 'redbus').bookUrl);
  assert.equal(rb.origin + rb.pathname, 'https://www.redbus.in/search');
  assert.equal(rb.searchParams.get('fromCityId'), '124');
  assert.equal(rb.searchParams.get('opId'), '26626');
  assert.equal(rb.searchParams.get('routeId'), '55758129'); // opens this bus's seat selection
  assert.equal(rb.searchParams.get('utm_source'), 'buskaskyscanner');
  const ab = new URL(vsr.offers.find((o) => o.provider === 'abhibus').bookUrl);
  assert.equal(ab.pathname, '/bus_search/Hyderabad/3/Bangalore/7/20-12-2026/O');
  assert.equal(ab.searchParams.get('serviceKey'), '4911677733'); // opens this bus's seat picker
  assert.equal(ab.searchParams.get('utm_source'), 'buskaskyscanner');
});

test('search results carry seat-type "from" prices and seat-map queries', async () => {
  const { post } = fakePost();
  const r = await createSearch({ post })(q);
  const tg = r.buses.find((b) => /TGSRTC/.test(b.operator)).offers[0];
  assert.deepEqual(tg.typeFrom, { seater: 1260, sleeper: 1638 });
  const acls = r.buses.find((b) => /ACLS/.test(b.operator));
  assert.deepEqual(acls.offers.find((o) => o.provider === 'abhibus').typeFrom, { sleeper: 1889 });
  assert.deepEqual(acls.offers.find((o) => o.provider === 'abhibus').seatQuery, { provider: 'abhibus', serviceId: 5095715140 });
  assert.deepEqual(acls.offers.find((o) => o.provider === 'redbus').seatQuery, { provider: 'redbus', opId: 27518, routeId: 55263552 });
});

// Same CMR Express seater/sleeper bus (20 Dec 2026, 21:55) on both apps; seat fares agree.
const CMR_SEATS = {
  seater: { min: 990, max: 1090 },
  sleeper: { min: 1500, max: 1850 },
};

test('AbhiBus seat map: seater and sleeper price ranges', async () => {
  const calls = [];
  const post = async (url, body, headers) => {
    calls.push({ url, body, headers });
    return fx('abhibus-seats-cmr.json');
  };
  const r = await createSeats({ post })({ provider: 'abhibus', serviceId: '5103387974' });
  assert.equal(calls[0].url, 'https://www.abhibus.com/seatlayout/v1/getSeatLayout');
  assert.equal(calls[0].body.serviceId, 5103387974);
  assert.equal(r.seats.seater.min, CMR_SEATS.seater.min);
  assert.equal(r.seats.seater.max, CMR_SEATS.seater.max);
  assert.equal(r.seats.sleeper.min, CMR_SEATS.sleeper.min);
  assert.equal(r.seats.sleeper.max, CMR_SEATS.sleeper.max);
  assert.equal(r.seats.seater.total, 24); // 6 rows of 4 seats on the lower deck
  assert.equal(r.seats.sleeper.total, 24); // 6 lower berths + 18 upper
  assert.equal(r.seats.seater.available, 17);
});

test('redBus seat map: seater and sleeper price ranges', async () => {
  const calls = [];
  const post = async (url, body) => {
    calls.push({ url, body });
    return fx('redbus-seats-cmr.json');
  };
  const r = await createSeats({ post })({ provider: 'redbus', opId: '23873', routeId: '46777887', from: 'hyderabad', to: 'bangalore', date: '2026-12-20' });
  assert.equal(calls[0].url, 'https://www.redbus.in/rpw/api/connectingSeatLayout');
  assert.deepEqual([calls[0].body.legs[0].routeId, calls[0].body.legs[0].opId, calls[0].body.legs[0].doj], [46777887, 23873, '2026-12-20']);
  assert.deepEqual([r.seats.seater.min, r.seats.seater.max], [990, 1090]);
  assert.deepEqual([r.seats.sleeper.min, r.seats.sleeper.max], [1500, 1850]);
  // booked seats and the ₹0 exit placeholder don't count
  assert.equal(r.seats.seater.available, 6);
});

test('seat map requests reject anything but numeric ids', async () => {
  const seats = createSeats({ post: async () => ({}) });
  await assert.rejects(seats({ provider: 'abhibus', serviceId: '1;rm' }), /Bad bus id/);
  await assert.rejects(seats({ provider: 'redbus', opId: '1', routeId: 'x', from: 'hyderabad', to: 'bangalore', date: '2026-12-20' }), /Bad bus id/);
  await assert.rejects(seats({ provider: 'other' }), /Unknown provider/);
});

test('results are cached: a repeat search makes no new calls', async () => {
  const { post, calls } = fakePost();
  const search = createSearch({ post, cache: createCache() });
  await search(q);
  const n = calls.length;
  const again = await search(q);
  assert.equal(calls.length, n);
  assert.equal(again.providers.redbus.cached, true);
});

test('one app failing still returns the other', async () => {
  const post = async (url) => {
    if (url.includes('redbus')) throw new Error('www.redbus.in answered HTTP 403');
    return fx('abhibus-search.json');
  };
  const r = await createSearch({ post })(q);
  assert.equal(r.providers.redbus.ok, false);
  assert.match(r.providers.redbus.error, /403/);
  assert.ok(r.buses.length > 0);
});

test('bad input is rejected', async () => {
  const search = createSearch({ post: fakePost().post });
  await assert.rejects(search({ ...q, to: 'hyderabad' }), /different/);
  await assert.rejects(search({ ...q, date: '20-12-2026' }), /date/);
  await assert.rejects(search({ ...q, from: 'atlantis' }), /city/i);
});

test('HTTP server: API and static page', async () => {
  const server = createServer({ search: createSearch({ post: fakePost().post }) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const api = await fetch(`${base}/api/search?from=hyderabad&to=bangalore&date=2026-12-20`);
    assert.equal(api.status, 200);
    assert.ok((await api.json()).buses.length > 5);
    const bad = await fetch(`${base}/api/search?from=hyderabad&to=hyderabad&date=2026-12-20`);
    assert.equal(bad.status, 400);
    const page = await fetch(`${base}/`);
    assert.match(await page.text(), /Bus ka Skyscanner/);
    const escape = await fetch(`${base}/..%2fserver%2fpackage.json`);
    assert.equal(escape.status, 404);
  } finally {
    server.close();
  }
});

test('outbound requests to one host are spaced out and send a normal user agent', async () => {
  const { postJson, MIN_GAP_MS, USER_AGENT } = await import('../src/http.js');
  const seen = [];
  const fetchImpl = async (url, opts) => {
    seen.push({ at: Date.now(), ua: opts.headers['user-agent'], cookie: opts.headers.cookie });
    return { ok: true, json: async () => ({}) };
  };
  await Promise.all([1, 2].map(() => postJson('https://example.test/x', {}, {}, { fetchImpl })));
  assert.equal(seen.length, 2);
  assert.ok(seen[1].at - seen[0].at >= MIN_GAP_MS - 5);
  assert.equal(seen[0].ua, USER_AGENT);
  assert.equal(seen[0].cookie, undefined);
});

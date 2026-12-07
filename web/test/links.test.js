import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITIES, findCity } from '../src/cities.js';
import { buildLinks, PROVIDERS } from '../src/providers/index.js';
import { parseIsoDate } from '../src/links.js';

const date = parseIsoDate('2026-12-20');
const link = (id, a, b, d = date) =>
  buildLinks(findCity(a), findCity(b), d).find((l) => l.provider.id === id).url;
const UTM = 'utm_source=buskaskyscanner&utm_medium=referral&utm_campaign=deeplink_mvp';

test('redBus search link', () => {
  assert.equal(
    link('redbus', 'hyderabad', 'bangalore'),
    `https://www.redbus.in/search?fromCityId=124&toCityId=122&fromCityName=Hyderabad&toCityName=Bengaluru&doj=20-Dec-2026&${UTM}`,
  );
});

test('AbhiBus search link', () => {
  assert.equal(
    link('abhibus', 'hyderabad', 'bangalore'),
    `https://www.abhibus.com/bus_search/Hyderabad/3/Bangalore/7/20-12-2026/O?${UTM}`,
  );
});

test('IntrCity search link', () => {
  assert.equal(
    link('intrcity', 'hyderabad', 'pune'),
    `https://www.intrcity.com/bus-booking/hyderabad-to-pune-buses?from_code=1003666&to_code=1003924&doj=20-12-2026&${UTM}`,
  );
});

test('zingbus search link', () => {
  assert.equal(
    link('zingbus', 'delhi', 'manali'),
    `https://www.zingbus.com/bus-tickets/delhi-to-manali-bus-route?date=2026-12-20&${UTM}`,
  );
});

test('VRL route link (no date: VRL\'s site has no date param)', () => {
  assert.equal(
    link('vrl', 'hyderabad', 'bangalore'),
    `https://www.vrlbus.in/vrl-bus-from-hyderabad-to-bangalore?${UTM}`,
  );
  assert.equal(link('vrl', 'delhi', 'manali'), null);
});

test('single-digit days and months are padded where the app expects it', () => {
  const d = parseIsoDate('2027-01-05');
  assert.match(link('redbus', 'pune', 'goa', d), /doj=05-Jan-2027/);
  assert.match(link('abhibus', 'pune', 'goa', d), /\/05-01-2027\/O/);
  assert.match(link('intrcity', 'pune', 'goa', d), /doj=5-1-2027/);
  assert.match(link('zingbus', 'pune', 'goa', d), /date=2027-01-05/);
});

test('missing IDs give no link instead of a broken one', () => {
  assert.equal(link('intrcity', 'kolkata', 'bhubaneswar'), null);
  assert.equal(link('zingbus', 'mangalore', 'bangalore'), null);
});

test('every link carries the UTM tags', () => {
  for (const a of CITIES) for (const b of CITIES) {
    if (a === b) continue;
    for (const { url } of buildLinks(a, b, date)) if (url) assert.ok(url.includes(UTM), url);
  }
});

test('city table is well-formed', () => {
  const slugs = new Set();
  for (const c of CITIES) {
    assert.ok(!slugs.has(c.slug), `duplicate ${c.slug}`);
    slugs.add(c.slug);
    assert.match(c.slug, /^[a-z-]+$/);
    assert.ok(Number.isInteger(c.redbus.id) && Number.isInteger(c.abhibus.id), c.slug);
  }
  assert.ok(PROVIDERS.length >= 5);
});

test('bad dates are rejected', () => {
  assert.throws(() => parseIsoDate('2026-02-30'));
  assert.throws(() => parseIsoDate('20-12-2026'));
});

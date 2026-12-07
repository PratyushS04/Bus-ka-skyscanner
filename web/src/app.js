import { CITIES, findCity } from './cities.js';
import { buildLinks, PROVIDERS } from './providers/index.js';
import { fmt, parseIsoDate } from './links.js';

const $ = (id) => document.getElementById(id);
const form = $('search');
const fromSel = $('from');
const toSel = $('to');
const dateIn = $('date');
const error = $('error');
const statusEl = $('status');
const busesEl = $('buses');
const controls = $('controls');
const others = $('results');

// Apps whose fares we fetch live; the rest get a plain "open search" button.
const LIVE = new Set(['redbus', 'abhibus']);
const NAMES = Object.fromEntries(PROVIDERS.map((p) => [p.id, p.name]));

const sorted = [...CITIES].sort((a, b) => a.name.localeCompare(b.name));
for (const sel of [fromSel, toSel]) for (const c of sorted) sel.add(new Option(c.name, c.slug));

function localIso(d) {
  return fmt.iso({ y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() });
}
const today = new Date();
const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
dateIn.min = localIso(today);

// Restore from the URL (?from=hyderabad&to=bangalore&date=2026-12-20) so searches can be shared.
const q = new URLSearchParams(location.search);
fromSel.value = findCity(q.get('from')) ? q.get('from') : 'hyderabad';
toSel.value = findCity(q.get('to')) ? q.get('to') : 'bangalore';
dateIn.value = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') ?? '') ? q.get('date') : localIso(tomorrow);

$('swap').addEventListener('click', () => {
  [fromSel.value, toSel.value] = [toSel.value, fromSel.value];
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  search();
});
for (const id of ['acOnly', 'sleeperOnly', 'bothOnly', 'sort']) $(id).addEventListener('change', renderBuses);

const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const hhmm = (local) => (local ?? '').slice(11, 16);
const dur = (min) => (Number.isFinite(min) && min > 0 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : '');
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

let last = null;

function renderOtherApps(from, to, date) {
  others.replaceChildren();
  for (const { provider, url } of buildLinks(from, to, date)) {
    if (LIVE.has(provider.id)) continue;
    const li = el('li', `provider provider-${provider.id}`);
    if (url) {
      const a = el('a', 'btn', `Open in ${provider.name}`);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      li.append(a);
      if (provider.dateInLink === false) li.append(el('small', null, 'Opens the route. Pick your date on VRL.'));
    } else {
      li.append(el('span', 'btn disabled', `${provider.name}: not available for this route`));
    }
    others.append(li);
  }
}

async function search() {
  error.textContent = '';
  const from = findCity(fromSel.value);
  const to = findCity(toSel.value);
  if (from === to) return void (error.textContent = 'Pick two different cities.');
  let date;
  try {
    date = parseIsoDate(dateIn.value);
  } catch {
    return void (error.textContent = 'Pick a travel date.');
  }
  history.replaceState(null, '', `?from=${from.slug}&to=${to.slug}&date=${dateIn.value}`);
  renderOtherApps(from, to, date);

  busesEl.replaceChildren();
  controls.hidden = true;
  statusEl.textContent = 'Fetching live fares from redBus and AbhiBus…';
  $('go').disabled = true;
  try {
    const res = await fetch(`/api/search?from=${from.slug}&to=${to.slug}&date=${dateIn.value}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `Search failed (${res.status})`);
    last = body;
    renderStatus(body);
    controls.hidden = body.buses.length === 0;
    renderBuses();
  } catch (e) {
    last = null;
    statusEl.textContent = '';
    error.textContent = `${e.message}. Is the server running (cd server && npm start)? The app buttons below still work.`;
  } finally {
    $('go').disabled = false;
  }
}

function renderStatus(r) {
  statusEl.replaceChildren();
  const parts = Object.entries(r.providers).map(([id, p]) => {
    if (!p.ok) return `${p.name}: couldn't load (${p.error})`;
    if (p.note) return `${p.name}: ${p.note}`;
    return `${p.name}: ${p.count} buses${p.cached ? ' (cached)' : ''}`;
  });
  statusEl.append(el('p', 'status-line', `${r.buses.length} buses · ${r.matched} on both apps · ${parts.join(' · ')}`));
}

function renderBuses() {
  busesEl.replaceChildren();
  if (!last) return;
  let list = last.buses;
  if ($('acOnly').checked) list = list.filter((b) => b.ac);
  if ($('sleeperOnly').checked) list = list.filter((b) => b.sleeper);
  if ($('bothOnly').checked) list = list.filter((b) => b.offers.length > 1);
  const sort = $('sort').value;
  if (sort === 'departure') list = [...list].sort((a, b) => a.departure.localeCompare(b.departure));
  if (sort === 'saving') list = [...list].sort((a, b) => b.saving - a.saving || a.best.total - b.best.total);
  if (!list.length) {
    busesEl.append(el('li', 'empty', 'No buses match.'));
    return;
  }
  for (const bus of list.slice(0, 200)) busesEl.append(busCard(bus));
}

function busCard(bus) {
  const li = el('li', 'bus');
  const head = el('div', 'bus-head');
  const times = el('div', 'times');
  times.append(el('strong', null, `${hhmm(bus.departure)} → ${hhmm(bus.arrival)}`), el('span', 'muted', dur(bus.durationMin)));
  const name = el('div', 'op');
  name.append(el('strong', null, bus.operator), el('span', 'muted', bus.busType ?? ''));
  head.append(times, name);
  li.append(head);

  const offers = el('ul', 'offers');
  bus.offers.forEach((o, i) => offers.append(offerRow(o, i === 0 && bus.offers.length > 1 && !bus.caveat)));
  li.append(offers);
  if (bus.saving > 0) li.append(el('p', 'saving', `Save ${rupees(bus.saving)} by booking on ${NAMES[bus.best.provider]}`));
  if (bus.caveat) li.append(el('p', 'caveat', `⚠ ${bus.caveat}`));
  return li;
}

function offerRow(o, cheapest) {
  const p = o.price;
  const li = el('li', `offer offer-${o.provider}${cheapest ? ' cheapest' : ''}`);
  const left = el('details');
  const summary = el('summary');
  summary.append(el('span', 'app', NAMES[o.provider] ?? o.provider));
  summary.append(el('span', 'total', `${o.caveat ? '≈ ' : ''}${rupees(p.total)}`));
  if (cheapest) summary.append(el('span', 'tag', 'Cheapest'));
  left.append(summary);
  const bd = el('dl', 'breakdown');
  const row = (k, v) => bd.append(el('dt', null, k), el('dd', null, v));
  row('Fare (cheapest seat)', rupees(p.base));
  if (p.discount) row(`Offer${o.discountLabel ? `: ${o.discountLabel}` : ''}`, `− ${rupees(p.discount)}`);
  row(`GST${p.estimated.gst ? ' ≈' : ''}`, p.gst ? `+ ${rupees(p.gst)}` : '₹0 (non-AC)');
  row(`Convenience fee${p.estimated.fee ? ' ≈' : ''}`, rupees(p.fee));
  row('Final price', rupees(p.total));
  if (o.caveat) bd.append(el('dd', 'caveat full', o.caveat));
  if (o.seatsLeft != null) row('Seats left', String(o.seatsLeft));
  if (o.rating) row('Rating', String(o.rating));
  left.append(bd);
  const a = el('a', 'book', 'Book');
  a.href = o.bookUrl;
  a.target = '_blank';
  a.rel = 'noopener';
  li.append(left, a);
  return li;
}

// Show the other apps' buttons right away; fetch fares when the user searches.
(() => {
  const from = findCity(fromSel.value);
  const to = findCity(toSel.value);
  try {
    renderOtherApps(from, to, parseIsoDate(dateIn.value));
  } catch {}
  if (q.get('from')) search();
})();

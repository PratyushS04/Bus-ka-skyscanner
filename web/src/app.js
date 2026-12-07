import { CITIES, findCity } from './cities.js';
import { buildLinks } from './providers/index.js';
import { fmt, parseIsoDate } from './links.js';

const $ = (id) => document.getElementById(id);
const form = $('search');
const fromSel = $('from');
const toSel = $('to');
const dateIn = $('date');
const results = $('results');
const error = $('error');

const sorted = [...CITIES].sort((a, b) => a.name.localeCompare(b.name));
for (const sel of [fromSel, toSel]) {
  for (const c of sorted) sel.add(new Option(c.name, c.slug));
}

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
  render();
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  render();
});
for (const el of [fromSel, toSel, dateIn]) el.addEventListener('change', render);

function render() {
  error.textContent = '';
  results.replaceChildren();
  const from = findCity(fromSel.value);
  const to = findCity(toSel.value);
  if (from === to) {
    error.textContent = 'Pick two different cities.';
    return;
  }
  let date;
  try {
    date = parseIsoDate(dateIn.value);
  } catch {
    error.textContent = 'Pick a travel date.';
    return;
  }
  history.replaceState(null, '', `?from=${from.slug}&to=${to.slug}&date=${dateIn.value}`);

  for (const { provider, url } of buildLinks(from, to, date)) {
    const li = document.createElement('li');
    li.className = `provider provider-${provider.id}`;
    if (url) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.className = 'btn';
      a.textContent = `Open in ${provider.name}`;
      li.append(a);
      if (provider.dateInLink === false) {
        const note = document.createElement('small');
        note.textContent = 'Opens the route. Pick your date on VRL.';
        li.append(note);
      }
    } else {
      const span = document.createElement('span');
      span.className = 'btn disabled';
      span.textContent = `${provider.name}: not available for this route`;
      li.append(span);
    }
    results.append(li);
  }
}

render();

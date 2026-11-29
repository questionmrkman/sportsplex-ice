// Fennell Ice Schedule — static front end. Reads data/schedule.json.
const TZ = 'America/Toronto';
const HOUR_PX = 60;
const PADS = [1, 2, 3, 4];

const KINDS = {
  game: 'Games',
  tournament: 'Tournament',
  league: 'Leagues',
  practice: 'Practices',
  lesson: 'Lessons',
  public: 'Public skate',
  shinny: 'Shinny',
  figure: 'Figure skating',
  stick: 'Stick & puck',
  program: 'Other programs',
  event: 'Events',
  booking: 'Ice bookings',
  hold: 'Holds',
  maintenance: 'Maintenance',
  unused: 'Unused ice',
};
const KIND_VAR = (k) => `var(--${k}-fg)`;
const KIND_SINGULAR = {
  game: 'Game', tournament: 'Tournament game', league: 'League game', practice: 'Practice', lesson: 'Skating lesson', public: 'Public skate', shinny: 'Shinny', figure: 'Figure skating',
  stick: 'Stick & puck', program: 'Program', event: 'Event', unused: 'Unused ice',
  booking: 'Ice booking', hold: 'Hold', maintenance: 'Ice maintenance',
};
const SHORT = { capitals: 'Capitals', bhl: 'Brampton Hockey', canadettes: 'Canadettes', silverstick: 'Silver Stick', mmeds: 'McLaughlin Meds', tgif: 'TGIF', icohl: 'ICOHL', twonations: '2 Nations', oldboyz: 'Old Boyz', oldtimers: 'Heart Lake', bmrhl: 'BMRHL', coachphil: 'Coach Phil', lessons: 'Learn to Skate', city: 'City of Brampton', facility: 'Facility schedule' };

const $ = (sel) => document.querySelector(sel);

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

// ---- date helpers (all dates are 'YYYY-MM-DD' strings in Toronto time) ------

const dtf = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
function torontoNow() {
  const p = Object.fromEntries(dtf.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
const toUTC = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)); };
const fromUTC = (dt) => dt.toISOString().slice(0, 10);
const addDays = (d, n) => { const dt = toUTC(d); dt.setUTCDate(dt.getUTCDate() + n); return fromUTC(dt); };
const fmtDate = (d, opts) => new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', ...opts }).format(toUTC(d));
const longDate = (d) => fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const shortDate = (d) => fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' });
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(toUTC(s).getTime());

const mins = (hhmm) => { const [a, b] = hhmm.split(':').map(Number); return a * 60 + b; };
function fmtClock(m) {
  m = ((m % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60), mm = m % 60;
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}
/** "7:15–8:05 PM" (AM/PM only repeated when it changes) */
function fmtRange(s) {
  const a = fmtClock(s.s);
  if (s.e == null || s.slot.endEstimated) return a; // end time not published
  const b = fmtClock(s.e);
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`;
}

// ---- state --------------------------------------------------------------------

let DATA = null;
let BY_DATE = new Map();
const state = { date: null, view: 'timeline', range: 'day', xp: new Set(), xk: new Set(), xs: new Set(), q: '' };

function readUrl() {
  const p = new URLSearchParams(location.search);
  if (isDate(p.get('d'))) state.date = p.get('d');
  const narrow = matchMedia('(max-width: 700px)').matches;
  state.view = ['timeline', 'agenda'].includes(p.get('v')) ? p.get('v') : narrow ? 'agenda' : 'timeline';
  state.range = ['week', 'month'].includes(p.get('r')) ? p.get('r') : 'day';
  const set = (key) => new Set((p.get(key) || '').split(',').filter(Boolean));
  state.xp = new Set([...set('xp')].map(Number));
  state.xk = set('xk');
  state.xs = set('xs');
  state.q = p.get('q') || '';
}
function writeUrl() {
  const p = new URLSearchParams();
  if (state.date !== torontoNow().date) p.set('d', state.date);
  p.set('v', state.view);
  if (state.range !== 'day') p.set('r', state.range);
  if (state.xp.size) p.set('xp', [...state.xp].join(','));
  if (state.xk.size) p.set('xk', [...state.xk].join(','));
  if (state.xs.size) p.set('xs', [...state.xs].join(','));
  if (state.q) p.set('q', state.q);
  history.replaceState(null, '', `${location.pathname}?${p}`);
}

// ---- data ---------------------------------------------------------------------

function prepare(raw) {
  BY_DATE = new Map();
  for (const slot of raw.slots) {
    const s = mins(slot.start);
    let e = slot.end ? mins(slot.end) : null;
    if (e != null && e <= s) e = 1440; // runs past midnight; clip to end of day
    const item = { slot, s, e, hay: [slot.title, slot.team, slot.opponent, slot.org, slot.detail, KIND_SINGULAR[slot.kind]].join(' ').toLowerCase() };
    if (!BY_DATE.has(slot.date)) BY_DATE.set(slot.date, []);
    BY_DATE.get(slot.date).push(item);
  }
}

async function load() {
  const res = await fetch('data/schedule.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  DATA = await res.json();
  prepare(DATA);
}

/** Does an item pass the current filters? `skip` ('pad' | 'kind' | 'src') ignores one filter row (used for counts). */
function passesFilters(it, skip, q = state.q.trim().toLowerCase()) {
  const { slot } = it;
  if (skip !== 'pad' && slot.pad != null && state.xp.has(slot.pad)) return false;
  if (skip !== 'kind' && state.xk.has(slot.kind)) return false;
  if (skip !== 'src' && state.xs.has(slot.source)) return false;
  return !q || it.hay.includes(q);
}

function visibleOn(date) {
  return (BY_DATE.get(date) || [])
    .filter((it) => passesFilters(it))
    .sort((a, b) => a.s - b.s || (a.slot.pad ?? 9) - (b.slot.pad ?? 9));
}

/**
 * How many items each chip would show in the range being viewed (the day, or the 7 days of the week).
 * Each row's counts ignore that row's own selection, so clicking a chip never reshuffles its own row.
 */
function facetCounts() {
  const days = rangeDays();
  const items = days.flatMap((d) => BY_DATE.get(d) || []);
  const q = state.q.trim().toLowerCase();
  const tally = (skip, key) => {
    const m = new Map();
    for (const it of items) if (passesFilters(it, skip, q)) m.set(key(it.slot), (m.get(key(it.slot)) || 0) + 1);
    return m;
  };
  return { pad: tally('pad', (s) => s.pad), kind: tally('kind', (s) => s.kind), src: tally('src', (s) => s.source) };
}

/**
 * Which chips are worth showing: those with something from today onward, plus those with something in the range on screen
 * (so past schedules can still be filtered). Filters are ignored here, so switching a chip off never hides it.
 */
function relevantChips() {
  const today = torontoNow().date;
  const shown = new Set(rangeDays());
  const out = { pad: new Set(), kind: new Set(), src: new Set() };
  for (const [date, items] of BY_DATE) {
    if (date < today && !shown.has(date)) continue;
    for (const { slot } of items) {
      out.pad.add(slot.pad);
      out.kind.add(slot.kind);
      out.src.add(slot.source);
    }
  }
  return out;
}

// ---- text helpers -------------------------------------------------------------

const cleanTeam = (t) => t.replace(/^\d{2}-\d{2}\s*•\s*/, ''); // drop "26-27 • " season prefix
function primary(slot) {
  if (slot.kind === 'unused') return 'Unused ice';
  if (slot.kind === 'game' || slot.kind === 'practice') return slot.team ? cleanTeam(slot.team) : slot.title;
  return slot.title;
}
function secondary(slot) {
  // club games: team is the headline and the title is "vs Opponent"; league games have no team, so show game no./result instead
  if (slot.kind === 'game') return slot.team ? slot.title : slot.detail || '';
  // division/pool, session · status, or the facility's booking note
  if (['tournament', 'league', 'lesson', 'booking', 'hold', 'maintenance'].includes(slot.kind)) return slot.detail || '';
  if (slot.kind === 'practice') return 'Practice';
  if (slot.kind === 'unused') return [slot.team, slot.org].filter(Boolean).join(' · ');
  // programs with no spots or price (Coach Phil's free drop-in) show their age group instead
  return slot.spots || slot.price || (slot.kind === 'program' ? slot.detail || '' : '');
}

/** Date an ice time was last confirmed, for slots carried over while their source can't be reached; otherwise ''. */
const lastFetched = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ, month: 'short', day: 'numeric' });
const staleNote = (slot) => (slot.staleSince ? `May be out of date (as of ${lastFetched(slot.staleSince)})` : '');

// ---- timeline -----------------------------------------------------------------

function layoutLanes(items) {
  // Greedy lane assignment inside clusters of overlapping events.
  const sorted = [...items].sort((a, b) => a.s - b.s);
  let cluster = [], clusterEnd = -1;
  const flush = () => {
    const lanesEnd = [];
    for (const it of cluster) {
      let lane = lanesEnd.findIndex((end) => end <= it.s);
      if (lane === -1) { lane = lanesEnd.length; lanesEnd.push(0); }
      lanesEnd[lane] = it.end;
      it.lane = lane;
    }
    for (const it of cluster) it.lanes = lanesEnd.length;
    cluster = [];
  };
  for (const it of sorted) {
    it.end = it.e ?? it.s + 60;
    if (cluster.length && it.s >= clusterEnd) { flush(); clusterEnd = -1; }
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.end);
  }
  if (cluster.length) flush();
  return sorted;
}

const weekDays = () => Array.from({ length: 7 }, (_, i) => addDays(state.date, i));

// ---- month helpers (weeks run Sunday-Saturday, as on the clubs' own calendars) ---
const weekdayOf = (d) => toUTC(d).getUTCDay();
const monthFirst = (d) => `${d.slice(0, 7)}-01`;
const monthLast = (d) => fromUTC(new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)));
/** every date in the month being viewed */
function monthDays() {
  const first = monthFirst(state.date);
  const n = Number(monthLast(state.date).slice(8));
  return Array.from({ length: n }, (_, i) => addDays(first, i));
}
/** the full weeks (Sun-Sat) that cover the month, including the neighbouring months' spill-over days */
function monthGrid() {
  const first = monthFirst(state.date), last = monthLast(state.date);
  const start = addDays(first, -weekdayOf(first));
  const end = addDays(last, 6 - weekdayOf(last));
  const out = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}
/** the dates covered by the current Day / Week / Month range */
const rangeDays = () => (state.range === 'week' ? weekDays() : state.range === 'month' ? monthDays() : [state.date]);

function timeRange(items) {
  const startMin = Math.floor(Math.min(...items.map((i) => i.s)) / 60) * 60;
  const endMin = Math.max(startMin + 120, Math.ceil(Math.max(...items.map((i) => i.e ?? i.s + 60)) / 60) * 60);
  return { startMin, endMin };
}

function timelineAxis(startMin, endMin, height, perMin) {
  const axis = h('div', { class: 'tl-axis', style: `height:${height}px` });
  for (let m = startMin; m <= endMin; m += 60) {
    axis.append(h('span', { style: `top:${(m - startMin) * perMin}px` }, m === startMin || m === endMin ? '' : fmtClock(m).replace(':00 ', ' ')));
  }
  return axis;
}

/** One positioned event block. `showPad` adds a "P2" tag (used when pads share a column). */
function timelineBlock(it, startMin, perMin, showPad) {
  const hgt = Math.max((it.end - it.s) * perMin - 2, 18);
  const w = 100 / it.lanes;
  const cls = ['blk', `k-${it.slot.kind}`, it.lanes >= 3 ? 'dense' : '', hgt < 34 ? 'tiny' : hgt < 52 ? 'short' : ''].filter(Boolean).join(' ');
  const sec = secondary(it.slot);
  const padTag = showPad && it.slot.pad != null ? ` · P${it.slot.pad}` : '';
  return h('button', {
    type: 'button', class: cls,
    style: `top:${(it.s - startMin) * perMin}px;height:${hgt}px;left:calc(${it.lane * w}% + 3px);width:calc(${w}% - 6px)`,
    title: [`${fmtRange(it)}${padTag}`, primary(it.slot), sec, staleNote(it.slot)].filter(Boolean).join(' · '),
    onclick: () => openDetail(it),
  },
    h('span', { class: 't' }, fmtRange(it) + padTag),
    h('span', { class: 'n' }, primary(it.slot)),
    h('span', { class: 'o' }, [staleNote(it.slot), sec, SHORT[it.slot.source]].filter(Boolean).join(' · ')));
}

function renderTimeline(root) {
  return state.range === 'week' ? renderWeekTimeline(root) : renderDayTimeline(root);
}

function renderDayTimeline(root) {
  const items = visibleOn(state.date);
  if (!items.length) return root.append(emptyState());

  const hasUnassigned = items.some((i) => i.slot.pad == null);
  const cols = [...PADS.filter((p) => !state.xp.has(p)), ...(hasUnassigned ? [null] : [])];
  const { startMin, endMin } = timeRange(items);
  const height = ((endMin - startMin) / 60) * HOUR_PX;
  const perMin = HOUR_PX / 60;
  const now = torontoNow();
  const showNow = now.date === state.date && now.min >= startMin && now.min <= endMin;

  const laid = new Map(cols.map((p) => [p, layoutLanes(items.filter((i) => i.slot.pad === p))]));
  const widths = cols.map((p) => {
    const lanes = Math.max(1, ...laid.get(p).map((i) => i.lanes));
    return Math.max(168, lanes * 112);
  });
  const grid = h('div', {
    class: 'tl',
    style: `grid-template-columns:56px ${widths.map((w) => `minmax(${w}px,${w}fr)`).join(' ')};min-width:${56 + widths.reduce((a, b) => a + b, 0)}px`,
  });
  grid.append(h('div', { class: 'tl-head' }));
  for (const p of cols) {
    const count = items.filter((i) => i.slot.pad === p).length;
    grid.append(h('div', { class: 'tl-head' }, p == null ? 'Pad unknown' : `Pad ${p}`, h('small', {}, `${count} slot${count === 1 ? '' : 's'}`)));
  }

  grid.append(timelineAxis(startMin, endMin, height, perMin));

  for (const p of cols) {
    const col = h('div', { class: 'tl-col', style: `height:${height}px;--hh:${HOUR_PX}px` });
    for (const it of laid.get(p)) col.append(timelineBlock(it, startMin, perMin, false));
    if (showNow) col.append(h('div', { class: 'now-line', style: `top:${(now.min - startMin) * perMin}px` }));
    grid.append(col);
  }
  root.append(h('div', { class: 'tl-scroll' }, grid));
}

/** Seven day columns on one shared time axis; the pads visible under the filters share each day. */
function renderWeekTimeline(root) {
  const days = weekDays();
  const perDay = days.map((d) => visibleOn(d));
  const all = perDay.flat();
  if (!all.length) return root.append(emptyState());

  const { startMin, endMin } = timeRange(all);
  const height = ((endMin - startMin) / 60) * HOUR_PX;
  const perMin = HOUR_PX / 60;
  const now = torontoNow();

  const laid = perDay.map((items) => layoutLanes(items));
  const widths = laid.map((items) => Math.max(132, 100 * Math.max(1, ...items.map((i) => i.lanes))));
  const grid = h('div', {
    class: 'tl',
    style: `grid-template-columns:56px ${widths.map((w) => `minmax(${w}px,${w}fr)`).join(' ')};min-width:${56 + widths.reduce((a, b) => a + b, 0)}px`,
  });
  grid.append(h('div', { class: 'tl-head' }));
  days.forEach((d, i) => {
    const n = perDay[i].length;
    grid.append(h('div', { class: `tl-head${d === now.date ? ' today' : ''}` }, shortDate(d), h('small', {}, n ? `${n} slot${n === 1 ? '' : 's'}` : 'nothing listed')));
  });
  grid.append(timelineAxis(startMin, endMin, height, perMin));

  days.forEach((d, i) => {
    const isToday = d === now.date;
    const col = h('div', { class: `tl-col${isToday ? ' today' : ''}`, style: `height:${height}px;--hh:${HOUR_PX}px` });
    for (const it of laid[i]) col.append(timelineBlock(it, startMin, perMin, true));
    if (isToday && now.min >= startMin && now.min <= endMin) col.append(h('div', { class: 'now-line', style: `top:${(now.min - startMin) * perMin}px` }));
    grid.append(col);
  });
  root.append(h('div', { class: 'tl-scroll' }, grid));
}

// ---- month --------------------------------------------------------------------

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthHeading = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(toUTC(d));

/** Merge a source's events into continuous blocks (events within 10 min of each other join up). */
function mergeSpans(list) {
  const spans = list.map((it) => ({ s: it.s, e: it.e ?? it.s + 60 })).sort((a, b) => a.s - b.s);
  const out = [];
  for (const sp of spans) {
    const last = out.at(-1);
    if (last && sp.s <= last.e + 10) last.e = Math.max(last.e, sp.e);
    else out.push({ ...sp });
  }
  return out;
}

function openDay(date) {
  state.date = date;
  state.range = 'day';
  render();
  window.scrollTo({ top: 0 });
}

/**
 * Month grid. Each day has one row per source; the row's coloured blocks sit on a time track that is the
 * same for every day, so sources that run at the same time line up visually. Click a day to open it.
 */
function renderMonth(root) {
  const grid = monthGrid();
  const byDay = new Map(grid.map((d) => [d, visibleOn(d)]));
  const all = [...byDay.values()].flat();
  if (!all.length) return root.append(emptyState());

  const { startMin, endMin } = timeRange(all);
  const pct = (m) => ((m - startMin) / (endMin - startMin)) * 100;
  const now = torontoNow();
  const month = state.date.slice(0, 7);
  const srcIndex = new Map(DATA.sources.map((s, i) => [s.id, i]));
  const plural = (n) => `${n} event${n === 1 ? '' : 's'}`;

  const el = h('div', { class: 'mo' }, DOW.map((d) => h('div', { class: 'mo-dow', 'aria-hidden': 'true' }, d)));
  for (const date of grid) {
    const items = byDay.get(date);
    const bySrc = new Map();
    for (const it of items) {
      if (!bySrc.has(it.slot.source)) bySrc.set(it.slot.source, []);
      bySrc.get(it.slot.source).push(it);
    }
    const rows = [...bySrc]
      .map(([src, list]) => ({ src, list, first: Math.min(...list.map((i) => i.s)), last: Math.max(...list.map((i) => i.e ?? i.s + 60)), segs: mergeSpans(list) }))
      .sort((a, b) => a.first - b.first || (srcIndex.get(a.src) ?? 99) - (srcIndex.get(b.src) ?? 99));

    const cls = ['mo-cell', date.slice(0, 7) === month ? '' : 'other', date === now.date ? 'today' : '', items.length ? '' : 'empty'].filter(Boolean).join(' ');
    el.append(h('div', {
      class: cls, role: 'button', tabindex: '0',
      'aria-label': `${longDate(date)}: ${plural(items.length)}. Open this day.`,
      onclick: () => openDay(date),
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDay(date); } },
    },
      h('div', { class: 'mo-head' },
        h('span', { class: 'mo-date' }, String(Number(date.slice(8)))),
        h('span', { class: 'mo-dlabel' }, shortDate(date)),
        items.length ? h('span', { class: 'mo-total' }, plural(items.length)) : null),
      rows.map(({ src, list, first, last, segs }) => h('div', {
        class: 'mo-row', style: `--sc:var(--src-${src}, var(--src-other))`,
        title: `${SHORT[src] || src}: ${plural(list.length)}, ${fmtClock(first)}–${fmtClock(last)}`,
      },
        h('span', { class: 'mo-lbl' }, h('i', { class: 'mo-dot' }), h('span', { class: 't' }, SHORT[src] || src), h('b', {}, list.length)),
        h('span', { class: 'mo-track' }, segs.map((sg) => h('i', {
          class: 'mo-seg', style: `left:${pct(sg.s)}%;width:${Math.max(pct(sg.e) - pct(sg.s), 2.5)}%`,
        })))))));
  }
  root.append(el, h('p', { class: 'mo-note' },
    `Each bar is a source's ice that day, on one shared time scale (${fmtClock(startMin)} to ${fmtClock(endMin)}). Click a day to open it.`));
}

// ---- agenda -------------------------------------------------------------------

function renderAgenda(root) {
  const days = state.range === 'week' ? weekDays() : [state.date];
  const now = torontoNow();
  let any = false;
  for (const d of days) {
    const items = visibleOn(d);
    if (!items.length) continue;
    any = true;
    const rel = d === now.date ? 'Today' : d === addDays(now.date, 1) ? 'Tomorrow' : '';
    const list = h('ul', { class: 'ag-list' });
    for (const it of items) {
      const { slot } = it;
      const past = d === now.date && (it.e ?? it.s + 60) <= now.min;
      const sub = [staleNote(slot), secondary(slot), SHORT[slot.source]].filter(Boolean).join(' · ');
      list.append(h('li', {},
        h('button', { type: 'button', class: `ag-row k-${slot.kind}${past ? ' past' : ''}`, onclick: () => openDetail(it) },
          h('span', { class: 'ag-time' }, fmtRange(it)),
          h('span', { class: 'ag-pad' }, slot.pad == null ? 'Pad ?' : `Pad ${slot.pad}`),
          h('span', { class: 'ag-main' }, h('div', { class: 'ag-title' }, primary(slot)), sub && h('div', { class: 'ag-sub' }, sub)),
          h('span', { class: 'ag-tag' }, KIND_SINGULAR[slot.kind]))));
    }
    root.append(h('div', { class: 'ag-day' }, h('h3', {}, shortDate(d), rel && h('span', { class: 'rel' }, rel)), list));
  }
  if (!any) root.append(emptyState());
}

function emptyState() {
  const dates = [...BY_DATE.keys()].sort();
  const days = rangeDays();
  const outside = days[0] > dates.at(-1) || days.at(-1) < dates[0];
  const filtered = days.some((d) => (BY_DATE.get(d) || []).length > 0);
  return h('div', { class: 'empty' },
    h('strong', {}, filtered ? 'Nothing matches your filters' : 'No ice listed'),
    filtered
      ? 'Try resetting the filters.'
      : outside
        ? `Schedules are available from ${shortDate(dates[0])} to ${shortDate(dates.at(-1))}.`
        : 'Nothing is published for this date yet. The City of Brampton only posts public skating about two weeks ahead.');
}

// ---- detail dialog ------------------------------------------------------------

function openDetail(it) {
  const { slot } = it;
  const rows = [
    ['When', `${longDate(slot.date)}, ${fmtRange(it)}${slot.endEstimated ? ' (end time not published)' : ''}`],
    ['Pad', slot.pad == null ? 'Not specified' : `Pad ${slot.pad}`],
    slot.team && ['Team', slot.team],
    slot.opponent && ['Opponent', slot.opponent],
    slot.price && ['Price', slot.price],
    slot.spots && ['Availability', slot.spots],
    slot.detail && slot.detail !== secondary(slot) && !['public', 'shinny', 'tournament', 'lesson'].includes(slot.kind) && ['Notes', slot.detail],
    ['Source', slot.org],
    slot.staleSince && ['Heads up', `${staleNote(slot)}. The source can't be reached right now, so check before you go.`],
  ].filter(Boolean);
  $('#detailBody').replaceChildren(
    h('div', { class: `k-${slot.kind}` },
      h('span', { class: 'badge' }, KIND_SINGULAR[slot.kind]),
      h('h3', { id: 'detailTitle' }, primary(slot)),
      secondary(slot) && h('div', { class: 'ag-sub' }, secondary(slot)),
      h('dl', {}, rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      // facility-schedule rows come from a printout, so there's no page to link to
      slot.url && h('a', { class: 'btn', href: slot.url, target: '_blank', rel: 'noopener' }, `Open on ${SHORT[slot.source] || slot.org} ↗`)));
  $('#detail').showModal();
}

// ---- chrome (heading, chips, footer) -----------------------------------------

function renderHeading() {
  $('#heading').textContent =
    state.range === 'month'
      ? monthHeading(state.date)
      : state.range === 'week'
        ? `${shortDate(state.date)} – ${shortDate(addDays(state.date, 6))}`
        : longDate(state.date);
  $('#viewSeg').hidden = state.range === 'month'; // the month grid is its own layout
  $('#date').value = state.date;
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
  document.querySelectorAll('[data-range]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.range === state.range)));
  $('#q').value = state.q;
}

function chip(label, on, color, onclick, count) {
  return h('button', { type: 'button', class: `chip${count === 0 ? ' zero' : ''}`, 'aria-pressed': String(on), style: color ? `--c:${color}` : null, onclick },
    color && h('span', { class: 'sw' }), h('span', { class: 'lbl' }, label), count != null && h('span', { class: 'cnt' }, count));
}

/**
 * "Select all" / "Deselect all" for one row of chips. The label follows the chips on screen (`shown`); the click applies
 * to every value, hidden ones included, so "None" still means none after browsing to other dates.
 */
function bulkToggle(excluded, values, shown) {
  const allOn = shown.every((v) => !excluded.has(v));
  return h('button', {
    type: 'button', class: 'link bulk',
    onclick: () => { for (const v of values) allOn ? excluded.add(v) : excluded.delete(v); render(); },
  }, allOn ? 'None' : 'All');
}

function renderChips() {
  const toggle = (set, v) => { set.has(v) ? set.delete(v) : set.add(v); render(); };
  const counts = facetCounts();
  // Busiest first for the day/week being viewed; ties keep their original order (the sort is stable), empty ones sink.
  const byCount = (m, key) => (a, b) => (m.get(key(b)) || 0) - (m.get(key(a)) || 0);

  // chips with nothing upcoming (and nothing on screen) are hidden to keep the rows tidy
  const relevant = relevantChips();

  // pads stay in numeric order (1-4 is the natural order) but show their counts
  const pads = PADS.filter((p) => relevant.pad.has(p));
  $('#padChips').replaceChildren(
    ...pads.map((p) => chip(`Pad ${p}`, !state.xp.has(p), null, () => toggle(state.xp, p), counts.pad.get(p) || 0)),
    bulkToggle(state.xp, PADS, pads));
  const present = new Set(DATA.slots.map((s) => s.kind));
  const kinds = Object.entries(KINDS).filter(([k]) => present.has(k));
  const shownKinds = kinds.filter(([k]) => relevant.kind.has(k));
  $('#kindChips').replaceChildren(
    ...[...shownKinds].sort(byCount(counts.kind, ([k]) => k))
      .map(([k, label]) => chip(label, !state.xk.has(k), KIND_VAR(k), () => toggle(state.xk, k), counts.kind.get(k) || 0)),
    bulkToggle(state.xk, kinds.map(([k]) => k), shownKinds.map(([k]) => k)));
  const shownSources = DATA.sources.filter((s) => relevant.src.has(s.id));
  $('#srcChips').replaceChildren(
    ...[...shownSources].sort(byCount(counts.src, (s) => s.id))
      .map((s) => chip(SHORT[s.id] || s.name, !state.xs.has(s.id), `var(--src-${s.id}, var(--src-other))`, () => toggle(state.xs, s.id), counts.src.get(s.id) || 0)),
    bulkToggle(state.xs, DATA.sources.map((s) => s.id), shownSources.map((s) => s.id)));
}

function relTime(iso) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 36) return `${hrs} h ago`;
  return `${Math.round(hrs / 24)} days ago`;
}

function renderMeta() {
  const age = (Date.now() - new Date(DATA.generatedAt).getTime()) / 36e5;
  const failed = DATA.sources.filter((s) => !s.ok);
  const el = $('#freshness');
  el.className = `freshness${failed.length ? ' bad' : age > 6 ? ' stale' : ''}`;
  el.replaceChildren(h('span', { class: 'fresh-dot' }),
    `Updated ${relTime(DATA.generatedAt)}${failed.length ? ` · ${failed.length} source${failed.length > 1 ? 's' : ''} unavailable` : age > 6 ? ' · may be out of date' : ''}`);
  el.title = new Date(DATA.generatedAt).toLocaleString('en-CA', { timeZone: TZ });

  const last = {};
  for (const s of DATA.slots) if (!last[s.source] || s.date > last[s.source]) last[s.source] = s.date;
  $('#sources').replaceChildren(...DATA.sources.map((s) => h('li', {},
    h('span', { class: 'st' }, s.ok ? '✓' : '✗'),
    s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.name) : s.name,
    s.ok ? ` — ${s.count} slots${last[s.id] ? ` through ${shortDate(last[s.id])}` : ''}`
      : s.staleSince ? ` — can't be reached (${s.error}); showing ${s.count} slots from ${lastFetched(s.staleSince)}, which may be out of date`
        : ` — failed (${s.error})`,
    s.ok && s.note && !s.url ? h('div', { class: 'src-note' }, s.note) : null)));
}

function render() {
  const active = state.xp.size + state.xk.size + state.xs.size + (state.q.trim() ? 1 : 0);
  $('#fcount').hidden = !active;
  $('#fcount').textContent = `${active} active`;
  renderHeading();
  renderChips();
  const root = $('#view');
  root.replaceChildren();
  (state.range === 'month' ? renderMonth : state.view === 'timeline' ? renderTimeline : renderAgenda)(root);
  writeUrl();
}

// ---- events -------------------------------------------------------------------

function step(dir) {
  if (state.range === 'month') {
    // first day of the previous / next month
    const first = monthFirst(state.date);
    state.date = dir < 0 ? monthFirst(addDays(first, -1)) : addDays(monthLast(state.date), 1);
  } else {
    state.date = addDays(state.date, dir * (state.range === 'week' ? 7 : 1));
  }
  render();
}

function bind() {
  $('#prev').onclick = () => step(-1);
  $('#next').onclick = () => step(1);
  $('#today').onclick = () => { state.date = torontoNow().date; render(); };
  $('#date').onchange = (e) => { if (isDate(e.target.value)) { state.date = e.target.value; render(); } };
  document.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => { state.view = b.dataset.view; render(); }));
  document.querySelectorAll('[data-range]').forEach((b) => (b.onclick = () => { state.range = b.dataset.range; render(); }));
  let t;
  $('#q').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value; render(); }, 150); };
  $('#reset').onclick = () => { state.xp.clear(); state.xk.clear(); state.xs.clear(); state.q = ''; render(); };
  $('#detail').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(refresh, 10 * 60 * 1000);
}

// True when the page runs as an installed app (home-screen icon) rather than in a browser tab.
function isInstalledApp() {
  return navigator.standalone === true // iOS Safari
    || ['standalone', 'fullscreen', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
}

// Share the current view (date, filters and view mode are all in the URL). Only offered inside the installed app, and
// only where there is a native share sheet; a browser tab already has its own share / copy-link controls.
// If sharing fails for any other reason, copy the link instead.
function bindShare() {
  const btn = $('#share');
  if (!navigator.share || !isInstalledApp()) return;
  btn.hidden = false;
  const lbl = $('#shareLbl');
  let timer;
  const flash = (text) => { lbl.textContent = text; clearTimeout(timer); timer = setTimeout(() => (lbl.textContent = 'Share'), 2000); };
  btn.onclick = async () => {
    // The address bar omits the date when it's today; a shared link must pin it, or it would open on the reader's "today".
    const link = new URL(location.href);
    link.searchParams.set('d', state.date);
    const data = { title: 'Fennell Ice Schedule', text: `Ice schedule at Susan Fennell Sportsplex — ${$('#heading').textContent}`, url: link.href };
    try {
      await navigator.share(data);
    } catch (err) {
      if (err?.name === 'AbortError') return; // the user closed the share sheet
      try { await navigator.clipboard.writeText(link.href); flash('Link copied'); } catch { flash("Couldn't share"); }
    }
  };
}

async function refresh() {
  try {
    const before = DATA?.generatedAt;
    await load();
    if (DATA.generatedAt !== before) { renderMeta(); render(); } else renderMeta();
  } catch { /* keep showing what we have */ }
}

// "Install app" button. Chrome/Android fires `beforeinstallprompt` when the site can be installed; we keep the event
// and show the button, which opens the browser's own install dialog. Safari (iPhone) never fires it, so no button there.
let installEvent = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  if (isInstalledApp()) return;
  installEvent = e;
  $('#install').hidden = false;
});
window.addEventListener('appinstalled', () => { installEvent = null; $('#install').hidden = true; });
$('#install').onclick = async () => {
  if (!installEvent) return;
  const ev = installEvent;
  installEvent = null; // an install prompt can only be used once
  $('#install').hidden = true;
  // If the person dismisses the dialog the button stays hidden until the browser offers installation again.
  try { await ev.prompt(); } catch { /* ignore */ }
};

// Lets the phone offer "Install app" and open the last-seen schedule when offline (see sw.js).
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

(async function init() {
  readUrl();
  if (matchMedia('(max-width: 700px)').matches) $('#filters').open = false;
  try {
    await load();
  } catch (err) {
    $('#freshness').textContent = 'Schedule data unavailable';
    $('#view').append(h('div', { class: 'empty' }, h('strong', {}, "Couldn't load the schedule"), String(err.message || err)));
    return;
  }
  const today = torontoNow().date;
  state.date ||= today;
  bind();
  bindShare();
  renderMeta();
  render();
})();

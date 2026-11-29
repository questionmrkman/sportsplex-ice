// Coach Phil's free drop-in ice hockey (City of Brampton "Youth Sport Development" page).
//
// The page publishes weekly timetables, one table per date range ("November 23 to December 19"), with rows such as
// "Wednesdays | 4:00 to 5:30 p.m. | 4 to 8 | Susan Fennell Sportsplex Arena #3", plus a list of exclusion dates.
// Each Susan Fennell row is expanded into one slot per matching weekday in its range. Dates carry no year.
import * as cheerio from 'cheerio';
import { isFennell } from './sources.js';

const DAY = 86_400_000;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTH = `(${MONTHS.join('|')})`;
const RANGE = new RegExp(`${MONTH}\\s+(\\d{1,2})\\s*(?:to|-|–)\\s*(?:${MONTH}\\s+)?(\\d{1,2})`, 'i');

const clean = (s) => s.replace(/[​-‏‪-‮﻿]/g, '').replace(/\s+/g, ' ').trim();
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const utc = (year, month, day) => Date.UTC(year, MONTHS.indexOf(month.toLowerCase()), day);
/** The year (of three around `near`) that puts month/day closest to `near`. */
const nearestYear = (month, day, near) => {
  const y = new Date(near).getUTCFullYear();
  return [y - 1, y, y + 1].sort((a, b) => Math.abs(utc(a, month, day) - near) - Math.abs(utc(b, month, day) - near))[0];
};

/** "4 to 5:30 p.m." / "11:30 a.m. to 1 p.m." -> {start: '16:00', end: '17:30'} */
export function parseTimeRange(text) {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*(?:to|-|–)\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)/i.exec(clean(text));
  if (!m) return null;
  const mins = (h, min, half) => ((Number(h) % 12) + (/p/i.test(half) ? 12 : 0)) * 60 + Number(min || 0);
  const end = mins(m[4], m[5], m[6]);
  let start = mins(m[1], m[2], m[3] || m[6]);
  if (!m[3] && start >= end) start -= 12 * 60; // "11 to 1 p.m." starts in the morning
  if (start < 0 || start >= end) return null;
  const hhmm = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  return { start: hhmm(start), end: hhmm(end) };
}

/** Table rows as a full grid, repeating cells that span several rows or columns. */
function grid($, table) {
  const rows = [];
  $(table).find('tr').each((r, tr) => {
    rows[r] ||= [];
    let c = 0;
    $(tr).children('td,th').each((_, cell) => {
      while (rows[r][c] !== undefined) c += 1;
      const text = clean($(cell).text());
      const down = Number($(cell).attr('rowspan') || 1);
      const across = Number($(cell).attr('colspan') || 1);
      for (let i = 0; i < down; i += 1) {
        rows[r + i] ||= [];
        for (let j = 0; j < across; j += 1) rows[r + i][c + j] = text;
      }
      c += across;
    });
  });
  return rows;
}

/** "Saturday, December 5" entries under "Exclusion Dates". The weekday pins down the year. */
function exclusions($, today) {
  const label = $('strong, b, h2, h3, h4').filter((_, e) => /exclusion dates/i.test($(e).text())).first();
  const text = clean(label.parent().find('li').map((_, li) => $(li).text()).get().join(' ; '));
  const re = new RegExp(`(${WEEKDAYS.join('|')}),?\\s*${MONTH}\\s+(\\d{1,2})`, 'gi');
  const out = [];
  for (const [, weekday, month, day] of text.matchAll(re)) {
    const y = new Date(today).getUTCFullYear();
    const year = [y, y + 1, y - 1].find((v) => WEEKDAYS[new Date(utc(v, month, day)).getUTCDay()] === weekday.toLowerCase())
      ?? nearestYear(month, day, today);
    out.push(iso(utc(year, month, day)));
  }
  return out;
}

/** The "November 23 to December 19" heading that introduces a table: the closest text before it, at any nesting level. */
function rangeBefore($, table) {
  let node = $(table);
  while (node.length && !node.is('body')) {
    for (let prev = node.prev(); prev.length; prev = prev.prev()) {
      if (prev.is('table') || prev.find('table').length) return null; // reached the previous timetable
      const text = clean(prev.text());
      const m = RANGE.exec(text);
      if (m && text.length < 80) return m;
    }
    node = node.parent();
  }
  return null;
}

/**
 * @param today  'YYYY-MM-DD' (Toronto), used to work out the year of the dates
 */
export function parseCoachPhil(html, site, today) {
  const $ = cheerio.load(html);
  const now = Date.parse(`${today}T00:00:00Z`);
  const skip = new Set(exclusions($, now));
  const out = [];
  let timetables = 0;

  $('table').each((_, table) => {
    const rows = grid($, table);
    const head = (rows[0] || []).map((c) => c.toLowerCase());
    const col = (name) => head.findIndex((c) => c.startsWith(name));
    const [dayCol, timeCol, ageCol, placeCol, typeCol, noteCol] = ['day', 'time', 'age', 'location', 'program', 'note'].map(col);
    if (dayCol < 0 || timeCol < 0 || placeCol < 0) return; // not a timetable (older hidden tables look different)
    const range = rangeBefore($, table);
    if (!range) return;
    timetables += 1;

    const [, m1, d1, m2 = m1, d2] = range;
    const year = nearestYear(m1, d1, now);
    const first = utc(year, m1, d1);
    let last = utc(year, m2, d2);
    if (last < first) last = utc(year + 1, m2, d2); // "December 28 to January 3"

    for (const row of rows.slice(1)) {
      const place = row[placeCol] || '';
      if (!isFennell(place)) continue;
      const weekday = WEEKDAYS.findIndex((w) => (row[dayCol] || '').toLowerCase().startsWith(w));
      const time = parseTimeRange(row[timeCol] || '');
      const pad = Number(/(?:arena|rink|pad)\s*#?\s*(\d)/i.exec(place)?.[1]) || null;
      if (weekday < 0 || !time) throw new Error(`Coach Phil: can't read row "${row.join(' | ')}"`);
      const ages = row[ageCol];
      const note = row[noteCol];
      for (let t = first; t <= last; t += DAY) {
        const date = iso(t);
        if (new Date(t).getUTCDay() !== weekday || skip.has(date)) continue;
        out.push({
          date,
          ...time,
          endEstimated: false,
          pad,
          source: site.id,
          org: site.name,
          kind: 'program',
          title: `Coach Phil ${(row[typeCol] || 'Ice Hockey').toLowerCase()}`,
          team: null,
          opponent: null,
          detail: [ages && `Ages ${ages}`, 'Youth Sport Development', note].filter(Boolean).join(' · '),
          price: null,
          spots: null,
          url: site.url,
        });
      }
    }
  });

  if (!timetables) throw new Error('Coach Phil: no dated timetable found (page layout may have changed)');
  return out;
}

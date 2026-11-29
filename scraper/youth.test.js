import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCoachPhil, parseTimeRange } from './youth.js';

const site = { id: 'coachphil', name: 'Coach Phil', url: 'https://example.test/page' };
const table = (rows) => `<table><tr><th>Days</th><th>Times</th><th>Age Group</th><th>Location</th><th>Program Type</th><th>Notes</th></tr>${rows}</table>`;
const html = `
<h3>​Schedule for December 21 to December 26</h3>
${table(`
<tr><td rowspan="2">Mondays</td><td>4 to 5:30 p.m.</td><td>4 to 8</td><td rowspan="2">Sandalwood Park Outdoor Rinks</td><td>Ice Hockey</td><td></td></tr>
<tr><td>5:30 to 7  p.m.</td><td>9 to 15</td><td>Ice Hockey</td><td></td></tr>
<tr><td rowspan="2">Wednesday</td><td>4:00 to 5:30 p.m.</td><td>4 to 8</td><td rowspan="2">Susan Fennell Sportsplex Arena #3</td><td>Ice Hockey</td><td></td></tr>
<tr><td>5:30 to 7:00 p.m.</td><td>9 to 15</td><td>Ice Hockey</td><td></td></tr>
<tr><td>Thursdays</td><td>4 to 5:30 p.m.</td><td>4 to 8</td><td>Susan Fennell Sportsplex Arena #3</td><td>Ice Hockey</td><td></td></tr>`)}
<div><div>December 28 to January 10</div>
${table('<tr><td>Wednesday</td><td>4 to 5:30 p.m.</td><td>4 to 8</td><td>Susan Fennell Sportsplex<br> Arena #3</td><td>Ice Hockey</td><td></td></tr>')}</div>
<aside><strong>Exclusion Dates:</strong><ul><li>Thursday, December 24</li></ul></aside>
<div>Susan Fennell Sportsplex (Indoors): Mondays - 5:15 to 7:15 PM</div>
<table><tr><th>Schedule</th></tr><tr><td>5:15 - 6:15 PM</td></tr></table>`;

test('Fennell rows become one slot per matching weekday, minus exclusions, across the new year', () => {
  const slots = parseCoachPhil(html, site, '2026-11-29');
  assert.deepEqual(slots.map((s) => `${s.date} ${s.start}-${s.end} P${s.pad}`), [
    '2026-12-23 16:00-17:30 P3',
    '2026-12-23 17:30-19:00 P3',
    // Thursday Dec 24 is excluded; the Monday rows are at another rink
    '2026-12-30 16:00-17:30 P3',
    '2027-01-06 16:00-17:30 P3',
  ]);
  assert.equal(slots[0].kind, 'program');
  assert.equal(slots[0].title, 'Coach Phil ice hockey');
  assert.equal(slots[0].detail, 'Ages 4 to 8 · Youth Sport Development');
});

test('reading the page early in the new year still dates December correctly', () => {
  const slots = parseCoachPhil(html, site, '2027-01-02');
  assert.equal(slots[0].date, '2026-12-23');
});

test('a page without a dated timetable is an error, not an empty schedule', () => {
  assert.throws(() => parseCoachPhil('<p>Season over</p>', site, '2026-11-29'), /no dated timetable/);
});

test('time ranges', () => {
  assert.deepEqual(parseTimeRange('11:30 a.m. to 1 p.m.'), { start: '11:30', end: '13:00' });
  assert.deepEqual(parseTimeRange('10 to 11:30 a.m.'), { start: '10:00', end: '11:30' });
  assert.deepEqual(parseTimeRange('11 to 1 p.m.'), { start: '11:00', end: '13:00' });
  assert.equal(parseTimeRange('TBD'), null);
});

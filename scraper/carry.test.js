import test from 'node:test';
import assert from 'node:assert/strict';
import { carryOver } from './carry.js';
import { finalize, withCounts } from './scrape.js';

const slot = (id, source = 'lessons') => ({ id, source, date: '2026-12-01', start: '10:00', end: '11:00', pad: 4, title: 'Skate', team: null, opponent: null });
const good = {
  generatedAt: '2026-11-24T12:00:00.000Z',
  sources: [{ id: 'lessons', ok: true }, { id: 'tgif', ok: true }],
  slots: [slot('a'), slot('b'), slot('c', 'tgif')],
};

test('carries only the failed source, dated to the last good fetch', () => {
  const c = carryOver(good, 'lessons');
  assert.deepEqual(c.slots.map((s) => s.id), ['a', 'b']);
  assert.equal(c.staleSince, good.generatedAt);
  assert.ok(c.slots.every((s) => s.staleSince === good.generatedAt));
});

test('a repeat failure keeps the original date', () => {
  const first = carryOver(good, 'lessons');
  const again = carryOver({
    generatedAt: '2026-11-30T12:00:00.000Z',
    sources: [{ id: 'lessons', ok: false, staleSince: first.staleSince }],
    slots: first.slots,
  }, 'lessons');
  assert.equal(again.staleSince, good.generatedAt);
  assert.equal(again.slots.length, 2);
});

test('nothing to carry: no previous file, unknown source, or previous failure with no data', () => {
  assert.equal(carryOver(null, 'lessons'), null);
  assert.equal(carryOver(good, 'city'), null);
  assert.equal(carryOver({ generatedAt: 'x', sources: [{ id: 'city', ok: false }], slots: [] }, 'city'), null);
});

test('source counts are taken after repeats are removed', () => {
  const twice = { source: 'capitals', date: '2026-12-01', start: '10:00', end: '11:00', pad: 2, title: 'Practice', team: 'U10', opponent: null };
  const slots = finalize([twice, { ...twice }]);
  assert.deepEqual(withCounts([{ id: 'capitals', ok: true, count: 2 }, { id: 'city', ok: false, count: 0 }], slots).map((s) => s.count), [1, 0]);
});

test('carried slots keep their ids, so same-looking sessions are not merged', () => {
  const out = finalize(carryOver(good, 'lessons').slots); // 'a' and 'b' look identical apart from the id
  assert.deepEqual(out.map((s) => s.id).sort(), ['a', 'b']);
});

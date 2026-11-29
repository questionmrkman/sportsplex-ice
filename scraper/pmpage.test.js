import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './pmpage.js';

const SITE = 'https://city.example/page';
const reply = (status, { location, cookies = [], body = '' } = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  statusText: String(status),
  headers: { get: (n) => (n === 'location' ? location ?? null : null), getSetCookie: () => cookies },
  text: async () => body,
});

test('passes a queue that sends visitors straight back, keeping each host\'s cookies to itself', async () => {
  const seen = [];
  const fake = async (url, init) => {
    seen.push([url, init.headers.Cookie ?? '']);
    if (url.startsWith('https://x.queue-it.net')) return reply(302, { location: `${SITE}?token=1`, cookies: ['visitor=q; path=/'] });
    if (url === `${SITE}?token=1`) return reply(302, { location: '/page', cookies: ['pass=ok; Secure'] });
    if (!(init.headers.Cookie ?? '').includes('pass=ok')) return reply(302, { location: 'https://x.queue-it.net/?t=1' });
    return reply(200, { body: 'schedule', cookies: ['session=s1; HttpOnly'] });
  };
  const page = await loadPage(SITE, fake);
  assert.equal(page.html, 'schedule');
  assert.equal(page.cookies, 'pass=ok; session=s1');
  assert.ok(seen.every(([url, cookie]) => !url.includes('queue-it') || !cookie.includes('pass=')));
});

test('stops when the queue holds the visitor on its own page', async () => {
  const fake = async (url) => (url.includes('queue-it')
    ? reply(200, { body: 'You are in line' })
    : reply(302, { location: 'https://x.queue-it.net/?t=1' }));
  await assert.rejects(loadPage(SITE, fake), /waiting in a queue/);
});

test('gives up on a redirect loop', async () => {
  await assert.rejects(loadPage(SITE, async () => reply(302, { location: SITE })), /too many redirects/);
});

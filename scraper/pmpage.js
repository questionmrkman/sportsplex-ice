// Loads a PerfectMind page with ordinary browser-style redirect and cookie handling.
//
// The City has Queue-it in front of its booking site. When nobody is waiting it sends a visitor to queue-it.net and
// straight back with a pass cookie, so a client that drops cookies between redirects loops forever. If Queue-it
// actually holds us (it answers with its own page), we stop: no waiting-room or challenge handling is attempted, and the
// source is reported as unavailable until a later run.
import { UA } from './sources.js';

/**
 * @returns {{html: string, cookies: string}} the page and the Cookie header to send with follow-up requests to its host
 */
export async function loadPage(url, fetchImpl = fetch, maxRedirects = 8) {
  const home = new URL(url).host;
  const jars = new Map(); // cookies are only ever sent back to the host that set them
  const header = (host) => [...(jars.get(host) ?? [])].map(([k, v]) => `${k}=${v}`).join('; ');
  let next = new URL(url);

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const cookie = header(next.host);
    const res = await fetchImpl(next.href, {
      redirect: 'manual',
      headers: { 'User-Agent': UA, ...(cookie && { Cookie: cookie }) },
      signal: AbortSignal.timeout(30_000),
    });
    const jar = jars.get(next.host) ?? new Map();
    for (const line of res.headers.getSetCookie?.() ?? []) {
      const pair = line.split(';')[0];
      const eq = pair.indexOf('=');
      if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
    }
    jars.set(next.host, jar);

    const location = res.status >= 300 && res.status < 400 && res.headers.get('location');
    if (location) {
      next = new URL(location, next);
      continue;
    }
    if (next.host !== home) {
      throw new Error(/queue-it/i.test(next.host)
        ? 'the City booking site has visitors waiting in a queue; will try again later'
        : `redirected to ${next.host}`);
    }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
    return { html: await res.text(), cookies: header(home) };
  }
  throw new Error(`too many redirects for ${url}`);
}

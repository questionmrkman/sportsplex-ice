# Fennell Ice Schedule

Tracks the ice at **Susan Fennell Sportsplex** (Pads 1–4) by combining eleven sources:

| Source | What it adds | Reach |
| --- | --- | --- |
| creditrivercapitals.ca | Capitals games, practices, unused ice | ~5 months |
| bramptonhockey.com | Brampton Hockey games & practices | ~5 months |
| bramptoncanadettes.com | Canadettes games & practices | ~5 months |
| silverstick.org (tournament 31575) | Silver Stick games on Pads 1–3 (Nov 20–22, 2026) | tournament dates |
| mclaughlinmedshockey.hockeyleaguestats.com | McLaughlin Meds Hockey League games (Pad 3, Sundays) | whole season |
| Facility schedule (printouts) | The facility's own printed schedule, transcribed by hand: the source of truth for ice times | Nov 16-19 so far (Pads 2-4) |
| 2 Nations (published Google Sheet) | 2 Nations tournament games on Pads 1-4 (Dec 4-6, 2026) | tournament dates |
| icohl.com | ICOHL games (Pad 3, Wednesdays) | whole season |
| hockeyleaguestats.com/tgif | TGIF Men's Hockey games (Fridays; the site doesn't say which pad) | whole season |
| Men's Old Boyz, Heart Lake Oldtimers (supplied by the organizers) | Weekly Sunday leagues on Pad 4 | Nov 22 2026 – Mar 28 2027 |
| BMRHL (supplied by the organizers) | Weekly Monday-night men's league on Pad 4, 7:15–11:15 pm | Nov 30 2026 – Mar 28 2027 |
| brampton.ca Youth Hockey page | Coach Phil's free youth ice hockey (Susan Fennell sessions only) | the date ranges the page publishes |
| City of Brampton Learn to Skate (PerfectMind) | Skating lessons (3–6, 6–14, 14+, private): every session of each course | current course terms |
| City of Brampton (PerfectMind) | Public skate, shinny, figure skating | ~2 weeks |

## Run it

```bash
npm install
npm start          # http://localhost:3001 — scrapes on start, then every 30 min
```

Options: `PORT=8080 REFRESH_MINUTES=15 npm start`. One-off scrape: `npm run scrape`. Tests: `npm test`.

## How it works

- `scraper/sources.js` — parsers. Team sites are server-rendered calendars (`?Month=&Year=`); we keep only
  Fennell venues. The City widget is read through the same JSON call its own page makes.
- `scraper/scrape.js` — fetches everything and writes `site/data/schedule.json`. A source that fails is
  reported in the page footer and doesn't take down the others; an empty scrape never overwrites good data.
- `site/` — static page (no build step) that reads that JSON. Filters and the selected date live in the URL, so
  views can be shared.
- `server.js` — tiny static server that also re-runs the scraper on a timer.

## Facility schedule (hand-transcribed printouts)

`scraper/data/facility-schedule.json` holds rows copied from photos of the facility's own "Facility Schedule" (one page
per pad: pad, date, time, event name, service, exactly as printed). It's treated as the source of truth for ice times:

- A row whose group already has its own source listing something at that pad and time (Capitals "CRC", Brampton Hockey
  "BHI", Canadettes, Inner City Oldtimers = ICOHL, City drop-ins, Learn to Skate lessons) is **dropped**, so the existing
  slots keep their format. The mapping lives in `GROUPS` in `scraper/facility.js`.
- Every other row (bookings by groups with no source, internal program holds, weekly ice maintenance) is **added** as
  "Ice bookings", "Holds" or "Maintenance".
- To add more days or pads: append rows to `entries` (24h times) and push. Photographed so far: Pad 2 and Pad 3 for
  Nov 16-19, Pad 4 for Nov 16-17 (that page was cut off). Pad 1 hasn't been photographed.

## Notes

- 2 Nations is read from the sheet's "Master Schedule" tab as CSV (the gid is in `SOURCES`). The sheet has no year, so it's
  taken from the weekday ("Friday, Dec-4" must be a Friday); the parser errors if no nearby year matches or the layout changes.
- The ICOHL page is one static table per season (its URL contains the season, `202627`). Dates have no year, so the year
  comes from the page title; a new season means a new URL in `SOURCES`. Game-sheet links are only used once a game has scores.
- The McLaughlin Meds league page needs a normal `Accept` header (it answers 406 to a bare request) and shows dates
  without a year; the year comes from the "2026 / 2027" season heading, so a new season means a new `sid` in the URL. The TGIF league lists its venue as "South Fletchers Sportplex" (the former name of
  Susan Fennell) with no pad number, so its games show under "Pad unknown".
- Men's Old Boyz, Heart Lake Oldtimers and BMRHL have no published calendar. Their weekday, pad, time blocks and first/last date
  are typed into `SOURCES` (`type: 'weekly'`, see `scraper/weekly.js`); every week in between becomes slots. To drop a week
  they don't skate, add its date to `skip`; to extend the season, change `until`.
- Coach Phil comes from the weekly timetables on the City page (`scraper/youth.js`): each Susan Fennell row is repeated
  on its weekday through the table's date range, minus the page's exclusion dates. Sessions at other rinks are ignored,
  as are the page's older hidden timetables.
- Learn to Skate courses come from four City calendars (listed in `SOURCES`). The City publishes each course as a
  series, so every dated session becomes its own slot. Registration status is shown (all are currently "closed" —
  the term has started); lessons use the City's real start/end times.
- The Silver Stick source is tied to one tournament ID (`31575`, in `SOURCES` in `scraper/scrape.js`). For a new
  year or tournament, change that URL. Its games publish no end time, so they're drawn as 70 minutes.
- Pad naming differs per site (`Pad 2`, `Rink 4`, `SF Arena Ice (1)`); all are normalized to Pad 1–4.
- Games don't publish an end time, so they're drawn as ~90 minutes and labelled "end time not published".
- The team sites redirect months ~5 months out to a bot-check page. The scraper stops at that point rather than
  trying to get past it.

## City of Brampton booking site

The City has Queue-it in front of PerfectMind. When nobody is waiting it redirects visitors through and back with a pass
cookie, so `scraper/pmpage.js` follows redirects while keeping cookies, like a browser. If a real queue holds the
request, the scraper stops (no waiting-room or challenge handling) and the last good City data is shown until a later
run gets through.

## When a source can't be reached

A failing source keeps the ice it listed last time (`scraper/carry.js`), marked "May be out of date (as of …)" on each
slot, in its details and in the footer, until it can be fetched again. In CI the previous data is the published
`schedule.json`, downloaded before each scrape; if that download fails the run stops and the live site stays as it is.
Cancellations made at the source won't show while it's unreachable. A source with no earlier successful data has
nothing to carry over.

## Filter chips

A Pad, Type or Source chip is hidden once it has nothing from today onward, to keep the rows tidy. It comes back while
the day, week or month on screen contains its events, so past schedules can still be filtered. A source that is failing
has no data, so its chip is hidden too; the footer still lists it.

## Install as a phone app

The site is an installable web app (`site/manifest.webmanifest`, `site/sw.js`, icons in `site/icons/`).
- **Android (Chrome):** tap the *Install app* button in the page header (it appears when the browser says the site can be
  installed, and disappears once installed), or use menu ⋮ → *Install app*.
- **iPhone (Safari):** Share → *Add to Home Screen*.

Once installed it opens full-screen with its own icon, and shows the last schedule it saw when the phone is offline
(the service worker is network-first, so it never shows stale data while online). The **Share** button in the header
only appears inside the installed app, not in a browser tab. To change the icon, edit `scripts/make-icons.py`
(needs Pillow) and run `python scripts/make-icons.py`.

## Deploy to GitHub Pages

`.github/workflows/pages.yml` re-scrapes and redeploys the site every 30 minutes (and on every push to `main`).
The schedule data isn't committed; it's generated fresh in CI each run.

One-time setup:

1. Create a **public** GitHub repo (Pages on private repos needs a paid plan) and push this project to `main`.
2. In the repo go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Open the **Actions** tab, pick **Scrape and deploy**, and click **Run workflow** (or just push to `main`).
   The site appears at `https://<user>.github.io/<repo>/`.

Behaviour worth knowing:

- If a scrape yields nothing (or every source fails) the workflow fails and the **previous site stays live**; the
  page's "Updated … ago" indicator turns amber after 6 hours. If only one source is down, the site still deploys and
  the footer shows which one.
- Each run's **Summary** lists per-source slot counts.
- GitHub pauses scheduled workflows after 60 days without repo activity. If that happens, re-enable it from the
  Actions tab (any push also resets the clock).
- Scheduled runs can start several minutes late; "every 30 min" is approximate.

## Reliable refresh: Cloudflare trigger

GitHub's own `schedule` cron is best-effort (it can skip runs for hours), so `trigger-worker/` holds a tiny
Cloudflare Worker that starts the "Scrape and deploy" workflow every 30 minutes via the GitHub API. The workflow's
own cron stays as a backup; overlapping runs queue one at a time.

- Deploy / update: `cd trigger-worker && npm install && npx wrangler deploy`
- Token: a fine-grained GitHub token limited to this repo with **Actions: Read and write**, stored as a Worker secret
  (never committed): `npx wrangler secret put GITHUB_TOKEN`. Tokens expire — renew it before then, or the Worker's
  runs will fail (visible with `npx wrangler tail`).
- Cloud-triggered runs show in the Actions tab as `workflow_dispatch` events.
- Tests: `cd trigger-worker && npm test`

# Release notes

## 2026-11-29 (4)

### Fixed
- The footer's slot counts now match what the page shows. Team calendars were counted before repeated listings were
  removed.

## 2026-11-29 (3)

### Changed
- Learn to Skate no longer shows the City's "More Info" button text as a registration status.

## 2026-11-29 (2)

### Fixed
- City of Brampton public skate / shinny and Learn to Skate load again. The City's booking site now sends visitors
  through Queue-it and back with a cookie; the scraper wasn't keeping cookies between redirects. If a real queue holds
  the request, it stops and shows the last good City data instead.

## 2026-11-29

### Added
- **Coach Phil** source: the City of Brampton's free youth ice hockey sessions at Susan Fennell Sportsplex, read from the
  weekly timetables on brampton.ca, with its exclusion dates applied.
- When a source can't be reached, its last published ice times stay on the page, marked "May be out of date (as of …)".

### Changed
- Pad, Type and Source filter chips with nothing from today onward are hidden. They come back while the dates on screen
  contain their events.
- Local development server now runs on port 3001.

### Known issues
- City of Brampton public skate / shinny and Learn to Skate are unavailable: the City's booking site is behind a
  waiting room. There was no earlier data left to carry over.

## Earlier

Changes before this file was started are in the git history.

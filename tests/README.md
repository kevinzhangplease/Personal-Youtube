# Tests

Automatic checks for the site. They open a real (headless) browser, use a stand-in for YouTube's player,
and read the real public YouTube feeds for the sample channels (Bluey, SciShow Kids).

**Run everything**

```bash
cd tests && npm install && npx playwright install chromium && cd ..
bash tests/run-all.sh
```

It starts the site locally on port 3111, loads the sample library from `tests/seed.json`, runs each file and prints
a summary. A full run takes about ten minutes (the narration and title-card tests wait out real timers).

| File | What it checks |
|---|---|
| `unit/rules.test.mjs` | Quiet hours, wind-down, marathon filter, clock formatting (no browser) |
| `ui/core.test.js` | Today, library, channel, video pages; player; watched marks; time limit; blocked videos |
| `ui/features.test.js` | Every parent control: filters, review-first, hide, picks, shows/day, quiet hours, breaks, wind-down, next episode, activity, TV mode, refresh on return |
| `ui/search-and-states.test.js` | The name, the library search, and that switches, selections and tags look different |
| `ui/break-scenes.test.js` | The 20 break scenes (valid, animated, 3 to 5 picked at random) and the break progress bar |
| `ui/player-options.test.js` | Captions button, language, speed, remembered choices |
| `ui/narration.test.js` | The spoken script, the 20-second title card, the voice choice, no early playback |
| `ui/motion.test.js` | Page turns, title card reveal, fades |
| `ui/playlists.test.js` | Channel playlists and playlist pages |
| `ui/alignment.test.js` | One left edge, equal padding and gaps on every page and screen size |
| `ui/widescreen.test.js` | Full-width layout, appearance picker |
| `ui/refinements.test.js` | Design review fixes: picture fallbacks, video page, phone layout, icons, in-app questions and Undo, timer face, search magnifier, hold to skip the break (uses a stand-in feed) |

Screenshots from the runs go to `tests/out/` (not saved in git).
`tests/` is excluded from the website deployment (`.vercelignore`).

# The Narrow Path: Stand Firm in the Storm

A playable 2D isometric browser game about discernment, devotion, and the cost of obedience.
You guide a pilgrim along a thirty-milestone road through five spiritual seasons, spending a
small amount of focus each day on prayer, Scripture, fasting, fellowship, and rest — and
choosing how to answer the voices that want you off the road.

Built with plain HTML, CSS, and vanilla JavaScript on HTML5 Canvas. No frameworks, no build
step, no dependencies.

**Play:** <https://mubogi.github.io/the-narrow-path/>
**Install:** open the link, then use your browser's install button. It runs full
screen and works offline, on desktop and phone alike.

Prefer a download? The [releases page](https://github.com/Mubogi/the-narrow-path/releases)
carries ready-made builds:

| Build | For | What you get |
|---|---|---|
| `desktop.zip` | Windows, macOS, Linux | Installable app: own window, taskbar icon, offline play |
| `mobile.zip` | Android, iPhone, iPad | Installable app: full screen, offline play, notch-safe |
| `standalone.zip` | Anything | Plain folder — open `index.html` and play |
| `source.zip` | Development | Everything, including the test suites and build tools |

Or run it locally: `python3 -m http.server 8000` and visit <http://localhost:8000>.

---

## The idea

Most games about faith reward the player for accumulating points. This one is built on a
harder question: *what do you do when being faithful costs you something?*

Everything is a trade-off. Focus is scarce, and every node asks you to spend it somewhere.
Pray and the lamp stays lit, but your roots in the Word thin out. Study and your discernment
sharpens, but the lamp runs dry. Sit with other pilgrims and courage returns, but it is not
prayer, and it will not keep oil in your lamp at midnight.

There is no way to max everything. That is the point.

## Core meters

| Meter | What it means | Grows | Shrinks |
|---|---|---|---|
| **Lamp Oil** | Devotion and intimacy with God | Secret Place Prayer, Fasting, Rest | Drains every second and every milestone; storms and darkness drain it faster |
| **Truth & Discernment** | How deeply the Word is rooted in you | Meditating on Scripture, testing teaching | Decays constantly; faster the higher it climbs |
| **Steadfastness** | Resilience under mockery, loss, delay | Obedience over comfort, costly answers | Fatigue, storms, giving in |
| **Fellowship** | Connection to faithful believers | Praying with others, helping pilgrims | Isolation, moving on alone |
| **Compromise** | Lukewarmness | Shortcuts, silence, tolerated sin | Repentance, costly obedience |

Two design rules give the meters teeth:

- **Discernment is a mechanic, not a number.** Trials are weighed through your Truth meter.
  With a dim lamp you cannot properly weigh what you are accepting: insight lands weakly and
  what you wave through costs more than you expected. The game tells you when this happens.
- **Midnight burns stored Scripture.** In the dark hours, the lamp consumes what you have
  hidden in your heart. Walk into the Midnight Watch with thin Truth and the same mile costs
  you far more oil.

## The road

Thirty milestones across five seasons:

1. **Season of Peace** — still water and open road. Build the habits that will hold you later.
2. **Season of Distraction** — noise, hurry, and good things that are not the best thing.
3. **Season of False Teaching** — flattering voices and half-truths that quote Scripture back at you.
4. **Season of Pressure & Testing** — mockery, loss, delay, and pressure to stay silent.
5. **Midnight Watch** — the dark mile, where only stored oil and rooted Scripture carry you.

Node types: prayer **altars**, fellowship **camps**, **crossroads** with discernment trials,
**storms** that blow in without warning, **midnight** stretches, and the **gate**.

## Playing

- **Walk on** advances one milestone. Travelling costs oil and refills your focus.
- **Actions** spend focus: Secret Place Prayer, Meditate on Scripture, Fast and Wait, Pray with
  the Saints, Rest, Test the Teaching.
- **Trials** present three or four responses. More than one can be faithful — a cheap true
  answer and a costly one that also strengthens the pilgrims behind you. Wrong answers raise
  Compromise and dim the lamp.
- **Pilgrims** you meet can be prayed for, taught, or walked past. Helping costs time and pays
  in fellowship.

Controls: `Space` walk · `1`–`6` actions and trial answers · `P` pause · `Esc` close ·
`J` journal · `?` help. Speed toggles between 1× and 2×.

Your run saves automatically to `localStorage`; **Continue** resumes it. Finishing or failing
opens a reflection screen: what helped you stand firm, and three questions for a small group.

## Installing it as an app

The game is a progressive web app, so the same files install as a real application on
every platform. There is no app store, no bundler, and no separate mobile codebase.

**Desktop (Chrome, Edge, Brave)** — open the hosted link and click *Install App* on the
title screen, or use the install icon in the address bar. You get a dedicated window with
its own taskbar or dock entry.

**Android (Chrome, Samsung Internet)** — open the link and accept the install banner, or
use the menu and choose *Install app*.

**iPhone and iPad (Safari)** — open the link, tap Share, then *Add to Home Screen*. iOS has
no install prompt API, so the title screen detects it and shows this instruction instead.

Once installed the app opens with no network, remembers your run, and fills the screen. The
layout clears notches, status bars and home indicators via `env(safe-area-inset-*)`.

### What makes it installable

- `manifest.webmanifest` — name, icons, standalone display, and two launcher shortcuts
  (*Continue pilgrimage*, *How to play*)
- `sw.js` — precaches the whole game on install, then serves cache-first, so it works with
  the network off
- `assets/icons/` — the icon set, generated from the game's own lamp mark by
  `tools/make_icons.py` (pure Python, no image libraries)
- Fonts are self-hosted in `assets/fonts/`, so nothing is fetched from a third party and
  the app looks identical offline

## Running it

```bash
git clone https://github.com/Mubogi/the-narrow-path
cd the-narrow-path
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly works too, though installation and the offline cache need a
real http(s) origin — browsers will not register a service worker from `file://`.

## Building the release artifacts

```bash
python3 tools/make_icons.py          # regenerate the icon set
python3 tools/package.py 1.1.0       # build desktop / mobile / standalone / source zips
```

Pushing a `v*` tag runs `.github/workflows/release.yml`, which re-runs the tests, rebuilds
the artifacts from the tagged source, and attaches them to the release.

## Tests

```bash
node tools/test.js     # 33 logic assertions, no browser needed
node tools/sim.js      # balance simulation, 300 runs per play style
```

`tools/test.js` covers content integrity, meter clamping, the focus economy, discernment
scaling, every ending, save/load including corrupted saves, and the journal. Several tests
exist specifically to catch regressions that were real bugs during development: a storm
multiplier that compounded with the season multiplier to drain 63 oil in a single milestone,
and fellowship acting as an oil engine that let a player reach the gate with Truth 3.

`tools/sim.js` plays the game headlessly with eight archetypes — devout, scholar, communal,
balanced, passive, careless, rusher, and a realistic distracted first-timer — and reports how
often each reaches the gate. It is the tool used to tune the numbers, and it models the real
mechanic: a player's chance of choosing rightly scales with their Truth meter.

Current balance:

| Play style | Reaches the gate | How it usually ends |
|---|---|---|
| Devout (prayer + Word + fasting) | ~98% | Gate |
| Balanced (prayer + Word) | ~99% | Gate |
| Communal (fellowship-led) | ~50% | Lukewarm — no oil of their own |
| Scholar (Word only) | 0% | Lamp runs dry around milestone 22 |
| Distracted first-timer | ~20% | Stumbles in the storm near the gate |
| Passive / careless / rusher | 0% | Dry lamp, lukewarm, or early collapse |

Browser tests live in `tools/browser/` (Playwright, optional):

```bash
pip install playwright && python3 -m playwright install chromium
python3 -m http.server 8000 &
cd tools/browser
python3 playthrough.py     # a full run to the gate
python3 edge_cases.py      # every ending, restart, keyboard, soft-locks
python3 verify_visual.py   # the canvas really renders, lamp dims, midnight is dark
python3 mobile.py          # 45 checks across five phone and tablet viewports
python3 pwa.py             # installability, service worker, and true offline play
```

`playthrough.py` drives a complete run and asserts zero console errors. `mobile.py` checks
five devices from 360×640 to iPad, including that no layout overflows horizontally, that
every tap target clears 42px, and that the pilgrim is never drawn under the dock.
`pwa.py` proves the app is genuinely installable: it verifies the manifest and every icon
it promises, waits for the service worker to activate, confirms the cache holds the whole
shell, then cuts the network and reloads to play offline.

## Project layout

```
index.html          markup: HUD, canvas, dock, modal host
style.css           all styling, responsive down to 360px
manifest.webmanifest  installable-app metadata and launcher shortcuts
sw.js               offline cache (precache shell, cache-first)
js/config.js        tuning constants, seasons, 30-node path, 11 trials, 4 encounters, endings
js/state.js         state factory, meter drift, persistence, scoring
js/engine.js        game loop, focus economy, travel, storms, endings, events
js/renderer.js      isometric scene, lamp glow, darkness, rain, pilgrims
js/ui.js            HUD, dock, modals, journal, reflection screen, popups
js/main.js          bootstrap, RAF loop, input, audio, save/load wiring
assets/fonts/       self-hosted fonts, so the app works with no network
assets/icons/       app icons, generated from the game's lamp mark
tools/test.js       logic tests
tools/sim.js        balance harness
tools/make_icons.py icon generator (pure Python)
tools/package.py    builds the desktop / mobile / standalone / source zips
tools/browser/      Playwright end-to-end, mobile and PWA tests
```

The modules talk through a small event bus and a single state object, so the renderer never
mutates game state and the engine never touches the DOM.

## Scripture

The game is grounded in Matthew 7:13-14 (the narrow gate), Matthew 25:1-13 (the wise and
foolish virgins), and 2 Timothy 4:3-4 (enduring sound doctrine). Every trial and milestone
cites the passage it turns on. The reflection screen is written for a small group to discuss
together rather than for a solo player to optimize alone.

## License

MIT — see `LICENSE`.

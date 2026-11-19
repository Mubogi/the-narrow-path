# The Narrow Path: Stand Firm in the Storm

A playable 2D isometric browser game about discernment, devotion, and the cost of obedience.
You guide a pilgrim along a thirty-milestone road through five spiritual seasons, spending a
small amount of focus each day on prayer, Scripture, fasting, fellowship, and rest — and
choosing how to answer the voices that want you off the road.

Built with plain HTML, CSS, and vanilla JavaScript on HTML5 Canvas. No frameworks, no build
step, no dependencies.

**Play:** open `index.html`, or run `python3 -m http.server 8000` and visit
<http://localhost:8000>.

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

## Running it

```bash
git clone <this-repo>
cd the-narrow-path
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly works too — there is no build step and nothing is fetched
from the network.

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
cd tools/browser && python3 playthrough.py && python3 edge_cases.py && python3 verify_visual.py
```

They play a full run to the gate, assert zero console errors, check every ending, exercise
keyboard play, confirm dismissing a trial cannot soft-lock the game, verify save/continue,
and confirm the pilgrim stays visible above the dock from 360×640 up to 1920×1080.

## Project layout

```
index.html          markup: HUD, canvas, dock, modal host
style.css           all styling, responsive down to 360px
js/config.js        tuning constants, seasons, 30-node path, 11 trials, 4 encounters, endings
js/state.js         state factory, meter drift, persistence, scoring
js/engine.js        game loop, focus economy, travel, storms, endings, events
js/renderer.js      isometric scene, lamp glow, darkness, rain, pilgrims
js/ui.js            HUD, dock, modals, journal, reflection screen, popups
js/main.js          bootstrap, RAF loop, input, audio, save/load wiring
tools/test.js       logic tests
tools/sim.js        balance harness
tools/browser/      Playwright end-to-end tests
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

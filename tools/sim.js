/* sim.js — headless balance harness. Loads config/state/engine into a fake
 * window, plays thousands of runs with different strategies, and reports
 * how often each ending occurs. Not shipped to the browser; used for tuning.
 * Run: node tools/sim.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const sandbox = { console: console, Date: Date, Math: Math, setTimeout: function (fn) { fn(); } };
sandbox.window = sandbox;
sandbox.global = sandbox;
vm.createContext(sandbox);

['config.js', 'state.js', 'engine.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), sandbox, { filename: f });
});

const STRATEGIES = {
  devout: { pickGood: true, actions: ['secretPlace', 'scripture', 'fasting'] },
  scholar: { pickGood: true, actions: ['scripture', 'scripture', 'testTeaching'] },
  communal: { pickGood: true, actions: ['fellowship', 'secretPlace', 'fellowship'] },
  balanced: { pickGood: true, actions: ['secretPlace', 'scripture', 'fellowship'] },
  passive: { pickGood: true, actions: [] },
  careless: { pickGood: false, actions: ['rest'] },
  rusher: { pickGood: true, actions: [], rush: true },
  // A realistic first-time player: some right calls, some wrong, uneven rhythm.
  mixed: { pickGood: true, actions: ['secretPlace', 'scripture'], sloppy: 0.35 },
};

function runOnce(strategyName, seed) {
  let s = seed;
  const rnd = function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };

  const engine = sandbox.NP_ENGINE.createEngine();
  let ended = null;
  let pendingTrial = null;
  let pendingEnc = null;

  engine.on('trial', function (p) { pendingTrial = p; });
  engine.on('encounter', function (p) { pendingEnc = p; });
  engine.on('end', function (p) { ended = p.endingId; });

  engine.start(true);
  const strategy = STRATEGIES[strategyName];
  let guard = 0;

  while (guard++ < 400) {
    const st = engine.stateRef();
    if (ended) break;

    if (pendingTrial) {
      const opts = pendingTrial.trial.options;
      const goodIdx = [], badIdx = [];
      opts.forEach(function (o, i) { (o.good ? goodIdx : badIdx).push(i); });
      // Discernment is the mechanic: without rooted Truth the player is
      // guessing, so the odds of choosing rightly scale with the meter.
      const truth = st.meters.truth;
      const accuracy = Math.max(0.33, Math.min(0.96, 0.3 + truth / 100 * 0.72));
      let idx;
      const wrongBias = (strategy.sloppy && rnd() < strategy.sloppy) || !strategy.pickGood;
      if (!wrongBias && rnd() < accuracy) {
        idx = goodIdx.length ? goodIdx[Math.floor(rnd() * goodIdx.length)] : 0;
      } else {
        idx = badIdx.length ? badIdx[Math.floor(rnd() * badIdx.length)] : 0;
      }
      engine.chooseTrialOption(pendingTrial.key, idx);
      pendingTrial = null;
      continue;
    }

    if (pendingEnc) {
      const opts = pendingEnc.encounter.options;
      let idx = 0;
      if (strategy.pickGood) {
        let best = -Infinity;
        opts.forEach(function (o, i) {
          const score = (o.effects.fellowship || 0) * 2 + (o.effects.truth || 0) + (o.effects.oil || 0) - (o.cost || 0) * 6;
          if (score > best) { best = score; idx = i; }
        });
      } else {
        idx = opts.length - 1;
      }
      if (!engine.chooseEncounterOption(pendingEnc.key, idx)) {
        engine.chooseEncounterOption(pendingEnc.key, opts.length - 1);
      }
      pendingEnc = null;
      continue;
    }

    let spent = true;
    while (spent && !ended) {
      spent = false;
      for (let i = 0; i < strategy.actions.length; i++) {
        if (strategy.sloppy && rnd() < strategy.sloppy * 0.5) continue;
        if (engine.canSpend(strategy.actions[i])) {
          engine.spendFocus(strategy.actions[i]);
          spent = true;
          if (ended) break;
        }
      }
    }
    if (ended) break;

    if (!engine.travel()) break;
    if (ended) break;
    if (!strategy.rush) engine.tick(strategy.sloppy ? 10 : 6);
  }

  const st = engine.stateRef();
  return {
    ending: ended || 'unfinished',
    node: st.nodeIndex,
    oil: Math.round(st.meters.oil),
    truth: Math.round(st.meters.truth),
    endur: Math.round(st.meters.endurance),
    fellow: Math.round(st.meters.fellowship),
    comp: Math.round(st.meters.compromise),
  };
}

const RUNS = 300;
const results = {};
Object.keys(STRATEGIES).forEach(function (name) {
  const tally = {};
  let gates = 0, sumNode = 0;
  let sample = null;
  for (let i = 0; i < RUNS; i++) {
    const r = runOnce(name, i * 7919 + 13);
    tally[r.ending] = (tally[r.ending] || 0) + 1;
    if (r.ending === 'gate') gates++;
    sumNode += r.node;
    if (!sample) sample = r;
  }
  results[name] = { tally: tally, gateRate: gates / RUNS * 100, avgNode: sumNode / RUNS, sample: sample };
});

console.log('=== The Narrow Path \u2014 balance simulation (' + RUNS + ' runs each) ===\n');
Object.keys(results).forEach(function (name) {
  const r = results[name];
  console.log(name.padEnd(10) + 'gate ' + r.gateRate.toFixed(0).padStart(3) + '%   avg milestone ' + r.avgNode.toFixed(1).padStart(4));
  console.log('          ' + JSON.stringify(r.tally));
  console.log('          sample: ' + JSON.stringify(r.sample));
  console.log('');
});

const devout = results.devout.gateRate;
const careless = results.careless.gateRate;
const passive = results.passive.gateRate;
console.log('--- checks ---');
console.log('devout success   ' + devout.toFixed(0) + '%  ' + (devout >= 55 ? 'OK' : 'TOO PUNISHING'));
console.log('passive success  ' + passive.toFixed(0) + '%  ' + (passive <= 25 ? 'OK' : 'TOO FORGIVING'));
console.log('careless success ' + careless.toFixed(0) + '%  ' + (careless <= 20 ? 'OK' : 'TOO EASY'));

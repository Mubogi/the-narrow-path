/* test.js — regression tests for the pure game logic. No browser needed.
 * Run: node tools/test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const store = {};
const sandbox = {
  console: console, Date: Date, Math: Math, setTimeout: function (f) { f(); },
  localStorage: {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; },
  },
};
sandbox.window = sandbox;
sandbox.global = sandbox;
vm.createContext(sandbox);
['config.js', 'state.js', 'engine.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), sandbox, { filename: f });
});

const C = sandbox.NP_CONFIG;
const S = sandbox.NP_STATE;
const T = C.TUNING;

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; } catch (e) { failures.push(name + ': ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'expected equality') + ' — got ' + a + ', want ' + b); }
function near(a, b, tol, msg) {
  if (Math.abs(a - b) > tol) throw new Error((msg || 'not near') + ' — got ' + a + ', want ' + b + ' ±' + tol);
}
function fresh() {
  const e = sandbox.NP_ENGINE.createEngine();
  e.start(true);
  return e;
}

/* ---------- content integrity ---------- */
test('path has 30 milestones ending at the gate', function () {
  eq(C.PATH.length, 30);
  eq(C.PATH[C.PATH.length - 1].type, 'gate');
});

test('every node type is a known type', function () {
  const known = new Set(['start', 'path', 'altar', 'camp', 'crossroads', 'storm', 'midnight', 'gate']);
  C.PATH.forEach(function (n) {
    assert(known.has(n.type), 'unknown node type ' + n.type + ' at ' + n.id);
  });
});

test('node ids are unique', function () {
  const seen = new Set();
  C.PATH.forEach(function (n) {
    assert(!seen.has(n.id), 'duplicate node id ' + n.id);
    seen.add(n.id);
  });
});

test('every node resolves to a real season', function () {
  const ids = new Set(C.SEASONS.map(function (s) { return s.id; }));
  C.PATH.forEach(function (n) {
    const season = S.seasonFor(n.id);
    assert(season && ids.has(season.id), 'node ' + n.id + ' resolves to no season');
  });
});

test('seasons cover the whole road without gaps', function () {
  for (let i = 0; i < C.PATH.length; i++) {
    assert(S.seasonFor(i), 'node ' + i + ' has no season');
  }
});

test('every node trial and encounter exists', function () {
  C.PATH.forEach(function (n) {
    if (n.trial) assert(C.TRIALS[n.trial], 'missing trial ' + n.trial + ' on ' + n.id);
    if (n.encounter) assert(C.ENCOUNTERS[n.encounter], 'missing encounter ' + n.encounter + ' on ' + n.id);
  });
});

test('every trial offers several valid responses, not one trick answer', function () {
  Object.keys(C.TRIALS).forEach(function (k) {
    const t = C.TRIALS[k];
    assert(t.options.length >= 3 && t.options.length <= 4, k + ' has ' + t.options.length + ' options');
    const good = t.options.filter(function (o) { return o.good; });
    assert(good.length >= 1, k + ' has no correct option');
    assert(good.length < t.options.length, k + ' has no wrong option');
    t.options.forEach(function (o) {
      assert(o.insight && o.insight.length > 10, k + ' option missing insight');
      assert(o.label && o.label.length > 3, k + ' option missing label');
    });
  });
});

test('the wrong answers are not obviously the bad ones', function () {
  // Every trial should offer at least one attractive-but-wrong option.
  Object.keys(C.TRIALS).forEach(function (k) {
    const bad = C.TRIALS[k].options.filter(function (o) { return !o.good; });
    assert(bad.length >= 2, k + ' needs at least two wrong options to be a real choice');
  });
});

test('actions all have cost, effects and a verse', function () {
  Object.keys(C.ACTIONS).forEach(function (k) {
    const a = C.ACTIONS[k];
    assert(typeof a.cost === 'number' && a.cost > 0, k + ' has no cost');
    assert(a.effects && Object.keys(a.effects).length > 0, k + ' has no effects');
    assert(a.verse && a.verse.length > 5, k + ' has no verse');
  });
});

test('endings cover every failure route plus the gate', function () {
  ['gate', 'oilDry', 'lukewarm', 'stormStumble', 'distracted'].forEach(function (id) {
    assert(C.ENDINGS[id], 'missing ending ' + id);
    const e = C.ENDINGS[id];
    assert(e.title && e.body && e.verse, 'ending ' + id + ' is thin');
  });
});

test('the discussion screen has at least three reflection questions', function () {
  assert(C.REFLECTION_QUESTIONS.length >= 3, 'needs at least 3 questions');
});

/* ---------- meters ---------- */
test('meters clamp to their bounds', function () {
  const st = S.createInitialState();
  S.applyEffects(st, { oil: 500, truth: -500, compromise: 999 });
  eq(st.meters.oil, T.max.oil);
  eq(st.meters.truth, 0);
  eq(st.meters.compromise, T.max.compromise);
});

test('drift always costs oil on the road', function () {
  const st = S.createInitialState();
  st.meters.oil = 90;
  const d = S.driftFor(st);
  assert(d.oil < 0, 'walking should cost oil, got ' + d.oil);
});

test('a storm costs more oil than calm walking', function () {
  const calm = S.createInitialState();
  calm.nodeIndex = 14;
  const storm = S.createInitialState();
  storm.nodeIndex = 14;
  storm.storm = { name: 'test', drain: 2.6, remaining: 3 };
  assert(S.driftFor(storm).oil < S.driftFor(calm).oil, 'storm should drain faster');
});

test('a storm does not compound with the season multiplier', function () {
  // Guard the regression where season.drain * storm.drain hit 63 oil/node.
  const st = S.createInitialState();
  st.nodeIndex = 27;
  st.storm = { name: 'test', drain: 2.6, remaining: 3 };
  const drain = Math.abs(S.driftFor(st).oil);
  assert(drain < T.oilDrainPerNode * 4, 'storm drain ' + drain.toFixed(1) + ' is compounding');
});

test('fellowship slows the drain', function () {
  const alone = S.createInitialState();
  alone.meters.fellowship = 0;
  const together = S.createInitialState();
  together.meters.fellowship = 100;
  assert(S.driftFor(together).oil > S.driftFor(alone).oil, 'fellowship should ease the road');
});

test('compromise makes the lamp burn faster', function () {
  const clean = S.createInitialState();
  const lukewarm = S.createInitialState();
  lukewarm.meters.compromise = 80;
  assert(S.driftFor(lukewarm).oil < S.driftFor(clean).oil, 'compromise should cost oil');
});

/* ---------- focus economy ---------- */
test('you start with the configured focus slots', function () {
  const e = fresh();
  eq(e.focusLeft(), T.focusSlots);
});

test('spending focus reduces what is left', function () {
  const e = fresh();
  const before = e.focusLeft();
  e.spendFocus('secretPlace');
  eq(e.focusLeft(), before - C.ACTIONS.secretPlace.cost);
});

test('you cannot overspend focus', function () {
  const e = fresh();
  while (e.canSpend('secretPlace')) e.spendFocus('secretPlace');
  eq(e.spendFocus('secretPlace'), false);
});

test('prayer restores oil, study restores truth', function () {
  const e = fresh();
  const st = e.stateRef();
  st.meters.oil = 40; st.meters.truth = 40;
  e.spendFocus('secretPlace');
  assert(st.meters.oil > 40, 'prayer should lift oil');
  e.spendFocus('scripture');
  assert(st.meters.truth > 40, 'study should lift truth');
});

test('fellowship is not a substitute for prayer', function () {
  // Guard the regression where fellowship alone carried a run to the gate.
  const a = C.ACTIONS.fellowship.effects;
  assert((a.oil || 0) <= 2, 'fellowship gives too much oil: ' + a.oil);
});

test('travelling refills focus', function () {
  const e = fresh();
  const st = e.stateRef();
  st.meters.oil = 90;
  while (e.canSpend('scripture')) e.spendFocus('scripture');
  e.travel();
  eq(e.focusLeft(), T.focusSlots);
});

/* ---------- discernment ---------- */
test('a dim lamp cannot extract full insight from a trial', function () {
  const e = fresh();
  const st = e.stateRef();
  st.meters.truth = 5;
  st.meters.oil = 90;
  const truthBefore = st.meters.truth;
  const res = e.chooseTrialOption('market', 0);
  assert(res, 'trial should resolve');
  assert(res.dim, 'low truth should be flagged dim');
  const gain = st.meters.truth - truthBefore;
  assert(gain < 12, 'dim discernment should yield little truth, got ' + gain.toFixed(1));
});

test('rooted Scripture reads a trial clearly', function () {
  const e = fresh();
  const st = e.stateRef();
  st.meters.truth = 95;
  const res = e.chooseTrialOption('market', 0);
  assert(!res.dim, 'high truth should not be dim');
});

test('the right answer is rewarded, the wrong one costs', function () {
  const good = fresh();
  good.stateRef().meters.truth = 80;
  const g = good.chooseTrialOption('market', 0);
  assert(g.delta.truth > 0, 'right answer should add truth');

  const bad = fresh();
  bad.stateRef().meters.truth = 80;
  const trial = C.TRIALS.market;
  const wrongIdx = trial.options.findIndex(function (o) { return !o.good; });
  const b = bad.chooseTrialOption('market', wrongIdx);
  assert(b.delta.compromise > 0, 'wrong answer should raise compromise');
});

/* ---------- endings ---------- */
test('an empty lamp ends the run', function () {
  const e = fresh();
  const st = e.stateRef();
  st.meters.oil = 0.2;
  st.meters.truth = 40;
  e.travel();
  eq(st.runStatus, 'ended');
  assert(['oilDry', 'stormStumble'].indexOf(st.endingId) >= 0, 'unexpected ending ' + st.endingId);
});

test('full compromise ends the run as lukewarm', function () {
  const e = fresh();
  e.stateRef().meters.compromise = T.max.compromise;
  e.travel();
  eq(e.stateRef().endingId, 'lukewarm');
});

test('reaching the last node opens the gate', function () {
  const e = fresh();
  const st = e.stateRef();
  st.nodeIndex = C.PATH.length - 2;
  st.meters.oil = 100; st.meters.truth = 80;
  st.meters.compromise = 0; st.meters.endurance = 80;
  e.travel();
  eq(st.endingId, 'gate');
});

test('a finished run cannot keep playing', function () {
  const e = fresh();
  const st = e.stateRef();
  st.meters.compromise = T.max.compromise;
  e.travel();
  eq(st.runStatus, 'ended');
  eq(e.travel(), false, 'travel after the end must be refused');
  eq(e.spendFocus('scripture'), false, 'actions after the end must be refused');
});

/* ---------- persistence ---------- */
test('a saved run reloads at the same milestone', function () {
  const e = fresh();
  const st = e.stateRef();
  st.nodeIndex = 17;
  st.meters.oil = 61.5;
  st.meters.truth = 44;
  S.save(st);
  const back = S.load();
  assert(back, 'save should load');
  eq(back.nodeIndex, 17);
  near(back.meters.oil, 61.5, 0.001);
  S.clearSave();
});

test('a corrupted save is ignored rather than crashing', function () {
  const store = sandbox.localStorage;
  const realGet = store.getItem;
  store.getItem = function () { return '{not json'; };
  eq(S.load(), null);
  store.getItem = realGet;
});

/* ---------- journal ---------- */
test('choices are written to the pilgrim journal', function () {
  const e = fresh();
  const st = e.stateRef();
  st.meters.truth = 80;
  const before = st.journal.length;
  e.chooseTrialOption('market', 0);
  assert(st.journal.length > before, 'trial should be journalled');
  const last = st.journal[st.journal.length - 1];
  assert(last.ref || last.body, 'journal entry should carry a scripture reference');
});

/* ---------- report ---------- */
console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) {
  console.log('\nFailures:');
  failures.forEach(function (f) { console.log('  ✗ ' + f); });
  process.exit(1);
}
console.log('All logic tests pass.\n');

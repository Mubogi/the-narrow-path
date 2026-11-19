/* state.js — the game's single source of truth plus save/load.
 * Everything here is plain data + pure-ish helpers. No DOM, no canvas.
 */
(function (global) {
  'use strict';

  const C = global.NP_CONFIG;
  const T = C.TUNING;

  const METER_KEYS = ['oil', 'truth', 'endurance', 'fellowship', 'compromise'];

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createInitialState() {
    return {
      version: C.SAVE_VERSION,
      nodeIndex: 0,
      meters: {
        oil: T.start.oil,
        truth: T.start.truth,
        endurance: T.start.endurance,
        fellowship: T.start.fellowship,
        compromise: T.start.compromise,
      },
      slotsLeft: T.focusSlots,
      nodeDwell: 0,
      storm: null,            // { name, nodes, drain, remaining }
      runStatus: 'playing',
      endingId: null,
      speed: 1,
      paused: false,
      muted: false,
      journal: [],
      stats: {
        prayers: 0, studies: 0, fasts: 0, fellowships: 0, rests: 0, tests: 0,
        trialsRight: 0, trialsWrong: 0, pilgrimsHelped: 0, pilgrimsPassed: 0,
        compromiseAvoided: 0, stormsSurvived: 0, stepsTaken: 0,
      },
      startedAt: Date.now(),
      elapsed: 0,
      visited: [0],
    };
  }

  function getNode(state) {
    return C.NODE_BY_ID[state.nodeIndex] || C.PATH[C.PATH.length - 1];
  }

  function seasonFor(index) {
    for (let i = 0; i < C.SEASONS.length; i++) {
      const s = C.SEASONS[i];
      if (index >= s.range[0] && index <= s.range[1]) return s;
    }
    return C.SEASONS[C.SEASONS.length - 1];
  }

  function currentSeason(state) { return seasonFor(state.nodeIndex); }

  function isDark(state) {
    return currentSeason(state).id === 'midnight' || !!state.storm;
  }

  function isStorm(state) { return !!state.storm; }

  /* Apply an effects object. Returns the actual (clamped) delta per meter,
   * which the UI turns into floating "+18 Lamp Oil" popups. */
  function applyEffects(state, effects) {
    const delta = {};
    if (!effects) return delta;
    METER_KEYS.forEach(function (k) {
      if (typeof effects[k] !== 'number' || !effects[k]) return;
      const before = state.meters[k];
      const after = clamp(before + effects[k], 0, T.max[k]);
      if (after !== before) delta[k] = Math.round(after - before);
      state.meters[k] = after;
    });
    return delta;
  }

  /* Per-node passive drift: devotion cools, roots loosen, fellowship fades.
   * Decay scales with the current level, so a full lamp is expensive to keep
   * full. Without that gradient every meter pins at 100 and the trade-offs
   * the game is about disappear. */
  function driftFor(state) {
    const season = currentSeason(state);
    const m = state.meters;
    const norm = function (k) { return m[k] / T.max[k]; };
    // A storm sets the pace of the hour; it does not compound with the season.
    const pace = Math.max(season.drain, state.storm ? state.storm.drain : 0);

    const oilRelief = 1 - (m.fellowship * T.fellowshipDrainRelief) - (m.endurance * T.enduranceDrainRelief);
    // In the dark, the lamp burns what you have stored in the Word. Without
    // Scripture hidden in the heart, the midnight road costs far more oil.
    const darkPenalty = (state.storm || season.id === 'midnight')
      ? 1 + (1 - norm('truth')) * T.darkTruthOilPenalty
      : 1;
    const oil = -(T.oilDrainPerNode * pace * darkPenalty *
      (0.55 + 0.9 * norm('oil')) *
      Math.max(0.45, oilRelief + m.compromise * T.compromiseDrainFactor));

    const truthDrift = -(T.truthDecayBase + T.truthDecayGradient * norm('truth') + m.compromise * 0.06);
    const fellowshipDrift = -(T.fellowshipDecayBase + T.fellowshipDecayGradient * norm('fellowship'));
    const enduranceDrift = -(T.enduranceDecayBase + T.enduranceDecayGradient * norm('endurance')) *
      (state.storm ? 1.8 : 1);

    // Dull discernment is not neutral: below a threshold it slides toward
    // compromise superlinearly, so an unrooted life is quietly carried along.
    let compromiseDrift = 0;
    if (m.truth < T.lowTruth) {
      const shortfall = (T.lowTruth - m.truth) / T.lowTruth;
      compromiseDrift = shortfall * shortfall * T.lowTruthCompromisePerNode;
    }

    return {
      oil: oil, truth: truthDrift, fellowship: fellowshipDrift,
      endurance: enduranceDrift, compromise: compromiseDrift,
    };
  }

  function addJournal(state, entry) {
    state.journal.push(Object.assign({ at: state.nodeIndex, t: Date.now() }, entry));
    if (state.journal.length > 200) state.journal.shift();
  }

  function focusSlotsFor(state) {
    const node = getNode(state);
    let slots = T.focusSlots;
    if (node.type === 'camp') slots += 1;
    if (state.meters.fellowship >= T.fellowshipBonusSlotAt) slots += 1;
    return slots;
  }

  /* ---------- persistence ---------- */
  function save(state) {
    try {
      const payload = {
        version: C.SAVE_VERSION,
        savedAt: Date.now(),
        nodeIndex: state.nodeIndex,
        meters: state.meters,
        slotsLeft: state.slotsLeft,
        storm: state.storm,
        runStatus: state.runStatus,
        endingId: state.endingId,
        speed: state.speed,
        muted: state.muted,
        journal: state.journal.slice(-120),
        stats: state.stats,
        startedAt: state.startedAt,
        elapsed: state.elapsed,
        visited: state.visited,
      };
      localStorage.setItem(C.SAVE_KEY, JSON.stringify(payload));
      return true;
    } catch (err) {
      return false;
    }
  }

  function load() {
    let raw;
    try { raw = localStorage.getItem(C.SAVE_KEY); } catch (err) { return null; }
    if (!raw) return null;
    let data;
    try { data = JSON.parse(raw); } catch (err) { return null; }
    if (!data || data.version !== C.SAVE_VERSION) return null;
    if (typeof data.nodeIndex !== 'number' || !data.meters) return null;

    const state = createInitialState();
    state.nodeIndex = clamp(data.nodeIndex, 0, C.PATH.length - 1);
    METER_KEYS.forEach(function (k) {
      const v = Number(data.meters[k]);
      state.meters[k] = Number.isFinite(v) ? clamp(v, 0, T.max[k]) : state.meters[k];
    });
    state.slotsLeft = Number.isFinite(data.slotsLeft) ? data.slotsLeft : state.slotsLeft;
    state.storm = data.storm || null;
    state.runStatus = data.runStatus === 'ended' ? 'ended' : 'playing';
    state.endingId = data.endingId || null;
    state.speed = data.speed === 2 ? 2 : 1;
    state.muted = !!data.muted;
    state.journal = Array.isArray(data.journal) ? data.journal : [];
    if (data.stats) Object.assign(state.stats, data.stats);
    state.startedAt = data.startedAt || Date.now();
    state.elapsed = data.elapsed || 0;
    state.visited = Array.isArray(data.visited) && data.visited.length ? data.visited : [state.nodeIndex];
    return state;
  }

  function hasSave() {
    try { return !!localStorage.getItem(C.SAVE_KEY); } catch (err) { return false; }
  }

  function clearSave() {
    try { localStorage.removeItem(C.SAVE_KEY); } catch (err) { /* ignore */ }
  }

  /* Composite score used by the reflection screen. */
  function score(state) {
    const m = state.meters;
    const w = T.scoreWeights;
    const raw = m.truth * w.truth + m.endurance * w.endurance + m.fellowship * w.fellowship +
      m.oil * w.oil + m.compromise * w.compromise;
    return Math.max(0, Math.round(raw));
  }

  function grade(state, endingId) {
    if (endingId !== 'gate') return endingId === 'stormStumble' ? 'C' : 'D';
    const s = score(state);
    if (s >= 620) return 'S';
    if (s >= 520) return 'A';
    if (s >= 430) return 'B';
    return 'C';
  }

  global.NP_STATE = {
    METER_KEYS: METER_KEYS,
    clamp: clamp,
    createInitialState: createInitialState,
    getNode: getNode,
    seasonFor: seasonFor,
    currentSeason: currentSeason,
    isDark: isDark,
    isStorm: isStorm,
    applyEffects: applyEffects,
    driftFor: driftFor,
    addJournal: addJournal,
    focusSlotsFor: focusSlotsFor,
    save: save,
    load: load,
    hasSave: hasSave,
    clearSave: clearSave,
    score: score,
    grade: grade,
  };
})(window);

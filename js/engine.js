/* engine.js — the rules. Turns state + player intent into state changes and events.
 * The UI subscribes to events; the engine never touches the DOM.
 */
(function (global) {
  'use strict';

  const C = global.NP_CONFIG;
  const S = global.NP_STATE;
  const T = C.TUNING;

  const EVENT_NAMES = ['change', 'popup', 'trial', 'encounter', 'end', 'notice', 'sfx', 'verse'];

  function createEngine() {
    let state = null;
    const listeners = {};
    let clockHold = false;   // set while a modal is open so reading is never punished
    let trialResolved = true;
    let encounterResolved = true;

    EVENT_NAMES.forEach(function (n) { listeners[n] = []; });

    function on(name, fn) {
      if (!listeners[name]) listeners[name] = [];
      listeners[name].push(fn);
      return function () { off(name, fn); };
    }
    function off(name, fn) {
      const arr = listeners[name];
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    }
    function emit(name, payload) {
      (listeners[name] || []).forEach(function (fn) {
        try { fn(payload); } catch (err) { console.error('[engine] listener error on ' + name, err); }
      });
    }

    function changed() { emit('change', state); }

    function popup(text, kind, amount) {
      emit('popup', { text: text, kind: kind || 'neutral', amount: amount || 0 });
    }

    /* ---------- lifecycle ---------- */
    function start(fresh) {
      state = fresh ? S.createInitialState() : (S.load() || S.createInitialState());
      trialResolved = !(S.getNode(state).trial);
      encounterResolved = !(S.getNode(state).encounter);
      if (state.runStatus === 'playing') {
        state.slotsLeft = Math.max(state.slotsLeft, 0);
      }
      announceNode(true);
      changed();
      return state;
    }

    function reset() {
      S.clearSave();
      state = S.createInitialState();
      trialResolved = !(S.getNode(state).trial);
      encounterResolved = !(S.getNode(state).encounter);
      announceNode(true);
      changed();
      return state;
    }

    function announceNode(isArrival) {
      const node = S.getNode(state);
      const season = S.currentSeason(state);
      emit('verse', { season: season, node: node });
      if (isArrival) {
        S.addJournal(state, {
          kind: 'milestone',
          title: node.title,
          body: node.text,
          ref: node.ref,
          season: season.name,
        });
      }
      if (node.storm && !state.storm) {
        state.storm = {
          name: node.storm.name,
          nodes: node.storm.nodes,
          drain: node.storm.drain,
          remaining: node.storm.nodes,
        };
        emit('notice', { kind: 'storm', title: node.storm.name, body: 'Darkness gathers. Oil burns faster now.' });
        emit('sfx', 'storm');
      }
      if (node.type === 'midnight') emit('sfx', 'midnight');
      // Offer the node's decision after arrival.
      setTimeout(function () {
        if (node.trial && !trialResolved) emit('trial', { key: node.trial, trial: C.TRIALS[node.trial] });
        else if (node.encounter && !encounterResolved) emit('encounter', { key: node.encounter, encounter: C.ENCOUNTERS[node.encounter] });
      }, 260);
    }

    /* ---------- helpers ---------- */
    function requirePlaying() { return state && state.runStatus === 'playing'; }

    function checkFailures(context) {
      if (!requirePlaying()) return true;
      const m = state.meters;
      if (m.compromise >= T.lukewarmAt) { endRun('lukewarm'); return true; }
      const inDanger = state.storm || S.currentSeason(state).id === 'midnight';
      if (m.oil <= 0) { endRun(inDanger ? 'stormStumble' : 'oilDry'); return true; }
      if (context === 'travel' && inDanger && m.oil <= T.stumbleOil) {
        endRun('stormStumble');
        return true;
      }
      return false;
    }

    function endRun(endingId) {
      if (!state || state.runStatus === 'ended') return;
      state.runStatus = 'ended';
      state.endingId = endingId;
      state.storm = null;
      S.addJournal(state, { kind: 'ending', title: 'Run ended', body: endingId });
      S.save(state);
      emit('sfx', endingId === 'gate' ? 'victory' : 'end');
      emit('end', { ending: C.ENDINGS[endingId], endingId: endingId, state: state });
      changed();
    }

    function applyAndReport(effects, popupText, journalEntry) {
      const delta = S.applyEffects(state, effects);
      Object.keys(delta).forEach(function (k) {
        popup(labelFor(k, delta[k]), delta[k] > 0 ? 'good' : 'bad', delta[k]);
      });
      if (popupText) popup(popupText, 'flag', 0);
      if (journalEntry) S.addJournal(state, journalEntry);
      changed();
      return delta;
    }

    const METER_LABEL = { oil: 'Lamp Oil', truth: 'Truth', endurance: 'Endurance', fellowship: 'Fellowship', compromise: 'Compromise' };
    function labelFor(key, amount) {
      return (amount > 0 ? '+' : '') + Math.round(amount) + ' ' + METER_LABEL[key];
    }

    /* ---------- focus actions ---------- */
    function canSpend(actionId) {
      if (!requirePlaying()) return false;
      const node = S.getNode(state);
      const allowed = C.NODE_ACTIONS[node.type] || [];
      if (allowed.indexOf(actionId) === -1) return false;
      return state.slotsLeft >= (C.ACTIONS[actionId] ? C.ACTIONS[actionId].cost : 1);
    }

    function spendFocus(actionId) {
      if (!canSpend(actionId)) return false;
      const action = C.ACTIONS[actionId];
      state.slotsLeft -= action.cost;
      const statKey = { secretPlace: 'prayers', scripture: 'studies', fasting: 'fasts', fellowship: 'fellowships', rest: 'rests', testTeaching: 'tests' }[actionId];
      if (statKey) state.stats[statKey] += 1;

      applyAndReport(action.effects, null, {
        kind: 'practice', title: action.name, body: action.verse, ref: action.verse.split(' \u2014 ')[0],
      });
      emit('sfx', actionId === 'secretPlace' ? 'pray' : actionId === 'scripture' ? 'read' : 'tap');
      if (actionId === 'fellowship' && state.meters.fellowship >= T.fellowshipBonusSlotAt) {
        const next = S.focusSlotsFor(state);
        if (state.slotsLeft < next && state.slotsLeft === next - 1) {
          popup('Fellowship gift: +1 focus', 'good', 0);
        }
      }
      checkFailures('action');
      return true;
    }

    /* ---------- trials ---------- */
    /* Discernment scales what a decision is actually worth to you. With a dim
     * lamp you cannot properly weigh what you are accepting: insight lands
     * weakly, and what you wave through costs more than you expected. */
    function discernmentScale() {
      const t = state.meters.truth / T.max.truth;
      return Math.max(T.discernMin, Math.min(1, 0.25 + t * 0.95));
    }

    function weightEffects(effects, disc) {
      const out = {};
      Object.keys(effects || {}).forEach(function (k) {
        const v = effects[k];
        if (k === 'compromise') {
          // Compromise is always fully felt, and harder to resist when blind.
          out[k] = v > 0 ? v * (2 - disc) : v;
        } else {
          out[k] = v > 0 ? v * disc : v * (2 - disc);
        }
      });
      return out;
    }

    function chooseTrialOption(key, index) {
      const trial = C.TRIALS[key];
      if (!trial || !requirePlaying()) return null;
      const opt = trial.options[index];
      if (!opt) return null;

      const disc = discernmentScale();
      const weighted = weightEffects(opt.effects, disc);
      const dim = disc < T.discernDimBelow;

      const delta = applyAndReport(weighted, opt.popup, {
        kind: 'trial', title: trial.title, body: opt.label, ref: opt.insight.split(' \u2014 ')[0],
        choice: opt.label, good: !!opt.good, insight: opt.insight,
      });

      if (dim) popup('Your discernment is dim \u2014 you could not weigh this fully', 'bad', 0);

      if (opt.good) {
        state.stats.trialsRight += 1;
        if (opt.effects && opt.effects.compromise < 0) state.stats.compromiseAvoided += 1;
        emit('sfx', 'correct');
      } else {
        state.stats.trialsWrong += 1;
        emit('sfx', 'wrong');
      }
      trialResolved = true;
      checkFailures('trial');
      changed();
      return { option: opt, delta: delta, dim: dim };
    }

    /* ---------- encounters ---------- */
    function chooseEncounterOption(key, index) {
      const enc = C.ENCOUNTERS[key];
      if (!enc || !requirePlaying()) return null;
      const opt = enc.options[index];
      if (!opt) return null;
      const cost = opt.cost || 0;
      if (cost > state.slotsLeft) {
        popup('Not enough focus', 'bad', 0);
        return null;
      }
      state.slotsLeft -= cost;
      const helped = (opt.effects.fellowship || 0) > 0;
      if (helped) state.stats.pilgrimsHelped += 1; else state.stats.pilgrimsPassed += 1;

      const delta = applyAndReport(opt.effects, opt.popup, {
        kind: 'encounter', title: enc.name, body: opt.label, ref: opt.insight.split(' \u2014 ')[0],
        choice: opt.label, good: helped, insight: opt.insight,
      });
      emit('sfx', helped ? 'correct' : 'wrong');
      encounterResolved = true;
      checkFailures('encounter');
      changed();
      return { option: opt, delta: delta };
    }

    /* ---------- travel ---------- */
    function canTravel() {
      if (!requirePlaying()) return false;
      return trialResolved && encounterResolved;
    }

    function travel() {
      if (!canTravel()) return false;
      if (state.nodeIndex >= C.PATH.length - 1) return false;

      // The road itself costs: devotion cools, roots loosen, the body tires.
      const drift = S.driftFor(state);
      S.applyEffects(state, drift);
      state.stats.stepsTaken += 1;
      state.nodeIndex += 1;
      if (state.visited.indexOf(state.nodeIndex) === -1) state.visited.push(state.nodeIndex);

      if (state.storm) {
        state.storm.remaining -= 1;
        if (state.storm.remaining <= 0) {
          popup('The storm passes', 'good', 0);
          S.addJournal(state, { kind: 'storm', title: 'Storm survived', body: state.storm.name });
          state.stats.stormsSurvived += 1;
          state.storm = null;
          emit('sfx', 'calm');
        }
      }

      if (checkFailures('travel')) return true;

      state.slotsLeft = S.focusSlotsFor(state);
      const node = S.getNode(state);
      trialResolved = !(node.trial);
      encounterResolved = !(node.encounter);

      if (node.type === 'gate') {
        S.addJournal(state, { kind: 'milestone', title: node.title, body: node.text, ref: node.ref });
        endRun('gate');
        return true;
      }

      announceNode(true);
      changed();
      return true;
    }

    /* ---------- real-time devotion clock ---------- */
    function tick(dtSeconds) {
      if (!requirePlaying() || state.paused || clockHold) return;
      const season = S.currentSeason(state);
      const m = state.meters;
      const pace = Math.max(season.drain, state.storm ? state.storm.drain : 0);
      const relief = 1 - (m.fellowship * T.fellowshipDrainRelief) - (m.endurance * T.enduranceDrainRelief);
      const darkPenalty = (state.storm || season.id === 'midnight')
        ? 1 + (1 - m.truth / T.max.truth) * T.darkTruthOilPenalty
        : 1;
      const rate = T.oilDrainPerSecond * pace * darkPenalty * (0.55 + 0.9 * m.oil / T.max.oil) *
        Math.max(0.5, relief + m.compromise * T.compromiseDrainFactor);
      state.elapsed += dtSeconds;
      m.oil = S.clamp(m.oil - rate * dtSeconds * state.speed, 0, T.max.oil);
      if (m.oil <= 0) { checkFailures('tick'); changed(); }
    }

    /* ---------- controls ---------- */
    function setSpeed(speed) { if (state) { state.speed = speed === 2 ? 2 : 1; changed(); } }
    function togglePause() { if (state) { state.paused = !state.paused; changed(); } return state && state.paused; }
    function toggleMute() { if (state) { state.muted = !state.muted; changed(); } return state && state.muted; }
    function holdClock(v) { clockHold = !!v; }
    function setPaused(v) { if (state) { state.paused = !!v; changed(); } }
    function saveNow() { return state ? S.save(state) : false; }

    function focusLeft() { return state ? state.slotsLeft : 0; }
    function node() { return state ? S.getNode(state) : null; }
    function season() { return state ? S.currentSeason(state) : C.SEASONS[0]; }

    /* Re-offer a decision the player dismissed without answering, so a closed
     * modal can never soft-lock the road. */
    function reofferPending() {
      if (!requirePlaying()) return false;
      const n = S.getNode(state);
      if (n.trial && !trialResolved) { emit('trial', { key: n.trial, trial: C.TRIALS[n.trial] }); return true; }
      if (n.encounter && !encounterResolved) { emit('encounter', { key: n.encounter, encounter: C.ENCOUNTERS[n.encounter] }); return true; }
      return false;
    }

    function stateRef() { return state; }
    function isTrialPending() { return !trialResolved; }
    function isEncounterPending() { return !encounterResolved; }
    function isPlaying() { return !!state && state.runStatus === 'playing'; }

    return {
      on: on, off: off,
      start: start, reset: reset,
      spendFocus: spendFocus, canSpend: canSpend,
      chooseTrialOption: chooseTrialOption,
      chooseEncounterOption: chooseEncounterOption,
      travel: travel, canTravel: canTravel,
      tick: tick,
      setSpeed: setSpeed, togglePause: togglePause, toggleMute: toggleMute,
      holdClock: holdClock, setPaused: setPaused, saveNow: saveNow,
      focusLeft: focusLeft, node: node, season: season,
      stateRef: stateRef,
      isTrialPending: isTrialPending, isEncounterPending: isEncounterPending,
      isPlaying: isPlaying, reofferPending: reofferPending,
      endRun: endRun,
    };
  }

  global.NP_ENGINE = { createEngine: createEngine };
})(window);

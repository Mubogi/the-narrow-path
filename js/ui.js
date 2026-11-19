/* ui.js — DOM layer. Renders HUD, dock, modals, journal, title and reflection screens.
 * Talks to the engine through a small, explicit API.
 */
(function (global) {
  'use strict';

  const C = global.NP_CONFIG;
  const S = global.NP_STATE;
  const T = C.TUNING;

  const ICONS = {
    prayer: '<path d="M12 3v7M9 6.5h6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M6 21c0-3.3 2.7-6 6-6s6 2.7 6 6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M19 18v3H6.5A2.5 2.5 0 0 1 4 18.5" stroke="currentColor" stroke-width="1.6"/>',
    fast: '<path d="M12 3c2.2 2.6 4 5.1 4 7.8A4 4 0 0 1 8 10.8C8 8.1 9.8 5.6 12 3Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 14v7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    people: '<circle cx="9" cy="8" r="3" stroke="currentColor" stroke-width="1.6"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M16 5.5a3 3 0 0 1 0 5.8M17.5 14.4A5 5 0 0 1 21 19" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    scales: '<path d="M12 3v18M5 7h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M5 7 2.5 13h5L5 7ZM19 7l-2.5 6h5L19 7Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    rest: '<path d="M4 15h16M6 15V9a2 2 0 0 1 2-2h1.5v8M10 15V9h4a4 4 0 0 1 0 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  };

  const METER_META = {
    oil: { label: 'Lamp Oil', id: 'Oil', cls: 'is-low' },
    truth: { label: 'Truth', id: 'Truth' },
    endurance: { label: 'Endurance', id: 'Endurance' },
    fellowship: { label: 'Fellowship', id: 'Fellowship' },
    compromise: { label: 'Compromise', id: 'Compromise' },
  };

  function createUI(engine) {
    const $ = function (id) { return document.getElementById(id); };
    const el = {
      seasonName: $('seasonName'), seasonDot: $('seasonDot'), milestoneLabel: $('milestoneLabel'),
      nodeType: $('nodeType'), nodeTitle: $('nodeTitle'), nodeText: $('nodeText'), nodeRef: $('nodeRef'),
      actionGrid: $('actionGrid'), focusPips: $('focusPips'), focusBox: $('focusBox'),
      btnTravel: $('btnTravel'), travelLabel: $('travelLabel'), travelSub: $('travelSub'),
      stormBadge: $('stormBadge'), stormText: $('stormText'),
      popups: $('popups'), verseText: $('verseText'),
      modalRoot: $('modalRoot'), modal: $('modal'), modalBody: $('modalBody'), modalClose: $('modalClose'), modalBackdrop: $('modalBackdrop'),
      titleScreen: $('titleScreen'), btnStart: $('btnStart'), btnContinue: $('btnContinue'),
      btnPause: $('btnPause'), btnSpeed: $('btnSpeed'), btnJournal: $('btnJournal'),
      btnHelp: $('btnHelp'), btnMute: $('btnMute'), btnSave: $('btnSave'), btnRestart: $('btnRestart'),
      hud: $('hud'), meters: $('meters'), dock: $('dock'),
    };

    let modalOpen = false;
    let modalKind = null;
    let onModalCloseCb = null;
    let pendingOptions = null;   // { list, onPick, keys }
    let lastMeterValues = {};
    let verseTimer = null;

    /* ---------- HUD ---------- */
    function meterNode(key) { return document.querySelector('.meter[data-meter="' + key + '"]'); }

    function updateMeters(state, allowBump) {
      S.METER_KEYS.forEach(function (key) {
        const val = Math.round(state.meters[key]);
        const fill = $('fill' + METER_META[key].id);
        const out = $('val' + METER_META[key].id);
        if (fill) fill.style.width = Math.max(0, Math.min(100, val)) + '%';
        if (out) out.textContent = val;
        const box = meterNode(key);
        if (box) {
          if (key === 'oil') box.classList.toggle('is-low', val <= T.lowOilWarning);
          if (key === 'compromise') box.classList.toggle('is-danger', val >= 75);
        }
        if (allowBump && lastMeterValues[key] !== undefined && Math.abs(lastMeterValues[key] - val) >= 1) {
          if (box) {
            box.classList.remove('bump');
            void box.offsetWidth;
            box.classList.add('bump');
          }
        }
        lastMeterValues[key] = val;
      });
    }

    /* Cheap per-frame refresh for meters that drift in real time. */
    function updateLive(state) {
      if (!state) return;
      const oil = Math.round(state.meters.oil);
      const fill = $('fillOil');
      const out = $('valOil');
      if (fill) fill.style.width = Math.max(0, Math.min(100, oil)) + '%';
      if (out && out.textContent !== String(oil)) out.textContent = oil;
      const box = meterNode('oil');
      if (box) box.classList.toggle('is-low', oil <= T.lowOilWarning);
      lastMeterValues.oil = oil;
    }

    function updateHeader(state) {
      const season = S.currentSeason(state);
      el.seasonName.textContent = season.name;
      el.seasonDot.style.background = season.id === 'midnight' ? '#8fb6ff' : season.id === 'pressure' ? '#ff9a7a' : '#ffd98a';
      el.milestoneLabel.textContent = 'Milestone ' + (state.nodeIndex + 1) + ' / ' + C.PATH.length;
    }

    function updateFocus(state) {
      const max = Math.max(S.focusSlotsFor(state), state.slotsLeft, T.focusSlots);
      const html = [];
      for (let i = 0; i < max; i++) {
        html.push('<span class="pip' + (i < state.slotsLeft ? ' on' : '') + '"></span>');
      }
      el.focusPips.innerHTML = html.join('');
      el.focusBox.title = state.slotsLeft + ' of ' + max + ' focus remaining at this milestone';
    }

    /* ---------- Dock ---------- */
    const TYPE_LABEL = {
      start: 'The Gate', path: 'Open Road', altar: 'Prayer Altar', camp: 'Fellowship Camp',
      crossroads: 'Crossroads', storm: 'Storm', midnight: 'Midnight Watch', gate: 'Journey\u2019s End',
    };

    function actionHint(action) {
      const parts = [];
      ['oil', 'truth', 'endurance', 'fellowship', 'compromise'].forEach(function (k) {
        const v = action.effects[k];
        if (!v) return;
        const nice = v > 0 ? '+' + v : String(v);
        parts.push(nice + ' ' + METER_META[k].label);
      });
      return parts.join(' \u00b7 ');
    }

    function renderDock(state) {
      const node = S.getNode(state);
      el.nodeType.textContent = TYPE_LABEL[node.type] || 'Road';
      el.nodeTitle.textContent = node.title;
      el.nodeText.textContent = node.text;
      el.nodeRef.textContent = node.ref;

      const allowed = C.NODE_ACTIONS[node.type] || [];
      const playing = state.runStatus === 'playing';
      el.actionGrid.innerHTML = allowed.map(function (id) {
        const a = C.ACTIONS[id];
        const disabled = !playing || state.slotsLeft < a.cost;
        return '<button class="action" data-action="' + id + '"' + (disabled ? ' disabled' : '') + '>' +
          '<span class="action-cost">' + a.cost + ' focus</span>' +
          '<span class="action-name">' + escapeHtml(a.name) + '</span>' +
          '<span class="action-hint">' + escapeHtml(actionHint(a)) + '</span>' +
          '</button>';
      }).join('');

      const blocked = !engine.canTravel();
      el.btnTravel.disabled = blocked || !playing;
      const next = C.NODE_BY_ID[state.nodeIndex + 1];
      if (state.runStatus === 'ended') {
        el.travelLabel.textContent = 'Journey ended';
        el.travelSub.textContent = 'see reflection';
      } else if (state.nodeIndex >= C.PATH.length - 1) {
        el.travelLabel.textContent = 'Enter the gate';
        el.travelSub.textContent = 'finish';
      } else {
        el.travelLabel.textContent = state.storm ? 'Press on through the storm' : 'Walk on';
        el.travelSub.textContent = next ? next.title.toLowerCase() : 'next milestone';
      }

      if (state.storm) {
        el.stormBadge.hidden = false;
        el.stormText.textContent = state.storm.name + ' \u00b7 ' + Math.max(0, state.storm.remaining) + ' to go';
      } else if (S.currentSeason(state).id === 'midnight') {
        el.stormBadge.hidden = false;
        el.stormText.textContent = 'Midnight Watch \u00b7 oil burns fast';
      } else {
        el.stormBadge.hidden = true;
      }
      updateFocus(state);
    }

    /* ---------- Popups ---------- */
    function popup(text, kind) {
      const div = document.createElement('div');
      div.className = 'popup ' + (kind || 'neutral');
      div.textContent = text;
      const jitter = (Math.random() - 0.5) * 120;
      div.style.left = 'calc(50% + ' + jitter + 'px)';
      div.style.top = (44 + Math.random() * 8) + '%';
      el.popups.appendChild(div);
      setTimeout(function () { div.remove(); }, 1600);
    }

    /* ---------- Verse ticker ---------- */
    function setVerse(text) {
      el.verseText.style.opacity = '0';
      clearTimeout(verseTimer);
      verseTimer = setTimeout(function () {
        el.verseText.textContent = text;
        el.verseText.style.opacity = '1';
      }, 220);
    }

    /* ---------- Modal plumbing ---------- */
    function openModal(html, kind, onClose) {
      el.modalBody.innerHTML = html;
      el.modalRoot.hidden = false;
      modalOpen = true;
      modalKind = kind || 'generic';
      onModalCloseCb = onClose || null;
      el.modal.scrollTop = 0;
      engine.holdClock(true);
      const first = el.modalBody.querySelector('button:not(:disabled)');
      if (first) first.focus({ preventScroll: true });
    }

    function closeModal(silent) {
      if (!modalOpen) return;
      el.modalRoot.hidden = true;
      el.modalBody.innerHTML = '';
      modalOpen = false;
      modalKind = null;
      pendingOptions = null;
      engine.holdClock(false);
      const cb = onModalCloseCb;
      onModalCloseCb = null;
      if (cb && !silent) cb();
    }

    function isModalOpen() { return modalOpen; }
    function getModalKind() { return modalKind; }

    function escapeHtml(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    function deltaChips(delta) {
      return Object.keys(delta).map(function (k) {
        const v = delta[k];
        if (!v) return '';
        return '<span class="delta ' + (v > 0 ? 'pos' : 'neg') + '">' + (v > 0 ? '+' : '') + v + ' ' + METER_META[k].label + '</span>';
      }).join('');
    }

    /* ---------- Trials ---------- */
    function showTrial(key, trial, state) {
      const showHints = state.meters.truth >= T.hintTruthThreshold;
      const opts = trial.options.map(function (o, i) {
        let hint = '';
        if (showHints) {
          hint = o.good
            ? '<span class="opt-hint">\u2713 Aligned with Scripture</span>'
            : '<span class="opt-hint warn">\u26a0 Drifts from the Word</span>';
        }
        return '<button class="opt" data-index="' + i + '">' +
          '<span class="opt-key">' + (i + 1) + '</span>' +
          '<span class="opt-label">' + escapeHtml(o.label) + '</span>' +
          '<span class="opt-detail">' + escapeHtml(o.detail) + '</span>' +
          hint +
          '</button>';
      }).join('');

      const html =
        '<p class="trial-eyebrow">Discernment Trial</p>' +
        '<h2 class="trial-title" id="modalTitle">' + escapeHtml(trial.title) + '</h2>' +
        '<p class="trial-ref">' + escapeHtml(trial.ref) + '</p>' +
        '<p class="trial-scene">' + escapeHtml(trial.scene) + '</p>' +
        (showHints ? '<p class="opt-hint" style="margin-top:14px">Truth ' + Math.round(state.meters.truth) + ' \u2014 discernment reveals the shape of each answer</p>' : '') +
        '<div class="opt-list">' + opts + '</div>';

      openModal(html, 'trial');
      pendingOptions = { keys: trial.options.map(function (_, i) { return String(i + 1); }) };

      el.modalBody.querySelectorAll('.opt').forEach(function (btn) {
        btn.addEventListener('click', function () {
          resolveTrial(key, trial, parseInt(btn.dataset.index, 10), showHints);
        });
      });
    }

    function resolveTrial(key, trial, index, showHints) {
      const res = engine.chooseTrialOption(key, index);
      if (!res) return;
      const opt = res.option;
      el.modalBody.querySelectorAll('.opt').forEach(function (b) {
        const idx = parseInt(b.dataset.index, 10);
        b.disabled = true;
        if (idx === index) b.classList.add('is-picked'); else b.classList.add('is-dim');
        const hint = b.querySelector('.opt-hint');
        if (hint && showHints) {
          const isGood = trial.options[idx].good;
          hint.textContent = isGood ? '\u2713 Aligned with Scripture' : '\u26a0 Drifts from the Word';
        }
      });

      const block = document.createElement('div');
      block.className = 'result-block';
      block.innerHTML =
        '<div class="result-verdict ' + (opt.good ? 'good' : 'bad') + '">' +
        '<span class="seal">' + (opt.good ? '\u2713' : '\u2715') + '</span>' +
        (opt.good ? 'You stood firm' : 'You were carried off course') +
        '</div>' +
        '<p class="result-insight">' + escapeHtml(opt.insight) + '</p>' +
        '<div class="result-deltas">' + deltaChips(res.delta) + '</div>' +
        '<div class="modal-actions"><button class="btn-primary" data-close="1">Continue<span class="btn-sub">return to the road</span></button></div>';
      // The choice may itself have ended the run, in which case the end screen
      // has already replaced this modal's contents.
      if (!engine.isPlaying()) return;
      el.modalBody.appendChild(block);
      block.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      block.querySelector('[data-close]').addEventListener('click', function () { closeModal(); });
      pendingOptions = null;
    }

    /* ---------- Encounters ---------- */
    function showEncounter(key, enc, state) {
      const opts = enc.options.map(function (o, i) {
        const cost = o.cost ? '<span class="action-cost">' + o.cost + ' focus</span>' : '<span class="action-cost">free</span>';
        return '<button class="opt" data-index="' + i + '">' +
          '<span class="opt-key">' + (i + 1) + '</span>' +
          cost +
          '<span class="opt-label">' + escapeHtml(o.label) + '</span>' +
          '</button>';
      }).join('');

      const html =
        '<p class="trial-eyebrow">Fellow Pilgrim</p>' +
        '<h2 class="trial-title" id="modalTitle">' + escapeHtml(enc.name) + '</h2>' +
        '<p class="trial-scene">' + escapeHtml(enc.text) + '</p>' +
        '<p class="node-ref" style="margin-top:12px">Focus remaining: ' + state.slotsLeft + '</p>' +
        '<div class="opt-list">' + opts + '</div>';

      openModal(html, 'encounter');
      pendingOptions = { keys: enc.options.map(function (_, i) { return String(i + 1); }) };

      el.modalBody.querySelectorAll('.opt').forEach(function (btn) {
        btn.addEventListener('click', function () {
          resolveEncounter(key, enc, parseInt(btn.dataset.index, 10));
        });
      });
    }

    function resolveEncounter(key, enc, index) {
      const res = engine.chooseEncounterOption(key, index);
      if (!res) {
        popup('Not enough focus for that', 'bad');
        return;
      }
      const opt = res.option;
      el.modalBody.querySelectorAll('.opt').forEach(function (b) {
        b.disabled = true;
        b.classList.add(parseInt(b.dataset.index, 10) === index ? 'is-picked' : 'is-dim');
      });
      const helped = (opt.effects.fellowship || 0) > 0;
      const block = document.createElement('div');
      block.className = 'result-block';
      block.innerHTML =
        '<div class="result-verdict ' + (helped ? 'good' : 'bad') + '">' +
        '<span class="seal">' + (helped ? '\u2713' : '\u2715') + '</span>' +
        (helped ? 'You carried them a little way' : 'You passed by') +
        '</div>' +
        '<p class="result-insight">' + escapeHtml(opt.insight) + '</p>' +
        '<div class="result-deltas">' + deltaChips(res.delta) + '</div>' +
        '<div class="modal-actions"><button class="btn-primary" data-close="1">Walk on<span class="btn-sub">together</span></button></div>';
      if (!engine.isPlaying()) return;
      el.modalBody.appendChild(block);
      block.querySelector('[data-close]').addEventListener('click', function () { closeModal(); });
      pendingOptions = null;
    }

    /* ---------- Journal ---------- */
    function showJournal(state) {
      const entries = state.journal.slice().reverse();
      const KIND_LABEL = {
        milestone: 'Milestone', trial: 'Trial', encounter: 'Pilgrim', practice: 'Practice',
        storm: 'Storm', ending: 'Ending',
      };
      const list = entries.length ? entries.map(function (e) {
        let flag = '';
        if (e.kind === 'trial' || e.kind === 'encounter') {
          flag = e.good ? '<span class="journal-good">Stood firm</span>' : '<span class="journal-bad">Swayed</span>';
        }
        return '<div class="journal-entry kind-' + escapeHtml(e.kind) + '">' +
          '<div class="journal-at">#' + (e.at + 1) + '<br>' + escapeHtml(KIND_LABEL[e.kind] || '') + '</div>' +
          '<div><div class="journal-title">' + escapeHtml(e.title) + ' ' + flag + '</div>' +
          (e.choice ? '<div class="journal-body">You chose: ' + escapeHtml(e.choice) + '</div>' : '') +
          (e.body && e.body !== e.choice ? '<div class="journal-body">' + escapeHtml(e.body) + '</div>' : '') +
          (e.ref ? '<div class="journal-ref">' + escapeHtml(e.ref) + '</div>' : '') +
          '</div></div>';
      }).join('') : '<p class="empty-note">Your journal is still blank. Every choice you make will be written here.</p>';

      const html =
        '<p class="trial-eyebrow">Pilgrim Journal</p>' +
        '<h2 class="trial-title" id="modalTitle">What you did on the road</h2>' +
        '<p class="trial-ref">Milestone ' + (state.nodeIndex + 1) + ' of ' + C.PATH.length + ' \u00b7 ' + escapeHtml(S.currentSeason(state).name) + '</p>' +
        '<div class="journal-list">' + list + '</div>';

      openModal(html, 'journal');
    }

    function showHelp() {
      const html =
        '<p class="trial-eyebrow">Guide</p>' +
        '<h2 class="trial-title" id="modalTitle">' + escapeHtml(C.HELP.title) + '</h2>' +
        C.HELP.sections.map(function (s) {
          return '<div class="result-block" style="margin-top:12px"><div class="result-verdict" style="color:var(--gold)">' +
            escapeHtml(s.h) + '</div><p class="result-insight">' + escapeHtml(s.p) + '</p></div>';
        }).join('');
      openModal(html, 'help');
    }

    function showPause(state) {
      const html =
        '<p class="trial-eyebrow">Paused</p>' +
        '<h2 class="trial-title" id="modalTitle">The road waits</h2>' +
        '<p class="trial-scene">Even a pilgrim has to stop and breathe. Your oil is not burning while you rest here.</p>' +
        '<div class="result-block"><p class="result-insight">Milestone ' + (state.nodeIndex + 1) + ' \u00b7 ' + escapeHtml(S.currentSeason(state).name) +
        ' \u00b7 Focus ' + state.slotsLeft + '</p>' +
        '<div class="result-deltas">' +
        S.METER_KEYS.map(function (k) {
          return '<span class="delta ' + (k === 'compromise' ? 'neg' : 'pos') + '">' + Math.round(state.meters[k]) + ' ' + METER_META[k].label + '</span>';
        }).join('') + '</div></div>' +
        '<div class="modal-actions"><button class="btn-primary" data-resume="1">Resume<span class="btn-sub">walk on</span></button></div>';
      openModal(html, 'pause', function () { engine.setPaused(false); syncPauseButton(); });
      el.modalBody.querySelector('[data-resume]').addEventListener('click', function () { closeModal(); });
    }

    /* ---------- End screen ---------- */
    function showEnd(payload) {
      const state = payload.state;
      const ending = payload.ending;
      const grade = S.grade(state, payload.endingId);
      const sc = S.score(state);

      const helped = [];
      if (state.stats.trialsRight >= 4) helped.push('<b>You tested what you heard.</b> ' + state.stats.trialsRight + ' times you weighed a voice against Scripture instead of against your mood.');
      if (state.stats.prayers >= 5) helped.push('<b>You kept returning to the secret place.</b> ' + state.stats.prayers + ' times you prayed when no one was watching.');
      if (state.stats.studies >= 4) helped.push('<b>You stored the Word.</b> ' + state.stats.studies + ' times you meditated on Scripture \u2014 that is what lit the dark mile.');
      if (state.stats.fellowships >= 3 || state.stats.pilgrimsHelped >= 2) helped.push('<b>You did not walk alone.</b> Fellowship and fellow pilgrims carried courage back to you.');
      if (state.stats.fasts >= 2) helped.push('<b>You chose hunger over hurry.</b> Fasting built endurance the road could not take from you.');
      if (state.stats.compromiseAvoided >= 3) helped.push('<b>You refused the easy trade.</b> ' + state.stats.compromiseAvoided + ' times compromise was offered and you named its price.');
      if (state.meters.compromise >= 55) helped.push('<b>Where it slipped:</b> compromise was left to accumulate, and it dimmed the lamp before the storm tested it.');
      if (state.stats.trialsWrong >= 3) helped.push('<b>Where it slipped:</b> ' + state.stats.trialsWrong + ' voices were accepted before they were tested.');
      if (state.stats.pilgrimsPassed >= 2) helped.push('<b>Where it slipped:</b> you passed by pilgrims who needed a listener.');
      if (!helped.length) helped.push('The road was quiet this time. Play again and try a different rhythm of prayer and rest.');

      const qs = C.REFLECTION_QUESTIONS.slice(0, 3);
      const journalHighlights = state.journal.filter(function (e) { return e.kind === 'trial'; }).slice(-4).reverse();

      const html =
        '<p class="end-tone ' + escapeHtml(ending.tone) + '">' + (ending.tone === 'victory' ? 'Journey complete' : 'Run ended') + '</p>' +
        '<h2 class="end-title" id="modalTitle">' + escapeHtml(ending.title) + '</h2>' +
        '<p class="end-verse">' + escapeHtml(ending.verse) + '</p>' +
        '<p class="end-body">' + escapeHtml(ending.body) + '</p>' +
        '<div class="end-grade"><span class="letter">' + grade + '</span><div class="meta">Pilgrim grade<br>' + sc + ' pts \u00b7 ' + (state.nodeIndex + 1) + '/' + C.PATH.length + ' milestones</div></div>' +
        '<div class="end-grid">' +
        '<div class="end-stat"><div class="k">Lamp Oil kept</div><div class="v">' + Math.round(state.meters.oil) + '</div></div>' +
        '<div class="end-stat"><div class="k">Truth</div><div class="v">' + Math.round(state.meters.truth) + '</div></div>' +
        '<div class="end-stat"><div class="k">Steadfastness</div><div class="v">' + Math.round(state.meters.endurance) + '</div></div>' +
        '<div class="end-stat"><div class="k">Fellowship</div><div class="v">' + Math.round(state.meters.fellowship) + '</div></div>' +
        '<div class="end-stat"><div class="k">Compromise</div><div class="v">' + Math.round(state.meters.compromise) + '</div></div>' +
        '<div class="end-stat"><div class="k">Pilgrims helped</div><div class="v">' + state.stats.pilgrimsHelped + '</div></div>' +
        '</div>' +
        '<div class="end-section"><h3>What helped you stand firm</h3><ul>' + helped.map(function (h) { return '<li>' + h + '</li>'; }).join('') + '</ul></div>' +
        (journalHighlights.length ? '<div class="end-section"><h3>Moments that decided the run</h3><ul>' + journalHighlights.map(function (e) {
          return '<li><b>' + escapeHtml(e.title) + '</b> \u2014 ' + escapeHtml(e.choice || '') + '</li>';
        }).join('') + '</ul></div>' : '') +
        '<div class="end-section"><h3>Group discussion</h3><ol class="q-list">' + qs.map(function (q) { return '<li>' + escapeHtml(q) + '</li>'; }).join('') + '</ol></div>' +
        '<div class="end-actions">' +
        '<button class="btn-primary" data-again="1">Walk again<span class="btn-sub">a new pilgrimage</span></button>' +
        '<button class="btn-ghost" data-journal="1">Open the journal</button>' +
        '<button class="btn-ghost" data-print="1">Print discussion sheet</button>' +
        '</div>';

      openModal(html, 'end');
      el.modalBody.querySelector('[data-again]').addEventListener('click', function () {
        closeModal(true);
        engine.reset();
        renderAll(engine.stateRef());
      });
      el.modalBody.querySelector('[data-journal]').addEventListener('click', function () { showJournal(engine.stateRef()); });
      el.modalBody.querySelector('[data-print]').addEventListener('click', function () { printSheet(engine.stateRef(), ending, grade, helped, qs); });
    }

    function printSheet(state, ending, grade, helped, qs) {
      const w = window.open('', '_blank');
      if (!w) { popup('Allow pop-ups to print the sheet', 'bad'); return; }
      const plain = function (s) { return escapeHtml(String(s).replace(/<[^>]+>/g, '')); };
      w.document.write(
        '<!DOCTYPE html><html><head><meta charset="utf-8"><title>The Narrow Path \u2014 Group Reflection</title>' +
        '<style>body{font-family:Georgia,serif;max-width:720px;margin:40px auto;padding:0 24px;color:#1a1a1a;line-height:1.6}' +
        'h1{font-size:26px;margin:0 0 4px}h2{font-size:15px;text-transform:uppercase;letter-spacing:.12em;color:#8a6a2a;margin:26px 0 8px}' +
        '.v{font-style:italic;color:#444}li{margin-bottom:9px}ol{padding-left:22px}.meta{color:#666;font-size:13px}</style></head><body>' +
        '<h1>The Narrow Path: Stand Firm in the Storm</h1>' +
        '<p class="meta">Group reflection sheet \u00b7 ' + new Date().toLocaleDateString() + '</p>' +
        '<h2>Outcome</h2><p><strong>' + plain(ending.title) + '</strong> \u00b7 grade ' + grade + '</p>' +
        '<p class="v">' + plain(ending.verse) + '</p><p>' + plain(ending.body) + '</p>' +
        '<h2>What helped this pilgrim stand firm</h2><ul>' + helped.map(function (h) { return '<li>' + plain(h) + '</li>'; }).join('') + '</ul>' +
        '<h2>Scripture principles met on the road</h2><ul>' +
        state.journal.filter(function (e) { return e.insight; }).slice(-8).map(function (e) { return '<li>' + plain(e.insight) + '</li>'; }).join('') +
        '</ul>' +
        '<h2>Reflection questions</h2><ol>' + qs.map(function (q) { return '<li>' + plain(q) + '</li>'; }).join('') + '</ol>' +
        '</body></html>'
      );
      w.document.close();
      w.focus();
    }

    /* ---------- notices ---------- */
    function showNotice(payload) {
      popup(payload.title, payload.kind === 'storm' ? 'bad' : 'flag');
    }

    /* ---------- sync ---------- */
    function renderAll(state) {
      if (!state) return;
      updateHeader(state);
      updateMeters(state, true);
      renderDock(state);
      syncPauseButton();
      el.btnSpeed.textContent = state.speed + '\u00d7';
      el.btnMute.textContent = state.muted ? '\ud83d\udd07' : '\ud83d\udd0a';
      el.btnMute.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
    }

    function syncPauseButton() {
      const state = engine.stateRef();
      const paused = state && state.paused;
      el.btnPause.textContent = paused ? '\u25b6' : '\u275a\u275a';
      el.btnPause.setAttribute('aria-pressed', paused ? 'true' : 'false');
    }

    function hideTitle() { el.titleScreen.hidden = true; }
    function showTitle(canContinue) {
      el.titleScreen.hidden = false;
      el.btnContinue.hidden = !canContinue;
    }

    /* ---------- option picking via keyboard ---------- */
    function pickOptionByNumber(n) {
      if (!modalOpen || !pendingOptions) return false;
      const btn = el.modalBody.querySelector('.opt[data-index="' + (n - 1) + '"]');
      if (!btn || btn.disabled) return false;
      btn.click();
      return true;
    }

    function advanceModal() {
      if (!modalOpen) return false;
      const next = el.modalBody.querySelector('[data-close], [data-resume], [data-again]');
      if (next) { next.click(); return true; }
      return false;
    }

    return {
      renderAll: renderAll, updateLive: updateLive, popup: popup, setVerse: setVerse,
      showTrial: showTrial, showEncounter: showEncounter,
      showJournal: showJournal, showHelp: showHelp, showPause: showPause, showEnd: showEnd,
      showNotice: showNotice,
      openModal: openModal, closeModal: closeModal,
      isModalOpen: isModalOpen, getModalKind: getModalKind,
      hideTitle: hideTitle, showTitle: showTitle,
      pickOptionByNumber: pickOptionByNumber, advanceModal: advanceModal,
      syncPauseButton: syncPauseButton,
      els: el, escapeHtml: escapeHtml,
    };
  }

  global.NP_UI = { createUI: createUI };
})(window);

/* main.js — bootstrapping and glue: animation loop, input, audio, autosave.
 * The only file that knows about all the others.
 */
(function () {
  'use strict';

  const C = window.NP_CONFIG;
  const S = window.NP_STATE;

  const canvas = document.getElementById('world');
  const renderer = window.NP_RENDERER.createRenderer(canvas);
  const engine = window.NP_ENGINE.createEngine();
  const ui = window.NP_UI.createUI(engine);

  /* ================= Audio =================
   * Small procedural WebAudio layer: no assets, no autoplay violations.
   */
  const audio = (function () {
    let ctx = null;
    let master = null;
    let muted = false;

    function ensure() {
      if (ctx) return ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.18;
        master.connect(ctx.destination);
      } catch (err) { ctx = null; }
      return ctx;
    }

    function tone(freq, dur, type, gain, when) {
      const ac = ensure();
      if (!ac || muted) return;
      if (ac.state === 'suspended') ac.resume();
      const t0 = ac.currentTime + (when || 0);
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.5), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }

    function chord(freqs, dur, gain) {
      freqs.forEach(function (f, i) { tone(f, dur, 'sine', gain || 0.28, i * 0.06); });
    }

    const SFX = {
      tap: function () { tone(320, 0.06, 'triangle', 0.16); },
      pray: function () { chord([392, 523.25, 659.25], 0.9, 0.2); },
      read: function () { tone(440, 0.14, 'triangle', 0.18); tone(587.33, 0.2, 'triangle', 0.14, 0.09); },
      correct: function () { chord([523.25, 659.25, 783.99], 0.7, 0.22); },
      wrong: function () { tone(196, 0.34, 'sawtooth', 0.12); tone(164.81, 0.4, 'sine', 0.14, 0.08); },
      storm: function () { tone(98, 1.1, 'sine', 0.2); tone(110, 1.3, 'sine', 0.14, 0.15); },
      midnight: function () { chord([261.63, 311.13, 392], 1.6, 0.14); },
      calm: function () { chord([392, 493.88, 587.33], 1.1, 0.16); },
      victory: function () { chord([523.25, 659.25, 783.99, 1046.5], 1.5, 0.22); },
      end: function () { chord([329.63, 392, 261.63], 1.4, 0.16); },
    };

    return {
      play: function (name) {
        if (muted) return;
        const fn = SFX[name];
        if (fn) { try { fn(); } catch (err) { /* audio is non-essential */ } }
      },
      setMuted: function (v) { muted = !!v; },
      isMuted: function () { return muted; },
      resume: ensure,
    };
  })();

  /* ================= Loop ================= */
  let started = false;
  let lastFrame = performance.now();
  let autosaveAccum = 0;

  /* A calm backdrop for the title screen, before any run exists. */
  const idleState = {
    nodeIndex: 0,
    meters: { oil: 70, truth: 40, endurance: 50, fellowship: 40, compromise: 0 },
    storm: null, paused: false, speed: 1, visited: [0], runStatus: 'idle',
  };

  function frame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    if (started) {
      const state = engine.stateRef();
      if (state) {
        engine.tick(dt);
        renderer.render(state, dt);
        if (started && !state.paused) ui.updateLive(state);
        autosaveAccum += dt;
        if (autosaveAccum > 12 && state.runStatus === 'playing' && !state.paused) {
          autosaveAccum = 0;
          S.save(state);
        }
      }
    } else {
      renderer.render(idleState, dt);
    }
    requestAnimationFrame(frame);
  }

  /* ================= Wiring ================= */
  engine.on('change', function (state) { ui.renderAll(state); });

  engine.on('popup', function (p) { ui.popup(p.text, p.kind); });

  engine.on('verse', function (p) {
    ui.setVerse(p.season.verse + '  \u00b7  ' + p.node.ref);
  });

  engine.on('notice', function (n) { ui.showNotice(n); });

  engine.on('sfx', function (name) {
    audio.play(name);
    if (name === 'storm' || name === 'wrong') renderer.pulse(9);
    if (name === 'correct') renderer.lightBurst(0.5);
    if (name === 'victory') renderer.lightBurst(1);
  });

  engine.on('trial', function (p) { ui.showTrial(p.key, p.trial, engine.stateRef()); });
  engine.on('encounter', function (p) { ui.showEncounter(p.key, p.encounter, engine.stateRef()); });
  engine.on('end', function (p) { ui.showEnd(p); });

  /* ---------- run lifecycle ---------- */
  function beginRun(fresh) {
    audio.resume();
    started = true;
    ui.hideTitle();
    engine.start(fresh);
    ui.renderAll(engine.stateRef());
    renderer.reset();
  }

  ui.els.btnStart.addEventListener('click', function () {
    if (S.hasSave()) S.clearSave();
    beginRun(true);
  });

  ui.els.btnContinue.addEventListener('click', function () { beginRun(false); });

  ui.els.btnTravel.addEventListener('click', function () {
    const state = engine.stateRef();
    if (state && state.runStatus === 'ended') {
      ui.showEnd({ ending: C.ENDINGS[state.endingId] || C.ENDINGS.gate, endingId: state.endingId, state: state });
      return;
    }
    if (!engine.travel()) {
      if (engine.isTrialPending() || engine.isEncounterPending()) ui.popup('Decide first', 'flag');
      return;
    }
    audio.play('tap');
  });

  ui.els.actionGrid.addEventListener('click', function (ev) {
    const btn = ev.target.closest('.action');
    if (!btn) return;
    engine.spendFocus(btn.dataset.action);
  });

  ui.els.btnPause.addEventListener('click', function () {
    const paused = engine.togglePause();
    ui.syncPauseButton();
    if (paused) ui.showPause(engine.stateRef());
  });

  ui.els.btnSpeed.addEventListener('click', function () {
    const state = engine.stateRef();
    const next = state && state.speed === 2 ? 1 : 2;
    engine.setSpeed(next);
    ui.popup(next + '\u00d7 speed', 'neutral');
  });

  ui.els.btnJournal.addEventListener('click', function () {
    if (engine.stateRef()) ui.showJournal(engine.stateRef());
  });

  ui.els.btnHelp.addEventListener('click', function () { ui.showHelp(); });

  ui.els.btnMute.addEventListener('click', function () {
    const muted = engine.toggleMute();
    audio.setMuted(muted);
    ui.renderAll(engine.stateRef());
  });

  ui.els.btnSave.addEventListener('click', function () {
    const ok = engine.saveNow();
    ui.popup(ok ? 'Journey saved' : 'Could not save', ok ? 'good' : 'bad');
  });

  ui.els.btnRestart.addEventListener('click', function () {
    ui.openModal(
      '<p class="trial-eyebrow">Begin again</p>' +
      '<h2 class="trial-title" id="modalTitle">Start a new pilgrimage?</h2>' +
      '<p class="trial-scene">Your current progress will be cleared. The road will be the same, but your choices will not.</p>' +
      '<div class="modal-actions"><button class="btn-ghost" data-cancel="1">Keep walking</button>' +
      '<button class="btn-primary" data-confirm="1">Start over<span class="btn-sub">clear save</span></button></div>',
      'confirm'
    );
    ui.els.modalBody.querySelector('[data-cancel]').addEventListener('click', function () { ui.closeModal(); });
    ui.els.modalBody.querySelector('[data-confirm]').addEventListener('click', function () {
      ui.closeModal(true);
      engine.reset();
      ui.renderAll(engine.stateRef());
      renderer.reset();
    });
  });

  function dismissModal() {
    const kind = ui.getModalKind();
    if (kind === 'pause') engine.setPaused(false);
    ui.closeModal();
    ui.syncPauseButton();
    // A trial/encounter cannot be walked past: reopen it rather than soft-lock.
    if (kind === 'trial' || kind === 'encounter') engine.reofferPending();
  }
  ui.els.modalClose.addEventListener('click', dismissModal);
  ui.els.modalBackdrop.addEventListener('click', dismissModal);

  /* ---------- keyboard ---------- */
  document.addEventListener('keydown', function (ev) {
    if (ev.target && /input|textarea|select/i.test(ev.target.tagName)) return;
    const key = ev.key.toLowerCase();

    if (key === ' ' || key === 'enter') {
      ev.preventDefault();
      if (ui.isModalOpen()) { ui.advanceModal(); return; }
      if (!started) { beginRun(true); return; }
      ui.els.btnTravel.click();
      return;
    }

    if (/^[1-4]$/.test(key) && ui.isModalOpen()) {
      ev.preventDefault();
      ui.pickOptionByNumber(parseInt(key, 10));
      return;
    }

    if (key === 'p') { ev.preventDefault(); ui.els.btnPause.click(); return; }
    if (key === 'f') { ev.preventDefault(); ui.els.btnSpeed.click(); return; }
    if (key === 's') { ev.preventDefault(); ui.els.btnSave.click(); return; }
    if (key === 'm') { ev.preventDefault(); ui.els.btnMute.click(); return; }
    if (key === 'j') { ev.preventDefault(); ui.els.btnJournal.click(); return; }
    if (key === 'h' || key === '?') { ev.preventDefault(); ui.els.btnHelp.click(); return; }
    if (key === 'escape' && ui.isModalOpen()) { ev.preventDefault(); dismissModal(); }
  });

  /* ---------- window plumbing ---------- */
  /* Tell the renderer which vertical band is actually visible: below the HUD
   * and meters, above the dock and ticker. */
  function syncViewport() {
    const hud = document.querySelector('.meters');
    const dock = document.querySelector('.dock-inner');
    const top = hud ? hud.getBoundingClientRect().bottom : 0;
    const bottom = dock ? dock.getBoundingClientRect().top : window.innerHeight;
    renderer.setViewport({ top: top + 8, bottom: bottom - 6 });
  }

  function onResize() {
    renderer.resize();
    syncViewport();
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(onResize);
    ro.observe(canvas);
    const dockEl = document.querySelector('.dock-inner');
    if (dockEl) ro.observe(dockEl);
  }

  window.addEventListener('beforeunload', function () {
    const state = engine.stateRef();
    if (started && state && state.runStatus === 'playing') S.save(state);
  });

  document.addEventListener('visibilitychange', function () {
    const state = engine.stateRef();
    if (document.hidden && started && state) {
      if (state.runStatus === 'playing' && !state.paused) {
        engine.setPaused(true);
        ui.syncPauseButton();
      }
      S.save(state);
    }
  });

  /* ---------- installable app ---------- */
  /* The browser fires beforeinstallprompt when the app qualifies; we hold the
   * event so the title screen can offer a single, deliberate Install button
   * instead of whatever banner the browser would show. */
  let deferredPrompt = null;

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function showInstallUI() {
    const btn = document.getElementById('btnInstall');
    const note = document.getElementById('installNote');
    if (!btn || isStandalone()) return;

    if (deferredPrompt) {
      btn.hidden = false;
      if (note) {
        note.hidden = false;
        note.textContent = 'Install to your device for offline play and a full-screen window.';
      }
    } else if (isIOS()) {
      // iOS has no install prompt API; give the manual path instead.
      btn.hidden = true;
      if (note) {
        note.hidden = false;
        note.innerHTML = 'Install on iPhone or iPad: tap <b>Share</b> then <b>Add to Home Screen</b>.';
      }
    }
  }

  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault();
    deferredPrompt = ev;
    showInstallUI();
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    const btn = document.getElementById('btnInstall');
    const note = document.getElementById('installNote');
    if (btn) btn.hidden = true;
    if (note) {
      note.hidden = false;
      note.textContent = 'Installed. The Narrow Path now opens without a browser.';
    }
    if (window.NP_APP && window.NP_APP.audio) window.NP_APP.audio.play('correct');
  });

  const installBtn = document.getElementById('btnInstall');
  if (installBtn) {
    installBtn.addEventListener('click', function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function (choice) {
        if (choice.outcome === 'accepted') installBtn.hidden = true;
        deferredPrompt = null;
      });
    });
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        // A waiting worker means a new build shipped; activate it on next load.
        if (reg.waiting && reg.waiting.postMessage) reg.waiting.postMessage('skip-waiting');
      }).catch(function () { /* offline support is optional */ });
    });
  }

  /* Manifest shortcuts and deep links: ?resume=1 opens the saved run,
   * ?help=1 opens the rules. */
  function handleLaunchQuery() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('help') === '1') {
      ui.showTitle(S.hasSave());
      ui.showHelp();
      return true;
    }
    if (params.get('resume') === '1' && S.hasSave()) {
      beginRun(false);
      return true;
    }
    return false;
  }

  /* ---------- boot ---------- */
  renderer.resize();
  syncViewport();
  const launched = handleLaunchQuery();
  if (!launched) ui.showTitle(S.hasSave());
  showInstallUI();
  requestAnimationFrame(frame);
  window.NP_APP = { engine: engine, ui: ui, renderer: renderer, audio: audio, begin: beginRun };
})();

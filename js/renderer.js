/* renderer.js — everything you see. Isometric path, terrain, altars, camps,
 * the pilgrim with a lamp whose glow reflects real Lamp Oil, storms and night.
 * Reads state, never mutates it.
 */
(function (global) {
  'use strict';

  const C = global.NP_CONFIG;
  const S = global.NP_STATE;

  // Isometric projection: world (x forward along path, y lateral) -> screen.
  const ISO = { cos: Math.cos(Math.PI / 6), sin: Math.sin(Math.PI / 6) };
  const TILE = 46;         // path step in world units
  const LATERAL = 0.55;    // lateral offset ratio for the zig-zag road

  function iso(x, y) {
    return { x: (x - y) * ISO.cos, y: (x + y) * ISO.sin };
  }

  /* Deterministic pseudo-random so scenery is stable across frames. */
  function hash(n) {
    let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function createRenderer(canvas) {
    const ctx = canvas.getContext('2d');
    let dpr = 1, W = 0, H = 0;
    let camera = { x: 0, y: 0, zoom: 1 };
    let particles = [];
    let motes = [];
    let lastTime = 0;
    let t = 0;
    let shake = 0;
    let flash = 0;
    let skyBlend = 0;

    function resize() {
      dpr = Math.min(global.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      W = Math.max(320, Math.round(rect.width));
      H = Math.max(240, Math.round(rect.height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedMotes();
    }

    function seedMotes() {
      motes = [];
      const count = Math.round((W * H) / 26000);
      for (let i = 0; i < count; i++) {
        motes.push({
          x: hash(i * 3.1) * W,
          y: hash(i * 7.7) * H,
          r: 0.6 + hash(i * 11.3) * 1.8,
          sp: 0.15 + hash(i * 5.5) * 0.5,
          ph: hash(i * 2.2) * Math.PI * 2,
        });
      }
    }

    /* World position of a node on the winding path. */
    function nodeWorld(id) {
      const y = Math.sin(id * 0.72) * 2.4 + Math.sin(id * 0.31) * 1.1;
      return { x: id * TILE, y: y * TILE * LATERAL };
    }

    function cameraTarget(state) {
      const p = nodeWorld(state.nodeIndex);
      const s = iso(p.x, p.y);
      return { x: s.x, y: s.y };
    }

    function updateCamera(state, dt) {
      const target = cameraTarget(state);
      const aheadX = 30, aheadY = 10;
      const tx = target.x + aheadX;
      const ty = target.y + aheadY;
      const k = 1 - Math.pow(0.0016, dt);
      camera.x += (tx - camera.x) * k;
      camera.y += (ty - camera.y) * k;
      const targetZoom = state.storm ? 0.94 : 1;
      camera.zoom += (targetZoom - camera.zoom) * k;
    }

    /* The dock and HUD overlay the canvas, so the visible world is a band in
     * the middle. Projecting into the whole canvas would put the pilgrim
     * behind the dock on short screens. */
    function viewBox() {
      if (!viewport) return { top: 0, bottom: H, height: H };
      const top = Math.max(0, Math.min(viewport.top, H - 1));
      const bottom = Math.max(top + 1, Math.min(viewport.bottom, H));
      return { top: top, bottom: bottom, height: bottom - top };
    }

    function setViewport(box) {
      viewport = {
        top: Math.round(box.top),
        bottom: Math.round(box.bottom),
      };
    }

    function groundY() {
      const v = viewBox();
      return v.top + v.height * 0.62;
    }

    function toScreen(worldX, worldY) {
      const s = iso(worldX, worldY);
      return {
        x: W * 0.5 + (s.x - camera.x) * camera.zoom,
        y: groundY() + (s.y - camera.y) * camera.zoom,
      };
    }

    /* ---------- drawing ---------- */
    function drawSky(state, season) {
      const nightness = season.id === 'midnight' ? 1 : (state.storm ? 0.7 : (season.id === 'pressure' ? 0.35 : 0.12));
      skyBlend += (nightness - skyBlend) * 0.05;
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.78);
      const top = mix(season.sky[0], '#05070f', skyBlend);
      const bot = mix(season.sky[1], '#0d1424', skyBlend);
      g.addColorStop(0, top);
      g.addColorStop(1, bot);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      if (skyBlend > 0.5) {
        for (let i = 0; i < 70; i++) {
          const sx = hash(i * 1.7) * W;
          const sy = hash(i * 9.1) * H * 0.5;
          const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i));
          ctx.globalAlpha = (skyBlend - 0.5) * 1.6 * tw * 0.8;
          ctx.fillStyle = '#e8f0ff';
          ctx.fillRect(sx, sy, 1.4, 1.4);
        }
        ctx.globalAlpha = 1;
      }

      // Sun / moon disc
      const discX = W * 0.78, discY = H * 0.16;
      const isNight = skyBlend > 0.5;
      ctx.save();
      ctx.globalAlpha = 0.85;
      const rg = ctx.createRadialGradient(discX, discY, 4, discX, discY, isNight ? 70 : 120);
      rg.addColorStop(0, isNight ? 'rgba(226,236,255,0.95)' : 'rgba(255,246,214,0.95)');
      rg.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(discX, discY, isNight ? 70 : 120, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawGround(state, season) {
      const horizon = groundY() - 10;
      const g = ctx.createLinearGradient(0, horizon, 0, H);
      const night = skyBlend;
      g.addColorStop(0, mix(season.ground[0], '#131a26', night));
      g.addColorStop(1, mix(season.ground[1], '#0a1018', night * 0.9));
      ctx.fillStyle = g;
      ctx.fillRect(0, horizon, W, H - horizon);

      // Soft vignette of hills
      ctx.save();
      ctx.globalAlpha = 0.5;
      for (let layer = 0; layer < 2; layer++) {
        const yy = horizon - 18 - layer * 22;
        ctx.fillStyle = mix(season.ground[0], '#0b1119', 0.35 + layer * 0.25 + night * 0.3);
        ctx.beginPath();
        ctx.moveTo(0, yy + 20);
        for (let x = 0; x <= W; x += 40) {
          const h = 26 + Math.sin((x * 0.008) + layer * 2.3 + t * 0.02) * 14 + hash(x + layer * 99) * 18;
          ctx.lineTo(x, yy - h);
        }
        ctx.lineTo(W, yy + 20);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawPath(state, season) {
      const startId = Math.max(0, state.nodeIndex - 6);
      const endId = Math.min(C.PATH.length - 1, state.nodeIndex + 7);
      const night = skyBlend;

      // Road ribbon: draw as a filled polygon following node centers.
      const left = [], right = [];
      for (let id = startId; id <= endId; id++) {
        const a = nodeWorld(id);
        const b = nodeWorld(Math.min(id + 1, C.PATH.length - 1));
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const half = (id % 7 === 0 ? 26 : 22);
        const p1 = toScreen(a.x + nx * half, a.y + ny * half);
        const p2 = toScreen(a.x - nx * half, a.y - ny * half);
        left.push(p1); right.push(p2);
      }
      if (left.length > 1) {
        ctx.beginPath();
        ctx.moveTo(left[0].x, left[0].y);
        for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
        for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
        ctx.closePath();
        const roadGrad = ctx.createLinearGradient(0, H * 0.3, 0, H);
        roadGrad.addColorStop(0, mix('#c8b48a', '#2b3345', night));
        roadGrad.addColorStop(1, mix('#a08f6b', '#1d2431', night));
        ctx.fillStyle = roadGrad;
        ctx.fill();
        ctx.strokeStyle = mix('rgba(120,102,74,0.55)', 'rgba(90,110,150,0.35)', night);
        ctx.lineWidth = 2;
        ctx.stroke();

        // Centre dashes
        ctx.save();
        ctx.strokeStyle = mix('rgba(255,250,235,0.35)', 'rgba(180,200,240,0.22)', night);
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 16]);
        ctx.beginPath();
        for (let id = startId; id < endId; id++) {
          const a = toScreen(nodeWorld(id).x, nodeWorld(id).y);
          const b = toScreen(nodeWorld(id + 1).x, nodeWorld(id + 1).y);
          ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawScenery(state) {
      const night = skyBlend;
      for (let id = Math.max(0, state.nodeIndex - 7); id <= Math.min(C.PATH.length - 1, state.nodeIndex + 8); id++) {
        for (let k = 0; k < 3; k++) {
          const seed = id * 17 + k * 5;
          const off = (hash(seed) - 0.5) * 5.6;
          const p = nodeWorld(id);
          const wx = p.x + (hash(seed + 1) - 0.5) * TILE;
          const wy = p.y + off * TILE * LATERAL;
          const s = toScreen(wx, wy);
          if (s.x < -60 || s.x > W + 60) continue;
          const scale = 0.75 + hash(seed + 2) * 0.6;
          if (hash(seed + 3) > 0.55) drawTree(s.x, s.y, scale, night, hash(seed + 4));
          else drawRock(s.x, s.y, scale, night);
        }
      }
    }

    function drawTree(x, y, scale, night, seed) {
      const trunkH = 16 * scale;
      ctx.save();
      ctx.fillStyle = mix('#4a3524', '#1b2130', night);
      ctx.fillRect(x - 2 * scale, y - trunkH, 4 * scale, trunkH);
      const sway = Math.sin(t * 0.9 + seed * 10) * 1.6;
      const crown = mix('#3f7a45', '#16283a', night);
      const crown2 = mix('#56924f', '#1d3448', night);
      for (let i = 0; i < 3; i++) {
        const r = (12 - i * 3) * scale;
        ctx.fillStyle = i % 2 === 0 ? crown : crown2;
        ctx.beginPath();
        ctx.arc(x + sway * (i + 1) * 0.4, y - trunkH - i * 8 * scale, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawRock(x, y, scale, night) {
      ctx.save();
      ctx.fillStyle = mix('#8d8577', '#2a3242', night);
      ctx.beginPath();
      ctx.ellipse(x, y, 7 * scale, 4.5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function nodeIcon(type) { return type; }

    function drawNodes(state, season) {
      const night = skyBlend;
      const visited = state.visited;
      for (let id = Math.max(0, state.nodeIndex - 7); id <= Math.min(C.PATH.length - 1, state.nodeIndex + 9); id++) {
        const node = C.NODE_BY_ID[id];
        const p = nodeWorld(id);
        const s = toScreen(p.x, p.y);
        if (s.x < -80 || s.x > W + 80) continue;
        const dist = Math.abs(id - state.nodeIndex);
        const isHere = id === state.nodeIndex;
        const alpha = dist === 0 ? 1 : Math.max(0.35, 1 - dist * 0.11);
        ctx.save();
        ctx.globalAlpha = alpha;

        // Milestone post
        ctx.fillStyle = mix('#6b5a42', '#22293a', night);
        ctx.fillRect(s.x - 2, s.y - 26, 4, 26);

        if (node.type === 'altar') drawAltar(s.x, s.y, isHere, night);
        else if (node.type === 'camp') drawCamp(s.x, s.y, isHere, night);
        else if (node.type === 'crossroads') drawCrossroads(s.x, s.y, isHere, night);
        else if (node.type === 'storm') drawStormPost(s.x, s.y, isHere, night);
        else if (node.type === 'midnight') drawMidnightPost(s.x, s.y, isHere, night);
        else if (node.type === 'gate') drawGate(s.x, s.y, isHere, night);
        else drawPathPost(s.x, s.y, isHere, visited.indexOf(id) >= 0, night);

        // Label for current + next
        if (dist <= 1) {
          ctx.globalAlpha = 1;
          ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = isHere ? '#fff6d8' : 'rgba(255,255,255,0.6)';
          ctx.fillText(id + 1 + ' \u00b7 ' + node.title, s.x, s.y + 26);
        }
        ctx.restore();
      }
    }

    function drawAltar(x, y, active, night) {
      ctx.save();
      const stone = mix('#cfc4ab', '#39445c', night);
      ctx.fillStyle = stone;
      ctx.beginPath();
      ctx.moveTo(x - 14, y); ctx.lineTo(x - 10, y - 14); ctx.lineTo(x + 10, y - 14); ctx.lineTo(x + 14, y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = mix('#a89d86', '#2b3448', night);
      ctx.fillRect(x - 15, y - 3, 30, 4);
      // Small flame
      const fl = 0.6 + 0.4 * Math.sin(t * 6 + x);
      const g = ctx.createRadialGradient(x, y - 18, 1, x, y - 18, 18 * fl);
      g.addColorStop(0, 'rgba(255,226,150,0.9)');
      g.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y - 18, 18 * fl, 0, Math.PI * 2); ctx.fill();
      if (active) glowRing(x, y, 26, 'rgba(255,220,140,0.5)');
      ctx.restore();
    }

    function drawCamp(x, y, active, night) {
      ctx.save();
      // Tent
      ctx.fillStyle = mix('#c2a878', '#3a3f52', night);
      ctx.beginPath();
      ctx.moveTo(x - 18, y); ctx.lineTo(x, y - 24); ctx.lineTo(x + 18, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = mix('#8c7550', '#262c3d', night);
      ctx.beginPath();
      ctx.moveTo(x, y - 24); ctx.lineTo(x + 6, y); ctx.lineTo(x + 18, y); ctx.closePath(); ctx.fill();
      // Fire
      const fl = 0.7 + 0.3 * Math.sin(t * 7 + x * 0.3);
      const g = ctx.createRadialGradient(x, y + 8, 1, x, y + 8, 22 * fl);
      g.addColorStop(0, 'rgba(255,190,110,0.85)');
      g.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y + 8, 22 * fl, 0, Math.PI * 2); ctx.fill();
      if (active) glowRing(x, y, 30, 'rgba(255,200,130,0.45)');
      ctx.restore();
    }

    function drawCrossroads(x, y, active, night) {
      ctx.save();
      ctx.strokeStyle = mix('#b9a888', '#4a5670', night);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x, y - 30);
      ctx.moveTo(x - 12, y - 22); ctx.lineTo(x + 12, y - 22);
      ctx.stroke();
      ctx.fillStyle = mix('#e0d4b8', '#54617c', night);
      ctx.fillRect(x - 10, y - 20, 9, 7);
      ctx.fillRect(x + 2, y - 20, 9, 7);
      if (active) glowRing(x, y, 28, 'rgba(180,210,255,0.4)');
      ctx.restore();
    }

    function drawStormPost(x, y, active, night) {
      ctx.save();
      ctx.strokeStyle = mix('#7a6a5a', '#39415c', night);
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 34); ctx.stroke();
      // banner
      const wav = Math.sin(t * 4 + x * 0.1) * 3;
      ctx.fillStyle = mix('#8c5a4a', '#2a3348', night);
      ctx.beginPath();
      ctx.moveTo(x, y - 34); ctx.lineTo(x + 20, y - 30 + wav); ctx.lineTo(x, y - 22);
      ctx.closePath(); ctx.fill();
      if (active) glowRing(x, y, 30, 'rgba(140,170,255,0.4)');
      ctx.restore();
    }

    function drawMidnightPost(x, y, active, night) {
      ctx.save();
      ctx.fillStyle = mix('#3a4256', '#161d2c', night);
      ctx.fillRect(x - 2.5, y - 30, 5, 30);
      ctx.beginPath(); ctx.arc(x, y - 33, 5, 0, Math.PI * 2);
      ctx.fillStyle = mix('#c8d6f0', '#8ea8d8', night);
      ctx.fill();
      if (active) glowRing(x, y, 30, 'rgba(150,180,255,0.35)');
      ctx.restore();
    }

    function drawGate(x, y, active, night) {
      ctx.save();
      const glow = 0.75 + 0.25 * Math.sin(t * 2.2);
      const g = ctx.createRadialGradient(x, y - 20, 4, x, y - 20, 90 * glow);
      g.addColorStop(0, 'rgba(255,248,214,0.85)');
      g.addColorStop(0.4, 'rgba(255,225,160,0.35)');
      g.addColorStop(1, 'rgba(255,210,130,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y - 20, 90 * glow, 0, Math.PI * 2); ctx.fill();
      // Arch
      ctx.strokeStyle = mix('#f3e7c8', '#e8e0c4', night);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 20, y); ctx.lineTo(x - 20, y - 34);
      ctx.quadraticCurveTo(x, y - 56, x + 20, y - 34);
      ctx.lineTo(x + 20, y);
      ctx.stroke();
      ctx.restore();
    }

    function drawPathPost(x, y, active, visited, night) {
      ctx.save();
      ctx.fillStyle = visited ? mix('#cbbf9e', '#4d5a75', night) : mix('#9c927c', '#333c50', night);
      ctx.beginPath(); ctx.arc(x, y - 30, 4, 0, Math.PI * 2); ctx.fill();
      if (active) glowRing(x, y, 24, 'rgba(255,240,200,0.35)');
      ctx.restore();
    }

    function glowRing(x, y, r, color) {
      const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }

    /* The pilgrim: a small figure with a lamp. Lamp radius is the whole point. */
    function drawPilgrim(state) {
      const p = nodeWorld(state.nodeIndex);
      const s = toScreen(p.x, p.y);
      const oil = state.meters.oil / C.TUNING.max.oil;
      const bob = Math.sin(t * 2.4) * 1.6;
      const x = s.x, y = s.y + bob;

      // Lamp glow — radius and warmth scale with oil, sputters when low.
      const sputter = oil < 0.25 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 13)) : 1;
      const lampR = (26 + oil * 150) * sputter * camera.zoom;
      const lg = ctx.createRadialGradient(x, y - 16, 3, x, y - 16, lampR);
      const warmth = oil < 0.2 ? '255,150,90' : oil < 0.5 ? '255,196,120' : '255,232,168';
      lg.addColorStop(0, 'rgba(' + warmth + ',0.55)');
      lg.addColorStop(0.35, 'rgba(' + warmth + ',0.18)');
      lg.addColorStop(1, 'rgba(' + warmth + ',0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(x, y - 16, lampR, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Shadow
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.ellipse(x, y + 2, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Robe
      ctx.save();
      const robe = state.meters.compromise > 60 ? '#7d6a72' : '#e6dcc4';
      ctx.fillStyle = robe;
      ctx.beginPath();
      ctx.moveTo(x - 8, y);
      ctx.quadraticCurveTo(x, y - 30, x + 8, y);
      ctx.closePath();
      ctx.fill();
      // Head
      ctx.fillStyle = '#d8b48f';
      ctx.beginPath(); ctx.arc(x, y - 30, 6, 0, Math.PI * 2); ctx.fill();
      // Hood
      ctx.fillStyle = '#c9bda2';
      ctx.beginPath(); ctx.arc(x, y - 31, 6.6, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
      // Staff
      ctx.strokeStyle = '#8a6d4a';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 9, y + 1); ctx.lineTo(x + 6, y - 38); ctx.stroke();
      // Lamp
      const lx = x + 7, ly = y - 24;
      const fg = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, 9 * sputter);
      fg.addColorStop(0, 'rgba(255,250,220,1)');
      fg.addColorStop(0.4, 'rgba(255,214,130,0.9)');
      fg.addColorStop(1, 'rgba(255,170,70,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(lx, ly, 9 * sputter, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b4f33';
      ctx.fillRect(lx - 2.5, ly + 3, 5, 4);
      ctx.restore();
    }

    function drawStormOverlay(state) {
      if (!state.storm && skyBlend < 0.5) return;
      const intensity = state.storm ? 0.55 : Math.max(0, skyBlend - 0.5);
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, intensity * 0.7);
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.15, W / 2, H / 2, H * 0.95);
      g.addColorStop(0, 'rgba(6,10,20,0)');
      g.addColorStop(1, 'rgba(3,6,14,0.95)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      if (state.storm) {
        ctx.save();
        ctx.strokeStyle = 'rgba(180,205,255,0.35)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 90; i++) {
          const seed = i * 13.7;
          const sp = 420 + hash(seed) * 380;
          const x = (hash(seed + 1) * W + t * sp * 0.06) % (W + 60) - 30;
          const y = (hash(seed + 2) * H + t * sp) % (H + 60) - 30;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 4, y + 16);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawMotes() {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const y = (m.y + t * m.sp * 12) % (H + 20);
        const x = m.x + Math.sin(t * 0.5 + m.ph) * 6;
        ctx.globalAlpha = 0.05 + 0.08 * Math.abs(Math.sin(t + m.ph));
        ctx.fillStyle = '#fff4d0';
        ctx.beginPath(); ctx.arc(x, y, m.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    function drawVignette() {
      const g = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.3, W / 2, H * 0.55, H * 1.0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    function mix(c1, c2, k) {
      k = Math.max(0, Math.min(1, k));
      const a = hexToRgb(c1), b = hexToRgb(c2);
      if (!a || !b) return c1;
      return 'rgb(' + Math.round(a.r + (b.r - a.r) * k) + ',' +
        Math.round(a.g + (b.g - a.g) * k) + ',' +
        Math.round(a.b + (b.b - a.b) * k) + ')';
    }

    function hexToRgb(c) {
      if (c[0] !== '#') return null;
      let h = c.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      const n = parseInt(h, 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }

    /* ---------- frame ---------- */
    function render(state, dt) {
      lastTime = dt;
      t += dt * (state.paused ? 0.25 : state.speed);
      if (!state) return;
      const season = S.currentSeason(state);
      updateCamera(state, dt);

      ctx.save();
      if (shake > 0) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        shake *= 0.9;
      }
      drawSky(state, season);
      drawGround(state, season);
      drawPath(state, season);
      drawScenery(state);
      drawNodes(state, season);
      drawPilgrim(state);
      drawStormOverlay(state);
      drawMotes();
      drawVignette();
      ctx.restore();

      if (flash > 0.01) {
        ctx.fillStyle = 'rgba(255,250,235,' + flash * 0.5 + ')';
        ctx.fillRect(0, 0, W, H);
        flash *= 0.92;
      }
    }

    function pulse(strength) { shake = Math.min(14, (strength || 6)); }
    function lightBurst(v) { flash = v == null ? 1 : v; }

    function reset() {
      camera = { x: 0, y: 0, zoom: 1 };
      skyBlend = 0;
      particles = [];
    }

    return {
      resize: resize,
      render: render,
      setViewport: setViewport,
      pulse: pulse,
      lightBurst: lightBurst,
      reset: reset,
      nodeWorld: nodeWorld,
      toScreen: toScreen,
      getSize: function () { return { w: W, h: H }; },
      // Screen-space position of the pilgrim, so layout tests can assert it
      // is not drawn underneath the dock.
      pilgrimScreenPos: function (state) {
        if (!state) return null;
        const p = nodeWorld(state.nodeIndex);
        const s = toScreen(p.x, p.y);
        return { x: s.x, y: s.y };
      },
    };
  }

  global.NP_RENDERER = { createRenderer: createRenderer, iso: iso };
})(window);

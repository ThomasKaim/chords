// Hidden extras. Nothing on screen points to these; the console does, for snoopers.
//   R                 rain: off → drizzle → downpour
//   P                 a guitar pick wanders in (up to 3), then they all leave
//   L                 looper: record → loop → clear
//   right-click       ripple: a shockwave that plucks strings as it reaches them
//   (touch: long-press)
//   ↑↑↓↓←→←→ B A      a harp appears and plays itself

const Extras = (() => {
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

  // ───────────────────────── rain ─────────────────────────
  const RAIN_RATE = [0, 5, 20];                 // drops per second
  const RAIN_NAME = ['rain stops', 'drizzle', 'downpour'];
  let rainLevel = 0, rainAcc = 0;
  const drops = [];

  function cycleRain() {
    rainLevel = (rainLevel + 1) % RAIN_RATE.length;
    App.toast(RAIN_NAME[rainLevel]);
  }

  function updateRain(now, dt) {
    if (rainLevel) {
      rainAcc += dt / 1000 * RAIN_RATE[rainLevel];
      while (rainAcc >= 1) {
        rainAcc--;
        drops.push({
          x: -40 + Math.random() * (App.W + 80), y: -12,
          vx: 0.02 + Math.random() * 0.02, vy: 0.22 + Math.random() * 0.15,
        });
      }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.vy = Math.min(0.9, d.vy + 0.0005 * dt);  // gravity
      const prev = { x: d.x, y: d.y, t: now - dt };
      d.x += d.vx * dt; d.y += d.vy * dt;
      const hits = App.sweep(prev, { x: d.x, y: d.y, t: now }, { vx: d.vx, vy: d.vy },
        { velScale: 0.8, velMin: 0.1, velMax: 0.4, first: true });
      // a drop splashes on the first string it plucks; strings above shelter those below
      if (hits.length || d.y > App.H + 30) drops.splice(i, 1);
    }
  }

  function drawRain(g) {
    if (!drops.length) return;
    g.save();
    g.lineCap = 'round';
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(185,210,255,0.32)';
    g.beginPath();
    for (const d of drops) {
      g.moveTo(d.x - d.vx * 18, d.y - d.vy * 26);
      g.lineTo(d.x, d.y);
    }
    g.stroke();
    g.restore();
  }

  // ───────────────────────── picks ─────────────────────────
  const MAX_PICKS = 3;
  const picks = [];

  function addPick(now) {
    if (picks.length >= MAX_PICKS) {
      for (const p of picks) p.leaving = true;
      App.toast('the picks wander off');
      return;
    }
    // enter from a random edge, heading roughly inward
    const W = App.W, H = App.H, edge = Math.floor(Math.random() * 4);
    const x = edge === 0 ? -20 : edge === 1 ? W + 20 : Math.random() * W;
    const y = edge === 2 ? -20 : edge === 3 ? H + 20 : Math.random() * H;
    picks.push({
      x, y,
      heading: Math.atan2(H / 2 - y, W / 2 - x) + (Math.random() - 0.5) * 0.8,
      turn: 0, speed: 0.2, hue: 38, flash: 0,
      phase: Math.random() * TAU,
      nextFlourish: now + 2000 + Math.random() * 4000, flourishUntil: 0,
      trail: [], leaving: false,
    });
    const n = picks.filter(p => !p.leaving).length;
    App.toast(n === 1 ? 'a pick wanders in' : `${n} picks`);
  }

  function updatePick(pk, now, dt) {
    const W = App.W, H = App.H;

    // wander: turning rate is a smooth random walk
    pk.turn += (Math.random() - 0.5) * 0.00012 * dt;
    pk.turn *= Math.pow(0.5, dt / 700);
    pk.turn = clamp(pk.turn, -0.004, 0.004);
    pk.heading += pk.turn * dt;

    // near an edge (or leaving): steer
    const m = 70;
    const out = pk.x < m || pk.x > W - m || pk.y < m || pk.y > H - m;
    if (pk.leaving) {
      const away = Math.atan2(pk.y - H / 2, pk.x - W / 2);
      pk.heading += wrapAngle(away - pk.heading) * Math.min(1, 0.002 * dt);
    } else if (out) {
      const home = Math.atan2(H / 2 - pk.y, W / 2 - pk.x);
      pk.heading += wrapAngle(home - pk.heading) * Math.min(1, 0.0025 * dt);
    }

    // every few seconds, a quick flourish: fast sweeps pluck louder
    if (now > pk.nextFlourish) {
      pk.flourishUntil = now + 220 + Math.random() * 260;
      pk.nextFlourish = now + 2500 + Math.random() * 6000;
      pk.turn += (Math.random() - 0.5) * 0.006;
    }
    const flourish = now < pk.flourishUntil;
    const target = flourish ? 1.3 : 0.17 + 0.08 * Math.sin(now / 1700 + pk.phase);
    pk.speed += (target - pk.speed) * Math.min(1, dt / (flourish ? 60 : 450));

    const prev = { x: pk.x, y: pk.y, t: now - dt };
    const vx = Math.cos(pk.heading) * pk.speed, vy = Math.sin(pk.heading) * pk.speed;
    pk.x += vx * dt; pk.y += vy * dt;
    const hits = App.sweep(prev, { x: pk.x, y: pk.y, t: now }, { vx, vy }, { velMin: 0.08 });
    if (hits.length) { pk.hue = hits[hits.length - 1].s.hue; pk.flash = 1; }
    pk.flash *= Math.pow(0.5, dt / 180);

    pk.trail.push({ x: pk.x, y: pk.y, t: now });
    while (pk.trail.length && now - pk.trail[0].t > 380) pk.trail.shift();
  }

  function updatePicks(now, dt) {
    for (let i = picks.length - 1; i >= 0; i--) {
      const pk = picks[i];
      updatePick(pk, now, dt);
      const gone = pk.x < -60 || pk.x > App.W + 60 || pk.y < -60 || pk.y > App.H + 60;
      if (pk.leaving && gone) picks.splice(i, 1);
    }
  }

  function drawPick(g, pk, now) {
    // trail
    g.save();
    g.lineCap = 'round';
    for (let i = 1; i < pk.trail.length; i++) {
      const a = pk.trail[i - 1], b = pk.trail[i];
      const k = 1 - (now - b.t) / 380;
      g.strokeStyle = `hsla(${pk.hue},80%,65%,${0.22 * k})`;
      g.lineWidth = 1.5 * k + 0.3;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }

    // a classic pick: rounded triangle, tip pointing where it's going
    const r = 10;
    g.translate(pk.x, pk.y);
    g.rotate(pk.heading + Math.sin(now / 320 + pk.phase) * 0.18);
    g.beginPath();
    g.moveTo(r * 1.15, 0);
    g.quadraticCurveTo(r * 0.35, r * 0.78, -r * 0.45, r * 0.9);
    g.bezierCurveTo(-r * 1.05, r * 0.8, -r * 1.05, -r * 0.8, -r * 0.45, -r * 0.9);
    g.quadraticCurveTo(r * 0.35, -r * 0.78, r * 1.15, 0);
    g.closePath();
    const c = `hsla(${pk.hue},85%,68%,`;
    g.fillStyle = c + (0.16 + 0.3 * pk.flash) + ')';
    g.fill();
    g.shadowColor = c + '1)';
    g.shadowBlur = 5 + 10 * pk.flash;
    g.strokeStyle = c + '0.9)';
    g.lineWidth = 1.3;
    g.stroke();
    g.restore();
  }

  // ───────────────────────── ripple ─────────────────────────
  const ripples = [];
  const RIPPLE_SPEED = 0.75;                    // px/ms

  function ripple(p) {
    ripples.push({ x: p.x, y: p.y, t0: performance.now(), r: 0, hit: new Set(),
                   maxR: Math.hypot(App.W, App.H) });
  }

  function updateRipples(now) {
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r = (now - rp.t0) * RIPPLE_SPEED;
      for (const s of Strings.list) {
        if (rp.hit.has(s) || s.len < 1) continue;
        // nearest point on the string to the ripple's centre
        const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
        const u = clamp(((rp.x - s.a.x) * dx + (rp.y - s.a.y) * dy) / (s.len * s.len), 0.03, 0.97);
        const d = Math.hypot(s.a.x + dx * u - rp.x, s.a.y + dy * u - rp.y);
        if (d > rp.r) continue;
        rp.hit.add(s);
        App.pluckAt(s, clamp(0.7 * (1 - d / 1100), 0.15, 0.7), u);
      }
      if (rp.r > rp.maxR) ripples.splice(i, 1);
    }
  }

  function drawRipples(g) {
    g.save();
    for (const rp of ripples) {
      const k = 1 - rp.r / rp.maxR;
      g.strokeStyle = `rgba(200,222,255,${0.32 * k * k})`;
      g.lineWidth = 1.2;
      g.beginPath(); g.arc(rp.x, rp.y, rp.r, 0, TAU); g.stroke();
      if (rp.r > 14) {
        g.strokeStyle = `rgba(200,222,255,${0.1 * k * k})`;
        g.beginPath(); g.arc(rp.x, rp.y, rp.r - 10, 0, TAU); g.stroke();
      }
    }
    g.restore();
  }

  // ───────────────────────── looper ─────────────────────────
  const loop = { state: 'idle', start: 0, len: 0, events: [], lastPhase: 0, lastCycle: 0 };

  function cycleLoop(now) {
    if (loop.state === 'idle') {
      Object.assign(loop, { state: 'rec', start: now, events: [] });
      App.toast('recording · L to loop it');
    } else if (loop.state === 'rec') {
      if (!loop.events.length) { loop.state = 'idle'; App.toast('nothing recorded'); return; }
      loop.len = Math.max(300, now - loop.start);
      Object.assign(loop, { state: 'play', start: now, lastPhase: -1, lastCycle: 0 });
      App.toast('looping · L to stop');
    } else {
      loop.state = 'idle';
      App.toast('loop cleared');
    }
  }

  function onUserPluck(s, vel, u, time) {
    if (loop.state === 'rec') loop.events.push({ t: time - loop.start, s, vel, u });
  }

  function fire(e) {
    if (Strings.list.includes(e.s)) App.pluckAt(e.s, e.vel, e.u);
  }

  function updateLoop(now) {
    if (loop.state !== 'play') return;
    const el = now - loop.start;
    const cycle = Math.floor(el / loop.len), phase = el % loop.len;
    for (const e of loop.events) {
      const wrapped = cycle > loop.lastCycle;
      if (wrapped ? (e.t > loop.lastPhase || e.t <= phase) : (e.t > loop.lastPhase && e.t <= phase)) fire(e);
    }
    loop.lastPhase = phase;
    loop.lastCycle = cycle;
  }

  function drawLoop(g, now) {
    if (loop.state === 'idle') return;
    const x = App.W - 22, y = 22;
    g.save();
    if (loop.state === 'rec') {
      g.fillStyle = `rgba(255,90,100,${0.45 + 0.35 * Math.sin(now / 250)})`;
      g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill();
    } else {
      const k = ((now - loop.start) % loop.len) / loop.len;
      g.strokeStyle = 'rgba(200,222,255,0.15)';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, 7, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(140,220,255,0.6)';
      g.beginPath(); g.arc(x, y, 7, -Math.PI / 2, -Math.PI / 2 + k * TAU); g.stroke();
    }
    g.restore();
  }

  // ───────────────────────── harp ─────────────────────────
  const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright',
                  'arrowleft', 'arrowright', 'b', 'a'];
  let konami = 0;

  function harp() {
    Sound.init();
    App.pushUndo();
    const W = App.W, H = App.H;
    const maxLen = H * 0.7;
    const notes = [];
    for (let m = Math.ceil(Music.freqToMidi(Music.LENGTH_K / maxLen)); notes.length < 15; m++) {
      if (Music.inScale(m)) notes.push(m);
    }
    const gap = Math.min(34, (W * 0.7) / (notes.length - 1));
    const x0 = W / 2 - gap * (notes.length - 1) / 2;
    const bottom = H * 0.5 + maxLen / 2;
    const made = notes.map((m, i) => {
      const len = Music.LENGTH_K / Music.midiToFreq(m);
      return Strings.add({ x: x0 + i * gap, y: bottom }, { x: x0 + i * gap, y: bottom - len });
    });
    made.forEach((s, i) => setTimeout(() => {
      if (Strings.list.includes(s)) App.pluckAt(s, 0.45, 0.5);
    }, 250 + i * 55));
    App.toast('♪');
  }

  // ───────────────────────── wiring ─────────────────────────
  function key(k) {
    konami = k === KONAMI[konami] ? konami + 1 : (k === KONAMI[0] ? 1 : 0);
    if (konami === KONAMI.length) { konami = 0; harp(); return; }
    const now = performance.now();
    if (k === 'r') cycleRain();
    else if (k === 'p') addPick(now);
    else if (k === 'l') cycleLoop(now);
  }

  function update(now, dt) {
    updateRain(now, dt);
    updatePicks(now, dt);
    updateRipples(now);
    updateLoop(now);
  }

  function drawBehind(g) { drawRain(g); }

  function drawFront(g, now) {
    drawRipples(g);
    for (const pk of picks) drawPick(g, pk, now);
    drawLoop(g, now);
  }

  console.log(
    '%cpsst.%c the HUD doesn\'t tell you everything.\n\n' +
    '  R            weather\n' +
    '  P            something wanders in (press again for more)\n' +
    '  L            record, loop, clear\n' +
    '  right-click  (or long-press on touch)\n' +
    '  ↑ ↑ ↓ ↓ ← → ← → B A\n\n' +
    '  some tunes are hiding too. a few clues:\n' +
    '    joy · bday · minuet · ★ · amen · baa · night · hohoho · mountain\n' +
    '    round and round and round · fire the canon thrice · type the trill · what year is it?\n' +
    '    after a tune plays, it\'s your turn. Enter hears it again.',
    'color:#8cf;font-weight:600', 'color:#9aa3b8');

  return { key, ripple, onUserPluck, update, drawBehind, drawFront, harp };
})();

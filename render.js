// Drawing: strings, vibration, preview, particles, pointer trails.

const Render = (() => {
  const SEG = 48;
  const lowPower = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const particles = [];
  const col = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

  // Returns {pts|null, energy} and clears finished vibrations.
  function shape(s, now) {
    const v = s.vib;
    if (!v) return { pts: null, energy: 0 };
    const t = (now - v.t0) / 1000;
    if (t < 0) return { pts: null, energy: 0 };   // scheduled, not sounding yet
    const env = Math.exp(-t * v.decay);
    const A = v.amp * env;
    if (A < 0.12) { s.vib = null; return { pts: null, energy: 0 }; }

    const pts = new Array(SEG + 1);
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
    for (let i = 0; i <= SEG; i++) {
      const x = i / SEG;
      let disp = 0;
      for (let k = 0; k < v.coeffs.length; k++) {
        const m = k + 1;
        disp += v.coeffs[k] * Math.sin(m * Math.PI * x) * Math.cos(m * v.w * t) * Math.exp(-k * t * 3);
      }
      disp *= A;
      pts[i] = { x: s.a.x + dx * x + s.nx * disp, y: s.a.y + dy * x + s.ny * disp };
    }
    return { pts, energy: v.vel * env };
  }

  // Finger tension: a resting string bows toward a nearby cursor as a soft
  // triangle peaked at the cursor's position along it.
  function bendShape(s) {
    const pts = new Array(SEG + 1);
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, u = s.bendU;
    for (let i = 0; i <= SEG; i++) {
      const x = i / SEG;
      const disp = s.bend * (x < u ? x / u : (1 - x) / (1 - u));
      pts[i] = { x: s.a.x + dx * x + s.nx * disp, y: s.a.y + dy * x + s.ny * disp };
    }
    return pts;
  }

  function drawString(g, s, now, emphasis) {
    let { pts, energy } = shape(s, now);
    if (!pts && Math.abs(s.bend || 0) > 0.05) pts = bendShape(s);
    const e = Math.min(1, energy * 1.4);

    g.beginPath();
    if (pts) {
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    } else {
      g.moveTo(s.a.x, s.a.y);
      g.lineTo(s.b.x, s.b.y);
    }

    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // body with a soft glow that swells while it rings
    const c = col(s.hue, 80, 62);
    g.strokeStyle = c;
    g.lineWidth = s.width;
    g.globalAlpha = Math.min(1, 0.42 + 0.5 * e + (emphasis ? 0.25 : 0));
    g.shadowColor = c;
    // shadowBlur is costly on phones: skip it for strings that aren't ringing
    g.shadowBlur = lowPower && e < 0.01 ? 0 : 3 + 12 * e;
    g.stroke();

    // hot core while vibrating
    if (e > 0.02) {
      g.shadowBlur = 0;
      g.globalAlpha = Math.min(0.9, e);
      g.strokeStyle = col(s.hue, 100, 88);
      g.lineWidth = Math.max(0.7, s.width * 0.4);
      g.stroke();
    }

    // anchors
    g.shadowBlur = 0;
    g.globalAlpha = 0.85;
    g.fillStyle = col(s.hue, 70, 72);
    for (const p of [s.a, s.b]) {
      g.beginPath();
      g.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  function label(g, a, b, text, hue, alpha = 0.85) {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    let nx = -dy / L, ny = dx / L;
    if (ny > 0) { nx = -nx; ny = -ny; }          // keep label above the line
    g.save();
    g.font = '500 12px ui-sans-serif, system-ui, "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = hue == null ? `rgba(220,226,255,${alpha * 0.6})` : col(hue, 85, 75, alpha);
    g.fillText(text, mx + nx * 16, my + ny * 16);
    g.restore();
  }

  function labelString(g, s) {
    label(g, s.a, s.b, Music.label(s.midi, Strings.snap), s.hue);
  }

  // info: { ok, hue, text, width }
  function preview(g, a, b, info, now) {
    g.save();
    // pulsing anchor
    const pulse = 0.5 + 0.5 * Math.sin(now / 220);
    g.fillStyle = info && info.ok ? col(info.hue, 80, 70, 0.9) : 'rgba(220,226,255,0.7)';
    g.beginPath();
    g.arc(a.x, a.y, 3, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = info && info.ok ? col(info.hue, 80, 70, 0.25 + 0.2 * pulse) : 'rgba(220,226,255,0.25)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(a.x, a.y, 7 + 3 * pulse, 0, Math.PI * 2);
    g.stroke();

    if (b) {
      g.setLineDash([5, 6]);
      g.lineCap = 'round';
      g.lineWidth = info.ok ? info.width : 1;
      g.strokeStyle = info.ok ? col(info.hue, 80, 62, 0.6) : 'rgba(220,226,255,0.25)';
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      g.restore();
      label(g, a, b, info.text, info.ok ? info.hue : null, 0.9);
      return;
    }
    g.restore();
  }

  function ring(g, p, hue) {
    g.save();
    g.strokeStyle = col(hue, 80, 72, 0.7);
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(p.x, p.y, 8, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  function spawn(at, s, vel, t0) {
    const n = 3 + Math.round(7 * vel);
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const speed = 0.03 + Math.random() * 0.14 * (0.4 + vel);
      const spread = (Math.random() - 0.5) * 1.2;
      const tx = -s.ny, ty = s.nx;                     // along the string
      particles.push({
        x: at.x, y: at.y,
        vx: (s.nx * side + tx * spread) * speed,
        vy: (s.ny * side + ty * spread) * speed,
        t0, life: 380 + Math.random() * 320,
        hue: s.hue,
      });
    }
    if (particles.length > 400) particles.splice(0, particles.length - 400);
  }

  function drawParticles(g, now) {
    g.save();
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      const age = now - p.t0;
      if (age < 0) continue;
      if (age > p.life) { particles.splice(i, 1); continue; }
      const k = age / p.life;
      const dist = age * (1 - k * 0.5);               // ease out
      g.globalAlpha = (1 - k) * 0.8;
      g.fillStyle = col(p.hue, 90, 75);
      g.beginPath();
      g.arc(p.x + p.vx * dist, p.y + p.vy * dist, 1.3 * (1 - k * 0.5), 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  function trails(g, pointers, now) {
    g.save();
    g.lineCap = 'round';
    g.lineWidth = 1.5;
    for (const st of pointers.values()) {
      const h = st.hist;
      for (let i = 1; i < h.length; i++) {
        const age = now - h[i].t;
        if (age > 140) continue;
        g.strokeStyle = `rgba(220,226,255,${0.16 * (1 - age / 140)})`;
        g.beginPath();
        g.moveTo(h[i - 1].x, h[i - 1].y);
        g.lineTo(h[i].x, h[i].y);
        g.stroke();
      }
    }
    g.restore();
  }

  // ── strum ribbons: one thread through every pluck point of a sweep ──
  const RIBBON_LIFE = 420;
  const ribbons = [];

  function newRibbon() { const rb = { pts: [] }; ribbons.push(rb); return rb; }

  function drawRibbons(g, now) {
    g.save();
    g.lineCap = 'round';
    for (let i = ribbons.length - 1; i >= 0; i--) {
      const pts = ribbons[i].pts;
      if (!pts.length || now - pts[pts.length - 1].t > RIBBON_LIFE) { ribbons.splice(i, 1); continue; }
      for (let j = 1; j < pts.length; j++) {
        const a = pts[j - 1], b = pts[j];
        const age = now - b.t;
        if (age < 0) continue;                      // not sounding yet
        const k = 1 - age / RIBBON_LIFE;
        if (k <= 0) continue;
        const vel = (a.vel + b.vel) / 2;
        const alpha = (0.14 + 0.2 * vel) * k;
        const grad = g.createLinearGradient(a.x, a.y, b.x, b.y);
        grad.addColorStop(0, col(a.hue, 85, 72, alpha));
        grad.addColorStop(1, col(b.hue, 85, 72, alpha));
        g.strokeStyle = grad;
        g.lineWidth = (0.8 + 2.2 * (1 - vel)) * (0.6 + 0.4 * k);   // fast = thin and bright
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
    }
    g.restore();
  }

  // ── chord name that drifts up and fades ──
  let chord = null;
  function showChord(text, x, y, hue, now) {
    if (chord && now - chord.t0 < 250) Object.assign(chord, { text, hue });   // refine in place
    else chord = { text, x, y, hue, t0: now };
  }

  function drawChord(g, now) {
    if (!chord) return;
    const age = now - chord.t0, LIFE = 1300;
    if (age > LIFE) { chord = null; return; }
    const k = age / LIFE;
    const alpha = Math.min(1, age / 120) * (1 - k * k) * 0.85;
    g.save();
    g.font = '500 13px ui-sans-serif, system-ui, "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = col(chord.hue, 85, 78, alpha);
    g.fillText(chord.text, chord.x, chord.y - 22 * k);
    g.restore();
  }

  // ── light pools: each note leaves a dim pool of its colour that fades ──
  const pools = [];
  const POOL_FADE = 2500;                           // ms time constant
  let poolCanvas = null, pg = null;

  function addPool(at, s, vel, t0) {
    pools.push({
      x: at.x, y: at.y, t0, hue: s.hue,
      r: Math.min(280, Math.max(70, s.len * 0.4)) * (0.8 + 0.4 * vel),
      a0: 0.05 + 0.08 * vel,
    });
    if (pools.length > 80) pools.shift();
  }

  // Drawn at 1/8 resolution and scaled up: cheap, and the upscale blurs it.
  function drawPools(g, now, W, H) {
    for (let i = pools.length - 1; i >= 0; i--) {
      if (pools[i].a0 * Math.exp(-(now - pools[i].t0) / POOL_FADE) < 0.002) pools.splice(i, 1);
    }
    if (!pools.length) return;
    const S = 8, w = Math.ceil(W / S), h = Math.ceil(H / S);
    if (!poolCanvas || poolCanvas.width !== w || poolCanvas.height !== h) {
      poolCanvas = document.createElement('canvas');
      poolCanvas.width = w; poolCanvas.height = h;
      pg = poolCanvas.getContext('2d');
    }
    pg.globalCompositeOperation = 'source-over';
    pg.clearRect(0, 0, w, h);
    pg.globalCompositeOperation = 'lighter';
    for (const p of pools) {
      const age = now - p.t0;
      if (age < 0) continue;
      const a = p.a0 * Math.exp(-age / POOL_FADE) * Math.min(1, age / 80);
      const x = p.x / S, y = p.y / S, r = p.r / S;
      const grad = pg.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, col(p.hue, 80, 55, a));
      grad.addColorStop(1, col(p.hue, 80, 55, 0));
      pg.fillStyle = grad;
      pg.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.save();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(poolCanvas, 0, 0, W, H);
    g.restore();
  }

  // ── tuning ladder: ticks along the ray where each scale note lands ──
  function ladder(g, anchor, tip, curMidi, flashK, W, H) {
    const dx = tip.x - anchor.x, dy = tip.y - anchor.y, L = Math.hypot(dx, dy);
    if (L < 1) return;
    const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const maxL = Math.hypot(W, H);
    let best = null, bestD = Infinity;
    for (const m of Music.scaleNotes) {
      const d = Math.abs(m - curMidi);
      if (d < bestD) { bestD = d; best = m; }
    }
    g.save();
    g.lineCap = 'round';
    for (const m of Music.scaleNotes) {
      const len = Music.LENGTH_K / Music.midiToFreq(m);
      if (len < Strings.MIN_LEN || len > maxL) continue;
      const cur = m === best;
      const near = Math.abs(len - L);
      const alpha = cur ? 0.85 : 0.3 * Math.max(0, 1 - near / 260);
      if (alpha < 0.02) continue;
      const half = cur ? 6 + 3 * flashK : 3.5;
      const x = anchor.x + ux * len, y = anchor.y + uy * len;
      const c = col(Music.hue(m), 75, 72, alpha);
      g.strokeStyle = c;
      g.lineWidth = cur ? 1.5 : 1;
      g.shadowColor = c;
      g.shadowBlur = cur ? 3 + 10 * flashK : 0;
      g.beginPath();
      g.moveTo(x - nx * half, y - ny * half);
      g.lineTo(x + nx * half, y + ny * half);
      g.stroke();
    }
    g.restore();
  }

  return {
    drawString, labelString, preview, ring, spawn, drawParticles, trails,
    newRibbon, drawRibbons, showChord, drawChord, addPool, drawPools, ladder,
  };
})();

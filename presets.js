// Hidden tune presets (all public domain). Each tune is laid out as rows of
// strings, read left to right like sheet music: one string per note, spaced by
// the note's duration, so tracing the faint guide line at a steady speed plays
// it in rhythm. A glowing conductor traces it first; then the next note to play
// glows so you can follow along, and finishing the tune gets a little finale.
//
//   type "joy"              Ode to Joy (Beethoven)
//   press *                 Twinkle Twinkle Little Star
//   type "bday"             Happy Birthday
//   type "minuet"           Minuet in G (Petzold)
//   circle the mouse ~3×    Frère Jacques, as a two-voice round
//   type "amen"             Amazing Grace
//   type "edede"            Für Elise (you just typed its opening trill)
//   type "hohoho"           Jingle Bells
//   type "baa"              Mary Had a Little Lamb
//   type "night"            Brahms' Lullaby
//   type "mountain"         In the Hall of the Mountain King (loops, speeding up)
//   type the current year   Auld Lang Syne
//   right-click 3× fast     Pachelbel's Canon, as a three-voice canon
//   Enter                   replay the demo of the current tune

const Presets = (() => {
  const TUNES = {
    joy: {
      name: 'Ode to Joy', bpm: 120,
      rows: [
        'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:0.5 D4:2',
        'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:0.5 C4:2',
      ],
    },
    twinkle: {
      name: 'Twinkle Twinkle Little Star', bpm: 110,
      rows: [
        'C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2',
        'G4 G4 F4 F4 E4 E4 D4:2 G4 G4 F4 F4 E4 E4 D4:2',
        'C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2',
      ],
    },
    bday: {
      name: 'Happy Birthday', bpm: 100,
      rows: [
        'G4:0.75 G4:0.25 A4 G4 C5 B4:2 G4:0.75 G4:0.25 A4 G4 D5 C5:2',
        'G4:0.75 G4:0.25 G5 E5 C5 B4 A4:2 F5:0.75 F5:0.25 E5 C5 D5 C5:2',
      ],
    },
    minuet: {
      name: 'Minuet in G', bpm: 130,
      rows: [
        'D5 G4:0.5 A4:0.5 B4:0.5 C5:0.5 D5 G4 G4 E5 C5:0.5 D5:0.5 E5:0.5 F#5:0.5 G5 G4 G4',
        'C5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 B4 C5:0.5 B4:0.5 A4:0.5 G4:0.5 F#4 G4:0.5 A4:0.5 B4:0.5 G4:0.5 A4:3',
      ],
    },
    frere: {
      name: 'Frère Jacques', bpm: 120, voices: [0, 8],
      rows: [
        'C4 D4 E4 C4 C4 D4 E4 C4 E4 F4 G4:2 E4 F4 G4:2',
        'G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4 G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4 C4 G3 C4:2 C4 G3 C4:2',
      ],
    },
    grace: {
      name: 'Amazing Grace', bpm: 90,
      rows: [
        'D4 G4:2 B4:0.5 G4:0.5 B4:2 A4 G4:2 E4 D4:2',
        'D4 G4:2 B4:0.5 G4:0.5 B4:2 A4 D5:3',
      ],
    },
    elise: {
      name: 'Für Elise', bpm: 170,
      rows: [
        'E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4:1.5 C4:0.5 E4:0.5 A4:0.5 B4:1.5 E4:0.5 G#4:0.5 B4:0.5 C5:1.5',
        'E4:0.5 E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4:1.5 C4:0.5 E4:0.5 A4:0.5 B4:1.5 E4:0.5 C5:0.5 B4:0.5 A4:3',
      ],
    },
    jingle: {
      name: 'Jingle Bells', bpm: 150,
      rows: [
        'E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:0.5 E4:4',
        'F4 F4 F4:1.5 F4:0.5 F4 E4 E4 E4:0.5 E4:0.5 G4 G4 F4 D4 C4:4',
      ],
    },
    mary: {
      name: 'Mary Had a Little Lamb', bpm: 120,
      rows: [
        'E4 D4 C4 D4 E4 E4 E4:2 D4 D4 D4:2 E4 G4 G4:2',
        'E4 D4 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4:4',
      ],
    },
    lullaby: {
      name: 'Brahms’ Lullaby', bpm: 100,
      rows: [
        'E4:0.5 E4:0.5 G4:2 E4:0.5 E4:0.5 G4:2 E4:0.5 G4:0.5 C5 B4:1.5 A4:0.5 A4 G4:2',
        'D4:0.5 E4:0.5 F4 D4 D4:0.5 E4:0.5 F4:2 D4:0.5 F4:0.5 B4:0.5 A4:0.5 G4 B4 C5:3',
      ],
    },
    mountain: {
      name: 'In the Hall of the Mountain King', bpm: 96, loops: 4, accel: 0.45,
      rows: [
        'B3:0.5 C#4:0.5 D4:0.5 E4:0.5 F#4:0.5 D4:0.5 F#4 F4:0.5 C#4:0.5 F4 E4:0.5 C4:0.5 E4',
        'B3:0.5 C#4:0.5 D4:0.5 E4:0.5 F#4:0.5 D4:0.5 F#4:0.5 B4:0.5 A4:0.5 F#4:0.5 D4:0.5 F#4:0.5 A4:2',
      ],
    },
    auld: {
      name: 'Auld Lang Syne', bpm: 84,
      rows: [
        'G4 C5:1.5 C5:0.5 C5 E5 D5:1.5 C5:0.5 D5 E5 C5:1.5 C5:0.5 E5 G5 A5:3',
        'A5 G5:1.5 E5:0.5 E5 C5 D5:1.5 C5:0.5 D5 E5 C5:1.5 A4:0.5 A4 G4 C5:3',
      ],
    },
    canon: {
      name: 'Pachelbel’s Canon', bpm: 72, voices: [0, 8, 16],
      rows: [
        'F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2',
        'D5:2 C#5:2 B4:2 A4:2 G4:2 F#4:2 G4:2 E4:2',
      ],
    },
  };

  const VOICE_HUES = [200, 320, 45];
  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function parseRow(row) {
    return row.trim().split(/\s+/).map(tok => {
      const [note, dur] = tok.split(':');
      const m = /^([A-G])(#|b)?(\d)$/.exec(note);
      const midi = 12 * (+m[3] + 1) + STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
      return { midi, dur: dur ? +dur : 1 };
    });
  }

  const lenOf = m => Music.LENGTH_K / Music.midiToFreq(m);
  let preset = null;

  function spawn(key) {
    const tune = TUNES[key];
    Sound.init();
    const W = App.W;
    let H = App.H;
    const rows = tune.rows.map(parseRow);
    const all = rows.flat();
    const lo = Math.min(...all.map(n => n.midi)), hi = Math.max(...all.map(n => n.midi));
    const beatsOf = r => r.reduce((a, n) => a + n.dur, 0);

    // Narrow screens (phones): wrap long rows at the note nearest their middle
    // until strings are at least a finger apart.
    const rowW = Math.min(W - (W < 600 ? 36 : 140), 1150);
    const MIN_BEAT_PX = 34;
    while (rowW / Math.max(...rows.map(beatsOf)) < MIN_BEAT_PX) {
      let i = 0;
      rows.forEach((r, j) => { if (beatsOf(r) > beatsOf(rows[i])) i = j; });
      const r = rows[i];
      if (r.length < 2) break;
      const half = beatsOf(r) / 2;
      let acc = 0, k = 0;
      for (; k < r.length - 2; k++) { acc += r[k].dur; if (acc >= half) break; }
      rows.splice(i, 1, r.slice(0, k + 1), r.slice(k + 1));
    }

    // Transpose by octaves: as low as fits vertically (longer strings sound
    // richer), but never above E6 unless a small screen needs it.
    // On touch screens, keep clear of the button bar along the bottom if the
    // tune still fits that way; otherwise use the full height.
    const fit = avail => {
      for (const k of [-12, 0, 12, 24]) {
        const rh = lenOf(lo + k) + 44;
        if (hi + k <= (W < 600 ? 93 : 88) && rh * rows.length <= avail * 0.88) return { shift: k, rowH: rh };
      }
      return null;
    };
    const reserve = document.body.classList.contains('touch') ? 64 : 0;
    let best = fit(H - reserve);
    if (best) H -= reserve;
    else best = fit(H) || { shift: 24, rowH: lenOf(lo + 24) + 44 };
    const shift = best.shift, rowH = best.rowH;

    const beats = rows.map(beatsOf);
    const beatPx = Math.min(70, rowW / Math.max(...beats));
    const beatMs = 60000 / tune.bpm;
    const top = (H - rowH * rows.length) / 2;

    App.pushUndo();
    App.reset();
    Strings.clear();

    // strings + the (time, x, y) keyframes the conductor passes through
    const strings = [], keys = [];
    let t = 0;
    rows.forEach((row, r) => {
      const yc = top + rowH * (r + 0.5);
      let x = (W - beats[r] * beatPx) / 2;
      for (const n of row) {
        const midi = n.midi + shift, len = lenOf(midi);
        strings.push(Strings.add({ x, y: yc - len / 2 }, { x, y: yc + len / 2 }, midi));
        keys.push({ t, x, y: yc, row: r, dur: n.dur });
        x += n.dur * beatPx;
        t += n.dur * beatMs;
      }
    });

    // The path between consecutive notes. Inside a row it's a straight line.
    // Between rows it drops into the gap below (no strings there), runs back
    // left, and comes up just before the next row's first string.
    const legs = [];
    const first = keys[0];
    legs.push({ t0: first.t - beatMs * 0.5, t1: first.t, pts: [{ x: first.x - beatPx * 0.5, y: first.y }, first] });
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      let pts;
      if (a.row === b.row) {
        pts = [a, b];
      } else {
        const gapY = a.y + rowH / 2, out = a.x + beatPx * 0.3, inn = b.x - beatPx * 0.3;
        pts = [a, { x: out, y: a.y }, { x: out, y: gapY }, { x: inn, y: gapY }, { x: inn, y: b.y }, b];
      }
      legs.push({ t0: a.t, t1: b.t, pts });
    }
    const end = keys[keys.length - 1];
    legs.push({ t0: end.t, t1: end.t + end.dur * beatMs, pts: [end, { x: end.x + end.dur * beatPx, y: end.y }] });

    preset = { key, tune, strings, legs, beatMs };
    startDemo();
    App.toast(`♪ ${tune.name} · trace the line`);
  }

  function startDemo() {
    const offsets = preset.tune.voices || [0];
    preset.startAt = performance.now() + 700;
    preset.voices = offsets.map((beats, i) => ({
      delay: beats * preset.beatMs, scoreT: null, loop: 0, done: false,
      hue: VOICE_HUES[i % VOICE_HUES.length], trail: [], prev: null,
    }));
    preset.follow = false;
    preset.next = 0;
  }

  // position along a polyline at fraction f of its length
  function along(pts, f) {
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    let d = f * total;
    for (let i = 1; i < pts.length; i++) {
      const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      if (d <= seg || i === pts.length - 1) {
        const k = seg ? Math.min(1, d / seg) : 0;
        return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k };
      }
      d -= seg;
    }
    return pts[pts.length - 1];
  }

  function conductorAt(t) {
    for (const leg of preset.legs) {
      if (t <= leg.t1) return along(leg.pts, Math.max(0, (t - leg.t0) / Math.max(1, leg.t1 - leg.t0)));
    }
    return null;
  }

  function updateVoice(v, now, dt) {
    if (v.done || now < preset.startAt + v.delay) return;
    const legs = preset.legs, T0 = legs[0].t0, T1 = legs[legs.length - 1].t1;
    if (v.scoreT == null) v.scoreT = T0;
    const loops = preset.tune.loops || 1;
    const rate = 1 + (preset.tune.accel || 0) * (v.loop + (v.scoreT - T0) / (T1 - T0));
    v.scoreT += dt * rate;
    if (v.scoreT > T1) {
      v.loop++;
      v.prev = null; v.trail = [];
      if (v.loop >= loops) { v.done = true; return; }
      v.scoreT = T0;
    }
    const p = conductorAt(v.scoreT);
    if (!p) return;
    const cur = { x: p.x, y: p.y, t: now };
    if (v.prev) {
      const hits = App.sweep(v.prev, cur, { vx: (cur.x - v.prev.x) / dt, vy: (cur.y - v.prev.y) / dt },
        { velMin: 0.4, velMax: 0.5 });
      if (hits.length) v.hue = hits[hits.length - 1].s.hue;
    }
    v.prev = cur;
    v.trail.push(cur);
    while (v.trail.length && now - v.trail[0].t > 320) v.trail.shift();
  }

  function update(now, dt) {
    if (!preset) return;
    if (!preset.strings.every(s => Strings.list.includes(s))) { preset = null; return; }   // edited away
    for (const v of preset.voices) updateVoice(v, now, dt);
    if (!preset.follow && preset.next === 0 && preset.voices.every(v => v.done)) preset.follow = true;
  }

  // ── follow along: the next note glows; finishing plays a finale ──
  function onUserPluck(s) {
    if (!preset || !preset.follow) return;
    const st = preset.strings;
    if (s === st[preset.next]) preset.next++;
    else if (s === st[0]) preset.next = 1;          // starting over
    else return;
    if (preset.next >= st.length) {
      preset.follow = false;
      const last = st[st.length - 1];
      Extras.ripple({ x: (last.a.x + last.b.x) / 2, y: (last.a.y + last.b.y) / 2 });
      App.toast('✦ bravo ✦ · Enter to hear it again');
    }
  }

  function drawBehind(g) {
    if (!preset) return;
    g.save();
    g.setLineDash([2, 7]);
    g.lineCap = 'round';
    g.lineWidth = 1;
    for (const leg of preset.legs) {
      g.strokeStyle = leg.pts.length > 2 ? 'rgba(220,226,255,0.06)' : 'rgba(220,226,255,0.13)';
      g.beginPath();
      g.moveTo(leg.pts[0].x, leg.pts[0].y);
      for (let i = 1; i < leg.pts.length; i++) g.lineTo(leg.pts[i].x, leg.pts[i].y);
      g.stroke();
    }
    g.restore();
  }

  function drawFront(g, now) {
    if (!preset) return;
    g.save();
    g.lineCap = 'round';

    // the next note to play, when following along
    if (preset.follow && preset.next < preset.strings.length) {
      const s = preset.strings[preset.next];
      const pulse = 0.5 + 0.5 * Math.sin(now / 200);
      const c = `hsla(${s.hue},90%,75%,`;
      g.strokeStyle = c + (0.25 + 0.3 * pulse) + ')';
      g.shadowColor = c + '1)';
      g.shadowBlur = 6 + 8 * pulse;
      g.lineWidth = s.width + 2;
      g.beginPath(); g.moveTo(s.a.x, s.a.y); g.lineTo(s.b.x, s.b.y); g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = c + (0.5 + 0.4 * pulse) + ')';
      const topY = Math.min(s.a.y, s.b.y);
      g.beginPath(); g.arc(s.a.x, topY - 10 - 3 * pulse, 2.5, 0, Math.PI * 2); g.fill();
    }

    for (const v of preset.voices) {
      for (let i = 1; i < v.trail.length; i++) {
        const k = 1 - (now - v.trail[i].t) / 320;
        g.strokeStyle = `hsla(${v.hue},85%,72%,${0.35 * k})`;
        g.lineWidth = 2 * k;
        g.beginPath(); g.moveTo(v.trail[i - 1].x, v.trail[i - 1].y); g.lineTo(v.trail[i].x, v.trail[i].y); g.stroke();
      }
      if (!v.prev) continue;
      const c = `hsla(${v.hue},85%,75%,0.95)`;
      g.fillStyle = c;
      g.shadowColor = c;
      g.shadowBlur = 10;
      g.beginPath(); g.arc(v.prev.x, v.prev.y, 3.5, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
    }
    g.restore();
  }

  // ── triggers ──
  const WORDS = {
    joy: 'joy', bday: 'bday', minuet: 'minuet', amen: 'grace', edede: 'elise',
    hohoho: 'jingle', baa: 'mary', night: 'lullaby', mountain: 'mountain',
    [String(new Date().getFullYear())]: 'auld',
  };
  let typed = '', typedT = 0;

  function key(rawKey) {
    if (rawKey === '*') { spawn('twinkle'); return; }
    if (rawKey === 'Enter') { if (preset) { startDemo(); App.toast(`♪ ${preset.tune.name}`); } return; }
    if (rawKey.length !== 1 || !/[a-z0-9]/i.test(rawKey)) return;
    const now = performance.now();
    if (now - typedT > 1500) typed = '';
    typedT = now;
    typed = (typed + rawKey.toLowerCase()).slice(-10);
    for (const w in WORDS) {
      if (typed.endsWith(w)) { typed = ''; spawn(WORDS[w]); return; }
    }
  }

  // Three quick right-clicks: a canon (each click also fires a ripple).
  const rClicks = [];
  function rightClick(t) {
    rClicks.push(t);
    while (rClicks.length && t - rClicks[0] > 900) rClicks.shift();
    if (rClicks.length >= 3) { rClicks.length = 0; spawn('canon'); }
  }

  // Three quick circles with the mouse: sum the turning angle of recent motion.
  let gLast = null, gHeading = null, gFired = -1e9;
  const turns = [];
  function motion(p) {
    if (!gLast) { gLast = p; return; }
    const dx = p.x - gLast.x, dy = p.y - gLast.y;
    if (dx * dx + dy * dy < 36) return;            // wait for ~6px of travel
    const h = Math.atan2(dy, dx);
    if (gHeading != null) {
      const d = Math.atan2(Math.sin(h - gHeading), Math.cos(h - gHeading));
      if (Math.abs(d) < 2.2) turns.push({ t: p.t, d });   // ignore back-and-forth strumming
    }
    gHeading = h; gLast = p;
    while (turns.length && p.t - turns[0].t > 2500) turns.shift();
    let sum = 0;
    for (const x of turns) sum += x.d;
    if (Math.abs(sum) >= Math.PI * 5.5 && p.t - gFired > 3000) {   // ~3 loops, either direction
      turns.length = 0;
      gFired = p.t;
      spawn('frere');
    }
  }
  function motionReset() { gLast = null; gHeading = null; }

  return { key, motion, motionReset, rightClick, onUserPluck, update, drawBehind, drawFront, spawn, TUNES };
})();

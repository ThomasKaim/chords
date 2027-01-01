// String model, tuning and geometry.

const Music = (() => {
  const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const PENTATONIC = [0, 2, 4, 7, 9];     // C major / A minor pentatonic
  const LENGTH_K = 88000;                 // Hz·px: a 400px string is ~A3 (f ∝ 1/L)
  const F_MIN = 55, F_MAX = 1760;

  const pc = m => ((Math.round(m) % 12) + 12) % 12;
  const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);
  const freqToMidi = f => 69 + 12 * Math.log2(f / 440);

  function snapToScale(m) {
    let best = Math.round(m), bestD = Infinity;
    for (let c = Math.floor(m) - 3; c <= Math.ceil(m) + 3; c++) {
      if (!PENTATONIC.includes(pc(c))) continue;
      const d = Math.abs(c - m);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  function pitchForLength(len, snap) {
    const f = Math.min(F_MAX, Math.max(F_MIN, LENGTH_K / Math.max(len, 1)));
    let midi = freqToMidi(f);
    if (snap) midi = snapToScale(midi);
    return { freq: snap ? midiToFreq(midi) : f, midi };
  }

  function label(midi, snap) {
    const r = Math.round(midi);
    const name = NAMES[pc(r)] + (Math.floor(r / 12) - 1);
    if (snap) return name;
    const cents = Math.round((midi - r) * 100);
    return cents ? `${name} ${cents > 0 ? '+' : '−'}${Math.abs(cents)}¢` : name;
  }

  // Same note name = same colour in every octave; free pitches blend between.
  const hue = midi => ((((midi % 12) + 12) % 12) * 30 + 200) % 360;

  // Seconds for the fundamental to fall ~60 dB. Low strings ring longer.
  const sustain = f => 3.5 * Math.pow(220 / f, 0.4);

  const inScale = m => PENTATONIC.includes(pc(m));

  // Every scale note the string-length range can reach (for the tuning ladder).
  const scaleNotes = [];
  for (let m = Math.ceil(freqToMidi(F_MIN)); m <= Math.floor(freqToMidi(F_MAX)); m++) {
    if (inScale(m)) scaleNotes.push(m);
  }

  // Chord templates: intervals above the root.
  const CHORDS = [
    [[0, 4, 7], ''], [[0, 3, 7], 'm'], [[0, 2, 7], 'sus2'], [[0, 5, 7], 'sus4'],
    [[0, 3, 6], 'dim'], [[0, 4, 8], 'aug'],
    [[0, 4, 7, 9], '6'], [[0, 3, 7, 9], 'm6'], [[0, 4, 7, 10], '7'], [[0, 4, 7, 11], 'maj7'],
    [[0, 3, 7, 10], 'm7'], [[0, 2, 4, 7], 'add9'], [[0, 2, 3, 7], 'm(add9)'],
    [[0, 5, 7, 10], '7sus4'], [[0, 2, 7, 9], '6sus2'],
    [[0, 2, 4, 7, 9], '6/9'], [[0, 3, 5, 7, 10], 'm11'], [[0, 2, 4, 7, 10], '9'],
    [[0, 2, 3, 7, 10], 'm9'], [[0, 2, 4, 7, 11], 'maj9'],
  ].map(([iv, name]) => [iv.join(), name]);

  // Name a set of pitch classes. The lowest note decides the root when it can;
  // otherwise it becomes a slash chord (e.g. Am7 voiced over C reads "C6").
  function chordName(pcs, bass) {
    const set = [...new Set(pcs)];
    if (set.length < 3) return null;
    const match = root => {
      const key = set.map(p => (p - root + 12) % 12).sort((a, b) => a - b).join();
      const c = CHORDS.find(([k]) => k === key);
      return c ? NAMES[root] + c[1] : null;
    };
    const direct = match(bass);
    if (direct) return direct;
    for (const r of set) {
      if (r === bass) continue;
      const n = match(r);
      if (n) return `${n}/${NAMES[bass]}`;
    }
    return null;
  }

  return {
    pitchForLength, label, hue, sustain, midiToFreq, freqToMidi, inScale, chordName, pc,
    scaleNotes, LENGTH_K,
  };
})();

const Strings = (() => {
  const MIN_LEN = 24;
  const list = [];
  let nextId = 1;
  let snap = true;

  function retune(s) {
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
    s.len = Math.hypot(dx, dy);
    const L = s.len || 1;
    s.nx = -dy / L; s.ny = dx / L;           // unit normal
    // preset strings keep an exact note (even off-scale) until they're dragged
    const p = s.fixedMidi != null
      ? { midi: s.fixedMidi, freq: Music.midiToFreq(s.fixedMidi) }
      : Music.pitchForLength(s.len, snap);
    s.freq = p.freq; s.midi = p.midi;
    s.hue = Music.hue(p.midi);
    // lower notes get thicker strings
    const k = Math.min(1, Math.max(0, (p.midi - 33) / 60));
    s.width = 2.6 - 1.5 * k;
  }

  function make(a, b, fixedMidi = null) {
    const s = { id: nextId++, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, lastPluck: -1e9, vib: null, fixedMidi };
    retune(s);
    return s;
  }

  function add(a, b, fixedMidi = null) { const s = make(a, b, fixedMidi); list.push(s); return s; }
  function remove(s) { const i = list.indexOf(s); if (i >= 0) list.splice(i, 1); }
  function clear() { list.length = 0; }
  function restore(snapshot) { clear(); for (const d of snapshot) add(d.a, d.b, d.fixedMidi); }
  function snapshot() { return list.map(s => ({ a: { ...s.a }, b: { ...s.b }, fixedMidi: s.fixedMidi })); }

  function setSnap(on) { snap = on; list.forEach(retune); }

  // Start the visual vibration: a triangle bent at the pluck point,
  // expressed as a sum of standing-wave modes so it evolves naturally.
  function excite(s, vel, u, t0) {
    const p = Math.min(0.97, Math.max(0.03, u));
    const visF = Math.min(10, Math.max(3, 6 * Math.pow(220 / s.freq, 0.3)));
    const coeffs = [];
    for (let k = 1; k <= 6 && k * visF < 30; k++) {
      coeffs.push(2 * Math.sin(k * Math.PI * p) / (k * k * Math.PI * Math.PI * p * (1 - p)));
    }
    s.vib = {
      t0, vel, coeffs,
      w: 2 * Math.PI * visF,
      amp: 1.2 + vel * Math.min(16, s.len * 0.05),
      decay: 6.9 / Music.sustain(s.freq) * 1.6,
    };
  }

  // Segment p→q against segment a→b. Returns {t (along pq), u (along ab)} or null.
  function intersect(p, q, a, b) {
    const rx = q.x - p.x, ry = q.y - p.y, sx = b.x - a.x, sy = b.y - a.y;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) return null;
    const apx = a.x - p.x, apy = a.y - p.y;
    const t = (apx * sy - apy * sx) / den;
    const u = (apx * ry - apy * rx) / den;
    // ignore the very ends so touching an anchor doesn't pluck
    if (t < 0 || t > 1 || u < 0.01 || u > 0.99) return null;
    return { t, u };
  }

  function nearestEndpoint(p, r) {
    let best = null, bestD = r;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      for (const end of ['a', 'b']) {
        const d = Math.hypot(s[end].x - p.x, s[end].y - p.y);
        if (d <= bestD) { bestD = d; best = { s, end }; }
      }
    }
    return best;
  }

  // Nearest string body (not near its ends).
  function nearestString(p, r) {
    let best = null, bestD = r;
    for (const s of list) {
      if (s.len < 1) continue;
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      const u = ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / (s.len * s.len);
      if (u * s.len < 12 || (1 - u) * s.len < 12) continue;
      const d = Math.abs((p.x - s.a.x) * s.nx + (p.y - s.a.y) * s.ny);
      if (d <= bestD) { bestD = d; best = s; }
    }
    return best;
  }

  return {
    MIN_LEN, list, add, remove, clear, restore, snapshot, retune, excite,
    intersect, nearestEndpoint, nearestString, setSnap,
    get snap() { return snap; },
  };
})();

// Plucked-string synthesis (Karplus-Strong) rendered into a buffer per pluck,
// through a shared tone filter, reverb and a zero-latency soft limiter.

const Sound = (() => {
  let ctx = null, bus = null;
  const voices = [];
  const MAX_VOICES = 32;

  function makeImpulse(seconds) {
    const sr = ctx.sampleRate, len = Math.floor(sr * seconds);
    const ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += 0.25 * ((Math.random() * 2 - 1) - lp);      // dark, smooth tail
        d[i] = lp * Math.pow(1 - t, 3) * (i < sr * 0.015 ? i / (sr * 0.015) : 1);
      }
    }
    return ir;
  }

  // tanh soft clipper: tames loud strums without the lookahead delay
  // that DynamicsCompressorNode adds.
  function softClipCurve() {
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(x * 1.4) / Math.tanh(1.4);
    }
    return c;
  }

  // ── unlocking audio on phones ──
  // Browsers only start audio inside certain gestures (a tap's *end*, a click,
  // a key press; a touch's start doesn't count). And on iPhones without the
  // audioSession API the ringer/silent switch mutes Web Audio unless an HTML
  // <audio> element is playing, so we loop a silent one.
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
                (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let silentEl = null;

  function silentWavUrl() {
    const n = 800, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    str(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);   // 8-bit silence
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }

  function unlock() {
    init();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      try { ctx.resume(); } catch (_) {}
      try {                                   // a silent buffer inside the gesture
        const s = ctx.createBufferSource();
        s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        s.connect(ctx.destination);
        s.start(0);
      } catch (_) {}
    }
    if (isIOS && !navigator.audioSession) {
      if (!silentEl) {
        silentEl = document.createElement('audio');
        silentEl.src = silentWavUrl();
        silentEl.loop = true;
        silentEl.setAttribute('playsinline', '');
        silentEl.setAttribute('x-webkit-airplay', 'deny');
      }
      if (silentEl.paused && document.visibilityState === 'visible') {
        const p = silentEl.play();
        if (p && p.catch) p.catch(() => {});
      }
    }
  }

  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
  // don't leave the silent track "playing" (and on the lock screen) in the background
  document.addEventListener('visibilitychange', () => {
    if (silentEl && document.visibilityState !== 'visible') silentEl.pause();
  });

  function init() {
    // iOS: also 'interrupted' after a call or when the app was in the background
    if (ctx) { if (ctx.state !== 'running') { try { ctx.resume(); } catch (_) {} } return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // iOS 17+: play through the ringer/silent switch like a music app would
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {}
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (_) { ctx = new AC(); }

    // Note: no connect() chaining below. Older Safari returns undefined from
    // connect(), which would throw and silently leave the app with no sound.
    const clip = ctx.createWaveShaper();
    clip.curve = softClipCurve();
    const out = ctx.createGain();
    out.gain.value = 0.9;
    clip.connect(out);
    out.connect(ctx.destination);

    const pre = ctx.createGain();
    pre.gain.value = 0.8;
    pre.connect(clip);

    // everything enters here: trim rumble, roll off harsh top end
    bus = ctx.createBiquadFilter();
    bus.type = 'highpass';
    bus.frequency.value = 40;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 5200;
    tone.Q.value = 0.5;
    bus.connect(tone);

    const verb = ctx.createConvolver();
    verb.buffer = makeImpulse(2.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.32;

    tone.connect(pre);
    tone.connect(verb);
    verb.connect(wet);
    wet.connect(pre);
  }

  // freq Hz, vel 0..1, pos 0..1 along the string, pan -1..1, delay seconds
  function pluck(freq, vel, pos, pan, delay = 0) {
    if (!ctx) return;
    if (ctx.state !== 'running') ctx.resume();
    const sr = ctx.sampleRate;

    // Loop delay is N + 1 samples (the 3-tap filter below adds exactly one).
    // Round down to an integer and correct the tuning with playbackRate.
    const P = Math.max(3, Math.floor(sr / freq));
    const N = P - 1;
    const f0 = sr / P;
    const T = Music.sustain(freq);
    const len = Math.floor(sr * (T + 0.15));
    const buf = ctx.createBuffer(1, len, sr);
    const y = buf.getChannelData(0);

    // Excitation: mostly a smooth triangle bent at the pluck point (like a
    // real finger pluck), plus a little filtered noise for texture.
    const pp = Math.min(0.5, Math.max(0.08, Math.min(pos, 1 - pos)));
    const apex = Math.max(1, Math.round(pp * P));
    const noiseMix = 0.12 + 0.2 * vel;
    const a = 0.08 + 0.3 * vel;              // noise low-pass: harder = brighter
    let lp1 = 0, lp2 = 0, mean = 0;
    const exc = new Float32Array(P);
    for (let i = 0; i < P; i++) {
      const tri = i < apex ? i / apex : (P - i) / (P - apex);
      lp1 += a * ((Math.random() * 2 - 1) - lp1);
      lp2 += a * (lp1 - lp2);
      exc[i] = tri * (1 - noiseMix) + lp2 * 3 * noiseMix;
      mean += exc[i];
    }
    mean /= P;
    let peak = 1e-6;
    for (let i = 0; i < P; i++) { exc[i] -= mean; peak = Math.max(peak, Math.abs(exc[i])); }
    for (let i = 0; i < P; i++) y[i] = exc[i] / peak * 0.6;

    // Karplus-Strong loop with a symmetric 3-tap low-pass [c, 1-2c, c].
    // Bigger c = more damping of highs = warmer. Harder plucks stay a bit brighter.
    const c = 0.24 - 0.08 * vel;
    const rho = Math.min(0.99995, Math.pow(10, -3 / (f0 * T)));
    for (let n = P; n < len; n++) {
      const j = n - P;                       // y[j+1], y[j], y[j-1]: centre at n-P
      const y0 = y[j], yA = y[j + 1], yB = j > 0 ? y[j - 1] : y[j];
      y[n] = rho * (c * yA + (1 - 2 * c) * y0 + c * yB);
    }

    // 2.5ms fade-in removes the click of the first sample
    const ramp = Math.floor(sr * 0.0025);
    for (let i = 0; i < ramp; i++) y[i] *= i / ramp;
    const fade = Math.floor(sr * 0.12);
    for (let i = 0; i < fade; i++) y[len - 1 - i] *= i / fade;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = (freq / f0) * Math.pow(2, (Math.random() - 0.5) * 0.003);

    const g = ctx.createGain();
    g.gain.value = 0.75 * (0.08 + 0.92 * Math.pow(vel, 1.3));

    src.connect(g);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(bus);
    } else {
      g.connect(bus);
    }

    src.start(delay > 0 ? ctx.currentTime + delay : 0);

    const v = { src, g };
    voices.push(v);
    src.onended = () => { const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); };

    while (voices.length > MAX_VOICES) {
      const old = voices.shift();
      const now = ctx.currentTime;
      old.g.gain.setTargetAtTime(0, now, 0.015);
      try { old.src.stop(now + 0.1); } catch (_) {}
    }
  }

  return {
    init: unlock, pluck,
    get status() { return { ctx: ctx ? ctx.state : 'none', silentTrack: silentEl ? !silentEl.paused : null }; },
  };
})();

// Input handling and the frame loop.

(() => {
  const canvas = document.getElementById('stage');
  const g = canvas.getContext('2d');
  const hint = document.getElementById('hint');
  const snapEl = document.getElementById('snap');

  const COOLDOWN = 40;      // ms before the same string can re-trigger
  const HIST_MS = 160;      // pointer history kept for speed + trail
  const VEL_WINDOW = 30;    // ms window used to measure sweep speed
  const SPEED_FULL = 2.2;   // px/ms across the string = full volume
  const DRAG_CREATE = 20;   // px: press-drag-release also makes a string

  let W = 0, H = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    // Set the display size here too, not only in CSS: if the canvas ever shows
    // at its pixel size (W × dpr), drawing drifts right/down from the finger.
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  const pointers = new Map();   // pointerId -> { hist: [{x,y,t}], tap }
  let placing = null;           // { a, pointerId, downPos }
  let dragging = null;          // { s, end, pointerId, lastMidi, lastRetrig }
  let cursor = null;
  let shiftDown = false;
  const undoStack = [];

  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const panFor = x => clamp((x / W) * 2 - 1, -1, 1) * 0.6;

  function pushUndo() {
    undoStack.push(Strings.snapshot());
    if (undoStack.length > 100) undoStack.shift();
  }
  function undo() {
    if (dragging) return;
    if (placing) { placing = null; return; }
    const snap = undoStack.pop();
    if (snap) Strings.restore(snap);
  }

  // Shift: snap the angle from the anchor to 15° steps.
  function constrain(anchor, p) {
    if (!shiftDown) return { x: p.x, y: p.y };
    const dx = p.x - anchor.x, dy = p.y - anchor.y, L = Math.hypot(dx, dy);
    const step = Math.PI / 12;
    const ang = Math.round(Math.atan2(dy, dx) / step) * step;
    return { x: anchor.x + L * Math.cos(ang), y: anchor.y + L * Math.sin(ang) };
  }

  function finishPlacing(p) {
    const b = constrain(placing.a, p);
    if (dist(placing.a, b) >= Strings.MIN_LEN) {
      pushUndo();
      Strings.add(placing.a, b);
    }
    placing = null;
  }

  function pluck(s, vel, u, delay, at) {
    Sound.pluck(s.freq, vel, u, panFor(at.x), delay);
    const t0 = performance.now() + delay * 1000;
    Strings.excite(s, vel, u, t0);
    s.bend = 0;
    Render.spawn(at, s, vel, t0);
    Render.addPool(at, s, vel, t0);
  }

  function pluckMiddle(s, vel) {
    const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
    s.lastPluck = performance.now();
    pluck(s, vel, 0.5, 0, mid);
  }

  // Sweep speed over the last ~30ms, as a vector in px/ms.
  function velocityAt(hist, p) {
    let ref = null;
    for (let i = hist.length - 1; i >= 0; i--) {
      ref = hist[i];
      if (p.t - ref.t >= VEL_WINDOW) break;
    }
    if (!ref) return { vx: 0, vy: 0 };
    const dt = Math.max(4, p.t - ref.t);
    return { vx: (p.x - ref.x) / dt, vy: (p.y - ref.y) / dt };
  }

  // Pluck a string at fraction u along it, ignoring the cooldown.
  function pluckAt(s, vel, u) {
    const at = { x: s.a.x + (s.b.x - s.a.x) * u, y: s.a.y + (s.b.y - s.a.y) * u };
    s.lastPluck = performance.now();
    pluck(s, vel, u, 0, at);
  }

  // Did anything moving from prev to p (with velocity v, px/ms) cross strings?
  // Used by the pointer and by the hidden extras (rain, picks).
  // opts.batch.first = time of the first crossing in an event batch: that note
  // plays immediately, later ones keep their real spacing after it.
  function sweep(prev, p, v, opts = {}) {
    if (prev.x === p.x && prev.y === p.y) return [];
    const hits = [];
    for (const s of Strings.list) {
      if (dragging && dragging.s === s) continue;
      const h = Strings.intersect(prev, p, s.a, s.b);
      if (h) hits.push({ s, t: h.t, u: h.u });
    }
    if (!hits.length) return hits;
    hits.sort((x, y) => x.t - y.t);

    const plucked = [];
    for (const h of hits) {
      const s = h.s;
      const hitTime = prev.t + h.t * (p.t - prev.t);
      if (hitTime - s.lastPluck < COOLDOWN) continue;
      s.lastPluck = hitTime;
      // only the motion across the string counts, like a real pluck
      const perp = Math.abs(v.vx * s.nx + v.vy * s.ny);
      const vel = clamp(perp / SPEED_FULL * (opts.velScale || 1), opts.velMin || 0, opts.velMax || 1);
      let delay = 0;
      if (opts.batch) {
        if (opts.batch.first == null) opts.batch.first = hitTime;
        delay = clamp((hitTime - opts.batch.first) / 1000, 0, 0.04);
      }
      const at = { x: prev.x + h.t * (p.x - prev.x), y: prev.y + h.t * (p.y - prev.y) };
      pluck(s, vel, h.u, delay, at);
      plucked.push({ s, vel, u: h.u, at, time: hitTime });
      if (opts.first) break;
    }
    return plucked;
  }

  const RIBBON_GAP = 120;   // ms without a hit before a strum's ribbon ends
  const CHORD_WINDOW = 250; // notes this close together count as one chord
  const recentNotes = [];
  let lastChord = '', lastChordT = -1e9;

  function strum(prev, p, st, batch) {
    // fingers swipe slower than a mouse flicks, so they reach full volume sooner
    const hits = sweep(prev, p, velocityAt(st.hist, p), { batch, velScale: st.touch ? 1.6 : 1 });
    if (!hits.length) return;
    const now = performance.now();
    for (const h of hits) {
      Extras.onUserPluck(h.s, h.vel, h.u, h.time);
      Presets.onUserPluck(h.s);

      // ribbon through this strum's pluck points
      if (!st.ribbon || h.time - st.ribbonT > RIBBON_GAP) st.ribbon = Render.newRibbon();
      st.ribbonT = h.time;
      const t = now + (h.time - (batch.first ?? h.time));
      st.ribbon.pts.push({ x: h.at.x, y: h.at.y, hue: h.s.hue, vel: h.vel, t });

      recentNotes.push({ midi: Math.round(h.s.midi), x: h.at.x, y: h.at.y, t: h.time });
    }
    nameChord(hits[hits.length - 1].time);
  }

  function nameChord(t) {
    while (recentNotes.length && t - recentNotes[0].t > CHORD_WINDOW) recentNotes.shift();
    if (recentNotes.length < 3) return;
    let bass = recentNotes[0];
    for (const n of recentNotes) if (n.midi < bass.midi) bass = n;
    const name = Music.chordName(recentNotes.map(n => Music.pc(n.midi)), Music.pc(bass.midi));
    if (!name) return;
    const now = performance.now();
    if (name === lastChord && now - lastChordT < 700) return;
    lastChord = name; lastChordT = now;
    let cx = 0, top = Infinity;
    for (const n of recentNotes) { cx += n.x; top = Math.min(top, n.y); }
    Render.showChord(name, cx / recentNotes.length, top - 20, Music.hue(bass.midi), now);
  }

  // Finger tension: the string nearest the cursor bows toward it, never past it.
  const BEND_RANGE = 22;
  function updateBend(dt) {
    let target = null, sd = 0, tu = 0.5;
    if (cursor && !dragging) {
      let best = BEND_RANGE;
      for (const s of Strings.list) {
        if (s.len < Strings.MIN_LEN) continue;
        const u = ((cursor.x - s.a.x) * (s.b.x - s.a.x) + (cursor.y - s.a.y) * (s.b.y - s.a.y)) / (s.len * s.len);
        if (u < 0.04 || u > 0.96) continue;
        const d = (cursor.x - s.a.x) * s.nx + (cursor.y - s.a.y) * s.ny;
        if (Math.abs(d) < best) { best = Math.abs(d); target = s; sd = d; tu = u; }
      }
    }
    for (const s of Strings.list) {
      let want = 0;
      if (s === target && !s.vib) {
        const d = Math.abs(sd);
        want = Math.sign(sd) * d * (1 - d / BEND_RANGE) * 0.95;
        s.bendU = tu;
      }
      s.bend = s.bend || 0;
      s.bend += (want - s.bend) * Math.min(1, dt / (want ? 45 : 110));
      if (!s.bendU) s.bendU = 0.5;
    }
  }

  const toastEl = document.getElementById('toast');
  let toastTimer = 0;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1500);
  }

  function clearAll() {
    if (Strings.list.length && !dragging) { pushUndo(); Strings.clear(); placing = null; }
  }

  function toggleSnap() {
    Strings.setSnap(!Strings.snap);
    snapEl.textContent = Strings.snap ? 'snap: pentatonic' : 'snap: off (free pitch)';
    snapEl.classList.toggle('off', !Strings.snap);
    if (window.UI) UI.syncSnap();
    toast(Strings.snap ? 'snap: pentatonic' : 'snap off · free pitch');
  }

  window.App = {
    get W() { return W; },
    get H() { return H; },
    sweep, pluckAt, pushUndo, toast, undo, clear: clearAll, toggleSnap,
    reset() { placing = null; },
  };

  function moveEndpoint(p) {
    const s = dragging.s;
    const other = dragging.end === 'a' ? s.b : s.a;
    s[dragging.end] = constrain(other, p);
    s.fixedMidi = null;          // a dragged preset string goes back to length-based pitch
    Strings.retune(s);
    if (Strings.snap && s.midi !== dragging.lastMidi && p.t - dragging.lastRetrig > 60 && s.len >= Strings.MIN_LEN) {
      dragging.lastMidi = s.midi;
      dragging.lastRetrig = p.t;
      pluckMiddle(s, 0.3);
    }
  }

  function getPointer(e) {
    let st = pointers.get(e.pointerId);
    if (!st) { st = { hist: [], tap: null, touch: e.pointerType === 'touch' }; pointers.set(e.pointerId, st); }
    return st;
  }

  // ── touch ──
  // drag = strum · tap, tap = place a string · hold then drag = draw a string
  // with a live preview · double-tap = delete a string / ripple on empty space
  // three-finger tap = secrets panel
  const activeTouches = new Set();
  let multiTap = null, lastTap = null, lastPointerType = 'mouse';

  function touchDown(e, p, st) {
    activeTouches.add(e.pointerId);
    st.down = p;
    if (activeTouches.size === 3) multiTap = { t: e.timeStamp };
    if (activeTouches.size > 1) {
      // more than one finger: nobody is tapping or holding, just strumming
      for (const o of pointers.values()) { clearTimeout(o.press); o.press = 0; o.tap = null; }
      if (placing && placing.touchDraw) { placing = null; cursor = null; }
      return;
    }
    if (!placing && !dragging) {
      const ep = Strings.nearestEndpoint(p, 20);
      if (ep) { startDrag(ep, e); return; }
    }
    st.tap = { x: p.x, y: p.y, t: e.timeStamp };
    clearTimeout(st.press);
    st.press = setTimeout(() => {
      st.tap = null; st.press = 0;
      placing = { a: p, pointerId: e.pointerId, downPos: p, touchDraw: true };
      cursor = p;
      if (navigator.vibrate) navigator.vibrate(8);
    }, 420);
  }

  function touchTap(p, e) {
    const dbl = lastTap && e.timeStamp - lastTap.t < 320 && dist(lastTap, p) < 30;
    if (dbl) {
      lastTap = null;
      placing = null;
      const s = Strings.nearestString(p, 16);
      if (s) { pushUndo(); Strings.remove(s); } else Extras.ripple(p);
      return;
    }
    if (placing) { finishPlacing(p); lastTap = null; }
    else {
      placing = { a: p, pointerId: e.pointerId, downPos: p };
      lastTap = { x: p.x, y: p.y, t: e.timeStamp };
    }
  }

  canvas.addEventListener('pointerdown', e => {
    Sound.init();                       // browsers need a gesture before audio
    shiftDown = e.shiftKey;
    lastPointerType = e.pointerType;
    const p = { x: e.clientX, y: e.clientY };
    const st = getPointer(e);
    st.hist = [{ ...p, t: e.timeStamp }];
    if (e.pointerType === 'touch') { touchDown(e, p, st); return; }
    cursor = p;

    if (e.pointerType === 'mouse' && e.button === 2) { Extras.ripple(p); Presets.rightClick(e.timeStamp); return; }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!e.isPrimary) return;

    if (placing) { finishPlacing(p); return; }
    const ep = Strings.nearestEndpoint(p, 12);
    if (ep) { startDrag(ep, e); return; }
    placing = { a: p, pointerId: e.pointerId, downPos: p };
  });

  function startDrag(ep, e) {
    pushUndo();
    dragging = { s: ep.s, end: ep.end, pointerId: e.pointerId, lastMidi: ep.s.midi, lastRetrig: 0 };
    canvas.setPointerCapture(e.pointerId);
  }

  function endDrag() {
    const s = dragging.s;
    dragging = null;
    if (s.len < Strings.MIN_LEN) Strings.remove(s);   // squash the ends together to delete
    else pluckMiddle(s, 0.5);
  }

  // pointerrawupdate fires as soon as the mouse reports a position;
  // pointermove waits for the next animation frame (up to ~16ms later).
  const MOVE_EVENT = 'onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove';

  canvas.addEventListener(MOVE_EVENT, e => {
    shiftDown = e.shiftKey;
    const st = getPointer(e);
    let evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (!evs || !evs.length) evs = [e];
    const batch = { first: null };
    // the finger drawing a new string doesn't strum
    const drawing = placing && placing.touchDraw && placing.pointerId === e.pointerId;

    for (const ev of evs) {
      const p = { x: ev.clientX, y: ev.clientY, t: ev.timeStamp };
      const last = st.hist[st.hist.length - 1];
      if (last && p.t <= last.t && p.x === last.x && p.y === last.y) continue;
      if (dragging && dragging.pointerId === e.pointerId) moveEndpoint(p);
      const prev = st.hist[st.hist.length - 1];
      if (prev && !drawing) strum(prev, p, st, batch);
      st.hist.push(p);
      if (e.pointerType === 'mouse') Presets.motion(p);
    }
    const here = { x: e.clientX, y: e.clientY };
    if (st.press && st.tap && dist(st.tap, here) > 12) { clearTimeout(st.press); st.press = 0; st.tap = null; }
    if (multiTap && st.down && dist(st.down, here) > 20) multiTap = null;
    const tNow = evs[evs.length - 1].timeStamp;
    while (st.hist.length > 2 && tNow - st.hist[0].t > HIST_MS) st.hist.shift();
    if (e.pointerType !== 'touch' || drawing) cursor = here;
  });

  canvas.addEventListener('pointerup', e => {
    const p = { x: e.clientX, y: e.clientY };
    const st = pointers.get(e.pointerId);

    if (dragging && dragging.pointerId === e.pointerId) {
      endDrag();
    } else if (placing && e.pointerType !== 'touch' && placing.pointerId === e.pointerId
               && dist(placing.downPos, p) > DRAG_CREATE) {
      finishPlacing(p);
    }

    if (e.pointerType === 'touch') {
      Sound.init();                     // iOS sometimes only unlocks audio on touch end
      activeTouches.delete(e.pointerId);
      if (st) clearTimeout(st.press);
      if (placing && placing.touchDraw && placing.pointerId === e.pointerId) {
        finishPlacing(p);
        cursor = null;
      } else if (st && st.tap && dist(st.tap, p) < 12 && e.timeStamp - st.tap.t < 350) {
        touchTap(p, e);
      }
      if (activeTouches.size === 0 && multiTap) {
        if (e.timeStamp - multiTap.t < 500) { placing = null; UI.openSecrets(); }
        multiTap = null;
      }
      pointers.delete(e.pointerId);
    }
  });

  canvas.addEventListener('pointercancel', e => {
    if (dragging && dragging.pointerId === e.pointerId) endDrag();
    if (placing && placing.touchDraw && placing.pointerId === e.pointerId) { placing = null; cursor = null; }
    activeTouches.delete(e.pointerId);
    const st = pointers.get(e.pointerId);
    if (st) clearTimeout(st.press);
    pointers.delete(e.pointerId);
  });

  canvas.addEventListener('pointerleave', e => {
    if (e.pointerType === 'mouse') {
      const st = pointers.get(e.pointerId);
      if (st) st.hist = [];             // don't draw a jump across the screen on re-entry
      Presets.motionReset();
      cursor = null;
    }
  });

  canvas.addEventListener('dblclick', e => {
    if (lastPointerType === 'touch') return;   // touch double-taps are handled above
    const s = Strings.nearestString({ x: e.clientX, y: e.clientY }, 10);
    if (!s) return;
    placing = null;
    pushUndo();
    Strings.remove(s);
  });

  canvas.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    if (e.key === 'Shift') { shiftDown = true; return; }
    if (e.altKey) return;
    const k = e.key.toLowerCase();
    if (!e.ctrlKey && !e.metaKey && !e.repeat) { Extras.key(k); Presets.key(e.key); }
    if (k === 'escape') {
      placing = null;
    } else if (k === 'z') {
      e.preventDefault();
      undo();
    } else if (e.ctrlKey || e.metaKey || e.repeat) {
      return;
    } else if (k === 'c') {
      clearAll();
    } else if (k === 's') {
      toggleSnap();
    } else if (k === 'r' || k === 'p' || k === 'l') {
      Sound.init();   // a key press counts as a gesture, so extras can be heard
    }
  });
  window.addEventListener('keyup', e => { if (e.key === 'Shift') shiftDown = false; });
  window.addEventListener('blur', () => { shiftDown = false; });

  let lastCursorStyle = '', hintHidden = false, lastFrame = performance.now();
  let lastLadderMidi = null, ladderFlash = -1e9;

  function frame() {
    const now = performance.now();
    const dt = Math.min(50, now - lastFrame);   // don't jump after a background tab
    lastFrame = now;
    g.clearRect(0, 0, W, H);

    Extras.update(now, dt);
    Presets.update(now, dt);
    updateBend(dt);
    Render.drawPools(g, now, W, H);
    Extras.drawBehind(g, now);
    Presets.drawBehind(g);
    Render.trails(g, pointers, now);

    const hoverEp = !placing && !dragging && cursor ? Strings.nearestEndpoint(cursor, 12) : null;
    const style = dragging ? 'grabbing' : hoverEp ? 'grab' : 'crosshair';
    if (style !== lastCursorStyle) { canvas.style.cursor = style; lastCursorStyle = style; }

    for (const s of Strings.list) Render.drawString(g, s, now, dragging && dragging.s === s);
    Render.drawRibbons(g, now);

    // tuning ladder while placing or dragging; flash when the note changes
    let ladderFrom = null, ladderTo = null, ladderMidi = null;
    if (dragging) {
      const s = dragging.s;
      ladderFrom = dragging.end === 'a' ? s.b : s.a;
      ladderTo = s[dragging.end];
      ladderMidi = s.midi;
    } else if (placing && cursor) {
      ladderFrom = placing.a;
      ladderTo = constrain(placing.a, cursor);
      ladderMidi = Music.pitchForLength(dist(ladderFrom, ladderTo), Strings.snap).midi;
    }
    if (ladderFrom) {
      const rounded = Math.round(ladderMidi);
      if (rounded !== lastLadderMidi) { lastLadderMidi = rounded; ladderFlash = now; }
      Render.ladder(g, ladderFrom, ladderTo, ladderMidi, Math.max(0, 1 - (now - ladderFlash) / 220), W, H);
    } else {
      lastLadderMidi = null;
    }

    if (dragging) Render.labelString(g, dragging.s);
    if (hoverEp) Render.ring(g, hoverEp.s[hoverEp.end], hoverEp.s.hue);

    if (placing) {
      const b = cursor ? constrain(placing.a, cursor) : null;
      let info = null;
      if (b) {
        const len = dist(placing.a, b);
        const ok = len >= Strings.MIN_LEN;
        const pitch = Music.pitchForLength(len, Strings.snap);
        const k = Math.min(1, Math.max(0, (pitch.midi - 33) / 60));
        info = ok
          ? { ok, hue: Music.hue(pitch.midi), text: Music.label(pitch.midi, Strings.snap), width: 2.6 - 1.5 * k }
          : { ok, text: 'too short' };
      }
      Render.preview(g, placing.a, b, info, now);
    }

    Render.drawParticles(g, now);
    Render.drawChord(g, now);
    Extras.drawFront(g, now);
    Presets.drawFront(g, now);

    const hide = Strings.list.length > 0 || !!placing;
    if (hide !== hintHidden) { hint.classList.toggle('hidden', hide); hintHidden = hide; }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

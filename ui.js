// Touch UI: a small button bar (undo, clear, snap) that only shows on touch
// screens, and a hidden "secrets" panel that replaces the keyboard-only extras.
// The panel opens by long-pressing the ♪ button or tapping with three fingers.

const UI = (() => {
  const panel = document.getElementById('secrets');
  const snapBtn = document.getElementById('tb-snap');

  function enableTouch() {
    document.body.classList.add('touch');
    // keyboard shortcuts mean nothing on a phone: hide them even if CSS is stale
    for (const el of document.querySelectorAll('.kbd-only')) el.style.display = 'none';
  }
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) enableTouch();
  window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') enableTouch(); }, true);

  function tap(el, fn) {
    el.addEventListener('click', () => { Sound.init(); fn(); });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  tap(document.getElementById('tb-undo'), () => App.undo());
  tap(document.getElementById('tb-clear'), () => App.clear());

  // ♪: tap toggles snap, hold opens the secrets
  let holdTimer = 0, held = false;
  snapBtn.addEventListener('pointerdown', () => {
    held = false;
    holdTimer = setTimeout(() => {
      held = true;
      Sound.init();
      if (navigator.vibrate) navigator.vibrate(12);
      openSecrets();
    }, 600);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) {
    snapBtn.addEventListener(ev, () => clearTimeout(holdTimer));
  }
  tap(snapBtn, () => { if (!held) App.toggleSnap(); });

  function syncSnap() { snapBtn.classList.toggle('off', !Strings.snap); }

  // ── secrets panel ──
  function chip(parent, label, fn) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = label;
    tap(b, () => { fn(); closeSecrets(); });
    parent.appendChild(b);
  }

  const extras = document.getElementById('chips-extras');
  chip(extras, '☂ rain', () => Extras.key('r'));
  chip(extras, '◭ pick', () => Extras.key('p'));
  chip(extras, '◉ loop', () => Extras.key('l'));
  chip(extras, '♆ harp', () => Extras.harp());
  chip(extras, '↻ replay tune', () => Presets.key('Enter'));

  const tunes = document.getElementById('chips-tunes');
  for (const [key, t] of Object.entries(Presets.TUNES)) chip(tunes, t.name, () => Presets.spawn(key));

  panel.addEventListener('click', e => { if (e.target === panel) closeSecrets(); });

  function openSecrets() {
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add('open'));
  }
  function closeSecrets() {
    panel.classList.remove('open');
    setTimeout(() => { if (!panel.classList.contains('open')) panel.hidden = true; }, 250);
  }

  return { openSecrets, syncSnap };
})();

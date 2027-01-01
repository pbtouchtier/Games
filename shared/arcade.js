// Shared plumbing: page frame, saved scores, sound, fullscreen, overlay, and a canvas game loop.
// After changing anything in shared/, raise the ?v= number in every page so browsers don't mix old and new files.
const Arcade = (() => {
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('arcade.' + key); return v === null ? fallback : JSON.parse(v); }
      catch { return fallback; }
    },
    set(key, value) { try { localStorage.setItem('arcade.' + key, JSON.stringify(value)); } catch { /* private mode */ } },
  };

  // Saves the score if it beats the stored one and returns the current best.
  function best(id, score, lowerWins = false) {
    const old = store.get('best.' + id, null);
    if (score == null) return old;
    if (old === null || (lowerWins ? score < old : score > old)) { store.set('best.' + id, score); return score; }
    return old;
  }

  let audio, muted = store.get('muted', false);
  function beep(freq, ms = 80, { type = 'square', vol = 0.035, to = freq } = {}) {
    if (muted) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime, end = t + ms / 1000;
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), end);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain).connect(audio.destination);
      osc.start(t); osc.stop(end);
    } catch { /* no audio available */ }
  }

  // Opened from a home screen icon, so there are no browser bars to hide.
  const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
  // While the menu is in full screen it opens games in a frame, because loading a new page would end full screen.
  const host = (() => { try { return parent !== self && parent.document.getElementById('scene') ? parent.document : document; } catch { return document; } })();
  const canFill = !installed && !!(host.fullscreenEnabled || host.webkitFullscreenEnabled); // false on iPhones
  const filled = () => !!(host.fullscreenElement || host.webkitFullscreenElement);
  async function toggleFull() {
    const root = host.documentElement;
    try {
      if (filled()) await (host.exitFullscreen || host.webkitExitFullscreen).call(host);
      else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
    } catch { /* the browser said no */ }
  }

  // Wires up a full screen button. Used by every game and by the menu.
  function fullButton(b) {
    b.hidden = !canFill; b.onclick = e => { toggleFull(); if (e.detail > 0) b.blur(); };
    const show = () => { b.setAttribute('aria-pressed', filled()); b.setAttribute('aria-label', filled() ? 'Leave full screen' : 'Full screen'); };
    for (const type of ['fullscreenchange', 'webkitfullscreenchange']) { host.addEventListener(type, show); addEventListener('pagehide', () => host.removeEventListener(type, show)); } show();
  }

  // Keep a copy of the games for playing offline. Not on a local test server, where it would answer for other projects too.
  const here = document.currentScript.src, local = /^(localhost|127\.|\[::1)/.test(location.hostname) && !store.get('testOffline', false);
  const offline = 'serviceWorker' in navigator && location.protocol.startsWith('http') && !local;
  if (offline) addEventListener('load', () => { navigator.serviceWorker.register(new URL('../sw.js', here)).then(() => navigator.serviceWorker.ready).then(r => r.active.postMessage('collect')).catch(() => {}); });

  // Upright phones have height to spare, so games can ask for a taller field than usual.
  // Returns a height between normal and max, in the game's own units. buttons: the game has a row of on-screen buttons.
  function fieldHeight(width, normal, max, buttons = false) {
    if (!matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 760px)').matches) return normal;
    const free = innerHeight - (buttons ? 245 : 175);
    return Math.round(Math.max(normal, Math.min(max, width * free / (innerWidth - 24))));
  }

  // Builds the page frame. o: {title, ratio, stats: {key: label}, tools: html, hint, touchHint, home: link for the back button}
  function shell(o) {
    const coarse = matchMedia('(pointer: coarse)').matches;
    document.body.innerHTML = `
      <header class="bar">
        <a class="back" href="${o.home || '../index.html'}" aria-label="All games">←</a>
        <h1>${o.title}</h1>
        <dl class="stats">${Object.entries(o.stats).map(([k, label]) =>
          `<div><dt>${label}</dt><dd data-stat="${k}">0</dd></div>`).join('')}</dl>
        <div class="tools">${o.tools || ''}
          <button type="button" data-act="sound"></button>
          <button type="button" data-act="new">New game</button>
        </div>
        <button type="button" class="full" aria-label="Full screen" aria-pressed="false">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path class="out" d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/><path class="in" d="M7 3v4H3M17 7h-4V3M13 17v-4h4M3 13h4v4"/></svg>
        </button>
      </header>
      <main class="stage"><div class="board" style="--ratio:${o.ratio}">
        <div class="overlay" role="dialog" aria-live="polite" hidden><h2></h2><p></p><button type="button"></button></div>
      </div></main>
      <div class="pad"></div>
      <p class="hint" role="status">${coarse && o.touchHint ? o.touchHint : o.hint}</p>`;

    const $ = s => document.querySelector(s);
    const overlay = $('.overlay'), go = $('.overlay button'), sound = $('[data-act=sound]');
    let onGo = null, lockedUntil = 0;

    const label = () => { sound.textContent = muted ? 'Sound off' : 'Sound on'; };
    label();
    sound.onclick = () => { muted = !muted; store.set('muted', muted); label(); beep(660); };
    // A mouse click shouldn't leave focus on a toolbar button, or Space would press it mid-game.
    $('.tools').addEventListener('click', e => { if (e.detail > 0 && e.target.tagName === 'BUTTON') e.target.blur(); });

    fullButton($('.full'));
    // Remembered for the menu's Recently played row.
    const path = location.pathname.split('/').slice(-2).join('/'), recent = store.get('home.recent', []);
    store.set('home.recent', [{ path, title: o.title, bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() }, ...(Array.isArray(recent) ? recent : []).filter(r => r.path !== path)].slice(0, 10));

    const fire = () => { if (onGo && performance.now() >= lockedUntil) { const f = onGo; hide(); f(); } };
    go.onclick = fire;
    // Handled here rather than natively, so releasing a held Space after dying can't restart the game.
    addEventListener('keydown', e => {
      if (overlay.hidden || (e.code !== 'Space' && e.code !== 'Enter')) return;
      if (e.target !== go && e.target.closest?.('button, a, select')) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) fire();
    }, true);
    addEventListener('keyup', e => { if (e.code === 'Space' && e.target === go) e.preventDefault(); }, true);

    function show(title, text, button, fn, lockMs = 0) {
      overlay.querySelector('h2').textContent = title;
      overlay.querySelector('p').textContent = text;
      go.textContent = button;
      onGo = fn; lockedUntil = performance.now() + lockMs;
      overlay.hidden = false;
      go.focus({ preventScroll: true });
    }
    function hide() { overlay.hidden = true; onGo = null; go.blur(); }

    return {
      $, show, hide, board: $('.board'), pad: $('.pad'), hint: $('.hint'), newButton: $('[data-act=new]'),
      stat(key, value) { const el = $(`[data-stat=${key}]`); if (el.textContent !== String(value)) el.textContent = value; },
    };
  }

  // Calls fn('ArrowLeft' | ...) for a swipe. With repeat, one long drag can turn several times.
  function swipe(el, fn, { repeat = false, distance = 24 } = {}) {
    let from = null;
    el.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; });
    addEventListener('pointermove', e => {
      if (!from) return;
      const dx = e.clientX - from[0], dy = e.clientY - from[1];
      if (Math.max(Math.abs(dx), Math.abs(dy)) < distance) return;
      from = repeat ? [e.clientX, e.clientY] : null;
      fn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy > 0 ? 'ArrowDown' : 'ArrowUp'));
    });
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { from = null; });
  }

  // Real-time canvas game. o adds: id, width, height, intro, keys, pad: [[label, code, name]],
  // reset(), update(dt), draw(ctx), press(code), pointer(type, x, y, event)
  function canvasGame(o) {
    const ui = shell({ ...o, ratio: o.width / o.height,
      tools: '<button type="button" data-act="pause">Pause</button>' });
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', o.title + ' playing field');
    ui.board.prepend(canvas);
    const ctx = canvas.getContext('2d');
    const held = new Set(), pauseButton = ui.$('[data-act=pause]');
    let state = 'ready', last = 0;

    const setState = s => { state = s; pauseButton.disabled = s !== 'playing'; };
    // Keeps a good run's score even if the player restarts or leaves mid-game.
    const bank = () => { if (state === 'playing' || state === 'paused') best(o.id, Number(ui.$('[data-stat=score]').textContent) || null); };
    addEventListener('pagehide', bank);
    const start = () => { bank(); held.clear(); o.reset(); ui.hide(); setState('playing'); };
    const resume = () => { held.clear(); setState('playing'); };
    const pause = () => {
      if (state !== 'playing') return;
      setState('paused');
      ui.show('Paused', 'Take your time.', 'Resume', resume);
    };
    pauseButton.onclick = pause;
    ui.newButton.onclick = start;
    addEventListener('blur', pause);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

    const press = code => { held.add(code); if (state === 'playing') o.press?.(code); };
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (e.repeat) return;
        if (state === 'playing') pause(); else if (state === 'paused') { ui.hide(); resume(); }
        return;
      }
      if (state !== 'playing' || !o.keys.includes(e.code)) return;
      if (e.target.matches?.('button:focus-visible, a:focus-visible') && e.code === 'Space') return;
      e.preventDefault();
      if (!e.repeat) press(e.code);
    });
    addEventListener('keyup', e => held.delete(e.code));

    for (const [label, code, name] of o.pad || []) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.setAttribute('aria-label', name || label);
      const up = () => { b.classList.remove('on'); held.delete(code); };
      b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); press(code); };
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = up;
      b.oncontextmenu = e => e.preventDefault();
      ui.pad.append(b);
    }

    if (o.pointer) for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
      canvas.addEventListener(type, e => {
        if (state !== 'playing') return;
        if (type === 'pointerdown') canvas.setPointerCapture(e.pointerId);
        const r = canvas.getBoundingClientRect();
        o.pointer(type, (e.clientX - r.left) * o.width / r.width, (e.clientY - r.top) * o.height / r.height, e);
      });
    }

    function render() {
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.setTransform(w / o.width, 0, 0, h / o.height, 0, 0);
      ctx.clearRect(0, 0, o.width, o.height);
      o.draw(ctx);
    }
    function frame(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (state === 'playing') o.update(dt);
      render();
      requestAnimationFrame(frame);
    }
    // Deferred so the page's own `const game = ...` exists before reset() and draw() run.
    queueMicrotask(() => {
      o.reset(); setState('ready'); render();
      ui.show(o.title, o.intro, 'Play', start);
      requestAnimationFrame(frame);
    });

    return {
      ui, held, render, start, pause,
      get state() { return state; },
      over(title, text) { setState('over'); ui.show(title, text, 'Play again', start, 600); },
    };
  }

  return { store, best, beep, shell, swipe, canvasGame, fieldHeight, installed, fullButton, filled, offline };
})();

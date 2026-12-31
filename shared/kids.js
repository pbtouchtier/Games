// Shared by the kids' games: spoken words, stars, confetti and a simple question-and-answers game.
const Kids = (() => {
  const any = l => l[Math.floor(Math.random() * l.length)];
  const mix = l => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const ABC = { A: ['🍎', 'apple'], B: ['🐻', 'bear'], C: ['🐱', 'cat'], D: ['🐶', 'dog'], E: ['🐘', 'elephant'], F: ['🐟', 'fish'], G: ['🍇', 'grapes'], H: ['🎩', 'hat'], I: ['🍦', 'ice cream'], J: ['👖', 'jeans'], K: ['🔑', 'key'], L: ['🦁', 'lion'], M: ['🌙', 'moon'], N: ['👃', 'nose'], O: ['🐙', 'octopus'], P: ['🐧', 'penguin'], Q: ['👸', 'queen'], R: ['🌈', 'rainbow'], S: ['🌞', 'sun'], T: ['🌳', 'tree'], U: ['☂️', 'umbrella'], V: ['🎻', 'violin'], W: ['🐳', 'whale'], X: ['📦', 'box'], Y: ['🧶', 'yarn'], Z: ['🦓', 'zebra'] };
  const NAMES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

  // Reads text aloud with the device's own voice, where there is one. The Sound button silences it too.
  function say(text) {
    if (Arcade.store.get('muted', false) || !window.speechSynthesis) return;
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en'; u.rate = 0.85; u.pitch = 1.15; speechSynthesis.speak(u);
  }
  addEventListener('pagehide', () => window.speechSynthesis?.cancel());

  function confetti() {
    const box = document.createElement('div'); box.className = 'confetti';
    for (let i = 0; i < 44; i++) box.insertAdjacentHTML('beforeend', `<i style="left:${Math.random() * 100}%;background:${any(['#ff5a7a', '#ffd23f', '#36c98d', '#3aa0ff', '#a06bff'])};--x:${Math.random() * 160 - 80}px;--r:${Math.random() * 900}deg;animation-delay:${Math.random() * 0.5}s;border-radius:${any(['50%', '3px'])}"></i>`);
    document.body.append(box); setTimeout(() => box.remove(), 2600);
  }
  // Page frame with a star count. o: {title, intro, tools, start()}. start runs after Play, so the browser allows sound.
  function game(o) {
    const shown = o.stats || { stars: 'Stars' }, ui = Arcade.shell({ home: 'index.html', ratio: 1, hint: '', ...o, stats: shown });
    let stars = 0; const show = () => { if ('stars' in shown) ui.stat('stars', stars); }; show(); document.querySelector('.back').setAttribute('aria-label', 'Kids games');
    ui.newButton.textContent = o.again || 'Start again';
    const start = () => { ui.hide(); stars = 0; show(); o.start(); };
    ui.newButton.onclick = start; ui.show(o.title, o.intro, 'Play', start);
    ui.star = (praise = any(['Well done!', 'Yes!', 'Great!', 'You did it!', 'Super!'])) => {
      stars++; show(); Arcade.beep(520, 160, { to: 780, type: 'triangle', vol: 0.09 }); setTimeout(() => Arcade.beep(780, 240, { to: 1040, type: 'triangle', vol: 0.09 }), 140);
      if (stars % 5 === 0) { confetti(); praise = `${stars} stars! ${praise}`; } say(praise);
    };
    return ui;
  }
  // One question after another. o.round() returns {ask: html, words, say, choices: [{html, label, value}], answer, praise}
  function quiz(o) {
    let turn = 0;
    const ui = game({ ...o, start: next }), box = document.createElement('div'); box.style.display = 'contents'; ui.board.prepend(box);
    function next() {
      const id = ++turn, q = o.round(); let busy = false;
      box.innerHTML = `<div class="ask">${q.ask || ''}</div><p class="words"><button type="button" aria-label="${q.say || q.words}. Hear it again">${q.words} <span aria-hidden="true">🔊</span></button></p><div class="choices ${q.choices.length === 4 ? 'four' : ''}"></div>`;
      box.querySelector('.words button').onclick = () => say(q.say || q.words);
      for (const c of q.choices) {
        const b = document.createElement('button'); b.type = 'button'; b.innerHTML = c.html; b.setAttribute('aria-label', c.label || c.value); if (c.style) b.style.cssText = c.style;
        b.onclick = () => {
          if (busy) return;
          if (c.value === q.answer) { busy = true; b.classList.add('yes'); ui.star(q.praise); q.done?.(box); setTimeout(() => { if (id === turn) next(); }, 1700); }
          else { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); Arcade.beep(240, 120, { type: 'triangle', vol: 0.06 }); say(c.say || 'Try again'); }
        };
        box.querySelector('.choices').append(b);
      }
      say(q.say || q.words);
    }
    return ui;
  }
  return { any, mix, say, confetti, game, quiz, LETTERS, ABC, NAMES };
})();

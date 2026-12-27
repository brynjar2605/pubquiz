/* Síðasti sopinn - decides which view this page is: `#CODE` in the address = a player's phone, otherwise the TV. */
(function () {
  'use strict';

  const app = document.getElementById('app');

  function codeInHash() {
    const m = /^#([a-z]{5})$/i.exec(location.hash);
    return m ? m[1].toUpperCase() : null;
  }

  // Keep the screen on. Needs https (or localhost); on plain http over Wi-Fi it just does nothing.
  function stayAwake() {
    let lock = null;
    async function ask() {
      try {
        if (document.hidden || (lock && !lock.released) || !navigator.wakeLock) return;
        lock = await navigator.wakeLock.request('screen');
      } catch (e) { /* low battery, or needs a tap first: the listeners below try again */ }
    }
    document.addEventListener('visibilitychange', ask);
    document.addEventListener('pointerdown', ask);
    ask();
  }

  // iPhone Safari has no full screen for web pages. Opened from the Home Screen there are no browser bars,
  // so the TV's full-screen button explains that instead of doing nothing.
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  document.documentElement.classList.toggle('installed', installed);
  window.fullScreenHelp = function () {
    if (document.querySelector('.fs-help')) return;
    const box = document.createElement('div');
    box.className = 'fs-help'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'fs-title');
    box.innerHTML = installed
      ? '<div><h2 id="fs-title">Þetta er allur skjárinn</h2><p>Leggðu símann á hliðina, þá fyllir leikurinn sjónvarpið.</p><button type="button">Ég skil</button></div>'
      : '<div><h2 id="fs-title">Allur skjárinn á iPhone</h2><ol><li>Ýttu á deilihnappinn í Safari. Í nýrri útgáfum er hann á bak við punktana þrjá.</li><li>Veldu „Add to Home Screen“ og svo „Add“.</li><li>Opnaðu leikinn með nýja tákninu og leggðu símann á hliðina.</li></ol><p>Gerðu þetta áður en leikurinn byrjar, því nýja táknið byrjar alltaf nýjan leik.</p><button type="button">Ég skil</button></div>';
    const close = () => { box.remove(); removeEventListener('keydown', key, true); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    addEventListener('keydown', key, true);
    box.addEventListener('click', (e) => { if (e.target === box || e.target.tagName === 'BUTTON') close(); });
    document.body.append(box); box.querySelector('button').focus();
  };

  const code = codeInHash();
  document.body.classList.add(code ? 'is-phone' : 'is-tv');
  stayAwake();

  if (code) {
    // saved to the Home Screen, a player's icon should reopen this room, not the TV view
    const m = document.querySelector('link[rel=manifest]'); if (m) m.remove();
    // ?p=2, ?p=3... are separate players in one browser, for trying the game out alone
    const slot = new URLSearchParams(location.search).get('p');
    const client = createClient(code, { slot: slot && /^\w{1,8}$/.test(slot) ? slot : '' });
    window.client = client;
    PHONE.mount(app, { client, code });
  } else {
    const game = createGame(window.CONTENT, { auto: true, shuffle: true, ready: true, wars: true, polls: true, seconds: 30 });
    const net = createHostNet(game);
    window.game = game;
    window.net = net;
    TV.mount(app, { game, net });
  }

  // A different room, or switching between TV and phone, is a clean start.
  window.addEventListener('hashchange', () => { if (codeInHash() !== code) location.reload(); });
})();

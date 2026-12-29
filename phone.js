/* PHONE: the player view. A pure function of client.S plus a little local input state.
   Screens are rebuilt only when their key changes; otherwise they are patched in place. */
(function () {
  'use strict';
  const EMOJI = ['🍺', '💀', '😂', '🔥', '🤮', '👏'];
  const SHAPES = [
    '<path d="M50 8 95 90H5Z"/>', '<path d="M50 3 97 50 50 97 3 50Z"/>',
    '<circle cx="50" cy="50" r="45"/>', '<path d="M8 8h84v84H8Z"/>'];
  const SHAPE_NAMES = ['triangle', 'diamond', 'circle', 'square'];
  const GROUND = { pine: '#0f4a33', petrol: '#0e3a43', snow: '#fbf7ec', blood: '#c4161c', ice: '#a9d8e6', yellow: '#ffc62b', moss: '#256b42', ink: '#14110f' };
  const DISC = ['#f4601a', '#ffc62b', '#a9d8e6', '#e58fa8', '#2f7d4f', '#c4161c', '#f6eedd', '#7fb8a4', '#d9a05b', '#8f9fd0', '#e8d27a', '#b7a4c9'];
  const SPOON = '<svg viewBox="0 0 120 260"><path fill="#d9a05b" d="M60 4c30 0 46 28 46 56 0 26-14 46-32 52l5 128c0 10-8 16-19 16s-19-6-19-16l5-128C28 106 14 86 14 60 14 32 30 4 60 4Z"/><path fill="#b57d3c" d="M60 18c21 0 32 21 32 42S80 98 60 98 28 81 28 60s11-42 32-42Z"/><path stroke="#14110f" stroke-width="6" stroke-linecap="round" fill="none" d="m40 48 10 10m0-10L40 58m30-10 10 10m0-10L70 58M46 82c8-8 20-8 28 0"/></svg>';
  const DRIFT = '<svg viewBox="0 0 390 30" preserveAspectRatio="none"><path fill="#fbf7ec" d="M0 0h390v13c-12 9-26 9-38 1-9 12-27 12-36 2-14 10-30 6-38-2-10 16-34 14-42 1-14 7-28 6-37-2-9 14-36 16-46 2-12 8-30 7-39-2-11 12-30 11-40 0-14 11-32 8-40-1-9 7-22 8-34 0Z"/></svg>';
  const FLAME = '<svg viewBox="0 0 20 28"><path fill="#f4601a" d="M10 0c2 7 9 11 9 18a9 9 0 0 1-18 0C1 12 8 8 10 0Z"/><path fill="#fbf7ec" d="M10 12c1 4 4 5 4 9a4 4 0 0 1-8 0c0-4 3-5 4-9Z"/></svg>';
  // Laufabrauð star: one cut wedge, turned six times
  const FLAKE = '<svg viewBox="-50 -50 100 100"><g fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round">' +
    [0, 60, 120, 180, 240, 300].map(a => `<path transform="rotate(${a})" d="M0 0V-44M-13-36 0-24 13-36"/>`).join('') + '</g></svg>';

  /* A strip of lopapeysa: each cell is one knitted stitch */
  function knit() {
    const chart = ['rrrrrrrrrrrr', 'wrwrwrwrwrwr', 'rrrrrrrrrrrr', 'rrrrrwrrrrrr', 'rrwrwwwrwrrr', 'rrrwwywwrrrr', 'rrwwyyywwrrr', 'rrrwwywwrrrr', 'rrwrwwwrwrrr', 'rrrrrwrrrrrr', 'rrrrrrrrrrrr', 'wrwrwrwrwrwr', 'rrrrrrrrrrrr'];
    const col = { r: '#c4161c', w: '#fbf7ec', y: '#ffc62b' }, d = { r: '', w: '', y: '' };
    chart.forEach((row, y) => [...row].forEach((c, x) => { d[c] += `M${x * 8} ${y * 6}l4 4v5l-4-4zm8 0l-4 4v5l4-4z`; }));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 78" width="96" height="78"><rect width="96" height="78" fill="#8f0f14"/>${['r', 'w', 'y'].map(c => `<path fill="${col[c]}" d="${d[c]}"/>`).join('')}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  /* ---------- tiny helpers ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;            // only ever our own SVG
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
    return el;
  }
  const setText = (el, t) => { t = String(t); if (el && el.textContent !== t) el.textContent = t; };
  const shape = i => h('span', { class: 'ph-shape', 'aria-hidden': 'true', html: `<svg viewBox="0 0 100 100" fill="currentColor">${SHAPES[i] || ''}</svg>` });
  const band = () => h('div', { class: 'ph-knit', 'aria-hidden': 'true' });
  const group = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  function num(n, plain) {
    if (n == null || !isFinite(n)) return '0';
    const [a, b] = String(Math.abs(n)).split('.');
    return (n < 0 ? '−' : '') + (plain ? a : group(a)) + (b ? ',' + b : '');
  }
  const signed = n => (n > 0 ? '+' : '') + num(n);
  const ord = n => n + '. sæti';
  function hash(s) { let x = 7; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; }
  function quip(list, seed, fallback, name) {
    const a = window.CONTENT && CONTENT.quips && CONTENT.quips[list];
    const t = Array.isArray(a) && a.length ? a[hash(seed) % a.length] : fallback;
    return String(t || '').replace(/\{name\}/g, () => name || 'þú');
  }
  const buzzPhone = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* not allowed, fine */ } };
  const calm = () => !!window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  function avatar(p, cls) {
    const i = ((p && p.avatar) | 0) % 12, el = h('span', { class: 'ph-av ' + (cls || ''), 'aria-hidden': 'true' });
    let svg = '';
    try { svg = window.ART && ART.avatar ? ART.avatar(i) : ''; } catch (e) { svg = ''; }
    if (svg) el.innerHTML = svg;
    else { el.classList.add('is-disc'); el.style.background = DISC[i]; el.append(h('b', null, ((p && p.name) || '').trim().charAt(0).toUpperCase() || String(i + 1))); }
    return el;
  }
  function puffin(mood, cls) {
    let svg = '';
    try { svg = window.ART && ART.puffin ? ART.puffin(mood) : ''; } catch (e) { svg = ''; }
    return svg ? h('div', { class: 'ph-puffin ' + (cls || ''), 'aria-hidden': 'true', html: svg }) : null;
  }

  function mount(root, opts) {
    const client = opts.client, code = opts.code || '';
    let key = null, screen = null, mKey = null, lastPhase = null;
    let editing = false, joining = 0, joinError = '', wasIn = false;
    let mine = null;            // {qn, v, at} the answer I tapped
    let buzzed = 0, picked = -1e9, lastReact = -1e9, nextLock = 0, finalLive = false, timers = [];
    let hadBoard = false;

    /* ---------- frame ---------- */
    const banner = h('div', { class: 'ph-banner', role: 'status', hidden: true });
    const barAv = h('span', { class: 'ph-bar-av' }), barName = h('span', { class: 'ph-bar-name' }), barNum = h('span', { class: 'ph-bar-num' });
    const bar = h('div', { class: 'ph-bar' }, barAv, barName, barNum);
    // the clock is a candle burning down
    const fill = h('i', { class: 'ph-wax' }), flame = h('i', { class: 'ph-flame' }, h('span', { html: FLAME }));
    const time = h('div', { class: 'ph-time', 'aria-hidden': 'true', hidden: true }, fill, flame);
    const snow = h('div', { class: 'ph-snow', 'aria-hidden': 'true' }, Array.from({ length: 18 }, (_, i) => h('i', {
      style: `left:${(i * 37 + 5) % 100}%;--z:${[7, 11, 16, 26][i % 4]}px;--t:${11 + (i * 5) % 9}s;--d:${-(i * 2.7) % 19}s;--x:${(i % 2 ? 1 : -1) * (10 + (i * 7) % 26)}px`, html: i % 4 > 1 ? FLAKE : '' })));
    const stage = h('main', { class: 'ph-stage' });
    const reacts = h('div', { class: 'ph-reacts', role: 'group', 'aria-label': 'Senda viðbrögð í sjónvarpið' },
      EMOJI.map(e => h('button', { type: 'button', 'aria-label': 'Senda ' + e, onclick: ev => react(e, ev.currentTarget) }, e)));
    const remote = h('div', { class: 'ph-remote', role: 'group', 'aria-label': 'Fjarstýring spyrils', hidden: true });
    const live = h('div', { class: 'ph-sr', 'aria-live': 'polite' });
    const ph = h('div', { class: 'ph' }, snow, h('div', { class: 'ph-top' }, banner, bar, time), stage, reacts, remote, live);
    ph.style.setProperty('--knit', knit());
    root.replaceChildren(ph);
    document.documentElement.classList.add('ph-page');

    /* ---------- state readers ---------- */
    const S = () => client.S;
    const byId = id => { const s = S(); return (id != null && s && s.players.find(p => p.id === id)) || null; };
    const me = () => byId(client.me);
    const isMaster = () => { const s = S(); return !!s && s.master != null && s.master === client.me; };
    const nameOf = id => (byId(id) || {}).name || 'Einhver';
    const say = t => { live.textContent = ''; setTimeout(() => { live.textContent = t; }, 60); };
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(() => clearTimeout(t)); };
    const every = (fn, ms) => { const t = setInterval(fn, ms); timers.push(() => clearInterval(t)); };
    const left = () => client.endsAt == null ? null : Math.max(0, client.endsAt - performance.now());

    /* shrink display type until its box stops overflowing */
    const fits = [];
    function fit(el, max, min) { fits.push([el, max, min]); return el; }
    function runFit() {
      for (const [el, max, min] of fits) {
        const box = el.parentElement; if (!box) continue;
        let s = max; el.style.fontSize = s + 'px';
        while (s > min && (el.scrollWidth > el.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1)) { s -= s > 48 ? 3 : 1; el.style.fontSize = s + 'px'; }
      }
    }

    /* ---------- actions ---------- */
    function react(e, btn) {
      const now = performance.now();
      if (now - lastReact < 500) return;
      lastReact = now; client.react(e); buzzPhone(8);
      const fly = h('span', { class: 'ph-fly', 'aria-hidden': 'true' }, e);
      btn.append(fly); setTimeout(() => fly.remove(), calm() ? 250 : 900);
    }
    function answer(v) {
      const s = S();
      if (!s || s.phase !== 'question' || lockedNow() || left() === 0) return false;
      mine = { qn: s.qn, v, at: performance.now() };
      client.answer(v); buzzPhone(25); say('Svarið er læst');
      return true;
    }
    function cmd(name, args) {          // every remote press shares one guard, so a double tap can't skip a screen
      if (performance.now() < nextLock) return;
      guard(); client.cmd(name, args); buzzPhone(15);
    }
    function guard() {
      nextLock = performance.now() + 600; remote.setAttribute('data-held', '');
      setTimeout(() => { if (performance.now() >= nextLock - 5) remote.removeAttribute('data-held'); }, 610);
    }
    function pick(c, r) {
      const now = performance.now(), s = S();
      if (now - picked < 600 || !s || !s.j || s.j.used[c][r]) return false;
      picked = now; buzzPhone(20);
      if (s.j.picker === client.me) client.pick(c, r); else client.cmd('pick', { c, r });
      return true;
    }

    /* ---------- screens: each returns {ground, build, patch?, say?, tick?} ---------- */
    const SCREENS = {
      join() {
        const p = me() || client.profile || {}, edit = editing;
        let chosen = Number.isInteger(p.avatar) ? p.avatar % 12 : Math.floor(Math.random() * 12);
        const note = h('p', { class: 'ph-note', role: 'alert' });
        const input = h('input', { class: 'ph-name', id: 'ph-name', type: 'text', maxlength: 14, autocomplete: 'nickname', autocapitalize: 'words', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done', placeholder: 'Nafnið þitt' });
        input.value = String(p.name || '').slice(0, 14);
        const avs = h('div', { class: 'ph-avs', role: 'radiogroup', 'aria-label': 'Veldu andlit' });
        const paint = () => [...avs.children].forEach((b, i) => { b.setAttribute('aria-checked', i === chosen); b.tabIndex = i === chosen ? 0 : -1; });
        for (let i = 0; i < 12; i++) avs.append(h('button', { type: 'button', role: 'radio', 'aria-label': 'Andlit ' + (i + 1), onclick: () => { chosen = i; paint(); buzzPhone(8); } }, avatar({ avatar: i })));
        avs.addEventListener('keydown', e => {
          const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
          e.preventDefault(); chosen = (chosen + d + 12) % 12; paint(); avs.children[chosen].focus();
        });
        paint();
        const dry = h('input', { type: 'checkbox', id: 'ph-dry', role: 'switch' }); dry.checked = !!p.dry;
        const go = h('button', { type: 'submit', class: 'ph-go' });
        const codeIn = h('input', { class: 'ph-code', type: 'text', maxlength: 8, 'aria-label': 'Kóði leiksins', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', placeholder: 'Kóði' });
        codeIn.value = code;
        const recode = h('div', { class: 'ph-recode', hidden: true }, codeIn, h('button', { type: 'button', onclick: () => {
          const c = codeIn.value.trim().toUpperCase(); if (!c) return codeIn.focus();
          location.hash = '#' + encodeURIComponent(c); location.reload();
        } }, 'Prófa'));
        const form = h('form', { class: 'ph-join', novalidate: true, onsubmit: e => {
          e.preventDefault();
          const name = input.value.trim().slice(0, 14);
          if (!name) { joinError = 'Þú verður að heita eitthvað.'; patch(); input.focus(); return; }
          if (client.status !== 'online' || joining) return;
          joinError = ''; input.blur(); buzzPhone(20);
          client.join({ name, avatar: chosen, dry: dry.checked });
          if (edit) { editing = false; render(); } else if (!me()) { joining = performance.now(); patch(); }
        } },
          h('div', { class: 'ph-join-body' },
            fit(h('h1', { class: 'ph-title' }, edit ? 'Nýtt gervi' : (window.CONTENT && CONTENT.title) || 'Síðasti sopinn'), innerHeight < 640 ? 32 : 54, 24),
            note, recode,
            h('label', { class: 'ph-sr', for: 'ph-name' }, 'Nafnið þitt'), input, avs,
            h('label', { class: 'ph-dry', for: 'ph-dry' }, dry, h('span', { class: 'ph-switch', 'aria-hidden': 'true' }), h('span', null, h('b', null, 'Ég er edrú í kvöld'), h('small', null, 'Refsingarnar verða áfengislausar'))),
            edit && h('div', { class: 'ph-minor' },
              h('button', { type: 'button', onclick: () => { editing = false; render(); } }, 'Hætta við'),
              h('button', { type: 'button', onclick: () => { editing = false; wasIn = false; client.leave(); render(); } }, 'Hætta í leiknum'))),
          band(), go);
        function patch() {
          const st = client.status; let msg = joinError, label = edit ? 'Vista' : 'Vera með';
          if (st === 'nohost') { msg = 'Finn ekki leikinn. Tékkaðu á kóðanum í sjónvarpinu'; label = 'Enginn leikur'; }
          else if (st === 'offline') { msg = 'Ekkert samband. Athugaðu netið í símanum'; label = 'Ekkert net'; }
          else if (st === 'connecting') label = 'Tengist…';
          else if (joining) label = 'Hleypi þér inn…';
          if (st === 'online' && client.full) msg = 'Leikurinn er fullur. Biddu einhvern kurteislega að fara';
          setText(note, msg); note.hidden = !msg; recode.hidden = st !== 'nohost' || edit;
          setText(go, label); go.disabled = st !== 'online' || !!joining;
        }
        return { ground: 'pine', build: () => form, patch };
      },

      lobby(s) {
        const n = h('p', { class: 'ph-sub' }), nm = h('span', { class: 'ph-hero-name' }), avBox = h('span', { class: 'ph-hero-av' });
        let sig = '';
        const patch = () => {
          const p = me(), k = p.name + '|' + p.avatar;
          if (k !== sig) { sig = k; avBox.replaceChildren(avatar(p)); setText(nm, p.name); }
          const c = S().players.length;
          setText(n, c === 1 ? 'Bara þú enn þá. Pínu sorglegt.' : c + ' mætt á barinn');
        };
        return { ground: 'pine', say: 'Þú ert með!', patch, build: () => h('div', { class: 'ph-center' },
          h('h1', { class: 'ph-huge' }, 'Þú ert með!'),
          h('button', { type: 'button', class: 'ph-me', onclick: () => { editing = true; render(); } }, avBox, nm, h('span', { class: 'ph-edit' }, 'Ýttu til að breyta')),
          n, h('p', { class: 'ph-quip' }, quip('lobby', client.me + s.code, 'Náðu þér í drykk. Það er nægur tími.')), puffin('idle', 'big tall')) };
      },

      round: s => standing(s, 'petrol', h('p', { class: 'ph-lead' }, `Umferð ${s.round.n} af ${s.round.total}`), fit(h('h1', { class: 'ph-round' }, s.round.title), 52, 24), band()),
      pintro: () => ({ ground: 'yellow', say: 'Hver er líklegastur?', build: () => h('div', { class: 'ph-center' }, h('p', { class: 'ph-lead' }, 'Leynileg kosning'), fit(h('h1', { class: 'ph-huge' }, 'Hver er líklegastur?'), 60, 24), band(), h('p', { class: 'ph-lead' }, 'Enginn sér hvað þú kýst. Notaðu það vel.'), puffin('point', 'big')) }),
      poll(s) {
        const w = s.poll, mine = w.voted.includes(client.me), text = () => h('div', { class: 'ph-pollq' }, h('p', { class: 'ph-lead' }, 'Hver er líklegastur til að'), fit(h('h1', { class: 'ph-mid' }, w.text), 30, 18));
        if (w.stage === 'show') {
          const me_ = w.picked.includes(client.me), got = w.tally[client.me] || 0, names = w.picked.map(nameOf);
          const word = !names.length ? 'Enginn kaus' : me_ ? 'Það ert þú' : names.slice(0, 2).join(' og ') + (names.length > 2 ? ' og fleiri' : '');
          const line = !names.length ? 'Allir taka einn sopa.' : me_ ? 'Tveir sopar' + (me().dry ? ' af þínum drykk.' : '.') + ' Vinir þínir hafa talað.' : got ? `Þú fékkst ${got} atkvæði. Einhver hérna treystir þér ekki.` : 'Þú fékkst ekkert atkvæði. Grunsamlegt.';
          if (me_) buzzPhone([200, 80, 200]);
          return { ground: me_ ? 'blood' : 'petrol', say: word + '. ' + line, build: () => h('div', { class: 'ph-center' }, fit(h('h1', { class: 'ph-huge a-stamp' }, word), 72, 22), h('p', { class: 'ph-pentext' }, line), puffin(me_ ? 'drink' : 'win', 'big')) };
        }
        if (w.stage === 'drum' || mine) return { ground: 'petrol', say: 'Atkvæði komið', build: () => h('div', { class: 'ph-center' }, fit(h('h1', { class: 'ph-huge' }, w.stage === 'drum' ? 'Talið upp úr kassanum…' : 'Atkvæði komið'), 60, 24), h('p', { class: 'ph-lead' }, w.stage === 'drum' ? 'Spenntu greipar.' : 'Haltu andlitinu. Þau sjá á þér.')) };
        const list = h('div', { class: 'ph-polls' }, s.players.map(p => h('button', { type: 'button', onclick: e => { if (client.choose(p.id)) { e.currentTarget.setAttribute('data-hit', ''); buzzPhone(25); } } }, avatar(p), h('span', null, p.name))));
        return { ground: 'yellow', say: 'Hver er líklegastur til að ' + w.text, build: () => h('div', { class: 'ph-poll' }, text(), list) };
      },
      war(s) {
        const w = s.war, i = w.pids.indexOf(client.me), a = byId(w.pids[0]) || {}, b = byId(w.pids[1]) || {}, other = i === 0 ? b : a;
        const sips = n => n === 1 ? 'einn sopa' : ['', '', 'tvo', 'þrjá', 'fjóra', 'fimm'][n] + ' sopa';
        if (w.stage === 'done') {
          const lost = w.loser === client.me, L = byId(w.loser), word = !L ? 'Jafntefli' : i < 0 ? L.name + ' tapar' : lost ? 'Þú tapaðir' : 'Þú vannst';
          const line = !L ? (i < 0 ? 'Einn sopi á hvort þeirra.' : 'Einn sopi á þig og einn á hitt.') : lost ? 'Þú tekur ' + sips(w.sips) + (me().dry ? ' af þínum drykk.' : '.') : L.name + ' tekur ' + sips(w.sips) + '.';
          if (lost) buzzPhone([200, 80, 200]);
          return { ground: lost ? 'blood' : i >= 0 && L ? 'moss' : 'petrol', say: word + '. ' + line, build: () => h('div', { class: 'ph-center' }, fit(h('h1', { class: 'ph-huge a-stamp' }, word), 72, 24), h('p', { class: 'ph-pts' }, `${w.taps[0]} – ${w.taps[1]}`), h('p', { class: 'ph-pentext' }, line), puffin(lost ? 'drink' : 'win', 'big')) };
        }
        if (i < 0) return { ground: 'petrol', say: 'Þumlastríð', build: () => h('div', { class: 'ph-center' }, h('p', { class: 'ph-lead' }, 'Þumlastríð'), fit(h('h1', { class: 'ph-huge' }, a.name || '?'), 52, 22), h('p', { class: 'ph-lead' }, 'gegn'), fit(h('h1', { class: 'ph-huge' }, b.name || '?'), 52, 22), h('p', { class: 'ph-lead' }, 'Öskrið á þau. Það hjálpar ekkert, en samt.')) };
        if (w.stage === 'intro') { buzzPhone([60, 40, 60]); return { ground: 'yellow', say: 'Þumlastríð gegn ' + other.name, build: () => h('div', { class: 'ph-center' }, h('p', { class: 'ph-lead' }, 'Þumlastríð! Þú gegn:'), fit(h('h1', { class: 'ph-huge a-stamp' }, other.name || '?'), 64, 24), h('p', { class: 'ph-pentext' }, 'Hamraðu á skjáinn þegar hann verður rauður. Sá sem tapar drekkur muninn.')) }; }
        const count = h('b', { class: 'ph-tapn' }, String(client.taps || 0));
        const pad = h('button', { type: 'button', class: 'ph-tap', 'aria-label': 'Hamra' }, count, h('span', null, 'Hamraðu!'));
        const hit = () => { const n = client.tap(); if (n) { setText(count, String(n)); if (count.animate && !calm()) count.animate([{ transform: 'scale(1.2)' }, { transform: 'none' }], { duration: 90 }); } };
        // the bell: same number, frozen, while the TV collects the final counts
        if (w.stage === 'count') return { ground: 'blood', say: 'Tíminn er búinn', build: () => h('div', { class: 'ph-tap' }, count, h('span', null, 'Tíminn er búinn!')) };
        pad.addEventListener('pointerdown', e => { e.preventDefault(); hit(); });
        pad.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) hit(); });
        return { ground: 'blood', say: 'Hamraðu!', build: () => pad };
      },
      ready: s => ({ ground: 'yellow', say: 'Næsta spurning', build: () => h('div', { class: 'ph-center' }, h('p', { class: 'ph-lead' }, 'Næst á dagskrá'), fit(h('h1', { class: 'ph-huge a-stamp' }, 'Spurning ' + s.qn), 64, 30), h('p', { class: 'ph-lead' }, 'Glasið niður, þumalinn kláran.')) }),
      scores: s => standing(s, 'yellow', h('p', { class: 'ph-lead' }, `Eftir umferð ${s.round.n}`), band()),
      question: s => s.q && s.q.type === 'num' ? qNum(s) : qMc(s),

      reveal(s) {
        const p = me(), q = s.q || {}, r = s.reveal || {}, isNum = q.type === 'num';
        const won = isNum ? (r.closest || []).includes(p.id) : p.correct === true;
        const okay = !won && isNum && p.delta > 0, none = !won && !okay && p.guess == null && !p.answered;
        const word = won ? (isNum ? 'Besta giskið!' : 'Rétt!') : okay ? 'Ekki galið' : none ? (p.manual ? 'Neibb' : 'Of seint') : isNum ? 'Víðs fjarri' : 'Rangt';
        const plain = isYear(q), unit = q.unit && !plain ? ' ' + q.unit : '';
        const ans = isNum ? num(r.answer, plain) + unit : typeof r.answer === 'number' && q.options ? q.options[r.answer] : r.answer;
        const pts = h('p', { class: 'ph-pts' }), rk = h('p', { class: 'ph-lead' });
        const patch = () => { const p = me(); setText(pts, p.delta ? signed(p.delta) : 'Engin stig'); setText(rk, `${ord(p.rank)} með ${num(p.score)} stig`); };
        const line = won ? quip('right', client.me + s.qn, 'Þvílíkur heili.') : okay ? 'Næstbest. Enginn man eftir silfri, nema frá 2008.' : none ? 'Kertið brann út á undan þér.' : quip('wrong', client.me + s.qn, 'Djarft. Rangt, en djarft.');
        if (won) buzzPhone([30, 50, 30, 50, 60]); else if (!okay) buzzPhone(160);
        return { ground: won ? 'moss' : okay ? 'snow' : 'ink', say: `${word}. Svarið: ${ans}`, patch, build: () => h('div', { class: 'ph-center' },
          fit(h('h1', { class: 'ph-giant ' + (won ? 'a-stamp' : 'a-drop') }, word), 92, 44), pts, rk,
          h('p', { class: 'ph-ans' }, !isNum && typeof r.answer === 'number' ? shape(r.answer) : null, h('span', null, isNum && p.guess != null ? `Þú sagðir ${num(p.guess, plain)}. Svarið var ${ans}` : `Svar: ${ans}`)),
          h('p', { class: 'ph-quip' }, line), okay ? null : puffin(won ? 'win' : 'dead', 'big tall')) };
      },

      spin(s) {
        const ids = (s.roulette.pool && s.roulette.pool.length ? s.roulette.pool : s.players.map(p => p.id)).map(byId).filter(Boolean);
        const slot = h('div', { class: 'ph-slot', 'aria-hidden': 'true' });
        let i = Math.floor(Math.random() * Math.max(1, ids.length));
        const show = () => { const p = ids[i++ % ids.length]; if (p) slot.replaceChildren(avatar(p), h('span', null, p.name)); };
        if (!calm()) { show(); every(show, 170); }      // same rhythm for everyone, settles on nobody
        buzzPhone([20, 300, 20, 300, 20, 300, 20, 300, 20, 300, 20]);
        return { ground: 'blood', say: 'Hver lendir í því?', build: () => h('div', { class: 'ph-center' }, fit(h('h1', { class: 'ph-huge' }, 'Hver lendir í því?'), 64, 26), calm() ? puffin('point', 'big') : slot) };
      },
      hit(s) {
        const v = byId(s.roulette.victim) || { name: 'Einhver sem flúði' }, pen = s.roulette.penalty || {};
        if (v.id === client.me) {
          const spared = pen.kind === 'mercy';
          buzzPhone(spared ? [40, 60, 40] : [250, 80, 250, 80, 500]);
          return { ground: 'blood', say: `Þú lentir í því. ${pen.title}. ${pen.text}`, build: () => h('div', { class: 'ph-center ph-victim' },
            h('p', { class: 'ph-lead' }, 'Þú lentir í því, ' + v.name), fit(h('h1', { class: 'ph-huge a-stamp' }, pen.title), 84, 22), h('p', { class: 'ph-pentext' }, pen.text), puffin(spared ? 'idle' : 'drink', 'big')) };
        }
        return { ground: 'ink', say: `${v.name}: ${pen.title}`, build: () => h('div', { class: 'ph-center' },
          avatar(v, 'xl'), fit(h('h1', { class: 'ph-huge' }, v.name), 64, 26), fit(h('p', { class: 'ph-pts' }, pen.title), 38, 20), h('p', { class: 'ph-pentext' }, pen.text), h('p', { class: 'ph-quip' }, 'Þú slappst. Í þetta sinn.')) };
      },

      jintro: s => ({ ground: 'ice', say: s.j && s.j.title, build: () => h('div', { class: 'ph-center' }, fit(h('h1', { class: 'ph-huge' }, (s.j && s.j.title) || 'Djóbardí'), 72, 34), band(),
        h('p', { class: 'ph-lead' }, 'Fyrst á hnappinn, svo segirðu svarið upphátt.'), h('p', { class: 'ph-sub' }, 'Rangt svar kostar þig stig.'), puffin('point', 'big')) }),
      jpick(s) {
        const own = s.j.picker === client.me;
        const rows = h('div', { class: 'ph-board' }, s.j.cats.map((c, ci) => h('section', null, h('h2', null, c), h('div', null, s.j.values.map((v, ri) =>
          h('button', { type: 'button', disabled: s.j.used[ci][ri], 'aria-label': `${c}, ${v}`, onclick: e => { if (pick(ci, ri)) e.currentTarget.setAttribute('data-hit', ''); } }, String(v)))))));
        if (own) buzzPhone([40, 60, 40]);
        return { ground: 'ice', say: own ? 'Þú velur' : 'Veldu pakka', build: () => h('div', { class: 'ph-pick' }, h('h1', { class: 'ph-mid' }, own ? 'Þú velur' : s.j.picker ? `${nameOf(s.j.picker)} velur` : 'Veldu pakka'), rows) };
      },
      jwait(s) {
        const p = byId(s.j.picker);
        return { ground: 'ice', say: p ? p.name + ' velur' : '', build: () => h('div', { class: 'ph-center' }, p && avatar(p, 'xl'), fit(h('h1', { class: 'ph-huge' }, p ? p.name : 'Horfðu á skjáinn'), 64, 26),
          h('p', { class: 'ph-lead' }, p ? 'velur. Hafðu þumalinn kláran.' : 'Kallið upp flokk.'), standingLine()) };
      },
      jclue(s) {
        const j = s.j, clue = j.clue || {}, st = clueState(s), b = byId(j.buzz) || { name: 'Einhver' };
        const val = h('p', { class: 'ph-lead' }, `${j.double ? 'Tvöfalt eða ekkert! ' : ''}${num(clue.value || 0)} stig`);
        if (st === 'open') {
          const btn = h('button', { type: 'button', class: 'ph-buzzer', 'aria-label': 'Ég veit!' }, h('span', { class: 'ph-bauble', 'aria-hidden': 'true' },
            h('i', { class: 'ph-cap' }), h('span', { class: 'ph-ball' }, band(), h('b', null, 'Ég!'))));
          const fire = () => {
            if (buzzed) return;
            const mark = buzzed = performance.now(); client.buzz(); buzzPhone(60); btn.setAttribute('data-hit', '');
            setTimeout(() => { if (buzzed === mark) { buzzed = 0; btn.removeAttribute('data-hit'); } }, 2500);   // never heard back: let them try again
          };
          btn.addEventListener('pointerdown', e => { if (!e.button) fire(); });
          btn.addEventListener('click', e => { if (e.detail === 0) fire(); });
          return { ground: 'ice', say: 'Opið fyrir svör. ' + (clue.text || ''), build: () => h('div', { class: 'ph-buzzwrap' }, btn, val) };
        }
        if (st === 'wait') return { ground: 'yellow', say: 'Hinir dæma', build: () => h('div', { class: 'ph-center' }, h('p', { class: 'ph-lead' }, 'Rétt svar'), fit(h('h1', { class: 'ph-huge' }, j.check.answer), 60, 15), h('p', { class: 'ph-lead' }, 'Hinir dæma þig núna. Brostu fallega.')) };
        if (st === 'voted') return { ground: 'petrol', say: 'Atkvæði komið', build: () => h('div', { class: 'ph-center' }, h('p', { class: 'ph-lead' }, 'Rétt svar'), fit(h('h1', { class: 'ph-huge' }, j.check.answer), 60, 15), h('p', { class: 'ph-lead' }, 'Atkvæðið er komið í hús. Bíðum eftir hinum.')) };
        if (st === 'vote') {
          buzzPhone(40);
          const ballot = (ok, t) => h('button', { type: 'button', class: 'ph-vote ' + (ok ? 'yes' : 'no'), onclick: e => { if (client.vote(ok)) { e.currentTarget.setAttribute('data-hit', ''); buzzPhone(25); } } }, t);
          return { ground: 'snow', say: `Svarið er ${j.check.answer}. Var ${b.name} með rétt svar?`, build: () => h('div', { class: 'ph-ballot' },
            h('div', { class: 'ph-ballot-t' }, h('p', { class: 'ph-lead' }, 'Rétt svar'), fit(h('h1', { class: 'ph-huge' }, j.check.answer), 52, 15), h('p', { class: 'ph-lead' }, b.name + ': rétt eða rangt?')),
            ballot(true, 'Rétt'), ballot(false, 'Rangt')) };
        }
        if (st === 'mine') { buzzPhone([80, 40, 80]); return { ground: 'yellow', say: 'Þú átt orðið!', build: () => h('div', { class: 'ph-center' }, fit(h('h1', { class: 'ph-giant a-stamp' }, 'Þú átt orðið!'), 104, 44), h('p', { class: 'ph-lead' }, 'Segðu svarið upphátt. Það birtist svo á skjánum.'), val) }; }
        if (st === 'out') return { ground: 'ink', say: 'Þú ert úr leik í þessari spurningu', build: () => h('div', { class: 'ph-center' }, fit(h('h1', { class: 'ph-giant a-drop' }, 'Úr leik'), 92, 44), h('p', { class: 'ph-lead' }, `Þetta kostaði ${num(clue.value || 0)} stig. Hugsaðu þinn gang.`)) };
        if (st === 'master') return { ground: 'ice', build: () => h('div', { class: 'ph-center' }, h('p', { class: 'ph-pentext' }, clue.text), h('p', { class: 'ph-sub' }, 'Svarið. Ekki segja neinum'),
          fit(h('h1', { class: 'ph-huge' }, masterAnswer(s) || 'Spurðu gestgjafann'), 52, 15), h('p', { class: 'ph-lead' }, j.buzz ? `${b.name} á orðið. Jæja?` : 'Opið fyrir svör')) };
        return { ground: 'petrol', say: b.name + ' var á undan', build: () => h('div', { class: 'ph-center' }, avatar(b, 'xl'), fit(h('h1', { class: 'ph-huge' }, b.name), 64, 26), h('p', { class: 'ph-lead' }, 'var á undan. Vonum það versta.')) };
      },
      jreveal(s) {
        const j = s.j, b = byId(j.buzz), got = j.result === 'right' && b, own = got && b.id === client.me, p = me();
        const line = got ? (own ? 'Þú vissir það' : b.name + ' vissi það') : 'Enginn vissi';
        if (own) buzzPhone([30, 50, 30, 50, 60]);
        return { ground: own ? 'moss' : 'ice', say: `${line}. ${j.answer}`, build: () => h('div', { class: 'ph-center' }, h('p', { class: 'ph-lead' }, 'Svarið'),
          fit(h('h1', { class: 'ph-huge' }, j.answer || ''), 60, 15), fit(h('p', { class: 'ph-pts' }, line), 36, 20), p.delta ? h('p', { class: 'ph-lead' }, signed(p.delta) + ' stig til þín') : null, standingLine()) };
      },

      hold() { later(() => { finalLive = false; render(); }, 3500); return { ground: 'pine', build: () => h('div', { class: 'ph-center' }, fit(h('h1', { class: 'ph-huge' }, 'Tel þá sem lifðu af…'), 64, 26), puffin('idle', 'big')) }; },
      final(s) {
        const p = me(), worst = Math.max(...s.players.map(x => x.rank)), first = p.rank === 1, last = s.players.length > 1 && p.rank === worst && !first;
        buzzPhone(first ? [60, 60, 60, 60, 300] : last ? 500 : 60);
        const bits = first && !calm() ? h('div', { class: 'ph-confetti', 'aria-hidden': 'true' }, Array.from({ length: 22 }, (_, i) => {
          const x = shape(i % 4); x.style.cssText = `left:${(i * 41) % 100}%;--d:${(i % 7) * .22}s;--r:${(i % 2 ? 1 : -1) * (200 + i * 17)}deg;color:var(${['--snow', '--yellow', '--ice', '--orange'][i % 4]})`; return x; })) : null;
        return { ground: 'pine', say: `Þú endar í ${ord(p.rank)}`, build: () => h('div', { class: 'ph-center' },
          last ? h('div', { class: 'ph-spoon a-drop', 'aria-hidden': 'true', html: SPOON }) : null,
          h('p', { class: 'ph-lead' }, first ? 'Þú vannst allt heila klabbið' : last ? 'Langneðst. Þú færð þvöruna hans Þvörusleikis' : 'Þú endar í'),
          h('h1', { class: 'ph-place a-stamp' }, ord(p.rank)), h('p', { class: 'ph-pts' }, num(p.score) + ' stig'), bits,
          h('p', { class: 'ph-quip' }, last ? quip('last', client.me + s.code, '{name} hélt þó alltaf sama striki.', p.name) : quip('final', s.code, '{name} vinnur. Skál!', (s.players.find(x => x.rank === 1) || p).name)),
          first ? puffin('win', 'big') : null) };
      }
    };

    /* ---------- shared screen parts ---------- */
    function standingLine() { const p = me(); return h('p', { class: 'ph-sub' }, `Þú: ${ord(p.rank)} með ${num(p.score)} stig`); }
    function standing(s, ground, ...head) {
      const place = h('p', { class: 'ph-place' }), pts = h('p', { class: 'ph-pts' }), gap = h('p', { class: 'ph-lead' });
      const patch = () => {
        const s = S(), p = me(), others = s.players.filter(x => x.id !== p.id);
        const up = others.filter(x => x.score > p.score).sort((x, y) => x.score - y.score)[0], down = others.filter(x => x.score <= p.score).sort((x, y) => y.score - x.score)[0];
        const fresh = s.players.every(x => !x.score);
        place.hidden = fresh; setText(place, ord(p.rank)); setText(pts, fresh ? 'Allir byrja á núlli' : num(p.score) + ' stig');
        setText(gap, fresh ? 'Fullt glas? Gott.' : up ? `${up.name} er ${num(up.score - p.score)} stigum á undan` : down ? (down.score === p.score ? `${down.name} er með jafn mörg stig` : `${down.name} er ${num(p.score - down.score)} stigum á eftir`) : '');
      };
      return { ground, say: `Þú: ${ord(me().rank)}`, patch, build: () => h('div', { class: 'ph-center' }, head, place, pts, gap) };
    }
    function waitPanel(s) {
      const what = h('p', { class: 'ph-said' }), title = h('h1', { class: 'ph-huge' }, 'Læst');
      return { title, what, el: h('div', { class: 'ph-wait ph-center' }, title, what, h('p', { class: 'ph-quip' }, quip('waiting', client.me + s.qn, 'Of seint að hætta við. Fáðu þér sopa.'))) };
    }
    const lockedNow = () => { const s = S(); return !!(mine && mine.qn === s.qn) || !!(me() || {}).answered; };
    function settle(wrap, w, said) {    // shared by both question types
      const on = lockedNow(), late = !on && left() === 0;
      if (on) { setText(w.title, 'Læst'); const v = mine ? mine.v : client.myAnswer; if (v != null && !w.what.firstChild) w.what.append(...said(v)); } else if (late) setText(w.title, 'Tíminn búinn');
      const shut = on || late;
      if (wrap.hasAttribute('data-locked') !== shut) {
        wrap.toggleAttribute('data-locked', shut);
        const [play, wait] = wrap.querySelector('.ph-ansbox').children; play.inert = shut; wait.inert = !shut;
      }
    }

    function qMc(s) {
      const w = waitPanel(s), box = h('div', { class: 'ph-ansbox' });
      const slabs = h('div', { class: 'ph-slabs' }, s.q.options.map((o, i) => h('button', { type: 'button', class: 'ph-slab', style: `--c:var(--a${i})`, onclick: e => {
        if (!answer(i)) return;
        const a = box.getBoundingClientRect(), r = e.currentTarget.getBoundingClientRect();
        // the tapped colour swallows the screen, then clears so the neighbours can't read it for long
        const f = h('div', { class: 'ph-flood', 'aria-hidden': 'true', style: `--c:var(--a${i})` }, h('i', { style: `--y:${r.top + r.height / 2 - a.top}px;--s:${r.height / a.height}` }), shape(i));
        box.append(f); setTimeout(() => f.remove(), calm() ? 450 : 900); patch();
      } }, shape(i), fit(h('span', { class: 'ph-opt' }, o), o.length > 24 ? 23 : 28, 15))));
      slabs.append(h('div', { class: 'ph-drift', 'aria-hidden': 'true', html: DRIFT }));
      box.append(slabs, w.el);
      const wrap = h('div', { class: 'ph-q' }, h('p', { class: 'ph-qtext' }, s.q.text), box);
      const patch = () => settle(wrap, w, v => [shape(v), h('span', null, s.q.options[v])]);
      return { ground: 'petrol', say: s.q.text, patch, tick: patch, build: () => wrap };
    }

    function isYear(q) { return !!q && (/^(year|ártal|a\.?d\.?)$/i.test(String(q.unit || '').trim()) || (!q.unit && q.min >= 800 && q.max <= 2100)); }
    function qNum(s) {
      const q = s.q, step = q.step > 0 ? q.step : 1, dec = (String(step).split('.')[1] || '').length, plain = isYear(q);
      const snap = v => +Math.min(q.max, Math.max(q.min, q.min + Math.round((v - q.min) / step) * step)).toFixed(dec);
      const tail = q.unit && !plain ? ' ' + q.unit : '';
      let val = snap((q.min + q.max) / 2), touched = false;
      const w = waitPanel(s), out = h('output', { class: 'ph-read' });
      out.style.setProperty('--n', Math.max(3, num(q.min, plain).length, num(q.max, plain).length));
      const range = h('input', { type: 'range', min: q.min, max: q.max, step, 'aria-label': 'Þín ágiskun', oninput: () => set(+range.value) });
      const track = h('div', { class: 'ph-track' }, h('i', { class: 'ph-rail' }), h('i', { class: 'ph-knob' }), range);
      function set(v) {
        val = snap(v); setText(out, num(val, plain)); range.value = val; range.setAttribute('aria-valuetext', num(val, plain) + tail);
        track.style.setProperty('--p', (val - q.min) / (q.max - q.min || 1));
      }
      const nudge = v => { if (lockedNow()) return; touched = true; set(v); };
      const from = e => { const r = track.getBoundingClientRect(), pad = 30; nudge(q.min + Math.min(1, Math.max(0, (e.clientX - r.left - pad) / (r.width - pad * 2))) * (q.max - q.min)); };
      track.addEventListener('pointerdown', e => { track.setPointerCapture(e.pointerId); from(e); });
      track.addEventListener('pointermove', e => { if (track.hasPointerCapture(e.pointerId)) from(e); });
      range.addEventListener('input', () => { touched = true; });
      const stepper = (dir, label, glyph) => {
        let t = null, n = 0;
        const b = h('button', { type: 'button', class: 'ph-step', 'aria-label': label }, glyph);
        const stop = () => { clearTimeout(t); t = null; n = 0; };
        const run = () => { if (!b.isConnected || lockedNow()) return stop(); n++; nudge(val + dir * step * (n > 45 ? 25 : n > 28 ? 10 : n > 14 ? 3 : 1)); t = setTimeout(run, n === 1 ? 380 : 70); };
        b.addEventListener('pointerdown', e => { if (e.button) return; stop(); run(); buzzPhone(8); });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(x => b.addEventListener(x, stop));
        b.addEventListener('click', e => { if (e.detail === 0) nudge(val + dir * step); });
        timers.push(stop);
        return b;
      };
      const wrap = h('div', { class: 'ph-q ph-num' }, h('p', { class: 'ph-qtext' }, q.text), h('div', { class: 'ph-ansbox' },
        h('div', { class: 'ph-dial' }, h('div', { class: 'ph-readbox' }, out, h('span', { class: 'ph-unit' }, tail.trim())), track,
          h('div', { class: 'ph-steps' }, stepper(-1, 'Minna', '−'), stepper(1, 'Meira', '+')),
          h('button', { type: 'button', class: 'ph-lock', onclick: () => { if (answer(val)) patch(); } }, 'Læsa svari')), w.el));
      set(val);
      function patch() {
        const l = left();
        if (touched && l != null && l > 0 && l < 450 && !lockedNow()) answer(val);   // forgot to press the button: count it anyway
        settle(wrap, w, v => [h('span', null, num(v, plain) + tail)]);
      }
      return { ground: 'petrol', say: q.text, patch, tick: patch, build: () => wrap };
    }

    function clueState(s) {
      const j = s.j;
      if (isMaster()) return 'master';
      if (j.check) return j.buzz === client.me ? 'wait' : (j.check.voted || []).includes(client.me) ? 'voted' : 'vote';
      if (j.buzz === client.me) return 'mine';
      if ((j.out || []).includes(client.me)) return 'out';
      return j.buzz ? 'other' : 'open';
    }
    function masterAnswer(s) {
      if (s.j.answer) return s.j.answer;
      try { return CONTENT.board.cats[s.j.ci ? s.j.ci[s.j.clue.c] : s.j.clue.c].clues[s.j.clue.r].answer; } catch (e) { return ''; }
    }

    /* ---------- which screen ---------- */
    function route(s) {
      const p = me();
      if (!s || !p || (editing && s.phase === 'lobby')) return ['join', 'join' + editing];
      const j = s.j || {}, c = j.clue || {};
      switch (s.phase) {
        case 'pintro': return ['pintro', 'pintro'];
        case 'poll': return ['poll', ['po', s.poll.k, s.poll.stage, s.poll.voted.includes(client.me)].join()];
        case 'war': return ['war', ['w', s.war.n, s.war.stage].join()];
        case 'ready': return ['ready', 'rd' + s.qn];
        case 'question': return ['question', 'q' + s.qn + (s.q && s.q.id)];
        case 'reveal': return ['reveal', ['rev', s.qn, p.correct, ((s.reveal && s.reveal.closest) || []).includes(p.id), p.guess, p.delta > 0].join()];
        case 'roulette': return s.roulette.stage === 'spin' ? ['spin', 'spin' + s.roulette.n] : ['hit', 'hit' + s.roulette.n];
        case 'jboard': return j.picker === client.me || isMaster() ? ['jpick', 'jpick' + j.picker + JSON.stringify(j.used)] : ['jwait', 'jwait' + j.picker];
        case 'jclue': { const st = clueState(s); return ['jclue', ['jc', c.c, c.r, st, j.buzz].join()]; }
        case 'jreveal': return ['jreveal', ['jr', c.c, c.r, j.result, j.buzz, p.delta].join()];
        case 'final': return finalLive ? ['hold', 'hold'] : ['final', 'final' + p.rank + s.players.length];
        case 'round': case 'scores': return [s.phase, s.phase + s.round.n];
        default: return s.phase === 'jintro' ? ['jintro', 'jintro'] : ['lobby', 'lobby'];
      }
    }

    /* ---------- quizmaster remote ---------- */
    function nextLabel(s) {
      switch (s.phase) {
        case 'lobby': return 'Byrja';
        case 'round': return 'Fyrsta spurning';
        case 'ready': return 'Byrja strax';
        case 'question': return 'Sýna svarið';
        case 'reveal': return s.qn === s.qTotal ? 'Hver vann?' : s.qn % 5 === 0 ? 'Sjá stöðuna' : 'Áfram';
        case 'roulette': return s.roulette.stage === 'spin' ? 'Sleppa snúningi' : 'Áfram';
        case 'pintro': return 'Kjósa';
        case 'poll': return s.poll.stage === 'vote' ? 'Loka kosningu' : 'Áfram';
        case 'scores': return s.round.n === 3 && !hadBoard ? 'Spila Djóbardí' : s.round.n === s.round.total ? 'Lokaúrslit' : 'Næsta umferð';
        case 'jintro': return 'Opna borðið';
        case 'jreveal': return 'Aftur að borðinu';
        case 'final': return 'Aftur í byrjun';
        default: return 'Áfram';
      }
    }
    function drawRemote(s) {
      const on = isMaster() && !!me() && !editing;
      remote.hidden = !on; if (!on) { mKey = null; return; }
      const j = s.j || {};
      const manual = s.phase === 'jclue' && !j.buzz ? s.players.filter(p => p.manual && !(j.out || []).includes(p.id)) : [];
      const k = [s.phase, !!(j && j.check), s.auto && s.auto.paused, nextLabel(s), j.buzz, manual.map(p => p.id + p.name)].join('|');
      if (k === mKey) return;
      if (mKey !== null) guard();        // the button just changed meaning under your thumb
      mKey = k;
      const btn = (t, fn, cls) => h('button', { type: 'button', class: cls || 'ph-next', onclick: fn }, t);
      const row = h('div', { class: 'ph-remote-row' }), extra = [band()];
      if (s.phase === 'jclue') {
        if (j.buzz && !j.check) row.append(btn('Sýna svarið', () => cmd('next'), 'ph-side'));
        if (j.buzz) row.append(btn('Rangt', () => cmd('judge', { ok: false }), 'ph-next no'), btn('Rétt', () => cmd('judge', { ok: true }), 'ph-next yes'));
        else {
          if (manual.length) extra.push(h('div', { class: 'ph-shout', role: 'group', 'aria-label': 'Hver kallaði?' }, h('span', null, 'Hver kallaði?'), manual.map(p => btn(p.name, () => cmd('buzzfor', { pid: p.id }), 'ph-side'))));
          row.append(btn('Enginn vissi', () => cmd('jreveal')));
        }
      } else {
        if (['reveal', 'scores', 'jboard'].includes(s.phase) && s.players.filter(x => !x.manual && x.online).length > 1) row.append(btn('Þumlastríð', () => cmd('war'), 'ph-side'));
        if (['reveal', 'scores', 'jboard'].includes(s.phase)) row.append(btn('Snúa rúllettu', () => cmd('spin'), 'ph-side'));
        if (s.auto && s.phase !== 'lobby' && s.phase !== 'final') row.append(btn(s.auto.paused ? 'Halda áfram' : 'Pása', () => cmd('pause', { on: !(S().auto && S().auto.paused) }), 'ph-side'));
        if (s.phase === 'question') row.append(btn('+10 sek.', () => cmd('more'), 'ph-side'));
        if (s.phase === 'jboard' || s.phase === 'final') {        // easy to regret: ask twice
          const label = s.phase === 'final' ? 'Nýr leikur' : 'Hætta í Djóbardí', what = s.phase === 'final' ? 'reset' : 'jend'; let armed = -1e9;
          const b = btn(label, () => {
            const ago = performance.now() - armed;
            if (ago > 3000) { armed = performance.now(); setText(b, 'Viss? Ýttu aftur'); setTimeout(() => setText(b, label), 3000); }
            else if (ago > 600) cmd(what);
          }, 'ph-next quiet'); row.append(b);
        } else row.append(btn(nextLabel(s), () => cmd('next')));
      }
      remote.replaceChildren(...extra, row);
    }

    /* ---------- render ---------- */
    function render() {
      const s = S(), p = me();
      if (p) { joining = 0; joinError = ''; wasIn = true; }
      else if (s && wasIn && client.status === 'online' && !joining) { wasIn = false; joinError = 'Þú dast úr leiknum. Viltu koma aftur?'; }
      if (s && s.phase !== lastPhase) {
        finalLive = s.phase === 'final' && !!lastPhase;
        if (s.phase !== 'lobby') editing = false;
        if (s.phase === 'lobby') hadBoard = false; else if (s.phase[0] === 'j') hadBoard = true;
        lastPhase = s.phase;
      }
      if (!s || s.phase !== 'question' || (mine && mine.qn !== s.qn)) mine = null;
      if (!s || s.phase !== 'jclue' || (s.j && s.j.buzz)) buzzed = 0;

      const [id, k] = route(s), fresh = k !== key;
      if (fresh) {
        key = k; timers.forEach(f => f()); timers = []; fits.length = 0;
        screen = SCREENS[id](s); screen.id = id;
        stage.replaceChildren(screen.build());
        ph.setAttribute('data-screen', id); ph.setAttribute('data-ground', screen.ground);
        const col = GROUND[screen.ground]; document.body.style.background = col;
        const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = col;
        if (screen.say) say(screen.say);
      }
      if (screen.patch) screen.patch();
      const m0 = mKey; drawRemote(s); drawBar(p, id); drawBanner();
      reacts.hidden = ['join', 'question', 'jclue', 'jpick'].includes(id) || (id === 'poll' && S().poll.stage === 'vote') || (id === 'war' && ['go', 'count'].includes(S().war.stage));
      tick();
      if (fresh || m0 !== mKey) runFit();
    }
    let barSig = '';
    function drawBar(p, id) {
      bar.hidden = !p || ['join', 'lobby', 'final', 'hold', 'scores', 'round'].includes(id);
      if (bar.hidden) return;
      const sig = p.avatar + p.name; if (sig !== barSig) { barSig = sig; barAv.replaceChildren(avatar(p)); setText(barName, p.name); }
      if (id !== 'question') setText(barNum, num(p.score));
    }
    function drawBanner() {
      const st = client.status, show = !!me() && st !== 'online';
      banner.hidden = !show;
      if (show) setText(banner, st === 'nohost' ? 'Sjónvarpið þagnaði. Bíddu…' : 'Tengist aftur…');
    }
    function tick() {
      const s = S(), p = me(), l = left(), on = !!p && l != null && (s.phase === 'question' || s.phase === 'jclue' || (s.phase === 'war' && s.war.stage !== 'done') || (s.phase === 'poll' && s.poll.stage === 'vote'));
      time.hidden = !on;
      if (on) {
        const f = Math.min(1, l / (s.total || l || 1));
        fill.style.transform = `scaleX(${f.toFixed(4)})`; flame.style.transform = `translateX(${(f * 100).toFixed(2)}%)`; time.toggleAttribute('data-hot', l < 5000);
      }
      if (p && screen.id === 'question') { setText(barNum, on ? String(Math.ceil(l / 1000)) : num(p.score)); if (screen.tick) screen.tick(); }
      if (joining && performance.now() - joining > 8000) { joining = 0; joinError = 'Þetta fór ekki í gegn. Reyndu aftur'; if (screen.patch) screen.patch(); }
    }
    client.on('state', render); client.on('status', render);
    render();
    setInterval(tick, 100);
    addEventListener('resize', runFit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(runFit);
    ph.addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  }

  window.PHONE = { mount };
})();

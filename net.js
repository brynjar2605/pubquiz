/* Síðasti sopinn - networking over free public MQTT brokers (WebSocket).

   Every broker in BROKERS is used at the same time and everything is sent to all of them, so the
   game survives as long as one is reachable from both the host and the phone.

   sidasti-sopinn/v1/<CODE>/s   host -> phones, retained: {h: host session, hs: its start time, n: seq, S}
   sidasti-sopinn/v1/<CODE>/u   phones -> host: {id, pid, t:'join'|'answer'|'buzz'|'pick'|'react'|'cmd'|'leave'|'ping'|'hi', ...}

   Must also run on plain http over the LAN, which is not a secure context: no crypto.randomUUID/subtle here.
   Public brokers have no logins: anyone who knows the code could read or fake messages. Fine for a pub
   quiz, so nothing private is sent beyond the names people type in.
*/
(function (root) {
  'use strict';

  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt',
  ];
  const ROOT = 'sidasti-sopinn/v1/';
  const HEARTBEAT = 4000;          // host repeats the state at least this often
  const PING = 5000;
  const PLAYER_SILENT = 15000;     // then the host shows the player as offline
  const HOST_SILENT = 12000;       // then the phone says there is no host
  const HOST_SWITCH = 10000;       // silence after which another host session may take over
  const RESEND = 1500;
  const OFFLINE_AFTER = 8000;      // no broker for this long = offline (still retrying)
  const MAX_UPLINK = 2000;         // characters; no honest phone message comes close

  /* ---------- small helpers ---------- */

  function token(n) {
    const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const bytes = new Uint8Array(n);
    try { root.crypto.getRandomValues(bytes); } catch (e) {
      for (let i = 0; i < n; i++) bytes[i] = Math.random() * 256;
    }
    return Array.from(bytes, (b) => abc[b % 36]).join('');
  }

  function emitter(names) {
    const fns = {};
    names.forEach((n) => { fns[n] = []; });
    return {
      on(name, fn) { fns[name].push(fn); return () => { fns[name] = fns[name].filter((f) => f !== fn); }; },
      emit(name, arg) { fns[name].slice().forEach((fn) => { try { fn(arg); } catch (e) { console.error(e); } }); },
    };
  }

  function parse(payload) {
    try { const m = JSON.parse(payload.toString()); return m && typeof m === 'object' ? m : null; } catch (e) { return null; }
  }

  // Calls fn when the page wakes up or the network returns. Returns an undo function.
  function onWake(fn) {
    if (!root.addEventListener || !root.document) return () => {};
    const visible = () => { if (!root.document.hidden) fn(); };
    root.document.addEventListener('visibilitychange', visible);
    root.addEventListener('pageshow', visible);
    root.addEventListener('online', visible);
    return () => {
      root.document.removeEventListener('visibilitychange', visible);
      root.removeEventListener('pageshow', visible);
      root.removeEventListener('online', visible);
    };
  }

  /* ---------- a set of broker connections used as one ---------- */

  // o: {brokers, mqtt, subscribe: topic, will: topic to clear if we vanish, onMessage(payload, packet), onUp(), onStatus(status)}
  function createPool(o) {
    const links = o.brokers.map((url) => ({ url, client: null, up: false, tries: 0, retry: null, since: 0, heard: 0 }));
    let status = 'connecting', closed = false, offlineTimer = null;

    const anyUp = () => links.some((l) => l.up);

    function setStatus(s) { if (s !== status && !closed) { status = s; o.onStatus(s); } }

    function review() {
      if (anyUp()) { clearTimeout(offlineTimer); offlineTimer = null; setStatus('online'); return; }
      if (status === 'online') setStatus('connecting');
      if (!offlineTimer) offlineTimer = setTimeout(() => { offlineTimer = null; if (!anyUp()) setStatus('offline'); }, OFFLINE_AFTER);
    }

    // mqtt.js can reconnect by itself, but a blocked WebSocket then throws from inside its timer.
    // Starting a new client each time keeps every failure here.
    function open(link) {
      clearTimeout(link.retry); link.retry = null;
      if (closed || link.client) return;
      let c;
      try {
        c = (o.mqtt || root.mqtt).connect(link.url, {
          clientId: 'sopi-' + token(14), clean: true, keepalive: 15, reconnectPeriod: 0, connectTimeout: 8000,
          will: o.will ? { topic: o.will, payload: '', qos: 1, retain: true } : undefined,
        });
      } catch (e) { retryLater(link); return; }
      link.client = c;
      link.since = Date.now();
      const giveUp = setTimeout(() => { if (!link.up) drop(link, c); }, 10000);
      c.on('error', () => {});
      c.on('close', () => { clearTimeout(giveUp); drop(link, c); });
      c.on('message', (topic, payload, packet) => {
        if (link.client !== c || closed) return;
        link.heard = Date.now();
        o.onMessage(payload, packet);
      });
      c.on('connect', () => c.subscribe(o.subscribe, { qos: 1 }, (err, granted) => {
        if (link.client !== c || closed) return;
        if (err || !granted || !granted.length || granted[0].qos > 2) { drop(link, c); return; }
        link.up = true; link.tries = 0; link.heard = Date.now();
        review();
        o.onUp();
      }));
    }

    function drop(link, c) {
      if (link.client !== c) return;
      link.client = null; link.up = false;
      try { c.end(true); } catch (e) { /* already gone */ }
      if (closed) return;
      retryLater(link);
      review();
    }

    function retryLater(link) {
      const wait = Math.min(30000, 1000 * Math.pow(2, link.tries++)) * (0.7 + Math.random() * 0.6);
      clearTimeout(link.retry);
      link.retry = setTimeout(() => open(link), wait);
    }

    links.forEach(open);
    review();

    return {
      get status() { return status; },
      publish(topic, text, opt) {
        links.forEach((l) => { if (l.up) try { l.client.publish(topic, text, opt, () => {}); } catch (e) { /* closing */ } });
        return anyUp();
      },
      // Reconnect now: missing links always, live ones if nothing was heard for `staleMs`.
      refresh(staleMs) {
        links.forEach((l) => {
          const age = Date.now() - (l.up ? l.heard : l.since);
          if (l.client && age > (l.up ? staleMs : 4000)) drop(l, l.client);
          if (!l.client) { l.tries = 0; open(l); }
        });
      },
      close(clearTopic) {
        if (closed) return;
        closed = true;
        clearTimeout(offlineTimer);
        links.forEach((l) => {
          clearTimeout(l.retry);
          const c = l.client;
          l.client = null;
          if (!c) return;
          if (!l.up) { try { c.end(true); } catch (e) { /* gone */ } return; }
          if (clearTopic) c.publish(clearTopic, '', { qos: 1, retain: true }, () => {});
          c.end(false);                                             // lets the message above get out first
          setTimeout(() => { try { c.end(true); } catch (e) { /* gone */ } }, 1500);
        });
      },
    };
  }

  /* ---------- host ---------- */

  function whereAreWe(loc) {
    const none = { url: null, localhost: false, hint: null };
    if (!loc) return none;
    const host = loc.hostname || '';
    let framed = false;
    try { framed = !!root.top && root.top !== root.self; } catch (e) { framed = true; }
    if (!/^https?:$/.test(loc.protocol) || framed || /(^|\.)(claude\.ai|claudeusercontent\.com)$/.test(host)) {
      return { url: null, localhost: false, hint: 'Bættu leikmönnum við með nafni og skráðu stigin hér á skjánum. QR-kóðinn virkar á brynjar2605.github.io/pubquiz.' };
    }
    if (/^(localhost|.+\.localhost|127(\.\d+){3}|0\.0\.0\.0|\[?::1\]?)$/.test(host)) {
      const port = loc.port ? ':' + loc.port : '';
      return {
        url: null, localhost: true,
        hint: 'Símar ná ekki í „' + host + '“. Opnaðu síðuna með IP-tölu tölvunnar: ' + loc.protocol + '//192.168.x.x' + port +
          ' (sjá System Settings > Wi-Fi > Details).',
      };
    }
    return { url: loc.origin + loc.pathname.replace(/index\.html$/, ''), localhost: false, hint: null };
  }

  // opts: {brokers, mqtt, location} - all optional
  function createHostNet(game, opts) {
    opts = opts || {};
    const events = emitter(['status']);
    const brokers = opts.brokers || root.BROKERS || BROKERS;
    const place = whereAreWe(opts.location || root.location);
    const session = token(10), started = Date.now();
    const seenIds = new Set();
    const lastSeen = new Map();       // pid -> time of last sign of life
    let pool = null, code = null, seq = 0, status = 'connecting';
    let publishTimer = null, lastPublish = 0, lastTick = Date.now();

    const topic = (leaf) => ROOT + code + '/' + leaf;

    function setStatus(s) { if (s !== status) { status = s; events.emit('status', s); } }

    function openRoom() {
      if (pool) pool.close(topic('s'));
      code = game.S.code;
      lastSeen.clear();
      pool = createPool({
        brokers, mqtt: opts.mqtt, subscribe: topic('u'), will: topic('s'),
        onMessage, onUp: publishSoon, onStatus: setStatus,
      });
      setStatus(pool.status);
    }

    function publishNow() {
      clearTimeout(publishTimer); publishTimer = null;
      lastPublish = Date.now();
      const S = Object.assign({}, game.S, { left: game.left() });
      pool.publish(topic('s'), JSON.stringify({ h: session, hs: started, n: ++seq, S }), { qos: 1, retain: true });
    }

    // Bundles a burst of changes (everyone answering at once) into one message.
    function publishSoon() { if (!publishTimer) publishTimer = setTimeout(publishNow, 30); }

    function onMessage(payload) {
      if (payload.length > MAX_UPLINK) return;
      const m = parse(payload);
      if (!m || typeof m.id !== 'string' || m.id.length > 40 || typeof m.pid !== 'string' || seenIds.has(m.id)) return;
      seenIds.add(m.id);
      if (seenIds.size > 3000) seenIds.delete(seenIds.values().next().value);
      // Browsers slow our timers right down in a hidden tab, but messages still arrive: let them drive the heartbeat.
      if (Date.now() - lastPublish > HEARTBEAT) publishNow();
      if (m.t === 'hi') { publishSoon(); return; }
      if (game.S.players.some((p) => p.id === m.pid)) {
        lastSeen.set(m.pid, Date.now());
        game.setOnline(m.pid, true);
      }
      game.receive(m.pid, m);
      if (m.t === 'join') { lastSeen.set(m.pid, Date.now()); publishSoon(); }
    }

    function tick() {
      const t = Date.now();
      // The Mac slept or the tab was frozen: that silence is ours, not the players'.
      if (t - lastTick > 10000) { lastSeen.clear(); pool.refresh(20000); }
      lastTick = t;
      if (pool.status !== 'online') lastSeen.clear();
      game.S.players.forEach((p) => {
        if (p.manual || !p.online) return;
        if (!lastSeen.has(p.id)) lastSeen.set(p.id, t);
        else if (t - lastSeen.get(p.id) > PLAYER_SILENT) game.setOnline(p.id, false);
      });
      if (t - lastPublish >= HEARTBEAT - 500) publishNow();
    }

    const offState = game.on('state', (S) => { if (S.code !== code) openRoom(); publishSoon(); });
    const offWake = onWake(() => pool.refresh(Infinity));
    openRoom();
    const ticker = setInterval(tick, 500);

    return {
      get status() { return status; },
      get joinUrl() { return place.url && place.url + '#' + code; },
      localhost: place.localhost,
      joinHint: place.hint,
      on: events.on,
      close(keepRoom) {
        clearInterval(ticker); clearTimeout(publishTimer); offState(); offWake();
        pool.close(keepRoom ? null : topic('s'));
      },
    };
  }

  /* ---------- phone ---------- */

  function memoryStorage() {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
  }

  function storageOrMemory(given, slot) {
    let s = given;
    if (!s) try { s = root.localStorage; s.getItem('x'); } catch (e) { s = null; }
    const fallback = memoryStorage();
    const key = (k) => 'sidasti-sopinn:' + k + (slot ? ':' + slot : '');
    return {
      get(k) {
        try { const v = s && s.getItem(key(k)); if (v != null) return JSON.parse(v); } catch (e) { /* unreadable */ }
        const v = fallback.getItem(k);
        return v == null ? null : JSON.parse(v);
      },
      set(k, v) {
        const text = JSON.stringify(v);
        fallback.setItem(k, text);
        try { if (s) s.setItem(key(k), text); } catch (e) { /* private mode: memory will do */ }
      },
    };
  }

  // opts: {brokers, mqtt, storage, slot} - all optional. `slot` gives one browser several players.
  function createClient(code, opts) {
    opts = opts || {};
    code = String(code).toUpperCase();
    const events = emitter(['state', 'status']);
    const store = storageOrMemory(opts.storage, opts.slot);
    const base = ROOT + code + '/';
    const perf = () => performance.now();

    let me = store.get('pid');
    if (typeof me !== 'string' || !/^p[a-z0-9]{8,24}$/.test(me)) { me = 'p' + token(14); store.set('pid', me); }
    let profile = store.get('profile');
    let joined = store.get('joined') === code && !!profile;     // we want to be in this game
    let kicked = false;

    let host = null;               // {h, hs, n, heard}: the host session we follow
    let raw = null;                // last state as the host sent it
    let S = null;                  // the same with our own optimistic touches
    let wasIn = null;              // host session in which we have seen ourselves in the list
    let status = 'connecting', upSince = 0;
    let endsAt = null, clockKey = null;
    let answer = null;             // {qn, v, sent}
    let taps = { war: 0, n: 0, sent: 0, end: 0 }; let tapTimer = null;
    let buzz = null;               // {c, r, n, sent}
    let joinSent = 0, pingSent = 0;
    let outbox = [];               // taps made during a short gap in the connection

    const pool = createPool({
      brokers: opts.brokers || root.BROKERS || BROKERS, mqtt: opts.mqtt, subscribe: base + 's',
      onMessage, onUp, onStatus: reviewStatus,
    });

    /* --- sending --- */

    function send(t, fields, qos) {
      const m = Object.assign({}, fields, { id: token(12), pid: me, t });
      const ok = pool.publish(base + 'u', JSON.stringify(m), { qos: qos === 0 ? 0 : 1 });
      if (!ok && qos !== 0) outbox.push({ m, at: Date.now() });
      return ok;
    }

    function onUp() {
      upSince = Date.now();
      send('hi', {}, 0);
      const waiting = outbox.filter((x) => Date.now() - x.at < 4000);
      outbox = [];
      waiting.forEach((x) => pool.publish(base + 'u', JSON.stringify(x.m), { qos: 1 }));
      if (joined) { ping(); sendJoinIfMissing(); }
    }

    function ping() { pingSent = Date.now(); send('ping', {}, 0); }

    function sendJoin() {
      joinSent = Date.now();
      send('join', { name: profile.name, avatar: profile.avatar, dry: profile.dry }, 1);
    }

    const mine = (state) => (state ? state.players.find((p) => p.id === me) : null) || null;

    function sendJoinIfMissing() {
      const p = mine(raw);
      if (joined && raw && !(p && p.online) && Date.now() - joinSent > 2000) sendJoin();
    }

    /* --- receiving --- */

    function onMessage(payload, packet) {
      const m = parse(payload);
      if (!m || typeof m.h !== 'string' || typeof m.hs !== 'number' || typeof m.n !== 'number') return;
      if (!m.S || m.S.v !== 1 || m.S.code !== code || !Array.isArray(m.S.players)) return;
      const t = Date.now(), live = !(packet && packet.retain);
      if (host && m.h === host.h) {
        if (m.n <= host.n) return;                                  // same message via another broker, or late
      } else if (host) {
        const newer = m.hs > host.hs && m.hs < t + 24 * 3600e3;
        const silent = live && t - host.heard > HOST_SWITCH;
        if (!newer && !silent) return;                              // stick with the host we know
        clockKey = null;
      }
      host = { h: m.h, hs: m.hs, n: m.n, heard: live ? t : host && host.h === m.h ? host.heard : 0 };
      raw = m.S;
      setClock(raw);
      noticeMembership();
      settlePending();
      syncTaps();
      publishState();
      reviewStatus();
    }

    // Each message gives an estimate of the end that is late by its travel time: keep the earliest one
    // for the same countdown, unless the host's clock clearly moved (it was paused or extended).
    function setClock(st) {
      if (typeof st.left !== 'number') { endsAt = null; clockKey = null; return; }
      const j = st.j, key = [st.phase, st.qn, st.total, j && j.clue ? [j.clue.c, j.clue.r, j.out.length] : ''].join();
      const guess = perf() + st.left;
      endsAt = key === clockKey && guess - endsAt < 3000 ? Math.min(endsAt, guess) : guess;
      clockKey = key;
    }

    function noticeMembership() {
      if (mine(raw)) { if (joined) wasIn = host.h; return; }
      if (joined && wasIn === host.h) {                             // we were in this very game and now we're not
        joined = false; kicked = true; store.set('joined', null);
      } else sendJoinIfMissing();
    }

    function settlePending() {
      const p = mine(raw);
      if (answer && (raw.phase !== 'question' || raw.qn !== answer.qn || (p && p.answered))) answer.done = true;
      const j = raw.j;
      if (buzz && !(raw.phase === 'jclue' && !j.buzz && j.clue.c === buzz.c && j.clue.r === buzz.r && j.out.length === buzz.n)) buzz = null;
    }

    // Thumb war: the phone's own count is the true one. It only learns from the TV after a reload in mid-war,
    // and at the bell it hands in the final number until the TV confirms it, so both screens end up the same.
    function syncTaps() {
      const w = raw && raw.phase === 'war' && raw.war, i = w ? w.pids.indexOf(me) : -1;
      if (i < 0) return;
      if (taps.war !== w.n) taps = { war: w.n, n: 0, sent: 0, end: 0 };
      taps.n = Math.max(taps.n, w.taps[i]);
      if (w.stage === 'count' && !w.final.includes(me) && Date.now() - taps.end > 450) {
        taps.end = Date.now();
        send('tap', { n: taps.n, war: taps.war, end: true }, 1);
      }
    }

    function publishState() {
      const pendingAnswer = answer && !answer.done;
      S = Object.assign({}, raw, {
        players: raw.players
          .filter((p) => p.id !== me || joined)                     // after leave() we are out, whatever the host remembers
          .map((p) => (p.id === me && pendingAnswer ? Object.assign({}, p, { answered: true }) : p)),
      });
      events.emit('state', S);
    }

    /* --- status and housekeeping --- */

    function reviewStatus() {
      const t = Date.now();
      let s = pool ? pool.status : 'connecting';
      if (s === 'online') {
        const heard = host ? host.heard : 0;
        if (t - heard > HOST_SILENT) s = t - Math.max(heard, upSince) > HOST_SILENT ? 'nohost' : 'connecting';
      }
      if (s !== status) { status = s; events.emit('status', s); }
    }

    function tick() {
      const t = Date.now();
      if (joined && t - pingSent >= PING) ping();
      sendJoinIfMissing();
      if (answer && !answer.done && t - answer.sent >= RESEND) sendAnswer();
      if (buzz && t - buzz.sent >= RESEND) sendBuzz();
      syncTaps();
      reviewStatus();
    }

    function sendAnswer() { answer.sent = Date.now(); send('answer', { qn: answer.qn, v: answer.v }, 1); }
    function sendBuzz() { buzz.sent = Date.now(); send('buzz', { c: buzz.c, r: buzz.r, n: buzz.n }, 1); }

    // Phones cut sockets when locked, often without telling us.
    const offWake = onWake(() => { pool.refresh(6000); if (pool.status === 'online') onUp(); });
    const ticker = setInterval(tick, 500);

    return {
      me,
      get S() { return S; },
      get status() { return status; },
      get endsAt() { return endsAt; },
      get profile() { return profile; },
      get kicked() { return kicked; },                              // the host removed us; join() again is allowed
      get full() { return !!raw && raw.players.length >= 20 && !mine(raw); },
      get myAnswer() { return answer && raw && answer.qn === raw.qn ? answer.v : null; },
      on: events.on,

      join(p) {
        const name = p && typeof p.name === 'string' ? p.name.trim() : '';
        if (!name) return false;
        profile = { name, avatar: p.avatar, dry: p.dry === true };
        joined = true; kicked = false; wasIn = null;
        store.set('profile', profile);
        store.set('joined', code);
        sendJoin();
        return true;
      },
      answer(v) {
        const p = mine(S);
        if (!S || S.phase !== 'question' || !p || p.answered || !Number.isFinite(v)) return false;
        answer = { qn: S.qn, v, sent: 0, done: false };
        sendAnswer();
        publishState();
        return true;
      },
      buzz() {
        const j = S && S.phase === 'jclue' && S.j;
        if (!j || j.buzz || j.out.includes(me) || me === S.master || !mine(S)) return false;
        if (!buzz) { buzz = { c: j.clue.c, r: j.clue.r, n: j.out.length, sent: 0 }; sendBuzz(); }
        return true;
      },
      pick(c, r) {
        if (!S || S.phase !== 'jboard' || S.j.picker !== me) return false;
        send('pick', { c, r }, 1);
        return true;
      },
      // Thumb war: count here and tell the TV the running total a few times a second. See syncTaps for the bell.
      tap() {
        const w = S && S.phase === 'war' && S.war;
        if (!w || w.stage !== 'go' || !w.pids.includes(me) || (endsAt !== null && performance.now() > endsAt)) return 0;
        taps.n++;
        const tell = (qos) => { taps.sent = Date.now(); send('tap', { n: taps.n, war: taps.war }, qos); };
        if (Date.now() - taps.sent > 280) tell(0);
        clearTimeout(tapTimer);
        tapTimer = setTimeout(() => tell(1), 300);
        return taps.n;
      },
      get taps() { return S && S.phase === 'war' && S.war && taps.war === S.war.n ? taps.n : 0; },
      choose(whom) {
        const w = S && S.phase === 'poll' && S.poll;
        if (!w || w.stage !== 'vote' || w.voted.includes(me)) return false;
        send('poll', { whom, k: w.k }, 1);
        return true;
      },
      vote(ok) {
        const k = S && S.phase === 'jclue' && S.j.check;
        if (!k || S.j.buzz === me || k.voted.includes(me)) return false;
        send('vote', { ok: !!ok, c: S.j.clue.c, r: S.j.clue.r }, 1);
        return true;
      },
      react(e) { return send('react', { e }, 0); },
      cmd(cmd, args) {
        if (!S || S.master !== me) return false;
        args = Object.assign({}, args);
        if (cmd === 'judge' && !args.pid && S.j) args.pid = S.j.buzz;
        send('cmd', { cmd, args, phase: S.phase, qn: S.qn }, 1);
        return true;
      },
      leave() {
        send('leave', {}, 1);
        joined = false; wasIn = null; answer = null; buzz = null;
        store.set('joined', null);
        if (raw) publishState();
      },
      close() { clearInterval(ticker); offWake(); pool.close(); },
    };
  }

  root.createHostNet = createHostNet;
  root.createClient = createClient;
})(typeof window !== 'undefined' ? window : globalThis);

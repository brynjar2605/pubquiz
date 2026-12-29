/* Síðasti sopinn - game engine.
   Host-authoritative state machine. No DOM, no network. See CONTRACT.md for the shape of S.

   createGame(CONTENT, opts) -> game
   opts (all optional, for tests): now, wall, random, setTimeout, clearTimeout, storage, code
*/
(function (root) {
  'use strict';

  const STORE_KEY = 'sidasti-sopinn:game';
  const SAVE_VERSION = 1;
  const MAX_AGE = 12 * 3600 * 1000;
  const MAX_PLAYERS = 20;
  const NAME_LEN = 14;
  const AVATARS = 12;
  const GRACE = 350;              // ms of slack so a last-second tap survives the trip to the host
  const MORE = 10000;
  const BUZZ_WINDOW = 25000;
  const TALK_MS = 10000;          // time to say the answer out loud before it is shown
  const VOTE_MS = 20000;
  const READY_MS = 3000;          // "next question coming", and longer right after the roulette
  const READY_AFTER_SPIN = 6000;
  const PER_ROUND = 5, NUMS = 1, BOARD_CATS = 4;      // drawn from the bigger pools in CONTENT
  const WAR_INTRO_MS = 6000;     // thumb war: who, against whom, 3-2-1
  const WAR_MS = 10000;
  const WAR_CHANCE = 0.35;       // how often a due roulette turns into a thumb war instead
  const WAR_MAX_SIPS = 5;
  const WAR_COUNT_MS = 4000;     // after the bell: how long to wait for the phones' final counts
  const MAX_TAPS_PER_S = 200;    // only stops nonsense from the internet; ten fingers stay far below it
  const POLL_MS = 30000;         // "most likely to": time to vote, then a drum roll
  const DRUM_MS = 3000;
  const POLLS = 3;
  const POLL_SIPS = 2;
  const USED_KEY = 'sidasti-sopinn:used';
  const REOPEN_MIN = 5000;        // after a wrong answer the others get at least this long
  const SPIN_MS = 5500;
  const PENALTY_MS = 3500;
  const SPIN_CHANCE = 0.45;
  // Autoplay: how long each screen stays up before the game moves on by itself.
  const AUTO = { round: 9000, reveal: 16000, scores: 13000, jintro: 10000, pintro: 9000, jboard: 30000, jreveal: 11000 };
  const AUTO_SHOUTED = 25000;     // a reveal where the host still has to tap in who was right
  const HOLD = 20;                // seconds a punishment stays up, set in the lobby
  const MAX_DRY_SPELL = 3;        // never more than this many questions in a row without a roulette
  const CODE_ABC = 'BCDFGHJKMNPRSTVWXZ';   // no lookalikes, and no vowels so it can't spell anything
  const PHONE_PID = /^p[a-z0-9]{8,24}$/;
  // What a quizmaster's phone may do. `reset` is only allowed from the final screen (play again).
  const MASTER_CMDS = ['next', 'spin', 'pick', 'judge', 'jreveal', 'jend', 'mark', 'award', 'buzzfor',
    'addManual', 'kick', 'master', 'set', 'more', 'pause', 'war', 'poll'];
  const FALLBACK_PENALTY = { title: 'Skál', text: 'Einn kurteisissopi. Þú slappst vel.', dry: 'Einn kurteisissopi af þínum drykk.', kind: 'sip', weight: 1 };

  function createGame(CONTENT, opts) {
    opts = opts || {};
    const now = opts.now || (() => performance.now());
    const wall = opts.wall || (() => Date.now());
    const random = opts.random || Math.random;
    const later = opts.setTimeout || ((f, ms) => setTimeout(f, ms));
    const cancel = opts.clearTimeout || ((t) => clearTimeout(t));
    const storage = opts.storage || safeStorage();

    let rounds = CONTENT.rounds;  // in this game's running order, see deal()
    let questions = [];
    let boardIds = [];            // which categories of CONTENT.board are on tonight's board
    const interludeAfter = Math.ceil(CONTENT.rounds.length / 2) - 1;   // round index

    deal(null);
    const listeners = { state: [], react: [] };
    const lastReact = new Map();
    let g = fresh();              // everything that must survive a refresh (plain JSON)
    let S = null;                 // public snapshot, rebuilt on every change
    let handle = null;            // running timer
    let ends = null;              // now()-clock time when it runs out
    let pending = readSaved();    // a game left behind by an earlier tab, until resumed or replaced

    /* ---------- running order ---------- */

    function shuffled(list) {
      const a = list.slice();
      for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; }
      return a;
    }

    // What earlier games on this computer have already shown, so evenings don't repeat themselves.
    function usedIds() {
      try { const u = JSON.parse(storage.getItem(USED_KEY)); if (Array.isArray(u)) return u.filter((x) => typeof x === 'string'); } catch (e) { /* none */ }
      return (CONTENT.playedBefore || []).slice();
    }
    function remember(id) {
      const u = usedIds();
      if (u.includes(id)) return;
      u.push(id);
      try { storage.setItem(USED_KEY, JSON.stringify(u)); } catch (e) { /* storage blocked */ }
    }
    // n random ones, unseen first; only when a pile runs dry do the oldest ones come back.
    function draw(list, idOf, n, used) {
      const seen = (x) => used.indexOf(idOf(x));
      const unseen = shuffled(list.filter((x) => seen(x) < 0));
      const old = list.filter((x) => seen(x) >= 0).sort((a, b) => seen(a) - seen(b));
      return unseen.concat(old).slice(0, n);
    }

    // Rounds, questions and answer options in random order. The last round is written as a finale and stays last.
    function newOrder() {
      if (!opts.shuffle) return null;
      const keys = (list) => list.map((_, i) => i), used = usedIds();
      const ids = keys(CONTENT.rounds), last = ids.pop();
      const order = shuffled(ids).concat(last).map((ri) => {
        const all = CONTENT.rounds[ri].questions, id = (q) => q.id;
        const nums = draw(all.filter((q) => q.type === 'num'), id, NUMS, used);
        const mcs = draw(all.filter((q) => q.type === 'mc'), id, PER_ROUND - nums.length, used);
        return { r: ri, q: shuffled(mcs.concat(nums)).map((q) => ({ q: q.id, o: q.options ? shuffled(keys(q.options)) : null })) };
      });
      const cats = CONTENT.board ? CONTENT.board.cats : [];
      return { rounds: order, board: shuffled(draw(keys(cats), (i) => 'board:' + cats[i].title, BOARD_CATS, used)) };
    }

    // Saved with the game, so a refresh keeps the same order. No order (older saves) means as written.
    // An order saved by an earlier version is a plain list of rounds, with question numbers for ids.
    function deal(saved) {
      const order = Array.isArray(saved) ? saved : saved && saved.rounds;
      boardIds = saved && saved.board ? saved.board.slice() : [0, 1, 2, 3];
      rounds = order ? order.map((x) => CONTENT.rounds[x.r]) : CONTENT.rounds;
      questions = [];
      rounds.forEach((round, i) => (order ? order[i].q : round.questions.slice(0, PER_ROUND)).forEach((x) => {
        let q = !order ? x : typeof x.q === 'number' ? round.questions[x.q] : round.questions.find((y) => y.id === x.q);
        if (!q) throw new Error('question gone');
        if (order && x.o) q = Object.assign({}, q, { options: x.o.map((k) => q.options[k]), answer: x.o.indexOf(q.answer) });
        questions.push({ q, r: i });
      }));
    }

    /* ---------- state ---------- */

    function fresh() {
      const order = newOrder();
      deal(order);
      return {
        order,
        code: opts.code || makeCode(), phase: 'lobby', qi: 0, players: [], master: null, nextManual: 1,
        settings: { seconds: opts.seconds || 20, roulette: 'sometimes', hold: HOLD },
        timer: null,                       // {kind, left, total}
        answers: {}, res: null, closest: null,
        roulette: null, spins: 0, sinceSpin: 0, lastVictim: null, hits: {}, finished: [], usedPenalties: [],
        war: null, wars: 0, lastWar: [],
        poll: null, polls: 0, pollDone: false,
        j: null, jDone: false, paused: false,
      };
    }

    function makeCode() {
      let c = '';
      while (c.length < 5) c += CODE_ABC[Math.floor(random() * CODE_ABC.length)];
      return c;
    }

    const player = (pid) => g.players.find((p) => p.id === pid) || null;
    const here = () => g.players.filter((p) => !p.gone);
    const cur = () => questions[g.qi];
    const pickOne = (list) => list[Math.floor(random() * list.length)];
    const num = (x) => (typeof x === 'number' ? x : null);

    function pickWeighted(list, weight) {
      const w = list.map(weight);
      let x = random() * w.reduce((a, b) => a + b, 0);
      for (let i = 0; i < list.length; i++) { x -= w[i]; if (x < 0) return list[i]; }
      return list[list.length - 1];
    }

    function buildState() {
      const { q, r } = cur();
      const round = rounds[r];
      const showing = g.phase === 'reveal';
      const inQuestion = g.phase === 'question' || showing;
      const results = showing ? g.res : g.phase === 'jreveal' ? clueResults() : null;
      return {
        v: 1, code: g.code, phase: g.phase,
        left: left(), total: isPublicTimer() ? g.timer.total : null,
        qn: g.qi + 1, qTotal: questions.length,
        round: { n: r + 1, total: CONTENT.rounds.length, title: round.title, blurb: round.blurb },
        players: g.players.map((p) => {
          const res = results && results[p.id];
          return {
            id: p.id, name: p.name, avatar: p.avatar, score: p.score,
            delta: res ? res.delta : 0,
            rank: 1 + g.players.filter((o) => o.score > p.score).length,
            online: p.online, manual: p.manual, dry: p.dry,
            answered: inQuestion && p.id in g.answers,
            correct: res ? res.correct : null,
            guess: res ? res.guess : null,
          };
        }),
        master: g.master,
        q: inQuestion ? {
          id: q.id, type: q.type, text: q.text, options: q.options || null,
          unit: q.unit || null, min: num(q.min), max: num(q.max), step: num(q.step),
        } : null,
        reveal: showing ? {
          answer: q.answer, fact: q.fact || '',
          counts: q.type === 'mc' ? q.options.map((_, i) => Object.values(g.answers).filter((a) => a.v === i).length) : null,
          closest: q.type === 'num' ? g.closest.slice() : null,
        } : null,
        roulette: g.phase === 'roulette' ? {
          n: g.spins, victim: g.roulette.victim, pool: g.roulette.pool.slice(),
          penalty: Object.assign({}, g.roulette.penalty), stage: g.roulette.stage,
        } : null,
        war: g.phase === 'war' ? {
          n: g.wars, pids: g.war.pids.slice(), taps: g.war.pids.map((p) => g.war.taps[p]), stage: g.war.stage,
          loser: g.war.loser, sips: g.war.sips, final: g.war.final || [],
        } : null,
        poll: g.phase === 'poll' ? {
          k: g.polls, n: g.poll.i + 1, total: g.poll.texts.length, text: g.poll.texts[g.poll.i], stage: g.poll.stage,
          voted: Object.keys(g.poll.votes), voters: pollVoters().length, sips: POLL_SIPS,
          tally: g.poll.stage === 'show' ? pollTally() : null, picked: g.poll.stage === 'show' ? pollPicked() : null,
        } : null,
        j: g.j && g.phase[0] === 'j' ? boardState() : g.phase === 'jintro' ? { title: CONTENT.board.title, cats: boardCats().map((c) => c.title), used: [], out: [], picker: null, clue: null, buzz: null, check: null } : null,
        settings: Object.assign({}, g.settings),
        auto: !opts.auto ? null : {
          paused: !!g.paused, total: g.timer && g.timer.kind === 'auto' ? g.timer.total : null,
          left: g.timer && g.timer.kind === 'auto' && ends !== null ? Math.max(0, Math.round(ends - now())) : null,
        },
      };
    }

    function boardState() {
      const j = g.j, b = CONTENT.board, cats = boardCats();
      const clue = j.clue && cats[j.clue.c].clues[j.clue.r];
      return {
        title: b.title, cats: cats.map((c) => c.title), ci: boardIds.slice(), values: b.values.slice(),
        check: j.check && g.phase === 'jclue' ? {
          answer: clue.answer, yes: count(true), no: count(false), voters: voters().length, voted: Object.keys(j.check.votes),
        } : null,
        used: j.used.map((c) => c.slice()), picker: j.picker,
        double: !!clue && j.clue.c === j.double.c && j.clue.r === j.double.r,
        clue: clue ? { c: j.clue.c, r: j.clue.r, text: clue.text, value: j.clue.value } : null,
        buzz: j.buzz, out: j.out.slice(),
        answer: g.phase === 'jreveal' ? clue.answer : null,
        result: j.result,
      };
    }

    const boardCats = () => boardIds.map((i) => CONTENT.board.cats[i]).filter(Boolean);

    function clueResults() {
      const res = {};
      g.j.out.forEach((pid) => { res[pid] = { correct: false, guess: null, delta: -g.j.clue.value }; });
      if (g.j.winner) res[g.j.winner] = { correct: true, guess: null, delta: g.j.clue.value };
      return res;
    }

    function emit() {
      arm();
      S = buildState();
      save();
      listeners.state.slice().forEach((fn) => guard(fn, S));
    }

    // A crashing view must not take the game down with it.
    function guard(fn, arg) {
      try { fn(arg); } catch (e) { console.error(e); }
    }

    /* ---------- timer (one at a time) ---------- */

    // These are shown as a countdown; the roulette stages and autoplay are internal.
    function isPublicTimer() {
      return !!g.timer && ['question', 'clue', 'talk', 'check', 'ready', 'warintro', 'war', 'poll'].includes(g.timer.kind);
    }

    function left() {
      return isPublicTimer() && ends !== null ? Math.max(0, Math.round(ends - now())) : null;
    }

    function startTimer(kind, ms, total) {
      stopTimer();
      g.timer = { kind, left: ms, total: total || ms };
      ends = now() + ms;
      handle = later(onTimer, ms + (kind === 'question' ? GRACE : kind === 'war' ? GRACE : 0));
    }

    function stopTimer() {
      if (handle !== null) cancel(handle);
      handle = null; ends = null; g.timer = null;
    }

    /* ---------- autoplay ---------- */

    function autoMs() {
      if (!opts.auto || g.paused || !here().some((p) => p.manual || p.online)) return 0;   // nobody left: wait
      if (g.phase === 'roulette') return g.roulette.stage === 'done' ? (g.settings.hold || HOLD) * 1000 : 0;
      if (g.phase === 'poll') return g.poll.stage === 'show' ? 13000 : 0;
      if (g.phase === 'war') return g.war.stage === 'done' ? Math.max(12, g.settings.hold || HOLD) * 1000 : 0;
      if (g.phase === 'reveal' && here().some((p) => p.manual)) return AUTO_SHOUTED;
      return AUTO[g.phase] || 0;
    }

    // Called on every change. Starts the countdown once per screen, never restarts it for the same one.
    function arm() {
      const mine = g.timer && g.timer.kind === 'auto';
      if (g.timer && !mine) return;                    // a question, clue or spin is running
      const ms = autoMs();
      const key = [g.phase, g.qi, g.spins, g.wars || 0, g.polls || 0, g.j ? g.j.used.flat().filter(Boolean).length : ''].join('|');
      if (!ms) { if (mine) stopTimer(); return; }
      if (mine && g.timer.key === key) return;
      startTimer('auto', ms);
      g.timer.key = key;
    }

    function onTimer() {
      const kind = g.timer && g.timer.kind;
      if (kind === 'question') endQuestion();
      else if (kind === 'clue') revealClue(g.j.result);
      else if (kind === 'talk') openCheck();
      else if (kind === 'check') closeVote();
      else if (kind === 'ready') startQuestion();
      else if (kind === 'poll') pollDrum();
      else if (kind === 'drum') { stopTimer(); g.poll.stage = 'show'; }
      else if (kind === 'warintro') warGo();
      else if (kind === 'war') warCount();
      else if (kind === 'warcount') warEnd();
      else if (kind === 'spin') showPenalty();
      else if (kind === 'penalty') { stopTimer(); g.roulette.stage = 'done'; }
      else if (kind === 'auto') { stopTimer(); next(); }
      else return;
      emit();
    }

    /* ---------- questions ---------- */

    function startQuestion() {
      g.phase = 'question';
      if (opts.shuffle) remember(cur().q.id);
      g.answers = {}; g.res = null; g.closest = null;
      startTimer('question', g.settings.seconds * 1000);
    }

    function takeAnswer(p, v) {
      const q = cur().q;
      if (g.phase !== 'question' || p.manual || p.id in g.answers || !Number.isFinite(v)) return false;
      if (q.type === 'mc') {
        if (!Number.isInteger(v) || v < 0 || v >= q.options.length) return false;
      } else {
        if (v < q.min || v > q.max) return false;
        const step = q.step || 1;
        v = Math.min(q.max, Number((q.min + Math.round((v - q.min) / step) * step).toFixed(6)));
      }
      g.answers[p.id] = { v, share: Math.min(1, left() / g.timer.total) };
      endIfAllIn(); pollIfAllIn();
      return true;
    }

    function endIfAllIn() {
      if (g.phase !== 'question') return;
      const phones = here().filter((p) => p.online && !p.manual);
      if (phones.length && phones.every((p) => p.id in g.answers)) endQuestion();
    }

    function endQuestion() {
      stopTimer();
      const q = cur().q;
      const res = g.res = {};
      g.closest = [];
      g.players.forEach((p) => {
        const a = g.answers[p.id];
        res[p.id] = { correct: p.manual ? null : false, guess: a ? a.v : null, delta: 0 };
        if (a && q.type === 'mc' && a.v === q.answer) {
          res[p.id].correct = true;
          res[p.id].delta = 500 + Math.round(500 * a.share);
        }
      });
      if (q.type === 'num') scoreClosest(q, res);
      g.players.forEach((p) => {
        const r = res[p.id];
        r.auto = r.delta; r.autoCorrect = r.correct;       // so `mark` can be redone or undone
        p.score += r.delta;
      });
      g.sinceSpin++;
      g.phase = 'reveal';
    }

    function scoreClosest(q, res) {
      const off = (pid) => Number(Math.abs(g.answers[pid].v - q.answer).toFixed(6));
      const pids = g.players.map((p) => p.id).filter((pid) => pid in g.answers);
      const steps = Array.from(new Set(pids.map(off))).sort((a, b) => a - b);
      pids.forEach((pid) => {
        if (off(pid) === steps[0]) {
          g.closest.push(pid);
          res[pid].correct = true;
          res[pid].delta = steps[0] === 0 ? 1500 : 1000;
        } else if (off(pid) === steps[1]) res[pid].delta = 500;
      });
    }

    // Host's word is final: ok true/false overrides, ok null goes back to the automatic result.
    function mark(pid, ok) {
      const p = player(pid);
      if (g.phase !== 'reveal' || !p || ![true, false, null].includes(ok)) return false;
      const isNum = cur().q.type === 'num';
      const r = g.res[pid] || (g.res[pid] = { correct: null, guess: null, delta: 0, auto: 0, autoCorrect: null });
      const correct = ok === null ? r.autoCorrect : ok;
      const delta = ok === null ? r.auto : !ok ? 0 : r.autoCorrect ? r.auto : isNum ? 1000 : 750;
      p.score += delta - r.delta;
      r.delta = delta; r.correct = correct;
      if (g.timer && g.timer.kind === 'auto' && ends - now() < 6000) { const k = g.timer.key; startTimer('auto', 6000); g.timer.key = k; }
      if (isNum) {
        g.closest = g.closest.filter((id) => id !== pid);
        if (correct) g.closest.push(pid);
      }
      return true;
    }

    /* ---------- moving on ---------- */

    function next() {
      switch (g.phase) {
        case 'lobby': g.phase = 'round'; return true;
        case 'round': startQuestion(); return true;
        case 'ready': startQuestion(); return true;
        case 'question': endQuestion(); return true;
        case 'reveal':
          if (rouletteIsDue() && ((opts.wars && random() < WAR_CHANCE && startWar('reveal')) || startRoulette('reveal'))) return true;
          afterQuestion(); return true;
        case 'roulette':
          if (g.roulette.stage === 'spin') showPenalty(); else leaveRoulette();
          return true;
        case 'pintro': startPoll(POLLS, null); return true;
        case 'poll':
          if (g.poll.stage === 'vote') pollDrum(); else if (g.poll.stage === 'drum') { stopTimer(); g.poll.stage = 'show'; } else afterPoll();
          return true;
        case 'war':
          if (g.war.stage === 'intro') warGo(); else if (g.war.stage === 'go') warCount(); else if (g.war.stage === 'count') warEnd(); else leaveWar();
          return true;
        case 'scores': afterScores(); return true;
        case 'jintro': startBoard(); return true;
        case 'jboard': return pickRandomClue();
        case 'jclue':
          if (g.j.buzz) return openCheck();                 // then it has to be judged
          return revealClue(g.j.result);
        case 'jreveal': afterClue(); return true;
        default: return false;
      }
    }

    // A short breather that says a new question is on its way.
    function getReady(ms) {
      if (!opts.ready) return startQuestion();
      g.phase = 'ready';
      startTimer('ready', ms);
    }

    function afterQuestion(ms) {
      const following = questions[g.qi + 1];
      if (following && following.r === cur().r) { g.qi++; getReady(ms || READY_MS); }
      else g.phase = following || !opts.ready ? 'scores' : 'final';       // no standings before the podium
    }

    function afterScores() {
      if (!questions[g.qi + 1]) { g.phase = 'final'; return; }
      if (cur().r === interludeAfter && CONTENT.board && !g.jDone) { g.phase = 'jintro'; return; }
      if (opts.polls && cur().r === CONTENT.rounds.length - 2 && !g.pollDone && canPoll()) { g.pollDone = true; g.phase = 'pintro'; return; }
      g.qi++;
      g.phase = 'round';
    }

    /* ---------- roulette ---------- */

    function rouletteIsDue() {
      const mode = g.settings.roulette;
      if (mode === 'every') return true;
      if (mode === 'off') return false;
      return g.sinceSpin > MAX_DRY_SPELL || random() < SPIN_CHANCE;
    }

    function startRoulette(from) {
      const pool = here();
      if (!pool.length) return false;
      const candidates = pool.length > 1 ? pool.filter((p) => p.id !== g.lastVictim) : pool;
      const fewest = Math.min(...candidates.map((p) => g.hits[p.id] || 0));
      const wrong = (p) => from === 'reveal' && g.res[p.id] && g.res[p.id].correct === false;
      const victim = pickWeighted(candidates, (p) => (wrong(p) ? 1.6 : 1) / (1 + (g.hits[p.id] || 0) - fewest));
      const penalty = choosePenalty(victim);
      g.lastVictim = victim.id;
      g.hits[victim.id] = (g.hits[victim.id] || 0) + 1;
      g.spins++;
      g.sinceSpin = 0;
      g.roulette = {
        victim: victim.id, pool: pool.map((p) => p.id), stage: 'spin', from,
        penalty: { title: penalty.title, text: victim.dry && penalty.dry ? penalty.dry : penalty.text, kind: penalty.kind },
      };
      g.phase = 'roulette';
      startTimer('spin', SPIN_MS);
      return true;
    }

    function choosePenalty(victim) {
      const all = CONTENT.penalties || [];
      const allowed = all.map((_, i) => i).filter((i) => all[i].kind !== 'finish' || !g.finished.includes(victim.id));
      if (!allowed.length) return FALLBACK_PENALTY;
      // Keep the last two thirds off the table so the wheel doesn't repeat itself.
      const memory = Math.floor(all.length * 0.67);
      const recent = memory ? g.usedPenalties.slice(-memory) : [];
      const unused = allowed.filter((i) => !recent.includes(i));
      const i = pickWeighted(unused.length ? unused : allowed, (k) => (all[k].weight > 0 ? all[k].weight : 1));
      g.usedPenalties.push(i);
      if (all[i].kind === 'finish') g.finished.push(victim.id);
      return all[i];
    }

    function showPenalty() {
      g.roulette.stage = 'penalty';
      startTimer('penalty', PENALTY_MS);
    }

    function leaveRoulette() {
      const from = g.roulette.from;
      stopTimer();
      g.roulette = null;
      if (from === 'reveal') afterQuestion(READY_AFTER_SPIN); else g.phase = from;
    }

    /* ---------- thumb war: two phones, ten seconds, the loser drinks the difference ---------- */

    function startWar(from) {
      const pool = here().filter((p) => p.online && !p.manual);
      if (pool.length < 2) return false;
      const last = g.lastWar || [];
      const pair = shuffled(pool).sort((a, b) => last.includes(a.id) - last.includes(b.id)).slice(0, 2).map((p) => p.id);
      stopTimer();
      g.wars = (g.wars || 0) + 1;
      g.lastWar = pair; g.sinceSpin = 0;
      g.war = { pids: pair, taps: { [pair[0]]: 0, [pair[1]]: 0 }, stage: 'intro', from, loser: null, sips: 0, final: [] };
      g.phase = 'war';
      startTimer('warintro', WAR_INTRO_MS);
      return true;
    }

    function warGo() {
      g.war.stage = 'go';
      startTimer('war', WAR_MS);
    }

    // The bell: nobody can tap any more, and the result waits until both phones have sent their final count.
    // Without this the last taps were still on their way when the winner was called.
    function warCount() {
      g.war.stage = 'count';
      g.war.final = [];
      startTimer('warcount', WAR_COUNT_MS);
    }

    // Phones send their running total, so a lost message costs nothing. end: this is the final count.
    function tap(pid, n, war, end) {
      const w = g.war;
      if (g.phase !== 'war' || !['go', 'count'].includes(w.stage) || war !== g.wars || !w.pids.includes(pid) || !Number.isInteger(n) || n < 0) return false;
      const secs = (WAR_MS - (left() || 0)) / 1000 + 1;
      const most = Math.min(n, Math.ceil(secs * MAX_TAPS_PER_S)), more = most > w.taps[pid];
      if (more) w.taps[pid] = most;
      if (w.stage !== 'count' || end !== true || w.final.includes(pid)) return more;
      w.final.push(pid);
      if (w.final.length === w.pids.length) warEnd();
      return true;
    }

    function warEnd() {
      const w = g.war, [a, b] = w.pids, gap = w.taps[a] - w.taps[b];
      stopTimer();
      w.stage = 'done';
      w.loser = gap === 0 ? null : gap < 0 ? a : b;
      w.sips = gap === 0 ? 1 : Math.min(WAR_MAX_SIPS, Math.abs(gap));      // a draw is a sip each
    }

    function leaveWar() {
      const from = g.war.from;
      stopTimer();
      g.war = null;
      if (from === 'reveal') afterQuestion(READY_AFTER_SPIN); else g.phase = from;
    }

    /* ---------- "who is most likely to": everybody votes in secret, the winner drinks ---------- */

    const pollVoters = () => here().filter((p) => p.online && !p.manual);
    const canPoll = () => !!(CONTENT.likely && CONTENT.likely.length) && here().length >= 3 && pollVoters().length >= 2;

    // from: where to go back to when started by hand, null when it is the interlude
    function startPoll(n, from) {
      if (!canPoll()) { if (from === null) afterScores(); return false; }
      g.poll = { texts: draw(CONTENT.likely, (t) => 'likely:' + t, n, usedIds()), i: -1, from, stage: '', votes: {} };
      g.phase = 'poll';
      nextPoll();
      return true;
    }

    function nextPoll() {
      g.poll.i++;
      g.polls = (g.polls || 0) + 1;
      g.poll.votes = {}; g.poll.stage = 'vote';
      if (opts.shuffle) remember('likely:' + g.poll.texts[g.poll.i]);
      startTimer('poll', POLL_MS);
    }

    function pollVote(pid, whom, k) {
      if (g.phase !== 'poll' || g.poll.stage !== 'vote' || k !== g.polls || pid in g.poll.votes) return false;
      if (!player(whom) || player(whom).gone || !pollVoters().some((p) => p.id === pid)) return false;
      g.poll.votes[pid] = whom;
      pollIfAllIn();
      return true;
    }

    function pollIfAllIn() {
      if (g.phase !== 'poll' || g.poll.stage !== 'vote') return;
      const who = pollVoters();
      if (who.length && who.every((p) => p.id in g.poll.votes)) pollDrum();
    }

    function pollDrum() { g.poll.stage = 'drum'; startTimer('drum', DRUM_MS); }

    function pollTally() {
      const t = {};
      Object.values(g.poll.votes).forEach((pid) => { if (player(pid)) t[pid] = (t[pid] || 0) + 1; });
      return t;
    }
    function pollPicked() {
      const t = pollTally(), most = Math.max(0, ...Object.values(t));
      return most ? Object.keys(t).filter((pid) => t[pid] === most) : [];
    }

    function afterPoll() {
      const from = g.poll.from;
      stopTimer();
      if (g.poll.i + 1 < g.poll.texts.length) { nextPoll(); return; }
      g.poll = null;
      if (from === null) afterScores(); else if (from === 'reveal') afterQuestion(READY_AFTER_SPIN); else g.phase = from;
    }

    /* ---------- Djóbardí ---------- */

    function startBoard() {
      const b = CONTENT.board;
      g.j = {
        used: boardCats().map((c) => c.clues.map(() => false)), picker: lastPlace(), clue: null, buzz: null, check: null,
        out: [], winner: null, result: null, clueLeft: null,
        double: { c: Math.floor(random() * boardCats().length), r: Math.floor(random() * b.values.length) },
      };
      g.phase = 'jboard';
      if (opts.shuffle) boardCats().forEach((c) => remember('board:' + c.title));
    }

    function lastPlace() {
      const active = here().filter((p) => p.manual || p.online);
      const pool = [active.filter((p) => p.id !== g.master), active, here()].find((l) => l.length);
      if (!pool) return null;
      const low = Math.min(...pool.map((p) => p.score));
      return pickOne(pool.filter((p) => p.score === low)).id;
    }

    function pickClue(c, r) {
      if (g.phase !== 'jboard' || !g.j.used[c] || g.j.used[c][r] !== false) return false;
      const j = g.j;
      const isDouble = c === j.double.c && r === j.double.r;
      j.used[c][r] = true;
      j.clue = { c, r, value: CONTENT.board.values[r] * (isDouble ? 2 : 1) };
      j.buzz = null; j.check = null; j.out = []; j.winner = null; j.result = null;
      g.phase = 'jclue';
      startTimer('clue', BUZZ_WINDOW);
      return true;
    }

    function pickRandomClue() {
      const open = [];
      g.j.used.forEach((col, c) => col.forEach((used, r) => { if (!used) open.push([c, r]); }));
      return open.length ? pickClue(...pickOne(open)) : leaveBoard();
    }

    function buzz(pid) {
      if (g.phase !== 'jclue' || g.j.buzz || !player(pid) || g.j.out.includes(pid)) return false;
      g.j.clueLeft = left();
      stopTimer();
      g.j.buzz = pid; g.j.result = null; g.j.check = null;
      startTimer('talk', TALK_MS);
      return true;
    }

    /* After a buzz: the player says the answer, then it is shown to everybody and the other phones vote.
       Whoever is at the TV (or the quizmaster) can still decide at any moment with `judge`. Before the
       answer is shown a wrong one lets the others try; after that the clue is over. */

    const voters = () => here().filter((p) => p.online && !p.manual && p.id !== g.j.buzz);
    const count = (ok) => Object.values(g.j.check.votes).filter((v) => v === ok).length;

    function openCheck() {
      if (g.phase !== 'jclue' || !g.j.buzz || g.j.check) return false;
      stopTimer();
      g.j.check = { votes: {} };
      if (voters().length) startTimer('check', VOTE_MS);        // nobody to vote: wait for the host
      return true;
    }

    function vote(pid, ok) {
      if (g.phase !== 'jclue' || !g.j.check || typeof ok !== 'boolean' || pid in g.j.check.votes) return false;
      const who = voters();
      if (!who.some((p) => p.id === pid)) return false;
      g.j.check.votes[pid] = ok;
      const half = who.length / 2;
      if (count(true) > half) judge(true);
      else if (count(false) > half) judge(false);
      else if (who.every((p) => p.id in g.j.check.votes)) closeVote();
      return true;
    }

    // Time's up or a tie. The player gets the benefit of the doubt; no votes at all means no points either way.
    function closeVote() {
      const yes = count(true), no = count(false);
      if (yes + no === 0) return revealClue(null);
      return judge(yes >= no);
    }

    function judge(ok, pid) {
      const j = g.j;
      if (g.phase !== 'jclue' || !j.buzz || typeof ok !== 'boolean') return false;
      if (pid && pid !== j.buzz) return false;        // a slow judge must not hit the next buzzer
      const p = player(j.buzz);
      p.score += ok ? j.clue.value : -j.clue.value;
      if (ok) { j.winner = p.id; j.picker = p.id; return revealClue('right'); }
      j.out.push(p.id);
      j.result = 'wrong';
      return j.check ? revealClue('wrong') : reopenClue();        // everybody has seen the answer: no second go
    }

    function reopenClue() {
      const j = g.j;
      j.buzz = null; j.check = null;
      const canBuzz = here().some((p) => p.id !== g.master && !j.out.includes(p.id) && (p.manual || p.online));
      if (!canBuzz) return revealClue(j.result);
      startTimer('clue', Math.max(REOPEN_MIN, j.clueLeft || 0), BUZZ_WINDOW);
      return true;
    }

    function revealClue(result) {
      if (g.phase !== 'jclue') return false;
      stopTimer();
      g.j.buzz = g.j.winner; g.j.check = null;
      g.j.result = result;
      g.phase = 'jreveal';
      return true;
    }

    function afterClue() {
      Object.assign(g.j, { clue: null, buzz: null, out: [], winner: null, result: null });
      if (g.j.used.every((col) => col.every(Boolean))) leaveBoard(); else g.phase = 'jboard';
    }

    function leaveBoard() {
      if (g.phase[0] !== 'j') return false;
      stopTimer();
      const played = !!g.j;
      g.j = null; g.jDone = true;
      g.phase = 'scores';
      if (!played) afterScores();        // skipped from the intro: scores haven't changed
      return true;
    }

    /* ---------- players ---------- */

    function cleanName(raw) {
      if (typeof raw !== 'string') return '';
      const s = raw.slice(0, 200).normalize('NFC').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim();
      return Array.from(s).slice(0, NAME_LEN).join('').trim();
    }

    function uniqueName(name, pid) {
      const taken = new Set(g.players.filter((p) => p.id !== pid).map((p) => p.name.toLowerCase()));
      let out = name;
      for (let n = 2; taken.has(out.toLowerCase()); n++) {
        const tail = ' ' + n;
        out = Array.from(name).slice(0, NAME_LEN - tail.length).join('').trim() + tail;
      }
      return out;
    }

    const okAvatar = (a) => Number.isInteger(a) && a >= 0 && a < AVATARS;

    function freeAvatar() {
      const uses = Array(AVATARS).fill(0);
      g.players.forEach((p) => uses[p.avatar]++);
      const least = Math.min(...uses);
      return pickOne(uses.map((n, i) => (n === least ? i : -1)).filter((i) => i >= 0));
    }

    function join(pid, m) {
      const name = cleanName(m.name);
      if (!name) return false;
      let p = player(pid);
      if (!p) {
        if (g.players.length >= MAX_PLAYERS) return false;
        p = { id: pid, score: 0, manual: false, avatar: freeAvatar() };
        g.players.push(p);
      }
      const before = JSON.stringify(p);
      p.name = uniqueName(name, pid);
      if (okAvatar(m.avatar)) p.avatar = m.avatar;
      p.dry = m.dry === true;
      p.online = true;
      p.gone = false;
      return JSON.stringify(p) !== before;
    }

    function addManual(args) {
      const name = cleanName(args.name);
      if (!name || g.players.length >= MAX_PLAYERS) return false;
      g.players.push({
        id: 'm' + g.nextManual++, name: uniqueName(name), avatar: okAvatar(args.avatar) ? args.avatar : freeAvatar(),
        score: 0, manual: true, online: true, dry: args.dry === true, gone: false,
      });
      return true;
    }

    function kick(pid) {
      if (!player(pid)) return false;
      g.players = g.players.filter((p) => p.id !== pid);
      delete g.answers[pid];
      if (g.res) delete g.res[pid];
      if (g.closest) g.closest = g.closest.filter((id) => id !== pid);
      if (g.master === pid) g.master = null;
      if (g.roulette) {
        g.roulette.pool = g.roulette.pool.filter((id) => id !== pid);
        if (g.roulette.victim === pid) leaveRoulette();
      }
      if (g.war && g.war.pids.includes(pid)) leaveWar();
      if (g.j) {
        g.j.out = g.j.out.filter((id) => id !== pid);
        if (g.j.picker === pid) g.j.picker = lastPlace();
        if (g.j.winner === pid) g.j.winner = null;
        if (g.j.buzz === pid) { if (g.phase === 'jclue') reopenClue(); else g.j.buzz = null; }
      }
      endIfAllIn(); pollIfAllIn();
      return true;
    }

    function setOnline(pid, online) {
      const p = player(pid);
      if (!p || p.manual || p.online === !!online || (online && p.gone)) return;
      p.online = !!online;
      endIfAllIn(); pollIfAllIn();
      emit();
    }

    /* ---------- commands ---------- */

    function run(cmd, a) {
      switch (cmd) {
        case 'next': return next();
        case 'spin':
          return ['reveal', 'scores', 'jboard'].includes(g.phase) && startRoulette(g.phase);
        case 'war':
          return ['reveal', 'scores', 'jboard'].includes(g.phase) && startWar(g.phase);
        case 'poll':
          return ['reveal', 'scores', 'jboard'].includes(g.phase) && startPoll(1, g.phase);
        case 'pick': return pickClue(a.c, a.r);
        case 'judge': return judge(a.ok, a.pid);
        case 'jreveal': return revealClue(null);
        case 'jend': return leaveBoard();
        case 'mark': return mark(a.pid, a.ok);
        case 'award': {
          const p = player(a.pid);
          if (!p || !Number.isInteger(a.pts) || Math.abs(a.pts) > 5000) return false;
          p.score += a.pts;
          return true;
        }
        case 'buzzfor': return buzz(a.pid);
        case 'addManual': return addManual(a);
        case 'kick': return kick(a.pid);
        case 'master': {
          const p = a.pid == null ? null : player(a.pid);
          if (a.pid != null && (!p || p.manual)) return false;
          g.master = p ? p.id : null;
          return true;
        }
        case 'set':
          if (a.key === 'seconds' && Number.isInteger(a.val) && a.val >= 5 && a.val <= 120) g.settings.seconds = a.val;
          else if (a.key === 'hold' && Number.isInteger(a.val) && a.val >= 5 && a.val <= 120) g.settings.hold = a.val;
          else if (a.key === 'roulette' && ['every', 'sometimes', 'off'].includes(a.val)) g.settings.roulette = a.val;
          else return false;
          return true;
        case 'more':
          if (!isPublicTimer()) return false;
          startTimer(g.timer.kind, left() + MORE, g.timer.total + MORE);
          return true;
        case 'pause': g.paused = typeof a.on === 'boolean' ? a.on : !g.paused; return !!opts.auto;
        case 'reset': return reset(a.fresh === true);
        default: return false;
      }
    }

    // Back to the lobby. Same code and same players at zero, so phones stay connected;
    // {fresh:true} forgets everybody and makes a new code.
    function reset(everything) {
      stopTimer();
      const old = g;
      g = fresh();
      if (!everything) {
        g.code = old.code; g.settings = old.settings; g.nextManual = old.nextManual;
        g.players = old.players.filter((p) => !p.gone).map((p) => Object.assign(p, { score: 0 }));
        g.master = player(old.master) ? old.master : null;
      }
      pending = null;
      forget();
      return true;
    }

    function act(cmd, args) {
      const ok = run(cmd, args && typeof args === 'object' ? args : {});
      if (ok) emit();
      return !!ok;
    }

    /* ---------- messages from phones ---------- */

    // m is parsed JSON from the internet: trust nothing. Returns true if it changed something.
    function receive(pid, m) {
      if (typeof pid !== 'string' || !PHONE_PID.test(pid) || !m || typeof m !== 'object') return false;
      if (m.t === 'join') { const ok = join(pid, m); if (ok) emit(); return ok; }
      const p = player(pid);
      if (!p || p.gone) return false;
      let ok = false;
      switch (m.t) {
        case 'answer': ok = m.qn === g.qi + 1 && takeAnswer(p, m.v); break;
        case 'buzz':
          // c, r and n (how many are out) tie the buzz to this exact opening of the buzzers
          ok = g.phase === 'jclue' && pid !== g.master && m.c === g.j.clue.c && m.r === g.j.clue.r &&
            m.n === g.j.out.length && buzz(pid);
          break;
        case 'pick': ok = g.phase === 'jboard' && pid === g.j.picker && pickClue(m.c, m.r); break;
        case 'leave':
          if (g.phase === 'lobby') { ok = kick(pid); break; }
          p.gone = true; p.online = false;             // score is kept in case they come back
          if (g.master === pid) g.master = null;
          if (g.j && g.j.picker === pid) g.j.picker = lastPlace();
          endIfAllIn(); pollIfAllIn();
          ok = true;
          break;
        case 'vote': ok = g.phase === 'jclue' && g.j.clue && m.c === g.j.clue.c && m.r === g.j.clue.r && vote(pid, m.ok); break;
        case 'tap': ok = tap(pid, m.n, m.war, m.end); break;
        case 'poll': ok = pollVote(pid, m.whom, m.k); break;
        case 'react': return react(pid, m.e);
        case 'cmd':
          if (pid !== g.master) return false;
          if (!MASTER_CMDS.includes(m.cmd) && !(m.cmd === 'reset' && g.phase === 'final')) return false;
          // "next" pressed on a screen that has already moved on must not skip a second one
          if (m.cmd === 'next' && (m.phase !== g.phase || m.qn !== g.qi + 1)) return false;
          return act(m.cmd, m.cmd === 'reset' ? {} : m.args);
        default: return false;
      }
      if (ok) emit();
      return !!ok;
    }

    function react(pid, e) {
      if (typeof e !== 'string' || e.length > 16) return false;
      if (!/[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(e)) return false;
      if (!/^[\p{Extended_Pictographic}\p{Emoji_Component}]+$/u.test(e)) return false;
      if (lastReact.has(pid) && now() - lastReact.get(pid) < 200) return false;
      lastReact.set(pid, now());
      listeners.react.slice().forEach((fn) => guard(fn, { pid, e }));
      return true;
    }

    /* ---------- surviving a refresh ---------- */

    function forget() {
      try { storage.removeItem(STORE_KEY); } catch (e) { /* storage blocked */ }
    }

    function save() {
      if (!g.players.length) { if (!pending) forget(); return; }      // nothing worth keeping yet
      pending = null;
      if (g.timer) g.timer.left = Math.max(0, Math.round(ends - now()));
      try {
        storage.setItem(STORE_KEY, JSON.stringify({ v: SAVE_VERSION, t: wall(), g }));
      } catch (e) { /* full or blocked: play on without a safety net */ }
    }

    function readSaved() {
      try {
        const s = JSON.parse(storage.getItem(STORE_KEY));
        if (!s) return null;
        const age = wall() - s.t;
        if (s.v === SAVE_VERSION && age >= 0 && age < MAX_AGE && s.g.players.length && questions[s.g.qi]) return s;
      } catch (e) { /* unreadable: drop it */ }
      forget();
      return null;
    }

    function saved() {
      if (pending && wall() - pending.t >= MAX_AGE) { pending = null; forget(); }
      return pending ? { code: pending.g.code, qn: pending.g.qi + 1, players: pending.g.players.length } : null;
    }

    function resume() {
      if (!saved()) return false;
      const before = g;
      stopTimer();
      g = pending.g;
      const t = g.timer;
      try {
        deal(g.order || null);
        if (t) {
          if (t.kind === 'spin') startTimer('spin', SPIN_MS);           // let the wheel run again from the top
          else if (t.kind === 'penalty') startTimer('penalty', PENALTY_MS);
          else startTimer(t.kind, Math.max(REOPEN_MIN, t.left), t.total);
        }
        buildState();
      } catch (e) {                                                      // saved by an incompatible version
        stopTimer(); g = before; deal(g.order || null); pending = null; forget();
        return false;
      }
      pending = null;
      emit();
      return true;
    }

    S = buildState();
    return {
      get S() { return S; },
      get endsAt() { return isPublicTimer() ? ends : null; },
      left,
      on(name, fn) {
        listeners[name].push(fn);
        return () => { listeners[name] = listeners[name].filter((f) => f !== fn); };
      },
      do: act, saved, resume,
      receive, setOnline,             // for net.js
    };
  }

  function safeStorage() {
    try { root.localStorage.getItem('x'); return root.localStorage; } catch (e) {
      const m = new Map();
      return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
    }
  }

  root.createGame = createGame;
})(typeof window !== 'undefined' ? window : globalThis);

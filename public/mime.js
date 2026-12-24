// قوانين لعبة بدون كلام. نفس الملف يشتغل في المتصفح وفي السيرفر.
const Mime = (() => {
  const W = typeof module !== 'undefined' ? require('./mime-words.js') : MIME_WORDS;
  const CATS = Object.keys(W).flatMap(kind => Object.keys(W[kind]).map(name => ({ name, kind })));
  const MAX = 20, ROUNDS = [2, 3, 5, 8, 10], SECS = [30, 60, 90, 120, 180], SWAPS = 3;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const find = (G, id) => G.players.find(p => p.id === id);
  const team = (G, t) => G.players.filter(p => p.team === t);
  const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

  const create = () => ({ players: [], host: null, phase: 'lobby', n: 0, used: [], teams: [{ name: 'الفريق الأحمر', score: 0 }, { name: 'الفريق الأزرق', score: 0 }],
    cfg: { cats: CATS.map(c => c.name), rounds: 5, secs: 90 } });

  function add(G, name) {
    name = clean(name, 14);
    if (!name) return { error: 'اكتب اسمك أول' };
    if (G.players.length >= MAX) return { error: `اكتمل العدد: ${MAX} جوال` };
    if (G.players.some(p => p.name === name)) return { error: 'الاسم مستخدم، اختر غيره' };
    const p = { id: 'p' + ++G.n, name, team: team(G, 0).length <= team(G, 1).length ? 0 : 1 };
    G.players.push(p);
    G.host ??= p.id;
    return { id: p.id };
  }

  function deal(G) {
    const cat = pick(CATS.filter(c => G.cfg.cats.includes(c.name))), all = W[cat.kind][cat.name];
    let free = all.filter(x => !G.used.includes(x.w));
    if (!free.length) { G.used = G.used.filter(w => !all.some(x => x.w === w)); free = all; }
    const it = pick(free);
    G.used.push(it.w);
    Object.assign(G, { cat: cat.name, kind: cat.kind, word: it.w, tip: it.tip });
  }
  function turn(G) {
    if (G.turn >= G.cfg.rounds * 2) { G.phase = 'end'; return; }
    const t = G.turn % 2, m = team(G, t);
    G.t = t;
    G.actor = m.length ? m[G.rot[t]++ % m.length].id : null;
    G.swaps = SWAPS;
    G.phase = 'ready';
    deal(G);
  }

  function remove(G, id) {
    G.players = G.players.filter(p => p.id !== id);
    if (G.host === id) G.host = G.players[0]?.id ?? null;
    if (G.phase === 'lobby' || G.phase === 'end') return;
    if (!team(G, 0).length || !team(G, 1).length) { G.phase = 'lobby'; return; }
    if (id === G.actor && G.phase !== 'judge') turn(G);
  }

  function act(G, id, a) {
    const host = id === G.host, actor = id === G.actor, only = 'صاحب الجلسة هو اللي يتحكم';
    if (!find(G, id)) return 'أنت مو في الجلسة';
    switch (a.t) {
      case 'team': { // -1 = حكم، لصاحب الجلسة فقط
        const p = find(G, a.v);
        if (G.phase !== 'lobby' || !p || !(host || a.v === id) || ![0, 1, -1].includes(a.to) || (a.to === -1 && a.v !== G.host)) return;
        p.team = a.to;
        return;
      }
      case 'cfg': {
        if (!host || G.phase !== 'lobby') return only;
        const c = a.v || {};
        if (Array.isArray(c.cats)) G.cfg.cats = CATS.map(x => x.name).filter(n => c.cats.includes(n));
        if (ROUNDS.includes(c.rounds)) G.cfg.rounds = c.rounds;
        if (SECS.includes(c.secs)) G.cfg.secs = c.secs;
        return;
      }
      case 'start':
        if (!host || !['lobby', 'end'].includes(G.phase)) return only;
        if (!G.cfg.cats.length) return 'اختر قسم واحد على الأقل';
        if (!G.local && !(team(G, 0).length && team(G, 1).length)) return 'كل فريق يحتاج جوال واحد على الأقل';
        G.teams.forEach((t, i) => { t.name = clean(a.names?.[i], 18) || t.name; t.score = 0; });
        Object.assign(G, { turn: 0, rot: [0, 0], last: null });
        return turn(G);
      case 'swap':
        if (!(host || actor) || G.phase !== 'ready') return;
        if (G.swaps < 1) return 'خلصت مرات التغيير';
        G.swaps--;
        return deal(G);
      case 'go':
        if (G.phase !== 'ready') return;
        if (!(host || actor)) return only;
        G.phase = 'play'; G.endsAt = Date.now() + G.cfg.secs * 1000;
        return;
      case 'stop':
        if (!host) return only;
        if (G.phase === 'play') { G.phase = 'judge'; G.up = false; }
        return;
      case 'timeup': // أي جوال يبلغ، والسيرفر يتأكد إن الوقت فعلًا خلص
        if (G.phase === 'play' && Date.now() >= G.endsAt - 400) { G.phase = 'judge'; G.up = true; }
        return;
      case 'mark':
        if (!host) return only;
        if (G.phase !== 'judge' || a.turn !== G.turn) return;
        if (a.ok) G.teams[G.t].score++;
        G.last = { word: G.word, ok: !!a.ok, t: G.t };
        G.turn++;
        return turn(G);
      case 'adj':
        if (host && G.phase !== 'lobby' && G.teams[a.v] && Math.abs(a.d) === 1) G.teams[a.v].score = Math.max(0, G.teams[a.v].score + a.d);
        return;
      case 'lobby':
        if (host) G.phase = 'lobby';
        return;
      case 'kick':
        if (host && a.v !== id) remove(G, a.v);
        return;
    }
  }

  // الكلمة تطلع للممثل والفريق الخصم والحكم. فريق الممثل ما يشوفها إلا بعد ما يوقف الوقت
  function view(G, id) {
    const v = { phase: G.phase, players: G.players, host: G.host, me: id, teams: G.teams, cfg: G.cfg };
    if (G.phase === 'lobby') return v;
    Object.assign(v, { turn: G.turn, last: G.last });
    if (G.phase === 'end') return v;
    Object.assign(v, { t: G.t, actor: G.actor, kind: G.kind, cat: G.cat, swaps: G.swaps });
    if (G.phase === 'play') v.left = G.endsAt - Date.now();
    if (G.phase === 'judge') v.up = G.up;
    if (G.local || G.phase === 'judge' || id === G.actor || find(G, id)?.team !== G.t) { v.word = G.word; v.tip = G.tip; }
    return v;
  }

  return { create, add, remove, act, view, CATS, ROUNDS, SECS };
})();
if (typeof module !== 'undefined') module.exports = Mime;

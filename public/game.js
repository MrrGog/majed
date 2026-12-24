// قوانين اللعبة. نفس الملف يشتغل في المتصفح (جوال واحد) وفي السيرفر (أونلاين).
const Game = (() => {
  const W = typeof module !== 'undefined' ? require('./words.js') : WORDS;
  const MAX = 10, POINTS = 100;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const find = (G, id) => G.players.find(p => p.id === id);

  const create = () => ({ players: [], host: null, phase: 'lobby', n: 0, round: 0, used: [] });

  function add(G, name) {
    name = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 14);
    if (!name) return { error: 'اكتب اسمك أول' };
    if (G.phase !== 'lobby') return { error: 'الجولة شغالة، ادخل بعد ما تخلص' };
    if (G.players.length >= MAX) return { error: 'اكتمل العدد: 10 لاعبين' };
    if (G.players.some(p => p.name === name)) return { error: 'الاسم مستخدم، اختر غيره' };
    let c = 0;
    while (G.players.some(p => p.c === c)) c++;
    const p = { id: 'p' + ++G.n, name, c, score: 0 };
    G.players.push(p);
    G.host ??= p.id;
    return { id: p.id };
  }

  // كل لاعب يسأل مرة وينسأل مرة
  function pairs(G) {
    const o = shuffle(G.players.map(p => p.id));
    return o.map((id, i) => [id, o[(i + 1) % o.length]]);
  }

  function start(G, cat) {
    if (!Object.hasOwn(W, cat)) cat = pick(Object.keys(W));
    let free = W[cat].filter(w => !G.used.includes(w));
    if (free.length < 2) {
      G.used = G.used.filter(w => !W[cat].includes(w));
      free = W[cat];
    }
    const [word, other] = shuffle(free);
    const duo = G.players.length === 2;
    Object.assign(G, { phase: 'word', cat, word, duo, round: G.round + 1, seen: [], votes: {}, gains: {}, guess: null, out: null, same: null });
    G.used.push(word);
    if (duo) {
      G.same = Math.random() < 0.5;
      const [a, b] = shuffle(G.players);
      G.words = { [a.id]: word, [b.id]: G.same ? word : other };
      if (!G.same) G.used.push(other);
    } else {
      G.out = pick(G.players).id;
      G.options = shuffle([word, ...shuffle(W[cat].filter(w => w !== word)).slice(0, 5)]);
    }
  }

  const gain = (G, id) => {
    const p = find(G, id);
    if (p) { p.score += POINTS; G.gains[id] = (G.gains[id] || 0) + POINTS; }
  };

  // ينقل المرحلة إذا خلص الكل. أونلاين (manual) ما تنتقل إلا بأمر صاحب الجلسة
  function settle(G, force) {
    if (G.manual && !force) return;
    if (G.phase === 'word' && (force || G.players.every(p => G.seen.includes(p.id)))) {
      G.phase = 'ask'; G.pairs = pairs(G); G.turn = 0;
    } else if (G.phase === 'vote' && (force || G.players.every(p => p.id in G.votes))) {
      if (G.duo) {
        const ok = p => p.id in G.votes && (G.votes[p.id] === 'same') === G.same;
        const right = G.players.filter(ok);
        right.forEach(p => gain(G, p.id));
        if (right.length === 1) gain(G, right[0].id); // خدع خصمه: نقاط مضاعفة
        G.phase = 'result';
      } else {
        G.players.forEach(p => p.id !== G.out && G.votes[p.id] === G.out && gain(G, p.id));
        G.phase = 'guess';
      }
    }
  }

  function remove(G, id) {
    G.players = G.players.filter(p => p.id !== id);
    if (G.host === id) G.host = G.players[0]?.id ?? null;
    if (G.phase === 'lobby' || G.phase === 'result') return;
    // خروج يخرب الجولة: نرجع للبداية
    if (G.duo || id === G.out || G.players.length < 3) { G.phase = 'lobby'; return; }
    delete G.votes[id];
    for (const v in G.votes) if (G.votes[v] === id) delete G.votes[v];
    if (G.phase === 'ask') {
      const done = G.pairs.slice(0, G.turn).filter(x => !x.includes(id)).length;
      G.pairs = G.pairs.filter(x => !x.includes(id));
      G.turn = done;
    }
    settle(G);
  }

  // يرجع نص الخطأ، أو لا شيء إذا تمام
  function act(G, id, a) {
    const host = id === G.host;
    if (!find(G, id)) return 'أنت مو في الغرفة';
    switch (a.t) {
      case 'start':
        if (!host || !['lobby', 'result'].includes(G.phase)) return 'صاحب الغرفة يبدأ الجولة';
        if (G.players.length < 2) return 'تحتاجون لاعبين على الأقل';
        return start(G, a.cat);
      case 'seen':
        if (G.phase === 'word' && !G.seen.includes(id)) G.seen.push(id);
        return settle(G);
      case 'next':
        if (G.phase !== 'ask' || G.turn !== a.turn) return;
        if (!host) return 'صاحب الجلسة يمشّي الأدوار';
        G.turn++;
        return;
      case 'go': // صاحب الجلسة ينقل الكل للخطوة الجاية، حتى لو فيه لاعب انقطع
        if (!host) return 'صاحب الجلسة يمشّي الأدوار';
        if (G.phase === 'guess') G.phase = 'result';
        else settle(G, true);
        return;
      case 'more':
        if (host && G.phase === 'ask') { G.pairs = pairs(G); G.turn = 0; }
        return;
      case 'tovote':
        if (host && G.phase === 'ask') G.phase = 'vote';
        return;
      case 'vote':
        if (G.phase !== 'vote' || id in G.votes) return;
        if (G.duo ? !['same', 'diff'].includes(a.v) : a.v === id || !find(G, a.v)) return 'اختيار غير صحيح';
        G.votes[id] = a.v;
        return settle(G);
      case 'guess':
        if (G.phase !== 'guess' || id !== G.out || !G.options.includes(a.v)) return;
        G.guess = a.v;
        if (a.v === G.word) gain(G, id);
        G.phase = 'result';
        return;
      case 'lobby':
        if (host && G.phase === 'result') G.phase = 'lobby';
        return;
      case 'reset':
        if (host && G.phase === 'lobby') G.players.forEach(p => { p.score = 0; });
        return;
      case 'kick':
        if (host && a.v !== id) remove(G, a.v);
        return;
    }
  }

  // اللي يشوفه لاعب واحد فقط، بدون أسرار غيره
  function view(G, id) {
    const v = { phase: G.phase, players: G.players, host: G.host, round: G.round, me: id };
    if (G.phase === 'lobby') return v;
    Object.assign(v, { cat: G.cat, duo: G.duo, seen: G.seen, voted: Object.keys(G.votes) });
    if (G.duo) v.word = G.words[id];
    else if (id !== G.out) v.word = G.word;
    if (G.phase === 'ask') Object.assign(v, { pairs: G.pairs, turn: G.turn });
    if (G.phase === 'guess') Object.assign(v, { out: G.out, votes: G.votes });
    if (G.phase === 'guess' && id === G.out) v.options = G.options;
    if (G.phase === 'result') Object.assign(v, { out: G.out, votes: G.votes, word: G.word, guess: G.guess, gains: G.gains, same: G.same, words: G.words });
    return v;
  }

  return { create, add, remove, act, view, cats: Object.keys(W) };
})();
if (typeof module !== 'undefined') module.exports = Game;

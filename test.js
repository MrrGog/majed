// يلعب آلاف الجولات عشوائيًا ويتأكد أن القوانين سليمة والأسرار ما تتسرب
const assert = require('assert'), Game = require('./public/game.js');
for (let n = 2; n <= 10; n++) for (let k = 0; k < 300; k++) {
  const G = Game.create();
  for (let i = 0; i < n; i++) assert(Game.add(G, 'لاعب' + i).id);
  const ids = G.players.map(p => p.id), h = G.host, before = () => G.players.reduce((s, p) => s + p.score, 0);
  for (let r = 0; r < 3; r++) {
    const s0 = before();
    assert(!Game.act(G, h, { t: 'start' }));
    if (n > 2) {
      const v = Game.view(G, G.out);
      assert(!JSON.stringify(v).includes(`"${G.word}"`) && !('out' in v));
      for (const id of ids) if (id !== G.out) { const w = Game.view(G, id); assert(w.word === G.word && !('out' in w)); }
    } else assert(!('same' in Game.view(G, ids[0])) && !('words' in Game.view(G, ids[0])));
    ids.forEach(id => Game.act(G, id, { t: 'seen' }));
    assert.equal(G.phase, 'ask');
    assert.equal(new Set(G.pairs.map(p => p[0])).size, n);
    G.pairs.forEach(([a, b]) => { assert(a !== b); Game.act(G, h, { t: 'next', turn: G.turn }); });
    Game.act(G, h, { t: 'tovote' });
    ids.forEach(id => { const o = ids.filter(x => x !== id); assert(!Game.act(G, id, { t: 'vote', v: n > 2 ? o[Math.floor(Math.random() * o.length)] : Math.random() < .5 ? 'same' : 'diff' })); });
    if (n > 2) { assert.equal(G.phase, 'guess'); assert(!('word' in Game.view(G, G.out))); Game.act(G, G.out, { t: 'guess', v: G.options[0] }); }
    assert.equal(G.phase, 'result');
    assert.equal(before() - s0, Object.values(G.gains).reduce((a, b) => a + b, 0));
  }
  // خروج لاعب في وسط الجولة ما يعلّق اللعبة
  Game.act(G, h, { t: 'start' });
  ids.slice(1).forEach(id => Game.act(G, id, { t: 'seen' }));
  Game.remove(G, h);
  assert(['lobby', 'ask'].includes(G.phase) && G.host === ids[1]);
}
// أونلاين: صاحب الجلسة لحاله ينقل الخطوات، ولاعب منقطع ما يوقف اللعبة
for (const n of [2, 5]) {
  const G = Object.assign(Game.create(), { manual: true });
  for (let i = 0; i < n; i++) Game.add(G, 'ل' + i);
  const [h, x] = G.players.map(p => p.id);
  Game.act(G, h, { t: 'start' });
  G.players.forEach(p => Game.act(G, p.id, { t: 'seen' }));
  assert.equal(G.phase, 'word');
  assert(Game.act(G, x, { t: 'go' })); assert.equal(G.phase, 'word');
  Game.act(G, h, { t: 'go' }); assert.equal(G.phase, 'ask');
  assert(Game.act(G, x, { t: 'next', turn: 0 })); assert.equal(G.turn, 0);
  Game.act(G, h, { t: 'next', turn: 0 }); assert.equal(G.turn, 1);
  Game.act(G, h, { t: 'tovote' });
  Game.act(G, h, { t: 'go' });
  if (n > 2) { assert.equal(G.phase, 'guess'); Game.act(G, h, { t: 'go' }); }
  assert.equal(G.phase, 'result');
  assert(G.players.every(p => p.score === 0));
}
assert(Game.add(Object.assign(Game.create(), { players: Array(10).fill({}) }), 'x').error);

// بدون كلام
const Mime = require('./public/mime.js');
for (let k = 0; k < 500; k++) {
  const G = Mime.create(), n = 2 + k % 9;
  for (let i = 0; i < n; i++) Mime.add(G, 'ل' + i);
  const h = G.host, by = t => G.players.filter(p => p.team === t);
  assert(Math.abs(by(0).length - by(1).length) <= 1);
  Mime.act(G, h, { t: 'cfg', v: { rounds: 2, secs: 30, cats: ['اختراعات', 'أغاني عربية', '__proto__'] } });
  assert.equal(G.cfg.cats.length, 2);
  assert(!Mime.act(G, h, { t: 'start', names: ['أ', ''] })); assert.equal(G.teams[1].name, 'الفريق الأزرق');
  for (let i = 0; i < 4; i++) {
    assert.equal(G.phase, 'ready'); assert.equal(G.t, i % 2);
    for (const p of G.players) assert.equal('word' in Mime.view(G, p.id), p.id === G.actor || p.team !== G.t);
    const other = G.players.find(p => p.id !== h && p.id !== G.actor);
    if (other) { assert(Mime.act(G, other.id, { t: 'go' })); assert.equal(G.phase, 'ready'); }
    Mime.act(G, G.actor, { t: 'go' }); assert.equal(G.phase, 'play');
    Mime.act(G, h, { t: 'timeup' }); assert.equal(G.phase, 'play');
    if (i % 2) Mime.act(G, h, { t: 'stop' }); else { G.endsAt = Date.now(); Mime.act(G, h, { t: 'timeup' }); }
    assert.equal(G.phase, 'judge');
    Mime.act(G, h, { t: 'mark', ok: i < 2, turn: i }); Mime.act(G, h, { t: 'mark', ok: true, turn: i });
  }
  assert.equal(G.phase, 'end'); assert.deepEqual(G.teams.map(t => t.score), [1, 1]);
  Mime.act(G, h, { t: 'start' }); const a = G.actor; Mime.remove(G, a);
  assert(G.phase === 'lobby' || (G.phase === 'ready' && G.actor !== a));
}
console.log('كل الاختبارات نجحت');

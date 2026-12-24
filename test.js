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
console.log('كل الاختبارات نجحت');

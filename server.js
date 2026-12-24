// سيرفر الألعاب: بدون أي مكتبات خارجية. تشغيل: node server.js
const http = require('http'), fs = require('fs'), path = require('path'), { randomUUID, randomInt } = require('crypto');
const GAMES = { salfa: require('./public/game.js'), mime: require('./public/mime.js') };
const PORT = process.env.PORT || 3000;
const HOST_GRACE = +process.env.HOST_GRACE || 25000; // مهلة قبل نقل صلاحية صاحب الغرفة
const rooms = new Map(); // code -> { game, Game, G, keys: {key: id}, conns: Map(res -> id), at }

const FILES = { '/': ['index.html', 'text/html'], '/salfa': ['salfa.html', 'text/html'], '/mime': ['mime.html', 'text/html'] };
for (const f of ['game.js', 'words.js', 'mime.js', 'mime-words.js']) FILES['/' + f] = [f, 'text/javascript'];

const online = r => [...new Set(r.conns.values())];
function push(r) {
  r.at = Date.now();
  const on = online(r);
  for (const [res, id] of r.conns) res.write(`data: ${JSON.stringify({ ...r.Game.view(r.G, id), online: on })}\n\n`);
}
function drop(r, id) {
  r.Game.remove(r.G, id);
  for (const k in r.keys) if (r.keys[k] === id) delete r.keys[k];
  for (const [res, i] of r.conns) if (i === id) { r.conns.delete(res); res.end('data: {"gone":true}\n\n'); }
}
function join(r, room, name) {
  const { id, error } = r.Game.add(r.G, name);
  if (error) return { error };
  const key = randomUUID();
  r.keys[key] = id;
  push(r);
  return { room, key };
}

function api(b) {
  const game = Object.hasOwn(GAMES, b.game) ? b.game : 'salfa';
  if (b.t === 'create') {
    if (rooms.size >= 2000) return { error: 'السيرفر مليان، جرب بعد شوي' };
    let code;
    do code = String(randomInt(1000, 10000)); while (rooms.has(code));
    const Game = GAMES[game], r = { game, Game, G: Object.assign(Game.create(), { manual: true }), keys: Object.create(null), conns: new Map(), at: Date.now() };
    const out = join(r, code, b.name);
    if (!out.error) rooms.set(code, r);
    return out;
  }
  const r = rooms.get(String(b.room));
  if (!r) return { error: 'ما لقينا الغرفة، تأكد من الرقم', gone: true };
  if (b.t === 'join' && r.game !== game) return { error: 'هذا رقم غرفة في لعبة ثانية' };
  if (b.t === 'join') return join(r, String(b.room), b.name);
  const id = r.keys[b.key];
  if (!id) return { error: 'أنت مو في الغرفة', gone: true };
  if (b.t === 'leave') drop(r, id);
  else if (b.t === 'kick') { if (id === r.G.host && b.v !== id) drop(r, b.v); }
  else {
    const error = r.Game.act(r.G, id, b);
    if (error) return { error };
  }
  if (!r.G.players.length) rooms.delete(String(b.room)); else push(r);
  return { ok: true };
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const json = (o, s = 200) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };

  if (u.pathname === '/api/ping') return json({ salfa: true });

  if (u.pathname === '/api/events') {
    const r = rooms.get(u.searchParams.get('room')), id = r?.keys[u.searchParams.get('key')];
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    if (!id) return res.end('data: {"gone":true}\n\n');
    r.conns.set(res, id);
    push(r);
    req.on('close', () => {
      if (!r.conns.delete(res)) return;
      push(r);
      setTimeout(() => {
        const on = online(r);
        if (r.G.host === id && on.length && !on.includes(id)) { r.G.host = on[0]; push(r); }
      }, HOST_GRACE);
    });
    return;
  }

  if (u.pathname === '/api' && req.method === 'POST') {
    let s = '';
    req.setEncoding('utf8');
    req.on('data', d => { s += d; if (s.length > 4000) req.destroy(); });
    req.on('end', () => {
      let b;
      try { b = JSON.parse(s); } catch {}
      if (!b || typeof b !== 'object') return json({ error: 'طلب غير صحيح' }, 400);
      try { json(api(b)); } catch (e) { console.error(e); json({ error: 'صار خطأ، جرب مرة ثانية' }, 500); }
    });
    return;
  }

  const f = FILES[u.pathname];
  if (!f || req.method !== 'GET') return json({ error: 'غير موجود' }, 404);
  res.writeHead(200, { 'Content-Type': f[1] + '; charset=utf-8', 'Cache-Control': 'no-cache' });
  fs.createReadStream(path.join(__dirname, 'public', f[0])).pipe(res);
}).listen(PORT, () => console.log(`الألعاب تشتغل على http://localhost:${PORT}`));

setInterval(() => { // نبض يبقي الاتصال حي + حذف الغرف المهجورة
  for (const [code, r] of rooms) {
    for (const res of r.conns.keys()) res.write(': \n\n');
    if (!r.conns.size && Date.now() - r.at > 3600e3) rooms.delete(code);
  }
}, 20000);

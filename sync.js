// مزامنة المكتبة بين جهازين + تشغيل نفس الأغنية بنفس اللحظة
import * as db from './db.js';
import { createLink, derive, newCode, cleanCode } from './link.js';

/* ---------- وقت كل تعديل ---------- */
// هاي الحقول تخص كل جهاز لحاله
const LOCAL = new Set(['art', 'hasFile', 'size', 'plays', 'lastPlayed', 'mt', 'dropped']);
const slim = o => { const r = {}; for (const k of Object.keys(o).sort()) if (!LOCAL.has(k) && o[k] !== undefined) r[k] = o[k]; return r; };
const js = o => JSON.stringify(slim(o));
const wire = t => ({ ...slim(t), mt: t.mt || 0, plays: t.plays || 0, lastPlayed: t.lastPlayed || 0 });
const newer = (a, b) => (a.mt || 0) !== (b.mt || 0) ? (a.mt || 0) > (b.mt || 0) : js(a) >= js(b);
const filled = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)));
const randomId = id => /^(want|my)_/.test(id);

export function createSync(c) {
  const shadow = new Map(), gone = new Map(), alias = new Map(), peerHave = new Set(), failed = new Set();
  let cfg = null, link = null, state = 'off', out = null, outT;
  const S = { files: true, lag: 0, only: '' };
  // إذا اخترت بلاي ليست وحدة، ينرسل للجهاز الثاني أغانيها بس
  const only = () => { if (!S.only) return null; const id = alias.get(S.only) || S.only, p = c.playlists.find(x => x.id === id); return { p, t: new Set(p?.trackIds || []) }; };
  const pickT = a => { const o = only(); return o ? a.filter(t => o.t.has(t.id)) : a; }, pickP = a => { const o = only(); return o ? a.filter(p => p === o.p || p.id === o.p?.id) : a; };
  const fullMsg = () => ({ k: 'full', only: !!S.only, t: pickT([...c.tracks.values()]).map(wire), p: pickP(c.playlists).map(wire), g: Object.fromEntries(gone) });

  function init(tracks, playlists, meta) {
    for (const t of tracks) shadow.set('t:' + t.id, js(t)); for (const p of playlists) shadow.set('p:' + p.id, js(p));
    for (const [k, v] of Object.entries(meta.find(x => x.id === 'gone')?.map || {})) gone.set(k, v);
    Object.assign(S, meta.find(x => x.id === 'sync')?.S); cfg = meta.find(x => x.id === 'link') || null; if (cfg) start();
  }
  const goneOp = () => ({ store: 'meta', put: { id: 'gone', map: Object.fromEntries(gone) } });
  const saveS = () => db.put('meta', { id: 'sync', S: { ...S } });
  const note = () => out ||= { t: new Map(), p: new Map(), g: {}, have: new Set() };
  db.hooks.before = ops => {
    let g = false; const now = link?.now() || Date.now();
    for (const o of ops) {
      const k = { tracks: 't:', playlists: 'p:' }[o.store]; if (!k) continue;
      if (o.del) { shadow.delete(k + o.del); gone.set(k + o.del, now); note().g[k + o.del] = now; g = true; continue; }
      const j = js(o.put), id = o.put.id; if (o.put.hasFile) { o.put.dropped = undefined; note().have.add(id); }
      if (shadow.get(k + id) === j) continue;
      shadow.set(k + id, j); o.put.mt = now; if (gone.delete(k + id)) g = true; note()[k[0]].set(id, o.put);
    }
    return g ? [...ops, goneOp()] : ops;
  };
  db.hooks.after = () => { clearTimeout(outT); outT = setTimeout(flush, 60); };
  function flush() {
    const o = out; out = null; if (!o || !link?.ready) return;   // مو مربوط هسه: المقارنة الكاملة تلحگها بعدين
    const P = pickP([...o.p.values()]), moved = S.only && P.length, T = moved ? pickT([...c.tracks.values()]) : pickT([...o.t.values()]);
    if (T.length || P.length || Object.keys(o.g).length) link.send({ k: 'ch', t: T.map(wire), p: P.map(wire), g: o.g });
    if (moved) return sayHave();
    const h = pickT([...o.have].map(id => c.tracks.get(id)).filter(t => t?.hasFile)).map(t => t.id); if (h.length) link.send({ k: 'have', ids: h });
  }

  /* ---------- الدمج ---------- */
  async function digest() {
    const a = [...[...c.tracks.values()].map(t => 't' + (t.mt || 0) + js(t)), ...c.playlists.map(p => 'p' + (p.mt || 0) + js(p))].sort().join('\n');
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(a)))].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  // نفس النتيجة على الجهازين مهما كان الترتيب
  function union(a, b) {
    const [w, l] = newer({ ...a, id: '' }, { ...b, id: '' }) ? [a, b] : [b, a], r = { ...l, ...filled(w) };
    r.mt = Math.max(a.mt || 0, b.mt || 0); r.addedAt = Math.min(a.addedAt || Infinity, b.addedAt || Infinity); if (!isFinite(r.addedAt)) delete r.addedAt;
    if (a.liked || b.liked) { r.liked = true; r.likedAt = Math.max(a.likedAt || 0, b.likedAt || 0); }
    r.plays = Math.max(a.plays || 0, b.plays || 0); r.lastPlayed = Math.max(a.lastPlayed || 0, b.lastPlayed || 0); r.id = a.id < b.id ? a.id : b.id; return r;
  }
  const localOf = t => t ? { art: t.art, hasFile: !!t.hasFile, size: t.size, dropped: t.dropped } : { hasFile: false };
  const sortId = a => [...a].sort((x, y) => x.id < y.id ? -1 : 1);

  async function apply(m, full) {
    const ops = [], dirty = new Set(), done = new Set(), rename = new Map(), T = c.tracks;
    const setT = t => { T.set(t.id, t); dirty.add(t.id); };
    if (full) {
      const theirs = new Set(m.t.map(t => t.id)), byKey = new Map();
      for (const l of sortId(T.values())) if (randomId(l.id) && !theirs.has(l.id) && !(m.g['t:' + l.id] >= (l.mt || 0))) { const k = c.keyOf(l); byKey.has(k) ? byKey.get(k).push(l) : byKey.set(k, [l]); }
      for (const r of sortId(m.t)) {
        if (!randomId(r.id) || T.has(r.id) || alias.has(r.id) || gone.get('t:' + r.id) >= (r.mt || 0)) continue;
        const l = byKey.get(c.keyOf(r))?.shift(); if (!l) continue;
        const u = { ...union(wire(l), r), ...localOf(l) }; done.add(r.id);
        if (u.id === l.id) alias.set(r.id, l.id);
        else {
          alias.set(l.id, u.id); rename.set(l.id, u.id); T.delete(l.id); shadow.delete('t:' + l.id); ops.push({ store: 'tracks', del: l.id });
          if (l.hasFile) { const f = await db.get('files', l.id); if (f) ops.push({ store: 'files', put: { ...f, id: u.id } }, { store: 'files', del: l.id }); }
        }
        setT(u);
      }
    }
    const A = id => alias.get(id) || id;
    for (const r0 of m.t) {
      if (done.has(r0.id)) continue; const r = { ...r0, id: A(r0.id) }, l = T.get(r.id);
      if (!l) { if (gone.has('t:' + r.id) && gone.get('t:' + r.id) >= (r.mt || 0)) continue; gone.delete('t:' + r.id); setT({ ...r, hasFile: false }); continue; }
      const plays = Math.max(l.plays || 0, r.plays || 0), lastPlayed = Math.max(l.lastPlayed || 0, r.lastPlayed || 0);
      if (!newer(l, r)) setT({ ...r, ...localOf(l), plays, lastPlayed }); else if (plays !== (l.plays || 0) || lastPlayed !== (l.lastPlayed || 0)) { l.plays = plays; l.lastPlayed = lastPlayed; dirty.add(l.id); }
    }
    // القوائم
    let P = c.playlists; const dirtyP = new Set(), goneP = new Set(), mapIds = a => [...new Set(a.map(A))];
    if (rename.size) for (const p of P) if (p.trackIds.some(x => rename.has(x))) { p.trackIds = mapIds(p.trackIds); dirtyP.add(p); }
    const inP = m.p.map(p => ({ ...p, id: A(p.id), trackIds: mapIds(p.trackIds) }));
    if (full) {
      const theirs = new Set(inP.map(p => p.id)), mine = sortId(P.filter(p => !theirs.has(p.id)));
      for (const r of sortId(inP)) {
        if (P.some(p => p.id === r.id) || gone.get('p:' + r.id) >= (r.mt || 0)) continue;
        const i = mine.findIndex(p => c.norm(p.name) === c.norm(r.name)); if (i < 0) continue;
        const l = mine.splice(i, 1)[0], [x, y] = l.id < r.id ? [l, r] : [r, l], w = newer({ ...l, id: '', trackIds: [] }, { ...r, id: '', trackIds: [] }) ? l : r;
        const u = { ...x, name: w.name, by: w.by || x.by || y.by || '', trackIds: [...new Set([...x.trackIds, ...y.trackIds])], createdAt: Math.min(l.createdAt, r.createdAt), mt: Math.max(l.mt || 0, r.mt || 0) };
        alias.set(y.id, x.id); r.done = true; P = P.filter(p => p !== l); P.push(u); dirtyP.delete(l); dirtyP.add(u);
        if (l.id !== u.id) { goneP.add(l.id); shadow.delete('p:' + l.id); }
      }
    }
    for (const r of inP) {
      if (r.done) continue; delete r.plays; delete r.lastPlayed; const l = P.find(p => p.id === r.id);
      if (!l) { if (gone.has('p:' + r.id) && gone.get('p:' + r.id) >= (r.mt || 0)) continue; gone.delete('p:' + r.id); P = [...P, r]; dirtyP.add(r); }
      else if (!newer(l, r)) { Object.assign(l, r); dirtyP.add(l); }
    }
    // المحذوف
    for (const [k0, at] of Object.entries(m.g || {})) {
      const id = A(k0.slice(2)), k = k0.slice(0, 2) + id; if ((gone.get(k) || 0) < at) gone.set(k, at);
      if (k[0] === 't') { const l = T.get(id); if (l && (l.mt || 0) <= at) { T.delete(id); dirty.delete(id); shadow.delete(k); ops.push({ store: 'tracks', del: id }, { store: 'files', del: id }); } else if (l) gone.delete(k); }
      else { const l = P.find(p => p.id === id); if (l && (l.mt || 0) <= at) { P = P.filter(p => p !== l); dirtyP.delete(l); goneP.add(id); shadow.delete(k); } else if (l) gone.delete(k); }
    }
    for (const id of dirty) { const t = T.get(id); shadow.set('t:' + id, js(t)); ops.push({ store: 'tracks', put: t }); }
    for (const id of goneP) ops.push({ store: 'playlists', del: id });
    for (const p of dirtyP) { shadow.set('p:' + p.id, js(p)); ops.push({ store: 'playlists', put: p }); }
    c.playlists = P.sort((a, b) => b.createdAt - a.createdAt);
    if (rename.size) c.renamed(rename);
    await db.write([...ops, goneOp()], true); if (dirty.size || dirtyP.size || ops.length) c.refresh(); pump();
  }

  /* ---------- نقل ملفات الأغاني ---------- */
  let get = null, urgent = '', sendQ = Promise.resolve();
  const missing = () => [...c.tracks.values()].filter(t => !t.hasFile && !t.dropped && peerHave.has(t.id) && !failed.has(t.id));
  async function pump() {
    if (get || !link?.ready || link.files?.readyState !== 'open') return;
    const id = urgent && peerHave.has(urgent) && !c.T(urgent)?.hasFile ? urgent : S.files ? missing()[0]?.id : ''; if (!id) return c.paint();
    get = { id, at: Date.now() }; link.send({ k: 'want', id }); c.paint();
  }
  async function sendFile(id) {
    const L = link, f = await db.get('files', id), t = c.tracks.get(id), ch = L?.files; if (!ch || ch.readyState !== 'open') return;
    if (!f || !t) return L.send({ k: 'nofile', id });
    const art = t.art instanceof Blob ? t.art : null;
    ch.send(JSON.stringify({ id, size: f.blob.size, type: f.blob.type, art: art?.size || 0, artType: art?.type || '', meta: { format: t.format, duration: t.duration, kind: t.kind, tr: wire(t) } }));
    for (const b of [f.blob, art]) for (let i = 0; b && i < b.size; i += 16384 * 16) {
      const part = await b.slice(i, i + 16384 * 16).arrayBuffer();
      for (let j = 0; j < part.byteLength; j += 16384) {
        if (ch.readyState !== 'open') return;
        if (ch.bufferedAmount > 1048576) await new Promise(r => { const done = () => { ch.removeEventListener('bufferedamountlow', done); ch.removeEventListener('close', done); r(); }; ch.addEventListener('bufferedamountlow', done); ch.addEventListener('close', done); });
        if (ch.readyState !== 'open') return; ch.send(part.slice(j, j + 16384));
      }
    }
  }
  let fileChain = Promise.resolve();
  const onFile = d => { fileChain = fileChain.then(() => takeFile(d)).catch(e => { console.warn('file', e); if (get) failed.add(get.id); get = null; c.fail(e); }); };
  async function takeFile(d) {
    if (typeof d === 'string') {
      const h = JSON.parse(d); if (h.id !== get?.id) return; const e = await navigator.storage?.estimate?.().catch(() => null);
      if (e?.quota && e.quota - e.usage < h.size * 1.1) { S.files = false; get = null; c.toast('مساحة هذا الجهاز ما تكفي لنقل الملفات، فوقفت النقل.'); return; }
      Object.assign(get, { h, n: 0, parts: [], blobs: [] }); return;
    }
    if (!get?.h) return; get.n += d.byteLength; get.parts.push(d); get.at = Date.now();
    if (get.parts.length > 256) { get.blobs.push(new Blob(get.parts)); get.parts = []; c.paint(); }
    const { h } = get; if (get.n < h.size + h.art) return;
    const all = new Blob([...get.blobs, ...get.parts]), id = h.id, blob = all.slice(0, h.size, h.type || 'audio/mpeg'), cur = c.tracks.get(id);
    const t = cur || { ...h.meta.tr, id }; if (!cur && urgent !== id) { get = null; return pump(); }
    const rec = { ...t, kind: h.meta.kind || t.kind, format: h.meta.format || t.format, duration: h.meta.duration || t.duration, hasFile: true, size: blob.size, art: h.art ? all.slice(h.size, h.size + h.art, h.artType) : t.art };
    await db.write([{ store: 'files', put: { id, blob } }, { store: 'tracks', put: rec }]);
    c.tracks.set(id, rec); get = null; if (urgent === id) urgent = ''; c.gotFile(id); fileArrived(id); pump();
  }

  /* ---------- نفس الأغنية بنفس اللحظة ---------- */
  const G = { on: false, lead: false, n: 0, ref: null, quiet: 0, prep: 0, ready: 0, timer: 0, wantId: '', seekAt: 0, seekLag: .06 };
  const live = () => G.on && !!link?.ready, media = () => c.media();
  const hush = (ms = 1200) => { G.quiet = Date.now() + ms; };
  const canPlay = (m, ms) => new Promise(r => { if (m.readyState >= 3) return r(true); const f = () => { m.removeEventListener('canplay', f); clearTimeout(t); r(m.readyState >= 3); }, t = setTimeout(f, ms); m.addEventListener('canplay', f); });
  const act = () => { if (live()) { G.lead = true; G.n++; G.quiet = 0; media().playbackRate = 1; } };
  function publish(full, over = {}) {
    if (!live() || !G.lead || !c.cur()) return; const m = media(), q = c.queue, i = c.pos;
    const s = { k: 'st', n: G.n, id: c.cur().id, yt: c.vid(), playing: !m.paused, t: m.currentTime - S.lag / 1000, at: link.now(), ...over };
    if (full) { const a = Math.max(0, i - 5), ids = q.slice(a, a + 80); s.q = ids; s.qp = i - a; s.tr = ids.map(id => c.T(id)).filter(t => t && (!c.tracks.has(t.id) || t.id === s.id)).map(wire); }
    G.ref = s; link.send(s);
  }
  // الجهاز المتحكم: ينتظر الثاني يجهز، وبعدها الاثنين يبدون بنفس الوقت
  async function begin() {
    const my = G.prep = Date.now(), m = media(), id = c.cur().id; G.lead = true; G.ready = 0; hush(9000); publish(true, { playing: false, t: 0, prep: my });
    const ok = Promise.race([new Promise(r => { G.onReady = n => n === my && r(); }), new Promise(r => setTimeout(r, 7000))]);
    await Promise.all([canPlay(m, 7000), ok]); if (my !== G.prep || !G.lead || c.cur()?.id !== id) return;
    if (!live()) return m.play().catch(c.fail);
    const at = link.now() + 300; publish(false, { playing: true, t: 0, at }); hush(1200);
    clearTimeout(G.timer); G.timer = setTimeout(() => { if (my === G.prep) play(m); }, Math.max(0, at - link.now()));
  }
  function play(m) { return m.play().catch(e => { if (e.name === 'NotAllowedError') c.unlockAsk(); }); }
  async function onState(s) {
    if (!G.on) return; if (s.n < G.n || s.n === G.n && G.lead && cfg.role === 'a') return;
    if (G.lead) { G.lead = false; clearTimeout(G.timer); G.prep++; } G.n = s.n;
    if (s.q) { c.known(s.tr.map(t => ({ ...t, id: alias.get(t.id) || t.id, hasFile: false }))); s.q = s.q.map(x => alias.get(x) || x); } s.id = alias.get(s.id) || s.id;
    const change = c.cur()?.id !== s.id || s.prep && G.ref?.prep !== s.prep || s.yt !== undefined && s.yt !== c.vid() && !G.loading && !G.wantId && (G.ref?.yt !== s.yt); G.ref = { ...s, prep: s.prep || G.ref?.prep };
    if (s.q) { c.queue = s.q; c.pos = s.qp; } else if (change) return link.send({ k: 'need' });
    if (change || !media().getAttribute('src')) await loadRef(s.prep);
    follow(true);
  }
  async function loadRef(prep) {
    const id = G.ref.id, t = c.T(id), my = G.loading = {}; hush(8000); media().pause();
    try { await loadRefNow(id, t, prep, my); } finally { if (G.loading === my) G.loading = null; }
  }
  async function loadRefNow(id, t, prep, my) {
    if (!t.hasFile && !t.stream && !G.ref.yt) { G.wantId = id; urgent = id; failed.delete(id); c.load(false, true); c.toast(peerHave.has(id) ? 'ملف الأغنية جاي ينتقل من الجهاز الثاني…' : 'هاي الأغنية ما موجودة على هذا الجهاز'); return pump(); }
    G.wantId = ''; await c.load(false, true, { yt: G.ref.yt }); const m = media(); await canPlay(m, 9000); if (G.loading !== my) return; hush(600);
    if (prep && G.ref?.id === id) link?.send({ k: 'rdy', n: prep });
  }
  function fileArrived(id) { if (live() && !G.lead && G.wantId === id) loadRef().then(() => follow(true)); }
  const target = () => G.ref.t + (link.now() - G.ref.at) / 1000;
  function follow(now) {
    if (!live() || G.lead || !G.ref || G.loading || G.wantId || c.cur()?.id !== G.ref.id) return; const m = media();
    if (m.readyState < 1) return;
    if (!G.ref.playing) { m.playbackRate = 1; if (!m.paused) { hush(); m.pause(); } if (!G.ref.prep || Math.abs(m.currentTime - G.ref.t) > .05) m.currentTime = G.ref.t; return; }
    const until = G.ref.at - link.now();
    if (until > 0) { if (Math.abs(m.currentTime - G.ref.t) > .03) m.currentTime = G.ref.t; clearTimeout(G.timer); const r = G.ref; G.timer = setTimeout(() => { if (G.ref === r || G.ref?.playing) { hush(); play(m); } }, until); return; }
    const want = target() + S.lag / 1000; if (isFinite(m.duration) && want > m.duration - .2) return;
    if (m.paused) { if (now || Date.now() > G.quiet) { hush(); m.currentTime = want + G.seekLag; G.seekAt = Date.now(); play(m); } return; }
    const d = m.currentTime - want;
    if (Math.abs(d) > .25) {
      if (Date.now() - G.seekAt < 2500) return; if (G.seekAt && Date.now() - G.seekAt < 6000) G.seekLag = Math.min(1.5, Math.max(0, G.seekLag - d));
      G.seekAt = Date.now(); m.playbackRate = 1; m.currentTime = want + G.seekLag;
    } else m.playbackRate = Math.abs(d) < .015 ? 1 : 1 - Math.max(-.05, Math.min(.05, d * .6));
  }
  setInterval(() => { if (live() && !G.lead) follow(); }, 400);
  setInterval(() => { if (live() && G.lead && !media().paused && Date.now() > G.quiet) publish(); if (get && Date.now() - get.at > 30000) { failed.add(get.id); get = null; pump(); } }, 2000);
  for (const m of c.medias) for (const ev of ['play', 'pause', 'seeked']) m.addEventListener(ev, () => { if (m === media() && live() && G.lead && !m.ended && Date.now() > G.quiet) publish(); });
  function setOn(on, tell = true) {
    if (on && !link?.ready) return false; G.on = on; G.ref = null; G.wantId = ''; for (const m of c.medias) m.playbackRate = 1; clearTimeout(G.timer);
    const playing = !media().paused; if (tell) link.send({ k: 'tg', on, playing });
    if (on && tell) { G.lead = playing; if (playing) { G.n++; publish(true); } } if (!on) G.lead = false; c.paint(); return true;
  }
  function onTg(m) {
    const mine = !media().paused; setOn(m.on, false); c.toast(m.on ? 'الجهازين صاروا يسمعون سوا' : 'وقف السماع سوا');
    if (m.on && !m.playing) { G.lead = true; G.n++; if (c.cur()) publish(true); else { G.lead = false; link.send({ k: 'need' }); } } else if (m.on && mine) hush();
  }

  /* ---------- الرسائل ---------- */
  async function onMessage(m) {
    if (m.k === 'hi') { if (m.d !== await digest()) link.send(fullMsg()); else sayHave(); if (G.on || m.on) { G.on = true; if (G.lead) publish(true); } c.paint(); }
    else if (m.k === 'full') { await apply(m, true); if (S.only && alias.has(S.only)) { S.only = alias.get(S.only); saveS(); } if (m.only) c.lean(); sayHave(); c.toast('الجهازين مربوطين ومكتبتهم صارت وحدة'); }
    else if (m.k === 'ch') await apply(m, false);
    else if (m.k === 'have') { if (m.all) peerHave.clear(); for (const id of m.ids) { peerHave.add(alias.get(id) || id); failed.delete(id); } pump(); }
    else if (m.k === 'want') sendQ = sendQ.then(() => sendFile(alias.get(m.id) || m.id)).catch(e => console.warn('send', e));
    else if (m.k === 'nofile') { peerHave.delete(m.id); if (get?.id === m.id) get = null; pump(); }
    else if (m.k === 'tg') onTg(m); else if (m.k === 'st') onState(m).catch(e => console.warn('st', e));
    else if (m.k === 'rdy') G.onReady?.(m.n); else if (m.k === 'need') { if (!G.lead && c.cur() && !G.ref) { G.lead = true; G.n++; } publish(true); }
    else if (m.k === 'bye') { await unlink(false); c.toast('الجهاز الثاني فك الربط. مكتبتك باقية مثل ما هي.'); }
  }
  const sayHave = () => link?.send({ k: 'have', all: true, ids: pickT([...c.tracks.values()]).filter(t => t.hasFile).map(t => t.id) });
  async function onLink(s) {
    state = s; if (s === 'ready') { get = null; link.send({ k: 'hi', d: await digest(), on: G.on }); } else if (s === 'lost') { get = null; for (const m of c.medias) m.playbackRate = 1; }
    c.paint();
  }
  function start() { link?.stop(); state = 'waiting'; link = createLink(cfg, { state: onLink, message: onMessage, file: onFile }); }
  async function pair(role, code) {
    code = cleanCode(code || newCode()); if (code.length !== 10) throw new Error('الرمز 10 حروف وأرقام. تأكد منه وجرب مرة ثانية.');
    cfg = { id: 'link', role, token: crypto.randomUUID().slice(0, 12), ...await derive(code) }; await db.put('meta', cfg); start(); c.paint(); return code;
  }
  async function unlink(tell = true) { if (tell) link?.send({ k: 'bye' }); setOnOff(); const l = link; link = null; cfg = null; state = 'off'; peerHave.clear(); await db.del('meta', 'link'); setTimeout(() => l?.stop(), 300); c.paint(); }
  const setOnOff = () => { G.on = G.lead = false; G.ref = null; for (const m of c.medias) m.playbackRate = 1; };
  for (const e of ['online', 'focus']) addEventListener(e, () => link?.wake());
  document.addEventListener('visibilitychange', () => document.hidden || link?.wake());

  return {
    init, pair, unlink, act, begin, publish, live, setOn, S, saveS, hush,
    get following() { return live() && !G.lead; }, get on() { return G.on; }, get linked() { return !!cfg; }, get state() { return state; }, get role() { return cfg?.role; },
    get left() { return link?.ready ? missing().length : 0; }, get getting() { return get && { id: get.id, p: get.h ? get.n / (get.h.size + get.h.art) : 0 }; },
    setOnly(id) { S.only = id; saveS(); if (link?.ready) { link.send(fullMsg()); sayHave(); } c.paint(); },
    setFiles(v) { S.files = v; failed.clear(); saveS(); pump(); c.paint(); }, setLag(v) { S.lag = Math.max(-500, Math.min(500, v)); saveS(); c.paint(); }, resume() { follow(true); },
    debug: () => ({ G: { on: G.on, lead: G.lead, n: G.n, ref: G.ref, seekLag: G.seekLag }, now: link?.now(), rtt: link?.rtt, t: media().currentTime, paused: media().paused, rate: media().playbackRate }),
  };
}

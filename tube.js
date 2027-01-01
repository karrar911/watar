// الأغنية الكاملة: مشغّل يوتيوب الرسمي، يتصرف مثل عنصر audio حتى باقي البرنامج يستخدمه بنفس الطريقة
const json = async u => { const r = await fetch(u); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return r.json(); };
const WD = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
const bare = s => String(s || '').replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, '').replace(/"/g, '').trim();
const KEY = 'watar-yt';
let memo; const cache = () => memo ||= (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
function keep(k, v) {
  const c = cache(); delete c[k]; c[k] = v; const ks = Object.keys(c); for (const x of ks.slice(0, Math.max(0, ks.length - 3000))) delete c[x];
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* يبقى بالذاكرة */ }
}
export const videoId = s => String(s).trim().match(/^[\w-]{11}$/)?.[0] || String(s).match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})/)?.[1] || '';
export const remember = (k, id) => keep(k, { v: [id], own: 1, at: Date.now() });
// blocked: صاحب الفيديو مانع تشغيله خارج يوتيوب
export const pageOnly = k => { const e = cache()[k]; return e && !e.v.length && e.page || ''; };
export function forget(k, id, blocked) { const e = cache()[k]; keep(k, { page: blocked ? id : e?.page, v: (e?.v || []).filter(x => x !== id), bad: [...e?.bad || [], id], at: Date.now(), full: e?.full }); }

// الفيديوات الرسمية المسجلة بويكي بيانات المفتوحة
async function fromWikidata(t, norm) {
  const title = bare(t.title), artist = String(t.artist || '').split(/,|;| & | x | feat/i)[0].replace(/"/g, '').trim(); if (!title || !artist) return [];
  const s = (await json(WD + 'action=query&list=search&srlimit=5&srsearch=' + encodeURIComponent(`"${title}" "${artist}" haswbstatement:P1651`))).query?.search || []; if (!s.length) return [];
  const { entities } = await json(WD + 'action=wbgetentities&props=claims|labels|aliases&ids=' + s.map(x => x.title).join('|')), want = norm(title), out = [];
  for (const { title: q } of s) {
    const e = entities[q], names = [...Object.values(e.labels || {}), ...Object.values(e.aliases || {}).flat()].map(l => norm(bare(l.value)));
    if (!names.includes(want)) continue;
    const c = (e.claims?.P1651 || []).filter(x => x.rank !== 'deprecated' && x.mainsnak.datavalue).sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'));
    out.push(...c.map(x => x.mainsnak.datavalue.value));
  }
  return out;
}
// فيديوات القوائم جاهزة بملف ويه البرنامج
let packed;
const fromPack = async (t, k, keyOf) => {
  packed ||= fetch('videos.json').then(r => r.json()).then(a => { const m = new Map(); for (const [id, title, artist, v] of a) { m.set('ap_' + id, v); m.set(keyOf({ title, artist }), v); } return m; }).catch(() => (packed = null, new Map()));
  const m = await packed; return [m.get(t.id) || m.get(k)].filter(Boolean);
};
// قناة الفنان الرسمية (برنامج الويندوز بس، لأن المتصفح ما يسمح يقرأ الخلاصة)
const BAD = /\b(live|karaoke|teaser|trailer|behind|making|reaction|cover|interview|snippet|preview|tour|instrumental|remix|sped|slowed)\b/i, chans = new Map();
async function channels(name, norm) {
  const s = (await json(WD + 'action=query&list=search&srlimit=5&srsearch=' + encodeURIComponent(`"${name}" haswbstatement:P2397`))).query?.search || []; if (!s.length) return [];
  const { entities } = await json(WD + 'action=wbgetentities&props=claims|labels|aliases&ids=' + s.map(x => x.title).join('|')), want = norm(name);
  return s.map(x => entities[x.title]).filter(e => (e.claims.P106 || e.claims.P136) && [...Object.values(e.labels || {}), ...Object.values(e.aliases || {}).flat()].some(l => norm(l.value) === want)).flatMap(e => e.claims.P2397.filter(x => x.rank !== 'deprecated' && x.mainsnak.datavalue).map(x => x.mainsnak.datavalue.value)).slice(0, 3);
}
async function fromChannel(t, norm) {
  const b = norm(bare(t.title)), out = []; if (!b) return out;
  for (const name of String(t.artist || '').split(/,|;| & | x | feat\.? /i).map(x => x.replace(/"/g, '').trim()).filter(Boolean).slice(0, 2)) {
    if (!chans.has(name)) chans.set(name, channels(name, norm).then(c => Promise.all(c.map(id => json('feed/' + id)))).then(a => a.flat()).catch(e => { chans.delete(name); throw e; }));
    for (const [v, title] of await chans.get(name)) {
      const parts = title.split(/\s[-–—|:]\s|[-–—|]/).map(norm); if (!parts.some(x => x === b || x.startsWith(b + ' ')) && !(b.length > 6 && ` ${norm(title)} `.includes(` ${b} `))) continue;
      const s = (BAD.test(title) && !BAD.test(t.title) ? -5 : 0) + (/official|music video|clip|كليب/i.test(title) ? 2 : 0) + parts.includes(b) + /audio|lyric|visuali/i.test(title); if (s >= 0) out.push([s, v]);
    }
    if (out.length) break;
  }
  return out.sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
const fromKey = async (t, key) => (await json('https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=5&key=' + encodeURIComponent(key) + '&q=' + encodeURIComponent(`${t.artist} ${bare(t.title)} official`))).items.map(x => x.id.videoId).filter(Boolean);
// أرقام الأغاني اللي فيديوها الرسمي جاهز ويه البرنامج
export const ready = async keyOf => { await fromPack({ id: '' }, '', keyOf); return await packed || new Map(); };
const busy = new Map();
export function findVideo(t, { k, norm, key, keyOf }) {
  const e = cache()[k]; if (e?.v.length) return Promise.resolve(e.v[0]);
  if (t.yt && !e?.bad?.includes(t.yt)) return Promise.resolve(t.yt);
  if (e?.r === 2 && (e.full || !key) && Date.now() - e.at < 2592e5) return Promise.resolve('');
  if (!busy.has(k)) busy.set(k, (async () => {
    let v = [], failed = false; const good = a => a.filter(x => !e?.bad?.includes(x));
    if (keyOf) v = good(await fromPack(t, k, keyOf));
    for (const f of [fromWikidata, ...window.chrome?.webview ? [fromChannel] : []]) if (!v.length) try { v = good(await f(t, norm)); } catch { failed = true; }
    if (!v.length && key) try { v = good(await fromKey(t, key)); } catch (x) { failed = true; console.warn('yt key', x.message); }
    if (v.length || !failed) keep(k, { v: [...new Set(v)].slice(0, 5), r: 2, bad: e?.bad, page: e?.page, full: !!key, at: Date.now() });
    return v[0] || '';
  })().finally(() => busy.delete(k)));
  return busy.get(k);
}

let api;
const loadApi = () => api ||= new Promise((ok, no) => {
  const s = document.createElement('script'), t = setTimeout(() => no(new Error('يوتيوب ما رد')), 12000);
  window.onYouTubeIframeAPIReady = () => { clearTimeout(t); ok(); }; s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { clearTimeout(t); no(new Error('يوتيوب ما رد')); }; document.head.append(s);
}).catch(e => { api = null; throw e; });

export class Tube extends EventTarget {
  #id = ''; #p = null; #making = null; #st = -1; #from = null; #want = false; #vol = 1; #tick = 0; #tap = 0; #shown = '';
  constructor(box) { super(); this.box = box; this.muted = false; }
  #say(n) { this.dispatchEvent(new Event(n)); }
  async #ready() {
    await loadApi();
    return this.#p || (this.#making ||= new Promise(r => {
      const el = document.createElement('div'); this.box.append(el);
      const p = new YT.Player(el, { host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: this.#id, playerVars: { playsinline: 1, rel: 0, iv_load_policy: 3, origin: location.origin },
        events: { onReady: () => { this.#p = p; this.#shown = p.getVideoData?.().video_id || ''; p.setVolume(this.#vol * 100); r(p); }, onStateChange: e => this.#state(e.data), onError: e => { if (this.#id) { this.error = e.data; this.#want = false; this.#say('error'); } } } });
    }));
  }
  #state(s) {
    if (!this.#id) return; const was = this.paused; this.#st = s;
    if (s === 1) { try { this.#p?.unloadModule?.('captions'); } catch { /* اختياري */ } clearTimeout(this.#tap); this.#want = true; clearInterval(this.#tick); this.#tick = setInterval(() => this.#say('timeupdate'), 200); this.#say('canplay'); if (was || !this.#told) { this.#told = true; this.#say('play'); } }
    else if (s === 2) { this.#want = false; clearInterval(this.#tick); this.#told = false; this.#say('pause'); }
    else if (s === 0) { this.#want = false; clearInterval(this.#tick); this.#told = false; this.#say('pause'); this.#say('ended'); }
    else if (s === 5) this.#say('canplay');
  }
  #told = false;
  set src(id) {
    this.#id = id; this.#from = null; this.#st = -1; this.#want = this.#told = false; this.error = 0; clearInterval(this.#tick);
    this.#ready().then(p => { if (this.#id !== id) return; if (this.#shown !== id) { this.#shown = id; if (!this.#want) p.cueVideoById(id); } else if (!this.#want) { this.#st = 5; this.#say('canplay'); } }).catch(() => { if (this.#id === id) { this.error = -1; this.#say('error'); } });
  }
  get src() { return this.#id; }
  getAttribute(n) { return n === 'src' ? this.#id || null : null; }
  removeAttribute() { this.#id = ''; this.#want = this.#told = false; this.#st = -1; clearInterval(this.#tick); clearTimeout(this.#tap); this.#p?.stopVideo(); }
  load() { /* مثل عنصر الصوت */ }
  async play() {
    const id = this.#id; if (!id) return; this.#want = true; const p = await this.#ready(); if (this.#id !== id || !this.#want) return;
    if (this.#st === -1 || this.#st === 5 || this.#from !== null) { const s = this.#from || 0; this.#from = null; this.#shown = id; p.loadVideoById({ videoId: id, startSeconds: s }); } else p.playVideo();
    clearTimeout(this.#tap); this.#tap = setTimeout(() => { if (this.#id === id && this.#want && this.#st !== 1 && this.#st !== 3) { this.#want = false; this.#say('needtap'); } }, 5000);
  }
  pause() { this.#want = false; clearTimeout(this.#tap); if (this.#st === 1 || this.#st === 3) this.#p?.pauseVideo(); }
  get paused() { return !(this.#st === 1 || this.#st === 3 && this.#want); }
  get ended() { return this.#st === 0; }
  get currentTime() { return this.#from ?? (this.#st < 0 || this.#st === 5 ? 0 : this.#p?.getCurrentTime?.() || 0); }
  set currentTime(s) { s = Math.max(0, s); if (this.#st === -1 || this.#st === 5 || !this.#p) this.#from = s || null; else this.#p.seekTo(s, true); setTimeout(() => this.#say('seeked'), 150); this.#say('timeupdate'); }
  get duration() { return this.#shown === this.#id && this.#p?.getDuration?.() || NaN; }
  get readyState() { return this.#p && [1, 2, 3, 5, 0].includes(this.#st) ? 4 : 0; }
  get playbackRate() { return 1; } set playbackRate(_) { /* يوتيوب ما يدعم فروقات صغيرة */ }
  get volume() { return this.#vol; } set volume(v) { this.#vol = v; this.#p?.setVolume?.(v * 100); }
}

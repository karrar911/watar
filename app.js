import * as db from './db.js';
import { readTags, isAudio, isVideo, duration } from './tags.js';
import * as src from './sources.js';
import { createSync } from './sync.js';
import { showCode } from './link.js';
import * as fx from './fx.js';
import { Tube, findVideo, forget, pageOnly, ready, remember, videoId } from './tube.js';
import { getLyrics, lyricsHTML, painter, beat } from './lyrics.js';

/* ================= أدوات ================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const mb = b => b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : (b / 1e6).toFixed(b < 1e7 ? 1 : 0) + ' MB';
const songs = n => n === 0 ? 'ما بيها أغاني' : n === 1 ? 'أغنية وحدة' : n === 2 ? 'أغنيتين' : n <= 10 ? `${n} أغاني` : `${n} أغنية`;
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '')
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[([](feat|ft|with|official|lyric|audio|video|remaster|hd|hq)[^)\]]*[)\]]/g, '')
  .replace(/\s(feat|ft)\.?\s.*$/, '').replace(/\s-\s.*remaster.*$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const lead = a => norm(String(a || '').split(/,|&|;| x | feat\.? | ft\.? /i)[0]);
const keyOf = t => norm(t.title) + '|' + lead(t.artist);
const shuffled = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const I = {
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  grip: '<path d="M5 8h14M5 12h14M5 16h14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  lib: '<path d="M5 4v16M10 4v16M14 5l5 14.5"/>',
  heart: '<path d="M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>',
  play: '<path class="f" d="M8 5.2v13.6a.6.6 0 0 0 .9.5l10.6-6.8a.6.6 0 0 0 0-1L8.900 4.700a.6.6 0 0 0-.9.5z"/>',
  pause: '<path class="f" d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/>',
  next: '<path class="f" d="M5 5.500v13l9-6.500z"/><path d="M18 5v14"/>', prev: '<path class="f" d="M19 5.500v13L10 12z"/><path d="M6 5v14"/>',
  shuffle: '<path d="M4 7h3.500l8 10H20M4 17h3.500l2-2.500M13.500 9.500l2-2.500H20M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500"/>',
  repeat: '<path d="M5 11V9a2.500 2.500 0 0 1 2.500-2.500H19M16.500 4L19 6.500 16.500 9M19 13v2a2.500 2.500 0 0 1-2.500 2.500H5M7.500 20L5 17.500 7.500 15"/>',
  down: '<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  more: '<path class="f" d="M6 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM12 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM18 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z"/>',
  vol: '<path d="M4 10v4h3.500L12 18V6L7.500 10zM15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  queue: '<path d="M4 6h16M4 11h16M4 16h9M17 14.500v5l3.500-2.500z"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  file: '<path d="M7 3.500h7L18.500 8v12.500H7zM14 3.500V8h4.500"/>', spark: '<path d="M12 4l1.800 5.200L19 11l-5.200 1.800L12 18l-1.800-5.200L5 11l5.200-1.800z"/>',
  list: '<path d="M4 6h10M4 11h10M4 16h6M18 6v10.500"/><circle cx="15.800" cy="17" r="2.200"/>', moon: '<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5 7.500 7.500 0 1 0 19 14.500z"/>',
  lyr: '<path d="M4 6h12M4 11h9M4 16h6"/><circle cx="15" cy="17.500" r="2.300"/><path d="M17.300 17.500V9.500l3 1.500"/>',
  back: '<path d="M9 5l7 7-7 7"/>', duo: '<rect x="3" y="5" width="12" height="9" rx="1.500"/><path d="M7 18h4"/><rect x="15.500" y="9.500" width="5.500" height="10" rx="1.300"/>', video: '<path d="M4 6.500h11v11H4zM15 10.500l5-3v9l-5-3"/>',
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

/* ================= البيانات ================= */
const tracks = new Map();       // المكتبة المحفوظة
const online = new Map();       // نتائج مؤقتة من الإنترنت
let playlists = [];
const prefs = { id: 'prefs', quality: 'best', autoplay: true, volume: 1, shuffle: false, repeat: 'off', videoSearch: false, mode: 'lyrics', ytKey: '', even: true, xfade: 0, eq: { bass: 0, mid: 0, treble: 0 }, hide: [] };
const T = id => tracks.get(id) || online.get(id);
const known = list => { for (const t of list) if (!tracks.has(t.id)) online.set(t.id, t); return list; };
const save = t => { tracks.set(t.id, t); return db.put('tracks', t); };
const savePrefs = () => db.put('meta', { ...prefs });
const playable = t => t && (t.hasFile || navigator.onLine);
const tubeable = t => t && !t.hasFile && (t.preview || !t.stream);   // تنسمع كاملة من مشغّل يوتيوب
const byNew = (a, b) => (b.addedAt || 0) - (a.addedAt || 0) || (a.ord || 0) - (b.ord || 0);
const lib = () => [...tracks.values()].sort(byNew);
const liked = () => [...tracks.values()].filter(t => t.liked).sort((a, b) => (b.likedAt || 0) - (a.likedAt || 0) || (a.ord || 0) - (b.ord || 0));

const urls = new Map();
function cover(t) {
  if (!t) return '';
  if (t.art) { if (!urls.has(t.id)) urls.set(t.id, URL.createObjectURL(t.art)); return urls.get(t.id); }
  return navigator.onLine ? t.artUrl || '' : '';
}
// إذا سيرفر الغلاف ما رد نجرب البديل، وإذا ماكو بديل يبقى الحرف
document.addEventListener('error', e => {
  const im = e.target; if (im.tagName !== 'IMG') return;
  const [next, ...rest] = (im.dataset.alt || '').split(' ').filter(Boolean);
  if (next) { im.dataset.alt = rest.join(' '); im.src = next; } else im.remove();
}, true);
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
function art(t, cls = '') {
  const u = cover(t), h = hue((t?.artist || '') + (t?.album || t?.title || ''));
  return `<span class="art ${cls}" style="--h:${h}"><i>${esc((t?.title || '♪').trim()[0] || '♪')}</i>${u ? `<img src="${esc(u)}" alt="" loading="lazy" data-alt="${esc(t?.art ? '' : (t?.artAlt || []).join(' '))}">` : ''}</span>`;
}

/* ================= إشعار ================= */
let toastT;
function toast(msg, act) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${act ? `<button data-act="${act[1]}" data-id="${esc(act[2] || '')}">${esc(act[0])}</button>` : ''}`;
  el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), act ? 7000 : 3500);
}
const fail = e => { console.error(e); toast(e?.name === 'QuotaExceededError' ? 'مساحة الجهاز ما تكفي. احذف ملفات محمّلة وجرب مرة ثانية.' : navigator.onLine ? e?.message || 'صار خطأ، جرب مرة ثانية' : 'ماكو إنترنت هسه. أغانيك المحمّلة تشتغل عادي.'); };

/* ================= المشغّل ================= */
const audio = $('#audio'), video = $('#video'), tube = new Tube($('#tubebox'));
let media = audio, queue = [], pos = -1, curUrl = '', loadNo = 0, sleepT = null, misses = 0;
const cur = () => T(queue[pos]);

async function playList(ids, start, { shuffle = false } = {}) {
  let list = ids.filter(id => playable(T(id)));
  if (start && !list.includes(start)) return needFile(start);
  if (!list.length) return toast(ids.length ? 'أغاني هاي القائمة تحتاج ملفات. أضف ملفاتها من جهازك.' : 'القائمة فارغة');
  if (shuffle || (prefs.shuffle && ids.length > 1)) { list = shuffled(list); if (start) list = [start, ...list.filter(x => x !== start)]; }
  sync.act(); queue = list; pos = start ? list.indexOf(start) : 0; misses = 0;
  await load(true);
}
function needFile(id) {
  const t = T(id);
  if (t?.stream || t?.source === 'audius' || t?.source === 'archive') return toast('هاي الأغنية مو محمّلة، وتحتاج إنترنت حتى تشتغل.');
  toast(`«${t?.title}» بعدها بدون ملف`, ['أضف ملفها', 'attach', id]);
}
const shell = window.chrome?.webview;   // برنامج الويندوز: يگدر يفتح يوتيوب نفسه بلوحة داخله
let autoLoad = false, pickFor = '';
const lookup = t => findVideo(t, { k: keyOf(t), norm, key: prefs.ytKey, keyOf });
// الملف الجاي يتجهز قبل ما تخلص الأغنية، حتى الانتقال يصير فوراً والشاشة مقفولة
let pre = { id: '', url: '' };
async function prepare(no) {
  const a = queue.slice(pos + 1, pos + 40).map(T), n = iOS ? a.find(t => t && !tubeable(t)) : a[0];
  if (!n?.hasFile || n.id === pre.id) return;
  const f = await db.get('files', n.id).catch(() => null); if (!f || no !== loadNo) return;
  if (pre.url) URL.revokeObjectURL(pre.url); pre = { id: n.id, url: URL.createObjectURL(f.blob) };
}
// ملفات الحاسوب تشتغل على مشغلين حتى تندمج الأغاني، ونحسب مستوى كل ملف مرة وحدة
const isDeck = m => fx.decks.includes(m), fading = new Map();
const stopDeck = d => { clearTimeout(fading.get(d)?.timer); const u = fading.get(d)?.url; fading.delete(d); d.pause(); d.removeAttribute('src'); d.load(); if (u?.startsWith('blob:')) URL.revokeObjectURL(u); };
let gauging = false;
async function gauge(t) {
  if (!fx.fxOn || !t?.hasFile || t.kind === 'video' || t.loud || gauging || !tracks.has(t.id)) return; gauging = true;
  try { const f = await db.get('files', t.id); if (!f) return; let v; try { v = f.blob.size < 9e7 ? await fx.measure(f.blob) : { r: -16, p: 1 }; } catch { v = { r: -16, p: 1 }; } const now = tracks.get(t.id); if (!now?.hasFile) return; now.loud = v; await db.write([{ store: 'tracks', put: now }], true); if (cur()?.id === t.id && isDeck(media)) fx.level(media, v, prefs.even); } finally { gauging = false; }
}
if (fx.fxOn) setInterval(() => { if (prefs.even && !gauging) gauge([cur(), T(queue[pos + 1])].find(t => t?.hasFile && !t.loud && t.kind !== 'video') || [...tracks.values()].find(t => t.hasFile && !t.loud && t.kind !== 'video')).catch(() => {}); }, 4000);
async function load(autoplay, quiet, { yt, at = 0, auto = false, mix = 0 } = {}) {
  const t = cur(), no = ++loadNo, clip = prefs.mode === 'clip' && t?.hasFile && t.kind !== 'video' && !(iOS && document.hidden);
  if (!t) return;
  const old = mix && isDeck(media) ? media : null, oldUrl = curUrl; autoLoad = auto; audio.pause(); video.pause(); tube.pause(); for (const d of fx.decks) if (d !== old) fading.has(d) ? stopDeck(d) : d.pause(); document.body.classList.remove('tube-shut');
  let url = '', vid = yt || '';
  if (yt === undefined && navigator.onLine && (tubeable(t) || clip)) {
    paintPlayer(); markRows(); document.body.classList.add('finding');
    vid = await lookup(t).catch(() => ''); if (no !== loadNo) return;
    if (clip && !vid && !quiet) toast('ما لگيت فيديو كليب لهاي الأغنية، فشغّلت ملفها', [shell ? 'اختاره من يوتيوب' : 'ضيف رابطه', 'yt', t.id]);
  }
  document.body.classList.remove('finding');
  if (vid) t.yt = vid;
  else if (t.hasFile && pre.id === t.id) { url = pre.url; pre = { id: '', url: '' }; }
  else if (t.hasFile) {
    const f = await db.get('files', t.id);
    if (no !== loadNo) return;
    if (f) url = URL.createObjectURL(f.blob); else { t.hasFile = false; save(t); }
  }
  if (!vid && !t.hasFile && shell && !auto && !quiet && yt === undefined && pageOnly(keyOf(t))) { media.removeAttribute('src'); media.load(); document.body.classList.remove('is-tube', 'is-video', 'is-preview'); paintPlayer(); markRows(); paintTime(); return shell.postMessage('yt-watch|' + pageOnly(keyOf(t))); }
  // بالحاسوب: بدل مقطع 30 ثانية نفتح البحث داخل وتر، ضغطة وحدة وتنحفظ
  if (!vid && !url && tubeable(t) && shell && navigator.onLine && !auto && !quiet && autoplay && yt === undefined) { media.removeAttribute('src'); media.load(); document.body.classList.remove('is-tube', 'is-video', 'is-preview'); paintPlayer(); markRows(); paintTime(); pickFor = t.id; return shell.postMessage('yt-search|' + `${t.artist} ${t.title}`); }
  if (!vid) url ||= navigator.onLine ? t.stream : '';
  if (!url && !vid) {
    paintPlayer(); markRows(); if (quiet) return;
    if (auto && ++misses < 6 && pos + 1 < queue.length) return step(1, true);
    return navigator.onLine ? toast(`ما لگيت «${t.title}» كاملة`, [shell ? 'اختارها من يوتيوب' : 'ضيف رابطها', 'yt', t.id]) : needFile(t.id);
  }
  if (!old && curUrl.startsWith('blob:')) URL.revokeObjectURL(curUrl);
  const deck = fx.fxOn && !vid && t.hasFile && t.kind !== 'video' && !sync.live(), next = vid ? tube : t.kind === 'video' ? video : deck ? fx.decks[old === fx.decks[0] ? 1 : 0] : audio;
  if (old && next !== old) { media = next; if (deck) { fx.fadeOut(old, mix); fading.set(old, { url: oldUrl, timer: setTimeout(() => stopDeck(old), mix * 1000 + 300) }); } else { fading.set(old, { url: oldUrl }); stopDeck(old); } }
  else if (next !== media) { media.removeAttribute('src'); media.load(); media = next; }
  if (deck) fx.ready(next, t.loud, prefs.even, old ? mix : 0);
  const part = !vid && !!t.preview && !t.hasFile;
  for (const [c, on] of [['is-video', next === video], ['is-tube', next === tube], ['is-preview', part]]) document.body.classList.toggle(c, on);
  if (part && !quiet) toast('ما لگيت الأغنية كاملة، هذا مقطع 30 ثانية', [shell ? 'اختارها من يوتيوب' : 'ضيف رابطها', 'yt', t.id]);
  curUrl = vid || url; media.src = curUrl; media.volume = prefs.volume; if (at) media.currentTime = at;
  paintPlayer(); markRows(); placeTube(); wantLyrics();
  if (autoplay && sync.live()) sync.begin().catch(fail);
  else if (autoplay) media.play().catch(e => { if (e.name === 'NotAllowedError') toast('اضغط تشغيل حتى تبدأ'); });
  setTimeout(() => no === loadNo && prepare(no), 1500);
  const after = T(queue[pos + 1]); if (tubeable(after) && navigator.onLine) setTimeout(() => no === loadNo && lookup(after).catch(() => {}), 3000);
  if (tracks.has(t.id)) { t.plays = (t.plays || 0) + 1; t.lastPlayed = Date.now(); save(t).catch(fail); }
  db.put('meta', { id: 'last', queue: queue.filter(x => tracks.has(x)).slice(0, 500), cur: t.id }).catch(() => {});
  if ('mediaSession' in navigator) {
    const u = cover(t);
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: u ? [{ src: u, sizes: '512x512' }] : [{ src: 'icons/icon-512.png', sizes: '512x512' }] });
  }
}
// قبل نهاية الأغنية بثواني ندخّل اللي بعدها، إذا الاثنين ملفات
let blendOf = 0;
function blend(m) {
  const s = prefs.xfade, left = m.duration - m.currentTime, n = T(queue[pos + 1]);
  if (!s || !(left > .3 && left <= s) || m.duration < s * 3 || m.paused || blendOf === loadNo || prefs.repeat === 'one' || sync.live() || !n?.hasFile || n.kind === 'video' || prefs.mode === 'clip') return;
  blendOf = loadNo; pos++; load(true, true, { auto: true, mix: left });
}
async function step(d, auto = false) {
  if (!queue.length || auto && sync.following) return;
  if (!auto) sync.act();
  if (d < 0 && media.currentTime > 4) { media.currentTime = 0; return; }
  if (auto && prefs.repeat === 'one') { media.currentTime = 0; media.play(); return; }
  if (pos + d >= queue.length) {
    if (prefs.repeat === 'all') pos = -1;
    else if (prefs.autoplay && await extend()) { /* كمّلنا بأغاني مشابهة */ }
    else { if (!auto) toast('هاي آخر أغنية بالقائمة'); return; }
  }
  if (auto && iOS && document.hidden) { const i = queue.findIndex((id, n) => n >= pos + d && T(id) && !tubeable(T(id))); if (i > pos) { pos = i; return load(true, false, { auto }); } }
  pos = Math.max(0, pos + d); await load(true, false, { auto });
}
async function extend() {
  const t = cur(); if (!t) return false;
  const have = new Set(queue);
  let more = similarLocal(t).filter(x => playable(x) && !have.has(x.id)).slice(0, 12);
  if (more.length < 5 && navigator.onLine) {
    try { more = more.concat(known(await src.similarOnline(t)).filter(x => !have.has(x.id)).slice(0, 15)); } catch { /* نكمل باللي عندنا */ }
  }
  queue.push(...more.map(x => x.id)); return more.length > 0;
}
// الآيفون يوگف يوتيوب بالخلفية: بالخلفية ننتقل للأغاني اللي تكمل، ولما ترجع نكمّل اللي وگفت
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
let leftPlaying = false, lastTube = 0, toldBg = false;
document.addEventListener('visibilitychange', async () => {
  // خبر الإيقاف من يوتيوب ممكن يوصل قبل الخروج بلحظة أو بعد الرجوع، فنعتمد على آخر وقت چانت شغالة
  if (document.hidden) { leftPlaying = media === tube && !!tube.src && (!tube.paused || Date.now() - lastTube < 1500); return; }
  if (!leftPlaying) return; leftPlaying = false;
  const no = loadNo, was = tube.currentTime; let stopped = false;
  for (let i = 0; i < 12 && no === loadNo && media === tube && !document.hidden; i++) {
    await new Promise(r => setTimeout(r, 300));
    if (tube.paused && !stopped) { stopped = true; tube.play(); }
  }
  if (iOS && !toldBg && no === loadNo && (stopped || tube.currentTime - was < 6)) { toldBg = true; toast('يوتيوب يوگف الأغنية لما تطلع من وتر', ['شلون تكمل؟', 'bg-help', cur()?.id || '']); }
});
const toggle = () => { lastTube = 0; if (!cur()) return; sync.act(); if (!media.getAttribute('src')) return load(true); media.paused ? media.play().catch(fail) : media.pause(); };

for (const m of [audio, video, tube, ...fx.decks]) {
  m.addEventListener('ended', () => m === media && step(1, true));
  m.addEventListener('play', () => { misses = 0; paintState(); }); m.addEventListener('pause', paintState);
  m.addEventListener('timeupdate', () => { if (m !== media) return; if (m === tube && !m.paused && !document.hidden) lastTube = Date.now(); paintTime(); if (isDeck(m)) blend(m); });
  m.addEventListener('error', () => {
    if (m !== media || !m.getAttribute('src') || sync.following) return;
    if (m === tube) { if (tube.error !== -1) { forget(keyOf(cur()), tube.src, tube.error === 101 || tube.error === 150); return load(true, false, { auto: autoLoad }); } return load(true, false, { yt: '', auto: true }); }
    toast(`ما گدرت أشغّل «${cur()?.title}»`);
    if (++misses < 4 && pos + 1 < queue.length) step(1, true);
  });
}
tube.addEventListener('play', () => document.body.classList.remove('tube-shut'));
tube.addEventListener('needtap', () => { paintState(); toast('اضغط على الفيديو حتى تبدأ الأغنية'); });
if ('mediaSession' in navigator) {
  const h = { play: toggle, pause: toggle, nexttrack: () => step(1), previoustrack: () => step(-1), seekto: e => { sync.act(); media.currentTime = e.seekTime; } };
  for (const k in h) try { navigator.mediaSession.setActionHandler(k, h[k]); } catch { /* غير مدعوم */ }
}

function paintPlayer() {
  const t = cur();
  document.body.classList.toggle('has-track', !!t);
  if (!t) return;
  document.title = `${t.title} · وتر`;
  for (const el of document.querySelectorAll('.now-meta')) el.innerHTML = `${art(t)}<span class="tx"><b dir="auto">${esc(t.title)}</b><small dir="auto">${esc(t.artist || 'فنان غير معروف')}</small></span>`;
  $('#sheet-art').innerHTML = art(t, 'big');
  for (const b of document.querySelectorAll('[data-act=like-cur]')) { b.classList.toggle('on', !!t.liked); b.setAttribute('aria-pressed', !!t.liked); }
  paintState();
}
function paintState() {
  const on = !media.paused;
  document.body.classList.toggle('playing', on); shell?.postMessage('playing|' + (on ? 1 : 0));
  for (const b of document.querySelectorAll('[data-act=toggle]')) { b.innerHTML = ic(on ? 'pause' : 'play'); b.setAttribute('aria-label', on ? 'إيقاف مؤقت' : 'تشغيل'); }
  for (const b of document.querySelectorAll('[data-act=shuffle]')) b.classList.toggle('on', prefs.shuffle);
  for (const b of document.querySelectorAll('[data-act=repeat]')) { b.classList.toggle('on', prefs.repeat !== 'off'); b.dataset.one = prefs.repeat === 'one' ? '1' : ''; }
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
  requestAnimationFrame(on ? drawStrings : () => drawStrings());
}
let seeking = false;
const len = () => isFinite(media.duration) && media.duration ? media.duration : cur()?.duration || 0;
function paintTime() {
  const d = len(), c = media.currentTime;
  for (const e of document.querySelectorAll('.t-cur')) e.textContent = mmss(c);
  for (const e of document.querySelectorAll('.t-end')) e.textContent = mmss(d);
  if (!seeking) for (const e of document.querySelectorAll('.seek input')) { e.value = d ? c / d * 1000 : 0; e.setAttribute('aria-valuetext', `${mmss(c)} من ${mmss(d)}`); }
  if (media.paused || calm.matches) drawStrings();
  wantLyrics(); if (media.paused) lyPaint?.(c + (cur()?.lyOff || 0), true);
}
// شريط الوقت هو وتر: يهتز وين واصلة الأغنية
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function drawStrings(now = 0) {
  const css = getComputedStyle(document.documentElement), on = !media.paused;
  for (const c of document.querySelectorAll('.seek canvas')) {
    const w = c.clientWidth, h = c.clientHeight; if (!w) continue;
    const r = devicePixelRatio || 1; if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
    const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
    const p = +c.nextElementSibling.value / 1000 * w, amp = on && !calm.matches ? h * .3 : 0;
    const y = x => { const s = x < p ? Math.sin(Math.PI * x / Math.max(p, 1)) : 0; return h / 2 + s * amp * Math.sin(now / 38 + x / 26) * (.6 + .4 * Math.sin(now / 410)); };
    g.lineCap = 'round';
    g.strokeStyle = css.getPropertyValue('--line2'); g.lineWidth = 2; g.beginPath(); g.moveTo(p, h / 2); g.lineTo(w - 1, h / 2); g.stroke();
    g.strokeStyle = css.getPropertyValue('--acc'); g.lineWidth = 2.5; g.beginPath(); g.moveTo(1, h / 2);
    for (let x = 1; x <= p; x += 3) g.lineTo(x, y(x)); g.lineTo(p, h / 2); g.stroke();
    g.fillStyle = css.getPropertyValue('--acc'); g.beginPath(); g.arc(Math.min(Math.max(p, 5), w - 5), h / 2, 5, 0, 7); g.fill();
  }
  if (on && now && !calm.matches) requestAnimationFrame(drawStrings);
}

/* ================= الفيديو والكلمات ================= */
const MODES = { clip: 'فيديو كليب', lyrics: 'صوت وكلمات', audio: 'صوت فقط' };
function paintMode() {
  for (const m in MODES) document.body.classList.toggle('m-' + m, prefs.mode === m);
  $('.modes').innerHTML = Object.entries(MODES).map(([k, n]) => `<button class="chip${prefs.mode === k ? ' on' : ''}" data-act="mode" data-id="${k}" aria-pressed="${prefs.mode === k}">${n}</button>`).join('');
  placeTube(); wantLyrics();
}
// مشغّل يوتيوب يبقى بمكان واحد بالصفحة (نقله يعيد تحميله)، فنحطه فوق مكانه بالشاشة الكبيرة
function placeTube() {
  const el = $('#tube'), sh = $('#sheet'); if (!document.body.classList.contains('sheet')) { el.style.cssText = ''; return; }
  const r = $('#slot').getBoundingClientRect(), b = sh.getBoundingClientRect(); if (r.width) el.style.cssText = `left:${r.left - b.left}px;top:${r.top - b.top}px;width:${r.width}px;height:${r.height}px;right:auto;bottom:auto`;
}
new ResizeObserver(placeTube).observe($('#slot')); new ResizeObserver(placeTube).observe($('#sheet')); $('#sheet').addEventListener('scroll', placeTube);
let lyKey = '', lyFirst = null, lyPaint = null, lyRun = false;
const lyOpen = () => prefs.mode === 'lyrics' && document.body.classList.contains('sheet');
async function wantLyrics() {
  const t = cur(); if (!t || !lyOpen()) return;
  const k = keyOf(t), box = $('#lyrics'); if (k === lyKey) return lyLoop();
  if (!media.paused && !isFinite(media.duration)) return;
  lyKey = k; lyPaint = null; box.innerHTML = '<p class="wait">جاي أجيب الكلمات…</p>'; $('.tune').hidden = true;
  let d, bad; try { d = await getLyrics(t, { k, norm, lead, dur: isFinite(media.duration) ? media.duration : t.preview ? 0 : t.duration || 0 }); } catch { bad = true; }
  if (lyKey !== k) return;
  if (!d) { box.innerHTML = `<p class="wait">${bad ? 'الكلمات ما وصلت. تأكد من الإنترنت.' : 'ماكو كلمات لهاي الأغنية بعد.'}</p>`; if (bad) setTimeout(() => { if (lyKey === k) lyKey = ''; }, 5000); return; }
  box.innerHTML = `<div class="lines">${lyricsHTML(d)}</div>`; box.scrollTop = 0; $('.tune').hidden = !d.synced; paintTune();
  if (d.synced) { lyFirst = d.lines.find(l => l.x)?.t ?? null; lyPaint = painter(box, d); lyPaint(media.currentTime + (t.lyOff || 0), true); lyLoop(); }
}
function lyLoop() {
  if (lyRun) return; lyRun = true;
  const f = () => {
    if (!lyPaint || !lyOpen() || media.paused) { lyRun = false; return; }
    lyPaint(media.currentTime + (cur()?.lyOff || 0), calm.matches); if (!calm.matches) $('#lyrics').style.setProperty('--beat', (isDeck(media) ? fx.pulse() : beat(media, curUrl)).toFixed(3)); requestAnimationFrame(f);
  }; requestAnimationFrame(f);
}
const paintTune = () => { const o = cur()?.lyOff || 0; $('#tune').textContent = o ? `${o > 0 ? '+' : ''}${o.toFixed(1)}` : '0'; };

/* ================= مشابه ================= */
function similarLocal(t) {
  const g = src.knownGenre(t.genre) || norm(t.genre), a = lead(t.artist), tg = new Set((t.tags || []).map(norm));
  const mates = new Map();
  for (const p of playlists) if (p.trackIds.includes(t.id)) for (const id of p.trackIds) mates.set(id, (mates.get(id) || 0) + 1);
  return [...tracks.values()].filter(x => x.id !== t.id).map(x => {
    let s = 0;
    if (g && (src.knownGenre(x.genre) || norm(x.genre)) === g) s += 4;
    if (a && lead(x.artist) === a) s += 3;
    s += Math.min(mates.get(x.id) || 0, 2) * 2;
    for (const k of x.tags || []) if (tg.has(norm(k))) s += 1;
    return [s, x];
  }).filter(x => x[0] > 0).sort((p, q) => q[0] - p[0] || (q[1].plays || 0) - (p[1].plays || 0)).map(x => x[1]);
}

/* ================= ربط جهازين ================= */
const SILENT = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
const shows = /^(library|liked|downloads|need|pl\/)/; let freshT, pairCode = '';
const sync = createSync({
  tracks, medias: [audio, video, tube, ...fx.decks], vid: () => media === tube ? tube.src : '', media: () => media, cur, T, known, keyOf, norm, load, toast, fail,
  get playlists() { return playlists; }, set playlists(v) { playlists = v; }, get queue() { return queue; }, set queue(v) { queue = v; }, get pos() { return pos; }, set pos(v) { pos = v; },
  refresh() { clearTimeout(freshT); freshT = setTimeout(() => { sidebar(); if (shows.test(route) || route === 'home') go(true); else markRows(); paintPlayer(); }, 250); },
  renamed(map) { queue = queue.map(x => map.get(x) || x); }, gotFile(id) { urls.delete(id); keepStorage(); markRows(); softRefresh(); paintLink(); },
  // الجهاز الثاني دزلنا بلاي ليست وحدة بس: نخلي الرئيسية بسيطة أول مرة، وترجع من الإعدادات
  lean() { if (prefs.leaned) return; prefs.leaned = true; prefs.hide = [...new Set([...prefs.hide, 'auto', 'stars', 'tops', 'hits', 'charts', 'free', 'live'])]; savePrefs(); refresh(); },
  unlockAsk: () => modal(`<div class="ask"><h2>الجهاز الثاني جاي يشغّل</h2><p>اضغط حتى يبدي الصوت هنا وياه.</p><div class="acts">${btn('unlock', 'play', 'ابدأ السماع سوا', '', 'pri')}</div></div>`), paint: () => paintLink(),
});
// الآيفون ما يسمح بالصوت إلا بعد ضغطة، فنستغل ضغطة الزر
function unlockSound() {
  for (const m of [audio, video]) if (m.paused) { const bare = !m.getAttribute('src'); if (bare && m === video) continue; if (bare) m.src = SILENT; m.muted = true; sync.hush(); m.play().then(() => { m.pause(); }).catch(() => {}).finally(() => { m.muted = false; if (bare && m.src.startsWith('data:')) m.removeAttribute('src'); }); }
}
function paintLink() {
  document.body.classList.toggle('together', sync.on); for (const b of document.querySelectorAll('[data-act=tg]')) { b.classList.toggle('on', sync.on); b.setAttribute('aria-pressed', sync.on); }
  const box = $('#linkbox'); if (box && !box.contains(document.activeElement?.closest?.('form'))) box.innerHTML = linkHTML();
}
const onlyHTML = () => { const p = playlists.find(x => x.id === sync.S.only); return `<section class="set"><h2>شنو ينتقل من هذا الجهاز؟</h2><p>${p ? `بس «<bdi>${esc(p.name)}</bdi>»، ${songs(p.trackIds.length)}. باقي المكتبة تبقى هنا.` : 'كل المكتبة.'} اختار قبل ما تربط.</p><div class="acts">${btn('link-pick', 'list', 'غيّر')}</div></section>`; };
function linkHTML() {
  if (!sync.linked) return `<section class="set"><h2>هذا الجهاز الأول</h2><p>سوي رمز هنا، واكتبه بالجهاز الثاني.</p><div class="acts">${btn('link-make', 'duo', 'سوي رمز ربط', '', 'pri')}</div></section>${playlists.length ? onlyHTML() : ''}
    <section class="set"><h2>عندك رمز من الجهاز الأول؟</h2><form class="join" id="join"><input name="code" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" placeholder="ABCDE-FGHJK" aria-label="رمز الربط" required><button class="btn pri">اربط</button></form></section>`;
  const on = sync.state === 'ready', g = sync.getting, n = sync.left;
  return `${pairCode && !on ? `<section class="set"><h2>اكتب هذا الرمز بالجهاز الثاني</h2><p class="code" dir="ltr">${showCode(pairCode)}</p><p>افتح وتر بالجهاز الثاني، «الإعدادات»، وبعدها «ربط جهازين». لا تنطي الرمز لأحد ما تريده يشوف مكتبتك.</p></section>` : ''}
    <section class="set"><h2><i class="dot${on ? ' on' : ''}"></i> ${on ? 'مربوط بالجهاز الثاني' : sync.state === 'denied' ? 'الرمز ما تطابق' : 'ينتظر الجهاز الثاني'}</h2><p>${on ? 'اللايكات والبلاي ليستات والأغاني تتحدث على الجهازين مباشرة.' : 'افتح وتر على الجهاز الثاني والإنترنت شغال. اللي تسويه هسه ينحفظ، وينتقل أول ما يتصلون.'}</p></section>
    <section class="set"><h2>نسمع سوا</h2><p>نفس الأغنية بنفس اللحظة على الجهازين، وتتحكم من أي واحد منهم.</p><div class="acts">${btn('tg', 'play', sync.on ? 'وقف السماع سوا' : 'ابدأ السماع سوا', '', sync.on ? '' : 'pri')}</div>
      ${sync.on ? `<p>إذا تسمع فرق بسيط، مثلاً ويه سماعة بلوتوث، عدّل هذا الجهاز:</p><div class="chips"><button class="chip" data-act="lag" data-id="-50">أخّره شوية</button><span class="lagv" dir="ltr">${sync.S.lag} ms</span><button class="chip" data-act="lag" data-id="50">قدّمه شوية</button></div>` : ''}</section>
    <section class="set"><h2>ملفات الأغاني</h2><div class="chips"><button class="chip${sync.S.files ? ' on' : ''}" data-act="link-files">انقل ملفات الأغاني إلى هذا الجهاز</button></div>${on ? `<p>${g ? `جاي تنتقل «${esc(T(g.id)?.title || '')}» ${Math.round(g.p * 100)}%${n > 1 ? `، وباقي ${songs(n)}` : ''}` : n && !sync.S.files ? `${songs(n)} موجودة بالجهاز الثاني بس` : 'كل الملفات موجودة على هذا الجهاز.'}</p>` : ''}</section>
    ${playlists.length ? onlyHTML() : ''}<section class="set"><h2>فك الربط</h2><p>مكتبتك تبقى على الجهازين، بس ما تتحدث سوا بعد.</p><div class="acts">${btn('link-off', 'close', 'فك الربط')}</div></section>`;
}

/* ================= تحميل ================= */
const loading = new Map();
// بالتلفون نحمّل MP3 خفيف (أول شي 320) بدل الأصل اللي يوصل 70 ميگا، إلا إذا اخترت أعلى جودة بنفسك
const quality = () => prefs.qSet || shell || !matchMedia('(pointer:coarse)').matches ? prefs.quality : 'small';
const seen = () => new Promise(r => { if (!document.hidden) return r(); const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); });
// إذا انقفلت الشاشة والتحميل انقطع، يعيد وحده لما ترجع
async function fetchAgain(url, prog, size) {
  for (let n = 0; ; n++) { let left = document.hidden; const f = () => { left = true; }; document.addEventListener('visibilitychange', f); try { return await src.fetchBlob(url, prog, size); } catch (e) { if (!left || n > 2) throw e; await seen(); prog(0); await new Promise(r => setTimeout(r, 800)); } finally { document.removeEventListener('visibilitychange', f); } }
}
async function download(id, many) {
  const t = T(id);
  if (!t || loading.has(id)) return;
  if (!t.download) return toast('صاحب هاي الأغنية ما سامح بتحميلها. تگدر تسمعها أونلاين.');
  loading.set(id, 0); markRows(); if (!many) toast(`جاي تتحمل «${t.title}»، خلي وتر مفتوح`);
  try {
    const small = quality() === 'small', url = small ? t.downloadSmall || t.download : t.download;
    const prog = p => { loading.set(id, p); for (const e of document.querySelectorAll(`[data-row="${CSS.escape(id)}"] .dl`)) { e.style.setProperty('--p', p); e.dataset.p = Math.round(p * 100) + '%'; } };
    let blob;
    try { blob = await fetchAgain(url, prog, small ? t.bytesSmall : t.bytes); }
    catch (e) { if (!t.downloadSmall || t.downloadSmall === url) throw e; blob = await fetchAgain(t.downloadSmall, prog, t.bytesSmall); }
    let pic = t.art;
    if (!pic && (t.artFetch || t.source === 'audius' && t.artUrl)) pic = await src.fetchBlob(t.artFetch || t.artUrl).catch(() => null);
    const m = blob.type.match(/flac|wav|ogg|mp4|mpeg|webm/)?.[0];
    const rec = { ...t, ...tracks.get(id), art: pic || undefined, hasFile: true, loud: undefined, size: blob.size, addedAt: tracks.get(id)?.addedAt || Date.now(), format: m === 'mpeg' ? 'MP3' : m ? m.toUpperCase() : t.format };
    await db.write([{ store: 'files', put: { id, blob } }, { store: 'tracks', put: rec }]);
    tracks.set(id, rec); keepStorage(); toast(`تحمّلت «${t.title}» وتشتغل بدون إنترنت`);
  } catch (e) { fail(e); }
  loading.delete(id); markRows(); softRefresh();
}
async function downloadMany(ids) {
  const list = ids.filter(id => { const t = T(id); return t && !t.hasFile && t.download; });
  if (!list.length) return toast('ماكو أغاني جديدة مسموح تحميلها بهاي القائمة');
  toast(`جاي أحمّل ${songs(list.length)}`);
  for (const id of list) await download(id, true);
}
let asked = false;
async function keepStorage() { if (!asked) { asked = true; try { await navigator.storage?.persist?.(); } catch { /* اختياري */ } } }

/* ================= إضافة ملفات من الجهاز ================= */
// أسماء الملفات بيها زوايد مثل (Official Video) و[HD]، ننظفها حتى تتطابق ويه أغاني وتر
const NOISE = /\s*[([](?:[^()[\]]*\b(?:official|video|audio|lyrics?|visuali[sz]er|hd|hq|4k|explicit|clean|remaster(?:ed)?|mv|m\/v|kbps|\d{3}k)\b[^()[\]]*|[\w-]{11})[)\]]|\s+(?:official (?:music )?(?:video|audio)|lyrics? video|with lyrics)\s*$/gi;
const FEAT = /\s*[([]?\b(?:feat|ft|featuring)\b\.?.*$/i;
const KINDS = /\b(remix|live|acoustic|instrumental|karaoke|slowed|sped)\b/i;   // نسخة ثانية من الأغنية، مو نفسها
const loose = t => norm(String(t.title || '').replace(NOISE, '').replace(FEAT, '').replace(/\s*[([].*$/, '') || t.title) + (String(t.title).match(/[([-].*/)?.[0].match(KINDS)?.[1].toLowerCase() || '') + '|' + lead(t.artist);
function tidy(g) {
  let title = String(g.title || '').replace(NOISE, '').trim() || g.title, artist = String(g.artist || '').replace(/\s*-\s*Topic$|VEVO$/i, '').trim();
  const p = title.split(/\s+[-–—]\s+/);
  if (p.length > 1 && (!artist || norm(p[0]).replace(/ /g, '') === norm(artist).replace(/ /g, ''))) { artist = p[0].trim(); title = p.slice(1).join(' - ').trim(); }
  return { ...g, title, artist };
}
async function addFiles(files, target) {
  const list = [...files].filter(f => isAudio(f) || isVideo(f));
  if (!list.length) return toast('اختار ملفات صوت أو فيديو (MP3, FLAC, M4A, WAV, MP4)');
  const wanted = new Map(), byTitle = new Map(), have = new Map(), put = (m, k, v) => m.has(k) ? m.get(k).push(v) : m.set(k, [v]);
  const exact = t => String(t.title || '').replace(NOISE, '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + '|' + lead(t.artist), near = (x, y, d = 2.5) => x > 0 && y > 0 && Math.abs(x - y) <= d;
  for (const t of tracks.values()) {
    const k = loose(t);
    if (t.hasFile && !['audius', 'jamendo', 'archive'].includes(t.source)) put(have, k, t);
    else if (t.hasFile || !t.stream || t.preview) { put(wanted, k, t); if (!t.hasFile) { const n = norm(t.title); byTitle.set(n, byTitle.has(n) ? null : t); } }
  }
  let added = 0, matched = 0, same = 0, done = 0;
  // القائمة الكبيرة تساعدنا نعرف الأغنية وغلافها واسمها الصحيح
  const cat = new Map(), catT = new Map(); if (!target) for (const t of await src.famous().catch(() => [])) { const k = loose(t), n = k.split('|')[0]; if (!cat.has(k)) cat.set(k, t); catT.set(n, catT.has(n) && lead(catT.get(n)?.artist) !== lead(t.artist) ? null : t); }
  const from = new Set([...tracks.values()].filter(t => t.hasFile && t.from).map(t => t.from)), say = () => { if (list.length > 3) toast(`جاي أضيف ${Math.min(list.length, ++done)} من ${list.length}`); }, left = new Set();
  for (const a of wanted.values()) for (const t of a) left.add(t);
  // نقرأ الأسماء أول، حتى النسخة المطابقة تماماً تاخذ مكانها قبل الريمكس واللايف، والملف الأكبر قبل الأصغر
  const jobs = [];
  for (const f of list) {
    const g = tidy(await readTags(f)), vid = isVideo(f) && !/^audio\//.test(f.type), back = loose({ title: g.artist, artist: g.title });
    let k = loose(g); if (!wanted.has(k) && !cat.has(k) && (wanted.has(back) || cat.has(back))) { k = back; [g.title, g.artist] = [g.artist, g.title]; }
    jobs.push({ f, g, vid, k, hit: target ? tracks.get(target) : (wanted.get(k) || []).some(t => exact(t) === exact(g)) });
  }
  jobs.sort((x, y) => !!y.hit - !!x.hit || y.f.size - x.f.size);
  const base = t => norm(String(t.title).replace(/\s+[-–—]\s.*$|\s*[([].*$/g, '')), latin = s => /[a-z]/i.test(s);
  for (const { f, g, vid, k: k0 } of jobs) {
    say(); let k = k0;
    try {
      const long = await duration(f, vid), mine = t => left.has(t), ex = exact(g), dup = a => a?.some(t => exact(t) === ex || near(t.duration, long, .3));
      if (!target && from.has(ex)) { same++; continue; }
      let hit = target ? tracks.get(target) : null;
      if (!hit && !dup(have.get(k)?.filter(t => exact(t) === ex))) {
        const c = (wanted.get(k) || []).filter(mine); hit = c.find(t => exact(t) === ex);
        if (!hit && dup(have.get(k))) { same++; continue; }
        hit ||= c.sort((x, y) => Math.abs(x.duration - long) - Math.abs(y.duration - long))[0];
        // نفس الفنان ونفس الطول، والاسم مكتوب بشكل ثاني (Radio Edit، أو عربي وإنگليزي)
        if (!hit && g.artist) { const r = [...left].filter(t => lead(t.artist) === lead(g.artist) && near(t.duration, long) && (base(t) === base(g) || latin(t.title) !== latin(g.title))); if (r.length === 1) hit = r[0]; }
        if (!hit && !g.artist) { const t = byTitle.get(norm(g.title)); if (t && mine(t)) hit = t; }
      } else if (!hit) { same++; continue; }
      const c = !hit && (cat.get(k) || !g.artist && catT.get(k.split('|')[0])) || null;
      if (c) { if (!g.artist) { g.title = c.title; g.artist = c.artist; } k = loose(c); if (have.get(k)?.some(t => exact(t) === exact(g))) { same++; continue; } }
      const id = hit?.id || 'my_' + db.uid();
      const t = {
        ...(hit || { id, source: 'local', title: g.title, artist: g.artist || '', album: g.album || c?.album || '', artUrl: c?.artUrl || '', addedAt: Date.now() }),
        from: ex, kind: vid ? 'video' : 'audio', hasFile: true, loud: undefined, size: f.size, format: (f.name.split('.').pop() || '').toUpperCase(),
        genre: hit?.genre || g.genre || c?.genre || '', tags: hit?.tags || [], art: g.art || hit?.art || undefined,
      };
      t.duration = long || hit?.duration || 0;
      const type = f.type || (vid ? 'video/mp4' : 'audio/mpeg');
      await db.write([{ store: 'files', put: { id, blob: new Blob([f], { type }) } }, { store: 'tracks', put: t }]);
      tracks.set(id, t); put(have, k, t); from.add(ex); if (hit) left.delete(hit); urls.delete(id); hit ? matched++ : added++;
    } catch (e) { fail(e); if (e?.name === 'QuotaExceededError') break; }
  }
  keepStorage();
  toast([added && `انضافت ${songs(added)}`, matched && `وانربطت ${songs(matched)} بمكتبتك`, same && `و${songs(same)} موجودة من قبل`].filter(Boolean).join('، ') || 'ما انضاف شي');
  refresh();
}
const canDir = 'webkitdirectory' in HTMLInputElement.prototype && matchMedia('(pointer:fine)').matches;
$('#dir').addEventListener('change', e => e.target.files.length && addFiles(e.target.files).catch(fail));
function pickFiles(target = '') { const f = $('#files'); f.dataset.target = target; f.multiple = !target; f.value = ''; f.click(); }

/* ================= استيراد ونسخ احتياطي ================= */
function csv(text) {
  const rows = [[]]; let v = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true;
    else if (c === ',') { rows.at(-1).push(v); v = ''; }
    else if (c === '\n') { rows.at(-1).push(v.replace(/\r$/, '')); v = ''; rows.push([]); }
    else v += c;
  }
  rows.at(-1).push(v); return rows.filter(r => r.length > 1);
}
function parseImport(name, text) {
  const out = { liked: [], playlists: [] };
  if (/\.csv$/i.test(name)) {
    const [h, ...rows] = csv(text.replace(/^\ufeff/, '')), at = re => h.findIndex(x => re.test(x));
    const a = at(/track name|^title|^name/i), b = at(/artist/i), c = at(/album name|^album$/i), d = at(/genre/i);
    if (a < 0) throw new Error('ما لگيت عمود اسم الأغنية بهذا الملف');
    const items = rows.map(r => ({ title: r[a], artist: r[b] || '', album: r[c] || '', genre: (r[d] || '').split(',')[0] }));
    const n = name.replace(/\.csv$/i, '').replace(/_/g, ' ');
    if (/^liked/i.test(n)) out.liked = items; else out.playlists.push({ name: n, items });
    return out;
  }
  const j = JSON.parse(text);
  if (j.app === 'watar') return { liked: j.liked || [], playlists: j.playlists || [], extra: j.tracks || [] };
  if (Array.isArray(j.tracks)) out.liked = j.tracks.map(t => ({ title: t.track, artist: t.artist, album: t.album }));
  if (Array.isArray(j.playlists)) out.playlists = j.playlists.map(p => ({ name: p.name, items: (p.items || []).filter(x => x.track).map(x => ({ title: x.track.trackName, artist: x.track.artistName, album: x.track.albumName })) }));
  if (!out.liked.length && !out.playlists.length) throw new Error('هذا الملف ما بيه أغاني أعرف أقراها');
  return out;
}
async function importLibrary(files) {
  const index = new Map([...tracks.values()].map(t => [keyOf(t), t]));
  const ops = new Map(), now = Date.now(); let n = 0, fresh = 0, pl = 0;
  const upsert = x => {
    if (!x.title) return null;
    const k = keyOf(x); let t = index.get(k);
    if (!t) {
      t = { id: 'want_' + db.uid() + n, source: 'import', kind: 'audio', title: x.title, artist: x.artist || '', album: x.album || '', genre: x.genre || '', tags: x.tags || [], duration: x.duration || 0, hasFile: false, addedAt: now, ord: n };
      for (const f of ['id', 'source', 'kind', 'stream', 'download', 'downloadSmall', 'artUrl', 'artFetch', 'license', 'page', 'format', 'bytes', 'bytesSmall', 'preview']) if (x[f] && (x.stream || ['format', 'artUrl', 'page'].includes(f))) t[f] = x[f];
      for (const f of ['yt', 'lyOff', 'plays', 'lastPlayed']) if (x[f]) t[f] = x[f];
      if (x.addedAt) t.addedAt = x.addedAt;
      index.set(k, t); fresh++;
    }
    n++; ops.set(t.id, t); return t;
  };
  for (const f of files) {
    const d = parseImport(f.name, await f.text());
    (d.extra || []).forEach(upsert);
    d.liked.forEach((x, i) => { const t = upsert(x); if (t && !t.liked) { t.liked = true; t.likedAt = now - i; } });
    for (const p of d.playlists) {
      const ids = [...new Set(p.items.map(upsert).filter(Boolean).map(t => t.id))];
      const old = playlists.find(q => q.name === p.name);
      if (old) old.trackIds = [...new Set([...old.trackIds, ...ids])];
      else playlists.push({ id: 'p_' + db.uid() + pl, name: p.name, by: p.by || '', trackIds: ids, createdAt: now - pl });
      pl++;
    }
  }
  await db.write([...[...ops.values()].map(put => ({ store: 'tracks', put })), ...playlists.map(put => ({ store: 'playlists', put }))]);
  for (const t of ops.values()) tracks.set(t.id, t);
  toast(`تم: ${songs(fresh)} جديدة و${pl} بلاي ليست`); refresh();
}
// نسخة احتياطية يومية بالحاسوب، بمجلد «المستندات\Watar»
let backT = 0, backups = [];
function backup(now) {
  if (!shell || !tracks.size) return; clearTimeout(backT);
  backT = setTimeout(() => shell.postMessage('backup|' + JSON.stringify(libraryData())), now ? 0 : 20000);
}
function onBackups(v) {
  backups = JSON.parse(v); if (route === 'settings') go(true);
  if (!tracks.size && backups.length) toast(`عندك نسخة محفوظة من مكتبتك (${backups[0]})`, ['رجّعها', 'restore', backups[0]]);
}
function exportLibrary() { saveAs(new Blob([JSON.stringify(libraryData())], { type: 'application/json' }), 'watar-library.json'); }
function libraryData() {
  const slim = t => { const { art: _a, hasFile: _h, size: _s, ...r } = t; return r; };
  const data = { app: 'watar', version: 1, liked: liked().map(slim), tracks: lib().map(slim), playlists: playlists.map(p => ({ name: p.name, by: p.by, items: p.trackIds.map(id => tracks.get(id)).filter(Boolean).map(slim) })) };
  return data;
}
function saveAs(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

/* ================= قوالب ================= */
let ordering = '';
async function saveOrder(ul) {
  const p = playlists.find(x => x.id === ordering), L = lists.get(ul.dataset.list); if (!p || !L) return;
  const now = [...ul.children].map(x => x.dataset.row), rest = L.ids.slice(L.shown); L.ids = [...now, ...rest];
  const gone = p.trackIds.filter(x => !L.ids.includes(x)); p.trackIds = [...L.ids, ...gone]; [...ul.children].forEach((x, i) => { const n = $('.no', x); if (n) n.textContent = i + 1; });
  await db.put('playlists', p); sidebar();
}
document.addEventListener('pointerdown', e => {
  const g = e.target.closest?.('[data-grip]'); if (!g || e.button) return; e.preventDefault();
  const li = g.closest('.row'), ul = li.parentElement; li.classList.add('drag'); g.setPointerCapture(e.pointerId); let y = e.clientY, raf = 0, moved = false;
  const place = () => { for (const o of ul.children) { if (o === li) continue; const b = o.getBoundingClientRect(); if (y > b.top && y < b.bottom) { const down = li.compareDocumentPosition(o) & 4; if (down ? y > b.top + b.height / 2 : y < b.top + b.height / 2) { for (let n; (n = down ? li.nextElementSibling : li.previousElementSibling);) { down ? li.before(n) : li.after(n); if (n === o) break; } moved = true; } break; } } };
  const edge = () => { const v = y < 90 ? -9 : y > innerHeight - 190 ? 9 : 0; if (v) { (document.scrollingElement.scrollHeight > innerHeight ? window : $('main')).scrollBy(0, v); place(); } raf = requestAnimationFrame(edge); }; raf = requestAnimationFrame(edge);
  const move = ev => { y = ev.clientY; place(); }, end = () => { cancelAnimationFrame(raf); li.classList.remove('drag'); g.removeEventListener('pointermove', move); if (moved) saveOrder(ul).catch(fail); };
  g.addEventListener('pointermove', move); g.addEventListener('lostpointercapture', end, { once: true });
});
document.addEventListener('keydown', e => {
  const g = e.target.closest?.('[data-grip]'); if (!g || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation();
  const li = g.closest('.row'), o = e.key === 'ArrowUp' ? li.previousElementSibling : li.nextElementSibling; if (!o) return; e.key === 'ArrowUp' ? li.after(o) : li.before(o); saveOrder(li.parentElement).catch(fail);
}, true);
function rowHTML(t, i, ctx) {
  const dl = loading.has(t.id), miss = !t.hasFile && !t.stream;
  const state = dl ? `<span class="dl" style="--p:${loading.get(t.id)}" title="جاي يتحمّل"></span>`
    : t.hasFile ? `<span class="ok" title="محفوظة بالجهاز">${ic('check')}</span>`
    : t.download ? `<button class="ib" data-act="download" data-id="${esc(t.id)}" aria-label="تحميل ${esc(t.title)}" title="تحميل${t.format ? ' · ' + esc(t.format) : ''}">${ic('down')}</button>`
    : `<button class="ib nodl" data-act="nodl" data-id="${esc(t.id)}" aria-label="تحميل ${esc(t.title)}" title="ليش ما تتحمل؟">${ic('down')}</button>`;
  return `<li class="row${miss && !navigator.onLine ? ' miss' : ''}" data-row="${esc(t.id)}">
    <button class="hit" data-act="play" data-id="${esc(t.id)}" aria-label="تشغيل ${esc(t.title)}"><span class="no">${i + 1}</span>${art(t)}
      <span class="tx"><b dir="auto">${esc(t.title)}</b><small dir="auto">${esc(t.artist || 'فنان غير معروف')}</small></span></button>
    <span class="al" dir="auto">${esc(t.album || t.genre || '')}</span>
    ${t.kind === 'video' ? `<span class="tag">فيديو</span>` : t.format && (t.hasFile || t.download) ? `<span class="tag">${esc(t.format)}</span>` : '<span class="tag none"></span>'}
    <button class="ib like${t.liked ? ' on' : ''}" data-act="like" data-id="${esc(t.id)}" aria-pressed="${!!t.liked}" aria-label="لايك">${ic('heart')}</button>
    ${state}<span class="du">${t.duration && !(t.preview && !t.hasFile) ? mmss(t.duration) : ''}</span>
    ${ctx && ctx === 'pl:' + ordering ? `<button class="ib grip" data-grip aria-label="غيّر مكان ${esc(t.title)}. استخدم سهم فوق وجوه">${ic('grip')}</button></li>` : `<button class="ib" data-act="menu" data-id="${esc(t.id)}" data-ctx="${esc(ctx || '')}" aria-label="خيارات ${esc(t.title)}">${ic('more')}</button></li>`}`;
}
let listNo = 0; const lists = new Map();
function listHTML(items, ctx) {
  const key = 'L' + ++listNo; lists.set(key, { ids: items.map(t => t.id), shown: 0, ctx });
  return `<ul class="rows" data-list="${key}"></ul>`;
}
const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { const ul = e.target.previousElementSibling; e.target.remove(); if (ul) fill(ul); } }, { rootMargin: '600px' });
function fill(ul) {
  const L = lists.get(ul.dataset.list); if (!L) return;
  const part = L.ids.slice(L.shown, L.shown + 80);
  ul.insertAdjacentHTML('beforeend', part.map((id, i) => T(id) ? rowHTML(T(id), L.shown + i, L.ctx) : '').join(''));
  L.shown += part.length; markCurrent();
  if (L.shown < L.ids.length) { const s = document.createElement('div'); s.className = 'more-sentinel'; ul.after(s); io.observe(s); }
}
function markCurrent() { const id = cur()?.id; for (const r of document.querySelectorAll('.row')) r.classList.toggle('cur', r.dataset.row === id); }
function markRows() {
  for (const r of document.querySelectorAll('.row')) {
    const t = T(r.dataset.row), ul = r.closest('[data-list]'); if (!t || !ul) continue;
    r.outerHTML = rowHTML(t, +$('.no', r).textContent - 1, lists.get(ul.dataset.list)?.ctx);
  }
  markCurrent();
}
const head = (title, sub, ids, extra = '', pic = '') => `<header class="head">${pic}<div><h1 dir="auto">${esc(title)}</h1><p dir="auto">${sub}</p>
  <div class="acts">${ids ? `<button class="btn pri" data-act="play-all">${ic('play')} تشغيل</button><button class="btn" data-act="shuffle-all">${ic('shuffle')} عشوائي</button>` : ''}${extra}</div></div></header>`;
const empty = (t, s, btn = '') => `<div class="empty"><b>${t}</b><p>${s}</p>${btn}</div>`;
const btn = (act, icon, label, id = '', cls = '') => `<button class="btn ${cls}" data-act="${act}" data-id="${esc(id)}">${ic(icon)} ${label}</button>`;
const tile = (href, pic, name, sub) => `<a class="tile" href="${href}">${pic}<b dir="auto">${esc(name)}</b><small dir="auto">${esc(sub)}</small></a>`;
const plPic = p => { const four = p.trackIds.map(T).filter(t => t && cover(t)).slice(0, 4); return four.length === 4 ? `<span class="quad">${four.map(t => art(t)).join('')}</span>` : art(four[0] || { title: p.name, artist: p.id }, 'sq'); };

/* ================= مقترحات الرئيسية ================= */
const SHELVES = [
  { name: 'أشهر أغاني البوب', get: () => src.starHits('pop') }, { name: 'أشهر الأغاني العربية', get: () => src.starHits('arabic') },
  { name: 'أشهر أغاني الراب', get: () => src.starHits('rap') }, { name: 'أشهر أغاني الكانتري', get: () => src.starHits('country') },
];
const LIVE = { name: 'مشاهير تتحمل أغانيهم (حفلات)', get: async () => (await src.freeSongs()).filter(t => t.fk === 'stars') };
const FREE = { name: 'تتحمل كاملة وتشتغل بدون إنترنت', get: async () => (await src.freeSongs()).filter(t => t.fk === 'pop') };
const topShelf = id => ({ name: 'أفضل 100 ' + src.TOPS.find(x => x.id === id).name, top: id });
const topChips = on => `<nav class="chips tops" aria-label="أفضل 100 حسب النوع">${src.TOPS.map(t => `<a class="chip${t.id === on ? ' on' : ''}" href="#top/${t.id}"${t.id === on ? ' aria-current="page"' : ''}>${t.name}</a>`).join('')}</nav>`;
let shelfCache = null; const shelfKey = mine => 'v11:' + mine.join();
// إذا عندك ملف نفس الأغنية، نشغّل ملفك الكامل بدل المقطع
function preferMine(items) {
  const own = new Map([...tracks.values()].filter(t => t.hasFile).map(t => [loose(t), t])), seen = new Set(); if (!own.size) return items;
  return items.map(t => own.get(loose(t)) || t).filter(t => !t.hasFile || !seen.has(t.id) && seen.add(t.id));
}
function taste() {
  const n = {};
  for (const t of tracks.values()) { const g = src.knownGenre(t.genre); if (g) n[g] = (n[g] || 0) + (t.liked ? 3 : 1) + (t.plays || 0); }
  return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
}
// كل قسم يظهر أول ما يوصل، وآخر مقترحات تنحفظ حتى تطلع فوراً المرة الجاية
async function loadShelves(mine, onShelf) {
  const want = [...SHELVES, ...Object.keys(src.CHARTS).map(c => ({ name: src.CHARTS[c], chart: c })), ...['pop', 'rap', 'country', 'arabic', 'rnb', 'dance', 'rock', 'kpop', 'latin'].map(topShelf), LIVE, FREE], seen = new Set(), got = [];
  await Promise.allSettled(want.map(async (s, i) => {
    if (s.chart || s.top) { const items = s.top ? await src.topSongs(s.top, 50) : (await src.chart(s.chart)).items.slice(0, 50); got[i] = { ...s, items }; onShelf?.(got[i], i); return; }
    const r = await (s.get ? s.get() : src.trending(s.g, 30));
    const items = shuffled(r.filter(t => !seen.has(t.id) && (t.preview || !t.stream || t.duration > 60 && t.duration < 900))).slice(0, 50);
    if (items.length < 3) return;
    items.forEach(t => seen.add(t.id)); got[i] = { name: s.name, items }; onShelf?.(got[i], i);
  }));
  const list = got.filter(Boolean); if (!list.length) throw new Error('ما وصلت مقترحات');
  shelfCache = { key: shelfKey(mine), at: Date.now(), list };
  try { localStorage.setItem('watar-shelves', JSON.stringify(shelfCache)); } catch {}
}
const cardHTML = (t, i, rank) => `<div class="card"><button data-act="play" data-id="${esc(t.id)}" aria-label="تشغيل ${esc(t.title)}">${art(t, 'sq')}<span class="cp">${ic('play')}</span><b dir="auto">${rank ? `<bdi class="rk">${i + 1}.</bdi> ` : ''}${esc(t.title)}</b><small dir="auto">${esc(t.artist)}</small></button><button class="ib" data-act="menu" data-id="${esc(t.id)}" aria-label="خيارات ${esc(t.title)}">${ic('more')}</button></div>`;
function shelfHTML(s) {
  const ranked = s.chart || s.top, items = ranked ? preferMine(s.items) : s.items, key = 'L' + ++listNo; known(items); lists.set(key, { ids: items.map(t => t.id), shown: 0 });
  return `<h2>${esc(s.name)}${ranked ? ` <a class="all" href="#${s.top ? 'top/' + s.top : 'chart/' + s.chart}">${s.top ? 'شوف الـ100' : 'أول 50'}</a>` : ''}</h2><div class="shelf" data-list="${key}">${items.map((t, i) => cardHTML(T(t.id), i, ranked)).join('')}</div>`;
}
// المغنين: المفضلين عندك من مكتبتك أول، وبعدهم المشاهير
const starHTML = (name, pic, label) => `<a class="star" href="#artist/${encodeURIComponent(name)}"><span class="art"><i>${esc(name[0])}</i>${pic ? `<img src="${esc(pic)}" alt="" loading="lazy">` : ''}</span><b dir="auto">${esc(label || name)}</b></a>`;
async function fillStars() {
  const box = $('#stars'), by = new Map(); if (!box) return;
  for (const t of tracks.values()) { const n = String(t.artist || '').split(/,|;/)[0].trim(), k = norm(n); if (!k) continue; const e = by.get(k) || { n, c: 0, pic: '' }; e.c += t.liked ? 2 : 1; e.pic ||= t.artUrl; by.set(k, e); }
  const fav = [...by.entries()].filter(e => e[1].c >= 6).sort((a, b) => b[1].c - a[1].c).slice(0, 15), all = await src.stars().catch(() => []);
  const pic = k => all.find(x => norm(x.n) === k)?.hits[0][4].replace('100x100bb', '300x300bb');
  const row = a => `<div class="stars">${a.join('')}</div>`;
  const big = g => all.filter(x => x.g === g).map(x => starHTML(x.n, x.hits[0][4].replace('100x100bb', '300x300bb'), x.ar));
  box.innerHTML = (fav.length ? `<h2>مغنينك المفضلين</h2>${row(fav.map(([k, e]) => starHTML(e.n, e.pic || pic(k))))}` : '') + (all.length ? `<h2>مغنين مشاهير</h2>${row([...big('pop'), ...big('rap'), ...big('country')])}<h2>مغنين عرب</h2>${row(big('arabic'))}` : '');
}
const shelfOn = s => shown(s.chart || s.top ? 'charts' : s.name === LIVE.name || s.name === FREE.name ? 'free' : 'hits');
async function fillShelves() {
  const no = viewNo, box = $('#sug'), mine = taste(), here = () => no === viewNo && box?.isConnected;
  if (!box) return;
  const fail = (h, p) => { if (here()) box.innerHTML = empty(h, p, btn('retry-sug', 'repeat', 'جرب مرة ثانية')); };
  if (!navigator.onLine) return fail('المقترحات تحتاج إنترنت', 'أغانيك المحمّلة تشتغل عادي.');
  if (!shelfCache) try { shelfCache = JSON.parse(localStorage.getItem('watar-shelves')); } catch {}
  if (shelfCache?.key === shelfKey(mine) && shelfCache.list?.length) {
    box.innerHTML = shelfCache.list.filter(shelfOn).map(shelfHTML).join('');
    if (Date.now() - shelfCache.at > 18e5) loadShelves(mine).catch(() => {});
    return;
  }
  try {
    await loadShelves(mine, (s, i) => {
      if (!here() || !shelfOn(s)) return;
      const el = document.createElement('div'); el.dataset.i = i; el.innerHTML = shelfHTML(s);
      const next = [...box.querySelectorAll('[data-i]')].find(x => +x.dataset.i > i) || $('.wait', box);
      box.querySelector(':scope>h2')?.remove(); box.insertBefore(el, next);
    });
    if (here()) $('.wait', box)?.remove();
  } catch { fail('المقترحات ما وصلت', 'المصدر ما رد هسه.'); }
}

/* ================= الصفحات ================= */
const view = $('#view'); let route = '', viewNo = 0, searchQ = '', searchTab = 'songs';
function setView(html) { view.innerHTML = html; for (const ul of view.querySelectorAll('[data-list]')) fill(ul); }
const pageIds = () => lists.get($('[data-list]', view)?.dataset.list)?.ids || [];

const AUTO = {
  most: { name: 'أكثر شي سمعته', icon: 'heart', hint: 'اسمع أغاني من مكتبتك وتترتب هنا وحدها.', get: () => [...tracks.values()].filter(t => t.plays > 1).sort((a, b) => b.plays - a.plays || b.lastPlayed - a.lastPlayed).slice(0, 100) },
  fresh: { name: 'انضافت جديد', icon: 'plus', hint: 'أي أغنية تضيفها تطلع هنا.', get: () => lib().slice(0, 100) },
  old: { name: 'ما سمعتها من زمان', icon: 'repeat', hint: 'الأغاني اللي يمر عليها شهر بدون ما تسمعها تطلع هنا.', get: () => [...tracks.values()].filter(t => (t.lastPlayed || t.addedAt || 0) < Date.now() - 2592e6).sort((a, b) => (b.liked ? 1 : 0) - (a.liked ? 1 : 0) || (a.lastPlayed || 0) - (b.lastPlayed || 0)).slice(0, 100) },
};
const autoTiles = () => `<nav class="chips">${Object.entries(AUTO).map(([k, L]) => `<a class="chip" href="#auto/${k}">${L.name}</a>`).join('')}</nav>`;
// أقسام الرئيسية اللي تگدر تخفيها من الإعدادات
const HOME = { quick: 'الاختصارات', recent: 'سمعتها قبل شوية', auto: 'القوائم التلقائية', stars: 'المغنين', tops: 'أفضل 100 حسب النوع', hits: 'أشهر الأغاني', charts: 'الرائجة وأفضل 100', free: 'اللي تتحمل', live: 'ألبومات تتحمل', pls: 'بلاي ليستاتك' };
const shown = k => !prefs.hide.includes(k);
const famKinds = new Set(); let famFull = false;
const EQS = { flat: { n: 'عادي', v: { bass: 0, mid: 0, treble: 0 } }, bass: { n: 'باص قوي', v: { bass: 7, mid: 0, treble: 1 } }, voice: { n: 'صوت المغني أوضح', v: { bass: -2, mid: 4, treble: 2 } }, soft: { n: 'هادئ', v: { bass: 2, mid: -1, treble: -4 } } };
const soundHTML = () => !fx.fxOn ? '' : `<section class="set"><h2>صوت ملفاتك</h2><p>تشتغل على الأغاني المحمّلة وملفاتك بهذا الجهاز، مو على أغاني يوتيوب.</p>
  <div class="chips"><button class="chip${prefs.even ? ' on' : ''}" data-act="even" aria-pressed="${prefs.even}">وحّد مستوى الصوت بين الأغاني</button></div>
  <h3>دمج نهاية الأغنية ببداية اللي بعدها</h3><div class="chips">${[[0, 'بدون'], [3, '3 ثواني'], [6, '6 ثواني'], [10, '10 ثواني']].map(([n, t]) => `<button class="chip${prefs.xfade === n ? ' on' : ''}" data-act="xfade" data-id="${n}">${t}</button>`).join('')}</div>
  <h3>معادل الصوت</h3><div class="chips">${Object.entries(EQS).map(([k, e]) => `<button class="chip${['bass', 'mid', 'treble'].every(x => prefs.eq[x] === e.v[x]) ? ' on' : ''}" data-act="eq-set" data-id="${k}">${e.n}</button>`).join('')}</div>
  <div class="eq">${[['bass', 'الباص'], ['mid', 'الوسط'], ['treble', 'الحدة']].map(([k, n]) => `<label><span>${n}</span><input type="range" min="-10" max="10" step="1" value="${prefs.eq[k]}" data-eq="${k}"></label>`).join('')}</div></section>`;
const pages = {
  link() { setView(`<h1>ربط جهازين</h1><p class="lead">مكتبة وحدة للحاسوب والتلفون، بدون إيميل ولا كلمة سر.</p><div id="linkbox">${linkHTML()}</div>`); },
  async chart(c) {
    if (!src.CHARTS[c]) return go('home');
    const no = viewNo; setView(`<h1>${src.CHARTS[c]}</h1><p class="wait">جاي أجيب الترتيب…</p>`);
    try {
      const d = await src.chart(c); if (no !== viewNo) return; const a = known(preferMine(d.items)), day = new Date(d.updated).toLocaleDateString('ar-IQ', { day: 'numeric', month: 'long' });
      setView(head(src.CHARTS[c], `أكثر ${songs(a.length)} استماعاً على Apple Music · تحديث ${day}`, a.length, btn('save-list', 'plus', 'احفظها كبلاي ليست', src.CHARTS[c])) + listHTML(a));
    } catch { if (no === viewNo) setView(`<h1>${src.CHARTS[c]}</h1>` + empty('الترتيب ما وصل', 'تأكد من الإنترنت وجرب مرة ثانية.')); }
  },
  home() {
    const recent = [...tracks.values()].filter(t => t.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 8);
    const files = [...tracks.values()].filter(t => t.hasFile).length, h = new Date().getHours();
    setView(`<h1 class="hello">${h < 5 ? 'سهرة حلوة' : h < 12 ? 'صباح الخير' : h < 18 ? 'مساء النور' : 'مساء الخير'}</h1>
      ${tracks.size ? '' : empty('مكتبتك فارغة بعدها', 'ضيف أغاني من جهازك، أو استورد مكتبتك، أو دور على أغنية جديدة.', btn('add-files', 'plus', 'أضف ملفات', '', 'pri') + btn('import', 'file', 'استورد مكتبة'))}
      ${!shown('quick') ? '' : `<div class="quick">${shown('hits') ? `<a href="#famous"><span class="qi">${ic('spark')}</span><b>كل أغاني المشاهير</b><small>بوب وراب وعربي وأكثر</small></a>` : ''}<a href="#liked"><span class="qi">${ic('heart')}</span><b>الأغاني اللي عجبتني</b><small>${songs(liked().length)}</small></a>
      <a href="#downloads"><span class="qi">${ic('down')}</span><b>تشتغل بدون إنترنت</b><small>${songs(files)}</small></a>
      ${playlists.slice(0, 4).map(p => `<a href="#pl/${p.id}">${plPic(p)}<b dir="auto">${esc(p.name)}</b><small>${songs(p.trackIds.length)}</small></a>`).join('')}</div>`}
      ${shown('auto') && tracks.size ? autoTiles() : ''}${recent.length && shown('recent') ? `<h2>سمعتها قبل شوية</h2>${listHTML(recent)}` : ''}
      ${shown('stars') ? '<section id="stars" aria-label="مغنين"></section>' : ''}
      ${shown('tops') ? topChips() : ''}<section id="sug" aria-label="مقترحات"><h2>مقترحة إلك</h2><p class="wait">جاي أجيب أغاني…</p></section>${!shown('live') ? '' : `<section class="set"><h2>ألبومات تتحمل كاملة</h2><p>حفلات لمشاهير مثل John Mayer وJack Johnson، وFree Music Archive وMusopen. تسمعها بدون إنترنت وبالخلفية.</p><div class="acts"><button class="btn" data-act="go-live">${ic('down')} تصفح الألبومات</button></div></section>`}
      ${playlists.length && shown('pls') ? `<h2>بلاي ليستاتك</h2><div class="tiles">${playlists.map(p => tile('#pl/' + p.id, plPic(p), p.name, songs(p.trackIds.length))).join('')}</div>` : ''}`);
    if (shown('hits') || shown('charts') || shown('free')) fillShelves(); else $('#sug').remove(); fillStars();
  },
  search() {
    const FREE_TABS = { free: 'أغاني', live: 'حفلات وألبومات', albums: 'ألبومات الأرشيف', videos: 'فيديوهات' };
    setView(`<form class="sbox" role="search">${ic('search')}<input id="q" type="search" dir="auto" placeholder="شنو تريد تسمع؟" value="${esc(searchQ)}" aria-label="بحث" autocomplete="off" enterkeyhint="search"></form>
      <div class="chips">${[['songs', 'كل الأغاني'], ['free', 'تتحمل'], ['mine', 'مكتبتي']].map(([k, n]) => `<button class="chip${searchTab === k || k === 'free' && searchTab in FREE_TABS ? ' on' : ''}" data-act="stab" data-id="${k}">${n}</button>`).join('')}</div>${searchTab in FREE_TABS ? `<div class="chips sub">${Object.entries(FREE_TABS).map(([k, n]) => `<button class="chip${searchTab === k ? ' on' : ''}" data-act="stab" data-id="${k}"${k === 'free' ? ' data-sub="1"' : ''}>${n}</button>`).join('')}</div>` : ''}<div id="res"></div>`);
    runSearch(); if (!searchQ && matchMedia('(min-width:800px)').matches) $('#q').focus();
  },
  library() {
    const a = lib();
    setView(head('كل المكتبة', songs(a.length), a.length, btn('add-files', 'plus', 'أضف ملفات') + (canDir ? btn('add-dir', 'plus', 'أضف مجلد') : '') + btn('new-pl', 'list', 'بلاي ليست جديدة')) +
      `<nav class="chips"><a class="chip" href="#liked">اللايكات</a><a class="chip" href="#downloads">المحمّلة</a><a class="chip" href="#need">تحتاج ملف</a></nav>${autoTiles()}
      ${playlists.length ? `<div class="tiles">${playlists.map(p => tile('#pl/' + p.id, plPic(p), p.name, songs(p.trackIds.length))).join('')}</div>` : ''}
      ${a.length ? listHTML(a) : empty('ماكو أغاني بعد', 'أضف ملفات من جهازك أو دور على أغنية وحمّلها.', btn('add-files', 'plus', 'أضف ملفات', '', 'pri'))}`);
  },
  liked() {
    const a = liked(), n = a.filter(t => t.hasFile).length;
    setView(head('الأغاني اللي عجبتني', `${songs(a.length)}، منها ${n} محفوظة بالجهاز`, a.length, btn('add-files', 'plus', 'أضف ملفاتها') + (a.some(t => t.download && !t.hasFile) ? btn('dl-all', 'down', 'حمّل الكل') : ''), `<span class="art sq hrt">${ic('heart')}</span>`) +
      (a.length ? listHTML(a) : empty('ما عجبتك أغنية بعد؟', 'اضغط القلب يم أي أغنية وتلگاها هنا.')));
  },
  downloads() {
    const a = lib().filter(t => t.hasFile);
    setView(head('تشتغل بدون إنترنت', `${songs(a.length)} · ${mb(a.reduce((s, t) => s + (t.size || 0), 0))}`, a.length, btn('add-files', 'plus', 'أضف ملفات')) + (a.length ? listHTML(a) : empty('ماكو أغاني محفوظة بالجهاز', 'حمّل أغنية من البحث، أو أضف ملفات عندك.', btn('add-files', 'plus', 'أضف ملفات', '', 'pri'))));
  },
  need() {
    const a = lib().filter(t => !t.hasFile && !t.stream);
    setView(head('تحتاج ملف', `${songs(a.length)} نعرف اسمها بس ما عدنا صوتها. اختار ملفاتك مرة وحدة، والبرنامج يربط كل ملف بأغنيته من اسمه.`, 0, btn('add-files', 'plus', 'أضف ملفات', '', 'pri')) + (a.length ? listHTML(a) : empty('كل أغانيك جاهزة', 'ماكو أغنية ناقصها ملف.')));
  },
  pl(id) {
    const p = playlists.find(x => x.id === id); if (!p) return location.replace('#library');
    const a = p.trackIds.map(T).filter(Boolean);
    setView(head(p.name, songs(a.length) + (p.by ? ` · ${esc(p.by)}` : ''), a.length, (a.some(t => t.download && !t.hasFile) ? btn('dl-all', 'down', 'حمّل الكل') : '') + (a.length > 1 ? btn('order-pl', 'list', ordering === id ? 'خلصت الترتيب' : 'رتّبها', id, ordering === id ? 'pri' : '') : '') + btn('rename-pl', 'more', 'تغيير الاسم', id) + btn('del-pl', 'close', 'حذف', id), plPic(p)) +
      (ordering === id ? '<p>اسحب من الخطوط حتى تغيّر مكان الأغنية.</p>' : '') + (a.length ? listHTML(a, 'pl:' + id) : empty('هاي القائمة فارغة', 'من أي أغنية اضغط النقاط الثلاث، وبعدها «أضف لبلاي ليست».', `<a class="btn pri" href="#search">${ic('search')} دور على أغاني</a>`)));
  },
  auto(k) {
    const L = AUTO[k]; if (!L) return location.replace('#library'); const a = L.get();
    setView(head(L.name, songs(a.length), a.length, btn('save-list', 'plus', 'احفظها كبلاي ليست', L.name)) + (a.length ? listHTML(a) : empty('بعدها فارغة', L.hint)));
  },
  async famous() {
    const no = viewNo; if (!$('#fam')) setView('<h1>كل أغاني المشاهير</h1><p class="wait">جاي أجيب الأغاني…</p>');
    try {
      const [all, full] = await Promise.all([src.famous(), ready(keyOf)]); if (no !== viewNo) return;
      const ok = t => !!t.yt || full.has(t.id), pick = all.filter(t => (!famKinds.size || famKinds.has(t.fk)) && (!famFull || ok(t)));
      const a = known(preferMine(pick.map(t => [ok(t) ? 0 : 1, t.rank, Math.random(), t]).sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]).map(x => x[3]))), nFull = pick.filter(ok).length;
      const chip = (k, n, on) => `<button class="chip${on ? ' on' : ''}" data-act="fam-kind" data-id="${k}" aria-pressed="${on}">${n}</button>`;
      setView(head('كل أغاني المشاهير', `${songs(a.length)}، منها ${nFull} تشتغل كاملة مباشرة وتطلع أول`, a.length) + `<div class="chips" id="fam">${chip('all', 'الكل', !famKinds.size)}${Object.entries(src.FAMOUS).map(([k, n]) => chip(k, n, famKinds.has(k))).join('')}${chip('full', 'الكاملة بس', famFull)}</div><p>تگدر تختار أكثر من نوع سوا.</p>` + listHTML(a));
    } catch { if (no === viewNo) setView(empty('الأغاني ما وصلت', 'تأكد من الإنترنت وجرب مرة ثانية.')); }
  },
  async artist(name) {
    const no = viewNo, k = norm(name), st = (await src.stars().catch(() => [])).find(x => norm(x.n) === k), title = st?.ar || name; if (no !== viewNo) return;
    const own0 = known(src.channelSongs(st)), mine = lib().filter(t => norm(t.artist).includes(k)), got = known(mine).slice(0, 200);
    let albums = []; const shelf = (h, a) => a.length ? `<h2>${h} (${a.length})</h2><div class="tiles">${a.map(x => tile('#applealbum/' + x.id, art(x, 'sq'), x.title, `${x.year} · ${songs(x.n)}`)).join('')}</div>` : '';
    const page = (a, w = '') => setView(head(title, a.length ? `${songs(a.length)}${albums.length ? ` · ${albums.length} ألبوم وإصدار تحت` : ''}` : 'جاي أجيب الأغاني…', a.length, a.length ? btn('save-list', 'plus', 'احفظها كبلاي ليست', title) : '', a[0] ? art(a[0], 'sq') : '') + w + (a.length ? listHTML(a) : '') + (got.length ? `<h2>بمكتبتك</h2>${listHTML(got)}` : '') + shelf('ألبومات', albums.filter(x => x.n > 3)) + shelf('أغاني منفردة', albums.filter(x => x.n <= 3)));
    page(own0);
    try {
      const d = await src.artistAll(name, st?.id, n => norm(n).includes(k) || lead(n) === lead(name)); if (no !== viewNo) return; albums = d.albums;
      const rest = known(preferMine(d.songs)), have = new Set(own0.map(t => norm(t.title))), a = own0.concat(rest.filter(t => !have.has(norm(t.title)))); a.length ? page(a) : setView(empty('ما لگيت أغاني لهذا الفنان', 'جرب اسمه بالإنگليزي بالبحث.'));
    } catch { if (no === viewNo && !own0.length) page([], empty('الأغاني ما وصلت', 'تأكد من الإنترنت وجرب مرة ثانية.')); }
  },
  async top(id) {
    const t = src.TOPS.find(x => x.id === id) || src.TOPS[0], no = viewNo, name = 'أفضل 100 ' + t.name; setView(topChips(t.id) + `<h1>${name}</h1><p class="wait">جاي أجيب الأغاني…</p>`);
    $('.tops .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    try {
      const a = known(preferMine(await src.topSongs(t.id))); if (no !== viewNo) return;
      const x = $('.tops').scrollLeft; setView(topChips(t.id) + head(name, `${songs(a.length)} حسب ترتيب iTunes`, a.length, btn('save-list', 'plus', 'احفظها كبلاي ليست', name)) + listHTML(a)); $('.tops').scrollLeft = x;
    } catch { if (no === viewNo) setView(topChips(t.id) + `<h1>${name}</h1>` + empty('الأغاني ما وصلت', 'تأكد من الإنترنت وجرب مرة ثانية.')); }
  },
  async applealbum(id) {
    const no = viewNo; setView('<p class="wait">جاي أفتح الألبوم…</p>');
    const d = await src.appleAlbum(id).catch(() => null); if (no !== viewNo) return; if (!d) return setView(empty('الألبوم ما وصل', 'تأكد من الإنترنت وجرب مرة ثانية.'));
    const a = known(preferMine(d.tracks));
    setView(head(d.title, `<a href="#artist/${encodeURIComponent(d.artist)}">${esc(d.artist)}</a> · ${songs(a.length)}`, a.length, btn('save-list', 'plus', 'احفظها كبلاي ليست', d.title), a[0] ? art(a[0], 'sq') : '') + listHTML(a));
  },
  async album(id) {
    const no = viewNo; setView('<p class="wait">جاي أفتح الألبوم…</p>');
    const d = await src.albumTracks(id); if (no !== viewNo) return; known(d.tracks);
    setView(head(d.title, `${esc(d.artist)} · ${songs(d.tracks.length)} · <a href="https://archive.org/details/${encodeURIComponent(id)}" target="_blank" rel="noopener">المصدر والرخصة</a>`, d.tracks.length, btn('dl-all', 'down', 'حمّل الكل') + btn('save-list', 'plus', 'احفظها كبلاي ليست', d.title), art({ title: d.title, artUrl: `https://archive.org/services/img/${encodeURIComponent(id)}` }, 'sq')) + listHTML(d.tracks));
  },
  async similar(id) {
    const t = T(id), no = viewNo; if (!t) return location.replace('#home');
    const mine = similarLocal(t).slice(0, 25), g = src.knownGenre(t.genre);
    const page = net => setView(head('من نفس جو «' + t.title + '»', esc(t.artist), 0, '', art(t, 'sq')) +
      `<p class="hint">النوع:</p><div class="chips">${src.GENRE_LIST.map(x => `<button class="chip${x === g ? ' on' : ''}" data-act="set-genre" data-id="${esc(t.id)}" data-g="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      ${mine.length ? `<h2>من مكتبتك</h2>${listHTML(mine)}` : ''}<h2>أغاني جديدة</h2>${net}`);
    page('<p class="wait">جاي أدور…</p>');
    try { const a = known(await src.similarOnline(t)).filter(x => x.id !== id); if (no === viewNo) page(a.length ? listHTML(a) : empty('اختار نوع الأغنية من فوق', 'وراح تطلعلك أغاني من نفس النوع.')); }
    catch { if (no === viewNo) page(empty('المقترحات الجديدة تحتاج إنترنت', 'اللي من مكتبتك فوق.')); }
  },
  async settings() {
    const e = await navigator.storage?.estimate?.().catch(() => null) || {};
    setView(`<h1>الإعدادات</h1>${soundHTML()}${shell ? `<section class="set"><h2>النسخة الاحتياطية</h2><p>وتر يحفظ نسخة من مكتبتك وبلاي ليستاتك كل يوم بمجلد «المستندات»، بدون ملفات الأغاني. ${backups.length ? 'آخر نسخة: ' + esc(backups[0]) : 'بعدها ماكو نسخة.'}</p><div class="acts">${btn('backup-now', 'check', 'احفظ نسخة هسه')}${backups.length ? btn('restore', 'repeat', 'رجّع آخر نسخة', backups[0]) + btn('backup-dir', 'file', 'افتح المجلد') : ''}</div></section>` : ''}<section class="set"><h2>الصفحة الرئيسية</h2><p>اختار شنو يطلع بيها.</p><div class="chips">${Object.entries(HOME).map(([k, n]) => `<button class="chip${shown(k) ? ' on' : ''}" data-act="home-part" data-id="${k}" aria-pressed="${shown(k)}">${n}</button>`).join('')}</div></section><section class="set"><h2>الحاسوب والتلفون سوا</h2><p>${sync.state === 'ready' ? 'الجهازين مربوطين هسه.' : 'مكتبة وحدة على الجهازين، ونفس الأغنية بنفس اللحظة.'}</p><div class="acts"><a class="btn pri" href="#link">${ic('duo')} ربط جهازين</a></div></section><section class="set"><h2>جودة التحميل</h2><div class="chips"><button class="chip${quality() === 'best' ? ' on' : ''}" data-act="quality" data-id="best">أعلى جودة موجودة (FLAC إذا متوفر)</button><button class="chip${quality() === 'small' ? ' on' : ''}" data-act="quality" data-id="small">ملفات أصغر (MP3)</button></div></section>
      <section class="set"><h2>لما تخلص القائمة</h2><div class="chips"><button class="chip${prefs.autoplay ? ' on' : ''}" data-act="autoplay">كمّل بأغاني من نفس النوع</button></div></section>
      <section class="set"><h2>الأغاني الكاملة</h2><p>وتر يدور على الفيديو الرسمي ويشغّله من مشغّل يوتيوب. إذا ما لگاه، تگدر تلصق رابطه. وإذا عندك مفتاح YouTube Data API مجاني، حطه هنا ويلگي أغاني أكثر وحده. المفتاح يبقى على هذا الجهاز.</p><form class="join" id="ytkey"><input name="key" dir="ltr" autocomplete="off" spellcheck="false" value="${esc(prefs.ytKey)}" placeholder="مفتاح API (اختياري)" aria-label="مفتاح YouTube API"><button class="btn">احفظ</button></form></section>
      <section class="set"><h2>مكتبتك</h2><p>انقل لايكاتك وبلاي ليستاتك بين أجهزتك بملف واحد. يقرأ أيضاً ملفات البيانات اللي تطلبها من حسابك بسبوتيفاي (JSON) وملفات CSV.</p><div class="acts">${btn('import', 'file', 'استورد مكتبة')}${btn('export', 'down', 'نسخة احتياطية')}</div></section>
      <section class="set"><h2>المساحة</h2><p>مستخدم ${mb(e.usage || 0)}${e.quota ? ` من ${mb(e.quota)} متاحة للبرنامج` : ''}.</p></section>
      <section class="set"><h2>تثبيت البرنامج</h2><p>بالحاسبة وأندرويد: قائمة المتصفح، وبعدها «تثبيت». بالآيفون: زر المشاركة بسفاري، وبعدها «إضافة إلى الشاشة الرئيسية».</p></section>
      <section class="set"><h2>منين تجي الأغاني؟</h2><p>من مشغّل يوتيوب الرسمي وAudius وJamendo وInternet Archive، والكلمات من LRCLIB. زر التحميل يظهر بس لما صاحب العمل يسمح. أغانيك وملفاتك تبقى بجهازك وما تنرفع لأي مكان.</p></section>`);
  },
};
const freeKinds = new Set();   // فارغ = الكل
let sCtl;
async function runSearch() {
  const box = $('#res'); if (!box) return; sCtl?.abort(); const c = sCtl = new AbortController(), q = searchQ.trim();
  const show = h => { if (c.signal.aborted) return; box.innerHTML = h; for (const ul of box.querySelectorAll('[data-list]')) fill(ul); };
  if (!q && searchTab === 'live') { show(freeTop() + '<p class="wait">جاي أجيب الألبومات…</p>'); try { show(freeTop() + liveHTML(await src.searchLive('', { set: freeSet, signal: c.signal })) + freeSites); } catch (e) { if (e.name !== 'AbortError') show(freeTop() + empty('الألبومات ما وصلت', 'جرب مرة ثانية بعد شوية.')); } return; }
  if (!q && searchTab === 'free') {
    try {
      const all = await src.freeSongs(), on = k => freeKinds.has(k), pick = all.filter(t => !freeKinds.size || on(t.fk)), a = known(shuffled(pick));
      const chip = (k, n, act) => `<button class="chip${act ? ' on' : ''}" data-act="free-kind" data-id="${k}" aria-pressed="${act}">${n}</button>`;
      show(`<div class="chips">${chip('all', 'الكل', !freeKinds.size)}${Object.entries(src.FREE_KINDS).filter(([k]) => all.some(t => t.fk === k)).map(([k, n]) => chip(k, n, on(k))).join('')}</div><p>تگدر تختار أكثر من نوع سوا.</p><h2>${freeKinds.size ? [...freeKinds].map(k => src.FREE_KINDS[k]).join(' + ') : 'الكل'}: ${songs(a.length)} تتحمل كاملة</h2>${listHTML(a)}`);
    } catch { show(empty('القائمة ما وصلت', 'تأكد من الإنترنت وجرب مرة ثانية.')); }
    return;
  }
  if (!q) {
    show(`<h2>أفضل 100 حسب النوع</h2>${topChips()}<p class="wait">جاي أجيب الأغاني…</p>`);
    try { const a = known(preferMine(await src.topSongs('pop'))); show(`<h2>أفضل 100 حسب النوع</h2>${topChips()}<h2>بوب</h2>${listHTML(a)}`); } catch { show(`<h2>أفضل 100 حسب النوع</h2>${topChips()}`); }
    return;
  }
  const n = norm(q), mine = [...tracks.values()].filter(t => norm(`${t.title} ${t.artist} ${t.album}`).includes(n)).slice(0, searchTab === 'mine' ? 500 : 5);
  if (searchTab === 'mine') return show(mine.length ? listHTML(mine) : empty('ما لگيتها بمكتبتك', 'جرب تبويب «أغاني».'));
  const top = mine.length ? `<h2>بمكتبتك</h2>${listHTML(mine)}` : '';
  show(top + '<p class="wait">جاي أدور…</p>');
  try {
    if (searchTab === 'live') {
      const a = await src.searchLive(q, { set: freeSet, signal: c.signal }); show(freeTop() + (a.length ? liveHTML(a) : empty('ماكو ألبومات مسموحة بهذا الاسم', 'جرب مصدر ثاني من فوق، أو اكتب الاسم بالإنگليزي.')) + freeSites);
    } else if (searchTab === 'albums' || searchTab === 'videos') {
      const a = await src.searchArchive(q, { video: searchTab === 'videos', signal: c.signal });
      show(a.length ? `<div class="tiles">${a.map(x => tile('#album/' + encodeURIComponent(x.id), art(x, 'sq'), x.title, x.artist)).join('')}</div>` : empty('ما لگيت شي بهذا الاسم', 'جرب كلمة ثانية أو اكتبها بالإنگليزي.'));
    } else {
      const free = searchTab === 'free', opt = { signal: c.signal };
      const want = norm(q).split(' ').filter(Boolean), pack = async () => (await src.freeSongs()).filter(t => { const h = norm(`${t.title} ${t.artist} ${t.album} ${t.fk} ${src.FREE_KINDS[t.fk]}`); return want.every(w => h.includes(w)); }).slice(0, 100);
      const r = await Promise.allSettled([free ? [] : src.searchSongs(q, opt), src.searchAudius(q, { ...opt, limit: free ? 100 : 40, onlyDownload: free }), free ? src.searchJamendo(q, opt) : [], free ? pack() : []]); if (c.signal.aborted) return;
      if (r.every(x => x.status === 'rejected' || !x.value.length) && r.some(x => x.status === 'rejected')) throw r.find(x => x.status === 'rejected').reason;
      const [big, x, y, z] = r.map(v => v.value || []), a = known(preferMine(big)), b = known(x.slice(0, 12).concat(y, z, x.slice(12)));
      show(top + (a.length ? `<h2>أغاني</h2>${listHTML(a)}` : '') + (b.length ? `<h2>${free ? 'مسموح تحميلها' : 'من فنانين مستقلين'}</h2>${listHTML(b)}` : '') || empty('ما لگيت شي بهذا الاسم', 'جرب اسم الأغنية أو الفنان بالإنگليزي.', btn('add-files', 'plus', 'أضف ملف')));
    }
  } catch (e) { if (e.name !== 'AbortError') show(top + empty(navigator.onLine ? 'المصدر ما رد' : 'ماكو إنترنت', navigator.onLine ? 'جرب مرة ثانية بعد شوية.' : 'البحث بمكتبتك يشتغل، والباقي يحتاج إنترنت.')); }
}
function refresh() { backup(); sidebar(); go(true); }
const softRefresh = () => { sidebar(); if (/^#?(downloads|need)/.test(route)) go(true); };
async function go(keep) {
  route = location.hash.slice(1) || 'home'; viewNo++;
  const [p, ...r] = route.split('/'), y = $('#main').scrollTop; lists.clear();
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === route ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  closeSheet();
  try { await (pages[p] || pages.home)(decodeURIComponent(r.join('/'))); } catch (e) { fail(e); setView(empty('ما گدرت أفتح هاي الصفحة', navigator.onLine ? 'جرب مرة ثانية.' : 'تحتاج إنترنت.', '<a class="btn" href="#home">الرئيسية</a>')); }
  $('#main').scrollTop = keep === true ? y : 0;
}
function sidebar() {
  $('#pls').innerHTML = playlists.map(p => `<a href="#pl/${p.id}" data-nav="pl/${p.id}">${plPic(p)}<span class="tx"><b dir="auto">${esc(p.name)}</b><small>${songs(p.trackIds.length)}</small></span></a>`).join('') || '<p class="hint">سوي أول بلاي ليست من زر +</p>';
}

/* ================= نوافذ ================= */
const dlg = $('#dlg');
function modal(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
const mi = (act, icon, label, id, x = '') => `<button data-act="${act}" data-id="${esc(id)}" ${x}>${ic(icon)}<span>${label}</span></button>`;
function menu(id, ctx) {
  const t = T(id), inLib = tracks.has(id);
  modal(`<div class="mhead">${art(t)}<span class="tx"><b dir="auto">${esc(t.title)}</b><small dir="auto">${esc(t.artist)}</small></span></div><div class="menu">
    ${playable(t) ? mi('play-next', 'queue', 'شغّلها بعد هاي', id) : ''}${mi('add-to', 'plus', 'أضف لبلاي ليست', id)}${mi('similar', 'spark', 'أغاني من نفس النوع', id)}${t.artist ? mi('go-artist', 'heart', 'أغاني هذا الفنان', id) : ''}
    ${!t.hasFile && t.download ? mi('download', 'down', 'تحميل', id) : ''}${!t.hasFile ? mi('attach', 'file', 'أضف ملفها من جهازي', id) + (t.stream ? '' : mi('find', 'search', 'دور عليها بالمصادر المفتوحة', id)) : ''}
    ${!t.hasFile && (t.preview || !t.stream) ? mi('yt', 'video', 'غيّر فيديو الأغنية', id) : ''}${t.preview && t.page ? `<a href="${esc(t.page)}" target="_blank" rel="noopener">${ic('play')}<span>اسمعها كاملة بـApple Music</span></a>` : ''}${t.hasFile ? mi('save-file', 'down', 'احفظ الملف خارج البرنامج', id) : ''}${inLib ? mi('edit', 'list', 'تعديل الاسم والنوع', id) : ''}
    ${ctx?.startsWith('pl:') ? mi('from-pl', 'close', 'شيلها من هاي القائمة', id, `data-pl="${esc(ctx.slice(3))}"`) : ''}
    ${t.hasFile && t.source !== 'local' ? mi('drop-file', 'close', 'احذف الملف وخلي الاسم', id) : ''}${inLib ? mi('remove', 'close', 'احذفها من المكتبة', id) : ''}</div>`);
}
function ask(title, value, ok, label = 'حفظ') {
  modal(`<form class="ask"><h2>${esc(title)}</h2><input name="v" dir="auto" required maxlength="120" value="${esc(value)}" aria-label="${esc(title)}"><div class="acts"><button class="btn pri">${label}</button><button type="button" class="btn" data-act="close">إلغاء</button></div></form>`);
  const f = $('form', dlg); f.v.select(); f.onsubmit = e => { e.preventDefault(); const v = f.v.value.trim(); if (v) { dlg.close(); ok(v); } };
}
function confirmBox(title, text, label, ok) {
  modal(`<div class="ask"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="acts"><button class="btn danger" id="yes">${label}</button><button class="btn" data-act="close">إلغاء</button></div></div>`);
  $('#yes').onclick = () => { dlg.close(); ok(); };
}
const newPl = (ids = [], name = '') => ask('اسم البلاي ليست', name, async v => {
  const p = { id: 'p_' + db.uid(), name: v, trackIds: ids, createdAt: Date.now() };
  await keepTracks(ids); await db.put('playlists', p); playlists.unshift(p); sidebar(); toast(`انحفظت «${v}»`); if (!ids.length) location.hash = 'pl/' + p.id;
}, 'إنشاء');
async function keepTracks(ids) {
  const ops = []; for (const id of ids) if (!tracks.has(id) && online.has(id)) { const t = { ...online.get(id), addedAt: Date.now() }; tracks.set(id, t); ops.push({ store: 'tracks', put: t }); }
  await db.write(ops);
}
async function like(id) {
  await keepTracks([id]); const t = tracks.get(id); if (!t) return;
  t.liked = !t.liked; t.likedAt = t.liked ? Date.now() : 0; await save(t);
  markRows(); if (cur()?.id === id) paintPlayer(); if (route === 'liked') go(true);
}
const openSheet = () => { document.body.classList.add('sheet'); $('#sheet').inert = false; placeTube(); paintTime(); drawStrings(); };
const closeSheet = () => { document.body.classList.remove('sheet'); $('#sheet').inert = true; placeTube(); };

async function useVideo(t, v) {
  remember(keyOf(t), v); t.yt = v; if (tracks.has(t.id)) await save(t); sync.act();
  if (cur()?.id !== t.id) { queue.splice(pos + 1, 0, t.id); pos++; } return load(true, false, { yt: v });
}
shell?.addEventListener('message', e => {
  if (String(e.data).startsWith('backups|')) return onBackups(e.data.slice(8));
  if (String(e.data).startsWith('restore|')) return importLibrary([new File([e.data.slice(8)], 'watar.json')]).catch(fail);
  if (e.data === 'yt-closed|') { if (cur()?.id === pickFor && cur().preview && !media.getAttribute('src')) load(true, false, { yt: '' }); return; }
  const v = String(e.data).match(/^yt-pick\|([\w-]{11})$/)?.[1], t = T(pickFor); if (v && t) useVideo(t, v).catch(fail); });

let freeSet = 'live';
const freeTop = () => `<div class="chips">${Object.entries(src.FREE_SETS).map(([k, v]) => `<button class="chip${freeSet === k ? ' on' : ''}" data-act="free-set" data-id="${k}">${v.name}</button>`).join('')}</div>`;
const freeSites = `<section class="set"><h2>مواقع ثانية تحمّل منها</h2><p>هاي المواقع ما تسمح لوتر يبحث بيها. نزّل الملف من الموقع، وبعدها ضيفه لوتر ويشتغل بدون إنترنت.</p><div class="acts">${[['Pixabay', 'https://pixabay.com/music/'], ['Bandcamp', 'https://bandcamp.com/discover'], ['SoundCloud', 'https://soundcloud.com/search'], ['Musopen', 'https://musopen.org/music/']].map(([n, u]) => `<a class="btn" href="${u}" target="_blank" rel="noopener">${n}</a>`).join('')}${btn('add-files', 'plus', 'أضف ملفات نزّلتها', '', 'pri')}</div></section>`;
const liveHTML = a => `<div class="tiles">${a.map(x => tile('#album/' + encodeURIComponent(x.id), art(x, 'sq'), x.title, x.sub)).join('')}</div>`;

const acts = {
  play: (id, el) => { if (id === cur()?.id) return toggle(); return playList(lists.get(el.closest('[data-list]')?.dataset.list)?.ids || [id], id); },
  'play-all': () => playList(pageIds()), 'shuffle-all': () => playList(pageIds(), null, { shuffle: true }), 'dl-all': () => downloadMany(pageIds()),
  'link-make': async () => { pairCode = await sync.pair('a'); paintLink(); },
  'link-off': () => confirmBox('تفك الربط؟', 'مكتبتك تبقى على الجهازين. إذا تريد تربطهم بعدين، تسوي رمز جديد.', 'فك الربط', async () => { pairCode = ''; await sync.unlink(); }),
  'link-pick': () => modal(`<h2>شنو ينتقل من هذا الجهاز؟</h2><div class="menu">${mi('link-only', 'lib', 'كل المكتبة', '')}${playlists.map(p => mi('link-only', 'list', `<bdi>${esc(p.name)}</bdi>`, p.id)).join('')}</div>`),
  'link-only': id => { dlg.close(); sync.setOnly(id || ''); paintLink(); },
  'link-files': () => sync.setFiles(!sync.S.files), lag: d => sync.setLag(sync.S.lag + +d),
  tg: () => { if (!sync.linked) { location.hash = 'link'; return toast('اربط الجهاز الثاني أول'); } if (sync.state !== 'ready') return toast('الجهاز الثاني مو متصل هسه. افتح وتر عليه.'); unlockSound(); const on = !sync.on; sync.setOn(on); toast(on ? 'الجهازين يسمعون سوا' : 'وقف السماع سوا'); },
  unlock: () => { dlg.close(); media.play().catch(() => {}); sync.resume(); },
  yt: id => {
    const t = T(id) || cur(); if (!t) return;
    if (shell) { if (dlg.open) dlg.close(); if (!media.paused) { sync.act(); media.pause(); } pickFor = t.id; return shell.postMessage('yt-search|' + `${t.artist} ${t.title}`); }
    modal(`<form class="ask"><h2>فيديو الأغنية</h2><p>افتح يوتيوب، انسخ رابط «${esc(t.title)}» والصقه هنا. تشتغل كاملة داخل وتر، وينحفظ الرابط.</p><div class="acts"><a class="btn" href="https://www.youtube.com/results?search_query=${encodeURIComponent(`${t.artist} ${t.title}`)}" target="_blank" rel="noopener">${ic('search')} دور بيوتيوب</a></div><label>رابط الفيديو<input name="v" dir="ltr" autocomplete="off" placeholder="https://youtu.be/…" required></label><div class="acts"><button class="btn pri">شغّلها</button><button type="button" class="btn" data-act="close">إلغاء</button></div></form>`);
    const f = $('form', dlg); f.onsubmit = async e => {
      e.preventDefault(); const v = videoId(f.v.value); if (!v) return toast('هذا مو رابط فيديو من يوتيوب');
      dlg.close(); return useVideo(t, v);
    };
  },
  mode: async id => {
    prefs.mode = id; savePrefs(); paintMode(); const t = cur();
    if (t?.hasFile && t.kind !== 'video' && (id === 'clip') !== (media === tube)) { const on = !media.paused, at = media.currentTime; sync.act(); await load(on, false, { at }); }
  },
  lyr: s => { sync.act(); media.currentTime = Math.max(0, +s - (cur().lyOff || 0)); if (media.paused) media.play().catch(fail); },
  'ly-off': async d => { const t = cur(); t.lyOff = Math.round(((t.lyOff || 0) + +d) * 10) / 10; paintTune(); if (tracks.has(t.id)) await save(t); },
  'ly-now': async () => { const t = cur(), l = lyFirst; if (l === null) return; t.lyOff = Math.round((l - media.currentTime) * 10) / 10; paintTune(); lyPaint?.(media.currentTime + t.lyOff, true); if (tracks.has(t.id)) await save(t); },
  'go-off': () => { dlg.close(); closeSheet(); location.hash = 'downloads'; },
  'bg-help': id => {
    const t = T(id); modal(`<div class="ask"><h2>الأغنية بالخلفية على الآيفون</h2><p>أغاني يوتيوب توگف لما تطلع من وتر أو تقفل الشاشة. هذا قيد من يوتيوب، ووتر ما يگدر يشيله. اللي يكمل بالخلفية هو الأغاني المحمّلة وملفاتك.</p><div class="acts">${btn('go-off', 'down', 'أغانيي المحمّلة', '', 'pri')}${t ? btn('attach', 'file', 'أضف ملف هاي الأغنية', id) + `<a class="btn" href="https://open.spotify.com/search/${encodeURIComponent(`${t.artist} ${t.title}`)}" target="_blank" rel="noopener">كمّلها بـSpotify</a>` : ''}<button class="btn" data-act="close">إغلاق</button></div></div>`);
  },
  nodl: id => {
    const t = T(id); modal(`<div class="ask"><h2>«${esc(t.title)}» ما مسموح تحميلها</h2><p>${t.source === 'audius' ? 'صاحب الأغنية ما فتح التحميل.' : 'هاي من أغاني الشركات، تسمعها كاملة أونلاين.'} إذا عندك ملفها، ضيفه وتشتغل بدون إنترنت وبالخلفية.</p><div class="acts">${btn('attach', 'file', 'أضف ملفها', id, 'pri')}${t.page && t.source === 'apple' ? `<a class="btn" href="${esc(t.page)}" target="_blank" rel="noopener">صفحتها بـApple</a>` : ''}${btn('live-of', 'down', 'حفلات الفنان المسموح تحميلها', id)}${btn('free-songs', 'search', 'أغاني مسموح تحميلها', '')}<button class="btn" data-act="close">إغلاق</button></div></div>`);
  },
  'free-songs': () => { dlg.close(); closeSheet(); searchTab = 'free'; searchQ = ''; route === 'search' ? go() : location.hash = 'search'; },
  'live-of': id => { const t = T(id); dlg.close(); closeSheet(); searchTab = 'live'; freeSet = 'live'; searchQ = String(t.artist || '').split(/,|&|;/)[0].trim(); route === 'search' ? go() : location.hash = 'search'; },
  'go-artist': id => { dlg.close(); closeSheet(); location.hash = 'artist/' + encodeURIComponent(String(T(id).artist || '').split(/,|;/)[0].trim()); },
  'order-pl': id => { ordering = ordering === id ? '' : id; go(true); },
  'home-part': async k => { prefs.hide = shown(k) ? [...prefs.hide, k] : prefs.hide.filter(x => x !== k); await savePrefs(); go(true); },
  even: async () => { prefs.even = !prefs.even; await savePrefs(); if (isDeck(media)) fx.level(media, cur()?.loud, prefs.even); go(true); },
  xfade: async n => { prefs.xfade = +n; await savePrefs(); go(true); },
  'eq-set': async k => { prefs.eq = { ...EQS[k].v }; fx.setEq(prefs.eq); await savePrefs(); go(true); },
  'backup-now': () => { backup(true); toast('انحفظت نسخة من مكتبتك'); }, 'backup-dir': () => shell.postMessage('backup-dir|'), restore: n => shell.postMessage('restore|' + n),
  'fam-kind': k => { if (k === 'full') famFull = !famFull; else if (k === 'all') famKinds.clear(); else famKinds.delete(k) || famKinds.add(k); return go(true); },
  'free-kind': k => { if (k === 'all') freeKinds.clear(); else freeKinds.delete(k) || freeKinds.add(k); return runSearch(); },
  'free-set': k => { freeSet = k; return runSearch(); },
  'go-live': () => { searchTab = 'live'; searchQ = ''; location.hash = 'search'; },
  'open-lyr': () => { if (!cur()) return; prefs.mode = 'lyrics'; savePrefs(); openSheet(); paintMode(); },
  'tube-close': () => { sync.act(); media.pause(); document.body.classList.add('tube-shut'); },
  'retry-sug': () => { $('#sug').innerHTML = '<p class="wait">جاي أجيب أغاني…</p>'; return fillShelves(); },
  toggle, next: () => step(1), prev: () => step(-1), like, 'like-cur': () => cur() && like(cur().id), download: id => { dlg.close(); return download(id); },
  shuffle: () => { prefs.shuffle = !prefs.shuffle; if (prefs.shuffle && queue.length) { const c = queue[pos]; queue = [c, ...shuffled(queue.filter(x => x !== c))]; pos = 0; } paintState(); savePrefs(); toast(prefs.shuffle ? 'التشغيل العشوائي شغال' : 'رجع الترتيب العادي'); },
  repeat: () => { prefs.repeat = { off: 'all', all: 'one', one: 'off' }[prefs.repeat]; paintState(); savePrefs(); toast({ off: 'التكرار مطفي', all: 'تكرار القائمة', one: 'تكرار هاي الأغنية' }[prefs.repeat]); },
  menu: (id, el) => menu(id, el.dataset.ctx), 'menu-cur': () => cur() && menu(cur().id), close: () => dlg.close(),
  sheet: () => cur() && openSheet(), 'sheet-close': closeSheet,
  'add-files': () => pickFiles(), 'add-dir': () => { const f = $('#dir'); f.value = ''; f.click(); }, import: () => { $('#imp').value = ''; $('#imp').click(); }, export: exportLibrary, 'new-pl': () => newPl(),
  attach: async id => { dlg.close(); await keepTracks([id]); pickFiles(id); },
  'play-next': id => { dlg.close(); if (!queue.length) return playList([id], id); queue.splice(pos + 1, 0, id); toast('راح تشتغل بعد هاي'); },
  similar: id => { dlg.close(); location.hash = 'similar/' + encodeURIComponent(id); }, 'similar-cur': () => { if (cur()) location.hash = 'similar/' + encodeURIComponent(cur().id); },
  'set-genre': async (id, el) => { const t = T(id); t.genre = el.dataset.g; if (tracks.has(id)) await save(t); go(true); },
  find: id => { const t = T(id); dlg.close(); searchQ = `${t.title} ${t.artist.split(',')[0]}`; searchTab = 'songs'; route === 'search' ? go() : location.hash = 'search'; },
  'add-to': id => modal(`<h2>أضف لبلاي ليست</h2><div class="menu">${mi('new-with', 'plus', 'بلاي ليست جديدة', id)}${playlists.map(p => mi('put-in', 'list', `<bdi>${esc(p.name)}</bdi>`, id, `data-pl="${p.id}"`)).join('')}</div>`),
  'new-with': id => newPl([id]), 'save-list': name => newPl(pageIds(), name),
  'put-in': async (id, el) => { const p = playlists.find(x => x.id === el.dataset.pl); dlg.close(); if (p.trackIds.includes(id)) return toast('موجودة بهاي القائمة'); await keepTracks([id]); p.trackIds.push(id); await db.put('playlists', p); sidebar(); toast(`انضافت إلى «${p.name}»`); },
  'from-pl': async (id, el) => { const p = playlists.find(x => x.id === el.dataset.pl); dlg.close(); p.trackIds = p.trackIds.filter(x => x !== id); await db.put('playlists', p); refresh(); },
  'rename-pl': id => { const p = playlists.find(x => x.id === id); ask('اسم البلاي ليست', p.name, async v => { p.name = v; await db.put('playlists', p); refresh(); }); },
  'del-pl': id => { const p = playlists.find(x => x.id === id); confirmBox(`تحذف «${p.name}»؟`, 'الأغاني نفسها تبقى بمكتبتك.', 'حذف القائمة', async () => { await db.del('playlists', id); playlists = playlists.filter(x => x.id !== id); sidebar(); location.hash = 'library'; }); },
  'save-file': async id => { dlg.close(); const t = T(id), f = await db.get('files', id); if (f) saveAs(f.blob, `${t.artist ? t.artist + ' - ' : ''}${t.title}.${(t.format || 'mp3').toLowerCase()}`.replace(/[\\/:*?"<>|]/g, ' ')); },
  'drop-file': async id => { dlg.close(); const t = tracks.get(id); t.hasFile = false; t.dropped = true; await db.write([{ store: 'files', del: id }, { store: 'tracks', put: t }]); refresh(); },
  remove: id => { const t = tracks.get(id); confirmBox(`تحذف «${t.title}»؟`, t.hasFile ? 'ينحذف ملفها من البرنامج وتنشال من كل القوائم.' : 'تنشال من اللايكات ومن كل القوائم.', 'حذف', async () => {
    const ch = playlists.filter(p => p.trackIds.includes(id)); for (const p of ch) p.trackIds = p.trackIds.filter(x => x !== id);
    await db.write([{ store: 'tracks', del: id }, { store: 'files', del: id }, ...ch.map(put => ({ store: 'playlists', put }))]); tracks.delete(id); refresh();
  }); },
  edit: id => {
    const t = tracks.get(id); modal(`<form class="ask"><h2>تعديل</h2>${[['title', 'الأغنية'], ['artist', 'الفنان'], ['album', 'الألبوم'], ['genre', 'النوع']].map(([k, n]) => `<label>${n}<input name="${k}" dir="auto" value="${esc(t[k])}" ${k === 'title' ? 'required' : ''} ${k === 'genre' ? 'list="gl"' : ''}></label>`).join('')}<datalist id="gl">${src.GENRE_LIST.map(g => `<option>${esc(g)}`).join('')}</datalist><div class="acts"><button class="btn pri">حفظ</button><button type="button" class="btn" data-act="close">إلغاء</button></div></form>`);
    const f = $('form', dlg); f.onsubmit = async e => { e.preventDefault(); for (const [k, v] of new FormData(f)) t[k] = v.trim(); await save(t); dlg.close(); refresh(); if (cur()?.id === id) paintPlayer(); };
  },
  stab: id => { searchTab = id; pages.search(); }, quality: async id => { prefs.qSet = true; prefs.quality = id; await savePrefs(); go(true); }, autoplay: async () => { prefs.autoplay = !prefs.autoplay; await savePrefs(); go(true); },
  queue: () => modal(`<h2>قائمة التشغيل</h2><ul class="menu">${queue.slice(pos, pos + 60).map((id, i) => mi('jump', i ? 'play' : 'vol', `<bdi>${esc(T(id)?.title)}</bdi>`, String(pos + i))).join('') || '<p class="hint">ماكو شي شغال</p>'}</ul>`),
  jump: i => { dlg.close(); sync.act(); pos = +i; return load(true); },
  sleep: () => modal(`<h2>مؤقت النوم</h2><div class="menu">${[15, 30, 45, 60, 90].map(m => mi('sleep-in', 'moon', `بعد ${m} دقيقة`, String(m))).join('')}${sleepT ? mi('sleep-in', 'close', 'إلغاء المؤقت', '0') : ''}</div>`),
  'sleep-in': m => { dlg.close(); clearTimeout(sleepT); sleepT = +m ? setTimeout(() => { sync.act(); media.pause(); sleepT = null; }, m * 60000) : null; toast(+m ? `يطفي بعد ${m} دقيقة` : 'انلغى المؤقت'); },
  full: () => { if (media === tube) { const b = $('#tubebox'); return b.requestFullscreen ? b.requestFullscreen() : toast('استخدم زر ملء الشاشة داخل الفيديو'); } return (video.requestFullscreen || video.webkitEnterFullscreen)?.call(video); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; e.preventDefault(); Promise.resolve(acts[b.dataset.act]?.(b.dataset.id, b)).catch(fail); });
document.addEventListener('submit', e => { if (e.target.matches('.sbox')) { e.preventDefault(); $('#q').blur(); runSearch(); } });
let typeT;
document.addEventListener('input', e => {
  if (e.target.id === 'q') { searchQ = e.target.value; clearTimeout(typeT); typeT = setTimeout(runSearch, 450); }
  if (e.target.matches('.seek input')) { seeking = true; if (media.paused) drawStrings(); }
  if (e.target.dataset?.eq) { prefs.eq = { ...prefs.eq, [e.target.dataset.eq]: +e.target.value }; fx.setEq(prefs.eq); savePrefs(); }
  if (e.target.id === 'volume') { prefs.volume = media.volume = +e.target.value; savePrefs(); }
});
document.addEventListener('submit', async e => { if (e.target.id !== 'ytkey') return; e.preventDefault(); prefs.ytKey = e.target.key.value.trim(); await savePrefs(); toast(prefs.ytKey ? 'انحفظ المفتاح على هذا الجهاز' : 'انشال المفتاح'); });
document.addEventListener('submit', async e => { if (e.target.id !== 'join') return; e.preventDefault(); const f = e.target, v = f.code.value; f.code.blur(); try { await sync.pair('b', v); pairCode = ''; paintLink(); } catch (x) { fail(x); } });
document.addEventListener('change', e => {
  if (e.target.matches('.seek input')) { seeking = false; sync.act(); if (len()) media.currentTime = e.target.value / 1000 * len(); }
  if (e.target.id === 'files') addFiles(e.target.files, e.target.dataset.target).catch(fail);
  if (e.target.id === 'imp') importLibrary([...e.target.files]).catch(e => fail(e instanceof SyntaxError ? new Error('الملف مو صالح') : e));
});
document.addEventListener('keydown', e => {
  if (e.target.matches('input,textarea,select') && e.target.type !== 'range' || dlg.open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); toggle(); }
  else if (e.key === 'Escape') closeSheet(); else if (e.key === '/') { e.preventDefault(); location.hash = 'search'; setTimeout(() => $('#q')?.focus(), 50); }
});
for (const n of ['dragover', 'drop']) document.addEventListener(n, e => { if (![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); if (n === 'drop') addFiles(e.dataTransfer.files).catch(fail); });
const net = () => document.body.classList.toggle('offline', !navigator.onLine);
addEventListener('online', net); addEventListener('offline', net); addEventListener('hashchange', () => go()); addEventListener('resize', () => drawStrings());

/* ================= بداية ================= */
document.querySelectorAll('[data-ic]').forEach(e => e.insertAdjacentHTML('afterbegin', ic(e.dataset.ic)));
(async () => {
  net();
  try {
    const [t, p, m] = await Promise.all([db.all('tracks'), db.all('playlists'), db.all('meta')]);
    t.forEach(x => tracks.set(x.id, x)); playlists = p.sort((a, b) => b.createdAt - a.createdAt);
    Object.assign(prefs, m.find(x => x.id === 'prefs')); sync.init(t, playlists, m); const last = m.find(x => x.id === 'last');
    if (last && tracks.get(last.cur)) { queue = last.queue; pos = queue.indexOf(last.cur); paintPlayer(); if (tracks.get(last.cur).hasFile) { const f = await db.get('files', last.cur); if (f) { media = tracks.get(last.cur).kind === 'video' ? video : fx.decks[0] || audio; if (isDeck(media)) fx.ready(media, tracks.get(last.cur).loud, prefs.even); curUrl = URL.createObjectURL(f.blob); media.src = curUrl; } } else if (cur().stream && !tubeable(cur()) && navigator.onLine) media.src = curUrl = cur().stream; }
  } catch (e) { fail(new Error('المتصفح مانع حفظ البيانات. إذا جاي تستخدم وضع التخفي، افتح البرنامج بنافذة عادية.')); }
  fx.setEq(prefs.eq); if (shell) { shell.postMessage('backup-list|'); backup(); } $('#volume').value = media.volume = prefs.volume; paintMode(); sidebar(); paintState(); go();
  if ('serviceWorker' in navigator && !window.chrome?.webview) {
    // نسخة جديدة: نفتحها مباشرة إذا ماكو شي شغال، وإلا بالفتحة الجاية
    const had = !!navigator.serviceWorker.controller, t0 = Date.now(); let touched = false; addEventListener('pointerdown', () => { touched = true; }, { once: true, capture: true });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && media.paused && !touched && !dlg.open && Date.now() - t0 < 60000) location.reload(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => document.addEventListener('visibilitychange', () => document.hidden || r.update().catch(() => {}))).catch(e => console.warn('sw', e));
  }
})();

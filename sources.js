// مصادر البحث عبر الإنترنت.
// Audius: فنانين ينشرون أغانيهم بنفسهم. التحميل يظهر فقط إذا الفنان سامح بيه.
// Internet Archive: نعرض فقط المواد اللي عليها رخصة مشاع إبداعي أو ملكية عامة.
const AU = 'https://api.audius.co/v1', IA = 'https://archive.org';

async function json(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('المصدر ما رد (' + r.status + ')');
  return r.json();
}

/* ---------- Audius ---------- */
const auTrack = t => ({
  id: 'au_' + t.id, source: 'audius', kind: 'audio',
  title: t.title, artist: t.user?.name || '', album: '',
  genre: t.genre || '', tags: (t.tags || '').split(',').filter(Boolean),
  duration: t.duration || 0,
  artUrl: t.artwork?.['480x480'] || t.artwork?.['150x150'] || '',
  artAlt: (t.artwork?.mirrors || []).map(m => { try { return m + new URL(t.artwork['480x480']).pathname; } catch { return ''; } }).filter(Boolean),
  stream: `${AU}/tracks/${t.id}/stream?app_name=watar`,
  download: t.is_downloadable && !t.is_download_gated && t.access?.download
    ? `${AU}/tracks/${t.id}/download?original=true&app_name=watar` : '',
  downloadSmall: t.is_downloadable && !t.is_download_gated && t.access?.download
    ? `${AU}/tracks/${t.id}/stream?app_name=watar` : '',
  format: (t.orig_filename?.match(/\.(\w{3,4})$/)?.[1] || 'mp3').toUpperCase(),
  license: t.license || '', page: t.permalink ? 'https://audius.co' + t.permalink : 'https://audius.co',
});
const auOk = t => t.is_streamable !== false && !t.is_stream_gated && !t.is_delete;

export async function searchAudius(q, { onlyDownload = false, limit = 40, signal } = {}) {
  const d = await json(`${AU}/tracks/search?query=${encodeURIComponent(q)}&limit=${limit}&app_name=watar${onlyDownload ? '&only_downloadable=true' : ''}`, signal);
  const list = (d.data || []).filter(auOk).map(auTrack);
  return onlyDownload ? list.filter(t => t.download) : list;
}
export async function trending(genre, limit = 40) {
  const d = await json(`${AU}/tracks/trending?time=month&limit=${limit}&app_name=watar${genre ? '&genre=' + encodeURIComponent(genre) : ''}`);
  return (d.data || []).filter(auOk).map(auTrack);
}

/* ---------- الرائج حسب البلد: ترتيب Apple Music الرسمي ---------- */
// الصوت مقطع 30 ثانية توفره Apple، بدون تحميل
export const CHARTS = { us: 'رائجة في أمريكا', iq: 'رائجة في العراق' };
// بالآيفون: نسخة تتحدث يومياً وحدها (فرع data بمستودع وتر)، وإذا ما وصلت فالمرفقة
const freshChart = async c => {
  if (!window.chrome?.webview) try { return await json(`https://raw.githubusercontent.com/karrar911/watar/data/${c}.json`, AbortSignal.timeout(6000)); } catch { /* المرفقة */ }
  return json(`charts/${c}.json`);
};
export async function chart(c) {
  const { feed } = await freshChart(c), list = feed.results;
  const info = new Map();
  try {
    const d = await json(`https://itunes.apple.com/lookup?id=${list.map(x => x.id).join(',')}&country=${c}&entity=song`);
    for (const x of d.results) info.set(String(x.trackId), x);
  } catch (e) { console.warn('lookup', e); }
  return { updated: feed.updated, items: list.map(x => {
    const i = info.get(x.id) || {};
    return { id: 'ap_' + x.id, source: 'apple', kind: 'audio', preview: true, title: x.name, artist: x.artistName, album: i.collectionName || '',
      genre: i.primaryGenreName || '', tags: [], duration: 30, artUrl: x.artworkUrl100.replace('100x100bb', '400x400bb'), stream: i.previewUrl || '', download: '', page: x.url };
  }) };
}

/* ---------- أفضل 100 حسب النوع: ترتيب iTunes الرسمي ---------- */
export const TOPS = [
  { id: 'pop', name: 'بوب', g: 14 }, { id: 'rap', name: 'راب وهيب هوب', g: 18 }, { id: 'arabic', name: 'عربي', g: 1197 }, { id: 'rnb', name: 'آر أند بي', g: 15 },
  { id: 'dance', name: 'دانس', g: 17 }, { id: 'electronic', name: 'إلكترونيك', g: 7 }, { id: 'rock', name: 'روك', g: 21 }, { id: 'kpop', name: 'كي بوب', g: 51 }, { id: 'latin', name: 'لاتيني', g: 12 },
  { id: 'alt', name: 'ألتيرنتف', g: 20 }, { id: 'country', name: 'كانتري', g: 6 }, { id: 'soundtrack', name: 'أغاني أفلام', g: 16 }, { id: 'jazz', name: 'جاز', g: 11 }, { id: 'classical', name: 'كلاسيك', g: 5 },
];
const topTrack = x => {
  const link = [].concat(x.link), pre = link.find(l => l.attributes?.['im:assetType'] === 'preview')?.attributes.href || '';
  return { id: 'ap_' + x.id.attributes['im:id'], source: 'apple', kind: 'audio', preview: true, title: x['im:name'].label, artist: x['im:artist'].label, album: x['im:collection']?.['im:name']?.label || '',
    genre: x.category?.attributes?.label || '', tags: [], duration: 30, artUrl: (x['im:image']?.at(-1)?.label || '').replace(/\d+x\d+bb\.\w+$/, '400x400bb.jpg'), stream: pre, download: '', page: link[0]?.attributes?.href || '' };
};
const store = async (c, g) => [].concat((await json(`https://itunes.apple.com/${c}/rss/topsongs/limit=100/genre=${g}/json`)).feed.entry || []).map(topTrack);
const topMemo = new Map();
// أمريكا أول، وإذا ما وصلت للعدد المطلوب نكمّل من دول ثانية بدون تكرار
export async function topSongs(id, want = 100) {
  const t = TOPS.find(x => x.id === id), m = topMemo.get(id); if (m && Date.now() - m.at < 18e5 && (m.full || m.list.length >= want)) return m.list.slice(0, want);
  const list = [], ids = new Set(), names = new Set(), add = a => { for (const x of a) { const k = (x.title.replace(/\s*[([].*$/, '') + '|' + x.artist.split(/,|&/)[0]).toLowerCase().trim(); if (list.length < 100 && !ids.has(x.id) && !names.has(k)) { ids.add(x.id); names.add(k); list.push(x); } } };
  let bad; try { add(await store('us', t.g)); } catch (e) { bad = e; }
  const full = list.length < want;
  if (full) for (const r of await Promise.allSettled(['gb', 'ca', 'au', 'de', 'fr'].map(c => store(c, t.g)))) if (r.status === 'fulfilled') add(r.value);
  if (!list.length) throw bad || new Error('الترتيب ما وصل');
  topMemo.set(id, { at: Date.now(), full, list }); return list.slice(0, want);
}

/* ---------- المغنين المعروفين ---------- */
const itTrack = (id, title, album, genre, pic, pre, page, artist) => ({ id: 'ap_' + id, source: 'apple', kind: 'audio', preview: true, title, artist, album, genre, tags: [], duration: 30, artUrl: (pic || '').replace('100x100bb', '400x400bb'), stream: pre || '', download: '', page });
let starsP;
export const stars = () => starsP ||= json('artists.json').catch(e => { starsP = null; throw e; });
// أغاني من قناة الفنان الرسمية، تشتغل كاملة مباشرة
export const channelSongs = a => (a?.v || []).map(([v, title]) => ({ id: 'yt_' + v, source: 'youtube', kind: 'audio', title, artist: a.ar || a.n, album: '', genre: 'Arabic Pop', tags: [], duration: 0, artUrl: `https://i.ytimg.com/vi/${v}/hqdefault.jpg`, stream: '', download: '', yt: v, page: 'https://www.youtube.com/watch?v=' + v }));
// أشهر أغاني النجوم: من كل فنان أغنية، وتتغير كل يوم
// أشهر أغاني المشاهير، قائمة جاهزة ويه البرنامج (tools/catalog.py). للسماع بس، بدون تحميل
export const FAMOUS = { pop: 'بوب', rock: 'روك', rap: 'راب', country: 'كانتري', dance: 'دانس', rnb: 'آر أند بي', arabic: 'عربي', world: 'كوري ولاتيني وغيرها' };
let famP;
export const famous = () => famP ||= Promise.all([json('songs.json'), stars().catch(() => [])]).then(([a, st]) => {
  const n = new Map(), rank = k => { const r = n.get(k) || 0; n.set(k, r + 1); return r; };
  const own = st.flatMap(channelSongs).map(t => ({ ...t, fk: 'arabic', rank: rank('c' + t.artist) }));
  return own.concat(a.map(([id, title, artist, album, g, pic, pre]) => Object.assign(itTrack(id, title, album, FAMOUS_GENRE[g] || '', pic && `https://is1-ssl.mzstatic.com/image/thumb/${pic}/100x100bb.jpg`, pre && (pre.startsWith('http') ? pre : 'https://audio-ssl.itunes.apple.com/itunes-assets/' + pre), `https://music.apple.com/us/song/${id}`, artist), { fk: g, rank: rank(artist.split(/,|&/)[0]) })));
}).catch(e => { famP = null; throw e; });
const FAMOUS_GENRE = { pop: 'Pop', rock: 'Rock', rap: 'Hip-Hop/Rap', country: 'Country', dance: 'Dance', rnb: 'R&B/Soul', arabic: 'Arabic' };
export async function starHits(g, n = 50) {
  const a = (await stars()).filter(x => x.g === g), day = Math.floor(Date.now() / 864e5), out = [], full = a.filter(x => x.v?.length > 3);
  if (full.length > 2) { for (let r = 0; r < 4; r++) for (const x of full) out.push(channelSongs(x)[(r * 3 + day) % x.v.length]); return [...new Set(out)].slice(0, n); }
  for (let r = 0; r < 4; r++) a.forEach((_, i) => { const x = a[(i * 5 + day) % a.length], h = a.length % 5 ? x : a[(i + day) % a.length], s = h.hits[(r + day) % h.hits.length]; if (s && !out.some(t => t.id === 'ap_' + s[0])) out.push(itTrack(...s)); });
  return out.slice(0, n);
}
const LESS = /\b(live|karaoke|instrumental|sped|slowed|voice memo|commentary)\b/i;
const songList = (rows, seen = new Set()) => rows.filter(x => { if (x.kind !== 'song') return false; const k = (x.trackName.replace(/\s*[([].*$/, '') + '|' + x.artistName).toLowerCase(); return !LESS.test(x.trackName) && !seen.has(k) && seen.add(k); }).map(itRow);
const itRow = x => itTrack(x.trackId, x.trackName, x.collectionName || '', x.primaryGenreName, x.artworkUrl100, x.previewUrl, x.trackViewUrl, x.artistName);
const IT = 'https://itunes.apple.com/';
export async function searchSongs(q, { limit = 200, signal } = {}) {
  return songList((await json(`${IT}search?term=${encodeURIComponent(q)}&entity=song&limit=${limit}`, signal)).results);
}
// كل أغاني الفنان وألبوماته: البحث يجيب الأشهر أول، وصفحته بـApple تكمل الباقي
const artMemo = new Map();
export async function artistAll(name, id, isHim) {
  if (artMemo.has(name)) return artMemo.get(name);
  const ask = `${IT}search?term=${encodeURIComponent(name)}&entity=song&attribute=artistTerm&limit=200`, first = json(ask);
  if (!id) id = (await first).results.find(x => isHim(x.artistName))?.artistId;
  const look = e => id ? json(`${IT}lookup?id=${id}&entity=${e}&limit=200`) : { results: [] };
  const r = await Promise.allSettled([first, look('song'), look('album')]);
  if (r[0].status === 'rejected' && r[1].status === 'rejected') throw r[0].reason;
  const [a, b, c] = r.map(x => x.value?.results || []), his = a.filter(x => x.artistId === id || isHim(x.artistName)), names = new Set();
  const albums = c.filter(x => x.wrapperType === 'collection').sort((x, y) => String(y.releaseDate).localeCompare(String(x.releaseDate)))
    .filter(x => { const k = x.collectionName.toLowerCase(); return !names.has(k) && names.add(k); })
    .map(x => ({ id: String(x.collectionId), title: x.collectionName, n: x.trackCount, year: String(x.releaseDate || '').slice(0, 4), artUrl: (x.artworkUrl100 || '').replace('100x100bb', '400x400bb') }));
  const out = { songs: songList([...(his.length ? his : a), ...b]), albums };
  if (r.every(x => x.status === 'fulfilled')) artMemo.set(name, out);
  return out;
}
export async function appleAlbum(id) {
  const d = (await json(`${IT}lookup?id=${encodeURIComponent(id)}&entity=song&limit=200`)).results, a = d.find(x => x.wrapperType === 'collection'); if (!a) throw new Error('الألبوم ما وصل');
  return { title: a.collectionName, artist: a.artistName, tracks: d.filter(x => x.kind === 'song').map(itRow) };
}

/* ---------- Internet Archive ---------- */
const LICENSED = 'licenseurl:(*creativecommons* OR *publicdomain*)';
const clean = q => q.replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').trim();
const one = v => Array.isArray(v) ? v[0] : v || '';

export async function searchArchive(q, { video = false, rows = 24, signal } = {}) {
  const words = clean(q);
  if (!words) return [];
  const p = new URLSearchParams({
    q: `mediatype:${video ? 'movies' : 'audio'} AND ${LICENSED} AND (title:(${words}) OR creator:(${words}) OR subject:(${words}))`,
    rows, output: 'json',
  });
  for (const f of ['identifier', 'title', 'creator', 'subject', 'licenseurl']) p.append('fl[]', f);
  p.append('sort[]', 'downloads desc');
  const d = await json(`${IA}/advancedsearch.php?${p}`, signal);
  return (d.response?.docs || []).map(x => ({
    id: x.identifier, title: one(x.title) || x.identifier, artist: one(x.creator), video,
    subjects: [].concat(x.subject || []), license: x.licenseurl,
    artUrl: `${IA}/services/img/${encodeURIComponent(x.identifier)}`,
  }));
}

const secs = l => !l ? 0 : String(l).includes(':') ? String(l).split(':').reduce((a, b) => a * 60 + +b, 0) : +l || 0;
const LOSSLESS = /\.(flac|wav)$/i, AUDIO = /\.(mp3|flac|wav|ogg|m4a)$/i, VIDEO = /\.(mp4|webm)$/i;

export async function albumTracks(id) {
  const m = await json(`${IA}/metadata/${encodeURIComponent(id)}`);
  const md = m.metadata || {}, files = m.files || [];
  if (!files.length) throw new Error('هذا الألبوم ما بيه ملفات متاحة');
  const video = md.mediatype === 'movies';
  const url = n => `${IA}/download/${encodeURIComponent(id)}/${n.split('/').map(encodeURIComponent).join('/')}`;
  const groups = new Map();
  for (const f of files) {
    if (!(video ? VIDEO : AUDIO).test(f.name) || f.private === 'true') continue;
    const root = (f.source === 'derivative' && f.original ? [].concat(f.original)[0] : f.name).replace(/\.[^.]+$/, '');
    groups.has(root) ? groups.get(root).push(f) : groups.set(root, [f]);
  }
  const size = f => +f.size || 0, subj = [].concat(md.subject || []).flatMap(s => s.split(/[;,]/)).map(s => s.trim()).filter(Boolean);
  const list = [];
  for (const [root, fs] of groups) {
    const info = k => fs.map(f => f[k]).find(Boolean);
    const mp3 = fs.filter(f => /\.mp3$/i.test(f.name)).sort((a, b) => size(b) - size(a))[0];
    let best, small;
    if (video) { best = [...fs].sort((a, b) => size(b) - size(a))[0]; small = [...fs].sort((a, b) => size(a) - size(b))[0]; }
    else {
      best = fs.find(f => /\.flac$/i.test(f.name)) || fs.find(f => LOSSLESS.test(f.name)) || mp3 || fs[0];
      small = mp3 || fs.find(f => !LOSSLESS.test(f.name)) || best;
    }
    list.push({
      id: 'ia_' + id + '/' + root, source: 'archive', kind: video ? 'video' : 'audio',
      title: one(info('title')) || root.split('/').pop().replace(/_/g, ' '),
      artist: one(info('artist') || info('creator')) || one(md.creator), album: one(md.title),
      genre: one(info('genre')) || subj[0] || '', tags: subj.slice(0, 12), duration: secs(info('length')),
      artUrl: `${IA}/services/img/${encodeURIComponent(id)}`,
      artFetch: files.some(f => f.name === '__ia_thumb.jpg') ? url('__ia_thumb.jpg') : '',
      stream: url(small.name), download: url(best.name), downloadSmall: url(small.name),
      format: best.name.split('.').pop().toUpperCase(), bytes: size(best), bytesSmall: size(small),
      no: parseInt(info('track')) || 0, license: md.licenseurl || '', page: `${IA}/details/${id}`,
    });
  }
  return { title: one(md.title) || id, artist: one(md.creator), license: md.licenseurl, video, tracks: list.sort((a, b) => a.no - b.no) };
}

// حفلات كاملة: فنانين سامحين لجمهورهم يسجل ويتبادل حفلاتهم، وأغلبها FLAC. نستثني اللي للسماع بس
export const FREE_SETS = {
  live: { name: 'حفلات FLAC', q: 'collection:etree AND mediatype:etree AND NOT collection:stream_only' },
  fma: { name: 'Free Music Archive', q: 'mediatype:audio AND (collection:freemusicarchive OR subject:"free music archive")' },
  musopen: { name: 'Musopen كلاسيك', q: 'mediatype:audio AND musopen' },
  net: { name: 'ألبومات مستقلة FLAC', q: 'collection:netlabels AND format:Flac' },
};
export async function searchLive(q, { set = 'live', rows = 60, signal } = {}) {
  const words = clean(q || ''), p = new URLSearchParams({ q: `${FREE_SETS[set].q}${words ? ` AND (creator:(${words}) OR title:(${words}))` : ''}`, rows: words ? rows : 300, output: 'json' });
  for (const f of ['identifier', 'title', 'creator', 'date']) p.append('fl[]', f); p.append('sort[]', 'downloads desc');
  const seen = new Set(), all = ((await json(`${IA}/advancedsearch.php?${p}`, signal)).response?.docs || []).map(x => ({ id: x.identifier, artist: one(x.creator), title: set === 'live' ? one(x.creator) || one(x.title) : one(x.title), sub: set !== 'live' ? one(x.creator) : one(x.title).replace(/^.*? Live at /, '').replace(/ on (\d{4}).*$/, ' · $1'), artUrl: `${IA}/services/img/${encodeURIComponent(x.identifier)}` }));
  return words ? all : all.filter(x => !x.artist || !seen.has(x.artist) && seen.add(x.artist)).slice(0, rows);
}

/* ---------- Jamendo عن طريق بحث Openverse المفتوح ---------- */
// أغاني كاملة برخص مفتوحة، قائمتها جاهزة ويه البرنامج (tools/free.py) فما بيها حد يومي
export const FREE_KINDS = { stars: 'مشاهير (حفلات)', pop: 'بوب', rap: 'راب', electronic: 'إلكترونيك', rock: 'روك', country: 'كانتري وفولك', rnb: 'سول وبلوز', jazz: 'جاز', classical: 'كلاسيك', arabic: 'عربي', other: 'منوعة' };
let freeP;
export const freeSongs = () => freeP ||= Promise.all([json('live.json').catch(() => []), json('free.json')]).then(a => a.flat().map(([al, f, title, artist, album, g, duration, bytes, license]) => {
  const url = `${IA}/download/${encodeURIComponent(al)}/${f.split('/').map(encodeURIComponent).join('/')}`;
  return { id: 'ia_' + al + '/' + f.replace(/\.[^.]+$/, ''), source: 'archive', kind: 'audio', title, artist, album, genre: g === 'other' || g === 'stars' ? '' : g, fk: g, tags: [], duration, artUrl: `${IA}/services/img/${encodeURIComponent(al)}`, stream: url, download: url, downloadSmall: url, format: 'MP3', bytes, bytesSmall: bytes, license, page: `${IA}/details/${al}` };
})).catch(e => { freeP = null; throw e; });
// Jamendo ينطي 10 بحوث باليوم بس، فنحفظ نتائجه أسبوعين وما نستخدمه إلا بقسم التحميل
export async function searchJamendo(q, { signal } = {}) {
  const words = clean(q).toLowerCase(); if (!words) return [];
  let m = {}; try { m = JSON.parse(localStorage.getItem('watar-ja')) || {}; } catch { /* فارغ */ }
  if (m[words] && Date.now() - m[words].at < 12096e5) return m[words].a;
  const a = await jamendo(words, signal); m[words] = { at: Date.now(), a };
  for (const k of Object.keys(m).sort((x, y) => m[y].at - m[x].at).slice(25)) delete m[k];
  try { localStorage.setItem('watar-ja', JSON.stringify(m)); } catch { /* ماكو مساحة */ }
  return a;
}
async function jamendo(words, signal) {
  const d = await json('https://api.openverse.org/v1/audio/?source=jamendo&category=music&page_size=20&q=' + encodeURIComponent(words), signal);
  return (d.results || []).filter(x => x.url?.startsWith('https://')).map(x => ({ id: 'ja_' + x.id, source: 'jamendo', kind: 'audio', title: x.title, artist: x.creator || '', album: x.audio_set?.title || '', genre: x.genres?.[0] || '', tags: (x.tags || []).slice(0, 8).map(t => t.name),
    duration: Math.round((x.duration || 0) / 1000), artUrl: x.thumbnail || '', stream: x.url, download: x.url, downloadSmall: x.url, format: 'MP3', license: x.license_url || '', page: x.foreign_landing_url || '' }));
}

/* ---------- تحميل مع نسبة التقدم ---------- */
export async function fetchBlob(url, onProgress, expect = 0, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('ما گدرت أحمّل الملف (' + r.status + ')');
  const total = +r.headers.get('content-length') || expect, type = r.headers.get('content-type') || '';
  if (/text\/html|application\/json/.test(type)) throw new Error('المصدر ما رجّع ملف صوت');
  const rd = r.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value); got += value.length;
    onProgress?.(total ? Math.min(got / total, 1) : 0, got);
  }
  if (!got) throw new Error('الملف طلع فارغ');
  return new Blob(parts, { type });
}


// اسم النوع بالملفات يختلف من مصدر لمصدر، فنقربه لأسماء Audius
const GENRES = ['Electronic', 'Rock', 'Metal', 'Alternative', 'Hip-Hop/Rap', 'Experimental', 'Punk', 'Folk', 'Pop', 'Ambient', 'Soundtrack', 'World', 'Jazz', 'Acoustic', 'Funk', 'R&B/Soul', 'Devotional', 'Classical', 'Reggae', 'Country', 'Blues', 'Latin', 'Lo-Fi', 'Techno', 'Trap', 'House', 'Tech House', 'Deep House', 'Disco', 'Trance', 'Dubstep', 'Drum & Bass'];
const key = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export const GENRE_LIST = GENRES;
export function knownGenre(g) {
  const k = key(g || '');
  if (!k) return '';
  if (/hiphop|rap/.test(k)) return 'Hip-Hop/Rap';
  if (/rnb|soul/.test(k)) return 'R&B/Soul';
  return GENRES.find(x => key(x) === k) || '';
}
export async function similarOnline(t) {
  const g = knownGenre(t.genre) || (t.tags || []).map(knownGenre).find(Boolean);
  if (g) return trending(g, 50);
  const q = t.genre || t.tags?.[0];
  return q ? searchAudius(q) : [];
}

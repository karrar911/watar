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
    ? `${AU}/tracks/${t.id}/download?app_name=watar` : '',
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
export async function chart(c) {
  const { feed } = await json(`charts/${c}.json`), list = feed.results;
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

/* ---------- قوائم جاهزة حسب المزاج ---------- */
export const MIXES = [
  { id: 'lofi', name: 'هدوء ودراسة', genre: 'Lo-Fi', c: ['#38506b', '#d9a679'] },
  { id: 'hiphop', name: 'راب وهيب هوب', genre: 'Hip-Hop/Rap', c: ['#5a2a3a', '#ee8f5b'] },
  { id: 'electronic', name: 'إلكترونيك', genre: 'Electronic', c: ['#263a6e', '#c78be0'] },
  { id: 'ambient', name: 'قبل النوم', genre: 'Ambient', c: ['#22324a', '#8fb6c9'] },
  { id: 'arabic', name: 'نغمات عربية', query: 'arabic', c: ['#6b3a22', '#f0c36a'] },
  { id: 'oud', name: 'عود', query: 'oud', c: ['#4b3320', '#d6945a'] },
  { id: 'jazz', name: 'جاز', genre: 'Jazz', c: ['#3d2f55', '#e0b05c'] },
  { id: 'classical', name: 'كلاسيك', genre: 'Classical', c: ['#46403a', '#e4d3b2'] },
  { id: 'rock', name: 'روك', genre: 'Rock', c: ['#5b2424', '#e2b6a0'] },
  { id: 'acoustic', name: 'گيتار وأكوستك', genre: 'Acoustic', c: ['#3f4a2c', '#dcc382'] },
  { id: 'house', name: 'طاقة ورياضة', genre: 'House', c: ['#6a2148', '#ffa56b'] },
  { id: 'world', name: 'حول العالم', genre: 'World', c: ['#1f4d4a', '#edb871'] },
];
export const mixTracks = m => m.genre ? trending(m.genre) : searchAudius(m.query);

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

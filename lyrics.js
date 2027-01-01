// الكلمات الموقّتة من LRCLIB المفتوح، وتلوين الكلمة وقت ما توصلها الأغنية
import * as db from './db.js';
const memo = new Map();
const parse = lrc => { const out = []; for (const l of lrc.split(/\r?\n/)) { const ts = [...l.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)], x = l.replace(/\[[^\]]*\]/g, '').trim(); for (const m of ts) out.push({ t: +m[1] * 60 + +m[2], x }); } return out.sort((a, b) => a.t - b.t); };
export async function getLyrics(t, { k, norm, lead, dur }) {
  if (memo.has(k)) return memo.get(k);
  const saved = t.hasFile && await db.get('meta', 'lrc:' + k).catch(() => null); if (saved) { memo.set(k, saved.d); return saved.d; }
  const title = t.title.replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, '').trim(), artist = String(t.artist || '').split(/,|;| & | x | feat/i)[0].trim();
  const r = await fetch('https://lrclib.net/api/search?track_name=' + encodeURIComponent(title) + (artist ? '&artist_name=' + encodeURIComponent(artist) : '')); if (!r.ok) throw new Error('HTTP ' + r.status);
  const gap = x => dur ? Math.abs((x.duration || 0) - dur) : 0;
  const a = (await r.json()).filter(x => norm(x.trackName) === norm(title) && (!artist || norm(x.artistName).includes(lead(artist)) || lead(artist).includes(lead(x.artistName))));
  const s = a.filter(x => x.syncedLyrics).sort((p, q) => gap(p) - gap(q))[0], p = a.find(x => x.plainLyrics);
  const d = s ? { lines: parse(s.syncedLyrics), synced: true, off: dur ? Math.round(dur - s.duration) : 0 } : p ? { lines: p.plainLyrics.split(/\r?\n/).map(x => ({ x })), synced: false } : null;
  memo.set(k, d); if (d && t.hasFile) db.put('meta', { id: 'lrc:' + k, d }).catch(() => {}); return d;
}
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const rtl = s => /[\u0590-\u08ff]/.test(s);
export const lyricsHTML = d => d.lines.map((l, i) => {
  if (!l.x) return d.synced ? `<button class="ln gap" data-act="lyr" data-id="${l.t}" data-i="${i}" aria-label="موسيقى"><i></i><i></i><i></i></button>` : '<br>';
  const w = l.x.split(/\s+/).map(x => `<span>${esc(x)}</span>`).join(' '), dir = rtl(l.x) ? 'rtl' : 'ltr';
  return d.synced ? `<button class="ln" dir="${dir}" data-act="lyr" data-id="${l.t}" data-i="${i}">${w}</button>` : `<p class="ln" dir="${dir}">${w}</p>`;
}).join('');
// يرجع دالة ترسم الوقت الحالي
export function painter(box, d) {
  const els = [...box.querySelectorAll('.ln')]; let at = -2, held = 0;
  const hold = () => { held = Date.now() + 3500; }; for (const e of ['wheel', 'touchmove']) box.addEventListener(e, hold, { passive: true });
  const words = els.map(e => { const s = [...e.querySelectorAll('span')], n = s.map(x => x.textContent.length + 1.5), all = n.reduce((a, b) => a + b, 0) || 1; let c = 0; return s.map((el, i) => { const a = c / all; c += n[i]; return { el, a, b: c / all }; }); });
  return (now, calm) => {
    let i = -1; while (i + 1 < d.lines.length && d.lines[i + 1].t <= now) i++;
    if (i !== at) {
      els.forEach((e, j) => { e.classList.toggle('on', j === i); e.classList.toggle('past', j < i); }); for (const w of words[at] || []) w.el.style.removeProperty('--w'); at = i;
      const e = els[Math.max(0, i)]; if (e && Date.now() > held) box.scrollTo({ top: e.offsetTop - box.clientHeight * .38 + e.clientHeight / 2, behavior: calm ? 'auto' : 'smooth' });
    }
    if (i < 0 || !words[i].length) return; const l = d.lines[i], end = d.lines[i + 1]?.t ?? l.t + 5, span = Math.max(.4, Math.min((end - l.t) * .92, l.x.length * .13 + .8)), p = (now - l.t) / span;
    for (const w of words[i]) w.el.style.setProperty('--w', Math.round(Math.max(0, Math.min(1, (p - w.a) / (w.b - w.a))) * 100) + '%');
  };
}
// قوة الصوت لملفات الجهاز، حتى الكلمات تنبض ويه الإيقاع
let ctx, an, buf, srcNode, of;
export function beat(m, url) {
  if (!url.startsWith('blob:') || !m.captureStream) return 0;
  try {
    if (of !== url) { const s = m.captureStream(); if (!s.getAudioTracks().length) return 0; srcNode?.disconnect(); ctx ||= new AudioContext(); if (!an) { an = ctx.createAnalyser(); an.fftSize = 256; an.smoothingTimeConstant = .7; buf = new Uint8Array(an.frequencyBinCount); } srcNode = ctx.createMediaStreamSource(s); srcNode.connect(an); of = url; }
    if (ctx.state === 'suspended') ctx.resume(); an.getByteFrequencyData(buf); let n = 0; for (let i = 1; i < 9; i++) n += buf[i]; return n / 8 / 255;
  } catch { return 0; }
}

// قراءة اسم الأغنية والفنان والغلاف من داخل الملف نفسه (MP3 / FLAC / M4A)
const dec = (b, enc) => new TextDecoder(enc).decode(b).replace(/\0+$/, '').trim();
const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const sync = (b, o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
const bytes = async (f, a, z) => new Uint8Array(await f.slice(a, z).arrayBuffer());

function id3Text(b) {
  const enc = ['windows-1252', 'utf-16', 'utf-16be', 'utf-8'][b[0]] || 'utf-8';
  let body = b.subarray(1);
  // ملفات عربية قديمة تنكتب بترميز ويندوز العربي وتعلن نفسها لاتينية
  if (b[0] === 0 && body.some(x => x > 127)) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(body).replace(/\0.*$/s, '').trim(); }
    catch { return dec(body, body.filter(x => x > 191).length > body.length / 3 ? 'windows-1256' : 'windows-1252'); }
  }
  return dec(body, enc).split('\0')[0].trim();
}

function id3Pic(b, v2) {
  const enc = b[0];
  let i = 1, mime = 'image/jpeg';
  if (v2) i = 4;
  else { const s = i; while (i < b.length && b[i]) i++; mime = dec(b.subarray(s, i), 'latin1') || mime; i++; }
  i++;
  if (enc === 1 || enc === 2) { while (i < b.length - 1 && (b[i] || b[i + 1])) i += 2; i += 2; }
  else { while (i < b.length && b[i]) i++; i++; }
  return i < b.length ? new Blob([b.slice(i)], { type: mime.includes('/') ? mime : 'image/jpeg' }) : null;
}

async function id3(f, head) {
  const ver = head[3], size = sync(head, 6);
  const b = await bytes(f, 10, 10 + size), out = {};
  let o = 0;
  if (head[5] & 0x40 && ver > 2) o = ver === 4 ? sync(b, 0) : u32(b, 0) + 4;
  const v2 = ver === 2, hl = v2 ? 6 : 10;
  const map = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TALB: 'album', TAL: 'album', TCON: 'genre', TCO: 'genre' };
  while (o + hl < b.length && b[o]) {
    const id = String.fromCharCode(...b.subarray(o, o + (v2 ? 3 : 4)));
    const n = v2 ? (b[o + 3] << 16) | (b[o + 4] << 8) | b[o + 5] : ver === 4 ? sync(b, o + 4) : u32(b, o + 4);
    if (n <= 0 || o + hl + n > b.length) break;
    const d = b.subarray(o + hl, o + hl + n);
    if (map[id]) out[map[id]] = id3Text(d);
    else if ((id === 'APIC' || id === 'PIC') && !out.art) out.art = id3Pic(d, v2);
    o += hl + n;
  }
  if (out.genre) out.genre = out.genre.replace(/^\(\d+\)/, '');
  if (/^\d+$/.test(out.genre || '')) delete out.genre;
  return out;
}

async function flac(f) {
  const out = {};
  let o = 4;
  for (let k = 0; k < 64; k++) {
    const h = await bytes(f, o, o + 4);
    if (h.length < 4) break;
    const n = (h[1] << 16) | (h[2] << 8) | h[3], type = h[0] & 127;
    if (type === 4) {
      const b = await bytes(f, o + 4, o + 4 + n), v = new DataView(b.buffer);
      let p = 4 + v.getUint32(0, true);
      let c = v.getUint32(p, true); p += 4;
      while (c-- > 0 && p + 4 <= b.length) {
        const l = v.getUint32(p, true); p += 4;
        const s = dec(b.subarray(p, p + l), 'utf-8'); p += l;
        const e = s.indexOf('='), key = s.slice(0, e).toLowerCase();
        if (['title', 'artist', 'album', 'genre'].includes(key) && !out[key]) out[key] = s.slice(e + 1);
      }
    } else if (type === 6 && !out.art) {
      const b = await bytes(f, o + 4, o + 4 + n);
      let p = 4; const ml = u32(b, p); p += 4;
      const mime = dec(b.subarray(p, p + ml), 'latin1'); p += ml;
      p += 4 + u32(b, p) + 16;
      out.art = new Blob([b.slice(p + 4, p + 4 + u32(b, p))], { type: mime || 'image/jpeg' });
    }
    o += 4 + n;
    if (h[0] & 128) break;
  }
  return out;
}

async function mp4(f) {
  const out = {};
  const map = { '\u00a9nam': 'title', '\u00a9ART': 'artist', '\u00a9alb': 'album', '\u00a9gen': 'genre', covr: 'art' };
  async function walk(a, z, depth) {
    while (a + 8 <= z) {
      const h = await bytes(f, a, a + 16);
      let n = u32(h, 0), hl = 8;
      const t = String.fromCharCode(...h.subarray(4, 8));
      if (n === 1) { n = u32(h, 8) * 2 ** 32 + u32(h, 12); hl = 16; }
      if (n === 0) n = z - a;
      if (n < hl) return;
      if (['moov', 'udta', 'ilst'].includes(t)) await walk(a + hl, a + n, depth + 1);
      else if (t === 'meta') await walk(a + hl + 4, a + n, depth + 1);
      else if (map[t] && n < 3e7) {
        const b = await bytes(f, a + hl, a + n), d = b.slice(16, u32(b, 0));
        out[map[t]] = t === 'covr' ? new Blob([d], { type: b[11] === 14 ? 'image/png' : 'image/jpeg' }) : dec(d, 'utf-8');
      }
      a += n;
    }
  }
  await walk(0, f.size, 0);
  return out;
}

export async function readTags(file) {
  let t = {};
  try {
    const h = await bytes(file, 0, 12), s = String.fromCharCode(...h);
    if (s.startsWith('ID3')) t = await id3(file, h);
    else if (s.startsWith('fLaC')) t = await flac(file);
    else if (s.slice(4, 8) === 'ftyp') t = await mp4(file);
  } catch (e) { console.warn('tags', file.name, e); }
  if (!t.title) {
    const base = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^\d{1,3}[\s.\-]+/, '').trim();
    const m = base.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    t.title = m ? m[2] : base;
    if (m && !t.artist) t.artist = m[1];
  }
  return t;
}

export const isVideo = f => /^video\//.test(f.type) || /\.(mp4|m4v|webm|mov|mkv)$/i.test(f.name);
export const isAudio = f => /^audio\//.test(f.type) || /\.(mp3|flac|m4a|aac|ogg|opus|wav)$/i.test(f.name);

export function duration(blob, video) {
  return new Promise(ok => {
    const el = document.createElement(video ? 'video' : 'audio'), u = URL.createObjectURL(blob);
    const end = v => { clearTimeout(t); URL.revokeObjectURL(u); el.removeAttribute('src'); ok(v); };
    const t = setTimeout(() => end(0), 8000);
    el.preload = 'metadata';
    el.onloadedmetadata = () => end(isFinite(el.duration) ? el.duration : 0);
    el.onerror = () => end(0);
    el.src = u;
  });
}

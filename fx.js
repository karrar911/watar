// صوت ملفاتك بالحاسوب: توحيد المستوى، ومعادل الصوت، ودمج نهاية الأغنية ببداية اللي بعدها
// بالآيفون ما نستخدمه: Web Audio يوگف الصوت لما تنقفل الشاشة
export const fxOn = !!window.chrome?.webview || matchMedia('(pointer:fine)').matches && !/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let ctx, bus, low, mid, high, out, an, buf; const nodes = new Map();
export const decks = fxOn ? [new Audio(), new Audio()] : [];
const eq = { bass: 0, mid: 0, treble: 0 };
function start() {
  if (ctx) return; ctx = new AudioContext(); bus = ctx.createGain(); out = ctx.createGain(); an = ctx.createAnalyser(); an.fftSize = 256; an.smoothingTimeConstant = .7; buf = new Uint8Array(an.frequencyBinCount);
  const f = (type, hz) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = hz; return b; };
  low = f('lowshelf', 160); mid = f('peaking', 1200); mid.Q.value = .7; high = f('highshelf', 5000);
  bus.connect(low).connect(mid).connect(high).connect(out).connect(an); out.connect(ctx.destination); setEq(eq);
  for (const el of decks) { const g = ctx.createGain(), fade = ctx.createGain(); ctx.createMediaElementSource(el).connect(g).connect(fade).connect(bus); nodes.set(el, { g, fade }); el.addEventListener('play', () => { if (ctx.state === 'suspended') ctx.resume(); }); }
}
export function setEq(v) {
  for (const k in eq) eq[k] = Math.max(-10, Math.min(10, +v?.[k] || 0)); if (!ctx) return; const t = ctx.currentTime;
  low.gain.setTargetAtTime(eq.bass, t, .05); mid.gain.setTargetAtTime(eq.mid, t, .05); high.gain.setTargetAtTime(eq.treble, t, .05);
  out.gain.setTargetAtTime(10 ** (-Math.max(0, eq.bass, eq.mid, eq.treble) / 20), t, .05);   // مكان للزيادة حتى ما يتشوه الصوت
}
// مستوى الأغنية: loud = { r: متوسط القوة dB, p: أعلى قمة }
export const gainOf = loud => loud && loud.p ? Math.min(10 ** ((-16 - loud.r) / 20), .98 / loud.p, 4) : 1;
export function ready(el, loud, on, secs = 0) {
  start(); if (ctx.state === 'suspended') ctx.resume(); const n = nodes.get(el), t = ctx.currentTime;
  n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(on ? gainOf(loud) : 1, t);
  n.fade.gain.cancelScheduledValues(t); n.fade.gain.setValueAtTime(secs ? 0 : 1, t); if (secs) n.fade.gain.linearRampToValueAtTime(1, t + secs);
}
export function level(el, loud, on) { const n = nodes.get(el); if (n) n.g.gain.setTargetAtTime(on ? gainOf(loud) : 1, ctx.currentTime, .6); }
export function fadeOut(el, secs) { const n = nodes.get(el), t = ctx.currentTime; n.fade.gain.cancelScheduledValues(t); n.fade.gain.setValueAtTime(n.fade.gain.value, t); n.fade.gain.linearRampToValueAtTime(0, t + secs); }
export function pulse() { if (!an) return 0; an.getByteFrequencyData(buf); let n = 0; for (let i = 1; i < 9; i++) n += buf[i]; return n / 8 / 255; }
export async function measure(blob) {
  const a = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await blob.arrayBuffer()), ch = a.getChannelData(0), two = a.numberOfChannels > 1 ? a.getChannelData(1) : ch, N = 8820, e = []; let p = 0;
  for (let i = 0; i + N <= ch.length; i += N) { let s = 0; for (let j = i; j < i + N; j++) { const x = ch[j], y = two[j]; s += x * x + y * y; const m = Math.max(Math.abs(x), Math.abs(y)); if (m > p) p = m; } e.push(s / N / 2); if (i % (N * 100) === 0) await new Promise(r => setTimeout(r)); }
  const mean = l => l.reduce((x, y) => x + y, 0) / l.length, loud = e.filter(x => x > 1e-7); if (!loud.length) return { r: -16, p: 1 };
  const m = mean(loud) / 10, top = loud.filter(x => x > m);   // نتجاهل المقاطع الهادئة حتى المقدمة ما تخدعنا
  return { r: Math.round(100 * Math.log10(mean(top))) / 10, p: Math.round(p * 1000) / 1000 };
}

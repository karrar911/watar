// ربط جهازين مباشرة (WebRTC). السيرفر الوسيط (PeerJS العام) يعرّف الجهازين على بعض بس، والبيانات تمشي بينهم مشفّرة.
// ما ينرسل أي شي من المكتبة قبل ما يثبت كل طرف إنه يعرف الرمز.
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', BROKER = 'wss://0.peerjs.com/peerjs';
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const wait = ms => new Promise(r => setTimeout(r, ms));

export function newCode() { let s = ''; while (s.length < 10) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) s += ABC[b % 31]; } return s; }
export const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
export const showCode = s => s.slice(0, 5) + '-' + s.slice(5);
export async function derive(code) {
  const k = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('watar-link-v1'), iterations: 310000 }, k, 512);
  return { room: hex(b.slice(0, 16)), key: hex(b.slice(32)) };
}

// cfg: { room, key, role: 'a'|'b', token }
export function createLink(cfg, on) {
  const host = cfg.role === 'a', me = `watar-${cfg.room}-${cfg.role}`, peer = `watar-${cfg.room}-${host ? 'b' : 'a'}`;
  let ws, pc, ctl, files, ready = false, dead = false, beat, offerT, retryT, pingT, heard = 0, buf = '', nonce, offer, offerAt = 0, cid, off = 0, pings = [], tries = 0;
  const api = { send, now: () => Date.now() + off, get ready() { return ready; }, get files() { return files; }, get rtt() { return pings.length ? Math.min(...pings.map(p => p.rtt)) : 0; }, stop, wake };

  function signal(type, payload) { if (ws?.readyState === 1) ws.send(JSON.stringify({ type, payload, dst: peer })); }
  function openWs() {
    if (dead || ready || ws && ws.readyState < 2) return;
    clearTimeout(retryT); const w = ws = new WebSocket(`${BROKER}?key=peerjs&id=${me}&token=${cfg.token}&version=1.5.4`);
    w.onmessage = e => { let d; try { d = JSON.parse(e.data); } catch { return; } if (w === ws) onSignal(d).catch(x => console.warn('link', x)); };
    w.onclose = () => { if (w !== ws) return; ws = null; clearInterval(beat); clearInterval(offerT); if (!dead && !ready) retryT = setTimeout(openWs, Math.min(30000, 2000 * 2 ** tries++)); };
    beat = setInterval(() => w.readyState === 1 && w.send('{"type":"HEARTBEAT"}'), 5000);
  }
  async function onSignal(d) {
    if (d.type === 'OPEN') { tries = 0; on.state('waiting'); if (!host) { await makeOffer(); clearInterval(offerT); offerT = setInterval(makeOffer, 7000); } }
    else if (d.type === 'OFFER' && host && d.src === peer && !ready) {
      if (cid === d.payload.connectionId && pc) return;
      const p = newPc(); cid = d.payload.connectionId; p.ondatachannel = e => use(e.channel);
      await p.setRemoteDescription(d.payload.sdp); await p.setLocalDescription(); await gathered(p);
      if (p === pc) signal('ANSWER', { sdp: p.localDescription, type: 'data', connectionId: cid });
    } else if (d.type === 'ANSWER' && !host && d.src === peer && d.payload.connectionId === cid && pc?.signalingState === 'have-local-offer') await pc.setRemoteDescription(d.payload.sdp);
  }
  async function makeOffer() {
    if (ready || dead || pc?.connectionState === 'connecting' && pc.signalingState === 'stable' && Date.now() - offerAt < 20000) return;
    if (!pc || !offer || pc.signalingState !== 'have-local-offer' || Date.now() - offerAt > 60000) {
      const p = newPc(); offer = null; offerAt = Date.now(); cid = 'dc_' + Math.random().toString(36).slice(2, 13);
      use(p.createDataChannel('ctl')); use(p.createDataChannel('files'));
      await p.setLocalDescription(); await gathered(p); if (p !== pc) return; offer = p.localDescription;
    }
    signal('OFFER', { sdp: offer, type: 'data', connectionId: cid, label: cid, reliable: true, serialization: 'json' });
  }
  const gathered = p => Promise.race([wait(2500), new Promise(r => { const f = () => p.iceGatheringState === 'complete' && r(); p.addEventListener('icegatheringstatechange', f); f(); })]);
  function newPc() {
    drop(); const p = pc = new RTCPeerConnection(ICE); nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
    p.onconnectionstatechange = () => { if (p === pc && ['failed', 'closed'].includes(p.connectionState)) lost(); };
    return p;
  }
  function use(ch) {
    if (ch.label === 'files') { files = ch; ch.binaryType = 'arraybuffer'; ch.bufferedAmountLowThreshold = 262144; ch.onmessage = e => ready && on.file(e.data); return; }
    ctl = ch; buf = ''; ch.onclose = () => ch === ctl && lost();
    const hello = () => raw({ k: 'hello', nonce }); ch.onopen = hello; if (ch.readyState === 'open') hello();
    let chain = Promise.resolve();
    ch.onmessage = e => { heard = Date.now(); buf += e.data.slice(1); if (e.data[0] === '0') return; const s = buf; buf = ''; let m; try { m = JSON.parse(s); } catch { return; } if (m.k === 'ping' || m.k === 'pong') return clock(m); chain = chain.then(() => ch === ctl && onCtl(m)).catch(x => console.warn('link', x)); };
  }
  // إثبات الرمز مربوط ببصمة التشفير، حتى ما يگدر الوسيط يدخل بالنص
  const print = d => d.sdp.match(/a=fingerprint:(\S+ \S+)/i)[1].toUpperCase();
  async function proof(role, n1, n2) {
    const prints = host ? print(pc.localDescription) + print(pc.remoteDescription) : print(pc.remoteDescription) + print(pc.localDescription);
    const k = await crypto.subtle.importKey('raw', enc.encode(cfg.key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return hex(await crypto.subtle.sign('HMAC', k, enc.encode([role, n1, n2, prints].join('|'))));
  }
  let theirs = '';
  async function onCtl(m) {
    if (m.k === 'hello') { theirs = m.nonce; raw({ k: 'proof', v: await proof(cfg.role, nonce, theirs) }); return; }
    if (m.k === 'proof') {
      if (!theirs || m.v !== await proof(host ? 'b' : 'a', theirs, nonce)) { on.state('denied'); return lost(); }
      ready = true; heard = Date.now(); clearInterval(offerT); clearInterval(beat); const w = ws; ws = null; w?.close();
      pings = []; clearInterval(pingT); let n = 0; const tick = () => { if (Date.now() - heard > 14000) return lost(); if (n++ < 10 || n % 4 === 0) raw({ k: 'ping', a: Date.now() }); };
      tick(); pingT = setInterval(tick, 700); raw({ k: 'ok' }); return;
    }
    if (m.k === 'ok') { if (!ready) return; on.state('ready'); return; }
    if (m.k === 'gone') return lost();
    if (ready) await on.message(m);
  }
  function clock(m) {
    if (!ready) return;
    if (m.k === 'ping') return raw({ k: 'pong', a: m.a, b: Date.now() });
    const t = Date.now(), rtt = t - m.a; pings.push({ rtt, off: m.b - (m.a + rtt / 2), t }); pings = pings.slice(-12);
    if (!host) off = pings.reduce((x, y) => y.rtt < x.rtt ? y : x).off;   // ساعة الجهاز الأول هي المرجع
  }
  function raw(o) {
    if (ctl?.readyState !== 'open') return false; const s = JSON.stringify(o);
    for (let i = 0; i < s.length || i === 0; i += 12000) ctl.send((i + 12000 >= s.length ? '1' : '0') + s.slice(i, i + 12000));
    return true;
  }
  function send(o) { return ready && raw(o); }
  function drop() { const p = pc, c = ctl; pc = ctl = files = null; theirs = ''; clearInterval(pingT); if (c) c.onclose = null; try { p?.close(); } catch { /* مسدود */ } }
  function lost() { const was = ready; ready = false; drop(); offer = null; if (was) on.state('lost'); if (!dead) { clearTimeout(retryT); if (ws?.readyState !== 1) retryT = setTimeout(openWs, 600); } }
  function stop() { dead = true; raw({ k: 'gone' }); clearTimeout(retryT); clearInterval(beat); clearInterval(offerT); const w = ws; ws = null; w?.close(); ready = false; setTimeout(drop, 200); }
  function wake() { if (dead) return; if (ready) return raw({ k: 'ping', a: Date.now() }); tries = 0; ws?.readyState === 1 ? host || makeOffer() : openWs(); }
  addEventListener('pagehide', () => raw({ k: 'gone' }));
  openWs(); return api;
}

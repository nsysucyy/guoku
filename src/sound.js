// 蓋章的「咚」和開票的「答」。用程式產生，不用下載音檔。
let ctx = null;
export const sound = { on: true };
function ac() { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; } catch { return null; } }
function hit(freq, end, dur, vol, type = 'sine') {
  if (!sound.on) return; const a = ac(); if (!a) return;
  const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(end, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
}
export const stamp = () => { hit(150, 45, 0.16, 0.5); hit(900, 200, 0.03, 0.12, 'square'); try { navigator.vibrate?.(18); } catch { /* 沒有震動 */ } };
export const tick = () => hit(1300, 900, 0.025, 0.04, 'triangle');
export const gavel = () => { hit(320, 90, 0.18, 0.4, 'triangle'); };

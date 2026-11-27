let ctx = null, master = null, hum = null, muted = false;
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
function tone(freq, dur, { type = 'sine', vol = 0.2, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay; const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
export const sfx = {
  hover() { tone(880, 0.05, { vol: 0.05, type: 'triangle' }); },
  select() { tone(520, 0.08, { vol: 0.15, type: 'triangle' }); tone(780, 0.1, { vol: 0.12, type: 'triangle', delay: 0.06 }); },
  good() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { vol: 0.14, type: 'triangle', delay: i * 0.08 })); },
  bad() { tone(220, 0.25, { vol: 0.16, type: 'sawtooth', slide: 0.7 }); tone(165, 0.3, { vol: 0.1, type: 'square', delay: 0.12, slide: 0.8 }); },
  locked() { tone(180, 0.12, { vol: 0.12, type: 'square' }); },
  whoosh() {
    if (!ctx || muted) return;
    const n = ctx.sampleRate * 0.5; const b = ctx.createBuffer(1, n, ctx.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / n) * Math.PI);
    const s = ctx.createBufferSource(); s.buffer = b; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(300, ctx.currentTime); f.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + 0.45);
    const g = ctx.createGain(); g.gain.value = 0.25; s.connect(f); f.connect(g); g.connect(master); s.start();
  },
  fanfare() { [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, { vol: 0.13, type: 'triangle', delay: i * 0.11 })); },
};
export function startHum() {
  if (!ctx || hum) return;
  const n = ctx.sampleRate * 2; const b = ctx.createBuffer(1, n, ctx.sampleRate); const d = b.getChannelData(0); let last = 0;
  for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3; }
  const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
  const g = ctx.createGain(); g.gain.value = muted ? 0 : 0.05; s.connect(f); f.connect(g); g.connect(master); s.start(); hum = g;
}
export function setMuted(m) { muted = m; if (hum) hum.gain.value = m ? 0 : 0.05; }
export function isMuted() { return muted; }

// Minimal Web Audio API sound effects (zero external assets)
let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export const sfx = {
  join() {
    tone(520, 0.1, 'triangle', 0.07, 0);
    tone(740, 0.14, 'triangle', 0.07, 0.07);
  },
  tick() {
    tone(660, 0.05, 'sine', 0.04, 0);
  },
  correct() {
    tone(523.25, 0.12, 'triangle', 0.09, 0);
    tone(659.25, 0.12, 'triangle', 0.09, 0.09);
    tone(783.99, 0.22, 'triangle', 0.09, 0.18);
  },
  wrong() {
    tone(260, 0.16, 'sawtooth', 0.05, 0);
    tone(200, 0.22, 'sawtooth', 0.05, 0.12);
  },
  reveal() {
    tone(440, 0.1, 'sine', 0.07, 0);
    tone(587.33, 0.18, 'sine', 0.07, 0.08);
  },
  podium() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => tone(n, 0.28, 'triangle', 0.09, i * 0.11));
  },
};

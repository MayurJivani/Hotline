// Every sound is synthesised in Web Audio at runtime: no samples, nothing to license.
let ctx: AudioContext | null = null;
let muted = localStorage.getItem('hotline:mute') === '1';
export const isMuted = () => muted;
export const setMuted = (m: boolean) => { muted = m; localStorage.setItem('hotline:mute', m ? '1' : '0'); };

function audio() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
function tone(freq: number, o: { dur: number; at?: number; type?: OscillatorType; gain?: number; glide?: number }) {
  if (muted) return;
  try {
    const c = audio(), t = c.currentTime + (o.at ?? 0), osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type ?? 'square'; osc.frequency.setValueAtTime(freq, t);
    if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, t + o.dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.gain ?? 0.08, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    osc.connect(g).connect(c.destination); osc.start(t); osc.stop(t + o.dur + 0.05);
  } catch { /* no audio on this device */ }
}
function noise(dur: number, at = 0, gain = 0.2, freq = 1200) {
  if (muted) return;
  try {
    const c = audio(), t = c.currentTime + at, b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; f.type = 'bandpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(c.destination); src.start(t);
  } catch { /* no audio */ }
}

/** Game-show cues: the sting, the drumroll, the ding, the buzzer, the till. */
export const sfx = {
  tap: () => tone(1200, { dur: 0.05, gain: 0.04 }),
  lock: () => { tone(660, { dur: 0.08 }); tone(990, { dur: 0.12, at: 0.07 }); },
  sting: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, { dur: 0.25, at: i * 0.09, type: 'sawtooth', gain: 0.06 })),
  drum: () => { for (let i = 0; i < 14; i++) noise(0.06, i * 0.05, 0.12 + i * 0.01, 300); },
  ding: () => { tone(1318, { dur: 0.5, type: 'triangle', gain: 0.12 }); tone(1760, { dur: 0.6, at: 0.08, type: 'triangle', gain: 0.08 }); },
  buzz: () => { tone(110, { dur: 0.5, type: 'sawtooth', gain: 0.12 }); tone(116, { dur: 0.5, type: 'sawtooth', gain: 0.1 }); },
  betray: () => { tone(880, { dur: 0.6, type: 'sawtooth', gain: 0.08, glide: 110 }); noise(0.4, 0.1, 0.25, 2500); },
  cash: () => { tone(2093, { dur: 0.08, type: 'triangle' }); tone(2637, { dur: 0.25, at: 0.08, type: 'triangle' }); noise(0.15, 0, 0.1, 5000); },
  tick: () => tone(1500, { dur: 0.03, gain: 0.05 }),
  fanfare: () => [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, { dur: 0.3, at: i * 0.14, type: 'sawtooth', gain: 0.06 })),
  ring: () => { for (let i = 0; i < 6; i++) tone(i % 2 ? 480 : 440, { dur: 0.06, at: i * 0.07, gain: 0.05 }); },
};

export const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };

// Kurze Soundeffekte, direkt mit der Web Audio API erzeugt – keine Audiodateien nötig.

import type { Sfx, SoundPort } from '../app/ports.ts';

let ctx: AudioContext | null = null;
let enabled = true;

function setSoundEnabled(on: boolean) {
  enabled = on;
}

function audio(): AudioContext | null {
  if (!enabled) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Ein Ton, der ausklingt; `attack` blendet ihn weich ein, `endFreq` lässt ihn gleiten */
function tone(a: AudioContext, freq: number, start: number, dur: number, type: OscillatorType, vol: number, { endFreq, attack }: { endFreq?: number; attack?: number } = {}) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  if (attack) {
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + attack);
  } else g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(a.destination);
  o.start(start);
  o.stop(start + dur + 0.02);
}

/** Kurzer, ausklingender Rauschimpuls durch einen Bandpass */
function noise(a: AudioContext, start: number, freq: number, vol: number, dur: number) {
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(start);
}

/** Weicher Tastenklick (die Leertaste tiefer), jedes Mal leicht anders: Ein immer gleicher Klick nervt am schnellsten */
function click(a: AudioContext, t: number, space: boolean) {
  const vary = 0.94 + Math.random() * 0.12;
  noise(a, t, (space ? 1100 : 1900) * vary, 0.3, 0.022);
  tone(a, (space ? 120 : 175) * vary, t, 0.05, 'sine', 0.11, { endFreq: (space ? 80 : 110) * vary });
}

/** Eine Lampe geht an: leiser Zweiklang, je Lampe höher */
function lamp(a: AudioContext, t: number, low: number, high: number) {
  tone(a, low, t, 0.22, 'sine', 0.04, { attack: 0.01 });
  tone(a, high, t + 0.06, 0.28, 'sine', 0.03, { attack: 0.01 });
}

function play(s: Sfx) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  switch (s) {
    case 'key':
    case 'space':
      click(a, t, s === 'space');
      break;
    case 'error': // freundlich, aber auch aus kleinen Lautsprechern gut zu hören: fallender Ton mit kurzem Rauschen
      noise(a, t, 650, 0.2, 0.05);
      tone(a, 370, t, 0.15, 'triangle', 0.08, { endFreq: 233, attack: 0.004 });
      break;
    case 'lamp1':
      lamp(a, t, 587, 880);
      break;
    case 'lamp2':
      lamp(a, t, 659, 988);
      break;
    case 'lamp3':
      lamp(a, t, 880, 1319);
      break;
    case 'segment':
      tone(a, 660, t, 0.08, 'triangle', 0.08, { endFreq: 990 });
      break;
    case 'done':
      [523, 659, 784].forEach((f, i) => tone(a, f, t + i * 0.09, 0.18, 'triangle', 0.12));
      break;
    case 'badge':
      [784, 988, 1175, 1568].forEach((f, i) => tone(a, f, t + i * 0.07, 0.25, 'sine', 0.1));
      break;
    case 'message':
      // leises Funk-Pling: zwei kurze Töne aufwärts
      [988, 1319].forEach((f, i) => tone(a, f, t + i * 0.08, 0.12, 'sine', 0.06));
      break;
    case 'fail':
      [392, 330, 262].forEach((f, i) => tone(a, f, t + i * 0.12, 0.2, 'triangle', 0.08));
      break;
  }
}

export const webAudioSound: SoundPort = { play, setEnabled: setSoundEnabled };

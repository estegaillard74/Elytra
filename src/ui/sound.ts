import type { Cue } from '../core/cues';

/**
 * Sons du jeu, entièrement fabriqués par le code (Web Audio) : aucun fichier à charger, aucune licence.
 * Deux réglages gardés sur l'appareil : les effets et l'ambiance (brise, grillons).
 * Les navigateurs n'autorisent le son qu'après un toucher : tout démarre au premier.
 */

const KEY = 'elytra.sons';
export interface SoundSettings {
  /** Volume des effets, de 0 à 100. */
  effets: number;
  /** Volume de l'ambiance, de 0 à 100. */
  ambiance: number;
}
const DEFAULTS: SoundSettings = { effets: 70, ambiance: 30 };

function readSettings(): SoundSettings {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundSettings>;
    const pick = (x: unknown, d: number) => (typeof x === 'number' && x >= 0 && x <= 100 ? x : d);
    return { effets: pick(v.effets, DEFAULTS.effets), ambiance: pick(v.ambiance, DEFAULTS.ambiance) };
  } catch {
    return { ...DEFAULTS };
  }
}

let settings: SoundSettings | null = null;
export function soundSettings(): SoundSettings {
  return (settings ??= readSettings());
}

export function setSoundSettings(next: SoundSettings): void {
  settings = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // stockage indisponible : le réglage vaut pour cette fois seulement
  }
  applyVolumes();
}

/** 0–100 vers un gain qui suit l'oreille (50 paraît deux fois moins fort que 100). */
const gainOf = (v: number) => (v / 100) ** 2;

// ---------- Briques ----------

interface Tone {
  /** Début, après le début du son (secondes). */
  at?: number;
  dur: number;
  /** Fréquence, ou glissement [départ, arrivée]. */
  f: number | [number, number];
  type?: OscillatorType;
  vol: number;
  attack?: number;
}

function tone(ctx: BaseAudioContext, out: AudioNode, t0: number, n: Tone): void {
  const t = t0 + (n.at ?? 0);
  const [f1, f2] = Array.isArray(n.f) ? n.f : [n.f, n.f];
  const o = ctx.createOscillator();
  o.type = n.type ?? 'sine';
  o.frequency.setValueAtTime(f1, t);
  if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t + n.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(n.vol, t + (n.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + n.dur + 0.02);
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseBuffers.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, b);
  }
  return b;
}

/** Souffle filtré autour d'une fréquence (croquer, balayer, coup…). */
function noise(ctx: BaseAudioContext, out: AudioNode, t0: number, n: { at?: number; dur: number; f: number | [number, number]; q?: number; vol: number }): void {
  const t = t0 + (n.at ?? 0);
  const [f1, f2] = Array.isArray(n.f) ? n.f : [n.f, n.f];
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = n.q ?? 1;
  filter.frequency.setValueAtTime(f1, t);
  if (f2 !== f1) filter.frequency.exponentialRampToValueAtTime(f2, t + n.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(n.vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
  src.connect(filter).connect(g).connect(out);
  src.start(t, Math.random());
  src.stop(t + n.dur + 0.02);
}

/** Suite de notes façon marimba (sinus + une octave au-dessus, très courte). */
function marimba(ctx: BaseAudioContext, out: AudioNode, t: number, notes: number[], step: number, vol = 0.3, dur = 0.35): void {
  notes.forEach((f, k) => {
    tone(ctx, out, t, { at: k * step, dur, f, vol });
    tone(ctx, out, t, { at: k * step, dur: 0.08, f: f * 4, vol: vol * 0.25 });
  });
}

// notes (Hz)
const C5 = 523.25, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880, C6 = 1046.5, E6 = 1318.5, G4 = 392, E4 = 329.63, C4 = 261.63;

let dropRun = 0;
let lastDrop = -9;

/** La recette de chaque son. */
export const CUES: Record<Cue, (ctx: BaseAudioContext, out: AudioNode, t: number) => void> = {
  tap: (c, o, t) => tone(c, o, t, { dur: 0.06, f: [620, 420], vol: 0.18 }),
  refus: (c, o, t) => {
    tone(c, o, t, { dur: 0.12, f: 220, type: 'triangle', vol: 0.3 });
    tone(c, o, t, { at: 0.11, dur: 0.18, f: 175, type: 'triangle', vol: 0.3 });
  },
  achat: (c, o, t) => marimba(c, o, t, [G5, E5], 0.07, 0.25, 0.2),
  piece: (c, o, t) => {
    tone(c, o, t, { dur: 0.08, f: 1318, type: 'triangle', vol: 0.22 });
    tone(c, o, t, { at: 0.07, dur: 0.35, f: 1760, type: 'triangle', vol: 0.25 });
  },
  poser: (c, o, t) => {
    tone(c, o, t, { dur: 0.13, f: [300, 110], vol: 0.45 });
    noise(c, o, t, { dur: 0.07, f: 900, vol: 0.15 });
  },
  manger: (c, o, t) => [0, 0.1, 0.2].forEach((at) => noise(c, o, t, { at, dur: 0.07, f: [2600, 1200], q: 1.5, vol: 0.9 })),
  nettoyer: (c, o, t) => {
    noise(c, o, t, { dur: 0.22, f: [900, 4200], q: 0.8, vol: 0.3 });
    tone(c, o, t, { at: 0.16, dur: 0.25, f: C6, vol: 0.16 });
  },
  ponte: (c, o, t) => {
    tone(c, o, t, { dur: 0.16, f: [260, 520], vol: 0.35 });
    marimba(c, o, t + 0.14, [E5, G5], 0.1, 0.25);
  },
  eclosion: (c, o, t) => {
    [0, 0.12, 0.2].forEach((at) => noise(c, o, t, { at, dur: 0.04, f: 3200, q: 2, vol: 0.5 }));
    marimba(c, o, t + 0.3, [C5, E5, G5, C6], 0.09, 0.3, 0.45);
  },
  decouverte: (c, o, t) => marimba(c, o, t, [G5, A5, E6], 0.1, 0.22, 0.5),
  entrainer: (c, o, t) => marimba(c, o, t, [C5, D5, G5], 0.07, 0.26),
  adieu: (c, o, t) => [E5, D5, C5, G4].forEach((f, k) => tone(c, o, t, { at: k * 0.28, dur: 0.7, f, vol: 0.22, attack: 0.04 })),
  depart: (c, o, t) => {
    [0, 0.18].forEach((at) => tone(c, o, t, { at, dur: 0.12, f: G4, type: 'triangle', vol: 0.32 }));
    tone(c, o, t, { at: 0.36, dur: 0.35, f: G5, type: 'triangle', vol: 0.34 });
  },
  sprint: (c, o, t) => {
    noise(c, o, t, { dur: 0.45, f: [500, 3800], q: 0.9, vol: 0.4 });
    tone(c, o, t, { dur: 0.35, f: [260, 880], type: 'triangle', vol: 0.18 });
  },
  coup: (c, o, t) => {
    tone(c, o, t, { dur: 0.16, f: [210, 70], vol: 0.6 });
    noise(c, o, t, { dur: 0.09, f: 1500, q: 0.8, vol: 0.4 });
  },
  touche: (c, o, t) => {
    tone(c, o, t, { dur: 0.2, f: [140, 55], vol: 0.6 });
    noise(c, o, t, { dur: 0.1, f: 600, q: 0.8, vol: 0.4 });
  },
  gros: (c, o, t) => {
    tone(c, o, t, { dur: 0.3, f: [170, 45], vol: 0.75 });
    noise(c, o, t, { dur: 0.16, f: [1800, 500], q: 0.7, vol: 0.55 });
  },
  alerte: (c, o, t) => [0, 0.13].forEach((at) => tone(c, o, t, { at, dur: 0.1, f: A5, type: 'triangle', vol: 0.22 })),
  talent: (c, o, t) => {
    tone(c, o, t, { dur: 0.22, f: [320, 980], type: 'triangle', vol: 0.3 });
    noise(c, o, t, { at: 0.04, dur: 0.2, f: [900, 3600], q: 1, vol: 0.25 });
  },
  chute: (c, o, t) => tone(c, o, t, { dur: 0.5, f: [620, 120], type: 'triangle', vol: 0.3 }),
  vague: (c, o, t) => marimba(c, o, t, [G4, C5, G5], 0.12, 0.3, 0.4),
  esquive: (c, o, t) => noise(c, o, t, { dur: 0.2, f: [2800, 700], q: 1.2, vol: 0.7 }),
  victoire: (c, o, t) => {
    marimba(c, o, t, [C5, E5, G5, C6], 0.11, 0.3, 0.4);
    [C5, E5, G5, C6].forEach((f) => tone(c, o, t, { at: 0.5, dur: 0.9, f, type: 'triangle', vol: 0.1, attack: 0.02 }));
  },
  defaite: (c, o, t) => [G4, E4, C4].forEach((f, k) => tone(c, o, t, { at: k * 0.17, dur: 0.4, f, type: 'triangle', vol: 0.26, attack: 0.01 })),
  bip: (c, o, t) => tone(c, o, t, { dur: 0.14, f: 440, type: 'triangle', vol: 0.3 }),
  partez: (c, o, t) => tone(c, o, t, { dur: 0.4, f: 880, type: 'triangle', vol: 0.34 }),
  goutte: (c, o, t) => {
    // des gouttes bues à la suite montent la gamme
    dropRun = t - lastDrop < 0.7 ? Math.min(9, dropRun + 1) : 0;
    lastDrop = t;
    const f = 620 * 2 ** (dropRun / 9);
    tone(c, o, t, { dur: 0.12, f: [f, f * 1.4], vol: 0.2 });
  },
  saut: (c, o, t) => tone(c, o, t, { dur: 0.25, f: [240, 820], vol: 0.32 }),
  langue: (c, o, t) => tone(c, o, t, { dur: 0.2, f: [900, 180], type: 'sawtooth', vol: 0.18 }),
  depasse: (c, o, t) => tone(c, o, t, { dur: 0.13, f: [520, 780], vol: 0.2 }),
};

// ---------- Moteur ----------

let ctx: AudioContext | null = null;
let effects: GainNode | null = null;
let ambience: GainNode | null = null;
let chirpTimer = 0;

function applyVolumes(): void {
  if (!ctx) return;
  const s = soundSettings();
  effects?.gain.setTargetAtTime(gainOf(s.effets), ctx.currentTime, 0.02);
  ambience?.gain.setTargetAtTime(gainOf(s.ambiance), ctx.currentTime, 0.1);
}

function start(): void {
  if (ctx || typeof AudioContext === 'undefined') return;
  ctx = new AudioContext();
  const limiter = ctx.createDynamicsCompressor();
  limiter.connect(ctx.destination);
  effects = ctx.createGain();
  ambience = ctx.createGain();
  effects.gain.value = ambience.gain.value = 0;
  effects.connect(limiter);
  ambience.connect(limiter);
  breeze(ctx, ambience);
  chirpTimer = window.setTimeout(chirpLoop, 2500);
  applyVolumes();
}

/** Brise légère : souffle grave dont la force va et vient lentement. */
function breeze(c: AudioContext, out: AudioNode): void {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.loop = true;
  const low = c.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 420;
  const g = c.createGain();
  g.gain.value = 0.16;
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.07;
  const depth = c.createGain();
  depth.gain.value = 0.08;
  lfo.connect(depth).connect(g.gain);
  src.connect(low).connect(g).connect(out);
  src.start();
  lfo.start();
}

/** Un grillon au loin : quelques « cri-cri », puis un silence de quelques secondes. */
export function chirp(c: BaseAudioContext, out: AudioNode, t: number): void {
  const f = 3900 + Math.random() * 700;
  const calls = 2 + Math.floor(Math.random() * 3);
  for (let k = 0; k < calls; k++) {
    for (let p = 0; p < 3; p++) tone(c, out, t, { at: k * 0.34 + p * 0.045, dur: 0.04, f, vol: 0.05, attack: 0.008 });
  }
}

function chirpLoop(): void {
  if (ctx?.state === 'running' && ambience && soundSettings().ambiance > 0) chirp(ctx, ambience, ctx.currentTime + 0.05);
  chirpTimer = window.setTimeout(chirpLoop, 3000 + Math.random() * 6000);
}

const lastPlayed: Partial<Record<Cue, number>> = {};

export function playCue(cue: Cue): void {
  if (!ctx || !effects || soundSettings().effets === 0 || document.visibilityState === 'hidden') return;
  const now = performance.now();
  if (now - (lastPlayed[cue] ?? -Infinity) < 60) return;
  lastPlayed[cue] = now;
  CUES[cue](ctx, effects, ctx.currentTime + 0.01);
}

/** À appeler une fois au lancement : le son démarre au premier toucher et se tait quand le jeu est caché. */
export function initSound(): void {
  const wake = () => {
    start();
    // iPhone : le son peut aussi être « interrompu » (appel, Siri) ; un toucher le relance
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  };
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.visibilityState === 'hidden') void ctx.suspend().catch(() => undefined);
    else void ctx.resume().catch(() => undefined);
  });
  window.addEventListener('pagehide', () => clearTimeout(chirpTimer));
}

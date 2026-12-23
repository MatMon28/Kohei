import workEndSoundUrl from '../assets/sounds/work-end.wav';
import workStartSoundUrl from '../assets/sounds/work-start.wav';

/**
 * Offline-first Web Audio API acoustic cues for Focus Mode timers.
 * Produces short crisp countdown beeps at 3s / 2s / 1s and plays bundled WAV bells
 * for Tabata start/end and Timer end. Never flashes the screen and never loops.
 */

let sharedAudioCtx: AudioContext | null = null;
let masterBus: AudioNode | null = null;
let externalAudioMuted = false;

type SoundKey = 'start' | 'end';
const SOUND_URLS: Record<SoundKey, string> = {
  start: workStartSoundUrl,
  end: workEndSoundUrl,
};
const decodedBuffers: Partial<Record<SoundKey, AudioBuffer>> = {};
const pendingDecodes: Partial<Record<SoundKey, Promise<AudioBuffer | null>>> = {};

/**
 * Strictly mutes/unmutes all Timer and Tabata cues when Coach Music is actively playing.
 */
export function setExternalAudioMuted(muted: boolean): void {
  externalAudioMuted = Boolean(muted);
}

export function isExternalAudioMuted(): boolean {
  return externalAudioMuted;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
      masterBus = null;
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => { /* user gesture may be needed */ });
  }
  return sharedAudioCtx;
}

/**
 * Master loudness chain (`masterGain -> DynamicsCompressor -> destination`)
 * so Timer and Tabata cues cut cleanly through a noisy gym floor without clipping.
 */
function getMasterDestination(ctx: AudioContext): AudioNode {
  if (masterBus && sharedAudioCtx === ctx) return masterBus;
  try {
    const masterGain = ctx.createGain();
    masterGain.gain.value = 1.85;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(10, ctx.currentTime);
      compressor.ratio.setValueAtTime(8, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
    } else {
      masterGain.connect(ctx.destination);
    }
    masterBus = masterGain;
    return masterGain;
  } catch {
    return ctx.destination;
  }
}

/** Plays a single short crisp countdown warning beep (used at 3s, 2s, 1s remaining before start). */
export function playCountdownBeep(muted: boolean, ignoreExternalMute = false): void {
  if (muted || (!ignoreExternalMute && externalAudioMuted)) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const dest = getMasterDestination(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1046.5, now); // C6 cuts through gym floor noise
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.45, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.14);
  } catch { /* ignore audio errors in restricted environments */ }
}

/** Plays a crisp 0.45s 1000 Hz floor-music start beep (sine + subtle triangle blend). */
export function playFloorMusicBeep(ignoreExternalMute = true): void {
  if (!ignoreExternalMute && externalAudioMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const dest = getMasterDestination(ctx);
    const now = ctx.currentTime;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.55, now + 0.008);
    env.gain.setValueAtTime(0.55, now + 0.43);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    env.connect(dest);

    const sineOsc = ctx.createOscillator();
    const sineGain = ctx.createGain();
    sineOsc.type = 'sine';
    sineOsc.frequency.setValueAtTime(1000, now);
    sineGain.gain.value = 0.85;
    sineOsc.connect(sineGain);
    sineGain.connect(env);

    const triOsc = ctx.createOscillator();
    const triGain = ctx.createGain();
    triOsc.type = 'triangle';
    triOsc.frequency.setValueAtTime(1000, now);
    triGain.gain.value = 0.15;
    triOsc.connect(triGain);
    triGain.connect(env);

    sineOsc.start(now);
    triOsc.start(now);
    sineOsc.stop(now + 0.46);
    triOsc.stop(now + 0.46);
  } catch { /* ignore audio errors in restricted environments */ }
}

function ensureBufferLoaded(ctx: AudioContext, key: SoundKey): Promise<AudioBuffer | null> {
  if (decodedBuffers[key]) return Promise.resolve(decodedBuffers[key]);
  const existing = pendingDecodes[key];
  if (existing) return existing;
  if (typeof fetch !== 'function') return Promise.resolve(null);

  const task = fetch(SOUND_URLS[key])
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((buf) => ctx.decodeAudioData(buf))
    .then((decoded) => {
      decodedBuffers[key] = decoded;
      return decoded;
    })
    .catch(() => null)
    .finally(() => {
      delete pendingDecodes[key];
    });

  pendingDecodes[key] = task;
  return task;
}

function playBundledBell(key: SoundKey, muted: boolean): void {
  if (muted || externalAudioMuted) return;
  const ctx = getAudioContext();
  if (ctx) {
    const cached = decodedBuffers[key];
    if (cached) {
      try {
        const dest = getMasterDestination(ctx);
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = cached;
        gain.gain.value = 0.9;
        source.connect(gain);
        gain.connect(dest);
        source.start(ctx.currentTime);
        return;
      } catch { /* fall through to HTMLAudioElement fallback */ }
    }
    void ensureBufferLoaded(ctx, key);
  }

  // Immediate fallback if buffer is still decoding on first interaction
  try {
    if (typeof Audio !== 'undefined') {
      const el = new Audio(SOUND_URLS[key]);
      el.volume = 1;
      void el.play().catch(() => { /* ignore autoplay restrictions */ });
    }
  } catch { /* ignore audio errors in restricted environments */ }
}

/**
 * Plays the bundled work-start boxing bell (`work-start.wav`)
 * to signal the start of a Work interval or the end of a Timer countdown.
 */
export function playWorkStartBell(muted: boolean): void {
  playBundledBell('start', muted);
}

/**
 * Plays the bundled work-end bell (`work-end.wav`)
 * when a Tabata Work interval or session finishes.
 */
export function playWorkEndChime(muted: boolean): void {
  playBundledBell('end', muted);
}

/** Warm up AudioContext and preload bell buffers inside a user gesture handler. */
export function unlockFocusAudio(): void {
  const ctx = getAudioContext();
  if (ctx) {
    void ensureBufferLoaded(ctx, 'start');
    void ensureBufferLoaded(ctx, 'end');
  }
}

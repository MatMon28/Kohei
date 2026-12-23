/**
 * Lightweight, memory-cached audio waveform peak sampler for Coach Music timeline previews.
 * Decodes audio via Web Audio API when available and falls back gracefully to a calm curve.
 */

const DEFAULT_WAVEFORM_BARS = 56;
const MAX_CACHED_TRACKS = 40;
const MAX_SAMPLES_PER_BUCKET = 512;

export const FALLBACK_WAVEFORM_PEAKS: readonly number[] = Array.from(
  { length: DEFAULT_WAVEFORM_BARS },
  (_, i) => {
    const t = i / Math.max(1, DEFAULT_WAVEFORM_BARS - 1);
    const env = Math.sin(t * Math.PI);
    const wave = 0.55 + 0.3 * Math.sin(i * 0.72) + 0.15 * Math.cos(i * 1.45);
    return Math.round(Math.max(0.16, Math.min(0.95, 0.22 + env * 0.65 * wave)) * 1000) / 1000;
  },
);

const peakCache = new Map<string, number[]>();

/** Computes normalized `[0.12, 1]` envelope bars from a single PCM channel. */
export function extractWaveformPeaksFromChannel(
  samples: Float32Array,
  barCount: number = DEFAULT_WAVEFORM_BARS,
): number[] {
  const count = Math.max(8, Math.min(128, Math.floor(barCount)));
  if (!samples.length) return Array.from({ length: count }, () => 0.2);

  const raw = new Float32Array(count);
  const blockSize = samples.length / count;
  let maxPeak = 0;

  for (let i = 0; i < count; i += 1) {
    const start = Math.floor(i * blockSize);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor((i + 1) * blockSize)));
    const span = end - start;
    const stride = Math.max(1, Math.floor(span / MAX_SAMPLES_PER_BUCKET));
    let sumSq = 0;
    let peak = 0;
    let n = 0;
    for (let j = start; j < end; j += stride) {
      const v = Math.abs(samples[j]);
      if (v > peak) peak = v;
      sumSq += v * v;
      n += 1;
    }
    const rms = n > 0 ? Math.sqrt(sumSq / n) : 0;
    // Blend RMS and peak so percussive hits stay distinct while quiet phrases stay readable
    const energy = rms * 0.65 + peak * 0.35;
    raw[i] = energy;
    if (energy > maxPeak) maxPeak = energy;
  }

  if (maxPeak <= 0.0001) {
    return Array.from({ length: count }, () => 0.14);
  }

  const out: number[] = new Array(count);
  for (let i = 0; i < count; i += 1) {
    const norm = Math.pow(raw[i] / maxPeak, 0.8);
    out[i] = Math.round(Math.max(0.12, Math.min(1, norm)) * 1000) / 1000;
  }
  return out;
}

export function getCachedWaveformPeaks(
  trackId: string,
  barCount: number = DEFAULT_WAVEFORM_BARS,
): number[] | null {
  return peakCache.get(`${trackId}:${barCount}`) ?? null;
}

function storeCachedWaveformPeaks(key: string, peaks: number[]): void {
  if (peakCache.size >= MAX_CACHED_TRACKS && !peakCache.has(key)) {
    const oldest = peakCache.keys().next().value;
    if (oldest !== undefined) peakCache.delete(oldest);
  }
  peakCache.set(key, peaks);
}

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { webkitAudioContext?: AudioContextCtor };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Decodes an audio Blob or local URI into normalized waveform peaks and caches the result.
 * Always closes its AudioContext and falls back to `FALLBACK_WAVEFORM_PEAKS` on any error.
 */
export async function loadTrackWaveformPeaks(
  trackId: string,
  source: { blob?: Blob | null; uri?: string | null },
  barCount: number = DEFAULT_WAVEFORM_BARS,
): Promise<number[]> {
  const cacheKey = `${trackId}:${barCount}`;
  const cached = peakCache.get(cacheKey);
  if (cached) return cached;

  const Ctor = getAudioContextCtor();
  if (!Ctor) return [...FALLBACK_WAVEFORM_PEAKS];

  let buffer: ArrayBuffer | null = null;
  try {
    if (source.blob) {
      buffer = await source.blob.arrayBuffer();
    } else if (source.uri) {
      const res = await fetch(source.uri);
      if (res.ok) buffer = await res.arrayBuffer();
    }
  } catch {
    return [...FALLBACK_WAVEFORM_PEAKS];
  }
  if (!buffer || buffer.byteLength === 0) return [...FALLBACK_WAVEFORM_PEAKS];

  let ctx: AudioContext | null = null;
  try {
    ctx = new Ctor();
    const decoded = await ctx.decodeAudioData(buffer.slice(0));
    const channel = decoded.getChannelData(0);
    const peaks = extractWaveformPeaksFromChannel(channel, barCount);
    storeCachedWaveformPeaks(cacheKey, peaks);
    return peaks;
  } catch {
    return [...FALLBACK_WAVEFORM_PEAKS];
  } finally {
    if (ctx && typeof ctx.close === 'function') {
      void ctx.close().catch(() => {});
    }
  }
}

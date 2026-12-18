import { registerPlugin } from '@capacitor/core';
import { getAudioBlob } from '../storage/audioStore';
import { isAndroidApp } from './android';
import { playCountdownBeep } from './focusAudio';
import { effectiveDurationOf, type MusicQueueItem } from './musicQueue';

export type MusicPlaybackStatus = 'idle' | 'delay' | 'lead-in' | 'playing' | 'paused';

export interface MusicPlayerSnapshot {
  status: MusicPlaybackStatus;
  effectiveDurationSec: number;
}

export interface MusicPlayerClock {
  delayRemainingSec: number;
  effectiveTimeSec: number;
}

interface KoheiMusicPlayerPlugin {
  play(options: {
    relativePath: string;
    title: string;
    artist: string;
    trimStartSec: number;
    trimEndSec: number;
    leadInSilenceSec: number;
  }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  seekTo(options: { effectiveSec: number }): Promise<void>;
  addListener(
    eventName: 'timeUpdate',
    listener: (data: { effectiveSec: number; status: MusicPlaybackStatus }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'stateChange',
    listener: (data: { status: MusicPlaybackStatus }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(eventName: 'ended', listener: () => void): Promise<{ remove: () => Promise<void> }>;
  addListener(eventName: 'nextTrack', listener: () => void): Promise<{ remove: () => Promise<void> }>;
  addListener(eventName: 'prevTrack', listener: () => void): Promise<{ remove: () => Promise<void> }>;
}

const KoheiMusicPlayer = registerPlugin<KoheiMusicPlayerPlugin>('KoheiMusicPlayer');

export interface MusicPlayerCallbacks {
  onSnapshot: (snap: MusicPlayerSnapshot) => void;
  onClock?: (clock: MusicPlayerClock) => void;
  onEnded: () => void;
  onNextRequested: () => void;
  onPrevRequested: () => void;
}

export class CoachMusicEngine {
  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private currentItem: MusicQueueItem | null = null;
  private status: MusicPlaybackStatus = 'idle';
  private delayRemainingSec = 0;
  private effectiveTimeSec = 0;
  private effectiveDurationSec = 0;
  private delayTimer: ReturnType<typeof setInterval> | null = null;
  private leadInTimer: ReturnType<typeof setInterval> | null = null;
  private leadInStartedAt = 0;
  private leadInPausedElapsed = 0;
  private rafId: number | null = null;
  private lastClockEmitAt = 0;
  private callbacks: MusicPlayerCallbacks;
  private nativeListeners: Array<{ remove: () => Promise<void> }> = [];
  private disposed = false;

  constructor(callbacks: MusicPlayerCallbacks) {
    this.callbacks = callbacks;
    if (isAndroidApp()) {
      void this.attachNativeListeners();
    } else if (typeof Audio !== 'undefined') {
      this.audio = new Audio();
      this.audio.preload = 'auto';
      this.audio.onended = () => this.handleTrackFinished();
    }
  }

  private async attachNativeListeners() {
    try {
      const h1 = await KoheiMusicPlayer.addListener('timeUpdate', (d) => {
        if (this.disposed) return;
        this.effectiveTimeSec = d.effectiveSec;
        if (d.status && d.status !== this.status) {
          this.status = d.status;
          this.emit();
        } else {
          this.emitClock(true);
        }
      });
      const h2 = await KoheiMusicPlayer.addListener('stateChange', (d) => {
        if (this.disposed) return;
        this.status = d.status;
        this.emit();
      });
      const h3 = await KoheiMusicPlayer.addListener('ended', () => {
        if (this.disposed) return;
        this.handleTrackFinished();
      });
      const h4 = await KoheiMusicPlayer.addListener('nextTrack', () => {
        if (!this.disposed) this.callbacks.onNextRequested();
      });
      const h5 = await KoheiMusicPlayer.addListener('prevTrack', () => {
        if (!this.disposed) this.callbacks.onPrevRequested();
      });
      this.nativeListeners.push(h1, h2, h3, h4, h5);
    } catch {
      /* web fallback */
    }
  }

  private emitClock(force = false) {
    if (!this.callbacks.onClock) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - this.lastClockEmitAt < 90) return;
    this.lastClockEmitAt = now;
    this.callbacks.onClock({
      delayRemainingSec: this.delayRemainingSec,
      effectiveTimeSec: this.effectiveTimeSec,
    });
  }

  private emit() {
    this.callbacks.onSnapshot({
      status: this.status,
      effectiveDurationSec: this.effectiveDurationSec,
    });
    this.emitClock(true);
  }

  private clearTimers() {
    if (this.delayTimer !== null) {
      clearInterval(this.delayTimer);
      this.delayTimer = null;
    }
    if (this.leadInTimer !== null) {
      clearInterval(this.leadInTimer);
      this.leadInTimer = null;
    }
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private revokeUrl() {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  private updateMediaSession(item: MusicQueueItem, playing: boolean) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: item.title,
          artist: item.targetLabel,
          album: 'Kohei Coach',
        });
      }
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => { void this.resume(); });
      navigator.mediaSession.setActionHandler('pause', () => { void this.pause(); });
      navigator.mediaSession.setActionHandler('nexttrack', () => this.callbacks.onNextRequested());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.callbacks.onPrevRequested());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') void this.seek(details.seekTime);
      });
    } catch {
      /* ignore mediaSession errors */
    }
  }

  async loadAndPlay(item: MusicQueueItem, options?: { delaySec?: number; autoPlay?: boolean }): Promise<void> {
    this.clearTimers();
    this.currentItem = item;
    this.effectiveDurationSec = effectiveDurationOf(item);
    this.effectiveTimeSec = 0;
    this.leadInPausedElapsed = 0;

    const autoPlay = options?.autoPlay ?? true;
    const delaySec = autoPlay ? Math.max(0, Math.round(options?.delaySec ?? 0)) : 0;

    if (!autoPlay) {
      await this.prepareWebAudio(item);
      if (isAndroidApp()) {
        try { await KoheiMusicPlayer.stop(); } catch { /* ignore */ }
      }
      this.status = 'paused';
      this.delayRemainingSec = 0;
      this.updateMediaSession(item, false);
      this.emit();
      return;
    }

    if (delaySec > 0) {
      this.status = 'delay';
      this.delayRemainingSec = delaySec;
      this.emit();
      if (delaySec <= 3) playCountdownBeep(false, true);
      this.delayTimer = setInterval(() => {
        this.delayRemainingSec -= 1;
        if (this.delayRemainingSec > 0 && this.delayRemainingSec <= 3) {
          playCountdownBeep(false, true);
        }
        if (this.delayRemainingSec <= 0) {
          this.clearTimers();
          this.delayRemainingSec = 0;
          void this.startTrackNow(item);
        } else {
          this.emitClock(true);
        }
      }, 1000);
      return;
    }

    await this.startTrackNow(item);
  }

  private async prepareWebAudio(item: MusicQueueItem): Promise<boolean> {
    if (isAndroidApp() || !this.audio) return true;
    this.audio.pause();
    this.revokeUrl();
    const blob = await getAudioBlob(item.trackId);
    if (!blob) return false;
    this.objectUrl = URL.createObjectURL(blob);
    this.audio.src = this.objectUrl;
    const targetStart = Math.max(0, item.trimStartSec);
    try {
      this.audio.currentTime = targetStart;
    } catch {
      this.audio.onloadedmetadata = () => {
        if (this.audio) this.audio.currentTime = targetStart;
      };
    }
    return true;
  }

  private async startTrackNow(item: MusicQueueItem): Promise<void> {
    if (isAndroidApp() && item.nativeFilePath) {
      this.status = item.leadInSilenceSec > 0 ? 'lead-in' : 'playing';
      this.emit();
      await KoheiMusicPlayer.play({
        relativePath: item.nativeFilePath,
        title: item.title,
        artist: item.targetLabel,
        trimStartSec: item.trimStartSec,
        trimEndSec: item.trimEndSec,
        leadInSilenceSec: item.leadInSilenceSec,
      });
      return;
    }

    const ok = await this.prepareWebAudio(item);
    if (!ok || !this.audio) {
      this.status = 'paused';
      this.emit();
      return;
    }

    if (item.leadInSilenceSec > 0 && this.leadInPausedElapsed < item.leadInSilenceSec) {
      this.status = 'lead-in';
      this.leadInStartedAt = performance.now() - this.leadInPausedElapsed * 1000;
      this.updateMediaSession(item, true);
      this.emit();
      this.leadInTimer = setInterval(() => {
        const elapsed = (performance.now() - this.leadInStartedAt) / 1000;
        this.effectiveTimeSec = Math.min(item.leadInSilenceSec, elapsed);
        if (elapsed >= item.leadInSilenceSec) {
          this.clearTimers();
          this.leadInPausedElapsed = item.leadInSilenceSec;
          void this.beginWebAudioElement(item, item.trimStartSec);
        } else {
          this.emitClock(false);
        }
      }, 50);
      return;
    }

    await this.beginWebAudioElement(item, item.trimStartSec);
  }

  private async beginWebAudioElement(item: MusicQueueItem, startPosSec: number): Promise<void> {
    if (!this.audio) return;
    this.audio.currentTime = Math.max(0, startPosSec);
    this.status = 'playing';
    this.updateMediaSession(item, true);
    try {
      await this.audio.play();
    } catch {
      this.status = 'paused';
    }
    this.startWebRaf();
    this.emit();
  }

  private startWebRaf() {
    if (typeof requestAnimationFrame === 'undefined') return;
    const tick = () => {
      if (this.status !== 'playing' || !this.audio || !this.currentItem) return;
      this.syncWebTime();
      if (this.status === 'playing') {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private syncWebTime() {
    if (!this.audio || !this.currentItem) return;
    const item = this.currentItem;
    const end = item.trimEndSec > 0 ? item.trimEndSec : item.durationSeconds;
    const rawTime = this.audio.currentTime;
    if (end > 0 && rawTime >= end) {
      this.audio.pause();
      this.handleTrackFinished();
      return;
    }
    this.effectiveTimeSec = item.leadInSilenceSec + Math.max(0, rawTime - item.trimStartSec);
    this.emitClock(false);
  }

  private handleTrackFinished() {
    this.clearTimers();
    this.status = 'paused';
    this.effectiveTimeSec = this.effectiveDurationSec;
    this.emit();
    this.callbacks.onEnded();
  }

  async pause(): Promise<void> {
    if (this.status === 'delay') {
      this.clearTimers();
      this.delayRemainingSec = 0;
      this.status = 'paused';
      this.emit();
      return;
    }
    if (this.status === 'lead-in') {
      this.leadInPausedElapsed = (performance.now() - this.leadInStartedAt) / 1000;
      this.clearTimers();
      this.status = 'paused';
      if (this.currentItem) this.updateMediaSession(this.currentItem, false);
      this.emit();
      return;
    }
    this.clearTimers();
    if (isAndroidApp()) {
      try { await KoheiMusicPlayer.pause(); } catch { /* ignore */ }
    } else {
      this.audio?.pause();
    }
    this.status = 'paused';
    if (this.currentItem) this.updateMediaSession(this.currentItem, false);
    this.emit();
  }

  async resume(delaySec = 0): Promise<void> {
    if (!this.currentItem) return;
    if (delaySec > 0 && this.effectiveTimeSec === 0) {
      await this.loadAndPlay(this.currentItem, { delaySec, autoPlay: true });
      return;
    }
    if (isAndroidApp()) {
      this.status = 'playing';
      this.emit();
      await KoheiMusicPlayer.resume();
      return;
    }
    if (this.currentItem.leadInSilenceSec > 0 && this.leadInPausedElapsed < this.currentItem.leadInSilenceSec) {
      await this.startTrackNow(this.currentItem);
      return;
    }
    if (!this.audio) return;
    this.status = 'playing';
    this.updateMediaSession(this.currentItem, true);
    try {
      await this.audio.play();
    } catch {
      this.status = 'paused';
    }
    this.startWebRaf();
    this.emit();
  }

  async seek(effectiveSec: number): Promise<void> {
    if (!this.currentItem) return;
    const clamped = Math.max(0, Math.min(effectiveSec, this.effectiveDurationSec));
    this.effectiveTimeSec = clamped;

    if (isAndroidApp()) {
      await KoheiMusicPlayer.seekTo({ effectiveSec: clamped });
      this.emit();
      return;
    }

    const item = this.currentItem;
    if (clamped < item.leadInSilenceSec) {
      this.leadInPausedElapsed = clamped;
      this.audio?.pause();
      if (this.audio) this.audio.currentTime = item.trimStartSec;
      if (this.status === 'playing' || this.status === 'lead-in') {
        this.clearTimers();
        await this.startTrackNow(item);
      } else {
        this.emit();
      }
      return;
    }

    this.leadInPausedElapsed = item.leadInSilenceSec;
    const rawTarget = item.trimStartSec + (clamped - item.leadInSilenceSec);
    if (this.audio) {
      this.audio.currentTime = Math.max(item.trimStartSec, rawTarget);
      if (this.status === 'lead-in') {
        this.clearTimers();
        await this.beginWebAudioElement(item, rawTarget);
        return;
      }
    }
    this.emit();
  }

  async stop(): Promise<void> {
    this.clearTimers();
    if (isAndroidApp()) {
      try { await KoheiMusicPlayer.stop(); } catch { /* ignore */ }
    } else if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
    }
    this.revokeUrl();
    this.currentItem = null;
    this.status = 'idle';
    this.delayRemainingSec = 0;
    this.effectiveTimeSec = 0;
    this.effectiveDurationSec = 0;
    this.emit();
  }

  dispose() {
    this.disposed = true;
    void this.stop();
    for (const h of this.nativeListeners) {
      void h.remove();
    }
    this.nativeListeners = [];
  }
}

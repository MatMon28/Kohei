import { registerPlugin } from '@capacitor/core';
import { getAudioBlob } from '../storage/audioStore';
import { isAndroidApp } from './android';
import { playCountdownBeep, playFloorMusicBeep } from './focusAudio';
import {
  START_BEEP_PRE_SILENCE_SEC,
  effectiveDurationOf,
  preAudioDurationOf,
  type MusicQueueItem,
} from './musicQueue';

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
    startBeep?: boolean;
    startEffectiveSec?: number;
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
  private leadInActive = false;
  private beepTriggered = false;
  private nativeLoadedAssignmentId: string | null = null;
  private webLoadedAssignmentId: string | null = null;
  private nativeActive = false;
  private loadSeq = 0;
  private rafId: number | null = null;
  private lastClockEmitAt = 0;
  private callbacks: MusicPlayerCallbacks;
  private nativeListeners: Array<{ remove: () => Promise<void> }> = [];
  private disposed = false;

  constructor(callbacks: MusicPlayerCallbacks) {
    this.callbacks = callbacks;
    if (isAndroidApp()) {
      void this.attachNativeListeners();
    } else {
      this.ensureWebAudio();
    }
  }

  private usesNative(item: MusicQueueItem | null): boolean {
    return Boolean(isAndroidApp() && item?.nativeFilePath);
  }

  private ensureWebAudio(): HTMLAudioElement | null {
    if (this.audio) return this.audio;
    if (typeof Audio === 'undefined') return null;
    const el = new Audio();
    el.preload = 'auto';
    el.onended = () => this.handleTrackFinished();
    this.audio = el;
    return el;
  }

  private async attachNativeListeners() {
    try {
      const h1 = await KoheiMusicPlayer.addListener('timeUpdate', (d) => {
        if (this.disposed || !this.nativeActive || !this.usesNative(this.currentItem) || this.status === 'delay') return;
        this.effectiveTimeSec = d.effectiveSec;
        if (d.status && d.status !== this.status) {
          this.status = d.status;
          this.emit();
        } else {
          this.emitClock(true);
        }
      });
      const h2 = await KoheiMusicPlayer.addListener('stateChange', (d) => {
        if (this.disposed || !this.nativeActive || !this.usesNative(this.currentItem) || this.status === 'delay') return;
        if (d.status === 'idle' && this.currentItem) return;
        this.status = d.status;
        this.emit();
      });
      const h3 = await KoheiMusicPlayer.addListener('ended', () => {
        if (this.disposed || !this.nativeActive || !this.usesNative(this.currentItem) || this.status === 'delay') return;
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

  syncCurrentItem(item: MusicQueueItem) {
    if (!this.currentItem || this.currentItem.assignmentId !== item.assignmentId) return;
    this.currentItem = item;
    this.effectiveDurationSec = effectiveDurationOf(item);
  }

  async loadAndPlay(item: MusicQueueItem, options?: { delaySec?: number; autoPlay?: boolean }): Promise<void> {
    const seq = ++this.loadSeq;
    this.clearTimers();
    this.currentItem = item;
    this.effectiveDurationSec = effectiveDurationOf(item);
    this.effectiveTimeSec = 0;
    this.leadInPausedElapsed = 0;
    this.leadInActive = false;
    this.beepTriggered = false;
    this.nativeLoadedAssignmentId = null;
    this.webLoadedAssignmentId = null;

    if (this.audio) {
      this.audio.pause();
      this.audio.onloadedmetadata = null;
    }

    const autoPlay = options?.autoPlay ?? true;
    const delaySec = autoPlay ? Math.max(0, Math.round(options?.delaySec ?? 0)) : 0;

    if (!autoPlay) {
      if (isAndroidApp()) {
        this.nativeActive = false;
        try { await KoheiMusicPlayer.stop(); } catch { /* ignore */ }
      }
      if (!this.usesNative(item)) {
        await this.prepareWebAudio(item, seq);
      }
      if (seq !== this.loadSeq || this.disposed) return;
      this.status = 'paused';
      this.delayRemainingSec = 0;
      this.updateMediaSession(item, false);
      this.emit();
      return;
    }

    if (delaySec > 0) {
      if (isAndroidApp()) {
        this.nativeActive = false;
        try { await KoheiMusicPlayer.stop(); } catch { /* ignore */ }
      }
      if (seq !== this.loadSeq || this.disposed) return;
      this.status = 'delay';
      this.delayRemainingSec = delaySec;
      this.emit();
      if (delaySec <= 3) playCountdownBeep(false, true);
      this.delayTimer = setInterval(() => {
        if (seq !== this.loadSeq || this.disposed) {
          this.clearTimers();
          return;
        }
        this.delayRemainingSec -= 1;
        if (this.delayRemainingSec > 0 && this.delayRemainingSec <= 3) {
          playCountdownBeep(false, true);
        }
        if (this.delayRemainingSec <= 0) {
          this.clearTimers();
          this.delayRemainingSec = 0;
          void this.startTrackNow(item, 0, seq);
        } else {
          this.emitClock(true);
        }
      }, 1000);
      return;
    }

    await this.startTrackNow(item, 0, seq);
  }

  private async prepareWebAudio(item: MusicQueueItem, seq: number): Promise<boolean> {
    const audio = this.ensureWebAudio();
    if (!audio) return false;
    audio.pause();
    audio.onloadedmetadata = null;
    this.webLoadedAssignmentId = null;
    this.revokeUrl();
    const blob = await getAudioBlob(item.trackId);
    if (seq !== this.loadSeq || this.disposed) return false;
    if (!blob) return false;
    this.objectUrl = URL.createObjectURL(blob);
    audio.src = this.objectUrl;
    this.webLoadedAssignmentId = item.assignmentId;
    const targetStart = Math.max(0, item.trimStartSec);
    if (audio.readyState >= 1) {
      try {
        audio.currentTime = targetStart;
      } catch { /* ignore */ }
    } else {
      audio.onloadedmetadata = () => {
        audio.onloadedmetadata = null;
        if (seq === this.loadSeq && !this.disposed && this.audio === audio && this.effectiveTimeSec <= 0.05) {
          try {
            audio.currentTime = targetStart;
          } catch { /* ignore */ }
        }
      };
    }
    return true;
  }

  private async startTrackNow(item: MusicQueueItem, startEffectiveSec = 0, seq = this.loadSeq): Promise<void> {
    const dur = Math.max(0, this.effectiveDurationSec || effectiveDurationOf(item));
    const startSec = dur > 0 ? Math.max(0, Math.min(startEffectiveSec, dur)) : Math.max(0, startEffectiveSec);
    const preAudioDur = preAudioDurationOf(item);

    if (this.usesNative(item)) {
      if (this.audio) {
        this.audio.pause();
        this.webLoadedAssignmentId = null;
      }
      this.effectiveTimeSec = startSec;
      this.nativeActive = true;
      this.status = startSec < preAudioDur ? 'lead-in' : 'playing';
      this.emit();
      try {
        await KoheiMusicPlayer.play({
          relativePath: item.nativeFilePath ?? '',
          title: item.title,
          artist: item.targetLabel,
          trimStartSec: item.trimStartSec,
          trimEndSec: item.trimEndSec,
          leadInSilenceSec: item.leadInSilenceSec,
          startBeep: Boolean(item.startBeep),
          startEffectiveSec: startSec,
        });
        if (seq !== this.loadSeq || this.disposed) return;
        this.nativeLoadedAssignmentId = item.assignmentId;
      } catch {
        if (seq !== this.loadSeq || this.disposed) return;
        this.nativeLoadedAssignmentId = null;
        this.nativeActive = false;
        this.status = 'paused';
        this.emit();
      }
      return;
    }

    if (isAndroidApp() && (this.nativeActive || this.nativeLoadedAssignmentId !== null)) {
      this.nativeActive = false;
      this.nativeLoadedAssignmentId = null;
      try { await KoheiMusicPlayer.stop(); } catch { /* ignore */ }
      if (seq !== this.loadSeq || this.disposed) return;
    }

    const needsPrepare =
      !this.audio ||
      !this.audio.src ||
      this.webLoadedAssignmentId !== item.assignmentId;

    if (needsPrepare) {
      const ok = await this.prepareWebAudio(item, seq);
      if (seq !== this.loadSeq || this.disposed) return;
      if (!ok || !this.audio) {
        this.status = 'paused';
        this.emit();
        return;
      }
    }

    if (preAudioDur > 0 && startSec < preAudioDur) {
      this.clearTimers();
      this.audio?.pause();
      this.leadInActive = true;
      this.leadInPausedElapsed = startSec;
      this.effectiveTimeSec = startSec;
      this.status = 'lead-in';
      this.beepTriggered = startSec >= START_BEEP_PRE_SILENCE_SEC;
      this.leadInStartedAt = performance.now() - startSec * 1000;
      this.updateMediaSession(item, true);
      this.emit();
      this.leadInTimer = setInterval(() => {
        if (seq !== this.loadSeq || this.disposed) {
          this.clearTimers();
          return;
        }
        const elapsed = (performance.now() - this.leadInStartedAt) / 1000;
        if (item.startBeep && !this.beepTriggered && elapsed >= START_BEEP_PRE_SILENCE_SEC) {
          this.beepTriggered = true;
          playFloorMusicBeep(true);
        }
        this.effectiveTimeSec = Math.min(preAudioDur, elapsed);
        if (elapsed >= preAudioDur) {
          this.clearTimers();
          this.leadInActive = false;
          this.leadInPausedElapsed = preAudioDur;
          void this.beginWebAudioElement(item, item.trimStartSec, seq);
        } else {
          this.emitClock(false);
        }
      }, 40);
      return;
    }

    this.leadInActive = false;
    this.leadInPausedElapsed = preAudioDur;
    this.beepTriggered = preAudioDur > 0;
    const rawPos = Math.max(0, item.trimStartSec + (startSec - preAudioDur));
    await this.beginWebAudioElement(item, rawPos, seq);
  }

  private async beginWebAudioElement(item: MusicQueueItem, startPosSec: number, seq: number): Promise<void> {
    const audio = this.audio;
    if (!audio || seq !== this.loadSeq || this.disposed) return;
    const clampedRaw = Math.max(0, startPosSec);
    audio.onloadedmetadata = null;

    const applyStartPos = () => {
      if (seq !== this.loadSeq || this.disposed || this.audio !== audio) return;
      try {
        if (audio.ended || Math.abs(audio.currentTime - clampedRaw) > 0.05) {
          audio.currentTime = clampedRaw;
        }
      } catch { /* ignore */ }
    };

    if (audio.readyState >= 1) {
      applyStartPos();
    } else {
      audio.onloadedmetadata = () => {
        audio.onloadedmetadata = null;
        applyStartPos();
      };
    }

    this.status = 'playing';
    this.updateMediaSession(item, true);
    this.emit();
    try {
      await audio.play();
      if (seq !== this.loadSeq || this.disposed || this.status !== 'playing') {
        audio.pause();
        return;
      }
      if (clampedRaw > 0 && audio.readyState >= 1 && Math.abs(audio.currentTime - clampedRaw) > 0.25) {
        try {
          audio.currentTime = clampedRaw;
        } catch { /* ignore */ }
      }
      this.clearTimers();
      this.startWebRaf();
      this.emit();
    } catch {
      if (seq !== this.loadSeq || this.disposed) return;
      this.clearTimers();
      this.status = 'paused';
      this.updateMediaSession(item, false);
      this.emit();
    }
  }

  private startWebRaf() {
    if (typeof requestAnimationFrame === 'undefined') return;
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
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
    const preAudioDur = preAudioDurationOf(item);
    const end = item.trimEndSec > 0 ? item.trimEndSec : item.durationSeconds;
    const rawTime = this.audio.currentTime;
    if (end > 0 && rawTime >= end) {
      this.audio.pause();
      this.handleTrackFinished();
      return;
    }
    this.effectiveTimeSec = preAudioDur + Math.max(0, rawTime - item.trimStartSec);
    this.emitClock(false);
  }

  private handleTrackFinished() {
    this.clearTimers();
    this.leadInActive = false;
    this.status = 'paused';
    this.effectiveTimeSec = this.effectiveDurationSec;
    if (this.currentItem) this.updateMediaSession(this.currentItem, false);
    this.emit();
    this.callbacks.onEnded();
  }

  async pause(): Promise<void> {
    if (this.status === 'delay') {
      this.clearTimers();
      this.delayRemainingSec = 0;
      this.status = 'paused';
      if (this.currentItem) this.updateMediaSession(this.currentItem, false);
      this.emit();
      return;
    }
    if (this.usesNative(this.currentItem)) {
      this.clearTimers();
      this.status = 'paused';
      if (this.currentItem) this.updateMediaSession(this.currentItem, false);
      this.emit();
      if (this.nativeActive || this.nativeLoadedAssignmentId === this.currentItem?.assignmentId) {
        try { await KoheiMusicPlayer.pause(); } catch { /* ignore */ }
      }
      return;
    }
    if (this.status === 'lead-in') {
      const preAudioDur = this.currentItem ? preAudioDurationOf(this.currentItem) : 0;
      this.leadInPausedElapsed = Math.max(0, Math.min(preAudioDur, (performance.now() - this.leadInStartedAt) / 1000));
      this.effectiveTimeSec = this.leadInPausedElapsed;
      this.leadInActive = this.leadInPausedElapsed < preAudioDur;
      this.beepTriggered = this.leadInPausedElapsed >= START_BEEP_PRE_SILENCE_SEC;
      this.clearTimers();
      this.status = 'paused';
      if (this.currentItem) this.updateMediaSession(this.currentItem, false);
      this.emit();
      return;
    }
    this.clearTimers();
    this.audio?.pause();
    this.status = 'paused';
    if (this.currentItem) this.updateMediaSession(this.currentItem, false);
    this.emit();
  }

  async resume(delaySec = 0): Promise<void> {
    const item = this.currentItem;
    if (!item) return;

    const dur = Math.max(0, this.effectiveDurationSec || effectiveDurationOf(item));
    const webEnded = !this.usesNative(item) && Boolean(this.audio?.ended);
    const isFinished = (dur > 0 && this.effectiveTimeSec >= dur - 0.05) || webEnded;
    const atStart = this.effectiveTimeSec <= 0.05 || isFinished;

    if (isFinished) {
      this.effectiveTimeSec = 0;
      this.leadInPausedElapsed = 0;
      this.leadInActive = false;
      this.beepTriggered = false;
    }

    if (delaySec > 0 && atStart) {
      await this.loadAndPlay(item, { delaySec, autoPlay: true });
      return;
    }

    const targetStartSec = isFinished ? 0 : this.effectiveTimeSec;

    if (this.usesNative(item)) {
      if (this.nativeLoadedAssignmentId !== item.assignmentId || isFinished) {
        await this.startTrackNow(item, targetStartSec, this.loadSeq);
        return;
      }
      const preAudioDur = preAudioDurationOf(item);
      this.nativeActive = true;
      this.status = targetStartSec < preAudioDur ? 'lead-in' : 'playing';
      this.emit();
      try {
        await KoheiMusicPlayer.resume();
      } catch {
        this.nativeLoadedAssignmentId = null;
        this.nativeActive = false;
        this.status = 'paused';
        this.emit();
      }
      return;
    }

    const preAudioDur = preAudioDurationOf(item);
    const needsLoad =
      !this.audio ||
      !this.audio.src ||
      this.webLoadedAssignmentId !== item.assignmentId;

    if (needsLoad || isFinished || (preAudioDur > 0 && (this.leadInActive || targetStartSec < preAudioDur))) {
      await this.startTrackNow(item, targetStartSec, this.loadSeq);
      return;
    }

    const rawPos = Math.max(0, item.trimStartSec + (targetStartSec - preAudioDur));
    await this.beginWebAudioElement(item, rawPos, this.loadSeq);
  }

  async seek(effectiveSec: number): Promise<void> {
    const item = this.currentItem;
    if (!item) return;
    const dur = Math.max(0, this.effectiveDurationSec || effectiveDurationOf(item));
    const clamped = Math.max(0, Math.min(effectiveSec, dur));
    this.effectiveTimeSec = clamped;

    if (this.usesNative(item)) {
      this.emit();
      if (this.nativeLoadedAssignmentId === item.assignmentId) {
        try {
          await KoheiMusicPlayer.seekTo({ effectiveSec: clamped });
        } catch { /* ignore */ }
        this.emit();
      }
      return;
    }

    const preAudioDur = preAudioDurationOf(item);
    if (clamped < preAudioDur) {
      this.leadInActive = true;
      this.leadInPausedElapsed = clamped;
      this.beepTriggered = clamped >= START_BEEP_PRE_SILENCE_SEC;
      this.audio?.pause();
      if (this.audio && this.webLoadedAssignmentId === item.assignmentId && this.audio.readyState >= 1) {
        try {
          this.audio.currentTime = item.trimStartSec;
        } catch { /* ignore */ }
      }
      if (this.status === 'playing' || this.status === 'lead-in') {
        this.clearTimers();
        await this.startTrackNow(item, clamped, this.loadSeq);
      } else {
        this.emit();
      }
      return;
    }

    this.leadInActive = false;
    this.leadInPausedElapsed = preAudioDur;
    this.beepTriggered = preAudioDur > 0 && clamped >= START_BEEP_PRE_SILENCE_SEC;
    const rawTarget = Math.max(item.trimStartSec, item.trimStartSec + (clamped - preAudioDur));
    if (this.status === 'lead-in') {
      this.clearTimers();
      await this.startTrackNow(item, clamped, this.loadSeq);
      return;
    }
    if (this.audio && this.webLoadedAssignmentId === item.assignmentId) {
      if (this.audio.readyState >= 1) {
        try {
          this.audio.currentTime = rawTarget;
        } catch { /* ignore */ }
      } else {
        const audio = this.audio;
        const seq = this.loadSeq;
        audio.onloadedmetadata = () => {
          audio.onloadedmetadata = null;
          if (seq === this.loadSeq && !this.disposed && this.audio === audio) {
            try {
              audio.currentTime = rawTarget;
            } catch { /* ignore */ }
          }
        };
      }
    }
    this.emit();
  }

  async stop(): Promise<void> {
    this.loadSeq += 1;
    this.clearTimers();
    this.nativeActive = false;
    this.nativeLoadedAssignmentId = null;
    this.webLoadedAssignmentId = null;
    if (isAndroidApp()) {
      try { await KoheiMusicPlayer.stop(); } catch { /* ignore */ }
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.onloadedmetadata = null;
      this.audio.src = '';
    }
    this.revokeUrl();
    this.currentItem = null;
    this.status = 'idle';
    this.delayRemainingSec = 0;
    this.effectiveTimeSec = 0;
    this.effectiveDurationSec = 0;
    this.leadInPausedElapsed = 0;
    this.leadInActive = false;
    this.beepTriggered = false;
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

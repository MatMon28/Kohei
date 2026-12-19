import { registerPlugin } from '@capacitor/core';
import { isAndroidApp } from './android';
import type { CoachWidgetSnapshot, WidgetTimerSnapshot } from './coachWidgetSnapshot';

export interface WidgetPlaybackStatePayload {
  playing: boolean;
  title?: string;
  targetLabel?: string;
  groupId?: string;
  assignmentId?: string;
  positionSec?: number;
  durationSec?: number;
}

interface KoheiCoachWidgetNativePlugin {
  syncCoachWidgetSnapshot: (options: { snapshotJson: string }) => Promise<void>;
  pullPendingWidgetTimer: () => Promise<{ timerJson?: string | null }>;
  notifyWidgetPlaybackState: (payload: WidgetPlaybackStatePayload) => Promise<void>;
}

const KoheiCoachWidgetNative = registerPlugin<KoheiCoachWidgetNativePlugin>('KoheiCoachWidget');

function parsePendingTimer(raw: string | null | undefined): WidgetTimerSnapshot | null {
  if (!raw) return null;
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object') return null;
  const candidate = parsed as Record<string, unknown>;
  if (candidate.mode !== 'STOPWATCH' && candidate.mode !== 'COUNTDOWN' && candidate.mode !== 'TABATA') {
    return null;
  }
  if (typeof candidate.updatedAt !== 'number') return null;
  return parsed as WidgetTimerSnapshot;
}

export async function syncCoachWidgetSnapshot(snapshot: CoachWidgetSnapshot): Promise<void> {
  if (!isAndroidApp()) return;
  try {
    await KoheiCoachWidgetNative.syncCoachWidgetSnapshot({
      snapshotJson: JSON.stringify(snapshot),
    });
  } catch {
    /* ignore unavailable native plugin */
  }
}

export async function pullPendingWidgetTimer(): Promise<WidgetTimerSnapshot | null> {
  if (!isAndroidApp()) return null;
  try {
    const res = await KoheiCoachWidgetNative.pullPendingWidgetTimer();
    return parsePendingTimer(res?.timerJson);
  } catch {
    return null;
  }
}

export async function notifyWidgetPlaybackState(payload: WidgetPlaybackStatePayload): Promise<void> {
  if (!isAndroidApp()) return;
  try {
    await KoheiCoachWidgetNative.notifyWidgetPlaybackState(payload);
  } catch {
    /* ignore unavailable native plugin */
  }
}

import { closeDb } from './idb';

export type TabSyncPayload =
  | { type: 'state-committed'; profileId: string }
  | { type: 'profile-switched'; profileId: string }
  | { type: 'wipe-requested' };

export type TabSyncMessage = TabSyncPayload & { senderId: string };

const CHANNEL_NAME = 'kohei-tab-sync';
const TAB_ID = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
  ? crypto.randomUUID()
  : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

let channel: BroadcastChannel | null = null;
const listeners = new Set<(msg: TabSyncMessage) => void>();

function ensureChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!channel) {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent<TabSyncMessage>) => {
        const data = event.data;
        if (!data || typeof data !== 'object' || data.senderId === TAB_ID) return;
        if (data.type === 'wipe-requested') {
          closeDb();
        }
        listeners.forEach((fn) => fn(data));
      };
    } catch {
      return null;
    }
  }
  return channel;
}

export function broadcastTabSync(msg: TabSyncPayload): void {
  const ch = ensureChannel();
  if (!ch) return;
  try {
    ch.postMessage({ ...msg, senderId: TAB_ID });
  } catch { /* channel closed */ }
}

export function subscribeTabSync(listener: (msg: TabSyncMessage) => void): () => void {
  ensureChannel();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

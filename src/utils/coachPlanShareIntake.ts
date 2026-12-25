import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isAndroidApp } from './android';

export interface IncomingSharedPlanPayload {
  raw: string;
  source: 'url' | 'pwa-share' | 'pwa-file' | 'native';
}

interface NativePendingPlanItem {
  id?: string;
  raw?: string;
}

interface KoheiPlanImportPlugin {
  peekPendingImports: () => Promise<{ items: NativePendingPlanItem[] }>;
  ackPendingImports: (options: { ids: string[] }) => Promise<void>;
  addListener: (
    eventName: 'planImportPending',
    listenerFunc: () => void,
  ) => Promise<PluginListenerHandle>;
}

interface LaunchFileHandle {
  kind?: string;
  name?: string;
  getFile: () => Promise<File>;
}

interface LaunchParamsLike {
  files?: ReadonlyArray<LaunchFileHandle>;
}

interface LaunchQueueLike {
  setConsumer: (consumer: (launchParams: LaunchParamsLike) => void | Promise<void>) => void;
}

type WindowWithLaunchQueue = Window & {
  launchQueue?: LaunchQueueLike;
};

interface StoredPlanImport {
  raw?: unknown;
  createdAt?: number;
}

const PLAN_SHARE_DB = 'kohei-plan-share-inbox';
const PLAN_SHARE_STORE = 'pendingPlanImports';

const KoheiPlanImport = registerPlugin<KoheiPlanImportPlugin>('KoheiPlanImport');

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function extractPlanFromUrl(): { raw: string; nextUrl: string } | null {
  if (typeof window === 'undefined') return null;
  let url: URL;
  try {
    url = new URL(window.location.href);
  } catch {
    return null;
  }
  if (url.hash && /(?:^#|&)plan=/.test(url.hash)) {
    const hashBody = url.hash.slice(1);
    const parts = hashBody.split('&');
    let token = '';
    const kept: string[] = [];
    for (const part of parts) {
      if (part.startsWith('plan=')) {
        token = safeDecode(part.slice('plan='.length));
      } else if (part) {
        kept.push(part);
      }
    }
    if (token.trim()) {
      url.hash = kept.length > 0 ? `#${kept.join('&')}` : '';
      return { raw: token.trim(), nextUrl: `${url.pathname}${url.search}${url.hash}` };
    }
  }
  const queryPlan = url.searchParams.get('plan');
  if (queryPlan && queryPlan.trim()) {
    url.searchParams.delete('plan');
    return { raw: queryPlan.trim(), nextUrl: `${url.pathname}${url.search}${url.hash}` };
  }
  return null;
}

function consumeQueryFlag(key: string, expectedValue: string): boolean {
  if (typeof window === 'undefined') return false;
  let url: URL;
  try {
    url = new URL(window.location.href);
  } catch {
    return false;
  }
  if (url.searchParams.get(key) !== expectedValue) return false;
  url.searchParams.delete(key);
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, '', nextUrl);
  return true;
}

function drainPlanShareInbox(): Promise<string | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(PLAN_SHARE_DB, 1);
    } catch {
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PLAN_SHARE_STORE)) {
        db.createObjectStore(PLAN_SHARE_STORE, { autoIncrement: true });
      }
    };
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PLAN_SHARE_STORE)) {
        db.close();
        resolve(null);
        return;
      }
      try {
        const tx = db.transaction(PLAN_SHARE_STORE, 'readwrite');
        const store = tx.objectStore(PLAN_SHARE_STORE);
        const getAllReq = store.getAll();
        let newest: string | null = null;
        getAllReq.onsuccess = () => {
          const records = Array.isArray(getAllReq.result)
            ? (getAllReq.result as StoredPlanImport[])
            : [];
          const valid = records.filter(
            (item): item is { raw: string; createdAt?: number } =>
              Boolean(item && typeof item.raw === 'string' && item.raw.trim().length > 0),
          );
          if (valid.length > 0) {
            valid.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
            newest = valid[valid.length - 1].raw.trim();
          }
          store.clear();
        };
        tx.oncomplete = () => {
          db.close();
          resolve(newest);
        };
        tx.onerror = () => {
          db.close();
          resolve(null);
        };
        tx.onabort = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    };
  });
}

async function consumeNativePendingPlans(): Promise<IncomingSharedPlanPayload | null> {
  if (!isAndroidApp()) return null;
  try {
    const result = await KoheiPlanImport.peekPendingImports();
    const items = Array.isArray(result?.items) ? result.items : [];
    if (items.length === 0) return null;
    const ids = items
      .map((item) => item.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    await KoheiPlanImport.ackPendingImports({ ids });
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const raw = items[i]?.raw;
      if (typeof raw === 'string' && raw.trim().length > 0) {
        return { raw: raw.trim(), source: 'native' };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function consumeSharedPlanErrorFlag(): boolean {
  return consumeQueryFlag('import-plan', 'error');
}

export async function consumeInitialSharedPlan(): Promise<IncomingSharedPlanPayload | null> {
  if (typeof window === 'undefined') return null;

  const fromUrl = extractPlanFromUrl();
  if (fromUrl) {
    window.history.replaceState(window.history.state, '', fromUrl.nextUrl);
    return { raw: fromUrl.raw, source: 'url' };
  }

  if (consumeQueryFlag('import-plan', '1')) {
    const fromInbox = await drainPlanShareInbox();
    if (fromInbox) {
      return { raw: fromInbox, source: 'pwa-share' };
    }
  }

  return consumeNativePendingPlans();
}

export function subscribeSharedPlanIntake(
  onPayload: (payload: IncomingSharedPlanPayload) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => undefined;
  }

  let disposed = false;
  let pluginHandle: PluginListenerHandle | undefined;

  const handleHashChange = () => {
    if (disposed) return;
    const found = extractPlanFromUrl();
    if (!found) return;
    window.history.replaceState(window.history.state, '', found.nextUrl);
    onPayload({ raw: found.raw, source: 'url' });
  };
  window.addEventListener('hashchange', handleHashChange);

  const winWithQueue = window as WindowWithLaunchQueue;
  if (typeof winWithQueue.launchQueue?.setConsumer === 'function') {
    try {
      winWithQueue.launchQueue.setConsumer((launchParams) => {
        if (disposed) return;
        const files = launchParams?.files;
        if (!files || files.length === 0) return;
        const firstHandle = files[0];
        if (!firstHandle || typeof firstHandle.getFile !== 'function') return;
        void firstHandle
          .getFile()
          .then((file) => file.text())
          .then((text) => {
            if (disposed || !text.trim()) return;
            consumeQueryFlag('import-plan', 'file');
            onPayload({ raw: text.trim(), source: 'pwa-file' });
          })
          .catch(() => undefined);
      });
    } catch {
      /* launchQueue unsupported or rejected */
    }
  }

  const handleNativePending = () => {
    if (disposed) return;
    void consumeNativePendingPlans().then((payload) => {
      if (!disposed && payload) {
        onPayload(payload);
      }
    });
  };

  if (isAndroidApp()) {
    window.addEventListener('koheiPlanImportPending', handleNativePending);
    try {
      void Promise.resolve(KoheiPlanImport.addListener('planImportPending', handleNativePending))
        .then((handle) => {
          if (disposed) void handle?.remove?.();
          else pluginHandle = handle;
        })
        .catch(() => undefined);
    } catch {
      /* native plugin unavailable */
    }
  }

  return () => {
    disposed = true;
    window.removeEventListener('hashchange', handleHashChange);
    if (isAndroidApp()) {
      window.removeEventListener('koheiPlanImportPending', handleNativePending);
      void pluginHandle?.remove?.();
    }
  };
}

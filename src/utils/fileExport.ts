import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { getCachedLocale } from '../i18n/loader';
import type { Language } from '../types';
import { isAndroidApp } from './android';

export type ExportKind = 'json' | 'xlsx' | 'txt' | 'zip' | 'pdf';

export interface ExportResult {
  cancelled?: boolean;
  bytes?: number;
}

export interface NativeExportRecord {
  id: string;
  status: 'saved' | 'failed' | 'cancelled';
  filename?: string;
  bytes: number;
  detail?: string;
}

export interface KoheiExportPlugin {
  exportBackup: (options: { json: string; filename?: string; language?: Language }) => Promise<ExportResult>;
  exportFile: (options: { base64: string; filename?: string; kind: ExportKind; language?: Language }) => Promise<ExportResult>;
  shareFile: (options: { text?: string; base64?: string; filename?: string; kind: ExportKind; language?: Language }) => Promise<ExportResult>;
  shareText: (options: { text: string; title?: string; language?: Language }) => Promise<{ cancelled?: boolean }>;
  takeLastExport: () => Promise<{ exports: NativeExportRecord[] }>;
  addListener: (eventName: 'exportFinished', listenerFunc: () => void) => Promise<PluginListenerHandle>;
}

export const KoheiExport = registerPlugin<KoheiExportPlugin>('KoheiExport');

const MIME_TYPES: Record<ExportKind, string> = {
  json: 'application/json',
  zip: 'application/zip',
  txt: 'text/plain',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

function exportKind(name: string): ExportKind {
  if (name.endsWith('.json')) return 'json';
  if (name.endsWith('.xlsx')) return 'xlsx';
  if (name.endsWith('.zip')) return 'zip';
  if (name.toLowerCase().endsWith('.pdf')) return 'pdf';
  return 'txt';
}

export const formatBytes = (bytes: number): string =>
  (bytes < 1024 ? `${bytes} B` : bytes < 1_048_576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1_048_576).toFixed(1)} MB`);

export const formatStorageBytes = (bytes: number | undefined): string => {
  if (bytes === undefined) return '–';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const withSize = (text: string, bytes: number): string => `${text} (${formatBytes(bytes)})`;

function checkedResult(result: ExportResult | undefined | null): ExportResult {
  if (result?.cancelled) return { cancelled: true };
  if (typeof result?.bytes !== 'number' || !Number.isFinite(result.bytes) || result.bytes <= 0) {
    throw new Error(getCachedLocale(currentLanguage()).backup.exportErrorNoBytes);
  }
  return { bytes: result.bytes };
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export async function blobToBase64(blob: Blob): Promise<string> {
  if (typeof blob.arrayBuffer === 'function') {
    return arrayBufferToBase64(await blob.arrayBuffer());
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error(getCachedLocale(currentLanguage()).backup.exportErrorEncode));
    reader.readAsDataURL(blob);
  });
}

function toShareFile(content: Blob | string, filename: string): File {
  return new File([content], filename, { type: MIME_TYPES[exportKind(filename)] });
}

function currentLanguage(): Language {
  return typeof document !== 'undefined' && document.documentElement.lang === 'it' ? 'it' : 'en';
}

/**
 * Whether "Share" can be offered for this file: always in the Android APK,
 * and on web/PWA only when `navigator.canShare({ files })` accepts it.
 */
export function canShareFile(content: Blob | string, filename: string): boolean {
  if (isAndroidApp()) return true;
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    return navigator.canShare({ files: [toShareFile(content, filename)] });
  } catch {
    return false;
  }
}

/**
 * Cross-platform file save helper:
 * - browser/PWA: downloads a Blob via `<a download>` and returns `{ bytes }`.
 * - Android APK: uses `KoheiExport` (staged SAF `ACTION_CREATE_DOCUMENT` with verified read-back).
 * Refuses 0-byte payloads and throws if a non-cancelled save resolves without a byte count.
 */
export async function saveLocalFile(content: Blob | string, filename: string): Promise<ExportResult> {
  const blob = typeof content === 'string' ? new Blob([content], { type: 'application/json' }) : content;
  if (blob.size === 0) throw new Error(getCachedLocale(currentLanguage()).backup.exportErrorEmpty);
  if (!isAndroidApp()) {
    downloadBlob(blob, filename);
    return { bytes: blob.size };
  }
  const language = currentLanguage();
  if (typeof content === 'string') {
    return checkedResult(await KoheiExport.exportBackup({ json: content, filename, language }));
  }
  return checkedResult(await KoheiExport.exportFile({
    base64: await blobToBase64(blob),
    filename,
    kind: exportKind(filename),
    language,
  }));
}

/**
 * Cross-platform file share helper:
 * - browser/PWA: calls `navigator.share({ files })` synchronously from the tap handler (no earlier `await`).
 * - Android APK: calls `KoheiExport.shareFile` (FileProvider + chooser).
 */
export async function shareLocalFile(content: Blob | string, filename: string, title = 'Kohei'): Promise<ExportResult> {
  const size = typeof content === 'string' ? new Blob([content]).size : content.size;
  if (size === 0) throw new Error(getCachedLocale(currentLanguage()).backup.shareErrorEmpty);
  if (!isAndroidApp()) {
    try {
      await navigator.share({ files: [toShareFile(content, filename)], title });
      return { bytes: size };
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return { cancelled: true };
      throw error;
    }
  }
  const kind = exportKind(filename);
  const language = currentLanguage();
  if (typeof content === 'string') {
    return checkedResult(await KoheiExport.shareFile({ text: content, filename, kind, language }));
  }
  return checkedResult(await KoheiExport.shareFile({
    base64: await blobToBase64(content),
    filename,
    kind,
    language,
  }));
}

/**
 * Cross-platform link/text share helper:
 * - Android APK: calls `KoheiExport.shareText` (`ACTION_SEND` `text/plain` chooser).
 * - Web/PWA: calls `navigator.share({ text, title })` when available, otherwise copies to clipboard.
 */
export async function shareLinkText(
  text: string,
  title = 'Kohei',
): Promise<{ shared: boolean; copied?: boolean; cancelled?: boolean }> {
  if (isAndroidApp()) {
    const result = await KoheiExport.shareText({ text, title, language: currentLanguage() });
    if (result?.cancelled) return { shared: false, cancelled: true };
    return { shared: true };
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text, title });
      return { shared: true };
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') {
        return { shared: false, cancelled: true };
      }
      throw error;
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return { shared: false, copied: true };
  }
  return { shared: false, copied: false };
}

/** Exports the native side finished after the PluginCall was lost. Never rejects. */
export async function takeNativeExports(): Promise<NativeExportRecord[]> {
  try {
    const result = await KoheiExport.takeLastExport();
    return Array.isArray(result?.exports) ? result.exports : [];
  } catch {
    return [];
  }
}

/** Subscribes to native `exportFinished` events for recovered exports. Returns an unsubscribe callback. */
export function onNativeExportFinished(listener: () => void): () => void {
  let handle: PluginListenerHandle | undefined;
  let stopped = false;
  try {
    void Promise.resolve(KoheiExport.addListener('exportFinished', listener))
      .then((h) => {
        if (stopped) void h?.remove?.();
        else handle = h;
      })
      .catch(() => undefined);
  } catch {
    /* native plugin unavailable */
  }
  return () => {
    stopped = true;
    void handle?.remove?.();
  };
}

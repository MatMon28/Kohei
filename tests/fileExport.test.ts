import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockPlugin = vi.hoisted(() => ({
  exportBackup: vi.fn(),
  exportFile: vi.fn(),
  shareFile: vi.fn(),
  takeLastExport: vi.fn(),
  addListener: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  registerPlugin: () => mockPlugin,
}));

import {
  canShareFile,
  onNativeExportFinished,
  saveLocalFile,
  shareLocalFile,
  takeNativeExports,
  withSize,
} from '../src/utils/fileExport';

function setNativeAndroid(enabled: boolean) {
  (window as unknown as { Capacitor?: { isNativePlatform: () => boolean } }).Capacitor = enabled
    ? { isNativePlatform: () => true }
    : undefined;
}

describe('fileExport cross-platform helper', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    setNativeAndroid(false);
    URL.createObjectURL = vi.fn(() => 'blob:kohei-test');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    setNativeAndroid(false);
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('formats sizes and refuses 0-byte payloads', async () => {
    expect(withSize('Backup saved.', 512)).toBe('Backup saved. (512 B)');
    expect(withSize('Backup saved.', 2048)).toBe('Backup saved. (2.0 KB)');

    await expect(saveLocalFile('', 'empty.json')).rejects.toThrow(/empty/i);
    await expect(saveLocalFile(new Blob([]), 'empty.xlsx')).rejects.toThrow(/empty/i);
    await expect(shareLocalFile('', 'empty.json', 'Kohei')).rejects.toThrow(/empty/i);

    document.documentElement.lang = 'it';
    await expect(saveLocalFile('', 'empty.json')).rejects.toThrow(/vuoto/i);
    document.documentElement.lang = 'en';
  });

  it('downloads Blob on browser and handles navigator.share + AbortError', async () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const res = await saveLocalFile('{"ok":true}', 'kohei_backup_2026-12-03.json');
    expect(res).toEqual({ bytes: 11 });
    expect(clickSpy).toHaveBeenCalledTimes(1);

    Object.defineProperty(navigator, 'canShare', { value: vi.fn(() => true), configurable: true });
    Object.defineProperty(navigator, 'share', { value: vi.fn().mockResolvedValue(undefined), configurable: true });

    expect(canShareFile('{"ok":true}', 'kohei.json')).toBe(true);
    await expect(shareLocalFile('{"ok":true}', 'kohei.json', 'Kohei')).resolves.toEqual({ bytes: 11 });

    const abortErr = new Error('cancelled');
    abortErr.name = 'AbortError';
    Object.defineProperty(navigator, 'share', { value: vi.fn().mockRejectedValue(abortErr), configurable: true });
    await expect(shareLocalFile('{"ok":true}', 'kohei.json', 'Kohei')).resolves.toEqual({ cancelled: true });
  });

  it('routes save, share, cancel, and recovered exports through KoheiExport on Android APK', async () => {
    setNativeAndroid(true);
    expect(canShareFile('{"ok":true}', 'kohei.json')).toBe(true);

    mockPlugin.exportBackup.mockResolvedValue({ bytes: 128 });
    await expect(saveLocalFile('{"ok":true}', 'kohei_backup.json')).resolves.toEqual({ bytes: 128 });
    expect(mockPlugin.exportBackup).toHaveBeenCalledWith(expect.objectContaining({ json: '{"ok":true}', filename: 'kohei_backup.json' }));

    // Cancelled picker resolves cleanly
    mockPlugin.exportBackup.mockResolvedValueOnce({ cancelled: true });
    await expect(saveLocalFile('{"ok":true}', 'kohei_backup.json')).resolves.toEqual({ cancelled: true });

    // Non-cancelled result without valid byte count throws
    mockPlugin.exportBackup.mockResolvedValueOnce({ bytes: 0 });
    await expect(saveLocalFile('{"ok":true}', 'kohei_backup.json')).rejects.toThrow(/byte count/i);

    // Binary .xlsx export uses exportFile with base64
    mockPlugin.exportFile.mockResolvedValue({ bytes: 4096 });
    const xlsxBlob = new Blob([new Uint8Array([80, 75, 3, 4])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    await expect(saveLocalFile(xlsxBlob, 'kohei_data.xlsx')).resolves.toEqual({ bytes: 4096 });
    expect(mockPlugin.exportFile).toHaveBeenCalledWith(expect.objectContaining({ kind: 'xlsx', filename: 'kohei_data.xlsx' }));

    // Share routes text vs base64
    mockPlugin.shareFile.mockResolvedValue({ bytes: 256 });
    await expect(shareLocalFile('{"ok":true}', 'kohei.json', 'Kohei')).resolves.toEqual({ bytes: 256 });
    expect(mockPlugin.shareFile).toHaveBeenCalledWith(expect.objectContaining({ text: '{"ok":true}', kind: 'json', filename: 'kohei.json' }));

    mockPlugin.shareFile.mockResolvedValueOnce({ bytes: 512 });
    await expect(shareLocalFile(xlsxBlob, 'kohei_data.xlsx', 'Kohei')).resolves.toEqual({ bytes: 512 });
    expect(mockPlugin.shareFile).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'xlsx', filename: 'kohei_data.xlsx' }));

    // Recovery bridge
    mockPlugin.takeLastExport.mockResolvedValue({
      exports: [{ id: '1', status: 'saved', filename: 'kohei_backup.json', bytes: 128 }],
    });
    const records = await takeNativeExports();
    expect(records).toHaveLength(1);
    expect(records[0].status).toBe('saved');

    const removeSpy = vi.fn();
    mockPlugin.addListener.mockResolvedValue({ remove: removeSpy });
    const unsub = onNativeExportFinished(() => undefined);
    await Promise.resolve();
    unsub();
    expect(removeSpy).toHaveBeenCalledTimes(1);
  });
});

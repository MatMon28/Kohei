import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../src/components/common/ErrorBoundary';
import { emptyState } from '../src/context/appStorage';
import { deleteDatabase, openDb, STORE_META, STORE_PROFILES } from '../src/storage/idb';
import type { AppState } from '../src/types';

const { mockSaveLocalFile, mockLoadState, mockListProfiles, mockLoadStateForProfile } = vi.hoisted(() => ({
  mockSaveLocalFile: vi.fn(),
  mockLoadState: vi.fn(),
  mockListProfiles: vi.fn(),
  mockLoadStateForProfile: vi.fn(),
}));

vi.mock('../src/utils/fileExport', () => ({ saveLocalFile: mockSaveLocalFile }));
vi.mock('../src/storage/repository', () => ({
  loadState: mockLoadState,
  listProfiles: mockListProfiles,
  loadStateForProfile: mockLoadStateForProfile,
}));

let shouldThrow = true;
function Bomb() {
  if (shouldThrow) throw new Error('boom');
  return <p>recovered content</p>;
}

function sampleState(role: 'GYMNAST' | 'COACH' = 'GYMNAST', id = 'p1'): AppState {
  const base = emptyState({});
  return {
    ...base,
    profile: {
      id,
      role,
      name: role === 'COACH' ? 'Coach Sam' : 'Test',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
  };
}

describe('ErrorBoundary', () => {
  beforeEach(async () => {
    shouldThrow = true;
    mockSaveLocalFile.mockReset();
    mockLoadState.mockReset();
    mockListProfiles.mockReset().mockResolvedValue([]);
    mockLoadStateForProfile.mockReset();
    await deleteDatabase();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.lang = '';
  });

  it('renders the root recovery card with reload, backup and technical details', () => {
    render(<ErrorBoundary scope="root"><Bomb /></ErrorBoundary>);
    expect(screen.getByRole('alert').textContent).toContain('boom');
    expect(screen.getByRole('button', { name: 'Reload app' }).getAttribute('type')).toBe('button');
    expect(screen.getByRole('button', { name: /emergency JSON backup/i }).getAttribute('type')).toBe('button');
  });

  it('uses Italian copy when the document language is it', () => {
    document.documentElement.lang = 'it';
    render(<ErrorBoundary scope="root"><Bomb /></ErrorBoundary>);
    expect(screen.getByRole('button', { name: 'Ricarica app' }).textContent).toBe('Ricarica app');
  });

  it('tab scope: Retry re-renders children once the cause is fixed, Home calls back', () => {
    const onHome = vi.fn();
    render(<ErrorBoundary scope="tab" onHome={onHome}><Bomb /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: 'Go to Home tab' }));
    expect(onHome).toHaveBeenCalledTimes(1);
    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByText('recovered content').textContent).toBe('recovered content');
  });

  it('emergency backup exports dual accounts when both Gymnast and Coach profiles exist and handles cancel/busy states', async () => {
    const gym = sampleState('GYMNAST', 'p1');
    const coach = sampleState('COACH', 'c1');
    mockLoadState.mockResolvedValue(gym);
    mockListProfiles.mockResolvedValue([gym.profile, coach.profile]);
    mockLoadStateForProfile.mockResolvedValue(coach);

    let resolveSave!: (val: { bytes: number; cancelled?: boolean }) => void;
    mockSaveLocalFile.mockImplementation(() => new Promise((r) => { resolveSave = r; }));

    render(<ErrorBoundary scope="root"><Bomb /></ErrorBoundary>);
    const btn = screen.getByRole('button', { name: /emergency JSON backup/i }) as HTMLButtonElement;
    fireEvent.click(btn);
    expect(btn.disabled).toBe(true);

    await waitFor(() => expect(mockSaveLocalFile).toHaveBeenCalledTimes(1));
    const [json, filename] = mockSaveLocalFile.mock.calls[0] as [string, string];
    expect(filename).toMatch(/^kohei_backup_.*\.json$/);
    const parsed = JSON.parse(json) as { format: string; accounts: { gymnast?: { profile: { id: string } }; coach?: { profile: { id: string } } } };
    expect(parsed.format).toBe('kohei-backup');
    expect(parsed.accounts.gymnast?.profile.id).toBe('p1');
    expect(parsed.accounts.coach?.profile.id).toBe('c1');

    resolveSave({ bytes: 0, cancelled: true });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Backup cancelled.'));
    expect(btn.disabled).toBe(false);
  });

  it('falls back to tier-2 raw IndexedDB dump when loadState throws while IDB has rows', async () => {
    const db = await openDb();
    expect(db).not.toBeNull();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction([STORE_META, STORE_PROFILES], 'readwrite');
      tx.objectStore(STORE_META).put('p1', 'activeProfileId');
      tx.objectStore(STORE_PROFILES).put(sampleState().profile!);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    mockLoadState.mockRejectedValue(new Error('migration exploded'));
    mockSaveLocalFile.mockResolvedValue({ bytes: 50 });
    render(<ErrorBoundary scope="root"><Bomb /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: /emergency JSON backup/i }));
    await waitFor(() => expect(mockSaveLocalFile).toHaveBeenCalledTimes(1));
    const [json, filename] = mockSaveLocalFile.mock.calls[0] as [string, string];
    expect(filename).toBe('kohei_emergency_raw_dump.json');
    const parsed = JSON.parse(json) as { format: string; stores: { profiles: Array<{ id: string }> } };
    expect(parsed.format).toBe('kohei-emergency-raw-dump');
    expect(parsed.stores.profiles[0].id).toBe('p1');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Backup saved.'));
  });

  it('falls back to the raw localStorage copy when loadState throws and IDB is empty', async () => {
    mockLoadState.mockRejectedValue(new Error('idb dead'));
    mockSaveLocalFile.mockResolvedValue({ bytes: 10 });
    localStorage.setItem('kohei_state_fallback', JSON.stringify({ profiles: { p1: { schemaVersion: 1 } } }));
    render(<ErrorBoundary scope="tab"><Bomb /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: /emergency JSON backup/i }));
    await waitFor(() => expect(mockSaveLocalFile).toHaveBeenCalledTimes(1));
    const [json, filename] = mockSaveLocalFile.mock.calls[0] as [string, string];
    expect(filename).toBe('kohei_emergency_local_fallback.json');
    expect(() => JSON.parse(json)).not.toThrow();
  });

  it('shows an inline error when nothing can be recovered', async () => {
    mockLoadState.mockRejectedValue(new Error('idb dead'));
    render(<ErrorBoundary scope="root"><Bomb /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: /emergency JSON backup/i }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Backup failed'));
    expect(mockSaveLocalFile).not.toHaveBeenCalled();
  });
});

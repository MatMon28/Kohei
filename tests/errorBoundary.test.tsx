import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../src/components/common/ErrorBoundary';
import { emptyState } from '../src/context/appStorage';
import type { AppState } from '../src/types';

const { mockSaveLocalFile, mockLoadState } = vi.hoisted(() => ({
  mockSaveLocalFile: vi.fn(),
  mockLoadState: vi.fn(),
}));

vi.mock('../src/utils/fileExport', () => ({ saveLocalFile: mockSaveLocalFile }));
vi.mock('../src/storage/repository', () => ({
  loadState: mockLoadState,
  listProfiles: vi.fn().mockResolvedValue([]),
  loadStateForProfile: vi.fn(),
}));

let shouldThrow = true;
function Bomb() {
  if (shouldThrow) throw new Error('boom');
  return <p>recovered content</p>;
}

function sampleState(): AppState {
  const base = emptyState({});
  return {
    ...base,
    profile: { id: 'p1', name: 'Test', discipline: 'MAG', onboardingCompleted: true, language: 'en' } as AppState['profile'],
  };
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    shouldThrow = true;
    mockSaveLocalFile.mockReset();
    mockLoadState.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.documentElement.lang = '';
  });

  it('renders the root recovery card with reload, backup and technical details', () => {
    render(<ErrorBoundary scope="root"><Bomb /></ErrorBoundary>);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reload app' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /emergency JSON backup/i })).toBeTruthy();
    expect(screen.getByText('boom')).toBeTruthy();
  });

  it('uses Italian copy when the document language is it', () => {
    document.documentElement.lang = 'it';
    render(<ErrorBoundary scope="root"><Bomb /></ErrorBoundary>);
    expect(screen.getByRole('button', { name: 'Ricarica app' })).toBeTruthy();
  });

  it('tab scope: Retry re-renders children once the cause is fixed, Home calls back', () => {
    const onHome = vi.fn();
    render(<ErrorBoundary scope="tab" onHome={onHome}><Bomb /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: 'Go to Home tab' }));
    expect(onHome).toHaveBeenCalledTimes(1);
    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByText('recovered content')).toBeTruthy();
  });

  it('emergency backup saves valid JSON built from the stored state', async () => {
    mockLoadState.mockResolvedValue(sampleState());
    mockSaveLocalFile.mockResolvedValue({ bytes: 10 });
    render(<ErrorBoundary scope="root"><Bomb /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: /emergency JSON backup/i }));
    await waitFor(() => expect(mockSaveLocalFile).toHaveBeenCalledTimes(1));
    const [json, filename] = mockSaveLocalFile.mock.calls[0] as [string, string];
    expect(filename).toMatch(/^kohei_backup_.*\.json$/);
    const parsed = JSON.parse(json) as { format: string; state: { profile: { id: string } } };
    expect(parsed.format).toBe('kohei-backup');
    expect(parsed.state.profile.id).toBe('p1');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Backup saved.'));
  });

  it('falls back to the raw localStorage copy when loadState throws', async () => {
    mockLoadState.mockRejectedValue(new Error('idb dead'));
    mockSaveLocalFile.mockResolvedValue({ bytes: 10 });
    localStorage.setItem('kohei_state_fallback', JSON.stringify({ profiles: { p1: { schemaVersion: 1 } } }));
    render(<ErrorBoundary scope="tab"><Bomb /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: /emergency JSON backup/i }));
    await waitFor(() => expect(mockSaveLocalFile).toHaveBeenCalledTimes(1));
    const [json, filename] = mockSaveLocalFile.mock.calls[0] as [string, string];
    expect(filename).toBe('kohei_emergency_local_fallback.json');
    expect(() => JSON.parse(json)).not.toThrow();
    localStorage.removeItem('kohei_state_fallback');
  });

  it('shows an inline error when nothing can be recovered', async () => {
    mockLoadState.mockRejectedValue(new Error('idb dead'));
    localStorage.removeItem('kohei_state_fallback');
    render(<ErrorBoundary scope="root"><Bomb /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: /emergency JSON backup/i }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Backup failed'));
    expect(mockSaveLocalFile).not.toHaveBeenCalled();
  });
});

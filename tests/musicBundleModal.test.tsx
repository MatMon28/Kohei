import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MusicBundleModal } from '../src/components/modals/MusicBundleModal';
import { AppProvider, useAppState } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { en } from '../src/i18n/en';
import type { AppState } from '../src/types';

const { mockCanShareFile, mockSaveLocalFile, mockShareLocalFile, mockExportMusicBundleZip, mockImportMusicBundleZip } = vi.hoisted(() => ({
  mockCanShareFile: vi.fn(),
  mockSaveLocalFile: vi.fn(),
  mockShareLocalFile: vi.fn(),
  mockExportMusicBundleZip: vi.fn(),
  mockImportMusicBundleZip: vi.fn(),
}));

vi.mock('../src/utils/fileExport', () => ({
  canShareFile: mockCanShareFile,
  saveLocalFile: mockSaveLocalFile,
  shareLocalFile: mockShareLocalFile,
  formatBytes: (n: number) => `${n} B`,
}));

vi.mock('../src/utils/musicBundle', () => ({
  exportMusicBundleZip: mockExportMusicBundleZip,
  importMusicBundleZip: mockImportMusicBundleZip,
}));

function makeCoachState(withTrack = true): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'coach-1',
      role: 'COACH',
      name: 'Coach',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    coachMusicTracks: withTrack
      ? [{ id: 'tr-1', title: 'Floor', mimeType: 'audio/mpeg', durationSeconds: 90, sizeBytes: 1000, createdAt: '2026-01-01T00:00:00Z' }]
      : [],
  };
}

function TrackProbe() {
  const { state } = useAppState();
  return <span data-testid="track-count">{state.coachMusicTracks.length}</span>;
}

describe('MusicBundleModal', () => {
  beforeEach(() => {
    mockCanShareFile.mockReset();
    mockSaveLocalFile.mockReset();
    mockShareLocalFile.mockReset();
    mockExportMusicBundleZip.mockReset();
    mockImportMusicBundleZip.mockReset();
  });

  it('shows an error alert when attempting to export an empty music library', () => {
    render(
      <AppProvider initial={makeCoachState(false)}>
        <MusicBundleModal onClose={vi.fn()} />
      </AppProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: en.music.bundleExportBtn }));
    expect(screen.getByRole('alert').textContent).toContain(en.music.bundleEmpty);
    expect(mockExportMusicBundleZip).not.toHaveBeenCalled();
  });

  it('saves directly when canShareFile is false, and opens SaveOrShareModal when canShareFile is true', async () => {
    const zipBlob = new Blob(['zip-bytes'], { type: 'application/zip' });
    mockExportMusicBundleZip.mockResolvedValue({
      nativeHandled: false,
      blob: zipBlob,
      filename: 'kohei-music-bundle.zip',
      bytes: zipBlob.size,
      trackCount: 1,
    });
    mockCanShareFile.mockReturnValue(false);
    mockSaveLocalFile.mockResolvedValue({ bytes: zipBlob.size });

    const { rerender } = render(
      <AppProvider initial={makeCoachState(true)}>
        <MusicBundleModal onClose={vi.fn()} />
      </AppProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: en.music.bundleExportBtn }));
    await waitFor(() => expect(mockSaveLocalFile).toHaveBeenCalledWith(zipBlob, 'kohei-music-bundle.zip'));
    expect(mockCanShareFile).toHaveBeenCalledWith(zipBlob, 'kohei-music-bundle.zip');
    expect(screen.getByRole('status').textContent).toContain('1');

    // Now with canShareFile: true -> opens SaveOrShareModal and routes Share button to shareLocalFile
    mockCanShareFile.mockReturnValue(true);
    mockShareLocalFile.mockResolvedValue({ bytes: zipBlob.size });
    rerender(
      <AppProvider initial={makeCoachState(true)}>
        <MusicBundleModal onClose={vi.fn()} />
      </AppProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: en.music.bundleExportBtn }));
    const shareBtn = await screen.findByRole('button', { name: /Share…/i });
    fireEvent.click(shareBtn);
    await waitFor(() => expect(mockShareLocalFile).toHaveBeenCalledWith(zipBlob, 'kohei-music-bundle.zip', en.music.bundleModalTitle));
  });

  it('imports a ZIP bundle into AppContext state, reports unmatched summary, and surfaces import errors', async () => {
    mockImportMusicBundleZip.mockResolvedValueOnce({
      tracks: [
        { id: 'tr-1', title: 'Floor', mimeType: 'audio/mpeg', durationSeconds: 90, sizeBytes: 1000, createdAt: '2026-01-01T00:00:00Z' },
        { id: 'tr-2', title: 'Beam', mimeType: 'audio/mpeg', durationSeconds: 80, sizeBytes: 900, createdAt: '2026-01-02T00:00:00Z' },
      ],
      folders: [],
      assignments: [],
      coachGymnastMusicOrder: {},
      summary: { addedTracks: 1, reusedTracks: 1, addedAssignments: 2, unmatchedCount: 1 },
    });

    render(
      <AppProvider initial={makeCoachState(true)}>
        <MusicBundleModal onClose={vi.fn()} />
        <TrackProbe />
      </AppProvider>,
    );

    const fileInput = document.body.querySelector<HTMLInputElement>('input[type="file"]')!;
    const zipFile = new File(['zip'], 'bundle.zip', { type: 'application/zip' });
    fireEvent.change(fileInput, { target: { files: [zipFile] } });

    await waitFor(() => expect(screen.getByTestId('track-count').textContent).toBe('2'));
    const statusText = screen.getByRole('status').textContent ?? '';
    expect(statusText).toContain('1');
    expect(statusText).toContain('2');

    // Import failure surfaces error banner with detail
    mockImportMusicBundleZip.mockRejectedValueOnce(new Error('Corrupt ZIP'));
    fireEvent.change(fileInput, { target: { files: [zipFile] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Corrupt ZIP'));
  });
});

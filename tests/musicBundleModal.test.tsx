import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MusicBundleModal } from '../src/components/modals/MusicBundleModal';
import { en } from '../src/i18n/en';

const { mockCanShareFile, mockSaveLocalFile, mockExportMusicBundleZip } = vi.hoisted(() => ({
  mockCanShareFile: vi.fn(),
  mockSaveLocalFile: vi.fn(),
  mockExportMusicBundleZip: vi.fn(),
}));

vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    state: {
      coachMusicTracks: [{ id: 'tr-1', title: 'Floor', durationSeconds: 90, createdAt: '2026-01-01' }],
      coachMusicFolders: [],
      coachMusicAssignments: [],
      settings: {},
    },
    mutate: vi.fn(),
    lang: 'en',
    t: en,
  }),
}));

vi.mock('../src/utils/fileExport', () => ({
  canShareFile: mockCanShareFile,
  saveLocalFile: mockSaveLocalFile,
  shareLocalFile: vi.fn(),
}));

vi.mock('../src/utils/musicBundle', () => ({
  exportMusicBundleZip: mockExportMusicBundleZip,
  importMusicBundleZip: vi.fn(),
}));

describe('MusicBundleModal', () => {
  it('calls canShareFile with (Blob, filename) when exporting a bundle', async () => {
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

    render(<MusicBundleModal onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Export Music Bundle/i }));

    await waitFor(() => {
      expect(mockCanShareFile).toHaveBeenCalledWith(zipBlob, 'kohei-music-bundle.zip');
    });
    expect(mockSaveLocalFile).toHaveBeenCalledWith(zipBlob, 'kohei-music-bundle.zip');
  });
});

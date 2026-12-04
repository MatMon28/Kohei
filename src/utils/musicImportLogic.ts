import type { Language } from '../types';

export type ImportAssignMode = 'folder' | 'gymnast' | 'prepPlan';

export interface DraftImportFile {
  tempId: string;
  filename: string;
  title: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number;
  blob?: Blob;
  nativeFilePath?: string;
  assignMode: ImportAssignMode;
  groupId: string; // '' | groupId | 'UNASSIGNED'
  groupExplicitlySet: boolean;
  athleteId: string;
  prepPlanId: string;
}

export function stripAudioExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || filename;
}

export function defaultBatchFolderName(source: 'whatsapp' | 'share' | 'files', date: Date, lang: Language): string {
  const formatted = date.toLocaleDateString(lang === 'it' ? 'it-IT' : 'en-US', {
    month: 'short',
    day: 'numeric',
  });
  if (source === 'whatsapp') return `WhatsApp · ${formatted}`;
  return lang === 'it' ? `Importati · ${formatted}` : `Imported · ${formatted}`;
}

export function createDraftImportItems(
  inputs: Array<{
    tempId: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    durationSeconds: number;
    blob?: Blob;
    nativeFilePath?: string;
  }>,
): DraftImportFile[] {
  const multi = inputs.length > 1;
  return inputs.map((item) => ({
    ...item,
    title: stripAudioExtension(item.filename),
    assignMode: multi ? 'folder' : 'gymnast',
    groupId: '',
    groupExplicitlySet: false,
    athleteId: '',
    prepPlanId: '',
  }));
}

/**
 * Sticky Group Memory: when the coach selects a Group on track #i,
 * automatically pre-select that same Group for all subsequent tracks (j > i)
 * unless the coach already explicitly chose a Group on track #j.
 */
export function applyStickyGroupSelection(
  items: DraftImportFile[],
  editedIndex: number,
  groupId: string,
  validAthleteIdsForGroup?: Set<string>,
): DraftImportFile[] {
  return items.map((item, idx) => {
    if (idx === editedIndex) {
      const keepAthlete = validAthleteIdsForGroup ? validAthleteIdsForGroup.has(item.athleteId) : false;
      return {
        ...item,
        groupId,
        groupExplicitlySet: true,
        athleteId: keepAthlete ? item.athleteId : '',
      };
    }
    if (idx > editedIndex && !item.groupExplicitlySet) {
      const keepAthlete = validAthleteIdsForGroup ? validAthleteIdsForGroup.has(item.athleteId) : false;
      return {
        ...item,
        groupId,
        athleteId: keepAthlete ? item.athleteId : '',
      };
    }
    return item;
  });
}

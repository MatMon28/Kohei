import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { archiveCoachInjury, unarchiveCoachInjury, upsertCoachInjury } from '../src/context/actions';
import type { CoachInjury } from '../src/types';

describe('Coach injury archiving and post-archive editing', () => {
  it('auto-sets toDate to today on archive and keeps all fields editable afterward', () => {
    const injury: CoachInjury = {
      id: 'inj_1',
      athleteId: 'ath_1',
      title: 'Wrist sprain',
      restrictedApparatus: ['PH', 'PB'],
      fromDate: '2026-11-20',
      notes: 'Tape before pommel',
      archived: false,
      updatedAt: '2026-11-20T10:00:00.000Z',
    };

    let state = upsertCoachInjury(emptyState(), injury);
    state = archiveCoachInjury(state, 'inj_1', '2026-12-04');

    const archived = state.coachInjuries[0];
    expect(archived.archived).toBe(true);
    expect(archived.toDate).toBe('2026-12-04');

    // Post-archive edit preserves archived status and updates fields
    state = upsertCoachInjury(state, {
      ...archived,
      title: 'Right wrist sprain (resolved)',
      toDate: '2026-12-03',
      restrictedApparatus: ['PH'],
      notes: 'Cleared for PB',
    });
    const edited = state.coachInjuries[0];
    expect(edited.archived).toBe(true);
    expect(edited.title).toBe('Right wrist sprain (resolved)');
    expect(edited.toDate).toBe('2026-12-03');
    expect(edited.restrictedApparatus).toEqual(['PH']);

    state = unarchiveCoachInjury(state, 'inj_1');
    expect(state.coachInjuries[0].archived).toBe(false);
  });
});

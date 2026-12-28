import type {
  CoachAthlete,
  CoachCompetition,
  CoachGroup,
  CoachInjury,
  CoachPlannedSession,
  Language,
  PrepPlan,
} from '../types';
import { shiftDay, todayKey } from '../utils/dates';

export interface CoachTourPreviewData {
  group: CoachGroup;
  athletes: CoachAthlete[];
  injuries: CoachInjury[];
  session: CoachPlannedSession;
  prepPlan: PrepPlan;
  competition: CoachCompetition;
  musicSampleTitle: string;
}

/**
 * Pure in-memory read-only example data rendered ONLY while a Coach page's Spotlight Tour
 * is active and the real dataset is empty. Never persisted to AppState, IndexedDB, or localStorage.
 */
export function getCoachTourPreview(lang: Language): CoachTourPreviewData {
  const today = todayKey();
  const now = '2026-01-01T12:00:00.000Z';
  const group: CoachGroup = {
    id: '__tour_group__',
    name: lang === 'it' ? 'Gruppo Esempio (Senior)' : 'Sample Group (Senior)',
    discipline: 'WAG',
    categoryIds: ['senior'],
    tone: 'FX',
    coachIds: [],
    trainingDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
    startTime: '16:30',
    endTime: '19:00',
    subgroups: [],
    updatedAt: now,
  };

  const athletes: CoachAthlete[] = [
    {
      id: '__tour_ath_1__',
      name: lang === 'it' ? 'Giulia (Esempio)' : 'Maya (Sample)',
      discipline: 'WAG',
      groupIds: [group.id],
      subgroupByGroup: {},
      skillsToLearn: [],
      notes: '',
      updatedAt: now,
    },
    {
      id: '__tour_ath_2__',
      name: lang === 'it' ? 'Sofia (Esempio)' : 'Chloe (Sample)',
      discipline: 'WAG',
      groupIds: [group.id],
      subgroupByGroup: {},
      skillsToLearn: [],
      notes: '',
      updatedAt: now,
    },
  ];

  const injuries: CoachInjury[] = [
    {
      id: '__tour_inj_1__',
      athleteId: athletes[1].id,
      title: lang === 'it' ? 'Caviglia sinistra' : 'Left ankle',
      fromDate: today,
      restrictedApparatus: ['FX', 'VT'],
      archived: false,
      updatedAt: now,
    },
  ];

  const session: CoachPlannedSession = {
    id: '__tour_sess_1__',
    groupId: group.id,
    startTime: '16:30',
    endTime: '17:30',
    name: group.name,
    isRest: false,
    blocks: [
      {
        id: '__tour_blk_1__',
        kind: 'APPARATUS',
        startTime: '16:30',
        endTime: '17:00',
        minutes: 30,
        splitBySubgroup: false,
        activity: 'UB',
      },
      {
        id: '__tour_blk_2__',
        kind: 'APPARATUS',
        startTime: '17:00',
        endTime: '17:30',
        minutes: 30,
        splitBySubgroup: false,
        activity: 'BB',
      },
    ],
  };

  const prepPlan: PrepPlan = {
    id: '__tour_prep_1__',
    categoryId: 'conditioning',
    name: lang === 'it' ? 'Circuito Core (Esempio)' : 'Core Circuit (Sample)',
    mode: 'TIMED',
    items: [],
    groupIds: [group.id],
    isArchived: false,
    updatedAt: now,
  };

  const competition: CoachCompetition = {
    id: '__tour_comp_1__',
    groupId: group.id,
    name: lang === 'it' ? 'Trofeo Regionale (Esempio)' : 'Regional Meet (Sample)',
    date: shiftDay(today, 12),
    competitionContext: 'TEAM',
    location: lang === 'it' ? 'Palazzetto dello Sport' : 'City Arena',
    participants: [
      { athleteId: athletes[0].id, status: 'COMPETING' },
      { athleteId: athletes[1].id, status: 'MAYBE' },
    ],
    cancelGroupTraining: false,
    updatedAt: now,
  };

  return {
    group,
    athletes,
    injuries,
    session,
    prepPlan,
    competition,
    musicSampleTitle: lang === 'it' ? 'Musica Corpo Libero (Esempio)' : 'Floor Music (Sample)',
  };
}

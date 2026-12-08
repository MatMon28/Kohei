import { BUILTIN_COACH_CATEGORIES } from './coachDefaults';
import type {
  AppState,
  CoachAthlete,
  CoachAttendanceRecord,
  CoachCategory,
  CoachGroup,
  CoachInjury,
  CoachNote,
  CoachPerson,
  CoachPlace,
  CoachPlanTemplate,
  CoachRecurringPlan,
  FocusCounterLog,
  PrepPlan,
  WeekdayKey,
} from '../types';
import { shiftDay, todayKey } from '../utils/dates';
import { uid } from '../utils/ids';
import { WEEKDAYS_MON_FIRST } from '../utils/planning';
import { initialsOf } from '../utils/search';

export function buildCoachDemoState(base: AppState): AppState {
  const lang = base.profile?.language ?? 'en';
  const it = lang === 'it';
  const now = new Date().toISOString();
  const today = todayKey();
  const yesterday = shiftDay(today, -1);

  const meName = base.profile?.name?.trim() || (it ? 'Coach Marco' : 'Coach Alex');
  const me: CoachPerson = {
    id: 'coach_me',
    name: meName,
    initials: initialsOf(meName),
    role: it ? 'Allenatore Capo' : 'Head Coach',
    tone: 'FX',
    isMe: true,
    updatedAt: now,
  };
  const assistant: CoachPerson = {
    id: 'coach_asst',
    name: it ? 'Sofia Conti' : 'Elena Vance',
    initials: it ? 'SC' : 'EV',
    role: it ? 'Assistente' : 'Assistant Coach',
    tone: 'PB',
    isMe: false,
    updatedAt: now,
  };

  const places: CoachPlace[] = [
    { id: 'place_main', name: it ? 'Palestra Principale' : 'Main Gym', tone: 'FX', order: 0, updatedAt: now },
    { id: 'place_pit', name: it ? 'Zona Buca' : 'Pit Area', tone: 'VT', order: 1, updatedAt: now },
    { id: 'place_small', name: it ? 'Sala Piccola' : 'Small Hall', tone: 'COND', order: 2, updatedAt: now },
  ];

  const categories: CoachCategory[] = [
    ...BUILTIN_COACH_CATEGORIES.map((c) => ({ ...c })),
    { id: 'cat_allieve', name: it ? 'Allieve' : 'Level 4–6', isBuiltin: false, order: 2, updatedAt: now },
    { id: 'cat_preag', name: it ? 'Preagonismo' : 'Pre-Team', isBuiltin: false, order: 3, updatedAt: now },
  ];

  const gMag: CoachGroup = {
    id: 'grp_mag_sr',
    name: it ? 'MAG Agonistica' : 'Senior MAG',
    discipline: 'MAG',
    categoryIds: ['senior', 'junior'],
    tone: 'FX',
    coachIds: [me.id, assistant.id],
    defaultPlaceId: 'place_main',
    trainingDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
    startTime: '16:00',
    endTime: '19:00',
    subgroups: [
      { id: 'sg_mag_a', name: it ? 'Gruppo A' : 'Subgroup A', short: 'A', defaultCoachId: me.id },
      { id: 'sg_mag_b', name: it ? 'Gruppo B' : 'Subgroup B', short: 'B', defaultCoachId: assistant.id },
    ],
    updatedAt: now,
  };

  const gWag: CoachGroup = {
    id: 'grp_wag_jr',
    name: it ? 'WAG Junior' : 'Junior WAG',
    discipline: 'WAG',
    categoryIds: ['junior'],
    tone: 'VT',
    coachIds: [me.id],
    defaultPlaceId: 'place_main',
    trainingDays: ['mon', 'tue', 'thu', 'fri', 'sat'],
    startTime: '15:30',
    endTime: '18:30',
    subgroups: [
      { id: 'sg_wag_1', name: it ? 'Squadra 1' : 'Team 1', short: '1', defaultCoachId: me.id },
      { id: 'sg_wag_2', name: it ? 'Squadra 2' : 'Team 2', short: '2', defaultCoachId: assistant.id },
    ],
    updatedAt: now,
  };

  const gBase: CoachGroup = {
    id: 'grp_allieve',
    name: it ? 'Allieve' : 'Pre-Team',
    discipline: 'WAG',
    categoryIds: ['cat_allieve', 'cat_preag'],
    tone: 'COND',
    coachIds: [assistant.id],
    defaultPlaceId: 'place_small',
    trainingDays: ['mon', 'wed', 'fri'],
    startTime: '17:00',
    endTime: '18:30',
    subgroups: [],
    updatedAt: now,
  };

  const athletes: CoachAthlete[] = [
    {
      id: 'ath_1',
      name: it ? 'Luca Rossi' : 'Liam Carter',
      discipline: 'MAG',
      categoryId: 'senior',
      groupIds: [gMag.id],
      subgroupByGroup: { [gMag.id]: 'sg_mag_a' },
      skillsToLearn: [
        { id: uid(), apparatus: 'FX', name: it ? 'Doppio salto teso' : 'Double back layout', status: 'LEARNING' },
        { id: uid(), apparatus: 'PH', name: it ? 'Mulinelli su una maniglia' : 'Single pommel circles', status: 'COMPETITION_READY' },
      ],
      notes: it ? 'Ottima spinta al volteggio.' : 'Strong block on vault.',
      updatedAt: now,
    },
    {
      id: 'ath_2',
      name: it ? 'Matteo Bianchi' : 'Noah Brooks',
      discipline: 'MAG',
      categoryId: 'senior',
      groupIds: [gMag.id],
      subgroupByGroup: { [gMag.id]: 'sg_mag_a' },
      skillsToLearn: [
        { id: uid(), apparatus: 'HB', name: it ? 'Tkachev' : 'Tkachev release', status: 'WISHLIST' },
      ],
      notes: '',
      updatedAt: now,
    },
    {
      id: 'ath_3',
      name: it ? 'Davide Ferri' : 'Ethan Reed',
      discipline: 'MAG',
      categoryId: 'junior',
      groupIds: [gMag.id],
      subgroupByGroup: { [gMag.id]: 'sg_mag_b' },
      skillsToLearn: [
        { id: uid(), apparatus: 'PB', name: it ? 'Gran volta' : 'Giant swing', status: 'LEARNING' },
      ],
      notes: '',
      updatedAt: now,
    },
    {
      id: 'ath_4',
      name: it ? 'Tommaso Neri' : 'Owen Hill',
      discipline: 'MAG',
      categoryId: 'junior',
      groupIds: [gMag.id],
      subgroupByGroup: { [gMag.id]: undefined }, // intentionally unassigned subgroup
      skillsToLearn: [],
      notes: '',
      updatedAt: now,
    },
    {
      id: 'ath_5',
      name: it ? 'Giulia Moretti' : 'Maya Lin',
      discipline: 'WAG',
      categoryId: 'junior',
      groupIds: [gWag.id],
      subgroupByGroup: { [gWag.id]: 'sg_wag_1' },
      skillsToLearn: [
        { id: uid(), apparatus: 'BB', name: it ? 'Serie acrobatica flic-salto' : 'BHS + Back layout step-out', status: 'LEARNING' },
      ],
      notes: '',
      updatedAt: now,
    },
    {
      id: 'ath_6',
      name: it ? 'Chiara Esposito' : 'Chloe Bennett',
      discipline: 'WAG',
      categoryId: 'junior',
      groupIds: [gWag.id, gBase.id], // multi-group athlete
      subgroupByGroup: { [gWag.id]: 'sg_wag_2' },
      skillsToLearn: [
        { id: uid(), apparatus: 'UB', name: it ? 'Passaggio Pak' : 'Pak salto', status: 'WISHLIST' },
      ],
      notes: '',
      updatedAt: now,
    },
    {
      id: 'ath_7',
      name: it ? 'Alice Fontana' : 'Emma Hayes',
      discipline: 'WAG',
      categoryId: 'cat_allieve',
      groupIds: [gBase.id],
      subgroupByGroup: {},
      skillsToLearn: [
        { id: uid(), apparatus: 'FX', name: it ? 'Rondata flic' : 'Round-off BHS', status: 'COMPETITION_READY' },
      ],
      notes: '',
      updatedAt: now,
    },
  ];

  const injuries: CoachInjury[] = [
    {
      id: 'inj_1',
      athleteId: 'ath_1',
      title: it ? 'Fastidio polso destro' : 'Right wrist soreness',
      restrictedApparatus: ['PH', 'PB'],
      fromDate: shiftDay(today, -6),
      notes: it ? 'Evitare carichi massimali sulle maniglie.' : 'Avoid heavy pommel load.',
      archived: false,
      updatedAt: now,
    },
    {
      id: 'inj_2',
      athleteId: 'ath_5',
      title: it ? 'Distorsione caviglia' : 'Ankle sprain',
      restrictedApparatus: ['FX', 'VT'],
      fromDate: shiftDay(today, -28),
      toDate: shiftDay(today, -12),
      notes: it ? 'Recupero completato, rientro graduale.' : 'Recovered, cleared for full landings.',
      archived: true,
      updatedAt: now,
    },
  ];

  const prepPlans: PrepPlan[] = [
    {
      id: 'cprep_1',
      categoryId: 'warmup',
      name: it ? 'Riscaldamento Generale 20′' : 'General Warm-up 20′',
      mode: 'DURATION_FOCUS',
      items: [],
      durationMinutes: 20,
      groupIds: [gMag.id, gWag.id],
      isArchived: false,
      updatedAt: now,
    },
    {
      id: 'cprep_2',
      categoryId: 'conditioning',
      name: it ? 'Core & Tenuta Tabata' : 'Core & Hollow Tabata',
      mode: 'TABATA',
      items: [
        { id: uid(), name: it ? 'Barchetta' : 'Hollow hold' },
        { id: uid(), name: it ? 'Arco dorsale' : 'Arch hold' },
      ],
      tabata: { workSeconds: 30, restSeconds: 15, rounds: 6 },
      groupIds: [gMag.id],
      isArchived: false,
      updatedAt: now,
    },
    {
      id: 'cprep_3',
      categoryId: 'conditioning',
      name: it ? 'Circuito Forza & Mobilità' : 'Strength & Mobility Circuit',
      mode: 'CIRCUIT',
      circuit: { rounds: 3, restBetweenRoundsSeconds: 45 },
      items: [
        { id: uid(), name: it ? 'Trazioni' : 'Pull-ups', reps: 10, restSeconds: 15 },
        { id: uid(), name: it ? 'Tenuta squadra' : 'L-sit hold', durationSeconds: 30, restSeconds: 15 },
        { id: uid(), name: it ? 'Salti sul cubo' : 'Box jumps', reps: 12, restSeconds: 15 },
      ],
      groupIds: [gMag.id, gWag.id],
      isArchived: false,
      updatedAt: now,
    },
  ];

  const recurringPlans: CoachRecurringPlan[] = [];
  const activeDays: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  for (const wd of activeDays) {
    recurringPlans.push({
      id: `${gMag.id}:${wd}`,
      groupId: gMag.id,
      weekday: wd,
      isRest: false,
      sessions: [
        {
          id: uid(),
          groupId: gMag.id,
          placeId: 'place_main',
          startTime: '16:00',
          endTime: '19:00',
          name: gMag.name,
          isRest: false,
          blocks: [
            {
              id: uid(),
              kind: 'PREP',
              startTime: '16:00',
              endTime: '16:30',
              minutes: 30,
              placeId: 'place_main',
              splitBySubgroup: false,
              activity: 'warmup',
              prepPlanId: 'cprep_1',
              title: prepPlans[0].name,
            },
            {
              id: uid(),
              kind: 'APPARATUS',
              startTime: '16:30',
              endTime: '17:30',
              minutes: 60,
              placeId: 'place_main',
              splitBySubgroup: true,
              activity: 'FX',
              bySubgroup: {
                sg_mag_a: { kind: 'APPARATUS', activity: 'FX', notes: it ? 'Diagonali gara' : 'Comp passes', coachIdOverride: me.id },
                sg_mag_b: { kind: 'APPARATUS', activity: 'PH', notes: it ? 'Mulinelli base' : 'Circle volume', coachIdOverride: assistant.id },
              },
            },
            {
              id: uid(),
              kind: 'APPARATUS',
              startTime: '17:30',
              endTime: '18:30',
              minutes: 60,
              placeId: 'place_pit',
              splitBySubgroup: true,
              activity: 'VT',
              bySubgroup: {
                sg_mag_a: { kind: 'APPARATUS', activity: 'HB', notes: it ? 'Uscite in buca' : 'Pit dismounts', coachIdOverride: me.id },
                sg_mag_b: { kind: 'APPARATUS', activity: 'VT', notes: it ? 'Rincorsa e battuta' : 'Run & punch', coachIdOverride: assistant.id },
              },
            },
            {
              id: uid(),
              kind: 'PREP',
              startTime: '18:30',
              endTime: '19:00',
              minutes: 30,
              placeId: 'place_small',
              splitBySubgroup: false,
              activity: 'conditioning',
              prepPlanId: 'cprep_2',
              title: prepPlans[1].name,
            },
          ],
        },
      ],
      updatedAt: now,
    });

    if (gWag.trainingDays.includes(wd)) {
      recurringPlans.push({
        id: `${gWag.id}:${wd}`,
        groupId: gWag.id,
        weekday: wd,
        isRest: false,
        sessions: [
          {
            id: uid(),
            groupId: gWag.id,
            placeId: 'place_main',
            startTime: '15:30',
            endTime: '18:30',
            name: gWag.name,
            isRest: false,
            blocks: [
              {
                id: uid(),
                kind: 'PREP',
                startTime: '15:30',
                endTime: '16:00',
                minutes: 30,
                placeId: 'place_main',
                splitBySubgroup: false,
                activity: 'warmup',
                prepPlanId: 'cprep_1',
              },
              {
                id: uid(),
                kind: 'APPARATUS',
                startTime: '16:00',
                endTime: '17:15',
                minutes: 75,
                placeId: 'place_main',
                splitBySubgroup: true,
                activity: 'BB',
                bySubgroup: {
                  sg_wag_1: { kind: 'APPARATUS', activity: 'BB', notes: it ? 'Serie complete' : 'Full series', coachIdOverride: me.id },
                  sg_wag_2: { kind: 'APPARATUS', activity: 'UB', notes: it ? 'Kippe e oscillazioni' : 'Kips & casts', coachIdOverride: assistant.id },
                },
              },
              {
                id: uid(),
                kind: 'APPARATUS',
                startTime: '17:15',
                endTime: '18:30',
                minutes: 75,
                placeId: 'place_main',
                splitBySubgroup: false,
                activity: 'FX',
                notes: it ? 'Coreografia e diagonali' : 'Choreo & tumbling',
              },
            ],
          },
        ],
        updatedAt: now,
      });
    }

    if (gBase.trainingDays.includes(wd)) {
      recurringPlans.push({
        id: `${gBase.id}:${wd}`,
        groupId: gBase.id,
        weekday: wd,
        isRest: false,
        sessions: [
          {
            id: uid(),
            groupId: gBase.id,
            placeId: 'place_small',
            startTime: '17:00',
            endTime: '18:30',
            name: gBase.name,
            isRest: false,
            blocks: [
              {
                id: uid(),
                kind: 'PREP',
                startTime: '17:00',
                endTime: '17:30',
                minutes: 30,
                placeId: 'place_small',
                splitBySubgroup: false,
                activity: 'flexibility',
              },
              {
                id: uid(),
                kind: 'APPARATUS',
                startTime: '17:30',
                endTime: '18:30',
                minutes: 60,
                placeId: 'place_small',
                splitBySubgroup: false,
                activity: 'FX',
                notes: it ? 'Basi acrobatiche' : 'Acro fundamentals',
              },
            ],
          },
        ],
        updatedAt: now,
      });
    }
  }

  // Sunday rest
  for (const g of [gMag, gWag, gBase]) {
    recurringPlans.push({
      id: `${g.id}:sun`,
      groupId: g.id,
      weekday: 'sun',
      isRest: true,
      sessions: [],
      updatedAt: now,
    });
  }

  const template: CoachPlanTemplate = {
    id: 'ctpl_comp',
    name: it ? 'Periodo Gare' : 'Competition Period',
    groupId: gMag.id,
    weeksCount: 1,
    days: WEEKDAYS_MON_FIRST.map((wd) => {
      const rec = recurringPlans.find((r) => r.groupId === gMag.id && r.weekday === wd);
      return {
        weekIndex: 0,
        weekday: wd,
        isRest: rec ? rec.isRest : true,
        sessions: rec ? rec.sessions : [],
      };
    }),
    updatedAt: now,
  };

  const attendance: CoachAttendanceRecord[] = [
    { id: `${yesterday}:${gMag.id}:ath_3`, date: yesterday, groupId: gMag.id, athleteId: 'ath_3', status: 'LATE', updatedAt: now },
    { id: `${yesterday}:${gMag.id}:ath_4`, date: yesterday, groupId: gMag.id, athleteId: 'ath_4', status: 'ABSENT', updatedAt: now },
  ];

  const notes: CoachNote[] = [
    {
      id: uid(),
      date: today,
      loggedAt: now,
      groupId: gMag.id,
      athleteId: 'ath_1',
      text: it ? 'Ottima tenuta nelle parallele oggi.' : 'Clean handstand lines on PB today.',
      updatedAt: now,
    },
    {
      id: uid(),
      date: yesterday,
      loggedAt: now,
      groupId: gMag.id,
      text: it ? 'Verificare rincorse al volteggio domani.' : 'Check vault run-up steps tomorrow.',
      updatedAt: now,
    },
  ];

  const focusCounterLogs: FocusCounterLog[] = [
    {
      id: uid(),
      date: today,
      loggedAt: now,
      count: 24,
      mode: 'TAP',
      note: it ? 'Saltelli di prova' : 'Test vault approaches',
    },
    {
      id: uid(),
      date: yesterday,
      loggedAt: now,
      count: 42.5,
      mode: 'SUM',
      entries: [14.2, 13.8, 14.5],
      note: it ? 'Punteggi simulazione gara' : 'Mock meet scores',
    },
  ];

  return {
    ...base,
    prepPlans: [...base.prepPlans.filter((p) => !prepPlans.some((cp) => cp.id === p.id)), ...prepPlans],
    focusCounterLogs: [...base.focusCounterLogs, ...focusCounterLogs],
    coachPeople: [me, assistant],
    coachCategories: categories,
    coachPlaces: places,
    coachGroups: [gMag, gWag, gBase],
    coachAthletes: athletes,
    coachInjuries: injuries,
    coachAttendance: attendance,
    coachNotes: notes,
    coachRecurringPlans: recurringPlans,
    coachDayPlans: [],
    coachPlanTemplates: [template],
  };
}

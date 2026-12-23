import { BUILTIN_COACH_CATEGORIES } from './coachDefaults';
import { saveAudioBlob, saveNativeAudioFile } from '../storage/audioStore';
import type {
  AppState,
  CoachAthlete,
  CoachAttendanceRecord,
  CoachCategory,
  CoachGroup,
  CoachInjury,
  CoachMusicAssignment,
  CoachMusicFolder,
  CoachMusicMark,
  CoachMusicTargetType,
  CoachMusicTrack,
  CoachNote,
  CoachPerson,
  CoachPlace,
  CoachPlanTemplate,
  CoachRecurringPlan,
  FocusCounterLog,
  PrepPlan,
  WeekdayKey,
} from '../types';
import { isAndroidApp } from '../utils/android';
import { shiftDay, todayKey } from '../utils/dates';
import { blobToBase64 } from '../utils/fileExport';
import { uid } from '../utils/ids';
import { WEEKDAYS_MON_FIRST } from '../utils/planning';
import { initialsOf } from '../utils/search';

export type DemoAudioPreset = 'floor_upbeat' | 'floor_lyrical' | 'warmup_beat';

const WAV_SAMPLE_RATE = 11025;
const DEMO_TRACK_PRESETS: Record<string, DemoAudioPreset> = {
  demo_tr_upbeat: 'floor_upbeat',
  demo_tr_lyrical: 'floor_lyrical',
  demo_tr_warmup: 'warmup_beat',
};
const DEMO_PRESET_DURATIONS: Record<DemoAudioPreset, number> = {
  floor_upbeat: 16,
  floor_lyrical: 14,
  warmup_beat: 12,
};
const PRESET_CHORDS: Record<'floor_upbeat' | 'floor_lyrical', number[][]> = {
  floor_upbeat: [[261.63, 329.63, 392], [196, 246.94, 293.66], [220, 261.63, 329.63], [174.61, 220, 261.63]],
  floor_lyrical: [[293.66, 349.23, 440], [233.08, 293.66, 349.23], [174.61, 261.63, 349.23], [261.63, 329.63, 392]],
};

const demoWavSizeBytes = (preset: DemoAudioPreset): number =>
  DEMO_PRESET_DURATIONS[preset] * WAV_SAMPLE_RATE * 2 + 44;

const writeAscii = (view: DataView, offset: number, text: string): void => {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
};

const synthPresetSample = (preset: DemoAudioPreset, t: number): number => {
  const twoPi = Math.PI * 2;
  const beatLen = preset === 'floor_lyrical' ? 0.7 : 0.5;
  const beat = Math.floor(t / beatLen);
  const local = t % beatLen;
  const bar = Math.floor(beat / 4) % 4;
  if (preset === 'warmup_beat') {
    const bassHz = [110, 110, 130.81, 146.83][Math.floor(beat / 2) % 4];
    const kickEnv = Math.exp(-local * 18);
    const kick = Math.sin(twoPi * (54 + 85 * kickEnv) * local) * kickEnv * 0.45;
    const hat = Math.sin(twoPi * 3600 * t) * Math.sin(twoPi * 5111 * t) * Math.exp(-(local >= 0.25 ? local - 0.25 : 99) * 48) * 0.16;
    return kick + hat + Math.sin(twoPi * bassHz * t) * Math.exp(-local * 6) * 0.25;
  }
  const chord = PRESET_CHORDS[preset][bar];
  const pad = (Math.sin(twoPi * chord[0] * t) + Math.sin(twoPi * chord[1] * t) + Math.sin(twoPi * chord[2] * t)) * (preset === 'floor_lyrical' ? 0.1 : 0.08);
  if (preset === 'floor_upbeat') {
    const melodyHz = chord[(beat * 2 + Math.floor(local / 0.25)) % 3] * 2;
    const kickEnv = Math.exp(-local * 16);
    const kick = Math.sin(twoPi * (58 + 75 * kickEnv) * local) * kickEnv * 0.42;
    return kick + Math.sin(twoPi * melodyHz * t) * Math.exp(-(local % 0.25) * 9) * 0.26 + pad;
  }
  const noteHz = chord[beat % 3] * (beat % 4 === 2 ? 2 : 1);
  const env = Math.min(1, local / 0.06) * Math.exp(-local * 2.4);
  return (Math.sin(twoPi * noteHz * t) + 0.25 * Math.sin(twoPi * noteHz * 2 * t)) * env * 0.3 + pad;
};

/** Generates a short mono 16-bit PCM WAV blob (11025 Hz) with distinct musical phrasing per preset. */
export function generateDemoWavBlob(preset: DemoAudioPreset): Blob {
  const durationSec = DEMO_PRESET_DURATIONS[preset];
  const numSamples = Math.round(durationSec * WAV_SAMPLE_RATE);
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, WAV_SAMPLE_RATE, true);
  view.setUint32(28, WAV_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / WAV_SAMPLE_RATE;
    const env = Math.min(1, t / 0.05) * Math.min(1, (durationSec - t) / 0.25);
    const sample = Math.max(-1, Math.min(1, synthPresetSample(preset, t) * env));
    view.setInt16(44 + i * 2, Math.round(sample * 0x7fff), true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

/** Synthesizes and persists WAV binaries for known Coach demo tracks in IndexedDB (Web) or native storage (Android). */
export async function seedCoachDemoAudio(state: AppState): Promise<AppState> {
  if (!state.coachMusicTracks.length) return state;
  let changed = false;
  const nextTracks: CoachMusicTrack[] = [];

  for (const track of state.coachMusicTracks) {
    const preset = DEMO_TRACK_PRESETS[track.id];
    if (!preset) {
      nextTracks.push(track);
      continue;
    }
    const blob = generateDemoWavBlob(preset);
    let nativeFilePath = track.nativeFilePath;
    try {
      if (isAndroidApp()) {
        nativeFilePath = await saveNativeAudioFile(track.id, 'wav', await blobToBase64(blob));
      } else {
        await saveAudioBlob(track.id, blob);
      }
    } catch {
      /* ignore storage errors in tests / jsdom without IndexedDB */
    }
    changed = true;
    nextTracks.push({
      ...track,
      sizeBytes: blob.size,
      ...(nativeFilePath ? { nativeFilePath } : {}),
    });
  }

  return changed ? { ...state, coachMusicTracks: nextTracks } : state;
}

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
      bodyParts: ['WRISTS'],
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
      bodyParts: ['ANKLES'],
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

  const pickTrainingDay = (daysAgo: number, groupId: string): string => {
    const allowed = groupId === gWag.id ? [1, 2, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
    let day = shiftDay(today, -daysAgo);
    for (let i = 0; i < 7; i++) {
      const [y, m, d] = day.split('-').map(Number);
      if (allowed.includes(new Date(y, m - 1, d).getDay())) return day;
      day = shiftDay(day, -1);
    }
    return day;
  };
  const attendanceSpecs: Array<[number, string, string, 'LATE' | 'ABSENT']> = [
    [1, gMag.id, 'ath_3', 'LATE'],
    [1, gMag.id, 'ath_4', 'ABSENT'],
    [3, gWag.id, 'ath_5', 'LATE'],
    [5, gMag.id, 'ath_2', 'LATE'],
    [6, gWag.id, 'ath_6', 'ABSENT'],
    [8, gMag.id, 'ath_1', 'ABSENT'],
    [10, gMag.id, 'ath_4', 'LATE'],
    [12, gWag.id, 'ath_5', 'ABSENT'],
    [14, gMag.id, 'ath_3', 'ABSENT'],
    [15, gWag.id, 'ath_6', 'LATE'],
    [17, gMag.id, 'ath_2', 'ABSENT'],
    [19, gMag.id, 'ath_4', 'ABSENT'],
    [20, gWag.id, 'ath_5', 'LATE'],
  ];
  const seenAtt = new Set<string>();
  const attendance: CoachAttendanceRecord[] = [];
  for (const [daysAgo, groupId, athleteId, status] of attendanceSpecs) {
    const date = pickTrainingDay(daysAgo, groupId);
    const id = `${date}:${groupId}:${athleteId}`;
    if (seenAtt.has(id)) continue;
    seenAtt.add(id);
    attendance.push({ id, date, groupId, athleteId, status, updatedAt: now });
  }

  const coachMusicTracks: CoachMusicTrack[] = [
    { id: 'demo_tr_upbeat', title: it ? 'Corpo Libero Ritmico' : 'Floor Upbeat Mix', mimeType: 'audio/wav', durationSeconds: 16, sizeBytes: demoWavSizeBytes('floor_upbeat'), createdAt: now },
    { id: 'demo_tr_lyrical', title: it ? 'Corpo Libero Lirico' : 'Lyrical Floor Theme', mimeType: 'audio/wav', durationSeconds: 14, sizeBytes: demoWavSizeBytes('floor_lyrical'), createdAt: now },
    { id: 'demo_tr_warmup', title: it ? 'Beat Riscaldamento' : 'Warm-up Rhythm', mimeType: 'audio/wav', durationSeconds: 12, sizeBytes: demoWavSizeBytes('warmup_beat'), createdAt: now },
  ];
  const coachMusicFolders: CoachMusicFolder[] = [
    { id: 'demo_mf_floor', name: it ? 'Gara Corpo Libero' : 'Competition Floor', tone: 'PH', createdAt: now, updatedAt: now },
    { id: 'demo_mf_warmup', name: it ? 'Mix Riscaldamento' : 'Warm-up Mix', tone: 'COND', createdAt: now, updatedAt: now },
  ];
  const assign = (
    id: string, trackId: string, duration: number, targetType: CoachMusicTargetType, targetId: string, order: number,
    extra: Partial<Pick<CoachMusicAssignment, 'isPrimary' | 'leadInSilenceSec' | 'startBeep' | 'marks'>> = {},
  ): CoachMusicAssignment => ({
    id, trackId, targetType, targetId, trimStartSec: 0, trimEndSec: duration,
    leadInSilenceSec: extra.leadInSilenceSec ?? 0,
    ...(extra.startBeep ? { startBeep: true } : {}),
    ...(extra.marks ? { marks: extra.marks } : {}),
    ...(extra.isPrimary !== undefined ? { isPrimary: extra.isPrimary } : {}),
    archived: false, order, addedAt: now,
  });
  const ath5Marks: CoachMusicMark[] = [
    { id: 'demo_mk_1', timeSec: 4.5, label: it ? 'Prima diagonale' : 'First pass' },
    { id: 'demo_mk_2', timeSec: 11.2, label: it ? 'Finale' : 'Ending pose' },
  ];
  const coachMusicAssignments: CoachMusicAssignment[] = [
    assign('demo_ma_1', 'demo_tr_upbeat', 16, 'GYMNAST', 'ath_5', 0, { isPrimary: true, leadInSilenceSec: 1.5, startBeep: true, marks: ath5Marks }),
    assign('demo_ma_2', 'demo_tr_lyrical', 14, 'GYMNAST', 'ath_5', 1, { isPrimary: false }),
    assign('demo_ma_3', 'demo_tr_lyrical', 14, 'GYMNAST', 'ath_6', 0, { isPrimary: true, marks: [{ id: 'demo_mk_3', timeSec: 6, label: it ? 'Passaggio danza' : 'Dance leap' }] }),
    assign('demo_ma_4', 'demo_tr_upbeat', 16, 'GYMNAST', 'ath_1', 0, { isPrimary: true }),
    assign('demo_ma_5', 'demo_tr_warmup', 12, 'GYMNAST', 'ath_7', 0, { isPrimary: true }),
    assign('demo_ma_6', 'demo_tr_warmup', 12, 'PREP_PLAN', 'cprep_1', 0),
    assign('demo_ma_7', 'demo_tr_upbeat', 16, 'PREP_PLAN', 'cprep_1', 1),
    assign('demo_ma_8', 'demo_tr_upbeat', 16, 'FOLDER', 'demo_mf_floor', 0),
    assign('demo_ma_9', 'demo_tr_lyrical', 14, 'FOLDER', 'demo_mf_floor', 1),
    assign('demo_ma_10', 'demo_tr_warmup', 12, 'FOLDER', 'demo_mf_warmup', 0),
    assign('demo_ma_11', 'demo_tr_upbeat', 16, 'FOLDER', 'demo_mf_warmup', 1),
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
    coachMusicTracks,
    coachMusicFolders,
    coachMusicAssignments,
  };
}

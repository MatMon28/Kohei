import { BUILTIN_COACH_CATEGORIES } from './coachDefaults';
import { saveAudioBlob, saveNativeAudioFile } from '../storage/audioStore';
import type {
  AppState,
  CoachAthlete,
  CoachAttendanceRecord,
  CoachCategory,
  CoachCompetition,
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
  CoachPlannedSession,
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
    daySchedules: {
      wed: [
        { id: 'mag_wed_am', startTime: '08:30', endTime: '10:30', name: it ? 'Mattina' : 'Morning' },
        { id: 'mag_wed_pm', startTime: '16:00', endTime: '19:00', name: it ? 'Pomeriggio' : 'Afternoon' },
      ],
      sat: [{ id: 'mag_sat', startTime: '09:30', endTime: '12:30' }],
    },
    subgroups: [
      { id: 'sg_mag_a', name: it ? 'Gruppo A' : 'Subgroup A', short: 'A', defaultCoachId: me.id },
      { id: 'sg_mag_b', name: it ? 'Gruppo B' : 'Subgroup B', short: 'B', defaultCoachId: assistant.id },
    ],
    athleteOrder: ['ath_1', 'ath_2', 'ath_8', 'ath_3', 'ath_9', 'ath_10', 'ath_11', 'ath_4'],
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
    daySchedules: {
      sat: [{ id: 'wag_sat', startTime: '09:00', endTime: '12:00' }],
    },
    subgroups: [
      { id: 'sg_wag_1', name: it ? 'Squadra 1' : 'Team 1', short: '1', defaultCoachId: me.id },
      { id: 'sg_wag_2', name: it ? 'Squadra 2' : 'Team 2', short: '2', defaultCoachId: assistant.id },
    ],
    athleteOrder: ['ath_5', 'ath_12', 'ath_13', 'ath_14', 'ath_6', 'ath_15', 'ath_16', 'ath_17'],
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
    athleteOrder: ['ath_6', 'ath_7', 'ath_18', 'ath_19', 'ath_20', 'ath_21'],
    updatedAt: now,
  };

  const gCamp: CoachGroup = {
    id: 'grp_summer_camp',
    name: it ? 'Stage Estivo' : 'Summer Camp',
    discipline: 'BOTH',
    categoryIds: ['senior', 'junior'],
    tone: 'SR',
    coachIds: [me.id],
    defaultPlaceId: 'place_main',
    trainingDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
    startTime: '09:00',
    endTime: '12:00',
    archived: true,
    archivedAt: shiftDay(today, -25),
    subgroups: [],
    updatedAt: now,
  };

  const makeAthlete = (
    id: string,
    name: string,
    discipline: 'MAG' | 'WAG',
    categoryId: string,
    groupIds: string[],
    subgroupByGroup: CoachAthlete['subgroupByGroup'],
    skillsToLearn: CoachAthlete['skillsToLearn'] = [],
    notes = '',
  ): CoachAthlete => ({
    id, name, discipline, categoryId, groupIds, subgroupByGroup, skillsToLearn, notes, updatedAt: now,
  });

  const athletes: CoachAthlete[] = [
    makeAthlete(
      'ath_1', it ? 'Luca Rossi' : 'Liam Carter', 'MAG', 'senior',
      [gMag.id, gCamp.id], { [gMag.id]: 'sg_mag_a' },
      [
        { id: uid(), apparatus: 'FX', name: it ? 'Doppio salto teso' : 'Double back layout', status: 'LEARNING' },
        { id: uid(), apparatus: 'PH', name: it ? 'Mulinelli su una maniglia' : 'Single pommel circles', status: 'COMPETITION_READY' },
      ],
      it ? 'Ottima spinta al volteggio.' : 'Strong block on vault.',
    ),
    makeAthlete(
      'ath_2', it ? 'Matteo Bianchi' : 'Noah Brooks', 'MAG', 'senior',
      [gMag.id, gCamp.id], { [gMag.id]: 'sg_mag_a' },
      [{ id: uid(), apparatus: 'HB', name: it ? 'Tkachev' : 'Tkachev release', status: 'WISHLIST' }],
    ),
    makeAthlete(
      'ath_3', it ? 'Davide Ferri' : 'Ethan Reed', 'MAG', 'junior',
      [gMag.id], { [gMag.id]: 'sg_mag_b' },
      [{ id: uid(), apparatus: 'PB', name: it ? 'Gran volta' : 'Giant swing', status: 'LEARNING' }],
    ),
    makeAthlete(
      'ath_4', it ? 'Tommaso Neri' : 'Owen Hill', 'MAG', 'junior',
      [gMag.id], { [gMag.id]: undefined }, // intentionally unassigned subgroup
    ),
    makeAthlete(
      'ath_5', it ? 'Giulia Moretti' : 'Maya Lin', 'WAG', 'junior',
      [gWag.id, gCamp.id], { [gWag.id]: 'sg_wag_1' },
      [{ id: uid(), apparatus: 'BB', name: it ? 'Serie acrobatica flic-salto' : 'BHS + Back layout step-out', status: 'LEARNING' }],
    ),
    makeAthlete(
      'ath_6', it ? 'Chiara Esposito' : 'Chloe Bennett', 'WAG', 'junior',
      [gWag.id, gBase.id, gCamp.id], { [gWag.id]: 'sg_wag_2' }, // multi-group athlete
      [{ id: uid(), apparatus: 'UB', name: it ? 'Passaggio Pak' : 'Pak salto', status: 'WISHLIST' }],
    ),
    makeAthlete(
      'ath_7', it ? 'Alice Fontana' : 'Emma Hayes', 'WAG', 'cat_allieve',
      [gBase.id], {},
      [{ id: uid(), apparatus: 'FX', name: it ? 'Rondata flic' : 'Round-off BHS', status: 'COMPETITION_READY' }],
    ),
    // Senior MAG additions (sg_mag_a: 3, sg_mag_b: 4, unassigned: 1)
    makeAthlete(
      'ath_8', it ? 'Lorenzo Gallo' : 'Mason Clark', 'MAG', 'senior',
      [gMag.id], { [gMag.id]: 'sg_mag_a' },
      [{ id: uid(), apparatus: 'SR', name: it ? 'Croce di ferro' : 'Iron cross', status: 'LEARNING' }],
    ),
    makeAthlete(
      'ath_9', it ? 'Federico Villa' : 'Lucas Price', 'MAG', 'junior',
      [gMag.id], { [gMag.id]: 'sg_mag_b' },
      [{ id: uid(), apparatus: 'VT', name: it ? 'Tsukahara raccolto' : 'Tsukahara tuck', status: 'LEARNING' }],
    ),
    makeAthlete('ath_10', it ? 'Andrea Riva' : 'Caleb Ward', 'MAG', 'junior', [gMag.id], { [gMag.id]: 'sg_mag_b' }),
    makeAthlete('ath_11', it ? 'Gabriele Sala' : 'Ryan Foster', 'MAG', 'junior', [gMag.id], { [gMag.id]: 'sg_mag_b' }),
    // Junior WAG additions (sg_wag_1: 4, sg_wag_2: 4)
    makeAthlete(
      'ath_12', it ? 'Sara Martini' : 'Aria Patel', 'WAG', 'junior',
      [gWag.id], { [gWag.id]: 'sg_wag_1' },
      [{ id: uid(), apparatus: 'UB', name: it ? 'Gran volta' : 'Giant swing', status: 'LEARNING' }],
    ),
    makeAthlete('ath_13', it ? 'Elena De Luca' : 'Mila Chen', 'WAG', 'junior', [gWag.id], { [gWag.id]: 'sg_wag_1' }),
    makeAthlete('ath_14', it ? 'Beatrice Rizzo' : 'Zoe Kim', 'WAG', 'junior', [gWag.id], { [gWag.id]: 'sg_wag_1' }),
    makeAthlete(
      'ath_15', it ? 'Martina Greco' : 'Nora Diaz', 'WAG', 'junior',
      [gWag.id], { [gWag.id]: 'sg_wag_2' },
      [{ id: uid(), apparatus: 'FX', name: it ? 'Salto avanti teso' : 'Front layout', status: 'WISHLIST' }],
    ),
    makeAthlete('ath_16', it ? 'Camilla Lombardi' : 'Lily Grant', 'WAG', 'junior', [gWag.id], { [gWag.id]: 'sg_wag_2' }),
    makeAthlete('ath_17', it ? 'Giorgia Bruno' : 'Hannah Cole', 'WAG', 'junior', [gWag.id], { [gWag.id]: 'sg_wag_2' }),
    // Pre-Team / Allieve additions (6 total, no subgroups)
    makeAthlete(
      'ath_18', it ? 'Vittoria Leone' : 'Grace Moore', 'WAG', 'cat_allieve', [gBase.id], {},
      [{ id: uid(), apparatus: 'BB', name: it ? 'Ruota in trave' : 'Beam cartwheel', status: 'LEARNING' }],
    ),
    makeAthlete('ath_19', it ? 'Irene Serra' : 'Ella James', 'WAG', 'cat_allieve', [gBase.id], {}),
    makeAthlete('ath_20', it ? 'Noemi Pellegrini' : 'Ruby Adams', 'WAG', 'cat_preag', [gBase.id], {}),
    makeAthlete('ath_21', it ? 'Aurora Marchetti' : 'Leah Perry', 'WAG', 'cat_preag', [gBase.id], {}),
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
    {
      id: 'inj_3',
      athleteId: 'ath_12',
      title: it ? 'Fastidio spalla sinistra' : 'Left shoulder impingement',
      bodyParts: ['SHOULDERS'],
      restrictedApparatus: ['UB', 'VT'],
      fromDate: shiftDay(today, -4),
      notes: it ? 'Limitare sospensioni e spinte alte.' : 'Limit heavy swings and blocks.',
      archived: false,
      updatedAt: now,
    },
    {
      id: 'inj_4',
      athleteId: 'ath_9',
      title: it ? 'Sovraccarico ginocchio destro' : 'Right knee soreness',
      bodyParts: ['KNEES'],
      restrictedApparatus: ['FX', 'VT'],
      fromDate: shiftDay(today, -9),
      notes: it ? 'Atterraggi morbidi in buca.' : 'Soft pit landings only.',
      archived: false,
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

  const buildMagMainSession = (
    name: string,
    times: [string, string, string, string, string],
  ): CoachPlannedSession => ({
    id: uid(),
    groupId: gMag.id,
    placeId: 'place_main',
    startTime: times[0],
    endTime: times[4],
    name,
    isRest: false,
    blocks: [
      {
        id: uid(),
        kind: 'PREP',
        startTime: times[0],
        endTime: times[1],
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
        startTime: times[1],
        endTime: times[2],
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
        startTime: times[2],
        endTime: times[3],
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
        startTime: times[3],
        endTime: times[4],
        minutes: 30,
        placeId: 'place_small',
        splitBySubgroup: false,
        activity: 'conditioning',
        prepPlanId: 'cprep_2',
        title: prepPlans[1].name,
      },
    ],
  });

  const buildWagSession = (times: [string, string, string, string]): CoachPlannedSession => ({
    id: uid(),
    groupId: gWag.id,
    placeId: 'place_main',
    startTime: times[0],
    endTime: times[3],
    name: gWag.name,
    isRest: false,
    blocks: [
      {
        id: uid(),
        kind: 'PREP',
        startTime: times[0],
        endTime: times[1],
        minutes: 30,
        placeId: 'place_main',
        splitBySubgroup: false,
        activity: 'warmup',
        prepPlanId: 'cprep_1',
      },
      {
        id: uid(),
        kind: 'APPARATUS',
        startTime: times[1],
        endTime: times[2],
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
        startTime: times[2],
        endTime: times[3],
        minutes: 75,
        placeId: 'place_main',
        splitBySubgroup: false,
        activity: 'FX',
        notes: it ? 'Coreografia e diagonali' : 'Choreo & tumbling',
      },
    ],
  });

  const recurringPlans: CoachRecurringPlan[] = [];
  const activeDays: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  for (const wd of activeDays) {
    const magSessions: CoachPlannedSession[] =
      wd === 'wed'
        ? [
            {
              id: uid(),
              groupId: gMag.id,
              placeId: 'place_main',
              startTime: '08:30',
              endTime: '10:30',
              name: it ? 'Mattina' : 'Morning',
              isRest: false,
              blocks: [
                {
                  id: uid(),
                  kind: 'PREP',
                  startTime: '08:30',
                  endTime: '09:00',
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
                  startTime: '09:00',
                  endTime: '10:30',
                  minutes: 90,
                  placeId: 'place_main',
                  splitBySubgroup: true,
                  activity: 'PH',
                  bySubgroup: {
                    sg_mag_a: { kind: 'APPARATUS', activity: 'PH', notes: it ? 'Precisione e linee' : 'Clean lines', coachIdOverride: me.id },
                    sg_mag_b: { kind: 'APPARATUS', activity: 'PB', notes: it ? 'Verticali e tenute' : 'Handstands & swings', coachIdOverride: assistant.id },
                  },
                },
              ],
            },
            buildMagMainSession(it ? 'Pomeriggio' : 'Afternoon', ['16:00', '16:30', '17:30', '18:30', '19:00']),
          ]
        : wd === 'sat'
          ? [buildMagMainSession(gMag.name, ['09:30', '10:00', '11:00', '12:00', '12:30'])]
          : [buildMagMainSession(gMag.name, ['16:00', '16:30', '17:30', '18:30', '19:00'])];

    recurringPlans.push({
      id: `${gMag.id}:${wd}`,
      groupId: gMag.id,
      weekday: wd,
      isRest: false,
      sessions: magSessions,
      updatedAt: now,
    });

    if (gWag.trainingDays.includes(wd)) {
      recurringPlans.push({
        id: `${gWag.id}:${wd}`,
        groupId: gWag.id,
        weekday: wd,
        isRest: false,
        sessions: [
          wd === 'sat'
            ? buildWagSession(['09:00', '09:30', '10:45', '12:00'])
            : buildWagSession(['15:30', '16:00', '17:15', '18:30']),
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
    const allowed =
      groupId === gWag.id ? [1, 2, 4, 5, 6]
        : groupId === gBase.id ? [1, 3, 5]
          : [1, 2, 3, 4, 5, 6];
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
    [1, gMag.id, 'ath_9', 'LATE'],
    [2, gWag.id, 'ath_12', 'ABSENT'],
    [3, gWag.id, 'ath_5', 'LATE'],
    [3, gBase.id, 'ath_18', 'LATE'],
    [5, gMag.id, 'ath_2', 'LATE'],
    [5, gMag.id, 'ath_8', 'LATE'],
    [6, gWag.id, 'ath_6', 'ABSENT'],
    [6, gWag.id, 'ath_15', 'LATE'],
    [8, gMag.id, 'ath_1', 'ABSENT'],
    [8, gBase.id, 'ath_20', 'ABSENT'],
    [10, gMag.id, 'ath_4', 'LATE'],
    [10, gMag.id, 'ath_10', 'ABSENT'],
    [12, gWag.id, 'ath_5', 'ABSENT'],
    [12, gWag.id, 'ath_14', 'LATE'],
    [14, gMag.id, 'ath_3', 'ABSENT'],
    [15, gWag.id, 'ath_6', 'LATE'],
    [17, gMag.id, 'ath_2', 'ABSENT'],
    [17, gWag.id, 'ath_16', 'ABSENT'],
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
  const campHistorical: Array<[number, string, 'LATE' | 'ABSENT']> = [
    [28, 'ath_2', 'LATE'],
    [26, 'ath_5', 'ABSENT'],
  ];
  for (const [daysAgo, athleteId, status] of campHistorical) {
    const date = shiftDay(today, -daysAgo);
    const id = `${date}:${gCamp.id}:${athleteId}`;
    if (seenAtt.has(id)) continue;
    seenAtt.add(id);
    attendance.push({ id, date, groupId: gCamp.id, athleteId, status, updatedAt: now });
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

  const coachCompetitions: CoachCompetition[] = [
    {
      id: 'comp_demo_mag_1',
      groupId: gMag.id,
      name: it ? 'Campionato Regionale Gold' : 'Regional Gold Championship',
      date: shiftDay(today, 9),
      competitionContext: 'INDIVIDUAL',
      location: it ? 'PalaGinnastica, Milano' : 'Metro Arena, East Wing',
      notes: it ? 'Ritrovo alle 08:30 per il riscaldamento generale.' : 'Meet at 08:30 for general warm-up.',
      participants: [
        { athleteId: 'ath_1', status: 'COMPETING' },
        { athleteId: 'ath_2', status: 'COMPETING' },
        { athleteId: 'ath_3', status: 'MAYBE' },
        { athleteId: 'ath_8', status: 'COMPETING' },
        { athleteId: 'ath_9', status: 'RESERVE' },
      ],
      cancelGroupTraining: true,
      updatedAt: now,
    },
    {
      id: 'comp_demo_mag_2',
      groupId: gMag.id,
      name: it ? 'Coppa a Squadre Primavera' : 'Spring Team Invitational',
      date: shiftDay(today, 26),
      competitionContext: 'TEAM',
      location: it ? 'Palazzetto Comunale, Torino' : 'Civic Sports Hall',
      participants: [
        { athleteId: 'ath_1', status: 'COMPETING' },
        { athleteId: 'ath_2', status: 'COMPETING' },
        { athleteId: 'ath_4', status: 'MAYBE' },
        { athleteId: 'ath_10', status: 'RESERVE' },
      ],
      cancelGroupTraining: false,
      updatedAt: now,
    },
    {
      id: 'comp_demo_mag_past',
      groupId: gMag.id,
      name: it ? 'Prova Interregionale' : 'Interregional Qualifier',
      date: shiftDay(today, -14),
      competitionContext: 'INDIVIDUAL',
      participants: [
        { athleteId: 'ath_1', status: 'COMPETING' },
        { athleteId: 'ath_2', status: 'COMPETING' },
        { athleteId: 'ath_3', status: 'COMPETING' },
        { athleteId: 'ath_8', status: 'RESERVE' },
      ],
      updatedAt: now,
    },
    {
      id: 'comp_demo_wag_1',
      groupId: gWag.id,
      name: it ? 'Torneo Giovani Speranze' : 'Junior Team Classic',
      date: shiftDay(today, 16),
      competitionContext: 'TEAM',
      location: it ? 'Centro Sportivo Nord' : 'Northside Fieldhouse',
      participants: [
        { athleteId: 'ath_5', status: 'COMPETING' },
        { athleteId: 'ath_6', status: 'COMPETING' },
        { athleteId: 'ath_12', status: 'MAYBE' },
        { athleteId: 'ath_13', status: 'COMPETING' },
        { athleteId: 'ath_14', status: 'RESERVE' },
      ],
      updatedAt: now,
    },
  ];

  return {
    ...base,
    prepPlans: [...base.prepPlans.filter((p) => !prepPlans.some((cp) => cp.id === p.id)), ...prepPlans],
    focusCounterLogs: [...base.focusCounterLogs, ...focusCounterLogs],
    coachPeople: [me, assistant],
    coachCategories: categories,
    coachPlaces: places,
    coachGroups: [gMag, gWag, gBase, gCamp],
    coachAthletes: athletes,
    coachInjuries: injuries,
    coachAttendance: attendance,
    coachNotes: notes,
    coachCompetitions,
    coachRecurringPlans: recurringPlans,
    coachDayPlans: [],
    coachPlanTemplates: [template],
    coachMusicTracks,
    coachMusicFolders,
    coachMusicAssignments,
  };
}

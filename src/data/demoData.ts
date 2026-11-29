import { DISCIPLINE_APPARATUS } from './apparatus';
import type {
  Apparatus, AppState, Competition, ConditioningLog, ElementIconId, EnvironmentTag, Landing, LearningSkill, LearningStatus,
  Rating, Routine, RoutineAttempt, Skill, SkillAttempt, SorenessArea, TrainingDayMeta, VaultAttempt,
} from '../types';
import { parseDay, shiftDay, todayKey } from '../utils/dates';
import { uid } from '../utils/ids';

/**
 * Sample diary (onboarding "Start with sample data", Settings > Load sample data).
 * Everything here is a CUSTOM entry an athlete could have typed: generic skill names, no CoP code numbers,
 * no difficulty letters or values and no vault D-values, in line with the no-fabrication rule (docs/roadmap.md).
 */
type SkillSeed = [apparatus: Apparatus, nameEn: string, nameIt: string, icon: ElementIconId, hasLanding: boolean, status: LearningStatus];

const MAG_SKILLS: SkillSeed[] = [
  ['FX', 'Round-off back handspring back tuck', 'Rondata flic salto indietro raccolto', 'SALTO', true, 'COMPETITION_READY'],
  ['FX', 'Back layout full twist', 'Salto teso con un avvitamento', 'TWIST', true, 'LEARNING'],
  ['FX', 'Press to handstand', 'Verticale di forza', 'STRENGTH', false, 'COMPETITION_READY'],
  ['FX', 'Double back tuck', 'Doppio salto indietro raccolto', 'SALTO', true, 'WISHLIST'],
  ['PH', 'Circles on the pommels', 'Mulinelli sulle maniglie', 'CIRCLE', false, 'COMPETITION_READY'],
  ['PH', 'Flairs', 'Mulinelli divaricati', 'CIRCLE', false, 'LEARNING'],
  ['PH', 'Scissor to handstand', 'Forbice alla verticale', 'SWING', false, 'LEARNING'],
  ['PH', 'Handstand dismount', 'Uscita in verticale', 'DISMOUNT', true, 'COMPETITION_READY'],
  ['SR', 'Back uprise to handstand', 'Slancio indietro alla verticale', 'SWING', false, 'COMPETITION_READY'],
  ['SR', 'Cross hold', 'Croce', 'STRENGTH', false, 'LEARNING'],
  ['SR', 'L-sit hold', 'Squadra', 'STRENGTH', false, 'COMPETITION_READY'],
  ['SR', 'Double back dismount', 'Uscita doppio salto indietro', 'DISMOUNT', true, 'LEARNING'],
  ['VT', 'Handspring onto stacked mats', 'Ribaltata sui tappeti', 'FLIGHT', true, 'COMPETITION_READY'],
  ['VT', 'Round-off entry drill', 'Propedeutico entrata in rondata', 'FLIGHT', true, 'LEARNING'],
  ['PB', 'Kip to support', 'Kippe in appoggio', 'SWING', false, 'COMPETITION_READY'],
  ['PB', 'Swing to handstand', 'Slancio alla verticale', 'SWING', false, 'COMPETITION_READY'],
  ['PB', 'Giant swing', 'Gran volta', 'SWING', false, 'LEARNING'],
  ['PB', 'Double pike dismount', 'Uscita doppio carpiato', 'DISMOUNT', true, 'LEARNING'],
  ['HB', 'Giant swings', 'Gran volte', 'SWING', false, 'COMPETITION_READY'],
  ['HB', 'Release and regrasp', 'Volo con ripresa', 'FLIGHT', false, 'LEARNING'],
  ['HB', 'In-bar circle', 'Giro vicino alla sbarra', 'CIRCLE', false, 'LEARNING'],
  ['HB', 'Double layout dismount', 'Uscita doppio teso', 'DISMOUNT', true, 'WISHLIST'],
];

const WAG_SKILLS: SkillSeed[] = [
  ['VT', 'Handspring onto stacked mats', 'Ribaltata sui tappeti', 'FLIGHT', true, 'COMPETITION_READY'],
  ['VT', 'Round-off entry drill', 'Propedeutico entrata in rondata', 'FLIGHT', true, 'LEARNING'],
  ['UB', 'Kip cast to handstand', 'Kippe slancio in verticale', 'SWING', false, 'COMPETITION_READY'],
  ['UB', 'Giant swing', 'Gran volta', 'SWING', false, 'COMPETITION_READY'],
  ['UB', 'High bar to low bar transition', 'Passaggio dallo staggio alto al basso', 'FLIGHT', false, 'LEARNING'],
  ['UB', 'Double tuck dismount', 'Uscita doppio raccolto', 'DISMOUNT', true, 'LEARNING'],
  ['BB', 'Back handspring step-out', 'Flic smezzato', 'FLIGHT', true, 'COMPETITION_READY'],
  ['BB', 'Split leap', 'Enjambée', 'DANCE', true, 'COMPETITION_READY'],
  ['BB', 'Full turn', 'Giro completo', 'TWIST', false, 'LEARNING'],
  ['BB', 'Round-off back tuck dismount', 'Uscita rondata salto raccolto', 'DISMOUNT', true, 'LEARNING'],
  ['FX', 'Switch leap', 'Enjambée cambio', 'DANCE', true, 'COMPETITION_READY'],
  ['FX', 'Back layout full twist', 'Salto teso con un avvitamento', 'TWIST', true, 'LEARNING'],
  ['FX', 'Front layout', 'Salto avanti teso', 'SALTO', true, 'COMPETITION_READY'],
  ['FX', 'Double pike', 'Doppio carpiato', 'SALTO', true, 'WISHLIST'],
];

const VAULTS: Array<[name: string, nameIt: string, group: 1 | 2 | 3 | 4 | 5]> = [
  ['Handspring front tuck', 'Ribaltata salto avanti raccolto', 2],
  ['Tsukahara tuck', 'Tsukahara raccolto', 3],
];

const ENVIRONMENTS: EnvironmentTag[] = ['COMP_SURFACE', 'SOFT_MAT', 'FOAM_PIT', 'SPOTTED'];
const AREAS: SorenessArea[] = ['WRISTS', 'SHOULDERS', 'LOWER_BACK', 'ANKLES', 'KNEES'];

/** Small deterministic PRNG (mulberry32) so the sample always looks the same. */
function mulberry(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const at = (day: string, minutes: number): string => {
  const d = parseDay(day);
  d.setHours(16, 0, 0, 0);
  d.setMinutes(d.getMinutes() + minutes);
  return d.toISOString();
};

/** Replaces the athlete's diary with a few weeks of sample training. Profile and settings are kept. */
export function buildDemoState(base: AppState): AppState {
  const profile = base.profile;
  if (!profile) return base;
  const { discipline, category, language } = profile;
  const it = language === 'it';
  const random = mulberry(discipline === 'MAG' ? 20260115 : 20260242);
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
  const today = todayKey();
  const apparatusList = DISCIPLINE_APPARATUS[discipline];

  const skills: Skill[] = (discipline === 'MAG' ? MAG_SKILLS : WAG_SKILLS).map(([apparatus, nameEn, nameIt, icon, hasLanding], index) => ({
    id: uid(), source: 'CUSTOM', discipline, apparatus, nameEn, nameIt, hasLanding, isDismount: icon === 'DISMOUNT' || undefined,
    shorthandSvgPath: null, customIconId: icon, tags: [], createdAt: at(shiftDay(today, -40), index),
  }));
  const seeds = discipline === 'MAG' ? MAG_SKILLS : WAG_SKILLS;
  const learningSkills: LearningSkill[] = skills.map((skill, index) => ({
    id: uid(), skillId: skill.id, status: seeds[index][5],
    environmentTags: seeds[index][5] === 'COMPETITION_READY' ? ['COMP_SURFACE'] : seeds[index][5] === 'LEARNING' ? ['SOFT_MAT', 'SPOTTED'] : [],
    notes: '',
  }));
  const statusOf = (skillId: string) => learningSkills.find((entry) => entry.skillId === skillId)?.status;

  const routines: Routine[] = [];
  apparatusList.forEach((apparatus, index) => {
    if (apparatus === 'VT') {
      VAULTS.forEach(([name, nameIt, group], vaultIndex) => routines.push({
        id: uid(), name: it ? nameIt : name, discipline, category, apparatus: 'VT', isVault: true, vaultGroup: group,
        slots: [], notes: '', isArchived: false, updatedAt: at(shiftDay(today, -30 + vaultIndex), 0),
      }));
      return;
    }
    const own = skills.filter((skill) => skill.apparatus === apparatus && statusOf(skill.id) !== 'WISHLIST');
    routines.push({
      id: uid(), name: it ? 'Esercizio gara' : 'Competition set', discipline, category, apparatus, isVault: false,
      manualDScore: Math.round((3.6 + index * 0.2) * 10) / 10,
      slots: own.map((skill, order) => ({ slotId: uid(), skillId: skill.id, order })),
      notes: '', isArchived: false, updatedAt: at(shiftDay(today, -28), index),
    });
  });
  const fx = skills.filter((skill) => skill.apparatus === 'FX');
  routines.push({
    id: uid(), name: it ? 'Esercizio con novità' : 'Upgrade set', discipline, category, apparatus: 'FX', isVault: false, manualDScore: 4.6,
    slots: fx.map((skill, order) => ({ slotId: uid(), skillId: skill.id, order, manualConnectionOverride: order === 1 ? { enabled: true, value: 0.1 } : undefined })),
    notes: it ? 'Abbuono di collegamento tra il primo e il secondo elemento.' : 'Connection bonus between the first and second element.',
    isArchived: false, updatedAt: at(shiftDay(today, -12), 0),
  });

  const routineAttempts: RoutineAttempt[] = [];
  const vaultAttempts: VaultAttempt[] = [];
  const skillAttempts: SkillAttempt[] = [];
  const conditioningLogs: ConditioningLog[] = [];
  const dayMeta: TrainingDayMeta[] = [];

  const details = (nailed: boolean): { landing?: Landing; execution?: Rating } => {
    if (random() < 0.35) return {};
    const landing: Landing = nailed ? pick<Landing>(['STUCK', 'STUCK', 'SMALL_STEP', 'SMALL_STEP', 'BIG_STEP']) : pick<Landing>(['FALL', 'BIG_ERROR', 'BIG_STEP']);
    const execution = (nailed ? pick([3, 4, 4, 5]) : pick([1, 2, 2, 3])) as Rating;
    return { landing, execution };
  };

  const DAYS = 24;
  let rotation = 0;
  for (let offset = DAYS; offset >= 0; offset -= 1) {
    const day = shiftDay(today, -offset);
    const weekday = parseDay(day).getDay();
    if (offset !== 0 && (weekday === 0 || weekday === 4)) continue; // rest days: Sunday and Thursday
    const progress = 1 - offset / DAYS; // consistency improves over the weeks
    const chance = 0.52 + progress * 0.3;
    const count = offset === 0 ? 3 : Math.min(apparatusList.length, 3 + Math.floor(random() * 2));
    const trained = Array.from({ length: count }, (_, i) => apparatusList[(rotation + i) % apparatusList.length]);
    rotation += 2;
    let clock = Math.floor(random() * 20);
    const durations: Partial<Record<Apparatus, number>> = {};

    for (const apparatus of trained) {
      durations[apparatus] = pick([25, 30, 30, 35, 40]);
      const own = skills.filter((skill) => skill.apparatus === apparatus && statusOf(skill.id) !== 'WISHLIST');
      for (const skill of own.slice(0, 1 + Math.floor(random() * 2))) {
        const learning = statusOf(skill.id) === 'LEARNING';
        const environmentTag = learning ? pick<EnvironmentTag>(['SOFT_MAT', 'FOAM_PIT', 'SPOTTED']) : pick(ENVIRONMENTS);
        const tries = 3 + Math.floor(random() * 4);
        for (let i = 0; i < tries; i += 1) {
          const nailed = random() < chance - (learning ? 0.15 : -0.08);
          clock += 2 + Math.floor(random() * 3);
          skillAttempts.push({ id: uid(), date: day, loggedAt: at(day, clock), apparatus, skillId: skill.id, nailed, environmentTag, ...(skill.hasLanding ? details(nailed) : {}) });
        }
      }
      if (apparatus === 'VT') {
        const vault = pick(routines.filter((routine) => routine.isVault));
        const tries = 3 + Math.floor(random() * 3);
        for (let i = 0; i < tries; i += 1) {
          const nailed = random() < chance;
          clock += 3 + Math.floor(random() * 3);
          vaultAttempts.push({ id: uid(), date: day, loggedAt: at(day, clock), vaultRoutineId: vault.id, vaultName: vault.name, vaultGroup: vault.vaultGroup, nailed, environmentTag: i < 2 ? 'SOFT_MAT' : 'COMP_SURFACE', ...details(nailed) });
        }
      } else {
        const routine = routines.find((entry) => entry.apparatus === apparatus && !entry.isVault)!;
        const tries = 2 + Math.floor(random() * 3);
        for (let i = 0; i < tries; i += 1) {
          const half = i === 0 && random() < 0.5;
          const nailed = random() < chance + (half ? 0.12 : -0.05);
          clock += 5 + Math.floor(random() * 4);
          routineAttempts.push({ id: uid(), date: day, loggedAt: at(day, clock), apparatus, routineId: routine.id, routineType: half ? 'HALF' : 'FULL', nailed, environmentTag: 'COMP_SURFACE', ...details(nailed) });
        }
      }
    }

    if (random() < 0.6 || offset === 0) {
      clock += 10;
      if (discipline === 'MAG' || random() < 0.5) {
        const exercises: Array<[string, ConditioningLog['sets']]> = [
          [it ? 'Salita alla fune' : 'Rope climb', [{ reps: 2, restSeconds: 90 }, { reps: 2, restSeconds: 90 }, { reps: 1, restSeconds: 90 }]],
          [it ? 'Trazioni zavorrate' : 'Weighted pull-ups', [{ reps: 8, weightKg: 5, restSeconds: 60 }, { reps: 8, weightKg: 5, restSeconds: 60 }, { reps: 6, weightKg: 7.5, restSeconds: 60 }]],
          [it ? 'Tenuta in planche' : 'Planche lean hold', [{ holdSeconds: 20, restSeconds: 45 }, { holdSeconds: 20, restSeconds: 45 }, { holdSeconds: 15, restSeconds: 45 }]],
          [it ? 'Dip assistiti agli anelli' : 'Assisted ring dips', [{ reps: 10, weightKg: -10, restSeconds: 60 }, { reps: 10, weightKg: -10, restSeconds: 60 }]],
        ];
        const first = Math.floor(random() * exercises.length);
        for (const index of [first, (first + 1 + Math.floor(random() * 3)) % exercises.length]) {
          clock += 8;
          conditioningLogs.push({ id: uid(), date: day, loggedAt: at(day, clock), mode: 'STRENGTH', exerciseName: exercises[index][0], sets: exercises[index][1] });
        }
      } else {
        conditioningLogs.push({
          id: uid(), date: day, loggedAt: at(day, clock), mode: 'ARTISTIC_CHOREO', sets: [], durationMinutes: pick([20, 25, 30]),
          exerciseName: pick(it ? ['Coreografia trave', 'Passaggi di danza al corpo libero', 'Lavoro sui giri'] : ['Beam choreography', 'Floor dance passages', 'Turn technique']),
        });
      }
    }

    const soreness = (1 + Math.floor(random() * 4)) as Rating;
    dayMeta.push({
      date: day,
      totalDurationMinutes: pick([105, 120, 120, 135, 150]),
      apparatusDurations: durations,
      energyBefore: (2 + Math.floor(random() * 4)) as Rating,
      satisfaction: Math.min(5, 2 + Math.floor(random() * 3 + progress * 1.5)) as Rating,
      soreness,
      sorenessAreas: soreness >= 3 ? [pick(AREAS), ...(random() < 0.4 ? [pick(AREAS)] : [])].filter((area, i, list) => list.indexOf(area) === i) : undefined,
      dayNotes: offset === 0 ? (it ? 'Buone sensazioni, arrivi più controllati.' : 'Felt good, landings were more controlled.') : undefined,
    });
  }

  const meetNames = it
    ? [['Coppa Società', 'Torino'], ['Qualificazione Regionale', 'Milano'], ['Open Nazionale', 'Bologna']]
    : [['Club Cup', 'Leeds'], ['Regional Qualifier', 'Bristol'], ['National Open', 'Cardiff']];
  const competitions: Competition[] = meetNames.map(([name, location], index) => {
    const events = apparatusList.map((apparatus) => {
      const routine = routines.find((entry) => entry.apparatus === apparatus && !entry.isVault);
      const fallCount = random() < 0.2 ? 1 : 0;
      const eScore = Math.round((7.7 + index * 0.25 + random() * 0.7 - fallCount) * 1000) / 1000;
      if (apparatus === 'VT') {
        // No D-value in the sample: only the panel's final score is recorded.
        const score = Math.round((12.1 + index * 0.25 + random() * 0.5) * 1000) / 1000;
        return { apparatus, finalScore: score, fallCount: 0, routineMode: 'NONE' as const, skillOverrides: [], vaults: [{ vaultRoutineId: routines.find((entry) => entry.isVault)?.id, score }], placement: 2 + Math.floor(random() * 6) };
      }
      const dScore = routine?.manualDScore ?? 4;
      return {
        apparatus, dScore, eScore, neutralDeduction: 0, finalScore: Math.round((dScore + eScore) * 1000) / 1000, fallCount,
        routineMode: 'SAVED' as const, routineId: routine?.id, skillOverrides: [], placement: 1 + Math.floor(random() * 8),
      };
    });
    return {
      id: uid(), name, location, date: shiftDay(today, [-68, -37, -9][index]), discipline, category,
      competitionContext: index === 1 ? 'TEAM' : 'INDIVIDUAL', events,
      allAroundTotal: Math.round(events.reduce((sum, event) => sum + (event.finalScore ?? 0), 0) * 1000) / 1000,
      allAroundPlacement: [7, 5, 3][index],
    };
  });

  // Today's sample entries are moved so the latest one sits a few minutes in the past: anything logged now
  // lands after them, exactly as it would in a real session.
  const todays = [...routineAttempts, ...vaultAttempts, ...skillAttempts, ...conditioningLogs].filter((entry) => entry.date === today);
  if (todays.length) {
    const latest = Math.max(...todays.map((entry) => Date.parse(entry.loggedAt)));
    const shift = latest - (Date.now() - 5 * 60_000);
    const dayStart = parseDay(today).getTime();
    todays.forEach((entry, index) => { entry.loggedAt = new Date(Math.max(dayStart + index * 1000, Date.parse(entry.loggedAt) - shift)).toISOString(); });
  }

  return {
    ...base,
    // The logging sheet opens ready on each apparatus' routine / vault, as if it had been used before.
    settings: {
      ...base.settings,
      lastLogPreferences: {
        byApparatus: Object.fromEntries(apparatusList.map((apparatus) => [apparatus, { kind: 'ROUTINE' as const, targetId: routines.find((routine) => routine.apparatus === apparatus)?.id }])),
        byTarget: Object.fromEntries(routines.map((routine) => [routine.id, { environmentTag: 'COMP_SURFACE' as const, ...(routine.isVault ? {} : { routineType: 'FULL' as const }) }])),
      },
    },
    skills, learningSkills, routines, routineAttempts, vaultAttempts, skillAttempts, conditioningLogs, dayMeta, competitions,
  };
}

import { DISCIPLINE_APPARATUS } from './apparatus';
import { BUILTIN_PREP_CATEGORIES } from './prepCategories';
import type {
  Apparatus, AppState, Competition, DayPlan, ElementIconId, EnvironmentTag, FocusCounterLog, Landing, LearningSkill,
  LearningStatus, PlanTemplate, PrepCategory, PrepLog, PrepPlan, Rating, Routine, RoutineAttempt, Skill,
  SkillAttempt, SorenessArea, TrainingDayMeta, VaultAttempt, WeekPlanMeta,
} from '../types';
import { parseDay, shiftDay, todayKey } from '../utils/dates';
import { uid } from '../utils/ids';
import { weekDaysOf, weekStartOf } from '../utils/planning';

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
  ['FX', 'Standing back tuck', 'Salto indietro da fermo', 'SALTO', true, 'ARCHIVED'],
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
  ['FX', 'Standing back tuck', 'Salto indietro da fermo', 'SALTO', true, 'ARCHIVED'],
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
    notes: index === 1 ? (it ? 'Tenere le braccia alte in spinta prima dell’avvitamento.' : 'Keep arms tall through takeoff before initiating twist.') : '',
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
  const fx = skills.filter((skill) => skill.apparatus === 'FX' && statusOf(skill.id) !== 'ARCHIVED');
  routines.push({
    id: uid(), name: it ? 'Esercizio con novità' : 'Upgrade set', discipline, category, apparatus: 'FX', isVault: false, manualDScore: 4.6,
    slots: fx.map((skill, order) => ({
      slotId: uid(),
      skillId: skill.id,
      order,
      connectedToNext: order === 0 ? true : undefined,
      manualConnectionOverride: order === 0 ? { enabled: true, value: 0.1 } : undefined,
    })),
    notes: it ? 'Abbuono di collegamento tra il primo e il secondo elemento.' : 'Connection bonus between the first and second element.',
    isArchived: false, updatedAt: at(shiftDay(today, -12), 0),
  });
  routines.push({
    id: uid(), name: it ? 'Esercizio stagione scorsa' : 'Last season set', discipline, category, apparatus: 'FX', isVault: false, manualDScore: 3.4,
    slots: fx.slice(0, 2).map((skill, order) => ({ slotId: uid(), skillId: skill.id, order })),
    notes: '',
    isArchived: true, updatedAt: at(shiftDay(today, -90), 0),
  });

  const customMobilityCat: PrepCategory = {
    id: 'custom_mobility',
    nameEn: 'Mobility',
    nameIt: 'Mobilità',
    icon: 'STRETCH',
    tone: 'VT',
    isBuiltin: false,
    order: BUILTIN_PREP_CATEGORIES.length,
  };
  const prepCategories: PrepCategory[] = [...BUILTIN_PREP_CATEGORIES.map((c) => ({ ...c })), customMobilityCat];

  const prepPlans: PrepPlan[] = [
    {
      id: uid(),
      categoryId: 'conditioning',
      name: it ? 'Forza specifica sbarra & anelli' : 'Bar & Rings strength',
      mode: 'SETS_REPS',
      items: [
        { id: uid(), name: it ? 'Salita alla fune' : 'Rope climb', sets: [{ reps: 2, restSeconds: 90 }, { reps: 2, restSeconds: 90 }] },
        { id: uid(), name: it ? 'Trazioni zavorrate' : 'Weighted pull-ups', sets: [{ reps: 8, weightKg: 5, restSeconds: 60 }, { reps: 8, weightKg: 5, restSeconds: 60 }] },
      ],
      durationMinutes: 20,
      isArchived: false,
      updatedAt: at(shiftDay(today, -5), 0),
    },
    {
      id: uid(),
      categoryId: 'conditioning',
      name: it ? 'Tabata Core' : 'Core Tabata',
      mode: 'TABATA',
      tabata: { workSeconds: 40, restSeconds: 20, rounds: 4, restBetweenRoundsSeconds: 60 },
      items: [
        { id: uid(), name: it ? 'Barchetta' : 'Hollow hold' },
        { id: uid(), name: it ? 'Squadra V-up' : 'V-ups' },
        { id: uid(), name: it ? 'Arco dorsale' : 'Arch rocks' },
      ],
      durationMinutes: 15,
      isArchived: false,
      updatedAt: at(shiftDay(today, -4), 0),
    },
    {
      id: uid(),
      categoryId: 'warmup',
      name: it ? 'Riscaldamento generale' : 'General warm-up',
      mode: 'TIMED',
      items: [
        { id: uid(), name: it ? 'Corsa e mobilità' : 'Jog & joint mobility', durationSeconds: 480 },
        { id: uid(), name: it ? 'Verticali al muro' : 'Wall handstands', durationSeconds: 240 },
        { id: uid(), name: it ? 'Preacrobatica' : 'Tumbling prep', durationSeconds: 360 },
      ],
      durationMinutes: 18,
      isArchived: false,
      updatedAt: at(shiftDay(today, -6), 0),
    },
    {
      id: uid(),
      categoryId: 'artistic_choreo',
      name: it ? 'Coreografia & passaggi' : 'Choreography & dance',
      mode: 'DURATION_FOCUS',
      items: [],
      durationMinutes: 25,
      notes: it ? 'Focus su postura e passaggi artistici.' : 'Focus on posture and artistic transitions.',
      isArchived: false,
      updatedAt: at(shiftDay(today, -3), 0),
    },
    {
      id: uid(),
      categoryId: 'rehab',
      name: it ? 'Prevenzione polsi & spalle' : 'Wrist & shoulder prehab',
      mode: 'SIMPLE',
      items: [
        { id: uid(), name: it ? 'Elastici cuffia' : 'Rotator cuff bands', reps: 15 },
        { id: uid(), name: it ? 'Rinforzo polsi' : 'Wrist curls', durationSeconds: 180 },
      ],
      durationMinutes: 12,
      isArchived: false,
      updatedAt: at(shiftDay(today, -2), 0),
    },
    {
      id: uid(),
      categoryId: 'conditioning',
      name: it ? 'Circuito metabolico' : 'Metabolic circuit',
      mode: 'CIRCUIT',
      circuit: { rounds: 3, restBetweenRoundsSeconds: 60 },
      items: [
        { id: uid(), name: it ? 'Piegamenti esplosivi' : 'Plyo push-ups', reps: 12, restSeconds: 20 },
        { id: uid(), name: it ? 'Plank isometrico' : 'Plank hold', durationSeconds: 45, restSeconds: 20 },
        { id: uid(), name: it ? 'Salto in alto' : 'Tuck jumps', reps: 15, restSeconds: 20 },
      ],
      durationMinutes: 15,
      isArchived: false,
      updatedAt: at(shiftDay(today, -1), 0),
    },
  ];

  const routineAttempts: RoutineAttempt[] = [];
  const vaultAttempts: VaultAttempt[] = [];
  const skillAttempts: SkillAttempt[] = [];
  const prepLogs: PrepLog[] = [];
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
    if (offset > 1 && (weekday === 0 || weekday === 4)) continue; // rest days: Sunday and Thursday (keep today & yesterday)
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
        const routine = routines.find((entry) => entry.apparatus === apparatus && !entry.isVault && !entry.isArchived)!;
        const tries = 2 + Math.floor(random() * 3);
        for (let i = 0; i < tries; i += 1) {
          const half = i === 0 && random() < 0.5;
          const long = !half && i === 1 && offset <= 5 && random() < 0.4;
          const nailed = random() < chance + (half ? 0.12 : -0.05);
          clock += 5 + Math.floor(random() * 4);
          routineAttempts.push({ id: uid(), date: day, loggedAt: at(day, clock), apparatus, routineId: routine.id, routineType: half ? 'HALF' : long ? 'LONG' : 'FULL', nailed, environmentTag: 'COMP_SURFACE', ...details(nailed) });
        }
      }
    }

    if (random() < 0.6 || offset === 0) {
      clock += 10;
      const condPlan = prepPlans[0];
      const tabataPlan = prepPlans[1];
      if (offset === 0 || discipline === 'MAG' || random() < 0.5) {
        const chosen = offset % 2 === 0 ? condPlan : tabataPlan;
        prepLogs.push({
          id: uid(),
          date: day,
          loggedAt: at(day, clock),
          categoryId: chosen.categoryId,
          planId: chosen.id,
          title: chosen.name,
          mode: chosen.mode,
          items: chosen.items.map((item) => ({ ...item, id: uid() })),
          tabata: chosen.tabata ? { ...chosen.tabata } : undefined,
          durationMinutes: chosen.durationMinutes,
        });
      }
      if (offset === 0 || (discipline === 'WAG' && random() >= 0.5) || random() < 0.25) {
        const choreoPlan = prepPlans[3];
        clock += 6;
        prepLogs.push({
          id: uid(),
          date: day,
          loggedAt: at(day, clock),
          categoryId: choreoPlan.categoryId,
          planId: choreoPlan.id,
          title: choreoPlan.name,
          mode: choreoPlan.mode,
          items: [],
          durationMinutes: pick([20, 25, 30]),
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

  const savedVaults = routines.filter((entry) => entry.isVault);
  const meetNames = it
    ? [['Coppa Società', 'Torino'], ['Qualificazione Regionale', 'Milano'], ['Open Nazionale', 'Bologna']]
    : [['Club Cup', 'Leeds'], ['Regional Qualifier', 'Bristol'], ['National Open', 'Cardiff']];
  const competitions: Competition[] = meetNames.map(([name, location], index) => {
    const events = apparatusList.map((apparatus) => {
      const routine = routines.find((entry) => entry.apparatus === apparatus && !entry.isVault && !entry.isArchived);
      const fallCount = random() < 0.2 ? 1 : 0;
      const eScore = Math.round((7.7 + index * 0.25 + random() * 0.7 - fallCount) * 1000) / 1000;
      if (apparatus === 'VT') {
        // No D-value in the sample: only the panel's final score is recorded.
        if (index === 2 && savedVaults.length >= 2) {
          const s1 = 12.65;
          const s2 = 12.45;
          return {
            apparatus,
            finalScore: 12.55,
            fallCount: 0,
            routineMode: 'NONE' as const,
            skillOverrides: [],
            vaults: [
              { vaultRoutineId: savedVaults[0].id, score: s1 },
              { vaultRoutineId: savedVaults[1].id, score: s2 },
            ],
            placement: 2,
          };
        }
        const score = Math.round((12.1 + index * 0.25 + random() * 0.5) * 1000) / 1000;
        return { apparatus, finalScore: score, fallCount: 0, routineMode: 'NONE' as const, skillOverrides: [], vaults: [{ vaultRoutineId: savedVaults[0]?.id, score }], placement: 2 + Math.floor(random() * 6) };
      }
      const dScore = routine?.manualDScore ?? 4;
      const overrideSlot = index === 2 && apparatus === 'FX' && routine?.slots[1]
        ? [{ slotId: routine.slots[1].slotId, skillId: routine.slots[1].skillId, status: 'NOT_RECOGNIZED' as const }]
        : [];
      return {
        apparatus, dScore, eScore, neutralDeduction: 0, finalScore: Math.round((dScore + eScore) * 1000) / 1000, fallCount,
        routineMode: 'SAVED' as const, routineId: routine?.id, skillOverrides: overrideSlot, placement: 1 + Math.floor(random() * 8),
      };
    });
    return {
      id: uid(), name, location, date: shiftDay(today, [-68, -37, -9][index]), discipline, category,
      competitionContext: index === 1 ? 'TEAM' : 'INDIVIDUAL', events,
      allAroundTotal: Math.round(events.reduce((sum, event) => sum + (event.finalScore ?? 0), 0) * 1000) / 1000,
      allAroundPlacement: [7, 5, 3][index],
    };
  });

  // Planning: current week (today + 2-session day + rest day), previous week (copyable), weekly targets, and templates.
  const mondayFirst = base.settings.weekStartsOnMonday;
  const currentWeekStart = weekStartOf(today, mondayFirst);
  const currentWeekDates = weekDaysOf(currentWeekStart);
  const prevWeekStart = shiftDay(currentWeekStart, -7);
  const prevWeekDates = weekDaysOf(prevWeekStart);

  const ap0 = apparatusList[0];
  const ap1 = apparatusList[1] ?? apparatusList[0];
  const ap2 = apparatusList[2] ?? apparatusList[0];
  const r0 = routines.find((r) => r.apparatus === ap0 && !r.isVault && !r.isArchived);
  const r1 = routines.find((r) => r.apparatus === ap1 && !r.isVault && !r.isArchived);
  const s0 = skills.find((sk) => sk.apparatus === ap0 && statusOf(sk.id) !== 'ARCHIVED');
  const s1 = skills.find((sk) => sk.apparatus === ap1 && statusOf(sk.id) !== 'ARCHIVED');
  const s2 = skills.find((sk) => sk.apparatus === ap2 && statusOf(sk.id) !== 'ARCHIVED');

  const restDate = currentWeekDates[6] !== today ? currentWeekDates[6] : currentWeekDates[5];
  const twoSessionDate = currentWeekDates.find((d) => d !== today && d !== restDate) ?? shiftDay(today, 1);

  const dayPlans: DayPlan[] = [
    {
      date: today,
      isRest: false,
      sessions: [{
        id: uid(),
        name: it ? 'Allenamento' : 'Training',
        durationMinutes: 120,
        blocks: [
          {
            id: uid(),
            kind: 'PREP',
            categoryId: 'warmup',
            planId: prepPlans[2].id,
            title: prepPlans[2].name,
            mode: prepPlans[2].mode,
            durationMinutes: 18,
            items: prepPlans[2].items.map((item, idx) => ({ ...item, id: uid(), done: idx === 0 })),
          },
          {
            id: uid(),
            kind: 'APPARATUS',
            apparatus: ap0,
            minutes: 35,
            routines: r0 ? [{ id: uid(), routineId: r0.id, label: r0.name, length: 'FULL', target: 2, countMode: 'NAILED' }] : [],
            skills: s0 ? [{ id: uid(), skillId: s0.id, label: it ? (s0.nameIt ?? s0.nameEn) : s0.nameEn, environmentTag: 'COMP_SURFACE', target: 4, countMode: 'ATTEMPTS' }] : [],
          },
          {
            id: uid(),
            kind: 'APPARATUS',
            apparatus: ap1,
            minutes: 30,
            routines: r1 ? [{ id: uid(), routineId: r1.id, label: r1.name, length: 'HALF', target: 3, countMode: 'ATTEMPTS' }] : [],
            skills: s1 ? [{ id: uid(), skillId: s1.id, label: it ? (s1.nameIt ?? s1.nameEn) : s1.nameEn, environmentTag: 'SOFT_MAT', target: 3, countMode: 'NAILED' }] : [],
          },
          {
            id: uid(),
            kind: 'PREP',
            categoryId: 'conditioning',
            planId: prepPlans[0].id,
            title: prepPlans[0].name,
            mode: prepPlans[0].mode,
            durationMinutes: 20,
            items: prepPlans[0].items.map((item) => ({ ...item, id: uid() })),
          },
          {
            id: uid(),
            kind: 'PREP',
            categoryId: 'conditioning',
            planId: prepPlans[1].id,
            title: prepPlans[1].name,
            mode: prepPlans[1].mode,
            durationMinutes: 15,
            tabata: prepPlans[1].tabata,
            items: prepPlans[1].items.map((item) => ({ ...item, id: uid() })),
          },
          {
            id: uid(),
            kind: 'PREP',
            categoryId: 'rehab',
            planId: prepPlans[4].id,
            title: prepPlans[4].name,
            mode: prepPlans[4].mode,
            durationMinutes: 12,
            items: prepPlans[4].items.map((item) => ({ ...item, id: uid() })),
          },
        ],
      }],
    },
    {
      date: twoSessionDate,
      isRest: false,
      sessions: [
        {
          id: uid(),
          name: it ? 'Allenamento mattina' : 'Morning training',
          durationMinutes: 90,
          blocks: [
            {
              id: uid(),
              kind: 'APPARATUS',
              apparatus: ap2,
              minutes: 40,
              routines: [],
              skills: s2 ? [{ id: uid(), skillId: s2.id, label: it ? (s2.nameIt ?? s2.nameEn) : s2.nameEn, target: 5, countMode: 'ATTEMPTS' }] : [],
            },
          ],
        },
        {
          id: uid(),
          name: it ? 'Allenamento pomeriggio' : 'Afternoon training',
          durationMinutes: 120,
          blocks: [
            {
              id: uid(),
              kind: 'APPARATUS',
              apparatus: ap0,
              minutes: 45,
              routines: r0 ? [{ id: uid(), routineId: r0.id, label: r0.name, length: 'FULL', target: 3, countMode: 'NAILED' }] : [],
              skills: [],
            },
            {
              id: uid(),
              kind: 'PREP',
              categoryId: 'artistic_choreo',
              planId: prepPlans[3].id,
              title: prepPlans[3].name,
              mode: 'DURATION_FOCUS',
              durationMinutes: 25,
              items: [],
            },
          ],
        },
      ],
    },
    {
      date: restDate,
      isRest: true,
      sessions: [],
    },
    // Previous week days so Copy past week / Copy from past day work out of the box.
    {
      date: prevWeekDates[0],
      isRest: false,
      sessions: [{
        id: uid(),
        name: it ? 'Allenamento' : 'Training',
        durationMinutes: 120,
        blocks: [
          {
            id: uid(),
            kind: 'APPARATUS',
            apparatus: ap0,
            minutes: 35,
            routines: r0 ? [{ id: uid(), routineId: r0.id, label: r0.name, length: 'FULL', target: 2, countMode: 'ATTEMPTS' }] : [],
            skills: s0 ? [{ id: uid(), skillId: s0.id, label: it ? (s0.nameIt ?? s0.nameEn) : s0.nameEn, target: 4, countMode: 'ATTEMPTS' }] : [],
          },
          {
            id: uid(),
            kind: 'PREP',
            categoryId: 'conditioning',
            title: it ? 'Trazioni zavorrate' : 'Weighted pull-ups',
            mode: 'SIMPLE',
            durationMinutes: 25,
            items: [{ id: uid(), name: it ? 'Trazioni zavorrate' : 'Weighted pull-ups' }],
          },
        ],
      }],
    },
    {
      date: prevWeekDates[2],
      isRest: false,
      sessions: [{
        id: uid(),
        name: it ? 'Allenamento' : 'Training',
        durationMinutes: 120,
        blocks: [
          {
            id: uid(),
            kind: 'APPARATUS',
            apparatus: ap1,
            minutes: 35,
            routines: r1 ? [{ id: uid(), routineId: r1.id, label: r1.name, length: 'HALF', target: 3, countMode: 'NAILED' }] : [],
            skills: s1 ? [{ id: uid(), skillId: s1.id, label: it ? (s1.nameIt ?? s1.nameEn) : s1.nameEn, target: 3, countMode: 'ATTEMPTS' }] : [],
          },
        ],
      }],
    },
  ];

  const weekPlans: WeekPlanMeta[] = [
    {
      weekStart: currentWeekStart,
      targetSessions: 6,
      targetConditioningSessions: 3,
      weeklyOnlyRoutines: {
        [ap0]: [{ id: uid(), routineId: r0?.id, label: r0?.name ?? (it ? 'Esercizio completo' : 'Full routine'), length: 'FULL', target: 4, countMode: 'NAILED' }],
      },
      weeklyOnlySkills: {
        [ap1]: [{ id: uid(), skillId: s1?.id, label: s1 ? (it ? (s1.nameIt ?? s1.nameEn) : s1.nameEn) : (it ? 'Elemento chiave' : 'Key skill'), target: 10, countMode: 'ATTEMPTS' }],
      },
    },
  ];

  const planTemplates: PlanTemplate[] = [
    {
      id: uid(),
      name: it ? 'Settimana tipo (generica)' : 'Standard week (generic)',
      discipline,
      shape: 'WEEKDAYS',
      updatedAt: at(shiftDay(today, -5), 0),
      days: [
        {
          label: it ? 'Lunedì' : 'Monday',
          weekday: 'mon',
          sessions: [{
            id: uid(),
            name: it ? 'Allenamento' : 'Training',
            durationMinutes: 120,
            blocks: [{
              id: uid(),
              kind: 'APPARATUS',
              apparatus: ap0,
              minutes: 35,
              routines: [{ id: uid(), label: it ? 'Esercizio gara' : 'Competition routine', length: 'FULL', target: 2, countMode: 'NAILED', isGeneric: true }],
              skills: [{ id: uid(), label: it ? 'Elemento principale' : 'Primary skill', target: 5, countMode: 'ATTEMPTS', isGeneric: true }],
            }],
          }],
        },
        {
          label: it ? 'Mercoledì' : 'Wednesday',
          weekday: 'wed',
          sessions: [{
            id: uid(),
            name: it ? 'Allenamento' : 'Training',
            durationMinutes: 120,
            blocks: [{
              id: uid(),
              kind: 'APPARATUS',
              apparatus: ap1,
              minutes: 35,
              routines: [{ id: uid(), label: it ? 'Metà esercizio' : 'Half routine', length: 'HALF', target: 3, countMode: 'ATTEMPTS', isGeneric: true }],
              skills: [],
            }],
          }],
        },
        {
          label: it ? 'Venerdì' : 'Friday',
          weekday: 'fri',
          sessions: [{
            id: uid(),
            name: it ? 'Allenamento' : 'Training',
            durationMinutes: 120,
            blocks: [{
              id: uid(),
              kind: 'PREP',
              categoryId: 'conditioning',
              title: it ? 'Forza specifica' : 'Specific strength',
              mode: 'SIMPLE',
              durationMinutes: 30,
              items: [{ id: uid(), name: it ? 'Forza specifica' : 'Specific strength' }],
            }],
          }],
        },
      ],
    },
    {
      id: uid(),
      name: it ? 'Ciclo 3 giorni' : '3-day cycle',
      discipline,
      shape: 'N_DAYS',
      updatedAt: at(shiftDay(today, -3), 0),
      days: [1, 2, 3].map((n) => ({
        label: it ? `Giorno ${n}` : `Day ${n}`,
        sessions: [{
          id: uid(),
          name: it ? 'Allenamento' : 'Training',
          durationMinutes: 120,
          blocks: [{
            id: uid(),
            kind: 'APPARATUS',
            apparatus: apparatusList[(n - 1) % apparatusList.length],
            minutes: 30,
            routines: [],
            skills: [],
          }],
        }],
      })),
    },
  ];

  // Today's sample entries are moved so the latest one sits a few minutes in the past: anything logged now
  // lands after them, exactly as it would in a real session.
  const todays = [...routineAttempts, ...vaultAttempts, ...skillAttempts, ...prepLogs].filter((entry) => entry.date === today);
  if (todays.length) {
    const latest = Math.max(...todays.map((entry) => Date.parse(entry.loggedAt)));
    const shift = latest - (Date.now() - 5 * 60_000);
    const dayStart = parseDay(today).getTime();
    todays.forEach((entry, index) => { entry.loggedAt = new Date(Math.max(dayStart + index * 1000, Date.parse(entry.loggedAt) - shift)).toISOString(); });
  }

  const focusCounterLogs: FocusCounterLog[] = [
    {
      id: uid(),
      date: today,
      loggedAt: at(today, 2),
      count: 18,
      mode: 'TAP',
      note: it ? 'Verticali al muro' : 'Wall handstand holds',
    },
    {
      id: uid(),
      date: shiftDay(today, -1),
      loggedAt: at(shiftDay(today, -1), 1),
      count: 42.5,
      mode: 'SUM',
      entries: [15, 12.5, 15],
      note: it ? 'Serie di slanci' : 'Swing series',
    },
  ];

  return {
    ...base,
    // The logging sheet opens ready on each apparatus' routine / vault, as if it had been used before.
    settings: {
      ...base.settings,
      focusTimerPresets: [30, 60, 120, 300],
      lastLogPreferences: {
        byApparatus: Object.fromEntries(apparatusList.map((apparatus) => [apparatus, { kind: 'ROUTINE' as const, targetId: routines.find((routine) => routine.apparatus === apparatus)?.id }])),
        byTarget: Object.fromEntries(routines.map((routine) => [routine.id, { environmentTag: 'COMP_SURFACE' as const, ...(routine.isVault ? {} : { routineType: 'FULL' as const }) }])),
      },
    },
    skills, learningSkills, routines, routineAttempts, vaultAttempts, skillAttempts, prepCategories, prepPlans, prepLogs, dayMeta, competitions,
    dayPlans, weekPlans, planTemplates, focusCounterLogs,
  };
}

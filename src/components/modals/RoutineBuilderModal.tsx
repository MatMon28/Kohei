import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { upsert } from '../../context/actions';
import { isGoldAllieveProfile } from '../../context/appStorage';
import { VAULT_GROUPS } from '../../data/apparatus';
import { getGamA1CompulsorySlots, getGamGoldBonusesForApparatus } from '../../data/gamGoldCatalog';
import { getGamSilverBonusesForApparatus } from '../../data/gamSilverCatalog';
import { formatGoldLevelLabel, getGoldBaseSkillById } from '../../data/goldBaseCatalog';
import { formatSilverLevelLabel, getSilverSkillById, isEccellenzaLevel } from '../../data/silverCatalog';
import {
  calculateDScore,
  effectiveDScore,
  normalizeDScoreOverrides,
  partitionCompatibleSlots,
  type ScoringSystemTarget,
} from '../../engine/dscore';
import type {
  Apparatus,
  CompetitionTrack,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldL5Bonus,
  GoldLevelId,
  GoldProgram,
  Routine,
  RoutineDScoreOverrides,
  RoutineSlot,
  SilverAgeGroup,
  SilverLevelId,
} from '../../types';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Field } from '../common/Controls';
import { formatGamSilverLevelLabel } from '../common/GamProfileFields';
import { Modal } from '../common/Modal';
import { ElementSelectorModal } from './ElementSelectorModal';
import { RoutineScoreCard, type ScoreTileKey } from './FgiRoutineShared';
import {
  FgiExtrasSummaryButton,
  hasFgiExtras,
  type FgiExtrasConfig,
} from './GamRoutineParts';
import type { ScoringSystemSwitchConfig } from './GamRoutineVaultEditors';
import { RoutineVaultSection } from './RoutineBuilderSections';
import { RoutineSlotList, type RoutineSlotDraft } from './RoutineSlotList';

interface Props {
  routineId?: string;
  apparatus?: Apparatus;
  name?: string;
  stacked?: boolean;
  dockId?: string;
  onSaved?: (id: string) => void;
  onClose: () => void;
}

interface NativeFgiSpec {
  label: string;
  track: CompetitionTrack;
  silverLevel?: SilverLevelId;
  silverAgeGroup?: SilverAgeGroup;
  goldProgram?: GoldProgram;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
}

function routineHasFgiFields(routine: Routine): boolean {
  return (
    routine.track === 'SILVER' ||
    Boolean(routine.silverLevel) ||
    Boolean(routine.goldProgram) ||
    Boolean(routine.goldLevel) ||
    Boolean(routine.gamGoldLevel) ||
    Boolean(routine.gamSilverLevel)
  );
}

function resolveInitialPairVaultId(existing: Routine | undefined, row: 1 | 2): string | undefined {
  if (!existing || (!existing.isVault && existing.apparatus !== 'MT')) return undefined;
  const sorted = [...existing.slots].sort((a, b) => a.order - b.order);
  const idx = row - 1;
  if (existing.discipline === 'WAG' && existing.track === 'SILVER') {
    return sorted.find((s) => getSilverSkillById(s.skillId)?.silverMeta?.row === row)?.skillId ?? sorted[idx]?.skillId;
  }
  if (existing.goldProgram === 'BASE') {
    return sorted.find((s) => getGoldBaseSkillById(s.skillId)?.goldBaseMeta?.row === row)?.skillId ?? sorted[idx]?.skillId;
  }
  return sorted[idx]?.skillId;
}

/** Unified Routine & Vault Builder (Option A Clean Stack layout). */
export function RoutineBuilderModal({ routineId, apparatus, name, stacked, dockId, onSaved, onClose }: Props) {
  const { state, mutate, t, apparatusList, code, apparatusName, skillName, openModal, confirm, resolveSkill, allSkills } = useApp();
  const existing = routineId ? state.routines.find((routine) => routine.id === routineId) : undefined;
  const hiddenSet = new Set(state.settings.hiddenApparatus ?? []);
  const choices = existing ? apparatusList : apparatusList.filter((entry) => (entry !== 'SB' && entry !== 'MT') || !hiddenSet.has(entry));
  const ap: Apparatus = existing?.apparatus ?? apparatus ?? choices[0];
  const isVT = ap === 'VT';
  const isMT = ap === 'MT';
  const discipline = existing?.discipline ?? state.profile?.discipline ?? 'MAG';
  const category = existing?.category ?? state.profile?.category ?? 'SENIOR';
  const isCopOnlyProfile = state.profile?.regionalProgram === 'NONE';

  const nativeFgi: NativeFgiSpec | null = useMemo(() => {
    if (isCopOnlyProfile && !(existing && routineHasFgiFields(existing))) return null;
    if (discipline === 'WAG' && (existing?.track === 'SILVER' || (!existing?.goldProgram && state.profile?.track === 'SILVER'))) {
      const silverLevel: SilverLevelId = existing?.silverLevel ?? state.profile?.silverLevel ?? 'LA_BASE';
      return {
        label: `${isEccellenzaLevel(silverLevel) ? 'Eccellenza' : t.silver.silverShort} (${formatSilverLevelLabel(silverLevel)})`,
        track: 'SILVER',
        silverLevel,
        silverAgeGroup: existing?.silverAgeGroup ?? state.profile?.silverAgeGroup,
      };
    }
    if (discipline === 'WAG' && ((existing?.goldProgram && existing?.goldLevel) || (category === 'ALLIEVE' && isGoldAllieveProfile(state.profile)))) {
      const goldProgram = existing?.goldProgram ?? state.profile?.goldProgram;
      const goldLevel = existing?.goldLevel ?? state.profile?.goldLevel;
      if (goldProgram && goldLevel) {
        return {
          label: `Gold (${formatGoldLevelLabel(goldLevel)})`,
          track: 'GOLD',
          goldProgram,
          goldLevel,
        };
      }
    }
    if (discipline === 'MAG' && (existing?.track === 'SILVER' || (!existing?.gamGoldLevel && state.profile?.track === 'SILVER'))) {
      const gamSilverLevel: GamSilverLevel = existing?.gamSilverLevel ?? state.profile?.gamSilverLevel ?? 'LA';
      return {
        label: `${t.silver.silverShort} (${formatGamSilverLevelLabel(gamSilverLevel)})`,
        track: 'SILVER',
        gamSilverLevel,
        gamSilverAgeGroup: existing?.gamSilverAgeGroup ?? state.profile?.gamSilverAgeGroup,
      };
    }
    if (discipline === 'MAG' && (Boolean(existing?.gamGoldLevel) || category === 'ALLIEVE')) {
      const gamGoldLevel: GamGoldLevel = existing?.gamGoldLevel ?? state.profile?.gamGoldLevel ?? 'A1';
      return {
        label: `Gold (${gamGoldLevel})`,
        track: 'GOLD',
        gamGoldLevel,
      };
    }
    return null;
  }, [isCopOnlyProfile, existing, discipline, category, state.profile, t.silver.silverShort]);

  const [scoringMode, setScoringMode] = useState<'FGI' | 'COP'>(() => {
    if (existing) return routineHasFgiFields(existing) ? 'FGI' : 'COP';
    return nativeFgi ? 'FGI' : 'COP';
  });

  const isFgiActive = scoringMode === 'FGI' && nativeFgi !== null;
  const effectiveTrack: CompetitionTrack = isFgiActive ? nativeFgi.track : 'GOLD';
  const activeSilverLevel: SilverLevelId = nativeFgi?.silverLevel ?? 'LA_BASE';
  const activeSilverAge: SilverAgeGroup | undefined = nativeFgi?.silverAgeGroup;
  const activeGoldProgram: GoldProgram | undefined = isFgiActive ? nativeFgi?.goldProgram : undefined;
  const activeGoldLevel: GoldLevelId | undefined = isFgiActive ? nativeFgi?.goldLevel : undefined;
  const activeGamGoldLevel: GamGoldLevel | undefined = isFgiActive ? nativeFgi?.gamGoldLevel : undefined;
  const activeGamSilverLevel: GamSilverLevel = nativeFgi?.gamSilverLevel ?? 'LA';
  const activeGamSilverAge: GamSilverAgeGroup | undefined = nativeFgi?.gamSilverAgeGroup;

  const isSilver = isFgiActive && effectiveTrack === 'SILVER' && discipline === 'WAG';
  const isEccellenza = isSilver && isEccellenzaLevel(activeSilverLevel);
  const isPureSilverGrid = isSilver && !isEccellenza;
  const isGoldAllieve = isFgiActive && effectiveTrack === 'GOLD' && discipline === 'WAG' && category === 'ALLIEVE' && Boolean(activeGoldProgram && activeGoldLevel);
  const isGoldBase = isGoldAllieve && activeGoldProgram === 'BASE';
  const isGoldAvanzato = isGoldAllieve && activeGoldProgram === 'AVANZATO';
  const isGamSilver = isFgiActive && effectiveTrack === 'SILVER' && discipline === 'MAG';
  const isGamGoldAllievi = isFgiActive && effectiveTrack === 'GOLD' && discipline === 'MAG' && category === 'ALLIEVE' && Boolean(activeGamGoldLevel);
  const isGamGoldA1 = isGamGoldAllievi && activeGamGoldLevel === 'A1';
  const isGamGoldFree = isGamGoldAllievi && !isGamGoldA1;
  const isGamSilverEccellenza = isGamSilver && activeGamSilverLevel === 'ECCELLENZA';
  const isGamSilverFree = isGamSilver && !isGamSilverEccellenza;
  const isGamRoutine = isGamSilver || isGamGoldAllievi;
  const usesPairVault = isPureSilverGrid || isGoldAllieve || isGamGoldFree || isGamSilverFree;
  const usesPairSlotEditor = (isVT && usesPairVault) || (isMT && isGamSilverFree);
  const isVaultOrGamMt = isVT || (isMT && isGamSilverFree);

  const [title, setTitle] = useState(existing?.name ?? name ?? '');
  const [vaultGroup, setVaultGroup] = useState<Routine['vaultGroup']>(existing?.vaultGroup);
  const [vaultSkillId, setVaultSkillId] = useState<string | undefined>(existing?.isVault ? existing.slots[0]?.skillId : undefined);
  const [silverVault1Id, setSilverVault1Id] = useState<string | undefined>(() => resolveInitialPairVaultId(existing, 1));
  const [silverVault2Id, setSilverVault2Id] = useState<string | undefined>(() => resolveInitialPairVaultId(existing, 2));
  const [goldL5Bonus, setGoldL5Bonus] = useState<GoldL5Bonus>(() => existing?.goldL5Bonus ?? { copCrCount: 0, copCvCount: 0 });
  const [gamBonusIds, setGamBonusIds] = useState<string[]>(() => existing?.gamBonusIds ?? []);
  const [gamA1BonusEnabled, setGamA1BonusEnabled] = useState<boolean>(() => existing?.gamA1BonusEnabled ?? false);
  const [gamPhNoPommels, setGamPhNoPommels] = useState<boolean>(() => existing?.gamPhNoPommels ?? false);
  const [gamNationalExtraBonus, setGamNationalExtraBonus] = useState<boolean>(() => existing?.gamNationalExtraBonus ?? false);
  const [slots, setSlots] = useState<RoutineSlotDraft[]>(() => [...(existing?.slots ?? [])].sort((a, b) => a.order - b.order).map((slot) => ({
    slotId: slot.slotId,
    skillId: slot.skillId,
    selectedAlternativeIndex: slot.selectedAlternativeIndex,
    boundCopSkillIds: slot.boundCopSkillIds,
    colJFaultOrFall: slot.colJFaultOrFall,
    connectedToNext: slot.connectedToNext,
    auto: slot.autoConnectionBonus,
    cv: slot.manualConnectionOverride?.enabled ? slot.manualConnectionOverride.value : undefined,
  })));
  const [dScoreOverrides, setDScoreOverrides] = useState<RoutineDScoreOverrides | undefined>(() => normalizeDScoreOverrides(existing?.dScoreOverrides));
  const [useManualDScore, setUseManualDScore] = useState<boolean>(existing?.useManualDScore ?? false);
  const [manualDScore, setManualDScore] = useState<number | undefined>(existing?.manualDScore);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [selectorTab, setSelectorTab] = useState<'elements' | 'extras'>('elements');

  const clearAllScoreOverrides = () => {
    setDScoreOverrides(undefined);
    setUseManualDScore(false);
    setManualDScore(undefined);
  };

  const handleEditScoreField = (field: ScoreTileKey, val: number | undefined) => {
    if (field === 'dscore') {
      if (val === undefined) {
        setUseManualDScore(false);
        setManualDScore(undefined);
      } else {
        setUseManualDScore(true);
        setManualDScore(val);
      }
      return;
    }
    if (field === 'eg1' || field === 'eg2' || field === 'eg3' || field === 'eg4') {
      const group = Number(field[2]) as 1 | 2 | 3 | 4;
      setDScoreOverrides((prev) =>
        normalizeDScoreOverrides({
          ...prev,
          eg: undefined,
          elementGroups: {
            ...prev?.elementGroups,
            [group]: val,
          },
        }),
      );
      return;
    }
    setDScoreOverrides((prev) =>
      normalizeDScoreOverrides({
        ...prev,
        [field]: val,
      }),
    );
  };

  const handleResetScoreField = (field: ScoreTileKey) => {
    handleEditScoreField(field, undefined);
  };

  const handleSwitchScoringMode = async (nextMode: 'FGI' | 'COP') => {
    if (!nativeFgi || nextMode === scoringMode) return;
    const nextIsFgi = nextMode === 'FGI';
    const target: ScoringSystemTarget = nextIsFgi
      ? {
          discipline,
          category,
          track: nativeFgi.track,
          apparatus: ap,
          silverLevel: nativeFgi.silverLevel,
          goldProgram: nativeFgi.goldProgram,
          goldLevel: nativeFgi.goldLevel,
          gamGoldLevel: nativeFgi.gamGoldLevel,
          gamSilverLevel: nativeFgi.gamSilverLevel,
        }
      : {
          discipline,
          category,
          track: 'GOLD',
          apparatus: ap,
        };

    const currentSlots: RoutineSlotDraft[] = usesPairSlotEditor
      ? [
          ...(silverVault1Id ? [{ slotId: 'vt-1', skillId: silverVault1Id }] : []),
          ...(silverVault2Id ? [{ slotId: 'vt-2', skillId: silverVault2Id }] : []),
        ]
      : isVT
        ? (vaultSkillId ? [{ slotId: 'vt-slot', skillId: vaultSkillId }] : [])
        : slots;

    const { compatible, incompatibleCount } = partitionCompatibleSlots(currentSlots, resolveSkill, target);
    if (incompatibleCount > 0) {
      const ok = await confirm({
        title: t.selector.switchScoringTitle,
        message: fmt(t.selector.switchScoringMsg, { n: incompatibleCount }),
        confirmLabel: t.selector.switchScoringConfirm,
      });
      if (!ok) return;
    }

    const nextIsSilver = nextIsFgi && nativeFgi.track === 'SILVER' && discipline === 'WAG';
    const nextIsPureSilver = nextIsSilver && !isEccellenzaLevel(nativeFgi.silverLevel);
    const nextIsGoldAllieve = nextIsFgi && nativeFgi.track === 'GOLD' && discipline === 'WAG' && category === 'ALLIEVE' && Boolean(nativeFgi.goldProgram && nativeFgi.goldLevel);
    const nextIsGamSilver = nextIsFgi && nativeFgi.track === 'SILVER' && discipline === 'MAG';
    const nextIsGamSilverFree = nextIsGamSilver && nativeFgi.gamSilverLevel !== 'ECCELLENZA';
    const nextIsGamGoldAllievi = nextIsFgi && nativeFgi.track === 'GOLD' && discipline === 'MAG' && category === 'ALLIEVE' && Boolean(nativeFgi.gamGoldLevel);
    const nextIsGamGoldFree = nextIsGamGoldAllievi && nativeFgi.gamGoldLevel !== 'A1';
    const nextUsesPairSlotEditor =
      (isVT && (nextIsPureSilver || nextIsGoldAllieve || nextIsGamGoldFree || nextIsGamSilverFree)) ||
      (isMT && nextIsGamSilverFree);

    if (usesPairSlotEditor || nextUsesPairSlotEditor) {
      if (nextUsesPairSlotEditor) {
        setSilverVault1Id(compatible.find((s) => s.slotId === 'vt-1')?.skillId ?? compatible[0]?.skillId);
        setSilverVault2Id(compatible.find((s) => s.slotId === 'vt-2')?.skillId);
        setVaultSkillId(undefined);
      } else if (isVT) {
        const keptId = compatible[0]?.skillId;
        setVaultSkillId(keptId);
        if (!keptId) setVaultGroup(undefined);
        setSilverVault1Id(undefined);
        setSilverVault2Id(undefined);
      } else {
        setSlots(compatible);
        setSilverVault1Id(undefined);
        setSilverVault2Id(undefined);
      }
    } else if (isVT) {
      const keptId = compatible[0]?.skillId;
      setVaultSkillId(keptId);
      if (!keptId) setVaultGroup(undefined);
    } else {
      setSlots(compatible);
    }

    if (nextMode === 'COP') {
      setGamBonusIds([]);
      setGamA1BonusEnabled(false);
      setGamPhNoPommels(false);
      setGamNationalExtraBonus(false);
      setGoldL5Bonus({ copCrCount: 0, copCvCount: 0 });
    }

    if (incompatibleCount > 0 || usesPairSlotEditor !== nextUsesPairSlotEditor) {
      clearAllScoreOverrides();
    }
    setScoringMode(nextMode);
  };

  const scoringSystem: ScoringSystemSwitchConfig | undefined = nativeFgi
    ? {
        value: scoringMode,
        fgiLabel: nativeFgi.label,
        copLabel: t.silver.copShort,
        onChange: (nextMode) => { void handleSwitchScoringMode(nextMode); },
      }
    : undefined;

  const selectedCounts = useMemo(() => {
    if (isVT) return new Map<string, number>(vaultSkillId ? [[vaultSkillId, 1]] : []);
    const counts = new Map<string, number>();
    for (const slot of slots) {
      counts.set(slot.skillId, (counts.get(slot.skillId) ?? 0) + 1);
    }
    return counts;
  }, [isVT, vaultSkillId, slots]);

  const addSkill = (skillId: string, selectedAlternativeIndex?: number, boundCopSkillIds?: string[]) => {
    setSlots((list) => [...list, { slotId: uid(), skillId, selectedAlternativeIndex, boundCopSkillIds }]);
    clearAllScoreOverrides();
  };

  const removeSkill = (skillId: string) => {
    setSlots((list) => {
      const idx = list.map((entry) => entry.skillId).lastIndexOf(skillId);
      if (idx === -1) return list;
      return [...list.slice(0, idx), ...list.slice(idx + 1)];
    });
    clearAllScoreOverrides();
  };

  const pickCopVault = (skillId: string) => {
    const vaultSkill = resolveSkill(skillId);
    if (!vaultSkill) return;
    setVaultSkillId(skillId);
    if (!title.trim()) setTitle(skillName(vaultSkill));
    if (vaultSkill.elementGroup && vaultSkill.elementGroup <= 5) {
      setVaultGroup(vaultSkill.elementGroup as Routine['vaultGroup']);
    }
    clearAllScoreOverrides();
  };

  const clearVaultSkill = () => {
    setVaultSkillId(undefined);
    clearAllScoreOverrides();
  };

  const handleChangeVault1 = (id: string | undefined) => {
    setSilverVault1Id(id);
    clearAllScoreOverrides();
  };

  const handleChangeVault2 = (id: string | undefined) => {
    setSilverVault2Id(id);
    clearAllScoreOverrides();
  };

  const openSelector = (tab: 'elements' | 'extras' = 'elements') => {
    setSelectorTab(tab);
    setSelectorOpen(true);
  };

  const allowCvLinks =
    !isPureSilverGrid &&
    !isGoldAllieve &&
    !isGamSilver &&
    !isGamGoldA1 &&
    (!isGamGoldFree || ap === 'FX' || ap === 'HB');

  const hasGamNationalExtra =
    isGamGoldFree &&
    ap === 'PH' &&
    !gamPhNoPommels &&
    (activeGamGoldLevel === 'A4' || activeGamGoldLevel === 'A5' || activeGamGoldLevel === 'A6');
  const hasCopVaultGroup = isVT && !usesPairVault && !isGamGoldA1 && !isGamSilverEccellenza;
  const showGamPhNoPommelsToggle =
    ap === 'PH' &&
    ((isGamGoldFree && activeGamGoldLevel === 'A5') ||
      (isGamSilverEccellenza && (activeGamSilverAge === 'A3' || (!activeGamSilverAge && category === 'ALLIEVE'))));

  const commonFields = useMemo(() => ({
    name: title.trim(),
    discipline,
    category,
    apparatus: ap,
    isVault: isVT,
    track: effectiveTrack,
    silverLevel: isSilver ? activeSilverLevel : undefined,
    silverAgeGroup: isSilver ? activeSilverAge : undefined,
    goldProgram: isGoldAllieve ? activeGoldProgram : undefined,
    goldLevel: isGoldAllieve ? activeGoldLevel : undefined,
    goldL5Bonus: isGoldAvanzato && activeGoldLevel === 'AVANZATO_L5' ? goldL5Bonus : undefined,
    gamGoldLevel: isGamGoldAllievi ? activeGamGoldLevel : undefined,
    gamSilverLevel: isGamSilver ? activeGamSilverLevel : undefined,
    gamSilverAgeGroup: isGamSilver ? activeGamSilverAge : undefined,
    gamBonusIds: (isGamGoldFree || isGamSilverFree) && !isVT && !isMT && gamBonusIds.length > 0 ? gamBonusIds : undefined,
    gamA1BonusEnabled: isGamGoldA1 ? gamA1BonusEnabled : undefined,
    vaultGroup: hasCopVaultGroup ? vaultGroup : undefined,
    notes: notes.trim(),
    isArchived: existing?.isArchived ?? false,
  }), [existing, title, discipline, category, ap, isVT, isMT, effectiveTrack, isSilver, activeSilverLevel, activeSilverAge, isGoldAllieve, activeGoldProgram, activeGoldLevel, isGoldAvanzato, goldL5Bonus, isGamGoldAllievi, isGamGoldA1, isGamGoldFree, activeGamGoldLevel, isGamSilver, isGamSilverFree, activeGamSilverLevel, activeGamSilverAge, gamBonusIds, gamA1BonusEnabled, hasCopVaultGroup, vaultGroup, notes]);

  const draftRoutine: Routine = useMemo(() => ({
    ...commonFields,
    id: existing?.id ?? 'draft',
    gamPhNoPommels: isGamRoutine && ap === 'PH' ? gamPhNoPommels : undefined,
    gamNationalExtraBonus: hasGamNationalExtra ? gamNationalExtraBonus : undefined,
    dScoreOverrides: normalizeDScoreOverrides(dScoreOverrides),
    useManualDScore: useManualDScore || undefined,
    manualDScore: useManualDScore ? manualDScore : undefined,
    slots: usesPairSlotEditor
      ? [
          ...(silverVault1Id ? [{ slotId: 'vt-1', skillId: silverVault1Id, order: 0 }] : []),
          ...(silverVault2Id ? [{ slotId: 'vt-2', skillId: silverVault2Id, order: 1 }] : []),
        ]
      : isVT
        ? (vaultSkillId ? [{ slotId: 'vt-slot', skillId: vaultSkillId, order: 0 }] : [])
        : slots.map((slot, order): RoutineSlot => ({
          slotId: slot.slotId,
          skillId: slot.skillId,
          order,
          selectedAlternativeIndex: slot.selectedAlternativeIndex,
          boundCopSkillIds: slot.boundCopSkillIds,
          colJFaultOrFall: slot.colJFaultOrFall,
          connectedToNext: allowCvLinks || (isGoldAvanzato && ap === 'SB') ? slot.connectedToNext : undefined,
          autoConnectionBonus: allowCvLinks ? slot.auto : undefined,
          manualConnectionOverride: allowCvLinks && slot.cv !== undefined ? { enabled: true, value: slot.cv } : undefined,
        })),
    updatedAt: '',
  }), [commonFields, existing, ap, isVT, isGoldAvanzato, isGamRoutine, gamPhNoPommels, hasGamNationalExtra, gamNationalExtraBonus, usesPairSlotEditor, allowCvLinks, dScoreOverrides, useManualDScore, manualDScore, vaultSkillId, silverVault1Id, silverVault2Id, slots]);

  const dResult = useMemo(() => calculateDScore(draftRoutine, allSkills, { discipline, category }), [draftRoutine, allSkills, discipline, category]);
  const shownD = useMemo(() => effectiveDScore(draftRoutine, allSkills, { discipline, category }), [draftRoutine, allSkills, discipline, category]);

  const save = () => {
    const id = existing?.id ?? uid();
    const finalSlots: RoutineSlot[] = usesPairSlotEditor
      ? [
          ...(silverVault1Id ? [{ slotId: existing?.slots[0]?.slotId ?? uid(), skillId: silverVault1Id, order: 0 }] : []),
          ...(silverVault2Id ? [{ slotId: existing?.slots[1]?.slotId ?? uid(), skillId: silverVault2Id, order: 1 }] : []),
        ]
      : isVT
        ? (vaultSkillId ? [{ slotId: existing?.slots[0]?.slotId ?? uid(), skillId: vaultSkillId, order: 0 }] : [])
        : slots.map((slot, order): RoutineSlot => {
          const line = dResult.breakdown.find((b) => b.slotId === slot.slotId);
          return {
            slotId: slot.slotId,
            skillId: slot.skillId,
            order,
            selectedAlternativeIndex: slot.selectedAlternativeIndex,
            boundCopSkillIds: slot.boundCopSkillIds,
            colJFaultOrFall: slot.colJFaultOrFall || undefined,
            connectedToNext: (allowCvLinks || (isGoldAvanzato && ap === 'SB')) && order < slots.length - 1 ? slot.connectedToNext : undefined,
            autoConnectionBonus: allowCvLinks ? (line?.autoConnectionBonus || undefined) : undefined,
            manualConnectionOverride: allowCvLinks && slot.cv !== undefined ? { enabled: true, value: slot.cv } : undefined,
          };
        });

    const routine: Routine = {
      ...commonFields,
      id,
      gamPhNoPommels: isGamRoutine && ap === 'PH' ? (gamPhNoPommels || undefined) : undefined,
      gamNationalExtraBonus: hasGamNationalExtra ? (gamNationalExtraBonus || undefined) : undefined,
      vaultGroupName: hasCopVaultGroup && vaultGroup ? VAULT_GROUPS.find((entry) => entry.group === vaultGroup)?.name.en : undefined,
      dScoreOverrides: normalizeDScoreOverrides(dScoreOverrides),
      useManualDScore: useManualDScore || undefined,
      manualDScore: useManualDScore ? manualDScore : undefined,
      slots: finalSlots,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => ({ ...s, routines: upsert(s.routines, routine) }));
    onSaved?.(id);
    onClose();
  };

  const modalTitle = isVT
    ? (existing ? t.routinesTab.vaultEdit : t.routinesTab.vaultNew)
    : (existing ? t.routinesTab.builderEdit : t.routinesTab.builderNew);

  const { dirty } = useUnsavedGuard({
    scoringMode,
    title,
    vaultGroup,
    vaultSkillId,
    silverVault1Id,
    silverVault2Id,
    goldL5Bonus,
    gamBonusIds,
    gamA1BonusEnabled,
    gamPhNoPommels,
    gamNationalExtraBonus,
    slots,
    dScoreOverrides,
    useManualDScore,
    manualDScore,
    notes,
  });

  const a1CompulsorySkills = useMemo(() => (isGamGoldA1 ? getGamA1CompulsorySlots(ap) : []), [isGamGoldA1, ap]);
  const hasLoadedA1All =
    isGamGoldA1 &&
    a1CompulsorySkills.length > 0 &&
    (isVT
      ? vaultSkillId === a1CompulsorySkills[0]?.id
      : a1CompulsorySkills.every((req) => slots.some((s) => s.skillId === req.id)));

  const loadA1Compulsory = () => {
    if (!isGamGoldA1) return;
    if (isVT) {
      const jump1 = a1CompulsorySkills[0];
      if (jump1) setVaultSkillId(jump1.id);
    } else {
      setSlots(a1CompulsorySkills.map((s) => ({ slotId: uid(), skillId: s.id })));
    }
    clearAllScoreOverrides();
    if (!title.trim()) {
      setTitle(`${t.gam.goldLevels.A1} ${code(ap)}`);
    }
  };

  const gamBonuses = useMemo(() => {
    if (isVT || isMT) return [];
    if (isGamGoldFree && activeGamGoldLevel) {
      return getGamGoldBonusesForApparatus(ap, activeGamGoldLevel, { phNoPommels: gamPhNoPommels });
    }
    if (isGamSilverFree) return getGamSilverBonusesForApparatus(ap, activeGamSilverLevel);
    return [];
  }, [isVT, isMT, isGamGoldFree, activeGamGoldLevel, isGamSilverFree, activeGamSilverLevel, ap, gamPhNoPommels]);

  const showGoldL5Steppers = isGoldAvanzato && activeGoldLevel === 'AVANZATO_L5' && !isVT;

  const fgiExtras: FgiExtrasConfig | undefined = isVaultOrGamMt
    ? undefined
    : {
        apparatus: ap,
        isVT,
        isGamGoldA1,
        hasLoadedA1All,
        onLoadA1Compulsory: loadA1Compulsory,
        gamA1BonusEnabled,
        onToggleGamA1Bonus: setGamA1BonusEnabled,
        showGamPhNoPommelsToggle,
        isGamGoldFree,
        gamPhNoPommels,
        onChangeGamPhNoPommels: (next) => {
          setGamPhNoPommels(next);
          if (next && isGamGoldFree) {
            setGamBonusIds([]);
            setGamNationalExtraBonus(false);
          }
        },
        gamBonuses,
        gamBonusIds,
        onChangeGamBonusIds: setGamBonusIds,
        hasGamNationalExtra,
        gamNationalExtraBonus,
        onToggleGamNationalExtra: setGamNationalExtraBonus,
        gamBonusesDisabled: isGamGoldFree && activeGamGoldLevel === 'A5' && ap === 'PH' && gamPhNoPommels,
        showGoldL5Steppers,
        goldL5Bonus,
        onChangeGoldL5Bonus: setGoldL5Bonus,
      };

  const pairKind = isMT && isGamSilverFree
    ? 'GAM_MT'
    : isPureSilverGrid
      ? 'SILVER'
      : isGoldBase
        ? 'GOLD_BASE'
        : isGoldAvanzato
          ? 'GOLD_AVANZATO'
          : isGamGoldFree
            ? 'GAM_GOLD'
            : 'GAM_SILVER';

  return (
    <Modal
      title={modalTitle}
      headerLeading={<ApparatusIcon apparatus={ap} size={22} />}
      eyebrow={apparatusName(ap)}
      onClose={onClose}
      onBack={stacked ? onClose : undefined}
      tone={ap}
      wide
      dockId={dockId}
      unsaved={{ dirty, onSave: save, canSave: Boolean(title.trim()) }}
      footer={(
        <button type="button" className="kh-btn pressable w-full" data-variant="tone" data-size="lg" disabled={!title.trim()} onClick={save} title={title.trim() ? undefined : t.routinesTab.needName}>
          {t.common.save}
        </button>
      )}
    >
      <div className="space-y-4">
        <Field label={t.routinesTab.routineName}>
          <input
            className="kh-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t.routinesTab.routineNamePlaceholder}
            maxLength={80}
            aria-label={t.routinesTab.routineName}
            autoFocus={!existing && !name}
          />
        </Field>

        <div data-preview-target="dscore-card">
          <RoutineScoreCard
            apparatus={ap}
            discipline={discipline}
            isVault={isVT}
            isPairVault={usesPairSlotEditor}
            isMt={isMT && isGamSilverFree}
            isTwoVaultGold={isGamGoldFree && (activeGamGoldLevel === 'A5' || activeGamGoldLevel === 'A6')}
            dResult={dResult}
            shownD={shownD}
            useManualDScore={useManualDScore}
            manualDScore={manualDScore}
            overrides={dScoreOverrides}
            isGamRoutine={isGamRoutine}
            isGamGoldA1={isGamGoldA1}
            isGamSilverEccellenza={isGamSilverEccellenza}
            isEccellenza={isEccellenza}
            isPureSilverGrid={isPureSilverGrid}
            isGoldBase={isGoldBase}
            isGoldAvanzato={isGoldAvanzato}
            onEditField={handleEditScoreField}
            onResetField={handleResetScoreField}
            onResetAll={clearAllScoreOverrides}
          />
        </div>

        <div data-preview-target="routine-elements">
          {isVaultOrGamMt ? (
            <RoutineVaultSection
              isPair={usesPairSlotEditor}
              isMT={isMT && isGamSilverFree}
              apparatus={ap === 'MT' ? 'MT' : 'VT'}
              pairKind={pairKind}
              isSilver={isSilver}
              isGamSilver={isGamSilver}
              isGamGoldAllievi={isGamGoldAllievi}
              activeSilverLevel={activeSilverLevel}
              activeSilverAge={activeSilverAge}
              activeGoldLevel={activeGoldLevel}
              activeGamGoldLevel={activeGamGoldLevel}
              activeGamSilverLevel={activeGamSilverLevel}
              activeGamSilverAge={activeGamSilverAge}
              vaultSkillId={vaultSkillId}
              vault1Id={silverVault1Id}
              vault2Id={silverVault2Id}
              onChangeVault1={handleChangeVault1}
              onChangeVault2={handleChangeVault2}
              onPickCopVault={pickCopVault}
              onClearVaultSkill={clearVaultSkill}
              selectedCounts={selectedCounts}
              dResult={dResult}
              shownD={shownD}
              scoringSystem={scoringSystem}
              selectorOpen={selectorOpen}
              onSetSelectorOpen={setSelectorOpen}
            />
          ) : (
            <>
              <RoutineSlotList
                apparatus={ap}
                slots={slots}
                dResult={dResult}
                allowCvLinks={allowCvLinks}
                isEccellenza={isEccellenza}
                isGoldAvanzato={isGoldAvanzato}
                activeSilverLevel={activeSilverLevel}
                activeGoldLevel={activeGoldLevel}
                onReorder={(from, to) => setSlots((list) => {
                  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
                  const next = [...list];
                  const [slot] = next.splice(from, 1);
                  next.splice(to, 0, slot);
                  return next;
                })}
                onRemoveSlot={(slotId) => {
                  setSlots((list) => list.filter((entry) => entry.slotId !== slotId));
                  clearAllScoreOverrides();
                }}
                onToggleColJ={(slotId) => setSlots((list) => list.map((entry) => (
                  entry.slotId === slotId ? { ...entry, colJFaultOrFall: !entry.colJFaultOrFall } : entry
                )))}
                onToggleLink={(slotId) => setSlots((list) => list.map((entry) => (
                  entry.slotId === slotId ? { ...entry, connectedToNext: !entry.connectedToNext } : entry
                )))}
                onChangeCv={(slotId, cv) => setSlots((list) => list.map((entry) => (
                  entry.slotId === slotId ? { ...entry, cv } : entry
                )))}
                onOpenSelector={() => openSelector('elements')}
              />
              {selectorOpen && (
                <ElementSelectorModal
                  mode="routine"
                  apparatus={ap}
                  silverLevel={isSilver ? activeSilverLevel : undefined}
                  goldLevel={isGoldAllieve ? activeGoldLevel : undefined}
                  gamGoldLevel={isGamGoldAllievi ? activeGamGoldLevel : undefined}
                  gamSilverLevel={isGamSilver ? activeGamSilverLevel : undefined}
                  gamSilverAgeGroup={isGamSilver ? activeGamSilverAge : undefined}
                  gamPhNoPommels={isGamRoutine && ap === 'PH' ? gamPhNoPommels : undefined}
                  scoringSystem={scoringSystem}
                  fgiExtras={hasFgiExtras(fgiExtras) ? fgiExtras : undefined}
                  initialTab={selectorTab}
                  selectedCounts={selectedCounts}
                  onAdd={addSkill}
                  onRemove={removeSkill}
                  dScoreResult={dResult}
                  totalSelectedCount={slots.length}
                  shownDScore={shownD}
                  onCreateCustom={(typed) => openModal({ type: 'skill', apparatus: ap, name: typed, stacked: true, addToLearning: false, onSaved: addSkill })}
                  stacked
                  onClose={() => setSelectorOpen(false)}
                />
              )}
            </>
          )}
        </div>

        {!isVaultOrGamMt && fgiExtras && hasFgiExtras(fgiExtras) && (
          <FgiExtrasSummaryButton config={fgiExtras} onOpen={() => openSelector('extras')} />
        )}

        <Field label={t.common.notes}>
          <textarea
            className="kh-input"
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder={t.routinesTab.notesPlaceholder}
            aria-label={t.common.notes}
          />
        </Field>
      </div>
    </Modal>
  );
}

import { AlertTriangle, Check, Copy, GripVertical, Link2, Plus, Search, SlidersHorizontal, Unlink2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { upsert } from '../../context/actions';
import { isGoldAllieveProfile } from '../../context/appStorage';
import { getContextualApparatusAlias, ROMAN, VAULT_GROUPS } from '../../data/apparatus';
import { getGamA1CompulsorySlots, getGamGoldBonusesForApparatus } from '../../data/gamGoldCatalog';
import { getGamSilverBonusesForApparatus } from '../../data/gamSilverCatalog';
import { formatGoldLevelLabel, getGoldBaseSkillById } from '../../data/goldBaseCatalog';
import { formatSilverLevelLabel, getSilverSkillById, isEccellenzaElementCappedAtC, isEccellenzaLevel } from '../../data/silverCatalog';
import { calculateDScore, effectiveDScore } from '../../engine/dscore';
import type {
  Apparatus,
  CompetitionTrack,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldLevelId,
  GoldL5Bonus,
  GoldProgram,
  Routine,
  RoutineSlot,
  SilverAgeGroup,
  SilverLevelId,
} from '../../types';
import { uid } from '../../utils/ids';
import { fmt, formatScore } from '../../utils/search';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Field, NumField, Segmented, SwitchRow } from '../common/Controls';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { formatGamSilverLevelLabel } from '../common/GamProfileFields';
import { Modal } from '../common/Modal';
import { SkillRowCompact } from '../common/SkillRowCompact';
import { ElementSelectorModal } from './ElementSelectorModal';
import {
  GamA1CompulsoryCard,
  GamBonusToggleList,
  GamDScoreBar,
  GamMtPairEditor,
  GamVaultEditor,
} from './GamRoutineParts';
import {
  EccellenzaDScoreBar,
  GoldAvanzatoDScoreBar,
  GoldAvanzatoVaultEditor,
  GoldBaseDScoreBar,
  GoldBaseVaultEditor,
} from './GoldRoutineParts';
import { SilverDScoreBar, SilverVaultEditor } from './SilverRoutineParts';

interface SlotDraft {
  slotId: string;
  skillId: string;
  selectedAlternativeIndex?: number;
  boundCopSkillIds?: string[];
  colJFaultOrFall?: boolean;
  connectedToNext?: boolean;
  cv?: number;
  auto?: number;
}

interface Props {
  routineId?: string;
  apparatus?: Apparatus;
  name?: string;
  stacked?: boolean;
  dockId?: string;
  onSaved?: (id: string) => void;
  onClose: () => void;
}

/**
 * Unified Routine & Vault Builder: ordered elements per apparatus (including VT), pointer-event
 * drag-and-drop reordering with arrow fallbacks, explicit `connectedToNext` link toggles, live FIG
 * 2025-2028 D-Score & CV/SB breakdown, and manual D-score override toggle.
 */
export function RoutineBuilderModal({ routineId, apparatus, name, stacked, dockId, onSaved, onClose }: Props) {
  const { state, mutate, t, lang, apparatusList, code, apparatusName, skillName, openModal, resolveSkill, allSkills } = useApp();
  const existing = routineId ? state.routines.find((routine) => routine.id === routineId) : undefined;
  const hiddenSet = new Set(state.settings.hiddenApparatus ?? []);
  const choices = existing ? apparatusList : apparatusList.filter((entry) => (entry !== 'SB' && entry !== 'MT') || !hiddenSet.has(entry));
  const discipline = existing?.discipline ?? state.profile?.discipline ?? 'MAG';
  const category = existing?.category ?? state.profile?.category ?? 'SENIOR';
  const canChooseSilver = !existing;
  const activeSilverLevel: SilverLevelId = existing?.silverLevel ?? state.profile?.silverLevel ?? 'LA_BASE';
  const activeSilverAge: SilverAgeGroup | undefined = existing?.silverAgeGroup ?? state.profile?.silverAgeGroup;
  const activeGoldProgram: GoldProgram | undefined =
    existing?.goldProgram ?? (category === 'ALLIEVE' && isGoldAllieveProfile(state.profile) ? state.profile?.goldProgram : undefined);
  const activeGoldLevel: GoldLevelId | undefined =
    existing?.goldLevel ?? (category === 'ALLIEVE' && isGoldAllieveProfile(state.profile) ? state.profile?.goldLevel : undefined);
  const activeGamGoldLevel: GamGoldLevel | undefined =
    existing?.gamGoldLevel ?? (discipline === 'MAG' && category === 'ALLIEVE' ? (state.profile?.gamGoldLevel ?? 'A1') : undefined);
  const activeGamSilverLevel: GamSilverLevel =
    existing?.gamSilverLevel ?? state.profile?.gamSilverLevel ?? 'LA';
  const activeGamSilverAge: GamSilverAgeGroup | undefined =
    existing?.gamSilverAgeGroup ?? state.profile?.gamSilverAgeGroup;

  const [track, setTrack] = useState<CompetitionTrack>(() =>
    existing
      ? (existing.track ?? 'GOLD')
      : (canChooseSilver && state.profile?.track === 'SILVER' ? 'SILVER' : 'GOLD'),
  );
  const isSilver = track === 'SILVER' && discipline === 'WAG';
  const isEccellenza = isSilver && isEccellenzaLevel(activeSilverLevel);
  const isPureSilverGrid = isSilver && !isEccellenza;
  const isGoldAllieve = track === 'GOLD' && discipline === 'WAG' && category === 'ALLIEVE' && Boolean(activeGoldProgram && activeGoldLevel);
  const isGoldBase = isGoldAllieve && activeGoldProgram === 'BASE';
  const isGoldAvanzato = isGoldAllieve && activeGoldProgram === 'AVANZATO';
  const isGamSilver = track === 'SILVER' && discipline === 'MAG';
  const isGamGoldAllievi = track === 'GOLD' && discipline === 'MAG' && category === 'ALLIEVE' && Boolean(activeGamGoldLevel);
  const isGamGoldA1 = isGamGoldAllievi && activeGamGoldLevel === 'A1';
  const isGamGoldFree = isGamGoldAllievi && !isGamGoldA1;
  const isGamSilverEccellenza = isGamSilver && activeGamSilverLevel === 'ECCELLENZA';
  const isGamSilverFree = isGamSilver && !isGamSilverEccellenza;
  const isGamRoutine = isGamSilver || isGamGoldAllievi;

  const [ap, setAp] = useState<Apparatus>(existing?.apparatus ?? apparatus ?? choices[0]);
  const isVT = ap === 'VT';
  const isMT = ap === 'MT';
  const usesPairVault = isPureSilverGrid || isGoldAllieve || isGamGoldFree || isGamSilverFree;
  const usesPairSlotEditor = (isVT && usesPairVault) || (isMT && isGamSilverFree);
  const [title, setTitle] = useState(existing?.name ?? name ?? '');
  const [vaultGroup, setVaultGroup] = useState<Routine['vaultGroup']>(existing?.vaultGroup);
  const [vaultSkillId, setVaultSkillId] = useState<string | undefined>(existing?.isVault ? existing.slots[0]?.skillId : undefined);
  const [silverVault1Id, setSilverVault1Id] = useState<string | undefined>(() => {
    if (!existing || (!existing.isVault && existing.apparatus !== 'MT')) return undefined;
    const sorted = [...existing.slots].sort((a, b) => a.order - b.order);
    if (existing.discipline === 'WAG' && existing.track === 'SILVER') {
      return sorted.find((s) => getSilverSkillById(s.skillId)?.silverMeta?.row === 1)?.skillId ?? sorted[0]?.skillId;
    }
    if (existing.goldProgram === 'BASE') {
      return sorted.find((s) => getGoldBaseSkillById(s.skillId)?.goldBaseMeta?.row === 1)?.skillId ?? sorted[0]?.skillId;
    }
    return sorted[0]?.skillId;
  });
  const [silverVault2Id, setSilverVault2Id] = useState<string | undefined>(() => {
    if (!existing || (!existing.isVault && existing.apparatus !== 'MT')) return undefined;
    const sorted = [...existing.slots].sort((a, b) => a.order - b.order);
    if (existing.discipline === 'WAG' && existing.track === 'SILVER') {
      return sorted.find((s) => getSilverSkillById(s.skillId)?.silverMeta?.row === 2)?.skillId ?? sorted[1]?.skillId;
    }
    if (existing.goldProgram === 'BASE') {
      return sorted.find((s) => getGoldBaseSkillById(s.skillId)?.goldBaseMeta?.row === 2)?.skillId ?? sorted[1]?.skillId;
    }
    return sorted[1]?.skillId;
  });
  const [goldL5Bonus, setGoldL5Bonus] = useState<GoldL5Bonus>(() => existing?.goldL5Bonus ?? { copCrCount: 0, copCvCount: 0 });
  const [gamBonusIds, setGamBonusIds] = useState<string[]>(() => existing?.gamBonusIds ?? []);
  const [gamA1BonusEnabled, setGamA1BonusEnabled] = useState<boolean>(() => existing?.gamA1BonusEnabled ?? false);
  const [gamPhNoPommels, setGamPhNoPommels] = useState<boolean>(() => existing?.gamPhNoPommels ?? false);
  const [gamNationalExtraBonus, setGamNationalExtraBonus] = useState<boolean>(() => existing?.gamNationalExtraBonus ?? false);
  const [slots, setSlots] = useState<SlotDraft[]>(() => [...(existing?.slots ?? [])].sort((a, b) => a.order - b.order).map((slot) => ({
    slotId: slot.slotId,
    skillId: slot.skillId,
    selectedAlternativeIndex: slot.selectedAlternativeIndex,
    boundCopSkillIds: slot.boundCopSkillIds,
    colJFaultOrFall: slot.colJFaultOrFall,
    connectedToNext: slot.connectedToNext,
    auto: slot.autoConnectionBonus,
    cv: slot.manualConnectionOverride?.enabled ? slot.manualConnectionOverride.value : undefined,
  })));
  const [overrideOpenId, setOverrideOpenId] = useState<string | null>(null);
  const [useManualDScore, setUseManualDScore] = useState<boolean>(existing?.useManualDScore ?? false);
  const [dScore, setDScore] = useState<number | undefined>(existing?.manualDScore);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [copyPickerOpen, setCopyPickerOpen] = useState(false);

  const copyableRoutines = useMemo(
    () => (existing
      ? []
      : state.routines
        .filter((r) => r.apparatus === ap && r.discipline === discipline && (r.track ?? 'GOLD') === track)
        .sort((a, b) => Number(a.isArchived) - Number(b.isArchived) || (a.updatedAt < b.updatedAt ? 1 : -1))),
    [existing, state.routines, ap, discipline, track],
  );

  const copyFromRoutine = (src: Routine) => {
    if (isVT && usesPairVault) {
      const sorted = [...src.slots].sort((a, b) => a.order - b.order);
      setSilverVault1Id(sorted[0]?.skillId);
      setSilverVault2Id(sorted[1]?.skillId);
      setDScore(src.manualDScore);
      if (src.notes?.trim()) {
        setNotes((prev) => (prev.trim() ? `${prev.trim()}\n${src.notes.trim()}` : src.notes.trim()));
      }
    } else if (isVT) {
      setVaultSkillId(src.slots[0]?.skillId);
      setVaultGroup(src.vaultGroup);
      setDScore(src.manualDScore);
      if (src.notes?.trim()) {
        setNotes((prev) => (prev.trim() ? `${prev.trim()}\n${src.notes.trim()}` : src.notes.trim()));
      }
    } else {
      const appended: SlotDraft[] = [...src.slots]
        .sort((a, b) => a.order - b.order)
        .map((slot) => ({
          slotId: uid(),
          skillId: slot.skillId,
          selectedAlternativeIndex: slot.selectedAlternativeIndex,
          boundCopSkillIds: slot.boundCopSkillIds,
          colJFaultOrFall: slot.colJFaultOrFall,
          connectedToNext: slot.connectedToNext,
          auto: slot.autoConnectionBonus,
          cv: slot.manualConnectionOverride?.enabled ? slot.manualConnectionOverride.value : undefined,
        }));
      setSlots((prev) => [...prev, ...appended]);
    }
    setCopyPickerOpen(false);
  };

  const selectedCounts = useMemo(() => {
    if (isVT) {
      return new Map<string, number>(vaultSkillId ? [[vaultSkillId, 1]] : []);
    }
    const counts = new Map<string, number>();
    for (const slot of slots) {
      counts.set(slot.skillId, (counts.get(slot.skillId) ?? 0) + 1);
    }
    return counts;
  }, [isVT, vaultSkillId, slots]);

  const addSkill = (skillId: string, selectedAlternativeIndex?: number, boundCopSkillIds?: string[]) => {
    setSlots((list) => [...list, { slotId: uid(), skillId, selectedAlternativeIndex, boundCopSkillIds }]);
  };

  const pickCopVault = (skillId: string) => {
    const vaultSkill = resolveSkill(skillId);
    if (!vaultSkill) return;
    setVaultSkillId(skillId);
    setTitle(skillName(vaultSkill));
    if (vaultSkill.elementGroup && vaultSkill.elementGroup <= 5) {
      setVaultGroup(vaultSkill.elementGroup as Routine['vaultGroup']);
    }
    if (vaultSkill.difficultyValue !== undefined) setDScore(vaultSkill.difficultyValue);
  };

  const reorderSlot = (from: number, to: number) => setSlots((list) => {
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
    const next = [...list];
    const [slot] = next.splice(from, 1);
    next.splice(to, 0, slot);
    return next;
  });
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(slots.length, reorderSlot);

  const allowCvLinks =
    !isPureSilverGrid &&
    !isGoldAllieve &&
    !isGamSilver &&
    !isGamGoldA1 &&
    (!isGamGoldFree || ap === 'FX' || ap === 'HB');

  const draftRoutine: Routine = useMemo(() => ({
    id: existing?.id ?? 'draft',
    name: title.trim(),
    discipline,
    category,
    apparatus: ap,
    isVault: isVT,
    track: track,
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
    gamPhNoPommels: isGamRoutine && ap === 'PH' ? gamPhNoPommels : undefined,
    gamNationalExtraBonus: isGamGoldFree && ap === 'PH' && !gamPhNoPommels && (activeGamGoldLevel === 'A4' || activeGamGoldLevel === 'A5' || activeGamGoldLevel === 'A6') ? gamNationalExtraBonus : undefined,
    vaultGroup: isVT && !usesPairVault && !isGamGoldA1 && !isGamSilverEccellenza ? vaultGroup : undefined,
    manualDScore: dScore,
    useManualDScore,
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
    notes: notes.trim(),
    isArchived: existing?.isArchived ?? false,
    updatedAt: '',
  }), [existing, title, discipline, category, ap, isVT, isMT, track, isSilver, activeSilverLevel, activeSilverAge, isGoldAllieve, activeGoldProgram, activeGoldLevel, isGoldAvanzato, goldL5Bonus, isGamGoldAllievi, isGamGoldA1, isGamGoldFree, activeGamGoldLevel, isGamSilver, isGamSilverFree, isGamRoutine, activeGamSilverLevel, activeGamSilverAge, gamBonusIds, gamA1BonusEnabled, gamPhNoPommels, gamNationalExtraBonus, usesPairVault, usesPairSlotEditor, allowCvLinks, vaultGroup, dScore, useManualDScore, vaultSkillId, silverVault1Id, silverVault2Id, slots, notes]);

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
      id,
      name: title.trim(),
      discipline,
      category,
      apparatus: ap,
      isVault: isVT,
      track,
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
      gamPhNoPommels: isGamRoutine && ap === 'PH' ? (gamPhNoPommels || undefined) : undefined,
      gamNationalExtraBonus: isGamGoldFree && ap === 'PH' && !gamPhNoPommels && (activeGamGoldLevel === 'A4' || activeGamGoldLevel === 'A5' || activeGamGoldLevel === 'A6') ? (gamNationalExtraBonus || undefined) : undefined,
      vaultGroup: isVT && !usesPairVault && !isGamGoldA1 && !isGamSilverEccellenza ? vaultGroup : undefined,
      vaultGroupName: isVT && !usesPairVault && !isGamGoldA1 && !isGamSilverEccellenza && vaultGroup ? VAULT_GROUPS.find((entry) => entry.group === vaultGroup)?.name.en : undefined,
      manualDScore: dScore,
      useManualDScore: useManualDScore || undefined,
      slots: finalSlots,
      notes: notes.trim(),
      isArchived: existing?.isArchived ?? false,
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
    ap,
    track,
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
    useManualDScore,
    dScore,
    notes,
  });

  const comp = dResult.components;
  const egLabel = discipline === 'MAG' ? t.dscore.eg : t.dscore.cr;

  const phOrHbAlias = getContextualApparatusAlias(
    ap,
    {
      discipline,
      category,
      track,
      gamGoldLevel: activeGamGoldLevel,
      gamSilverLevel: activeGamSilverLevel,
      gamSilverAgeGroup: activeGamSilverAge,
      gamPhNoPommels,
    },
    lang,
  );
  const modalEyebrow = phOrHbAlias ? `${code(ap)} · ${phOrHbAlias.name}` : `${code(ap)} · ${apparatusName(ap)}`;

  const showGamPhNoPommelsToggle =
    ap === 'PH' &&
    ((isGamGoldFree && activeGamGoldLevel === 'A5') ||
      (isGamSilverEccellenza && (activeGamSilverAge === 'A3' || (!activeGamSilverAge && category === 'ALLIEVE'))));

  const a1CompulsorySkills = useMemo(
    () => (isGamGoldA1 ? getGamA1CompulsorySlots(ap) : []),
    [isGamGoldA1, ap],
  );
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
    if (!title.trim()) {
      setTitle(`${t.gam.goldLevels.A1} ${code(ap)}`);
    }
  };

  const gamBonuses = useMemo(() => {
    if (isVT || isMT) return [];
    if (isGamGoldFree && activeGamGoldLevel) {
      return getGamGoldBonusesForApparatus(ap, activeGamGoldLevel, { phNoPommels: gamPhNoPommels });
    }
    if (isGamSilverFree) {
      return getGamSilverBonusesForApparatus(ap, activeGamSilverLevel);
    }
    return [];
  }, [isVT, isMT, isGamGoldFree, activeGamGoldLevel, isGamSilverFree, activeGamSilverLevel, ap, gamPhNoPommels]);

  const showGamNationalExtra =
    isGamGoldFree &&
    ap === 'PH' &&
    !gamPhNoPommels &&
    (activeGamGoldLevel === 'A4' || activeGamGoldLevel === 'A5' || activeGamGoldLevel === 'A6');

  const chooseElementsField = !isVT && !(isMT && isGamSilverFree) ? (
    <Field label={t.routinesTab.addSkill}>
      <button
        type="button"
        className="kh-btn pressable w-full"
        data-variant="tone"
        data-tone={ap}
        onClick={() => setSelectorOpen(true)}
      >
        <Plus size={18} /> {t.selector.chooseElements}
      </button>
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
          selectedCounts={selectedCounts}
          onAdd={addSkill}
          onRemove={(skillId) => {
            setSlots((list) => {
              const idx = list.map((entry) => entry.skillId).lastIndexOf(skillId);
              if (idx === -1) return list;
              return [...list.slice(0, idx), ...list.slice(idx + 1)];
            });
          }}
          dScoreResult={dResult}
          totalSelectedCount={slots.length}
          shownDScore={shownD}
          onCreateCustom={(typed) => openModal({ type: 'skill', apparatus: ap, name: typed, stacked: true, addToLearning: false, onSaved: addSkill })}
          stacked
          onClose={() => setSelectorOpen(false)}
        />
      )}
    </Field>
  ) : null;

  return (
    <Modal title={modalTitle} eyebrow={modalEyebrow} onClose={onClose}
      onBack={stacked ? onClose : undefined} tone={ap} wide dockId={dockId}
      unsaved={{ dirty, onSave: save, canSave: Boolean(title.trim()) }}
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="tone" data-size="lg" disabled={!title.trim()} onClick={save} title={title.trim() ? undefined : t.routinesTab.needName}>{t.common.save}</button>}>
      <div className="space-y-4">
        {existing && (isSilver || isGoldAllieve || isGamRoutine) && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="kh-tag" data-tone={ap}>
              {isEccellenza
                ? fmt(t.goldDscore.pinnedEccellenzaBadge, { level: formatSilverLevelLabel(activeSilverLevel) })
                : isSilver
                  ? fmt(t.silverDscore.pinnedBadge, { level: formatSilverLevelLabel(activeSilverLevel) })
                  : isGoldBase && activeGoldLevel
                    ? fmt(t.goldDscore.pinnedBaseBadge, { level: formatGoldLevelLabel(activeGoldLevel) })
                    : isGoldAllieve && activeGoldLevel
                      ? fmt(t.goldDscore.pinnedAvanzatoBadge, { level: formatGoldLevelLabel(activeGoldLevel) })
                      : isGamGoldAllievi && activeGamGoldLevel
                        ? fmt(t.gamDscore.pinnedGoldBadge, { level: activeGamGoldLevel })
                        : fmt(t.gamDscore.pinnedSilverBadge, { level: formatGamSilverLevelLabel(activeGamSilverLevel) })}
            </span>
            {phOrHbAlias && (
              <span className="kh-tag">{phOrHbAlias.name}</span>
            )}
          </div>
        )}

        {canChooseSilver && (
          <Field label={t.silverDscore.trackField}>
            <Segmented
              value={track}
              label={t.silverDscore.trackField}
              onChange={(nextTrack) => {
                if (nextTrack === track) return;
                setTrack(nextTrack);
                setSlots([]);
                setVaultGroup(undefined);
                setVaultSkillId(undefined);
                setSilverVault1Id(undefined);
                setSilverVault2Id(undefined);
                setGamBonusIds([]);
                setGamA1BonusEnabled(false);
                setGamPhNoPommels(false);
                setGamNationalExtraBonus(false);
                setCopyPickerOpen(false);
              }}
              options={discipline === 'MAG'
                ? [
                    { value: 'SILVER', label: `${t.silver.silverShort} (${formatGamSilverLevelLabel(activeGamSilverLevel)})` },
                    { value: 'GOLD', label: category === 'ALLIEVE' && activeGamGoldLevel ? `Gold (${activeGamGoldLevel})` : t.silver.copShort },
                  ]
                : [
                    { value: 'SILVER', label: `${isEccellenzaLevel(activeSilverLevel) ? 'Eccellenza' : t.silver.silverShort} (${formatSilverLevelLabel(activeSilverLevel)})` },
                    { value: 'GOLD', label: isGoldAllieve && activeGoldLevel ? `Gold (${formatGoldLevelLabel(activeGoldLevel)})` : t.silver.copShort },
                  ]}
            />
          </Field>
        )}

        <Field label={isVT ? t.routinesTab.vaultName : t.routinesTab.routineName}>
          <input className="kh-input" value={title} onChange={(event) => setTitle(event.target.value)}
            placeholder={isVT ? t.routinesTab.vaultNamePlaceholder : t.routinesTab.routineNamePlaceholder} maxLength={80}
            aria-label={isVT ? t.routinesTab.vaultName : t.routinesTab.routineName} autoFocus={!existing && !name} />
        </Field>

        {!existing && (
          <Field label={t.common.apparatus}>
            <div role="group" aria-label={t.common.apparatus} className="flex flex-wrap gap-1.5">
              {choices.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  className="kh-chip pressable"
                  data-tone={entry}
                  aria-pressed={entry === ap}
                  aria-label={`${code(entry)} · ${apparatusName(entry)}`}
                  title={`${code(entry)} · ${apparatusName(entry)}`}
                  onClick={() => {
                    if (entry !== ap) {
                      setAp(entry);
                      setSlots([]);
                      setVaultGroup(undefined);
                      setVaultSkillId(undefined);
                      setSilverVault1Id(undefined);
                      setSilverVault2Id(undefined);
                      setGamBonusIds([]);
                      setGamA1BonusEnabled(false);
                      setGamPhNoPommels(false);
                      setGamNationalExtraBonus(false);
                      setCopyPickerOpen(false);
                    }
                  }}
                >
                  <ApparatusIcon apparatus={entry} size={18} />
                </button>
              ))}
            </div>
          </Field>
        )}

        {isGamGoldA1 && (
          <GamA1CompulsoryCard
            apparatus={ap}
            hasLoadedAll={hasLoadedA1All}
            onLoadCompulsory={loadA1Compulsory}
            a1BonusEnabled={gamA1BonusEnabled}
            onToggleA1Bonus={setGamA1BonusEnabled}
            isVT={isVT}
          />
        )}

        {showGamPhNoPommelsToggle && (
          <div className="rounded-2xl bg-inset p-3">
            <SwitchRow
              label={t.gamDscore.phNoPommelsLabel}
              hint={
                isGamGoldFree
                  ? (lang === 'it' ? 'Penalità neutra -2,00 · 0 bonus ammessi' : '-2.00 neutral deduction · 0 bonuses allowed')
                  : (lang === 'it' ? 'Opzione A3 senza penalità' : 'A3 option with no penalty')
              }
              checked={gamPhNoPommels}
              onChange={(next) => {
                setGamPhNoPommels(next);
                if (next && isGamGoldFree) {
                  setGamBonusIds([]);
                  setGamNationalExtraBonus(false);
                }
              }}
            />
          </div>
        )}

        {!existing && chooseElementsField}

        {!existing && copyableRoutines.length > 0 && (
          <div>
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-size="sm"
              aria-expanded={copyPickerOpen}
              onClick={() => setCopyPickerOpen((v) => !v)}
            >
              <Copy size={15} /> {t.routinesTab.copyFromExisting}
            </button>
            {copyPickerOpen && (
              <div className="mt-2 space-y-1.5 rounded-2xl border border-line bg-inset p-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="kh-label !mb-0">
                    {isVT ? t.routinesTab.copyVaultPick : t.routinesTab.copyRoutinePick}
                  </span>
                  <button
                    type="button"
                    className="kh-mini-btn pressable !size-6"
                    aria-label={t.common.close}
                    onClick={() => setCopyPickerOpen(false)}
                  >
                    <X size={13} />
                  </button>
                </div>
                <div className="max-h-48 space-y-1 overflow-y-auto">
                  {copyableRoutines.map((src) => {
                    const srcD = effectiveDScore(src, allSkills, { discipline: src.discipline, category: src.category });
                    return (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => copyFromRoutine(src)}
                        className="flex w-full items-center gap-2 rounded-xl bg-card px-3 py-2 text-left transition-colors hover:bg-hover"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-ink">{src.name}</span>
                          <span className="block truncate text-xs font-semibold text-muted">
                            {src.isVault
                              ? (src.vaultGroup ? `${t.routinesTab.group} ${ROMAN[src.vaultGroup]}` : t.terms.vault)
                              : fmt(t.routinesTab.elementCount, { n: src.slots.length })}
                            {src.isArchived ? ` · ${t.status.ARCHIVED}` : ''}
                          </span>
                        </span>
                        {srcD !== undefined && (
                          <span className="kh-tag flex-none tabular-nums" data-tone={ap}>
                            D {formatScore(srcD, lang)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {isVT && isPureSilverGrid ? (
          <SilverVaultEditor
            silverLevel={activeSilverLevel}
            silverAgeGroup={activeSilverAge}
            vault1Id={silverVault1Id}
            vault2Id={silverVault2Id}
            onChangeVault1={setSilverVault1Id}
            onChangeVault2={setSilverVault2Id}
            dResult={dResult}
            shownD={shownD}
            useManualDScore={useManualDScore}
            onToggleManual={setUseManualDScore}
            manualDScore={dScore}
            onChangeManualD={setDScore}
          />
        ) : isVT && isGoldBase && activeGoldLevel ? (
          <GoldBaseVaultEditor
            goldLevel={activeGoldLevel}
            vault1Id={silverVault1Id}
            vault2Id={silverVault2Id}
            onChangeVault1={setSilverVault1Id}
            onChangeVault2={setSilverVault2Id}
            dResult={dResult}
            shownD={shownD}
            useManualDScore={useManualDScore}
            onToggleManual={setUseManualDScore}
            manualDScore={dScore}
            onChangeManualD={setDScore}
          />
        ) : isVT && isGoldAvanzato && activeGoldLevel ? (
          <GoldAvanzatoVaultEditor
            goldLevel={activeGoldLevel}
            vault1Id={silverVault1Id}
            vault2Id={silverVault2Id}
            onChangeVault1={setSilverVault1Id}
            onChangeVault2={setSilverVault2Id}
            dResult={dResult}
            shownD={shownD}
            useManualDScore={useManualDScore}
            onToggleManual={setUseManualDScore}
            manualDScore={dScore}
            onChangeManualD={setDScore}
          />
        ) : isVT && isGamGoldFree && activeGamGoldLevel && activeGamGoldLevel !== 'A1' ? (
          <GamVaultEditor
            gamGoldLevel={activeGamGoldLevel}
            vault1Id={silverVault1Id}
            vault2Id={silverVault2Id}
            onChangeVault1={setSilverVault1Id}
            onChangeVault2={setSilverVault2Id}
            dResult={dResult}
            shownD={shownD}
            useManualDScore={useManualDScore}
            onToggleManual={setUseManualDScore}
            manualDScore={dScore}
            onChangeManualD={setDScore}
          />
        ) : isVT && isGamSilverFree && activeGamSilverLevel !== 'ECCELLENZA' ? (
          <GamVaultEditor
            gamSilverLevel={activeGamSilverLevel}
            gamSilverAgeGroup={activeGamSilverAge}
            vault1Id={silverVault1Id}
            vault2Id={silverVault2Id}
            onChangeVault1={setSilverVault1Id}
            onChangeVault2={setSilverVault2Id}
            dResult={dResult}
            shownD={shownD}
            useManualDScore={useManualDScore}
            onToggleManual={setUseManualDScore}
            manualDScore={dScore}
            onChangeManualD={setDScore}
          />
        ) : isMT && isGamSilverFree && activeGamSilverLevel !== 'ECCELLENZA' ? (
          <GamMtPairEditor
            level={activeGamSilverLevel}
            ageGroup={activeGamSilverAge}
            jump1Id={silverVault1Id}
            jump2Id={silverVault2Id}
            onChangeJump1={setSilverVault1Id}
            onChangeJump2={setSilverVault2Id}
            dResult={dResult}
            shownD={shownD}
            useManualDScore={useManualDScore}
            onToggleManual={setUseManualDScore}
            manualDScore={dScore}
            onChangeManualD={setDScore}
          />
        ) : isVT && isGamGoldA1 ? (
          <GamDScoreBar
            apparatus="VT"
            dResult={dResult}
            shownD={shownD}
            useManualDScore={useManualDScore}
            isA1
          />
        ) : isVT ? (
          <>
            {(isEccellenza || isGamSilverEccellenza) && (
              isGamSilverEccellenza ? (
                <GamDScoreBar
                  apparatus="VT"
                  dResult={dResult}
                  shownD={shownD}
                  useManualDScore={useManualDScore}
                  isEccellenza
                />
              ) : (
                <EccellenzaDScoreBar
                  apparatus="VT"
                  dResult={dResult}
                  shownD={shownD}
                  useManualDScore={useManualDScore}
                />
              )
            )}
            <Field label={t.routinesTab.pickCopVault} hint={t.common.optional}>
              <button
                type="button"
                className="kh-btn pressable w-full"
                data-variant="tone"
                data-tone="VT"
                onClick={() => setSelectorOpen(true)}
              >
                <Search size={17} /> {t.routinesTab.pickCopVault}
              </button>
              {selectorOpen && (
                <ElementSelectorModal
                  mode="vault"
                  apparatus="VT"
                  silverLevel={isSilver ? activeSilverLevel : undefined}
                  gamSilverLevel={isGamSilver ? activeGamSilverLevel : undefined}
                  selectedCounts={selectedCounts}
                  onAdd={(skillId) => pickCopVault(skillId)}
                  onRemove={() => setVaultSkillId(undefined)}
                  stacked
                  onClose={() => setSelectorOpen(false)}
                />
              )}
            </Field>
            {!isGamSilverEccellenza && (
              <Field label={t.routinesTab.vaultGroup} hint={t.common.optional}>
                <div role="group" aria-label={t.routinesTab.vaultGroup} className="grid gap-1.5 sm:grid-cols-2">
                  {VAULT_GROUPS.map((entry) => (
                    <button key={entry.group} type="button" className="kh-chip pressable !justify-start !rounded-2xl !px-3" data-tone="VT" aria-pressed={vaultGroup === entry.group}
                      onClick={() => setVaultGroup(vaultGroup === entry.group ? undefined : entry.group)}>
                      <span className="w-6 flex-none text-center font-extrabold">{ROMAN[entry.group]}</span>
                      <span className="truncate">{entry.name[lang]}</span>
                    </button>
                  ))}
                </div>
              </Field>
            )}
            <Field label={t.routinesTab.dValue} hint={t.common.optional}>
              <NumField value={dScore} onChange={(val) => { setDScore(val); setVaultSkillId(undefined); }} placeholder="0.0" ariaLabel={t.routinesTab.dValue} className="max-w-40" />
            </Field>
          </>
        ) : (
          <>
            {/* Live D-Score Breakdown Bar */}
            {isGamRoutine ? (
              <GamDScoreBar
                apparatus={ap}
                dResult={dResult}
                shownD={shownD}
                useManualDScore={useManualDScore}
                isA1={isGamGoldA1}
                isEccellenza={isGamSilverEccellenza}
              />
            ) : isEccellenza ? (
              <EccellenzaDScoreBar
                apparatus={ap}
                dResult={dResult}
                shownD={shownD}
                useManualDScore={useManualDScore}
              />
            ) : isPureSilverGrid ? (
              <SilverDScoreBar
                apparatus={ap}
                dResult={dResult}
                shownD={shownD}
                useManualDScore={useManualDScore}
              />
            ) : isGoldBase ? (
              <GoldBaseDScoreBar
                apparatus={ap}
                dResult={dResult}
                shownD={shownD}
                useManualDScore={useManualDScore}
              />
            ) : isGoldAvanzato && activeGoldLevel ? (
              <GoldAvanzatoDScoreBar
                apparatus={ap}
                goldLevel={activeGoldLevel}
                dResult={dResult}
                shownD={shownD}
                useManualDScore={useManualDScore}
                l5Bonus={goldL5Bonus}
                onChangeL5Bonus={setGoldL5Bonus}
              />
            ) : (
            <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="kh-tag" data-tone={ap}>
                    {t.dscore.dv} {comp?.countedCount ?? 0}/{comp?.maxCounted ?? 8} · {formatScore(comp?.difficultyValueTotal ?? 0, lang, 2)}
                  </span>
                  <span className="kh-tag">
                    {egLabel} {formatScore(comp?.elementGroupTotal ?? 0, lang, 2)}
                  </span>
                  {comp && comp.dismountBonus > 0 && (
                    <span className="kh-tag" data-tone="OK">+{formatScore(comp.dismountBonus, lang, 2)} {t.dscore.dmt}</span>
                  )}
                  {comp && (comp.connectionTotal > 0 || comp.seriesBonusTotal > 0) && (
                    <span className="kh-tag" data-tone="PB">
                      +{formatScore(comp.connectionTotal + comp.seriesBonusTotal, lang, 2)} {t.dscore.cv}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                    {useManualDScore ? t.dscore.manualOverride : t.routinesTab.dScore}
                  </span>
                  <span className="text-lg font-extrabold tabular-nums">
                    {formatScore(shownD, lang, 2)}
                  </span>
                </div>
              </div>
              {comp && comp.elementGroups.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {comp.elementGroups.map((g) => (
                    <span
                      key={g.group}
                      data-tone={g.satisfied ? 'OK' : 'NEUTRAL'}
                      className="inline-flex items-center gap-1 rounded-full bg-tone px-2 py-0.5 text-[11px] font-extrabold text-tone-ink"
                    >
                      {g.satisfied && <Check size={11} strokeWidth={3} />}
                      {ROMAN[g.group]} {g.awarded > 0 ? formatScore(g.awarded, lang, 2) : '–'}
                    </span>
                  ))}
                </div>
              )}
              {dResult.warnings.length > 0 && (
                <ul className="space-y-1 pt-0.5">
                  {dResult.warnings.map((codeKey) => (
                    <li key={codeKey} className="flex items-start gap-1.5 text-xs font-semibold text-fail-accent">
                      <AlertTriangle size={14} className="mt-0.5 flex-none" aria-hidden="true" />
                      <span>{t.dscore.warnings[codeKey]}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            )}

            <Field label={`${t.routinesTab.elements} · ${slots.length}`}>
              {slots.length ? (
                <ol className="space-y-1">
                  {slots.map((slot, index) => {
                    const skill = resolveSkill(slot.skillId);
                    const nextSkill = index < slots.length - 1 ? resolveSkill(slots[index + 1].skillId) : undefined;
                    const dragging = dragIndex === index;
                    const line = dResult.breakdown.find((b) => b.slotId === slot.slotId);
                    const autoCV = line?.autoConnectionBonus ?? 0;
                    const effCV = line?.effectiveConnectionBonus ?? 0;
                    const showSbLink =
                      isGoldAvanzato &&
                      ap === 'SB' &&
                      index < slots.length - 1 &&
                      Boolean(skill?.goldAvanzatoMeta?.hasBonusB) &&
                      Boolean(nextSkill?.goldAvanzatoMeta?.hasBonusB) &&
                      skill?.goldAvanzatoMeta?.row !== nextSkill?.goldAvanzatoMeta?.row;
                    const showLink = (allowCvLinks && index < slots.length - 1) || showSbLink;
                    const showColJToggle =
                      isGoldAvanzato &&
                      (activeGoldLevel === 'AVANZATO_L4' || activeGoldLevel === 'AVANZATO_L5') &&
                      ap !== 'SB' &&
                      skill?.goldAvanzatoMeta?.column === 'J';
                    const overrideOpen = overrideOpenId === slot.slotId;
                    const boundCopNames = slot.boundCopSkillIds?.length
                      ? slot.boundCopSkillIds.map((id) => resolveSkill(id)).filter((s): s is NonNullable<typeof s> => Boolean(s)).map((s) => skillName(s)).join(' + ')
                      : undefined;
                    const slotAlts = skill?.silverMeta?.alternatives ?? skill?.goldBaseMeta?.alternatives ?? skill?.goldAvanzatoMeta?.alternatives;

                    return (
                      <li
                        key={slot.slotId}
                        ref={registerRow(index)}
                        {...getRowDragProps(index)}
                        className="space-y-1"
                      >
                        <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-2xl bg-inset p-1.5 transition-shadow ${dragging ? 'shadow-lg ring-2 ring-tone-border' : ''} ${line && !line.counted ? 'opacity-65' : ''}`}>
                          <span className="flex min-w-0 basis-full items-center gap-2 sm:basis-0 sm:flex-1">
                            <button
                              type="button"
                              className="kh-mini-btn cursor-grab active:cursor-grabbing text-muted"
                              aria-label={t.common.dragToReorder}
                              title={t.common.dragToReorder}
                              {...getHandleProps(index)}
                            >
                              <GripVertical size={16} />
                            </button>
                            <span className="w-5 flex-none text-center text-xs font-extrabold tabular-nums text-muted">{index + 1}</span>
                            {skill ? (
                              <SkillRowCompact
                                skill={skill}
                                symbolSize={32}
                                showSilverRow
                                extraSub={boundCopNames ? fmt(t.goldDscore.boundCopSkills, { names: boundCopNames }) : undefined}
                                displayNameOverride={
                                  slot.selectedAlternativeIndex !== undefined
                                    ? slotAlts?.[slot.selectedAlternativeIndex]
                                    : undefined
                                }
                                badgeOverride={
                                  isEccellenza && skill.difficultyLetter && isEccellenzaElementCappedAtC(activeSilverLevel, ap, skill.difficultyValue)
                                    ? `${skill.difficultyLetter} → C`
                                    : undefined
                                }
                              />
                            ) : (
                              <span className="min-w-0 flex-1 truncate text-[0.875rem] font-bold">{t.common.deletedItem}</span>
                            )}
                          </span>
                          <span className="ml-auto flex flex-none items-center gap-1">
                            <button type="button" className="kh-mini-btn pressable" onClick={() => setSlots((list) => list.filter((entry) => entry.slotId !== slot.slotId))} aria-label={t.common.remove}><X size={16} /></button>
                          </span>
                        </div>

                        {showColJToggle && (
                          <div className="flex flex-wrap items-center gap-1.5 pl-8">
                            <button
                              type="button"
                              aria-pressed={Boolean(slot.colJFaultOrFall)}
                              onClick={() => setSlots((list) => list.map((entry) => (
                                entry.slotId === slot.slotId ? { ...entry, colJFaultOrFall: !entry.colJFaultOrFall } : entry
                              )))}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold transition-colors ${
                                slot.colJFaultOrFall ? 'bg-tone text-tone-ink' : 'bg-inset text-muted hover:bg-hover'
                              }`}
                              data-tone={slot.colJFaultOrFall ? 'FAIL' : undefined}
                            >
                              {t.goldDscore.colJFault}
                            </button>
                          </div>
                        )}

                        {showLink && (
                          <div className="flex flex-wrap items-center gap-1.5 pl-8">
                            <button
                              type="button"
                              onClick={() => setSlots((list) => list.map((entry) => (
                                entry.slotId === slot.slotId ? { ...entry, connectedToNext: !entry.connectedToNext } : entry
                              )))}
                              aria-pressed={Boolean(slot.connectedToNext)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold transition-colors ${
                                slot.connectedToNext
                                  ? 'bg-tone text-tone-ink'
                                  : 'bg-inset text-muted hover:bg-hover'
                              }`}
                            >
                              {slot.connectedToNext ? <Link2 size={12} /> : <Unlink2 size={12} />}
                              {slot.connectedToNext ? t.dscore.unlinkSlots : t.dscore.linkSlots}
                            </button>
                            {allowCvLinks && (slot.connectedToNext || slot.cv !== undefined) && (
                              <>
                                {(effCV > 0 || autoCV > 0) && (
                                  <span className="kh-tag !h-5 !text-[11px] tabular-nums" data-tone="PB">
                                    +{formatScore(effCV, lang, 2)} {t.dscore.cv}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setOverrideOpenId(overrideOpen ? null : slot.slotId)}
                                  className="inline-flex items-center gap-1 rounded-full bg-inset px-2 py-0.5 text-[11px] font-bold text-muted hover:bg-hover"
                                >
                                  <SlidersHorizontal size={11} /> {t.dscore.overrideCv}
                                </button>
                                {overrideOpen && (
                                  <NumField
                                    size="sm"
                                    className="w-20 [&_input]:!min-h-7 [&_input]:!px-2 [&_input]:text-center"
                                    value={slot.cv}
                                    placeholder={formatScore(autoCV, lang, 2)}
                                    ariaLabel={`${t.routinesTab.cvManual} · ${index + 1}`}
                                    onChange={(cv) => setSlots((list) => list.map((entry) => (entry.slotId === slot.slotId ? { ...entry, cv } : entry)))}
                                  />
                                )}
                              </>
                            )}
                            {showSbLink && slot.connectedToNext && effCV > 0 && (
                              <span className="kh-tag !h-5 !text-[11px] tabular-nums" data-tone="PB">
                                +{formatScore(effCV, lang, 2)}
                              </span>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className="rounded-2xl bg-inset px-3 py-3 text-center">
                  <p className="text-[0.8125rem] font-medium text-muted">{t.routinesTab.noElements}</p>
                  <p className="mt-1 text-xs font-medium text-muted opacity-85">{t.routinesTab.emptyRoutineHint}</p>
                </div>
              )}
            </Field>

            {existing && chooseElementsField}

            {(gamBonuses.length > 0 || showGamNationalExtra) && (
              <GamBonusToggleList
                apparatus={ap}
                bonuses={gamBonuses}
                selectedIds={gamBonusIds}
                onChange={setGamBonusIds}
                showNationalExtraToggle={showGamNationalExtra}
                nationalExtraEnabled={gamNationalExtraBonus}
                onToggleNationalExtra={setGamNationalExtraBonus}
                disabled={isGamGoldFree && activeGamGoldLevel === 'A5' && ap === 'PH' && gamPhNoPommels}
              />
            )}

            <div className="space-y-3 rounded-2xl bg-inset p-3.5">
              <SwitchRow
                label={t.dscore.manualOverride}
                hint={t.dscore.manualOverrideHint}
                checked={useManualDScore}
                onChange={setUseManualDScore}
              />
              {useManualDScore && (
                <Field label={t.routinesTab.dScoreManual}>
                  <NumField value={dScore} onChange={setDScore} placeholder="0.0" ariaLabel={t.routinesTab.dScoreManual} className="max-w-40" />
                </Field>
              )}
            </div>
          </>
        )}

        <Field label={isVT ? t.common.notes : t.routinesTab.cvNotes} hint={t.common.optional}>
          <textarea className="kh-input" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)}
            placeholder={isVT ? undefined : t.routinesTab.cvNotesPlaceholder} aria-label={isVT ? t.common.notes : t.routinesTab.cvNotes} />
        </Field>
      </div>
    </Modal>
  );
}

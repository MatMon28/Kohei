import { ArrowUpRight, Check, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { isGamGoldAllieviProfile, isGamSilverProfile, isGoldAllieveProfile } from '../../context/appStorage';
import { DIFFICULTY_LETTERS, getContextualApparatusAlias, ROMAN, VAULT_GROUPS } from '../../data/apparatus';
import {
  GAM_GOLD_MAX_DIFFICULTY,
  getGamGoldBonusesForApparatus,
  getGamGoldSkillsForApparatus,
  isCopSkillAllowedForGamGold,
} from '../../data/gamGoldCatalog';
import {
  getGamSilverBonusesForApparatus,
  getGamSilverMtBonusKey,
  getGamSilverSkillsForApparatus,
  isCopSkillAllowedForGamSilver,
} from '../../data/gamSilverCatalog';
import { tierGroupMatchesLevel } from '../../data/goldAvanzatoCatalog';
import { formatGoldLevelLabel, parseGoldLevel } from '../../data/goldBaseCatalog';
import { formatSilverLevelLabel, isEccellenzaElementCappedAtC, isEccellenzaLevel, isEccellenzaVaultAllowed, parseSilverLevel } from '../../data/silverCatalog';
import type { DScoreResult } from '../../engine/dscore';
import type { Apparatus, DifficultyLetter, GamGoldLevel, GamSilverAgeGroup, GamSilverLevel, GoldLevelId, SilverBaseLevel, SilverLevelId, Skill } from '../../types';
import { cn } from '../../utils/cn';
import { fmt, formatScore, rankSkillCandidates } from '../../utils/search';
import { FilterToggleButton, SearchInput } from '../common/Controls';
import { ImageLightbox } from '../common/ImageLightbox';
import { Modal } from '../common/Modal';
import { SelectorActionBar } from '../common/SelectorActionBar';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { SkillIllustration } from '../common/SkillIllustration';
import { GamSkillCard, GamSourceControls, isGamSkillBonusMatch, type GamSelectorSource } from './GamSelectorParts';
import { GoldHybridCopModal } from './GoldHybridCopModal';
import { GoldRowGroupedList, GoldSkillCard } from './GoldSelectorParts';
import { SilverCompositionChips } from './SilverRoutineParts';
import {
  SilverBaseLevelChips,
  SilverColBFilter,
  SilverOptionPickerModal,
  SilverRowGroupedList,
  SilverSkillCard,
  SilverSourceControls,
  type SilverSelectorSource,
  type SilverTier,
} from './SilverSelectorParts';

export interface ElementSelectorModalProps {
  mode: 'routine' | 'vault' | 'skills';
  apparatus: Apparatus;
  /** Optional: allow switching apparatus inside the selector (used when opened from Skills tab dock `+`). */
  allowApparatusSwitch?: boolean;
  onChangeApparatus?: (apparatus: Apparatus) => void;
  /** Map of skillId -> currently selected count (routine: slot count; vault: 1 if selected; skills: 1 if in working collection). */
  selectedCounts: Map<string, number>;
  /** Called when adding an element (or adding another copy via the small `+` button in routine mode). */
  onAdd: (skillId: string, selectedAlternativeIndex?: number, boundCopSkillIds?: string[]) => void;
  /** Called when toggling an element off (removes 1 occurrence in routine mode; deselects in vault/skills mode). */
  onRemove: (skillId: string) => void;
  /** Routine mode only: live D-Score result from `calculateDScore()` for the sticky footer. */
  dScoreResult?: DScoreResult;
  /** Routine mode only: total elements currently in the routine. */
  totalSelectedCount?: number;
  /** Routine mode only: effective displayed D-Score (honors manual override if active). */
  shownDScore?: number;
  /** Silver routine mode only: pins the selector to this Silver level by default. */
  silverLevel?: SilverLevelId;
  /** Gold Allieve routine mode only: pins the selector to this Gold Base/Avanzato level. */
  goldLevel?: GoldLevelId;
  /** GAM Gold Allievi level when opened for MAG Gold A1–A6. */
  gamGoldLevel?: GamGoldLevel;
  /** GAM Silver level when opened for MAG Silver LA–LC / Eccellenza. */
  gamSilverLevel?: GamSilverLevel;
  /** GAM Silver age group (for MT bonus highlighting & PH CSM availability). */
  gamSilverAgeGroup?: GamSilverAgeGroup;
  /** Whether PH uses Cavallo senza maniglie (CSM). */
  gamPhNoPommels?: boolean;
  /** Optional: show `+ Create custom` button inside the selector. */
  onCreateCustom?: (typedName: string) => void;
  stacked?: boolean;
  dockId?: string;
  onClose: () => void;
}

/**
 * Shared visual Element Selector modal with skill illustrations, shorthand symbols,
 * group/difficulty filters, and multi-select / single-select action bars.
 */
export function ElementSelectorModal({
  mode,
  apparatus,
  allowApparatusSwitch,
  onChangeApparatus,
  selectedCounts,
  onAdd,
  onRemove,
  dScoreResult,
  totalSelectedCount,
  shownDScore,
  silverLevel,
  goldLevel,
  gamGoldLevel,
  gamSilverLevel,
  gamSilverAgeGroup,
  gamPhNoPommels,
  onCreateCustom,
  stacked,
  dockId,
  onClose,
}: ElementSelectorModalProps) {
  const { state, t, lang, code, apparatusName, apparatusList, allSkills, skillName, openModal } = useApp();
  const [query, setQuery] = useState('');
  const [lightboxSkill, setLightboxSkill] = useState<Skill | null>(null);
  const [pendingAltSkill, setPendingAltSkill] = useState<Skill | null>(null);
  const [pendingHybridSkill, setPendingHybridSkill] = useState<Skill | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const isGamGoldRoutine = mode === 'routine' && Boolean(gamGoldLevel);
  const isGamSilverRoutine = (mode === 'routine' || mode === 'vault') && Boolean(gamSilverLevel);
  const isGamGoldSkills = mode === 'skills' && isGamGoldAllieviProfile(state.profile);
  const isGamSilverSkills = mode === 'skills' && isGamSilverProfile(state.profile);
  const hasGamGoldContext = isGamGoldRoutine || isGamGoldSkills;
  const hasGamSilverContext = !hasGamGoldContext && (isGamSilverRoutine || isGamSilverSkills);
  const hasGamContext = hasGamGoldContext || hasGamSilverContext;

  const activeGamGoldLevel = gamGoldLevel ?? (isGamGoldSkills ? state.profile?.gamGoldLevel : undefined);
  const activeGamSilverLevel = gamSilverLevel ?? (isGamSilverSkills ? state.profile?.gamSilverLevel : undefined);
  const activeGamSilverAge = gamSilverAgeGroup ?? state.profile?.gamSilverAgeGroup;
  const activeGamPhNoPommels = gamPhNoPommels ?? false;

  const showGamA1 = hasGamGoldContext && activeGamGoldLevel === 'A1';
  const showGamPrep =
    hasGamContext &&
    !showGamA1 &&
    activeGamGoldLevel !== 'A6' &&
    !(hasGamSilverContext && activeGamSilverLevel === 'ECCELLENZA' && apparatus === 'VT');
  const showGamCop =
    hasGamContext &&
    !showGamA1 &&
    !(hasGamSilverContext && activeGamSilverLevel === 'LA') &&
    !(hasGamSilverContext && (activeGamSilverLevel === 'LB' || activeGamSilverLevel === 'LC') && (apparatus === 'PH' || apparatus === 'MT')) &&
    !(hasGamSilverContext && apparatus === 'VT' && activeGamSilverLevel !== 'ECCELLENZA');
  const defaultGamSource: GamSelectorSource = showGamA1 ? 'A1' : showGamPrep ? 'PREP' : showGamCop ? 'COP' : 'CUSTOM';
  const [gamSource, setGamSource] = useState<GamSelectorSource>(defaultGamSource);
  const [gamBonusOnly, setGamBonusOnly] = useState(false);
  const [gamHideAboveMax, setGamHideAboveMax] = useState(true);
  const effectiveGamSource: GamSelectorSource =
    (gamSource === 'A1' && !showGamA1) ||
    (gamSource === 'PREP' && !showGamPrep) ||
    (gamSource === 'COP' && !showGamCop)
      ? defaultGamSource
      : gamSource;

  const gamMaxDiffLetter: DifficultyLetter | undefined = hasGamGoldContext && activeGamGoldLevel && activeGamGoldLevel !== 'A1'
    ? GAM_GOLD_MAX_DIFFICULTY[activeGamGoldLevel]
    : hasGamSilverContext && activeGamSilverLevel === 'LB'
      ? 'A'
      : hasGamSilverContext && activeGamSilverLevel === 'LC'
        ? 'B'
        : hasGamSilverContext && activeGamSilverLevel === 'ECCELLENZA'
          ? 'C'
          : undefined;

  const gamActiveBonuses = useMemo(() => {
    if (hasGamGoldContext && activeGamGoldLevel) {
      return getGamGoldBonusesForApparatus(apparatus, activeGamGoldLevel, { phNoPommels: activeGamPhNoPommels });
    }
    if (hasGamSilverContext && activeGamSilverLevel) {
      return getGamSilverBonusesForApparatus(apparatus, activeGamSilverLevel);
    }
    return [];
  }, [hasGamGoldContext, activeGamGoldLevel, hasGamSilverContext, activeGamSilverLevel, apparatus, activeGamPhNoPommels]);

  const gamHighlightKeys = useMemo(() => {
    if (hasGamGoldContext && activeGamGoldLevel) return [activeGamGoldLevel];
    if (hasGamSilverContext && activeGamSilverLevel) {
      return apparatus === 'MT'
        ? [getGamSilverMtBonusKey(activeGamSilverLevel, activeGamSilverAge)]
        : [activeGamSilverLevel];
    }
    return [];
  }, [hasGamGoldContext, activeGamGoldLevel, hasGamSilverContext, activeGamSilverLevel, activeGamSilverAge, apparatus]);

  const isSilverRoutine = mode === 'routine' && Boolean(silverLevel) && !isEccellenzaLevel(silverLevel);
  const eccLevel: SilverLevelId | undefined = isEccellenzaLevel(silverLevel)
    ? silverLevel
    : (mode === 'skills' && state.profile?.track === 'SILVER' && isEccellenzaLevel(state.profile?.silverLevel) ? state.profile.silverLevel : undefined);
  const isGoldRoutine = mode === 'routine' && Boolean(goldLevel);
  const canBrowseSilverInSkills = mode === 'skills' && state.profile?.discipline === 'WAG' && !isGoldAllieveProfile(state.profile);
  const isGoldAllieveSkills = mode === 'skills' && isGoldAllieveProfile(state.profile);
  const hasGoldContext = !hasGamContext && (isGoldRoutine || isGoldAllieveSkills);
  const hasSilverContext = !hasGamContext && !hasGoldContext && (isSilverRoutine || canBrowseSilverInSkills);

  const activeGoldLevelId = goldLevel ?? (isGoldAllieveSkills ? state.profile?.goldLevel : undefined);
  const parsedGold = useMemo(() => (activeGoldLevelId ? parseGoldLevel(activeGoldLevelId) : null), [activeGoldLevelId]);
  const [goldSource, setGoldSource] = useState<'PINNED' | 'COP' | 'CUSTOM'>('PINNED');

  const rawPinnedSilverId: SilverLevelId | undefined = isSilverRoutine
    ? silverLevel
    : (canBrowseSilverInSkills && state.profile?.track === 'SILVER' && !isEccellenzaLevel(state.profile?.silverLevel)
        ? state.profile?.silverLevel
        : undefined);
  const parsedPinnedSilver = useMemo(
    () => (rawPinnedSilverId ? parseSilverLevel(rawPinnedSilverId) : null),
    [rawPinnedSilverId],
  );
  const pinnedSilverLabel = rawPinnedSilverId ? formatSilverLevelLabel(rawPinnedSilverId) : undefined;
  const defaultSource: SilverSelectorSource = parsedPinnedSilver ? 'PINNED' : 'COP';

  const [silverSource, setSilverSource] = useState<SilverSelectorSource>(defaultSource);
  const [otherBaseLevel, setOtherBaseLevel] = useState<SilverBaseLevel>(() =>
    parsedPinnedSilver && parsedPinnedSilver.baseLevel !== 'LE' ? parsedPinnedSilver.baseLevel : 'LA',
  );
  const [otherTier, setOtherTier] = useState<SilverTier>(() => parsedPinnedSilver?.tier ?? 'BASE');
  const [colBOnly, setColBOnly] = useState(false);

  const showingPureSilverList = hasSilverContext && (silverSource === 'PINNED' || silverSource === 'OTHER_SILVER');
  const showingPureGoldList = hasGoldContext && goldSource === 'PINNED' && Boolean(parsedGold);
  const showingRowGrouped = showingPureSilverList || showingPureGoldList;
  const activeSilverLevel = silverSource === 'PINNED' && parsedPinnedSilver
    ? parsedPinnedSilver
    : { baseLevel: otherBaseLevel, tier: otherTier };
  const isAvanzatoView = showingPureSilverList && activeSilverLevel.tier === 'AVANZATO';

  const apparatusSkills = useMemo(() => {
    const byApparatus = allSkills.filter((skill) => skill.apparatus === apparatus);

    if (hasGamContext) {
      if (effectiveGamSource === 'A1' && activeGamGoldLevel === 'A1') {
        return getGamGoldSkillsForApparatus(apparatus, 'A1');
      }
      if (effectiveGamSource === 'PREP') {
        if (hasGamGoldContext && activeGamGoldLevel) {
          return getGamGoldSkillsForApparatus(apparatus, activeGamGoldLevel, { phNoPommels: activeGamPhNoPommels });
        }
        if (hasGamSilverContext && activeGamSilverLevel) {
          return getGamSilverSkillsForApparatus(apparatus, activeGamSilverLevel, {
            ageGroup: activeGamSilverAge,
            phNoPommels: activeGamPhNoPommels,
          });
        }
        return [];
      }
      if (effectiveGamSource === 'CUSTOM') {
        return byApparatus.filter((s) => s.source === 'CUSTOM');
      }
      const cop = byApparatus.filter((s) => s.source === 'COP_2025_2028');
      if (!gamHideAboveMax) return cop;
      if (hasGamGoldContext && activeGamGoldLevel) {
        return cop.filter((s) => isCopSkillAllowedForGamGold(s, activeGamGoldLevel));
      }
      if (hasGamSilverContext && activeGamSilverLevel) {
        return cop.filter((s) => isCopSkillAllowedForGamSilver(s, activeGamSilverLevel));
      }
      return cop;
    }

    if (hasGoldContext) {
      if (goldSource === 'PINNED' && parsedGold) {
        if (parsedGold.program === 'BASE') {
          return byApparatus.filter((s) => s.source === 'FGI_GOLD_BASE_2026' && s.goldBaseMeta?.level === parsedGold.level);
        }
        return byApparatus.filter(
          (s) => s.source === 'FGI_GOLD_AVANZATO_2026' && s.goldAvanzatoMeta && tierGroupMatchesLevel(s.goldAvanzatoMeta.tierGroup, apparatus, parsedGold.level),
        );
      }
      if (goldSource === 'CUSTOM') return byApparatus.filter((s) => s.source === 'CUSTOM');
      return byApparatus.filter((s) => s.source === 'COP_2025_2028');
    }

    if (hasSilverContext) {
      if (silverSource === 'PINNED' && parsedPinnedSilver) {
        return byApparatus.filter((s) =>
          s.source === 'FGI_SILVER_2026' &&
          s.silverMeta?.baseLevel === parsedPinnedSilver.baseLevel &&
          (parsedPinnedSilver.tier === 'AVANZATO' ? (!colBOnly || s.silverMeta.column === 'B') : s.silverMeta.column === 'A'),
        );
      }
      if (silverSource === 'OTHER_SILVER') {
        return byApparatus.filter((s) =>
          s.source === 'FGI_SILVER_2026' &&
          s.silverMeta?.baseLevel === otherBaseLevel &&
          (otherTier === 'AVANZATO' ? (!colBOnly || s.silverMeta.column === 'B') : s.silverMeta.column === 'A'),
        );
      }
      if (silverSource === 'CUSTOM') {
        return byApparatus.filter((s) => s.source === 'CUSTOM');
      }
      return byApparatus.filter((s) => s.source === 'COP_2025_2028');
    }

    const filtered = byApparatus.filter(
      (s) =>
        s.source !== 'FGI_SILVER_2026' &&
        s.source !== 'FGI_GOLD_BASE_2026' &&
        s.source !== 'FGI_GOLD_AVANZATO_2026' &&
        s.source !== 'FGI_GAM_GOLD_2026' &&
        s.source !== 'FGI_GAM_SILVER_2026',
    );
    return mode === 'vault' && eccLevel ? filtered.filter((s) => isEccellenzaVaultAllowed(s, eccLevel)) : filtered;
  }, [allSkills, apparatus, hasGamContext, hasGamGoldContext, hasGamSilverContext, effectiveGamSource, activeGamGoldLevel, activeGamSilverLevel, activeGamSilverAge, activeGamPhNoPommels, gamHideAboveMax, hasGoldContext, goldSource, parsedGold, hasSilverContext, silverSource, parsedPinnedSilver, otherBaseLevel, otherTier, colBOnly, mode, eccLevel]);

  const isVT = apparatus === 'VT';

  const groupOptions = useMemo(() => {
    if (isVT) return eccLevel && !eccLevel.endsWith('_AVANZATO') ? [1] : [1, 2, 3, 4, 5];
    const hasGroup5 = apparatusSkills.some((s) => s.elementGroup === 5);
    return hasGroup5 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4];
  }, [isVT, apparatusSkills, eccLevel]);

  const letterOptions = useMemo(() => {
    if (isVT) return [] as DifficultyLetter[];
    const present = new Set<DifficultyLetter>();
    for (const s of apparatusSkills) {
      if (s.difficultyLetter) present.add(s.difficultyLetter);
    }
    return DIFFICULTY_LETTERS.filter((letter) => present.has(letter));
  }, [isVT, apparatusSkills]);

  const [selectedGroups, setSelectedGroups] = useState<Set<number>>(() => new Set());
  const [selectedLetters, setSelectedLetters] = useState<Set<DifficultyLetter>>(() => new Set());
  const [seenApparatus, setSeenApparatus] = useState(apparatus);
  if (seenApparatus !== apparatus) {
    setSeenApparatus(apparatus);
    setSelectedGroups(new Set());
    setSelectedLetters(new Set());
  }

  const bodyRootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const mainSearchInputRef = useRef<HTMLInputElement>(null);
  const stickySearchInputRef = useRef<HTMLInputElement>(null);
  const savedScrollTopRef = useRef<number | null>(null);
  const searchConfirmedRef = useRef<boolean>(false);
  const programmaticUntilRef = useRef<number>(0);
  const lastScrollTopRef = useRef<number>(0);
  const upAccumRef = useRef<number>(0);
  const downAccumRef = useRef<number>(0);
  const queryRef = useRef<string>(query);
  useEffect(() => { queryRef.current = query; }, [query]);

  const [stickyVisible, setStickyVisible] = useState(false);

  const getScroller = () => bodyRootRef.current?.closest<HTMLElement>('[data-dialog-scroll]') ?? null;

  useEffect(() => {
    const scroller = getScroller();
    if (!scroller) return;
    lastScrollTopRef.current = scroller.scrollTop;

    const onScroll = () => {
      const st = scroller.scrollTop;
      const now = performance.now();
      if (now < programmaticUntilRef.current) {
        lastScrollTopRef.current = st;
        return;
      }

      const delta = st - lastScrollTopRef.current;
      lastScrollTopRef.current = st;
      if (Math.abs(delta) < 0.5) return;

      if (queryRef.current.trim().length > 0) {
        searchConfirmedRef.current = true;
      }

      const headerEl = headerRef.current;
      const headerOutOfView = headerEl
        ? headerEl.getBoundingClientRect().bottom <= scroller.getBoundingClientRect().top + 4
        : false;

      if (!headerOutOfView) {
        upAccumRef.current = 0;
        downAccumRef.current = 0;
        setStickyVisible(false);
        return;
      }

      if (delta < 0) {
        upAccumRef.current += -delta;
        downAccumRef.current = 0;
        if (upAccumRef.current >= 10) setStickyVisible(true);
      } else {
        downAccumRef.current += delta;
        upAccumRef.current = 0;
        if (downAccumRef.current >= 8) setStickyVisible(false);
      }
    };

    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, []);

  const confirmSearch = () => {
    searchConfirmedRef.current = true;
  };

  const handleQueryChange = (next: string, fromSticky = false) => {
    if (query.length === 0 && next.length > 0) {
      const scroller = getScroller();
      if (scroller) {
        savedScrollTopRef.current = scroller.scrollTop;
        searchConfirmedRef.current = false;
        if (scroller.scrollTop > 0) {
          programmaticUntilRef.current = performance.now() + 100;
          scroller.scrollTop = 0;
          lastScrollTopRef.current = 0;
        }
      }
      setStickyVisible(false);
      upAccumRef.current = 0;
      downAccumRef.current = 0;
      if (fromSticky) {
        requestAnimationFrame(() => {
          const input = mainSearchInputRef.current;
          if (input) {
            input.focus({ preventScroll: true });
            const len = input.value.length;
            input.setSelectionRange(len, len);
          }
        });
      }
    }
    setQuery(next);
  };

  const handleClearQuery = () => {
    setQuery('');
    const scroller = getScroller();
    if (!searchConfirmedRef.current && savedScrollTopRef.current !== null && scroller) {
      const restoreTo = savedScrollTopRef.current;
      savedScrollTopRef.current = null;
      programmaticUntilRef.current = performance.now() + 100;
      scroller.scrollTop = restoreTo;
      lastScrollTopRef.current = restoreTo;
    } else {
      savedScrollTopRef.current = null;
    }
  };

  const hasActiveFilters = selectedGroups.size > 0 || selectedLetters.size > 0 || (hasGamContext && gamBonusOnly);
  const isNonDefaultFilter =
    (hasGamContext && (effectiveGamSource !== defaultGamSource || !gamHideAboveMax || gamBonusOnly)) ||
    (hasGoldContext && goldSource !== 'PINNED') ||
    (hasSilverContext && silverSource !== defaultSource) ||
    (isAvanzatoView && colBOnly) ||
    hasActiveFilters;

  const activeFilterTag = hasGamContext
    ? (hasGamGoldContext && activeGamGoldLevel
        ? fmt(t.gamDscore.pinnedGoldBadge, { level: activeGamGoldLevel })
        : hasGamSilverContext && activeGamSilverLevel
          ? fmt(t.gamDscore.pinnedSilverBadge, { level: activeGamSilverLevel === 'ECCELLENZA' ? t.gam.silverLevels.ECCELLENZA : activeGamSilverLevel })
          : undefined)
    : showingPureGoldList && activeGoldLevelId
    ? formatGoldLevelLabel(activeGoldLevelId)
    : hasGoldContext && goldSource === 'COP'
      ? t.selector.silverSourceCop
      : hasGoldContext && goldSource === 'CUSTOM'
        ? t.selector.silverSourceCustom
        : showingPureSilverList
          ? `${activeSilverLevel.baseLevel} ${activeSilverLevel.tier === 'AVANZATO' ? t.silver.tierAvanzato : t.silver.tierBase}${
              isAvanzatoView && colBOnly ? ` · ${t.selector.silverColBOnly}` : ''
            }`
          : hasSilverContext && silverSource === 'COP'
            ? t.selector.silverSourceCop
            : hasSilverContext && silverSource === 'CUSTOM'
              ? t.selector.silverSourceCustom
              : undefined;

  const toggleGroup = (g: number) => {
    confirmSearch();
    setSelectedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });
  };

  const toggleLetter = (letter: DifficultyLetter) => {
    confirmSearch();
    setSelectedLetters((prev) => {
      const next = new Set(prev);
      if (next.has(letter)) next.delete(letter);
      else next.add(letter);
      return next;
    });
  };

  const resetFilters = () => {
    confirmSearch();
    setGamSource(defaultGamSource);
    setGamBonusOnly(false);
    setGamHideAboveMax(true);
    setGoldSource('PINNED');
    setSilverSource(defaultSource);
    setColBOnly(false);
    setSelectedGroups(new Set());
    setSelectedLetters(new Set());
  };

  const handleAdd = (skillId: string) => {
    confirmSearch();
    const skill = apparatusSkills.find((s) => s.id === skillId) ?? allSkills.find((s) => s.id === skillId);
    if (mode === 'routine' && skill?.goldAvanzatoMeta?.copRequirements?.length) {
      setPendingHybridSkill(skill);
      return;
    }
    const alts = skill?.silverMeta?.alternatives ?? skill?.goldBaseMeta?.alternatives ?? skill?.goldAvanzatoMeta?.alternatives;
    if (skill && (mode === 'routine' || mode === 'skills') && alts && alts.length > 1) {
      setPendingAltSkill(skill);
      return;
    }
    onAdd(skillId);
  };

  const handleRemove = (skillId: string) => {
    confirmSearch();
    onRemove(skillId);
  };

  const openDetail = (skillId: string, count: number) => {
    confirmSearch();
    openModal({
      type: 'skillDetail',
      skillId,
      stacked: true,
      selectorMode: mode,
      selectedCount: count,
      onAddFromSelector: handleAdd,
      onRemoveFromSelector: handleRemove,
    });
  };

  const filteredSkills = useMemo(() => {
    const byFacet = apparatusSkills.filter((skill) => {
      if (hasGamContext && gamBonusOnly && !isGamSkillBonusMatch(skill, gamActiveBonuses, gamHighlightKeys)) {
        return false;
      }
      const gOk = selectedGroups.size === 0 ? true : (skill.elementGroup !== undefined && selectedGroups.has(skill.elementGroup));
      if (!gOk) return false;
      if (!isVT && selectedLetters.size > 0) {
        const lOk = skill.difficultyLetter !== undefined && selectedLetters.has(skill.difficultyLetter);
        if (!lOk) return false;
      }
      return true;
    });

    const typed = query.trim();
    if (!typed) return byFacet;

    const candidates = byFacet.map((skill) => ({
      id: skill.id,
      label: skillName(skill),
      alt: [skill.nameEn, skill.nameIt, skill.silverMeta?.expandedIt, skill.goldBaseMeta?.expandedIt, skill.goldAvanzatoMeta?.expandedIt, skill.gamMeta?.expandedIt].filter(Boolean).join(' '),
      codeNumber: skill.codeNumber,
      eponym: skill.eponym,
      difficultyValue: skill.difficultyValue,
      isPersonal: (selectedCounts.get(skill.id) ?? 0) > 0 || skill.source === 'CUSTOM',
      recency: skill.createdAt ?? '',
      skill,
    }));

    return rankSkillCandidates(typed, candidates, { limit: 500 }).map((c) => c.skill);
  }, [apparatusSkills, hasGamContext, gamBonusOnly, gamActiveBonuses, gamHighlightKeys, selectedGroups, selectedLetters, isVT, query, skillName, selectedCounts]);

  const [visibleCount, setVisibleCount] = useState(30);
  const [seenFilter, setSeenFilter] = useState({ apparatus, query, selectedGroups, selectedLetters });
  if (seenFilter.apparatus !== apparatus || seenFilter.query !== query || seenFilter.selectedGroups !== selectedGroups || seenFilter.selectedLetters !== selectedLetters) {
    setSeenFilter({ apparatus, query, selectedGroups, selectedLetters });
    setVisibleCount(30);
  }
  const sentinelRef = useRef<HTMLDivElement>(null);
  const hasMore = visibleCount < filteredSkills.length;
  useEffect(() => {
    const el = sentinelRef.current;
    if (!hasMore || !el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setVisibleCount((c) => Math.min(filteredSkills.length, c + 30));
    }, { rootMargin: '400px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, filteredSkills.length]);

  const title =
    mode === 'routine'
      ? t.selector.chooseElements
      : mode === 'vault'
        ? t.selector.chooseVault
        : t.selector.chooseSkills;

  let selectedVaultSkill: Skill | undefined;
  if (mode === 'vault') {
    for (const [id, count] of selectedCounts.entries()) {
      if (count > 0) {
        selectedVaultSkill = apparatusSkills.find((s) => s.id === id);
        break;
      }
    }
  }

  const footer = (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        {mode === 'routine' ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs">
              <span className="font-bold text-muted tabular-nums">
                {totalSelectedCount === 1
                  ? t.selector.oneElementInRoutine
                  : fmt(t.selector.elementsInRoutine, { n: totalSelectedCount ?? 0 })}
              </span>
              <span className="font-extrabold text-sm tabular-nums text-ink">
                D {formatScore(shownDScore, lang, 2)}
              </span>
            </div>
            {dScoreResult?.silverComposition ? (
              <SilverCompositionChips composition={dScoreResult.silverComposition} apparatus={apparatus} compact />
            ) : dScoreResult?.fgiMeta && (dScoreResult.fgiMeta.program === 'GAM_GOLD_A1' || dScoreResult.fgiMeta.program === 'GAM_GOLD_FREE' || dScoreResult.fgiMeta.program === 'GAM_SILVER_FREE' || dScoreResult.fgiMeta.program === 'GAM_SILVER_ECCELLENZA') ? (
              <div className="flex flex-wrap items-center gap-1">
                <span className="kh-tag !h-5 !px-2 !text-[10px] tabular-nums" data-tone={apparatus}>
                  {t.gamDscore.veLabel} {formatScore(dScoreResult.fgiMeta.gamVeTotal ?? 0, lang, 2)}
                </span>
                {(dScoreResult.fgiMeta.gamBonusTotal ?? 0) > 0 && (
                  <span className="kh-tag !h-5 !px-2 !text-[10px] tabular-nums" data-tone="OK">
                    +{formatScore(dScoreResult.fgiMeta.gamBonusTotal!, lang, 2)} {t.gamDscore.bonusTotalLabel}
                  </span>
                )}
                {dScoreResult.fgiMeta.program === 'GAM_SILVER_ECCELLENZA' && (
                  <span className="kh-tag !h-5 !px-2 !text-[10px] tabular-nums">
                    {t.dscore.eg} {formatScore(dScoreResult.fgiMeta.ecTotal ?? 0, lang, 2)}
                  </span>
                )}
              </div>
            ) : dScoreResult?.fgiMeta && dScoreResult.fgiMeta.program !== 'ECCELLENZA' ? (
              <div className="flex flex-wrap items-center gap-1">
                {dScoreResult.fgiMeta.mandatoryRows?.map((mr) => (
                  <span key={mr.row} data-tone={mr.satisfied ? 'OK' : 'NEUTRAL'} className="inline-flex items-center gap-0.5 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink tabular-nums">
                    {mr.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    {fmt(t.goldDscore.mandatoryRow, { n: mr.row })}
                  </span>
                ))}
                {dScoreResult.fgiMeta.ecRows?.map((ec) => (
                  <span key={ec.row} data-tone={ec.satisfied ? 'OK' : 'NEUTRAL'} className="inline-flex items-center gap-0.5 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink tabular-nums">
                    {ec.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    {fmt(t.goldDscore.ecRow, { n: ec.row })}
                  </span>
                ))}
              </div>
            ) : dScoreResult?.components ? (
              <div className="flex flex-wrap items-center gap-1">
                {dScoreResult.components.elementGroups.map((g) => (
                  <span
                    key={g.group}
                    data-tone={g.satisfied ? 'OK' : 'NEUTRAL'}
                    className="inline-flex items-center gap-0.5 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink tabular-nums"
                  >
                    {g.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    {ROMAN[g.group]}
                  </span>
                ))}
              </div>
            ) : null}
          </>
        ) : mode === 'vault' ? (
          <div className="break-words whitespace-normal leading-snug text-xs font-bold text-muted tabular-nums">
            {selectedVaultSkill
              ? `${skillName(selectedVaultSkill)}${selectedVaultSkill.difficultyValue !== undefined ? ` · D ${formatScore(selectedVaultSkill.difficultyValue, lang, 2)}` : ''}`
              : t.common.none}
          </div>
        ) : (
          <div className="text-xs font-bold text-muted tabular-nums">
            {fmt(t.skillsTab.count, { n: selectedCounts.size })}
          </div>
        )}
      </div>
      <button
        type="button"
        className="kh-btn pressable flex-none"
        data-variant="tone"
        data-tone={apparatus}
        onClick={onClose}
      >
        <Check size={18} strokeWidth={2.8} /> {t.common.done}
      </button>
    </div>
  );

  const modalAlias = getContextualApparatusAlias(
    apparatus,
    hasGamContext
      ? {
          discipline: 'MAG',
          category: state.profile?.category,
          track: hasGamSilverContext ? 'SILVER' : 'GOLD',
          gamGoldLevel: activeGamGoldLevel,
          gamSilverLevel: activeGamSilverLevel,
          gamSilverAgeGroup: activeGamSilverAge,
          gamPhNoPommels: activeGamPhNoPommels,
        }
      : state.profile,
    lang,
  );
  const modalEyebrow = modalAlias ? `${code(apparatus)} · ${modalAlias.name}` : `${code(apparatus)} · ${apparatusName(apparatus)}`;

  return (
    <Modal
      wide
      tone={apparatus}
      onBack={stacked ? onClose : undefined}
      dockId={dockId}
      eyebrow={modalEyebrow}
      title={title}
      footer={footer}
      onClose={onClose}
    >
      <div ref={bodyRootRef} className="space-y-3" data-no-swipe>
        {/* Scroll-up sticky quick-filter bar (zero layout height when hidden) */}
        <div className="sticky -top-[1.125rem] sm:-top-[1.375rem] z-20 -mx-[1.125rem] sm:-mx-6 h-0 overflow-visible">
          <div
            aria-hidden={!stickyVisible}
            inert={!stickyVisible || undefined}
            style={{ backgroundColor: 'var(--bg-card-solid)' }}
            className={cn(
              'space-y-1.5 border-b border-line px-[1.125rem] py-2 shadow-md sm:px-6 transition-all duration-200 motion-reduce:transition-none',
              stickyVisible ? 'translate-y-0 opacity-100 pointer-events-auto' : '-translate-y-3 opacity-0 pointer-events-none',
            )}
          >
            <SearchInput
              inputRef={stickySearchInputRef}
              size="sm"
              value={query}
              onChange={(v) => handleQueryChange(v, true)}
              onClear={handleClearQuery}
              clearLabel={t.common.close}
              onKeyDown={(e) => { if (e.key === 'Enter') confirmSearch(); }}
              placeholder={t.selector.searchElements}
              ariaLabel={t.selector.searchElements}
              tabIndex={stickyVisible ? undefined : -1}
            />
            {!showingRowGrouped && (
            <div className="flex flex-wrap items-center gap-1">
              {groupOptions.map((g) => (
                <button
                  key={g}
                  type="button"
                  className="kh-chip pressable !min-h-7 !px-2 !text-[11px]"
                  data-tone={apparatus}
                  aria-pressed={selectedGroups.has(g)}
                  onClick={() => toggleGroup(g)}
                  tabIndex={stickyVisible ? undefined : -1}
                >
                  {ROMAN[g]}
                </button>
              ))}
              {hasActiveFilters && (
                <button
                  type="button"
                  className="kh-chip pressable !min-h-7 !px-2 !text-[11px]"
                  onClick={resetFilters}
                  tabIndex={stickyVisible ? undefined : -1}
                >
                  <RotateCcw size={11} /> {t.selector.resetFilters}
                </button>
              )}
            </div>
            )}
            {!showingRowGrouped && !isVT && letterOptions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {letterOptions.map((letter) => (
                  <button
                    key={letter}
                    type="button"
                    className="kh-chip pressable !min-h-7 !px-2 !text-[11px] tabular-nums"
                    data-tone={apparatus}
                    aria-pressed={selectedLetters.has(letter)}
                    onClick={() => toggleLetter(letter)}
                    tabIndex={stickyVisible ? undefined : -1}
                  >
                    {letter}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div ref={headerRef} className="space-y-3">
          {allowApparatusSwitch && onChangeApparatus && (
            <div role="group" aria-label={t.common.apparatus} className="flex flex-wrap gap-1.5">
              {apparatusList.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  className="kh-chip pressable"
                  data-tone={entry}
                  aria-pressed={entry === apparatus}
                  onClick={() => { confirmSearch(); onChangeApparatus(entry); }}
                >
                  {code(entry)}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <SearchInput
                inputRef={mainSearchInputRef}
                value={query}
                onChange={(v) => handleQueryChange(v, false)}
                onClear={handleClearQuery}
                clearLabel={t.common.close}
                onKeyDown={(e) => { if (e.key === 'Enter') confirmSearch(); }}
                placeholder={t.selector.searchElements}
                ariaLabel={t.selector.searchElements}
              />
            </div>
            {(hasSilverContext || hasGoldContext || hasGamContext) && (
              <FilterToggleButton
                open={filtersOpen}
                onToggle={() => setFiltersOpen((v) => !v)}
                label={t.common.filters}
              />
            )}
          </div>

          {hasGamContext && (
            <GamSourceControls
              apparatus={apparatus}
              source={effectiveGamSource}
              onChangeSource={(src) => {
                confirmSearch();
                setGamSource(src);
                setSelectedGroups(new Set());
                setSelectedLetters(new Set());
              }}
              bonusOnly={gamBonusOnly}
              onToggleBonusOnly={(next) => { confirmSearch(); setGamBonusOnly(next); }}
              showA1={showGamA1}
              showPrep={showGamPrep}
              showCop={showGamCop}
              maxDifficultyLabel={gamMaxDiffLetter ? fmt(t.gamDscore.maxDifficultyLabel, { letter: gamMaxDiffLetter }) : undefined}
              hideAboveMax={gamHideAboveMax}
              onToggleHideAboveMax={(next) => { confirmSearch(); setGamHideAboveMax(next); }}
            />
          )}

          {(activeFilterTag || isNonDefaultFilter || onCreateCustom) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeFilterTag && (
                <span className="kh-tag !h-7 !px-2.5 !text-xs font-extrabold" data-tone={apparatus}>
                  {activeFilterTag}
                </span>
              )}
              {isNonDefaultFilter && (
                <button
                  type="button"
                  className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                  onClick={resetFilters}
                >
                  <RotateCcw size={12} /> {t.selector.resetFilters}
                </button>
              )}
              {onCreateCustom && (
                <button
                  type="button"
                  className="kh-btn pressable ml-auto"
                  data-size="sm"
                  onClick={() => { confirmSearch(); onCreateCustom(query.trim()); }}
                >
                  <Plus size={14} strokeWidth={2.8} />
                  {query.trim() ? `${t.common.add} "${query.trim()}"` : t.selector.createCustom}
                </button>
              )}
            </div>
          )}

          {(!(hasSilverContext || hasGoldContext || hasGamContext) || filtersOpen) && (
            <div className={(hasSilverContext || hasGoldContext || hasGamContext) ? 'space-y-3 rounded-[var(--inner-radius)] border border-line bg-inset p-3' : 'space-y-2.5'}>
              {hasGoldContext && activeGoldLevelId && (
                <div role="group" aria-label={t.silverDscore.trackField} className="flex flex-wrap gap-1.5">
                  {([
                    ['PINNED', fmt(t.selector.goldSourceProfile, { level: formatGoldLevelLabel(activeGoldLevelId) })],
                    ['COP', t.selector.silverSourceCop],
                    ['CUSTOM', t.selector.silverSourceCustom],
                  ] as const).map(([src, label]) => (
                    <button
                      key={src}
                      type="button"
                      className="kh-chip pressable !min-h-8 !px-2.5 !text-xs font-extrabold"
                      data-tone={apparatus}
                      aria-pressed={goldSource === src}
                      onClick={() => { confirmSearch(); setGoldSource(src); setSelectedGroups(new Set()); setSelectedLetters(new Set()); }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {hasSilverContext && (
                <SilverSourceControls
                  apparatus={apparatus}
                  pinnedSilverLabel={pinnedSilverLabel}
                  source={silverSource}
                  onChangeSource={(src) => {
                    confirmSearch();
                    setSilverSource(src);
                    setColBOnly(false);
                    setSelectedGroups(new Set());
                    setSelectedLetters(new Set());
                  }}
                />
              )}

              {hasSilverContext && silverSource === 'OTHER_SILVER' && (
                <SilverBaseLevelChips
                  apparatus={apparatus}
                  baseLevel={otherBaseLevel}
                  tier={otherTier}
                  onSelectBase={(lvl) => { confirmSearch(); setOtherBaseLevel(lvl); }}
                  onSelectTier={(tier) => {
                    confirmSearch();
                    setOtherTier(tier);
                    if (tier !== 'AVANZATO') setColBOnly(false);
                  }}
                />
              )}

              {isAvanzatoView && (
                <SilverColBFilter
                  apparatus={apparatus}
                  colBOnly={colBOnly}
                  onChange={(next) => { confirmSearch(); setColBOnly(next); }}
                />
              )}

              {!showingRowGrouped && (!hasSilverContext || silverSource === 'COP') && (!hasGoldContext || goldSource === 'COP') && (
                <>
                  <div>
                    <div className="kh-label">{isVT ? t.routinesTab.vaultGroup : t.selector.groupFilter}</div>
                    <div
                      role="group"
                      aria-label={isVT ? t.routinesTab.vaultGroup : t.selector.groupFilter}
                      className="flex flex-wrap gap-1.5"
                    >
                      {groupOptions.map((g) => {
                        const pressed = selectedGroups.has(g);
                        const titleText = isVT
                          ? VAULT_GROUPS.find((vg) => vg.group === g)?.name[lang]
                          : fmt(t.selector.groupLabel, { g: ROMAN[g] });
                        return (
                          <button
                            key={g}
                            type="button"
                            className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                            data-tone={apparatus}
                            aria-pressed={pressed}
                            title={titleText}
                            onClick={() => toggleGroup(g)}
                          >
                            {ROMAN[g]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {!isVT && letterOptions.length > 0 && (
                    <div>
                      <div className="kh-label">{t.selector.difficultyFilter}</div>
                      <div role="group" aria-label={t.selector.difficultyFilter} className="flex flex-wrap gap-1.5">
                        {letterOptions.map((letter) => (
                          <button
                            key={letter}
                            type="button"
                            className="kh-chip pressable !min-h-8 !px-2.5 !text-xs tabular-nums"
                            data-tone={apparatus}
                            aria-pressed={selectedLetters.has(letter)}
                            onClick={() => toggleLetter(letter)}
                          >
                            {letter}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {filteredSkills.length === 0 ? (
          <div className="rounded-[var(--inner-radius)] bg-inset px-4 py-6 text-center text-sm font-semibold text-muted">
            {t.common.noMatches}
          </div>
        ) : showingPureGoldList ? (
          <GoldRowGroupedList
            skills={filteredSkills}
            apparatus={apparatus}
            mode={mode}
            selectedCounts={selectedCounts}
            onOpenDetail={openDetail}
            onAdd={handleAdd}
            onRemove={handleRemove}
          />
        ) : showingPureSilverList ? (
          <SilverRowGroupedList
            skills={filteredSkills}
            apparatus={apparatus}
            mode={mode}
            selectedCounts={selectedCounts}
            onOpenDetail={openDetail}
            onAdd={handleAdd}
            onRemove={handleRemove}
          />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filteredSkills.slice(0, visibleCount).map((skill) => {
              const count = selectedCounts.get(skill.id) ?? 0;
              if (skill.source === 'FGI_GOLD_BASE_2026' || skill.source === 'FGI_GOLD_AVANZATO_2026') {
                return (
                  <GoldSkillCard
                    key={skill.id}
                    skill={skill}
                    apparatus={apparatus}
                    mode={mode}
                    count={count}
                    onOpenDetail={openDetail}
                    onAdd={handleAdd}
                    onRemove={handleRemove}
                  />
                );
              }
              if (skill.source === 'FGI_GAM_GOLD_2026' || skill.source === 'FGI_GAM_SILVER_2026') {
                return (
                  <GamSkillCard
                    key={skill.id}
                    skill={skill}
                    apparatus={apparatus}
                    mode={mode}
                    count={count}
                    isBonus={isGamSkillBonusMatch(skill, gamActiveBonuses, gamHighlightKeys)}
                    onOpenDetail={openDetail}
                    onAdd={handleAdd}
                    onRemove={handleRemove}
                  />
                );
              }
              if (skill.source === 'FGI_SILVER_2026') {
                return (
                  <SilverSkillCard
                    key={skill.id}
                    skill={skill}
                    apparatus={apparatus}
                    mode={mode}
                    count={count}
                    onOpenDetail={openDetail}
                    onAdd={handleAdd}
                    onRemove={handleRemove}
                  />
                );
              }
              const name = skillName(skill);
              const showEponym = Boolean(skill.eponym && skill.eponym !== name);
              const dvBadge = isVT
                ? (skill.difficultyValue !== undefined ? `D ${formatScore(skill.difficultyValue, lang, 2)}` : '')
                : (skill.difficultyLetter && isEccellenzaElementCappedAtC(eccLevel, apparatus, skill.difficultyValue)
                    ? `${skill.difficultyLetter} → C`
                    : (skill.difficultyLetter ?? ''));

              return (
                <div
                  key={skill.id}
                  data-tone={apparatus}
                  className={`flex flex-col overflow-hidden rounded-[var(--inner-radius)] border-2 bg-card transition-colors ${
                    count > 0 ? 'border-tone-border' : 'border-line'
                  }`}
                >
                  <div
                    className="flex flex-1 cursor-pointer flex-col gap-2.5 p-3"
                    onClick={() => openDetail(skill.id, count)}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        className="flex-none rounded-xl transition-transform active:scale-95"
                        aria-label={t.selector.zoomIllustration}
                        onClick={(e) => {
                          e.stopPropagation();
                          confirmSearch();
                          setLightboxSkill(skill);
                        }}
                      >
                        <SkillIllustration skill={skill} className="size-20" fallbackSize={64} />
                      </button>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-bold tabular-nums text-muted">
                            {skill.codeNumber ?? (skill.source === 'CUSTOM' ? t.selector.custom : '')}
                          </span>
                          {dvBadge && (
                            <span
                              className={isVT ? 'flex-none font-extrabold tabular-nums text-ink' : 'kh-tag flex-none !text-sm !font-black tabular-nums'}
                              data-tone={isVT ? undefined : apparatus}
                            >
                              {dvBadge}
                            </span>
                          )}
                        </div>

                        <div className="flex items-start gap-2">
                          <ShorthandSymbol skill={skill} size={28} className="mt-0.5 !rounded-lg" />
                          <div className="min-w-0 flex-1">
                            {showEponym && (
                              <div className="text-[0.875rem] font-extrabold leading-snug break-words whitespace-normal text-ink">
                                {skill.eponym}
                              </div>
                            )}
                            <div className="text-[0.8125rem] font-semibold leading-snug break-words whitespace-normal text-ink">
                              {name}
                            </div>
                          </div>
                        </div>

                        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                          <span className="text-[0.75rem] font-bold text-muted">
                            {skill.elementGroup ? fmt(t.selector.groupLabel, { g: ROMAN[skill.elementGroup] }) : ''}
                          </span>
                          <button
                            type="button"
                            className="kh-mini-btn pressable !size-7"
                            aria-label={t.selector.viewDetails}
                            title={t.selector.viewDetails}
                            onClick={(e) => {
                              e.stopPropagation();
                              openDetail(skill.id, count);
                            }}
                          >
                            <ArrowUpRight size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <SelectorActionBar
                    mode={mode}
                    count={count}
                    onAdd={() => handleAdd(skill.id)}
                    onRemove={() => handleRemove(skill.id)}
                  />
                </div>
              );
            })}
          </div>
        )}
        {hasMore && <div ref={sentinelRef} aria-hidden="true" />}
      </div>
      <ImageLightbox
        skill={lightboxSkill}
        mode={mode}
        selectedCount={lightboxSkill ? (selectedCounts.get(lightboxSkill.id) ?? 0) : 0}
        onAdd={handleAdd}
        onRemove={handleRemove}
        onClose={() => setLightboxSkill(null)}
      />
      {pendingAltSkill && (
        <SilverOptionPickerModal
          skill={pendingAltSkill}
          onSelect={(idx) => {
            const id = pendingAltSkill.id;
            setPendingAltSkill(null);
            onAdd(id, idx);
          }}
          onClose={() => setPendingAltSkill(null)}
        />
      )}
      {pendingHybridSkill && (
        <GoldHybridCopModal
          skill={pendingHybridSkill}
          onComplete={(boundIds) => {
            const id = pendingHybridSkill.id;
            setPendingHybridSkill(null);
            onAdd(id, undefined, boundIds);
          }}
          onClose={() => setPendingHybridSkill(null)}
        />
      )}
    </Modal>
  );
}

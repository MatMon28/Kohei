import { Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { DIFFICULTY_LETTERS } from '../../data/apparatus';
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
import { buildGoldLevelId, formatGoldLevelLabel } from '../../data/goldBaseCatalog';
import { isEccellenzaVaultAllowed } from '../../data/silverCatalog';
import type { DScoreResult } from '../../engine/dscore';
import type {
  Apparatus,
  DifficultyLetter,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldAvanzatoLevel,
  GoldLevelId,
  GoldProgram,
  SilverBaseLevel,
  SilverLevelId,
  Skill,
} from '../../types';
import { fmt, rankSkillCandidates } from '../../utils/search';
import { useInfiniteSlice } from '../../utils/useInfiniteSlice';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, SearchInput } from '../common/Controls';
import { ImageLightbox } from '../common/ImageLightbox';
import { Modal } from '../common/Modal';
import { EmptyHint } from '../common/Tile';
import {
  CopSkillCard,
  ElementSelectorCopFacets,
  ElementSelectorFilters,
  ElementSelectorFooter,
  ElementSelectorStickyBar,
  resolveElementSelectorDefaults,
  type ElementCatalog,
} from './ElementSelectorParts';
import { GamSkillCard, isGamSkillBonusMatch } from './GamSelectorParts';
import { GoldHybridCopModal } from './GoldHybridCopModal';
import { GoldRowGroupedList, GoldSkillCard } from './GoldSelectorParts';
import {
  SilverOptionPickerModal,
  SilverRowGroupedList,
  SilverSkillCard,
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
  const { state, t, code, apparatusName, apparatusList, allSkills, skillName, openModal } = useApp();
  const [query, setQuery] = useState('');
  const [lightboxSkill, setLightboxSkill] = useState<Skill | null>(null);
  const [pendingAltSkill, setPendingAltSkill] = useState<Skill | null>(null);
  const [pendingHybridSkill, setPendingHybridSkill] = useState<Skill | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [personalOnly, setPersonalOnly] = useState(false);

  const activeGamSilverAge = gamSilverAgeGroup ?? state?.profile?.gamSilverAgeGroup;
  const activeGamPhNoPommels = gamPhNoPommels ?? false;
  const {
    isCopOnly,
    discipline,
    eccLevel,
    defaultCatalog,
    defaultSilverBase,
    defaultSilverTier,
    defaultGoldProgram,
    defaultGoldLevel,
    defaultGamSilverLevel,
    defaultGamGoldLevel,
  } = resolveElementSelectorDefaults({
    mode,
    profile: state?.profile,
    silverLevel,
    goldLevel,
    gamGoldLevel,
    gamSilverLevel,
  });

  const [catalog, setCatalog] = useState<ElementCatalog>(defaultCatalog);
  const [selectedSilverBase, setSelectedSilverBase] = useState<SilverBaseLevel>(defaultSilverBase);
  const [selectedSilverTier, setSelectedSilverTier] = useState<SilverTier>(defaultSilverTier);
  const [colBOnly, setColBOnly] = useState(false);
  const [selectedGoldProgram, setSelectedGoldProgram] = useState<GoldProgram>(defaultGoldProgram);
  const [selectedGoldLevel, setSelectedGoldLevel] = useState<GoldAvanzatoLevel>(defaultGoldLevel);
  const [selectedGamSilverLevel, setSelectedGamSilverLevel] = useState<GamSilverLevel>(defaultGamSilverLevel);
  const [selectedGamGoldLevel, setSelectedGamGoldLevel] = useState<GamGoldLevel>(defaultGamGoldLevel);
  const [gamBonusOnly, setGamBonusOnly] = useState(false);
  const [gamHideAboveMax, setGamHideAboveMax] = useState(true);

  const effectiveCatalog: ElementCatalog = isCopOnly ? 'COP' : catalog;
  const isCopStyleView =
    effectiveCatalog === 'COP' ||
    (discipline === 'MAG' && effectiveCatalog === 'SILVER' && selectedGamSilverLevel === 'ECCELLENZA') ||
    (discipline === 'MAG' && effectiveCatalog === 'GOLD' && selectedGamGoldLevel === 'A6');
  const showCopFacetFilters = !personalOnly && isCopStyleView;

  const gamActiveBonuses = useMemo(() => {
    if (discipline !== 'MAG' || isCopOnly) return [];
    if (effectiveCatalog === 'GOLD') {
      return getGamGoldBonusesForApparatus(apparatus, selectedGamGoldLevel, { phNoPommels: activeGamPhNoPommels });
    }
    if (effectiveCatalog === 'SILVER') {
      return getGamSilverBonusesForApparatus(apparatus, selectedGamSilverLevel);
    }
    return [];
  }, [discipline, isCopOnly, effectiveCatalog, apparatus, selectedGamGoldLevel, activeGamPhNoPommels, selectedGamSilverLevel]);

  const gamHighlightKeys = useMemo(() => {
    if (discipline !== 'MAG' || isCopOnly) return [];
    if (effectiveCatalog === 'GOLD') return [selectedGamGoldLevel];
    if (effectiveCatalog === 'SILVER') {
      return apparatus === 'MT'
        ? [getGamSilverMtBonusKey(selectedGamSilverLevel, activeGamSilverAge)]
        : [selectedGamSilverLevel];
    }
    return [];
  }, [discipline, isCopOnly, effectiveCatalog, selectedGamGoldLevel, apparatus, selectedGamSilverLevel, activeGamSilverAge]);

  const gamMaxDiffLetter: DifficultyLetter | undefined =
    discipline === 'MAG' && !isCopOnly
      ? effectiveCatalog === 'GOLD' && selectedGamGoldLevel !== 'A1'
        ? GAM_GOLD_MAX_DIFFICULTY[selectedGamGoldLevel]
        : effectiveCatalog === 'SILVER'
          ? (selectedGamSilverLevel === 'LB'
              ? 'A'
              : selectedGamSilverLevel === 'LC'
                ? 'B'
                : selectedGamSilverLevel === 'ECCELLENZA'
                  ? 'C'
                  : undefined)
          : undefined
      : undefined;

  const showingPureSilverList = !personalOnly && discipline === 'WAG' && effectiveCatalog === 'SILVER';
  const showingPureGoldList = !personalOnly && discipline === 'WAG' && effectiveCatalog === 'GOLD';

  const apparatusSkills = useMemo(() => {
    const byApparatus = allSkills.filter((skill) => skill.apparatus === apparatus);

    if (personalOnly) {
      return byApparatus.filter((s) => s.source === 'CUSTOM');
    }

    if (effectiveCatalog === 'SILVER') {
      if (discipline === 'WAG') {
        return byApparatus.filter((s) =>
          s.source === 'FGI_SILVER_2026' &&
          s.silverMeta?.baseLevel === selectedSilverBase &&
          (selectedSilverTier === 'AVANZATO' ? (!colBOnly || s.silverMeta.column === 'B') : s.silverMeta.column === 'A'),
        );
      }
      if (selectedGamSilverLevel === 'ECCELLENZA') {
        const cop = byApparatus.filter((s) => s.source === 'COP_2025_2028');
        return gamHideAboveMax
          ? cop.filter((s) => isCopSkillAllowedForGamSilver(s, 'ECCELLENZA'))
          : cop;
      }
      return getGamSilverSkillsForApparatus(apparatus, selectedGamSilverLevel, {
        ageGroup: activeGamSilverAge,
        phNoPommels: activeGamPhNoPommels,
      });
    }

    if (effectiveCatalog === 'GOLD') {
      if (discipline === 'WAG') {
        if (selectedGoldProgram === 'BASE') {
          return byApparatus.filter(
            (s) => s.source === 'FGI_GOLD_BASE_2026' && s.goldBaseMeta?.level === selectedGoldLevel,
          );
        }
        return byApparatus.filter(
          (s) =>
            s.source === 'FGI_GOLD_AVANZATO_2026' &&
            s.goldAvanzatoMeta &&
            tierGroupMatchesLevel(s.goldAvanzatoMeta.tierGroup, apparatus, selectedGoldLevel),
        );
      }
      if (selectedGamGoldLevel === 'A6') {
        const cop = byApparatus.filter((s) => s.source === 'COP_2025_2028');
        return gamHideAboveMax
          ? cop.filter((s) => isCopSkillAllowedForGamGold(s, 'A6'))
          : cop;
      }
      return getGamGoldSkillsForApparatus(apparatus, selectedGamGoldLevel, {
        phNoPommels: activeGamPhNoPommels,
      });
    }

    const cop = byApparatus.filter((s) => s.source === 'COP_2025_2028');
    return mode === 'vault' && eccLevel ? cop.filter((s) => isEccellenzaVaultAllowed(s, eccLevel)) : cop;
  }, [
    allSkills,
    apparatus,
    personalOnly,
    effectiveCatalog,
    discipline,
    selectedSilverBase,
    selectedSilverTier,
    colBOnly,
    selectedGamSilverLevel,
    gamHideAboveMax,
    activeGamSilverAge,
    activeGamPhNoPommels,
    selectedGoldProgram,
    selectedGoldLevel,
    selectedGamGoldLevel,
    mode,
    eccLevel,
  ]);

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

  const hasCopFacetFilters = showCopFacetFilters && (selectedGroups.size > 0 || selectedLetters.size > 0);
  const isNonDefaultFilter =
    personalOnly ||
    hasCopFacetFilters ||
    (!isCopOnly && effectiveCatalog !== defaultCatalog) ||
    (!isCopOnly && discipline === 'WAG' && effectiveCatalog === 'SILVER' && (
      selectedSilverBase !== defaultSilverBase ||
      selectedSilverTier !== defaultSilverTier ||
      (selectedSilverTier === 'AVANZATO' && colBOnly)
    )) ||
    (!isCopOnly && discipline === 'WAG' && effectiveCatalog === 'GOLD' && (
      selectedGoldProgram !== defaultGoldProgram ||
      selectedGoldLevel !== defaultGoldLevel
    )) ||
    (!isCopOnly && discipline === 'MAG' && effectiveCatalog === 'SILVER' && selectedGamSilverLevel !== defaultGamSilverLevel) ||
    (!isCopOnly && discipline === 'MAG' && effectiveCatalog === 'GOLD' && selectedGamGoldLevel !== defaultGamGoldLevel) ||
    (!isCopOnly && !personalOnly && discipline === 'MAG' && gamActiveBonuses.length > 0 && gamBonusOnly) ||
    (!isCopOnly && !personalOnly && discipline === 'MAG' && isCopStyleView && Boolean(gamMaxDiffLetter) && !gamHideAboveMax);

  const activeFilterTag =
    effectiveCatalog === 'COP'
      ? t.selector.silverSourceCop
      : discipline === 'WAG'
        ? (effectiveCatalog === 'SILVER'
            ? `${selectedSilverBase} ${selectedSilverTier === 'AVANZATO' ? t.silver.tierAvanzato : t.silver.tierBase}${
                selectedSilverTier === 'AVANZATO' && colBOnly ? ` · ${t.selector.silverColBOnly}` : ''
              }`
            : formatGoldLevelLabel(buildGoldLevelId(selectedGoldProgram, selectedGoldLevel)))
        : effectiveCatalog === 'SILVER'
          ? fmt(t.gamDscore.pinnedSilverBadge, { level: t.gam.silverLevels[selectedGamSilverLevel] })
          : fmt(t.gamDscore.pinnedGoldBadge, { level: t.gam.goldLevels[selectedGamGoldLevel] });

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
    setPersonalOnly(false);
    setCatalog(defaultCatalog);
    setSelectedSilverBase(defaultSilverBase);
    setSelectedSilverTier(defaultSilverTier);
    setColBOnly(false);
    setSelectedGoldProgram(defaultGoldProgram);
    setSelectedGoldLevel(defaultGoldLevel);
    setSelectedGamSilverLevel(defaultGamSilverLevel);
    setSelectedGamGoldLevel(defaultGamGoldLevel);
    setGamBonusOnly(false);
    setGamHideAboveMax(true);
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
      if (discipline === 'MAG' && !isCopOnly && !personalOnly && gamActiveBonuses.length > 0 && gamBonusOnly && !isGamSkillBonusMatch(skill, gamActiveBonuses, gamHighlightKeys)) {
        return false;
      }
      if (!showCopFacetFilters) return true;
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
  }, [apparatusSkills, discipline, isCopOnly, personalOnly, gamActiveBonuses, gamBonusOnly, gamHighlightKeys, showCopFacetFilters, selectedGroups, selectedLetters, isVT, query, skillName, selectedCounts]);

  const sliceKey = [
    apparatus,
    query,
    personalOnly ? '1' : '0',
    effectiveCatalog,
    selectedSilverBase,
    selectedSilverTier,
    colBOnly ? '1' : '0',
    selectedGoldProgram,
    selectedGoldLevel,
    selectedGamSilverLevel,
    selectedGamGoldLevel,
    gamBonusOnly ? '1' : '0',
    gamHideAboveMax ? '1' : '0',
    [...selectedGroups].sort((a, b) => a - b).join(','),
    [...selectedLetters].sort().join(','),
  ].join('|');
  const { visibleItems: visibleSkills, hasMore, sentinelRef } = useInfiniteSlice(filteredSkills, sliceKey, 30);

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
        selectedVaultSkill = apparatusSkills.find((s) => s.id === id) ?? allSkills.find((s) => s.id === id);
        break;
      }
    }
  }

  const footer = (
    <ElementSelectorFooter
      mode={mode}
      apparatus={apparatus}
      totalSelectedCount={totalSelectedCount}
      shownDScore={shownDScore}
      dScoreResult={dScoreResult}
      selectedVaultSkill={selectedVaultSkill}
      selectedSkillsCount={selectedCounts.size}
      onClose={onClose}
    />
  );

  const modalEyebrow = `${code(apparatus)} · ${apparatusName(apparatus)}`;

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
        <ElementSelectorStickyBar
          stickyVisible={stickyVisible}
          inputRef={stickySearchInputRef}
          query={query}
          onQueryChange={(v) => handleQueryChange(v, true)}
          onClearQuery={handleClearQuery}
          onConfirmSearch={confirmSearch}
          showCopFacetFilters={showCopFacetFilters}
          isVT={isVT}
          apparatus={apparatus}
          groupOptions={groupOptions}
          letterOptions={letterOptions}
          selectedGroups={selectedGroups}
          selectedLetters={selectedLetters}
          hasCopFacetFilters={hasCopFacetFilters}
          onToggleGroup={toggleGroup}
          onToggleLetter={toggleLetter}
          onResetFilters={resetFilters}
        />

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
                clearLabel={t.common.clear}
                onKeyDown={(e) => { if (e.key === 'Enter') confirmSearch(); }}
                placeholder={t.selector.searchElements}
                ariaLabel={t.selector.searchElements}
              />
            </div>
            {isNonDefaultFilter && (
              <button
                type="button"
                className="kh-icon-btn pressable flex-none border border-line bg-card"
                onClick={resetFilters}
                aria-label={t.selector.resetFilters}
                title={t.selector.resetFilters}
              >
                <RotateCcw size={16} />
              </button>
            )}
            {!isCopOnly && (
              <FilterToggleButton
                open={filtersOpen}
                onToggle={() => setFiltersOpen((v) => !v)}
                label={t.common.filters}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!personalOnly && activeFilterTag && (
              <span className="kh-tag !h-7 !px-2.5 !text-xs font-extrabold" data-tone={apparatus}>
                {activeFilterTag}
              </span>
            )}
            <button
              type="button"
              className="kh-chip pressable !min-h-7 !px-2.5 !text-xs font-extrabold"
              data-tone={apparatus}
              aria-pressed={personalOnly}
              onClick={() => { confirmSearch(); setPersonalOnly((v) => !v); }}
            >
              {t.selector.personalToggle}
            </button>
            {discipline === 'MAG' && !isCopOnly && !personalOnly && gamActiveBonuses.length > 0 && (
              <button
                type="button"
                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs font-extrabold"
                data-tone={apparatus}
                aria-pressed={gamBonusOnly}
                onClick={() => { confirmSearch(); setGamBonusOnly((v) => !v); }}
              >
                ★ {t.selector.gamBonusOnly}
              </button>
            )}
            {discipline === 'MAG' && !isCopOnly && !personalOnly && isCopStyleView && gamMaxDiffLetter && (
              <button
                type="button"
                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs font-bold"
                data-tone={apparatus}
                aria-pressed={gamHideAboveMax}
                onClick={() => { confirmSearch(); setGamHideAboveMax((v) => !v); }}
              >
                {fmt(t.gamDscore.maxDifficultyLabel, { letter: gamMaxDiffLetter })}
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
                {query.trim() ? fmt(t.common.createNamed, { name: query.trim() }) : t.selector.createCustom}
              </button>
            )}
          </div>

          {!isCopOnly && (
            <Collapse open={filtersOpen}>
              <div className="rounded-[var(--inner-radius)] border border-line bg-inset p-3">
                <ElementSelectorFilters
                  discipline={discipline}
                  apparatus={apparatus}
                  catalog={effectiveCatalog}
                  onChangeCatalog={(next) => {
                    confirmSearch();
                    setCatalog(next);
                    setPersonalOnly(false);
                    setGamBonusOnly(false);
                    setSelectedGroups(new Set());
                    setSelectedLetters(new Set());
                  }}
                  silverBase={selectedSilverBase}
                  silverTier={selectedSilverTier}
                  colBOnly={colBOnly}
                  onChangeSilverBase={(lvl) => { confirmSearch(); setSelectedSilverBase(lvl); }}
                  onChangeSilverTier={(tier) => {
                    confirmSearch();
                    setSelectedSilverTier(tier);
                    if (tier !== 'AVANZATO') setColBOnly(false);
                  }}
                  onChangeColBOnly={(next) => { confirmSearch(); setColBOnly(next); }}
                  goldProgram={selectedGoldProgram}
                  goldLevel={selectedGoldLevel}
                  onChangeGoldProgram={(prog) => {
                    confirmSearch();
                    setSelectedGoldProgram(prog);
                    if (prog === 'BASE' && (selectedGoldLevel === 'L1' || selectedGoldLevel === 'L2')) {
                      setSelectedGoldLevel('L3');
                    }
                  }}
                  onChangeGoldLevel={(lvl) => { confirmSearch(); setSelectedGoldLevel(lvl); }}
                  gamSilverLevel={selectedGamSilverLevel}
                  gamGoldLevel={selectedGamGoldLevel}
                  onChangeGamSilverLevel={(lvl) => {
                    confirmSearch();
                    setSelectedGamSilverLevel(lvl);
                    setGamBonusOnly(false);
                    setSelectedGroups(new Set());
                    setSelectedLetters(new Set());
                  }}
                  onChangeGamGoldLevel={(lvl) => {
                    confirmSearch();
                    setSelectedGamGoldLevel(lvl);
                    setGamBonusOnly(false);
                    setSelectedGroups(new Set());
                    setSelectedLetters(new Set());
                  }}
                />
              </div>
            </Collapse>
          )}

          {showCopFacetFilters && (
            <ElementSelectorCopFacets
              apparatus={apparatus}
              isVT={isVT}
              groupOptions={groupOptions}
              letterOptions={letterOptions}
              selectedGroups={selectedGroups}
              selectedLetters={selectedLetters}
              onToggleGroup={toggleGroup}
              onToggleLetter={toggleLetter}
            />
          )}
        </div>

        {filteredSkills.length === 0 ? (
          <EmptyHint variant="inset">{t.common.noMatches}</EmptyHint>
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
            {visibleSkills.map((skill) => {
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
              return (
                <CopSkillCard
                  key={skill.id}
                  skill={skill}
                  apparatus={apparatus}
                  mode={mode}
                  count={count}
                  eccLevel={effectiveCatalog === 'COP' ? eccLevel : undefined}
                  onConfirmSearch={confirmSearch}
                  onLightbox={setLightboxSkill}
                  onOpenDetail={openDetail}
                  onAdd={handleAdd}
                  onRemove={handleRemove}
                />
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

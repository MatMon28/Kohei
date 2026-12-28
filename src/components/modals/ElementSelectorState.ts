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
} from '../../types';
import { fmt, rankSkillCandidates } from '../../utils/search';
import { useInfiniteSlice } from '../../utils/useInfiniteSlice';
import {
  resolveElementSelectorDefaults,
  type ElementCatalog,
} from './ElementSelectorParts';
import { isGamSkillBonusMatch } from './GamSelectorParts';
import type { SilverTier } from './SilverSelectorParts';

function useStickySearchScroll(query: string, setQuery: (next: string) => void) {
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

  return {
    bodyRootRef,
    headerRef,
    mainSearchInputRef,
    stickySearchInputRef,
    stickyVisible,
    confirmSearch,
    handleQueryChange,
    handleClearQuery,
  };
}

/**
 * Manages catalog filters, search ranking, infinite slicing, and sticky-header scroll
 * behavior for ElementSelectorModal.
 */
export function useElementSelectorState({
  mode,
  apparatus,
  silverLevel,
  goldLevel,
  gamGoldLevel,
  gamSilverLevel,
  gamSilverAgeGroup,
  gamPhNoPommels,
}: {
  mode: 'routine' | 'vault' | 'skills';
  apparatus: Apparatus;
  silverLevel?: SilverLevelId;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
  gamPhNoPommels?: boolean;
}) {
  const { state, t, allSkills, skillName } = useApp();
  const [query, setQuery] = useState('');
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

  const defaultSyncKey = [
    defaultCatalog,
    defaultSilverBase,
    defaultSilverTier,
    defaultGoldProgram,
    defaultGoldLevel,
    defaultGamSilverLevel,
    defaultGamGoldLevel,
  ].join('|');
  const [seenDefaultsKey, setSeenDefaultsKey] = useState(defaultSyncKey);
  if (seenDefaultsKey !== defaultSyncKey) {
    setSeenDefaultsKey(defaultSyncKey);
    setCatalog(defaultCatalog);
    setSelectedSilverBase(defaultSilverBase);
    setSelectedSilverTier(defaultSilverTier);
    setColBOnly(false);
    setSelectedGoldProgram(defaultGoldProgram);
    setSelectedGoldLevel(defaultGoldLevel);
    setSelectedGamSilverLevel(defaultGamSilverLevel);
    setSelectedGamGoldLevel(defaultGamGoldLevel);
    setGamBonusOnly(false);
    setSelectedGroups(new Set());
    setSelectedLetters(new Set());
  }

  const scroll = useStickySearchScroll(query, setQuery);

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
    scroll.confirmSearch();
    setSelectedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });
  };

  const toggleLetter = (letter: DifficultyLetter) => {
    scroll.confirmSearch();
    setSelectedLetters((prev) => {
      const next = new Set(prev);
      if (next.has(letter)) next.delete(letter);
      else next.add(letter);
      return next;
    });
  };

  const resetFilters = () => {
    scroll.confirmSearch();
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
      isPersonal: skill.source === 'CUSTOM',
      recency: skill.createdAt ?? '',
      skill,
    }));

    return rankSkillCandidates(typed, candidates, { limit: 500 }).map((c) => c.skill);
  }, [apparatusSkills, discipline, isCopOnly, personalOnly, gamActiveBonuses, gamBonusOnly, gamHighlightKeys, showCopFacetFilters, selectedGroups, selectedLetters, isVT, query, skillName]);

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

  return {
    ...scroll,
    query,
    personalOnly,
    setPersonalOnly,
    isCopOnly,
    discipline,
    eccLevel,
    effectiveCatalog,
    isCopStyleView,
    showCopFacetFilters,
    gamActiveBonuses,
    gamHighlightKeys,
    gamMaxDiffLetter,
    showingPureSilverList,
    showingPureGoldList,
    apparatusSkills,
    isVT,
    groupOptions,
    letterOptions,
    selectedGroups,
    selectedLetters,
    hasCopFacetFilters,
    isNonDefaultFilter,
    activeFilterTag,
    selectedSilverBase,
    setSelectedSilverBase,
    selectedSilverTier,
    setSelectedSilverTier,
    colBOnly,
    setColBOnly,
    selectedGoldProgram,
    setSelectedGoldProgram,
    selectedGoldLevel,
    setSelectedGoldLevel,
    selectedGamSilverLevel,
    setSelectedGamSilverLevel,
    selectedGamGoldLevel,
    setSelectedGamGoldLevel,
    gamBonusOnly,
    setGamBonusOnly,
    gamHideAboveMax,
    setGamHideAboveMax,
    setCatalog,
    setSelectedGroups,
    setSelectedLetters,
    toggleGroup,
    toggleLetter,
    resetFilters,
    filteredSkills,
    visibleSkills,
    hasMore,
    sentinelRef,
  };
}

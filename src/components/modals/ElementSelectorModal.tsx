import { ArrowUpRight, Check, Plus, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { DIFFICULTY_LETTERS, ROMAN, VAULT_GROUPS } from '../../data/apparatus';
import type { DScoreResult } from '../../engine/dscore';
import type { Apparatus, DifficultyLetter, Skill } from '../../types';
import { cn } from '../../utils/cn';
import { fmt, formatScore, rankSkillCandidates } from '../../utils/search';
import { ImageLightbox } from '../common/ImageLightbox';
import { Modal } from '../common/Modal';
import { SelectorActionBar } from '../common/SelectorActionBar';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { SkillIllustration } from '../common/SkillIllustration';

export interface ElementSelectorModalProps {
  mode: 'routine' | 'vault' | 'skills';
  apparatus: Apparatus;
  /** Optional: allow switching apparatus inside the selector (used when opened from Skills tab dock `+`). */
  allowApparatusSwitch?: boolean;
  onChangeApparatus?: (apparatus: Apparatus) => void;
  /** Map of skillId -> currently selected count (routine: slot count; vault: 1 if selected; skills: 1 if in working collection). */
  selectedCounts: Map<string, number>;
  /** Called when adding an element (or adding another copy via the small `+` button in routine mode). */
  onAdd: (skillId: string) => void;
  /** Called when toggling an element off (removes 1 occurrence in routine mode; deselects in vault/skills mode). */
  onRemove: (skillId: string) => void;
  /** Routine mode only: live D-Score result from `calculateDScore()` for the sticky footer. */
  dScoreResult?: DScoreResult;
  /** Routine mode only: total elements currently in the routine. */
  totalSelectedCount?: number;
  /** Routine mode only: effective displayed D-Score (honors manual override if active). */
  shownDScore?: number;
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
  onCreateCustom,
  stacked,
  dockId,
  onClose,
}: ElementSelectorModalProps) {
  const { t, lang, code, apparatusName, apparatusList, allSkills, skillName, openModal } = useApp();
  const [query, setQuery] = useState('');
  const [lightboxSkill, setLightboxSkill] = useState<Skill | null>(null);

  const apparatusSkills = useMemo(
    () => allSkills.filter((skill) => skill.apparatus === apparatus),
    [allSkills, apparatus],
  );

  const isVT = apparatus === 'VT';

  const groupOptions = useMemo(() => {
    if (isVT) return [1, 2, 3, 4, 5];
    const hasGroup5 = apparatusSkills.some((s) => s.elementGroup === 5);
    return hasGroup5 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4];
  }, [isVT, apparatusSkills]);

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

  const hasActiveFilters = selectedGroups.size > 0 || selectedLetters.size > 0;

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
    setSelectedGroups(new Set());
    setSelectedLetters(new Set());
  };

  const handleAdd = (skillId: string) => {
    confirmSearch();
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
      alt: [skill.nameEn, skill.nameIt].filter(Boolean).join(' '),
      codeNumber: skill.codeNumber,
      eponym: skill.eponym,
      difficultyValue: skill.difficultyValue,
      isPersonal: (selectedCounts.get(skill.id) ?? 0) > 0 || skill.source === 'CUSTOM',
      recency: skill.createdAt ?? '',
      skill,
    }));

    return rankSkillCandidates(typed, candidates, { limit: 500 }).map((c) => c.skill);
  }, [apparatusSkills, selectedGroups, selectedLetters, isVT, query, skillName, selectedCounts]);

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
            {dScoreResult?.components && (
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
            )}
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

  return (
    <Modal
      wide
      tone={apparatus}
      onBack={stacked ? onClose : undefined}
      dockId={dockId}
      eyebrow={`${code(apparatus)} · ${apparatusName(apparatus)}`}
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
            <div className="relative">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                ref={stickySearchInputRef}
                type="search"
                className="kh-input !min-h-9 !pl-9 !pr-9 !text-sm"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value, true)}
                onKeyDown={(e) => { if (e.key === 'Enter') confirmSearch(); }}
                placeholder={t.selector.searchElements}
                aria-label={t.selector.searchElements}
                tabIndex={stickyVisible ? undefined : -1}
              />
              {query && (
                <button
                  type="button"
                  className="kh-mini-btn pressable absolute right-1.5 top-1/2 -translate-y-1/2 !size-6"
                  aria-label={t.common.close}
                  onClick={handleClearQuery}
                  tabIndex={stickyVisible ? undefined : -1}
                >
                  <X size={14} />
                </button>
              )}
            </div>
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
            {!isVT && letterOptions.length > 0 && (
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

          <div className="relative">
            <Search
              size={18}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              ref={mainSearchInputRef}
              type="search"
              className="kh-input pl-10 pr-10"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value, false)}
              onKeyDown={(e) => { if (e.key === 'Enter') confirmSearch(); }}
              placeholder={t.selector.searchElements}
              aria-label={t.selector.searchElements}
            />
            {query && (
              <button
                type="button"
                className="kh-mini-btn pressable absolute right-2 top-1/2 -translate-y-1/2 !size-7"
                aria-label={t.common.close}
                onClick={handleClearQuery}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="space-y-2.5">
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

            {(hasActiveFilters || onCreateCustom) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                    onClick={resetFilters}
                  >
                    <RotateCcw size={13} /> {t.selector.resetFilters}
                  </button>
                )}
                {onCreateCustom && (
                  <button
                    type="button"
                    className="kh-btn pressable"
                    data-size="sm"
                    onClick={() => { confirmSearch(); onCreateCustom(query.trim()); }}
                  >
                    <Plus size={14} strokeWidth={2.8} />
                    {query.trim() ? `${t.common.add} "${query.trim()}"` : t.selector.createCustom}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {filteredSkills.length === 0 ? (
          <div className="rounded-[var(--inner-radius)] bg-inset px-4 py-6 text-center text-sm font-semibold text-muted">
            {t.common.noMatches}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filteredSkills.map((skill) => {
              const count = selectedCounts.get(skill.id) ?? 0;
              const name = skillName(skill);
              const showEponym = Boolean(skill.eponym && skill.eponym !== name);
              const dvBadge = isVT
                ? (skill.difficultyValue !== undefined ? `D ${formatScore(skill.difficultyValue, lang, 2)}` : '')
                : (skill.difficultyLetter ?? '');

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
      </div>
      <ImageLightbox
        skill={lightboxSkill}
        mode={mode}
        selectedCount={lightboxSkill ? (selectedCounts.get(lightboxSkill.id) ?? 0) : 0}
        onAdd={handleAdd}
        onRemove={handleRemove}
        onClose={() => setLightboxSkill(null)}
      />
    </Modal>
  );
}

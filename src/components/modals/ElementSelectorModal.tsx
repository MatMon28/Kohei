import { ArrowUpRight, Check, Plus, RotateCcw, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { DIFFICULTY_LETTERS, ROMAN, VAULT_GROUPS } from '../../data/apparatus';
import type { DScoreResult } from '../../engine/dscore';
import type { Apparatus, DifficultyLetter, Skill } from '../../types';
import { fmt, formatScore, rankSkillCandidates } from '../../utils/search';
import { Modal } from '../common/Modal';
import { ImageLightbox } from '../common/ImageLightbox';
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

  const [offGroups, setOffGroups] = useState<Set<number>>(() => new Set());
  const [offLetters, setOffLetters] = useState<Set<DifficultyLetter>>(() => new Set());
  const [seenApparatus, setSeenApparatus] = useState(apparatus);
  if (seenApparatus !== apparatus) {
    setSeenApparatus(apparatus);
    setOffGroups(new Set());
    setOffLetters(new Set());
  }

  const allGroupsActive = offGroups.size === 0;
  const allLettersActive = offLetters.size === 0;

  const toggleGroup = (g: number) => {
    setOffGroups((prev) => {
      const next = new Set(prev);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });
  };

  const toggleLetter = (letter: DifficultyLetter) => {
    setOffLetters((prev) => {
      const next = new Set(prev);
      if (next.has(letter)) next.delete(letter);
      else next.add(letter);
      return next;
    });
  };

  const resetFilters = () => {
    setOffGroups(new Set());
    setOffLetters(new Set());
  };

  const filteredSkills = useMemo(() => {
    const byFacet = apparatusSkills.filter((skill) => {
      const gOk = skill.elementGroup === undefined ? allGroupsActive : !offGroups.has(skill.elementGroup);
      if (!gOk) return false;
      if (!isVT) {
        const lOk = skill.difficultyLetter === undefined ? allLettersActive : !offLetters.has(skill.difficultyLetter);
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
  }, [apparatusSkills, allGroupsActive, allLettersActive, offGroups, offLetters, isVT, query, skillName, selectedCounts]);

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
      <div className="space-y-3" data-no-swipe>
        {allowApparatusSwitch && onChangeApparatus && (
          <div role="group" aria-label={t.common.apparatus} className="flex flex-wrap gap-1.5">
            {apparatusList.map((entry) => (
              <button
                key={entry}
                type="button"
                className="kh-chip pressable"
                data-tone={entry}
                aria-pressed={entry === apparatus}
                onClick={() => onChangeApparatus(entry)}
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
            type="search"
            className="kh-input pl-10 pr-10"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.selector.searchElements}
            aria-label={t.selector.searchElements}
          />
          {query && (
            <button
              type="button"
              className="kh-mini-btn pressable absolute right-2 top-1/2 -translate-y-1/2 !size-7"
              aria-label={t.common.close}
              onClick={() => setQuery('')}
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
                const pressed = !offGroups.has(g);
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
                    aria-pressed={!offLetters.has(letter)}
                    onClick={() => toggleLetter(letter)}
                  >
                    {letter}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(!allGroupsActive || !allLettersActive || onCreateCustom) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(!allGroupsActive || !allLettersActive) && (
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
                  onClick={() => onCreateCustom(query.trim())}
                >
                  <Plus size={14} strokeWidth={2.8} />
                  {query.trim() ? `${t.common.add} "${query.trim()}"` : t.selector.createCustom}
                </button>
              )}
            </div>
          )}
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
                    onClick={() => openModal({ type: 'skillDetail', skillId: skill.id, stacked: true })}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        className="flex-none rounded-xl transition-transform active:scale-95"
                        aria-label={t.selector.zoomIllustration}
                        onClick={(e) => {
                          e.stopPropagation();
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
                              openModal({ type: 'skillDetail', skillId: skill.id, stacked: true });
                            }}
                          >
                            <ArrowUpRight size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className={`border-t ${count > 0 ? 'border-tone-border' : 'border-line'}`}>
                    {count === 0 ? (
                      <button
                        type="button"
                        className="flex min-h-10 w-full items-center justify-center gap-1.5 bg-inset px-3 text-xs font-extrabold text-ink transition-colors hover:bg-hover"
                        onClick={() => onAdd(skill.id)}
                      >
                        <Plus size={15} strokeWidth={2.8} />
                        {mode === 'vault' ? t.selector.selectVault : t.selector.addElement}
                      </button>
                    ) : (
                      <div className="flex items-stretch bg-tone text-tone-ink">
                        <button
                          type="button"
                          className="flex min-h-10 flex-1 items-center justify-center gap-1.5 px-3 text-xs font-extrabold hover:brightness-95"
                          onClick={() => onRemove(skill.id)}
                        >
                          <Check size={15} strokeWidth={3} />
                          {mode === 'routine' && count > 1
                            ? fmt(t.selector.addedCount, { n: count })
                            : t.selector.added}
                        </button>
                        {mode === 'routine' && (
                          <button
                            type="button"
                            className="flex w-11 flex-none items-center justify-center border-l border-tone-border hover:brightness-95"
                            aria-label={t.selector.addDuplicate}
                            title={t.selector.addDuplicate}
                            onClick={() => onAdd(skill.id)}
                          >
                            <Plus size={16} strokeWidth={2.8} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <ImageLightbox skill={lightboxSkill} onClose={() => setLightboxSkill(null)} />
    </Modal>
  );
}

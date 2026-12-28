import { Plus, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { DScoreResult } from '../../engine/dscore';
import type {
  Apparatus,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldLevelId,
  SilverLevelId,
  Skill,
} from '../../types';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Field, FilterToggleButton, SearchInput, Segmented } from '../common/Controls';
import { ImageLightbox } from '../common/ImageLightbox';
import { Modal } from '../common/Modal';
import { EmptyHint } from '../common/Tile';
import {
  CopSkillCard,
  ElementSelectorCopFacets,
  ElementSelectorFilters,
  ElementSelectorFooter,
  ElementSelectorStickyBar,
} from './ElementSelectorParts';
import { useElementSelectorState } from './ElementSelectorState';
import {
  countActiveFgiExtras,
  FgiExtrasPanel,
  hasFgiExtras,
  type FgiExtrasConfig,
} from './GamRoutineParts';
import type { ScoringSystemSwitchConfig } from './GamRoutineVaultEditors';
import { GamSkillCard, isGamSkillBonusMatch } from './GamSelectorParts';
import { GoldHybridCopModal } from './GoldHybridCopModal';
import { GoldRowGroupedList, GoldSkillCard } from './GoldSelectorParts';
import {
  SilverOptionPickerModal,
  SilverRowGroupedList,
  SilverSkillCard,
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
  /** Routine/vault mode only: conditional scoring-system switch placed inside the filter drawer (omitted when profile/level already uses CoP). */
  scoringSystem?: ScoringSystemSwitchConfig;
  /** Routine mode only: FGI extras (GAM bonuses, CSM, A1 compulsory, Gold L5 steppers) rendered in the Bonuses & Rules tab. */
  fgiExtras?: FgiExtrasConfig;
  /** Initial tab when fgiExtras is active ('elements' by default). */
  initialTab?: 'elements' | 'extras';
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
  scoringSystem,
  fgiExtras,
  initialTab,
  onCreateCustom,
  stacked,
  dockId,
  onClose,
}: ElementSelectorModalProps) {
  const { t, code, apparatusName, apparatusList, allSkills, openModal } = useApp();
  const [lightboxSkill, setLightboxSkill] = useState<Skill | null>(null);
  const [pendingAltSkill, setPendingAltSkill] = useState<Skill | null>(null);
  const [pendingHybridSkill, setPendingHybridSkill] = useState<Skill | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const showExtrasTabs = mode === 'routine' && hasFgiExtras(fgiExtras);
  const [activeTab, setActiveTab] = useState<'elements' | 'extras'>(() =>
    initialTab === 'extras' && showExtrasTabs ? 'extras' : 'elements',
  );
  const effectiveTab: 'elements' | 'extras' = showExtrasTabs ? activeTab : 'elements';
  const activeExtrasCount = showExtrasTabs ? countActiveFgiExtras(fgiExtras) : 0;

  const {
    bodyRootRef,
    headerRef,
    mainSearchInputRef,
    stickySearchInputRef,
    stickyVisible,
    confirmSearch,
    handleQueryChange,
    handleClearQuery,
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
  } = useElementSelectorState({
    mode,
    apparatus,
    silverLevel,
    goldLevel,
    gamGoldLevel,
    gamSilverLevel,
    gamSilverAgeGroup,
    gamPhNoPommels,
  });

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

  const showFilterDrawer = !isCopOnly || Boolean(scoringSystem);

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
        {showExtrasTabs && (
          <Segmented<'elements' | 'extras'>
            value={effectiveTab}
            onChange={(next) => {
              confirmSearch();
              setActiveTab(next);
            }}
            tone={apparatus}
            label={t.selector.fgiExtrasLabel}
            options={[
              { value: 'elements', label: t.selector.tabElements },
              {
                value: 'extras',
                label: activeExtrasCount > 0 ? `${t.selector.tabExtras} (${activeExtrasCount})` : t.selector.tabExtras,
              },
            ]}
          />
        )}

        {effectiveTab === 'extras' && fgiExtras ? (
          <FgiExtrasPanel config={fgiExtras} />
        ) : (
          <>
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
                  aria-label={`${code(entry)} · ${apparatusName(entry)}`}
                  title={apparatusName(entry)}
                  onClick={() => { confirmSearch(); onChangeApparatus(entry); }}
                >
                  <ApparatusIcon apparatus={entry} size={18} />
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
            {showFilterDrawer && (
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
                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs font-extrabold"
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

          {showFilterDrawer && (
            <Collapse open={filtersOpen}>
              <div className="space-y-3 rounded-[var(--inner-radius)] border border-line bg-inset p-3">
                {scoringSystem && (
                  <Field label={t.silverDscore.trackField}>
                    <Segmented<'FGI' | 'COP'>
                      value={scoringSystem.value}
                      label={t.silverDscore.trackField}
                      tone={apparatus}
                      onChange={(next) => {
                        if (next === scoringSystem.value) return;
                        confirmSearch();
                        scoringSystem.onChange(next);
                      }}
                      options={[
                        { value: 'FGI', label: scoringSystem.fgiLabel },
                        { value: 'COP', label: scoringSystem.copLabel },
                      ]}
                    />
                  </Field>
                )}
                {!isCopOnly && (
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
                )}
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
          </>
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

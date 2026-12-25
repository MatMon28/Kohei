import { Copy, Plus, Search, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ROMAN, VAULT_GROUPS } from '../../data/apparatus';
import { formatGoldLevelLabel } from '../../data/goldBaseCatalog';
import { formatSilverLevelLabel, isEccellenzaLevel } from '../../data/silverCatalog';
import { effectiveDScore, type DScoreResult } from '../../engine/dscore';
import type {
  Apparatus,
  CompetitionTrack,
  Discipline,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldLevelId,
  GoldL5Bonus,
  Routine,
  SilverAgeGroup,
  SilverLevelId,
  Skill,
} from '../../types';
import { fmt, formatScore } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Field, Segmented, SwitchRow } from '../common/Controls';
import { formatGamSilverLevelLabel } from '../common/GamProfileFields';
import { ElementSelectorModal } from './ElementSelectorModal';
import {
  GamA1CompulsoryCard,
  GamPairOrVaultSection,
  RoutineDScoreBar,
} from './GamRoutineParts';
import {
  GoldAvanzatoVaultEditor,
  GoldBaseVaultEditor,
} from './GoldRoutineParts';
import { KeypadNumField } from './NumericKeypadModal';
import { SilverVaultEditor } from './SilverRoutineParts';

/** Pinned track badge, track selector, title, apparatus chips, and GAM toggles at top of RoutineBuilderModal. */
export function RoutineHeaderFields({
  existing,
  isVT,
  ap,
  choices,
  discipline,
  category,
  canChooseSilver,
  effectiveTrack,
  onChangeTrack,
  title,
  onChangeTitle,
  initialName,
  onChangeApparatus,
  isSilver,
  isEccellenza,
  isGoldAllieve,
  isGoldBase,
  isGamRoutine,
  isGamGoldAllievi,
  isGamGoldA1,
  isGamGoldFree,
  activeSilverLevel,
  activeGoldLevel,
  activeGamGoldLevel,
  activeGamSilverLevel,
  hasLoadedA1All,
  onLoadA1Compulsory,
  gamA1BonusEnabled,
  onToggleGamA1Bonus,
  showGamPhNoPommelsToggle,
  gamPhNoPommels,
  onChangeGamPhNoPommels,
}: {
  existing: Routine | undefined;
  isVT: boolean;
  ap: Apparatus;
  choices: Apparatus[];
  discipline: Discipline;
  category: Routine['category'];
  canChooseSilver: boolean;
  effectiveTrack: CompetitionTrack;
  onChangeTrack: (next: CompetitionTrack) => void;
  title: string;
  onChangeTitle: (next: string) => void;
  initialName?: string;
  onChangeApparatus: (next: Apparatus) => void;
  isSilver: boolean;
  isEccellenza: boolean;
  isGoldAllieve: boolean;
  isGoldBase: boolean;
  isGamRoutine: boolean;
  isGamGoldAllievi: boolean;
  isGamGoldA1: boolean;
  isGamGoldFree: boolean;
  activeSilverLevel: SilverLevelId;
  activeGoldLevel?: GoldLevelId;
  activeGamGoldLevel?: GamGoldLevel;
  activeGamSilverLevel: GamSilverLevel;
  hasLoadedA1All: boolean;
  onLoadA1Compulsory: () => void;
  gamA1BonusEnabled: boolean;
  onToggleGamA1Bonus: (enabled: boolean) => void;
  showGamPhNoPommelsToggle: boolean;
  gamPhNoPommels: boolean;
  onChangeGamPhNoPommels: (next: boolean) => void;
}) {
  const { t, code, apparatusName } = useApp();

  return (
    <>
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
        </div>
      )}

      {canChooseSilver && (
        <Field label={t.silverDscore.trackField}>
          <Segmented
            value={effectiveTrack}
            label={t.silverDscore.trackField}
            onChange={onChangeTrack}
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
        <input
          className="kh-input"
          value={title}
          onChange={(event) => onChangeTitle(event.target.value)}
          placeholder={isVT ? t.routinesTab.vaultNamePlaceholder : t.routinesTab.routineNamePlaceholder}
          maxLength={80}
          aria-label={isVT ? t.routinesTab.vaultName : t.routinesTab.routineName}
          autoFocus={!existing && !initialName}
        />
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
                onClick={() => onChangeApparatus(entry)}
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
          onLoadCompulsory={onLoadA1Compulsory}
          a1BonusEnabled={gamA1BonusEnabled}
          onToggleA1Bonus={onToggleGamA1Bonus}
          isVT={isVT}
        />
      )}

      {showGamPhNoPommelsToggle && (
        <div className="rounded-2xl bg-inset p-3">
          <SwitchRow
            label={t.gamDscore.phNoPommelsLabel}
            hint={isGamGoldFree ? t.gamDscore.phNoPommelsHintGold : t.gamDscore.phNoPommelsHintA3}
            checked={gamPhNoPommels}
            onChange={onChangeGamPhNoPommels}
          />
        </div>
      )}
    </>
  );
}

/** Collapsible picker to copy elements or vault settings from an existing routine. */
export function RoutineCopyPicker({
  apparatus,
  isVT,
  copyableRoutines,
  allSkills,
  open,
  onToggleOpen,
  onCopy,
}: {
  apparatus: Apparatus;
  isVT: boolean;
  copyableRoutines: Routine[];
  allSkills: Skill[];
  open: boolean;
  onToggleOpen: (open: boolean) => void;
  onCopy: (src: Routine) => void;
}) {
  const { t, lang } = useApp();

  if (copyableRoutines.length === 0) return null;

  return (
    <div>
      <button
        type="button"
        className="kh-btn pressable w-full"
        data-size="sm"
        aria-expanded={open}
        onClick={() => onToggleOpen(!open)}
      >
        <Copy size={15} /> {t.routinesTab.copyFromExisting}
      </button>
      <Collapse open={open}>
        <div className="mt-2 space-y-1.5 rounded-2xl border border-line bg-inset p-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="kh-label !mb-0">
              {isVT ? t.routinesTab.copyVaultPick : t.routinesTab.copyRoutinePick}
            </span>
            <button
              type="button"
              className="kh-mini-btn pressable !size-6"
              aria-label={t.common.close}
              onClick={() => onToggleOpen(false)}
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
                  onClick={() => onCopy(src)}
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
                    <span className="kh-tag flex-none tabular-nums" data-tone={apparatus}>
                      D {formatScore(srcD, lang)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </Collapse>
    </div>
  );
}

/** Dispatches Vault & Mini-Trampolino editors across Silver, Gold Base/Avanzato, GAM, and CoP. */
export function RoutineVaultOrMtSection({
  isVT,
  isMT,
  discipline,
  isSilver,
  isEccellenza,
  isPureSilverGrid,
  isGoldBase,
  isGoldAvanzato,
  isGamSilver,
  isGamGoldA1,
  isGamGoldFree,
  isGamSilverFree,
  isGamSilverEccellenza,
  activeSilverLevel,
  activeSilverAge,
  activeGoldLevel,
  activeGamGoldLevel,
  activeGamSilverLevel,
  activeGamSilverAge,
  vault1Id,
  vault2Id,
  onChangeVault1,
  onChangeVault2,
  dResult,
  shownD,
  useManualDScore,
  onToggleManual,
  manualDScore,
  onChangeManualD,
  goldL5Bonus,
  onChangeGoldL5Bonus,
  selectorOpen,
  onSetSelectorOpen,
  selectedCounts,
  onPickCopVault,
  onClearVaultSkill,
  vaultGroup,
  onChangeVaultGroup,
}: {
  isVT: boolean;
  isMT: boolean;
  discipline: Discipline;
  isSilver: boolean;
  isEccellenza: boolean;
  isPureSilverGrid: boolean;
  isGoldBase: boolean;
  isGoldAvanzato: boolean;
  isGamSilver: boolean;
  isGamGoldA1: boolean;
  isGamGoldFree: boolean;
  isGamSilverFree: boolean;
  isGamSilverEccellenza: boolean;
  activeSilverLevel: SilverLevelId;
  activeSilverAge?: SilverAgeGroup;
  activeGoldLevel?: GoldLevelId;
  activeGamGoldLevel?: GamGoldLevel;
  activeGamSilverLevel: GamSilverLevel;
  activeGamSilverAge?: GamSilverAgeGroup;
  vault1Id: string | undefined;
  vault2Id: string | undefined;
  onChangeVault1: (id: string | undefined) => void;
  onChangeVault2: (id: string | undefined) => void;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
  onToggleManual: (val: boolean) => void;
  manualDScore: number | undefined;
  onChangeManualD: (val: number | undefined) => void;
  goldL5Bonus: GoldL5Bonus;
  onChangeGoldL5Bonus: (next: GoldL5Bonus) => void;
  selectorOpen: boolean;
  onSetSelectorOpen: (open: boolean) => void;
  selectedCounts: Map<string, number>;
  onPickCopVault: (skillId: string) => void;
  onClearVaultSkill: () => void;
  vaultGroup: Routine['vaultGroup'];
  onChangeVaultGroup: (next: Routine['vaultGroup']) => void;
}) {
  const { t, lang } = useApp();

  const pairEditorProps = {
    vault1Id,
    vault2Id,
    onChangeVault1,
    onChangeVault2,
    dResult,
    shownD,
    useManualDScore,
    onToggleManual,
    manualDScore,
    onChangeManualD,
  };

  if (isVT && isPureSilverGrid) {
    return <SilverVaultEditor silverLevel={activeSilverLevel} silverAgeGroup={activeSilverAge} {...pairEditorProps} />;
  }
  if (isVT && isGoldBase && activeGoldLevel) {
    return <GoldBaseVaultEditor goldLevel={activeGoldLevel} {...pairEditorProps} />;
  }
  if (isVT && isGoldAvanzato && activeGoldLevel) {
    return <GoldAvanzatoVaultEditor goldLevel={activeGoldLevel} {...pairEditorProps} />;
  }
  if ((isVT && (isGamGoldFree || isGamSilverFree || isGamGoldA1)) || (isMT && isGamSilverFree)) {
    return (
      <GamPairOrVaultSection
        isVT={isVT}
        isMT={isMT}
        isGamGoldA1={isGamGoldA1}
        isGamGoldFree={isGamGoldFree}
        isGamSilverFree={isGamSilverFree}
        activeGamGoldLevel={activeGamGoldLevel}
        activeGamSilverLevel={activeGamSilverLevel}
        activeGamSilverAge={activeGamSilverAge}
        {...pairEditorProps}
      />
    );
  }

  return (
    <>
      {(isEccellenza || isGamSilverEccellenza) && (
        <RoutineDScoreBar
          apparatus="VT"
          discipline={discipline}
          dResult={dResult}
          shownD={shownD}
          useManualDScore={useManualDScore}
          isGamRoutine={isGamSilverEccellenza}
          isGamGoldA1={false}
          isGamSilverEccellenza={isGamSilverEccellenza}
          isEccellenza={isEccellenza}
          isPureSilverGrid={false}
          isGoldBase={false}
          isGoldAvanzato={false}
          goldL5Bonus={goldL5Bonus}
          onChangeGoldL5Bonus={onChangeGoldL5Bonus}
        />
      )}
      <Field label={t.routinesTab.pickCopVault} hint={t.common.optional}>
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-variant="tone"
          data-tone="VT"
          onClick={() => onSetSelectorOpen(true)}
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
            onAdd={(skillId) => onPickCopVault(skillId)}
            onRemove={onClearVaultSkill}
            stacked
            onClose={() => onSetSelectorOpen(false)}
          />
        )}
      </Field>
      {!isGamSilverEccellenza && (
        <Field label={t.routinesTab.vaultGroup} hint={t.common.optional}>
          <div role="group" aria-label={t.routinesTab.vaultGroup} className="grid gap-1.5 sm:grid-cols-2">
            {VAULT_GROUPS.map((entry) => (
              <button
                key={entry.group}
                type="button"
                className="kh-chip pressable !justify-start !rounded-2xl !px-3"
                data-tone="VT"
                aria-pressed={vaultGroup === entry.group}
                onClick={() => onChangeVaultGroup(vaultGroup === entry.group ? undefined : entry.group)}
              >
                <span className="w-6 flex-none text-center font-extrabold">{ROMAN[entry.group]}</span>
                <span className="truncate">{entry.name[lang]}</span>
              </button>
            ))}
          </div>
        </Field>
      )}
      <Field label={t.routinesTab.dValue} hint={t.common.optional}>
        <KeypadNumField
          label={t.routinesTab.dValue}
          value={manualDScore}
          onChange={(val) => { onChangeManualD(val); onClearVaultSkill(); }}
          allowDecimal
          min={0}
          max={25}
          placeholder="0.0"
          tone="VT"
          className="max-w-40"
        />
      </Field>
    </>
  );
}

/** Button + stacked ElementSelectorModal for adding/removing routine elements. */
export function RoutineChooseElementsField({
  apparatus,
  silverLevel,
  goldLevel,
  gamGoldLevel,
  gamSilverLevel,
  gamSilverAgeGroup,
  gamPhNoPommels,
  selectorOpen,
  onSetSelectorOpen,
  selectedCounts,
  onAdd,
  onRemove,
  dScoreResult,
  totalSelectedCount,
  shownDScore,
  onCreateCustom,
}: {
  apparatus: Apparatus;
  silverLevel?: SilverLevelId;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
  gamPhNoPommels?: boolean;
  selectorOpen: boolean;
  onSetSelectorOpen: (open: boolean) => void;
  selectedCounts: Map<string, number>;
  onAdd: (skillId: string, selectedAlternativeIndex?: number, boundCopSkillIds?: string[]) => void;
  onRemove: (skillId: string) => void;
  dScoreResult: DScoreResult;
  totalSelectedCount: number;
  shownDScore: number | undefined;
  onCreateCustom: (typed: string) => void;
}) {
  const { t } = useApp();

  return (
    <Field label={t.routinesTab.addSkill}>
      <button
        type="button"
        className="kh-btn pressable w-full"
        data-variant="tone"
        data-tone={apparatus}
        onClick={() => onSetSelectorOpen(true)}
      >
        <Plus size={18} /> {t.selector.chooseElements}
      </button>
      {selectorOpen && (
        <ElementSelectorModal
          mode="routine"
          apparatus={apparatus}
          silverLevel={silverLevel}
          goldLevel={goldLevel}
          gamGoldLevel={gamGoldLevel}
          gamSilverLevel={gamSilverLevel}
          gamSilverAgeGroup={gamSilverAgeGroup}
          gamPhNoPommels={gamPhNoPommels}
          selectedCounts={selectedCounts}
          onAdd={onAdd}
          onRemove={onRemove}
          dScoreResult={dScoreResult}
          totalSelectedCount={totalSelectedCount}
          shownDScore={shownDScore}
          onCreateCustom={onCreateCustom}
          stacked
          onClose={() => onSetSelectorOpen(false)}
        />
      )}
    </Field>
  );
}

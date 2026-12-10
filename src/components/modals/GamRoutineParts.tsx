import { AlertTriangle, Check, Info, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ROMAN } from '../../data/apparatus';
import { getGamGoldSkillsForApparatus } from '../../data/gamGoldCatalog';
import { getGamSilverMtBonusKey, getGamSilverSkillsForApparatus } from '../../data/gamSilverCatalog';
import type { DScoreResult } from '../../engine/dscore';
import type {
  Apparatus,
  Discipline,
  GamBonusDefinition,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldLevelId,
  GoldL5Bonus,
  Skill,
} from '../../types';
import { cn } from '../../utils/cn';
import { fmt, formatScore } from '../../utils/search';
import { Field, NumField, SwitchRow } from '../common/Controls';
import {
  EccellenzaDScoreBar,
  FgiDeductionTags,
  GoldAvanzatoDScoreBar,
  GoldBaseDScoreBar,
} from './GoldRoutineParts';
import { SilverDScoreBar } from './SilverRoutineParts';

function GamWarningsList({ warnings }: { warnings: readonly DScoreResult['warnings'][number][] }) {
  const { t } = useApp();
  if (warnings.length === 0) return null;
  return (
    <ul className="space-y-1 pt-0.5">
      {warnings.map((codeKey) => (
        <li key={codeKey} className="flex items-start gap-1.5 text-xs font-semibold text-fail-accent">
          <AlertTriangle size={14} className="mt-0.5 flex-none" aria-hidden="true" />
          <span>{t.dscore.warnings[codeKey]}</span>
        </li>
      ))}
    </ul>
  );
}

/** Live GAM Gold / Silver D-Score & VE breakdown bar. */
export function GamDScoreBar({
  apparatus,
  dResult,
  shownD,
  useManualDScore,
  isA1 = false,
  isEccellenza = false,
}: {
  apparatus: Apparatus;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
  isA1?: boolean;
  isEccellenza?: boolean;
}) {
  const { t, lang } = useApp();
  const comp = dResult.components;
  const meta = dResult.fgiMeta;
  const deductions = dResult.fgiDeductions ?? [];
  const rawCv = comp ? Math.max(0, comp.connectionTotal - (meta?.gamBonusTotal ?? 0)) : 0;

  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          {isA1 ? (
            <span className="kh-tag tabular-nums" data-tone={apparatus}>
              {apparatus === 'VT'
                ? `${t.gamDscore.startingScore15}`
                : `${t.gamDscore.startingScore15} · ${comp?.countedCount ?? 0}/${comp?.maxCounted ?? 10}`}
            </span>
          ) : (
            <span className="kh-tag tabular-nums" data-tone={apparatus}>
              {t.gamDscore.veLabel} {comp?.countedCount ?? 0}/{comp?.maxCounted ?? 8} · {formatScore(comp?.difficultyValueTotal ?? 0, lang, 2)}
            </span>
          )}
          {meta?.gamMaxDifficulty && (
            <span className="kh-tag tabular-nums">
              {fmt(t.gamDscore.maxDifficultyLabel, { letter: meta.gamMaxDifficulty })}
            </span>
          )}
          {isEccellenza && (
            <span className="kh-tag tabular-nums">
              {t.dscore.eg} {formatScore(comp?.elementGroupTotal ?? 0, lang, 2)}
            </span>
          )}
          {(meta?.gamBonusTotal ?? 0) > 0 && (
            <span className="kh-tag tabular-nums" data-tone="OK">
              +{formatScore(meta!.gamBonusTotal!, lang, 2)} {t.gamDscore.bonusTotalLabel}
            </span>
          )}
          {comp && comp.dismountBonus > 0 && (
            <span className="kh-tag tabular-nums" data-tone="OK">
              +{formatScore(comp.dismountBonus, lang, 2)} {t.dscore.dmt}
            </span>
          )}
          {rawCv > 0 && (
            <span className="kh-tag tabular-nums" data-tone="PB">
              +{formatScore(rawCv, lang, 2)} {t.dscore.cv}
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

      {isEccellenza && comp && comp.elementGroups.length > 0 && (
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

      <FgiDeductionTags deductions={deductions} />
      <GamWarningsList warnings={dResult.warnings} />
    </div>
  );
}

/** Single-toggle bonus picker grouped by GB1–GB6 (max 1 per group, max 4 total + optional PH National Final extra). */
export function GamBonusToggleList({
  apparatus,
  bonuses,
  selectedIds,
  onChange,
  showNationalExtraToggle = false,
  nationalExtraEnabled = false,
  onToggleNationalExtra,
  disabled = false,
}: {
  apparatus: Apparatus;
  bonuses: readonly GamBonusDefinition[];
  selectedIds: readonly string[];
  onChange: (nextIds: string[]) => void;
  showNationalExtraToggle?: boolean;
  nationalExtraEnabled?: boolean;
  onToggleNationalExtra?: (enabled: boolean) => void;
  disabled?: boolean;
}) {
  const { t, lang } = useApp();
  const [selectedOnly, setSelectedOnly] = useState(false);

  const grouped = useMemo(() => {
    const map = new Map<string, GamBonusDefinition[]>();
    for (const def of bonuses) {
      const list = map.get(def.group) ?? [];
      list.push(def);
      map.set(def.group, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  }, [bonuses]);

  if (bonuses.length === 0 && !showNationalExtraToggle) return null;

  const selectedSet = new Set(selectedIds);
  const selectedByGroup = new Map<string, string>();
  for (const def of bonuses) {
    if (selectedSet.has(def.id)) {
      selectedByGroup.set(def.group, def.id);
    }
  }
  const activeCount = selectedByGroup.size;

  const toggleBonus = (def: GamBonusDefinition) => {
    if (disabled) return;
    if (selectedSet.has(def.id)) {
      onChange(selectedIds.filter((id) => id !== def.id));
      return;
    }
    const prevInGroup = selectedByGroup.get(def.group);
    if (!prevInGroup && activeCount >= 4) return;
    const filtered = prevInGroup ? selectedIds.filter((id) => id !== prevInGroup) : [...selectedIds];
    onChange([...filtered, def.id]);
  };

  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="kh-label !mb-0">{t.gamDscore.bonusesTitle}</span>
          <span className="kh-tag !h-5 !px-2 !text-[11px] tabular-nums" data-tone={activeCount > 0 ? 'OK' : undefined}>
            {activeCount}/4
          </span>
        </div>
        {bonuses.length > 0 && (
          <button
            type="button"
            className="kh-chip pressable !min-h-7 !px-2.5 !text-[11px] font-extrabold"
            data-tone={apparatus}
            aria-pressed={selectedOnly}
            onClick={() => setSelectedOnly((v) => !v)}
          >
            {t.selector.gamBonusOnly}
          </button>
        )}
      </div>

      {showNationalExtraToggle && onToggleNationalExtra && (
        <SwitchRow
          label={t.gamDscore.nationalExtraBonusLabel}
          checked={nationalExtraEnabled}
          onChange={onToggleNationalExtra}
        />
      )}

      <div className={cn('space-y-2.5', disabled && 'opacity-50')}>
        {grouped.map(([group, items]) => {
          const visibleItems = selectedOnly ? items.filter((item) => selectedSet.has(item.id)) : items;
          if (visibleItems.length === 0) return null;
          const groupNum = group.replace(/^GB/i, '');
          const groupSelected = selectedByGroup.has(group);
          const groupLocked = disabled || (!groupSelected && activeCount >= 4);

          return (
            <div key={group} className="space-y-1">
              <div className="flex items-center gap-1.5 px-0.5 text-[11px] font-extrabold uppercase tracking-[0.05em] text-muted">
                <span>{fmt(t.gamDscore.bonusGroupLabel, { n: groupNum })}</span>
                {groupSelected && <Check size={11} strokeWidth={3} className="text-ink" aria-hidden="true" />}
              </div>
              <div className="space-y-1">
                {visibleItems.map((item) => {
                  const isSelected = selectedSet.has(item.id);
                  const rowDisabled = disabled || (!isSelected && groupLocked);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={rowDisabled}
                      data-tone={apparatus}
                      aria-pressed={isSelected}
                      onClick={() => toggleBonus(item)}
                      className={cn(
                        'pressable flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors',
                        isSelected
                          ? 'border-tone-border bg-tone-soft'
                          : 'border-line bg-card hover:bg-hover',
                        rowDisabled && 'cursor-not-allowed opacity-50 hover:bg-card',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-5 flex-none place-items-center rounded-md border text-xs',
                          isSelected ? 'border-tone-border bg-tone text-tone-ink' : 'border-line bg-inset text-transparent',
                        )}
                        aria-hidden="true"
                      >
                        <Check size={12} strokeWidth={3} />
                      </span>
                      <span className="min-w-0 flex-1 text-xs font-semibold leading-snug text-ink break-words whitespace-normal">
                        {item.labelIt}
                      </span>
                      <span className="kh-tag !h-5 flex-none !px-1.5 !text-[10px] tabular-nums">
                        {item.valueNote} · +{formatScore(0.5, lang, 2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        {selectedOnly && activeCount === 0 && (
          <p className="text-center text-xs font-semibold text-muted py-1">{t.common.noMatches}</p>
        )}
      </div>
    </div>
  );
}

/** One-tap A1 compulsory routine loader + single +0.50 bonus toggle. */
export function GamA1CompulsoryCard({
  apparatus,
  hasLoadedAll,
  onLoadCompulsory,
  a1BonusEnabled,
  onToggleA1Bonus,
  isVT = false,
}: {
  apparatus: Apparatus;
  hasLoadedAll: boolean;
  onLoadCompulsory: () => void;
  a1BonusEnabled: boolean;
  onToggleA1Bonus: (enabled: boolean) => void;
  isVT?: boolean;
}) {
  const { t } = useApp();

  return (
    <div className="rounded-2xl border border-tone-border bg-tone-soft p-3 space-y-2.5" data-tone={apparatus}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-xs font-extrabold uppercase tracking-[0.04em] text-tone-ink" data-tone-ink>
            {t.gamDscore.a1CompulsoryPicker}
          </div>
          {!isVT && (
            <p className="text-xs font-semibold text-muted">{t.gamDscore.a1CompulsoryHint}</p>
          )}
        </div>
        <button
          type="button"
          className="kh-btn pressable"
          data-size="sm"
          data-variant="tone"
          data-tone={apparatus}
          onClick={onLoadCompulsory}
        >
          {hasLoadedAll ? <Check size={14} strokeWidth={2.8} /> : <Sparkles size={14} />}
          <span>{t.gamDscore.loadA1Compulsory}</span>
        </button>
      </div>
      <SwitchRow
        label={t.gamDscore.a1BonusLabel}
        checked={a1BonusEnabled}
        onChange={onToggleA1Bonus}
      />
    </div>
  );
}

function GamVaultOptionGrid({
  label,
  skills,
  selectedId,
  highlightKey,
  onSelect,
}: {
  label: string;
  skills: Skill[];
  selectedId: string | undefined;
  highlightKey: string;
  onSelect: (id: string | undefined) => void;
}) {
  const { lang } = useApp();
  return (
    <Field label={label}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {skills.map((skill) => {
          const active = selectedId === skill.id;
          const isHighlighted = Boolean(skill.gamMeta?.bonusHighlightedLevels?.includes(highlightKey));
          const groupTag = skill.gamMeta?.vaultGroup ? `Gr.${skill.gamMeta.vaultGroup}` : skill.codeNumber;
          return (
            <button
              key={skill.id}
              type="button"
              data-tone="VT"
              aria-pressed={active}
              onClick={() => onSelect(active ? undefined : skill.id)}
              className={cn(
                'pressable flex flex-col gap-1.5 rounded-2xl border-2 p-3 text-left transition-colors',
                active
                  ? 'border-tone-border bg-tone-soft'
                  : 'border-line bg-card hover:bg-hover',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.04em] text-muted">
                  {groupTag}
                  {isHighlighted && (
                    <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone="OK">★ +0.50</span>
                  )}
                </span>
                <span className="kh-tag !h-5 !px-2 !text-xs font-extrabold tabular-nums" data-tone="VT">
                  {formatScore(skill.difficultyValue, lang, 2)}
                </span>
              </div>
              <span className="text-[0.8125rem] font-bold leading-snug text-ink break-words whitespace-normal">
                {skill.nameIt ?? skill.nameEn}
              </span>
            </button>
          );
        })}
      </div>
    </Field>
  );
}

function silverVaultBannerText(level: GamSilverLevel, ageGroup: GamSilverAgeGroup | undefined, lang: 'en' | 'it'): string {
  if (level === 'LA') {
    return lang === 'it' ? 'Attrezzo LA: Tappetoni H 60 cm (1 solo salto).' : 'LA setup: Landing mats H 60 cm (1 vault).';
  }
  if (level === 'LB') {
    return lang === 'it' ? 'Attrezzo LB: Cubone H 100 cm (1 solo salto).' : 'LB setup: Vaulting block H 100 cm (1 vault).';
  }
  const height = ageGroup === 'A1' || ageGroup === 'A2' || ageGroup === 'A3' ? '115 cm (Allievi)' : '135 cm (Junior/Senior)';
  return lang === 'it'
    ? `Attrezzo LC: Tavola H ${height} (1 solo salto).`
    : `LC setup: Vaulting table H ${height} (1 vault).`;
}

/** Level-aware GAM VT editor for Gold A2–A6 and Silver LA–LC. */
export function GamVaultEditor({
  gamGoldLevel,
  gamSilverLevel,
  gamSilverAgeGroup,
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
}: {
  gamGoldLevel?: Exclude<GamGoldLevel, 'A1'>;
  gamSilverLevel?: Exclude<GamSilverLevel, 'ECCELLENZA'>;
  gamSilverAgeGroup?: GamSilverAgeGroup;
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
}) {
  const { t, lang } = useApp();
  const isTwoVaultGold = gamGoldLevel === 'A5' || gamGoldLevel === 'A6';
  const vaults = gamGoldLevel
    ? getGamGoldSkillsForApparatus('VT', gamGoldLevel)
    : gamSilverLevel
      ? getGamSilverSkillsForApparatus('VT', gamSilverLevel)
      : [];
  const highlightKey = gamGoldLevel ?? gamSilverLevel ?? '';
  const meta = dResult.fgiMeta;

  return (
    <div className="space-y-4">
      {gamSilverLevel && (
        <div className="rounded-2xl border border-tone-border bg-tone-soft p-3 space-y-1" data-tone="VT">
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.04em] text-tone-ink" data-tone-ink>
            <Info size={14} className="flex-none" aria-hidden="true" />
            <span>{t.silverDscore.vaultSpecTitle}</span>
          </div>
          <p className="text-xs font-semibold leading-snug text-ink">
            {silverVaultBannerText(gamSilverLevel, gamSilverAgeGroup, lang)}
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
        <div className={cn('grid gap-2 text-center', isTwoVaultGold ? 'grid-cols-3' : 'grid-cols-2')}>
          <div className="rounded-xl bg-card px-2 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] text-muted">{t.goldDscore.vault1}</div>
            <div className="text-sm font-extrabold tabular-nums text-ink">
              {meta?.vault1D !== null && meta?.vault1D !== undefined ? formatScore(meta.vault1D, lang, 2) : '–'}
            </div>
          </div>
          {isTwoVaultGold && (
            <div className="rounded-xl bg-card px-2 py-2">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] text-muted">{t.goldDscore.vault2}</div>
              <div className="text-sm font-extrabold tabular-nums text-ink">
                {meta?.vault2D !== null && meta?.vault2D !== undefined ? formatScore(meta.vault2D, lang, 2) : '–'}
              </div>
            </div>
          )}
          <div className="rounded-xl bg-tone px-2 py-2 text-tone-ink" data-tone="VT">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] opacity-85">{t.routinesTab.dScore}</div>
            <div className="text-sm font-extrabold tabular-nums">
              {shownD !== undefined ? formatScore(shownD, lang, 2) : '–'}
            </div>
          </div>
        </div>
        {meta?.vtBonusAwarded && (
          <div className="flex flex-wrap gap-1.5">
            <span className="kh-tag" data-tone="OK">+0.50 {t.gamDscore.bonusTotalLabel}</span>
          </div>
        )}
        <GamWarningsList warnings={dResult.warnings} />
      </div>

      <GamVaultOptionGrid
        label={t.goldDscore.vault1}
        skills={vaults}
        selectedId={vault1Id}
        highlightKey={highlightKey}
        onSelect={onChangeVault1}
      />

      {isTwoVaultGold && (
        <GamVaultOptionGrid
          label={t.goldDscore.vault2}
          skills={vaults}
          selectedId={vault2Id}
          highlightKey={highlightKey}
          onSelect={onChangeVault2}
        />
      )}

      <div className="space-y-3 rounded-2xl bg-inset p-3.5">
        <SwitchRow
          label={t.dscore.manualOverride}
          hint={t.dscore.manualOverrideHint}
          checked={useManualDScore}
          onChange={onToggleManual}
        />
        {useManualDScore && (
          <Field label={t.routinesTab.dScoreManual}>
            <NumField value={manualDScore} onChange={onChangeManualD} placeholder="0.0" ariaLabel={t.routinesTab.dScoreManual} className="max-w-40" />
          </Field>
        )}
      </div>
    </div>
  );
}

function MtJumpGrid({
  label,
  jumps,
  selectedId,
  bonusKey,
  onSelect,
}: {
  label: string;
  jumps: Skill[];
  selectedId: string | undefined;
  bonusKey: string;
  onSelect: (id: string | undefined) => void;
}) {
  const { lang } = useApp();
  return (
    <Field label={label}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {jumps.map((skill) => {
          const active = selectedId === skill.id;
          const matrix = skill.gamMeta?.mtMatrix ?? 1;
          const isHighlighted = Boolean(skill.gamMeta?.bonusHighlightedLevels?.includes(bonusKey));
          return (
            <button
              key={skill.id}
              type="button"
              data-tone="MT"
              aria-pressed={active}
              onClick={() => onSelect(active ? undefined : skill.id)}
              className={cn(
                'pressable flex flex-col gap-1.5 rounded-2xl border-2 p-3 text-left transition-colors',
                active
                  ? 'border-tone-border bg-tone-soft'
                  : 'border-line bg-card hover:bg-hover',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.04em] text-muted">
                  <span className="kh-tag !h-4 !px-1.5 !text-[10px]">M{matrix}</span>
                  {isHighlighted && (
                    <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone="OK">★ +0.50</span>
                  )}
                </span>
                <span className="kh-tag !h-5 !px-2 !text-xs font-extrabold tabular-nums" data-tone="MT">
                  {formatScore(skill.difficultyValue, lang, 2)}
                </span>
              </div>
              <span className="text-[0.8125rem] font-bold leading-snug text-ink break-words whitespace-normal">
                {skill.nameIt ?? skill.nameEn}
              </span>
            </button>
          );
        })}
      </div>
    </Field>
  );
}

/** 2-jump Mini Trampolino (MT) pair editor with Matrix 1–4 badges and age-aware +0.50 bonus. */
export function GamMtPairEditor({
  level,
  ageGroup,
  jump1Id,
  jump2Id,
  onChangeJump1,
  onChangeJump2,
  dResult,
  shownD,
  useManualDScore,
  onToggleManual,
  manualDScore,
  onChangeManualD,
}: {
  level: Exclude<GamSilverLevel, 'ECCELLENZA'>;
  ageGroup?: GamSilverAgeGroup;
  jump1Id: string | undefined;
  jump2Id: string | undefined;
  onChangeJump1: (id: string | undefined) => void;
  onChangeJump2: (id: string | undefined) => void;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
  onToggleManual: (val: boolean) => void;
  manualDScore: number | undefined;
  onChangeManualD: (val: number | undefined) => void;
}) {
  const { t, lang } = useApp();
  const jumps = getGamSilverSkillsForApparatus('MT', level, { ageGroup });
  const bonusKey = getGamSilverMtBonusKey(level, ageGroup ?? 'A1');
  const meta = dResult.fgiMeta;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-card px-2 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] text-muted">{t.gamDscore.mtJump1}</div>
            <div className="text-sm font-extrabold tabular-nums text-ink">
              {meta?.vault1D !== null && meta?.vault1D !== undefined ? formatScore(meta.vault1D, lang, 2) : '–'}
            </div>
          </div>
          <div className="rounded-xl bg-card px-2 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] text-muted">{t.gamDscore.mtJump2}</div>
            <div className="text-sm font-extrabold tabular-nums text-ink">
              {meta?.vault2D !== null && meta?.vault2D !== undefined ? formatScore(meta.vault2D, lang, 2) : '–'}
            </div>
          </div>
          <div className="rounded-xl bg-tone px-2 py-2 text-tone-ink" data-tone="MT">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] opacity-85">{t.gamDscore.mtAvgScore}</div>
            <div className="text-sm font-extrabold tabular-nums">
              {shownD !== undefined ? formatScore(shownD, lang, 2) : '–'}
            </div>
          </div>
        </div>
        {meta?.vtBonusAwarded && (
          <div className="flex flex-wrap gap-1.5">
            <span className="kh-tag" data-tone="OK">★ +0.50 {t.gamDscore.bonusTotalLabel} ({t.gamDscore.mtJump1})</span>
          </div>
        )}
        <GamWarningsList warnings={dResult.warnings} />
      </div>

      <MtJumpGrid
        label={t.gamDscore.mtJump1}
        jumps={jumps}
        selectedId={jump1Id}
        bonusKey={bonusKey}
        onSelect={onChangeJump1}
      />

      <MtJumpGrid
        label={t.gamDscore.mtJump2}
        jumps={jumps}
        selectedId={jump2Id}
        bonusKey={bonusKey}
        onSelect={onChangeJump2}
      />

      <div className="space-y-3 rounded-2xl bg-inset p-3.5">
        <SwitchRow
          label={t.dscore.manualOverride}
          hint={t.dscore.manualOverrideHint}
          checked={useManualDScore}
          onChange={onToggleManual}
        />
        {useManualDScore && (
          <Field label={t.routinesTab.dScoreManual}>
            <NumField value={manualDScore} onChange={onChangeManualD} placeholder="0.0" ariaLabel={t.routinesTab.dScoreManual} className="max-w-40" />
          </Field>
        )}
      </div>
    </div>
  );
}

/** Unified non-VT live D-Score breakdown bar across GAM, WAG FGI, and standard CoP routines. */
export function RoutineDScoreBar({
  apparatus,
  discipline,
  dResult,
  shownD,
  useManualDScore,
  isGamRoutine,
  isGamGoldA1,
  isGamSilverEccellenza,
  isEccellenza,
  isPureSilverGrid,
  isGoldBase,
  isGoldAvanzato,
  activeGoldLevel,
  goldL5Bonus,
  onChangeGoldL5Bonus,
}: {
  apparatus: Apparatus;
  discipline: Discipline;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
  isGamRoutine: boolean;
  isGamGoldA1: boolean;
  isGamSilverEccellenza: boolean;
  isEccellenza: boolean;
  isPureSilverGrid: boolean;
  isGoldBase: boolean;
  isGoldAvanzato: boolean;
  activeGoldLevel?: GoldLevelId;
  goldL5Bonus: GoldL5Bonus;
  onChangeGoldL5Bonus: (next: GoldL5Bonus) => void;
}) {
  const { t, lang } = useApp();
  if (isGamRoutine) {
    return (
      <GamDScoreBar
        apparatus={apparatus}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        isA1={isGamGoldA1}
        isEccellenza={isGamSilverEccellenza}
      />
    );
  }
  if (isEccellenza) {
    return (
      <EccellenzaDScoreBar
        apparatus={apparatus}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
      />
    );
  }
  if (isPureSilverGrid) {
    return (
      <SilverDScoreBar
        apparatus={apparatus}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
      />
    );
  }
  if (isGoldBase) {
    return (
      <GoldBaseDScoreBar
        apparatus={apparatus}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
      />
    );
  }
  if (isGoldAvanzato && activeGoldLevel) {
    return (
      <GoldAvanzatoDScoreBar
        apparatus={apparatus}
        goldLevel={activeGoldLevel}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        l5Bonus={goldL5Bonus}
        onChangeL5Bonus={onChangeGoldL5Bonus}
      />
    );
  }

  const comp = dResult.components;
  const egLabel = discipline === 'MAG' ? t.dscore.eg : t.dscore.cr;

  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="kh-tag" data-tone={apparatus}>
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
      <GamWarningsList warnings={dResult.warnings} />
    </div>
  );
}

/** Dispatches the appropriate GAM VT or Mini-Trampoline editor inside RoutineBuilderModal. */
export function GamPairOrVaultSection({
  isVT,
  isMT,
  isGamGoldA1,
  isGamGoldFree,
  isGamSilverFree,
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
}: {
  isVT: boolean;
  isMT: boolean;
  isGamGoldA1: boolean;
  isGamGoldFree: boolean;
  isGamSilverFree: boolean;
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
}) {
  if (isVT && isGamGoldFree && activeGamGoldLevel && activeGamGoldLevel !== 'A1') {
    return (
      <GamVaultEditor
        gamGoldLevel={activeGamGoldLevel}
        vault1Id={vault1Id}
        vault2Id={vault2Id}
        onChangeVault1={onChangeVault1}
        onChangeVault2={onChangeVault2}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        onToggleManual={onToggleManual}
        manualDScore={manualDScore}
        onChangeManualD={onChangeManualD}
      />
    );
  }
  if (isVT && isGamSilverFree && activeGamSilverLevel !== 'ECCELLENZA') {
    return (
      <GamVaultEditor
        gamSilverLevel={activeGamSilverLevel}
        gamSilverAgeGroup={activeGamSilverAge}
        vault1Id={vault1Id}
        vault2Id={vault2Id}
        onChangeVault1={onChangeVault1}
        onChangeVault2={onChangeVault2}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        onToggleManual={onToggleManual}
        manualDScore={manualDScore}
        onChangeManualD={onChangeManualD}
      />
    );
  }
  if (isMT && isGamSilverFree && activeGamSilverLevel !== 'ECCELLENZA') {
    return (
      <GamMtPairEditor
        level={activeGamSilverLevel}
        ageGroup={activeGamSilverAge}
        jump1Id={vault1Id}
        jump2Id={vault2Id}
        onChangeJump1={onChangeVault1}
        onChangeJump2={onChangeVault2}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        onToggleManual={onToggleManual}
        manualDScore={manualDScore}
        onChangeManualD={onChangeManualD}
      />
    );
  }
  if (isVT && isGamGoldA1) {
    return (
      <GamDScoreBar
        apparatus="VT"
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        isA1
      />
    );
  }
  return null;
}


import { Check, Info, Lock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ROMAN } from '../../data/apparatus';
import { getGoldAvanzatoSkillsForApparatus } from '../../data/goldAvanzatoCatalog';
import { getGoldBaseSkillsForApparatus, parseGoldLevel } from '../../data/goldBaseCatalog';
import type { DScoreResult, FgiDeduction } from '../../engine/dscore';
import type { Apparatus, GoldBaseLevel, GoldL5Bonus, GoldLevelId, Skill } from '../../types';
import { cn } from '../../utils/cn';
import { fmt, formatScore } from '../../utils/search';
import { Field, Stepper } from '../common/Controls';
import { DeductionRuleTags, DScoreWarningsList, ManualDScoreField } from './FgiRoutineShared';

/** Clickable FGI 2026 deduction tags (Eccellenza, Gold Base, Gold Avanzato) with inline rule explanation. */
export function FgiDeductionTags({ deductions }: { deductions: readonly FgiDeduction[] }) {
  const { t, lang } = useApp();
  return (
    <DeductionRuleTags
      items={deductions.map((ded) => {
        const info = t.goldDscore.deductions[ded.code];
        const label = ded.code === 'GOLD_BASE_MISSING_MANDATORY' || (ded.count && ded.count > 1)
          ? `-${formatScore(ded.penalty, lang, 2)} · ${info.label}${ded.count && ded.count > 1 ? ` (×${ded.count})` : ''}`
          : info.label;
        return { code: ded.code, label, rule: info.rule };
      })}
    />
  );
}

/** Live Eccellenza D-Score breakdown bar (LE / LE3 Base & Avanzato). */
export function EccellenzaDScoreBar({
  apparatus,
  dResult,
  shownD,
  useManualDScore,
}: {
  apparatus: Apparatus;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
}) {
  const { t, lang } = useApp();
  const comp = dResult.components;
  const meta = dResult.fgiMeta;
  const deductions = dResult.fgiDeductions ?? [];
  const rawDiffers = meta?.rawDvTotal !== undefined && comp && meta.rawDvTotal > comp.difficultyValueTotal;

  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="kh-tag tabular-nums" data-tone={apparatus}>
            {t.dscore.dv} {comp?.countedCount ?? 0}/{comp?.maxCounted ?? 6} · {formatScore(comp?.difficultyValueTotal ?? 0, lang, 2)}
          </span>
          {meta?.dvCap !== undefined && (
            <span className="kh-tag tabular-nums">
              {fmt(t.goldDscore.eccCapLabel, { cap: formatScore(meta.dvCap, lang, 2) })}
              {rawDiffers && meta.rawDvTotal !== undefined ? ` (${fmt(t.goldDscore.eccRawDv, { raw: formatScore(meta.rawDvTotal, lang, 2) })})` : ''}
            </span>
          )}
          {apparatus !== 'VT' && (
            <span className="kh-tag tabular-nums">
              {t.dscore.cr} {formatScore(comp?.elementGroupTotal ?? 0, lang, 2)}
            </span>
          )}
          {comp && (comp.connectionTotal > 0 || comp.seriesBonusTotal > 0) && (
            <span className="kh-tag tabular-nums" data-tone="PB">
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

      <FgiDeductionTags deductions={deductions} />

      <DScoreWarningsList warnings={dResult.warnings} />
    </div>
  );
}

/** Live Gold Base D-Score breakdown bar (L3–L5). */
export function GoldBaseDScoreBar({
  apparatus,
  dResult,
  shownD,
  useManualDScore,
}: {
  apparatus: Apparatus;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
}) {
  const { t, lang } = useApp();
  const meta = dResult.fgiMeta;
  const deductions = dResult.fgiDeductions ?? [];

  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="kh-tag tabular-nums" data-tone={apparatus}>
            {fmt(t.silverDscore.cellsCount, { n: meta?.countedCells ?? 0, max: meta?.maxCells ?? 6 })}
          </span>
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

      {meta?.mandatoryRows && (
        <div className="flex flex-wrap items-center gap-1.5">
          {meta.mandatoryRows.map((mr) => (
            <span
              key={mr.row}
              data-tone={mr.satisfied ? 'OK' : 'NEUTRAL'}
              className="inline-flex items-center gap-1 rounded-full bg-tone px-2 py-0.5 text-[11px] font-extrabold text-tone-ink tabular-nums"
            >
              {mr.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
              {fmt(t.goldDscore.mandatoryRow, { n: mr.row })}
            </span>
          ))}
        </div>
      )}

      <FgiDeductionTags deductions={deductions} />

      <DScoreWarningsList warnings={dResult.warnings} />
    </div>
  );
}

/** Live Gold Avanzato D-Score breakdown bar (L1–L5) with EC chips, SB B-link bonus, and L5 CoP bonus steppers. */
export function GoldAvanzatoDScoreBar({
  apparatus,
  goldLevel,
  dResult,
  shownD,
  useManualDScore,
  l5Bonus,
  onChangeL5Bonus,
}: {
  apparatus: Apparatus;
  goldLevel: GoldLevelId;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
  l5Bonus?: GoldL5Bonus;
  onChangeL5Bonus?: (next: GoldL5Bonus) => void;
}) {
  const { t, lang } = useApp();
  const { level } = parseGoldLevel(goldLevel);
  const meta = dResult.fgiMeta;
  const comp = dResult.components;
  const deductions = dResult.fgiDeductions ?? [];
  const showL5Steppers = level === 'L5' && apparatus !== 'SB' && onChangeL5Bonus;

  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="kh-tag tabular-nums" data-tone={apparatus}>
            {fmt(t.silverDscore.cellsCount, { n: meta?.countedCells ?? 0, max: meta?.maxCells ?? 10 })} · {formatScore(comp?.difficultyValueTotal ?? 0, lang, 2)}
          </span>
          <span className="kh-tag tabular-nums">
            {t.dscore.cr} {formatScore(meta?.ecTotal ?? 0, lang, 2)}
          </span>
          {(meta?.sbLinkBonus ?? 0) > 0 && (
            <span className="kh-tag tabular-nums" data-tone="PB">
              {fmt(t.goldDscore.bonusSbLabel, { val: formatScore(meta!.sbLinkBonus!, lang, 2) })}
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

      {meta?.ecRows && (
        <div className="flex flex-wrap items-center gap-1.5">
          {meta.ecRows.map((ec) => (
            <span
              key={ec.row}
              data-tone={ec.satisfied ? 'OK' : 'NEUTRAL'}
              className="inline-flex items-center gap-1 rounded-full bg-tone px-2 py-0.5 text-[11px] font-extrabold text-tone-ink tabular-nums"
            >
              {ec.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
              {fmt(t.goldDscore.ecRow, { n: ec.row })}
            </span>
          ))}
        </div>
      )}

      {showL5Steppers && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl bg-card px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-muted">{t.goldDscore.l5CrBonus}</span>
            <Stepper
              value={l5Bonus?.copCrCount ?? 0}
              max={4}
              label={t.goldDscore.l5CrBonus}
              onChange={(copCrCount) => onChangeL5Bonus({ copCrCount, copCvCount: l5Bonus?.copCvCount ?? 0 })}
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-muted">{t.goldDscore.l5CvBonus}</span>
            <Stepper
              value={l5Bonus?.copCvCount ?? 0}
              max={9}
              label={t.goldDscore.l5CvBonus}
              onChange={(copCvCount) => onChangeL5Bonus({ copCrCount: l5Bonus?.copCrCount ?? 0, copCvCount })}
            />
          </div>
        </div>
      )}

      <FgiDeductionTags deductions={deductions} />

      <DScoreWarningsList warnings={dResult.warnings} />
    </div>
  );
}

function GoldVaultPairSummary({
  vault1D,
  vault2D,
  shownD,
  vtBonusAwarded,
  deductions,
  warnings,
}: {
  vault1D?: number | null;
  vault2D?: number | null;
  shownD?: number;
  vtBonusAwarded?: boolean;
  deductions: readonly FgiDeduction[];
  warnings: readonly DScoreResult['warnings'][number][];
}) {
  const { t, lang } = useApp();
  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-card px-2 py-2">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] text-muted">{t.silverDscore.vault1D}</div>
          <div className="text-sm font-extrabold tabular-nums text-ink">
            {vault1D !== null && vault1D !== undefined ? formatScore(vault1D, lang, 2) : '–'}
          </div>
        </div>
        <div className="rounded-xl bg-card px-2 py-2">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] text-muted">{t.silverDscore.vault2D}</div>
          <div className="text-sm font-extrabold tabular-nums text-ink">
            {vault2D !== null && vault2D !== undefined ? formatScore(vault2D, lang, 2) : '–'}
          </div>
        </div>
        <div className="rounded-xl bg-tone px-2 py-2 text-tone-ink" data-tone="VT">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] opacity-85">{t.silverDscore.vaultAvgD}</div>
          <div className="text-sm font-extrabold tabular-nums">
            {shownD !== undefined ? formatScore(shownD, lang, 2) : '–'}
          </div>
        </div>
      </div>
      {vtBonusAwarded && (
        <div className="flex flex-wrap gap-1.5">
          <span className="kh-tag" data-tone="OK">{t.goldDscore.bonusVtLabel}</span>
        </div>
      )}
      <FgiDeductionTags deductions={deductions} />
      <DScoreWarningsList warnings={warnings} />
    </div>
  );
}

function GoldVaultOptionGrid({
  label,
  skills,
  selectedId,
  lockedCheck,
  onSelect,
}: {
  label: string;
  skills: Skill[];
  selectedId: string | undefined;
  lockedCheck?: (skill: Skill) => boolean;
  onSelect: (id: string | undefined) => void;
}) {
  const { t, lang } = useApp();
  return (
    <Field label={label}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {skills.map((skill) => {
          const locked = lockedCheck ? lockedCheck(skill) : false;
          const active = selectedId === skill.id;
          const avzMeta = skill.goldAvanzatoMeta;
          return (
            <button
              key={skill.id}
              type="button"
              disabled={locked}
              data-tone="VT"
              aria-pressed={active}
              onClick={() => onSelect(active ? undefined : skill.id)}
              className={cn(
                'pressable flex flex-col gap-1.5 rounded-2xl border-2 p-3 text-left transition-colors',
                active
                  ? 'border-tone-border bg-tone-soft'
                  : 'border-line bg-card hover:bg-hover',
                locked && 'cursor-not-allowed opacity-45 hover:bg-card',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.04em] text-muted">
                  {locked && <Lock size={11} aria-hidden="true" />}
                  {avzMeta ? avzMeta.rowLabel : skill.codeNumber}
                  {avzMeta?.hasBonusB && <span className="kh-tag !h-4 !px-1.5 !text-[10px]">{t.selector.goldBonusB}</span>}
                  {avzMeta?.isGrey && <span className="kh-tag !h-4 !px-1.5 !text-[10px]">{t.selector.goldGrey}</span>}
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

/** Gold Base Vault (VT) editor (L3–L5). */
export function GoldBaseVaultEditor({
  goldLevel,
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
  goldLevel: GoldLevelId;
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
  const { t } = useApp();
  const { level } = parseGoldLevel(goldLevel);
  const baseLevel = (level === 'L4' || level === 'L5' ? level : 'L3') as GoldBaseLevel;
  const allVaults = getGoldBaseSkillsForApparatus('VT', baseLevel);
  const row1Vaults = allVaults.filter((s) => s.goldBaseMeta?.row === 1);
  const row2Vaults = allVaults.filter((s) => s.goldBaseMeta?.row === 2);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-tone-border bg-tone-soft p-3 space-y-1" data-tone="VT">
        <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.04em] text-tone-ink" data-tone-ink>
          <Info size={14} className="flex-none" aria-hidden="true" />
          <span>{t.silverDscore.vaultSpecTitle}</span>
        </div>
        <p className="text-xs font-semibold leading-snug text-ink">
          {fmt(t.goldDscore.vaultSpecGoldBase, { level: baseLevel })}
        </p>
      </div>

      <GoldVaultPairSummary
        vault1D={dResult.fgiMeta?.vault1D}
        vault2D={dResult.fgiMeta?.vault2D}
        shownD={shownD}
        deductions={dResult.fgiDeductions ?? []}
        warnings={dResult.warnings}
      />

      <GoldVaultOptionGrid label={t.silverDscore.vaultJump1} skills={row1Vaults} selectedId={vault1Id} onSelect={onChangeVault1} />
      <GoldVaultOptionGrid label={t.silverDscore.vaultJump2} skills={row2Vaults} selectedId={vault2Id} onSelect={onChangeVault2} />

      <ManualDScoreField
        checked={useManualDScore}
        onToggle={onToggleManual}
        value={manualDScore}
        onChange={onChangeManualD}
        tone="VT"
      />
    </div>
  );
}

/** Gold Avanzato Vault (VT) editor (L1–L5). */
export function GoldAvanzatoVaultEditor({
  goldLevel,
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
  goldLevel: GoldLevelId;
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
  const { t } = useApp();
  const { level } = parseGoldLevel(goldLevel);
  const allVaults = getGoldAvanzatoSkillsForApparatus('VT', level);
  const lockedCheck = (s: Skill) => level === 'L4' && Boolean(s.goldAvanzatoMeta?.isGrey);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-tone-border bg-tone-soft p-3 space-y-1" data-tone="VT">
        <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.04em] text-tone-ink" data-tone-ink>
          <Info size={14} className="flex-none" aria-hidden="true" />
          <span>{t.silverDscore.vaultSpecTitle}</span>
        </div>
        <p className="text-xs font-semibold leading-snug text-ink">
          {fmt(t.goldDscore.vaultSpecGoldAvanzato, { level })}
        </p>
      </div>

      <GoldVaultPairSummary
        vault1D={dResult.fgiMeta?.vault1D}
        vault2D={dResult.fgiMeta?.vault2D}
        shownD={shownD}
        vtBonusAwarded={dResult.fgiMeta?.vtBonusAwarded}
        deductions={dResult.fgiDeductions ?? []}
        warnings={dResult.warnings}
      />

      <GoldVaultOptionGrid label={t.goldDscore.vault1} skills={allVaults} selectedId={vault1Id} lockedCheck={lockedCheck} onSelect={onChangeVault1} />
      <GoldVaultOptionGrid label={t.goldDscore.vault2} skills={allVaults} selectedId={vault2Id} lockedCheck={lockedCheck} onSelect={onChangeVault2} />

      <ManualDScoreField
        checked={useManualDScore}
        onToggle={onToggleManual}
        value={manualDScore}
        onChange={onChangeManualD}
        tone="VT"
      />
    </div>
  );
}

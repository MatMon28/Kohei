import { Info } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getGamGoldSkillsForApparatus } from '../../data/gamGoldCatalog';
import { getGamSilverMtBonusKey, getGamSilverSkillsForApparatus } from '../../data/gamSilverCatalog';
import type { DScoreResult } from '../../engine/dscore';
import type {
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  Skill,
} from '../../types';
import { cn } from '../../utils/cn';
import { fmt, formatScore } from '../../utils/search';
import { Field } from '../common/Controls';
import { DScoreWarningsList, ManualDScoreField } from './FgiRoutineShared';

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

function silverVaultBannerText(
  level: GamSilverLevel,
  ageGroup: GamSilverAgeGroup | undefined,
  gamDscore: ReturnType<typeof useApp>['t']['gamDscore'],
): string {
  if (level === 'LA') return gamDscore.silverVaultSpecLa;
  if (level === 'LB') return gamDscore.silverVaultSpecLb;
  const height = ageGroup === 'A1' || ageGroup === 'A2' || ageGroup === 'A3' ? '115 cm (Allievi)' : '135 cm (Junior/Senior)';
  return fmt(gamDscore.silverVaultSpecLc, { height });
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
            {silverVaultBannerText(gamSilverLevel, gamSilverAgeGroup, t.gamDscore)}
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
        <DScoreWarningsList warnings={dResult.warnings} />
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
        <DScoreWarningsList warnings={dResult.warnings} />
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

      <ManualDScoreField
        checked={useManualDScore}
        onToggle={onToggleManual}
        value={manualDScore}
        onChange={onChangeManualD}
        tone="MT"
      />
    </div>
  );
}

import { Check, Info, Lock } from 'lucide-react';
import { type ReactElement, type ReactNode, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { parseGoldLevel, parseSilverLevel } from '../../data/fgiLevels';
import { getGamGoldSkillsForApparatus } from '../../data/gamGoldCatalog';
import { getGamSilverMtBonusKey, getGamSilverSkillsForApparatus } from '../../data/gamSilverCatalog';
import { getGoldAvanzatoSkillsForApparatus } from '../../data/goldAvanzatoCatalog';
import { getGoldBaseSkillsForApparatus } from '../../data/goldBaseCatalog';
import { getSilverSkillsForApparatus, getSilverVaultSpec } from '../../data/silverCatalog';
import type { DScoreResult } from '../../engine/dscore';
import type {
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldBaseLevel,
  GoldLevelId,
  SilverAgeGroup,
  SilverLevelId,
  Skill,
} from '../../types';
import { cn } from '../../utils/cn';
import { fmt, formatScore } from '../../utils/search';
import { Collapse } from '../common/Collapse';
import { Field, FilterToggleButton, Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';
import { DScoreWarningsList, ManualDScoreField } from './FgiRoutineShared';

function VaultOptionGrid({
  label,
  skills,
  selectedId,
  tone,
  onSelect,
  lockedCheck,
  renderMeta,
}: {
  label: string;
  skills: Skill[];
  selectedId: string | undefined;
  tone: 'VT' | 'MT';
  onSelect: (id: string | undefined) => void;
  lockedCheck?: (skill: Skill) => boolean;
  renderMeta: (skill: Skill, locked: boolean) => ReactNode;
}) {
  const { lang } = useApp();
  return (
    <Field label={label}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {skills.map((skill) => {
          const locked = lockedCheck ? lockedCheck(skill) : false;
          const active = selectedId === skill.id;
          return (
            <button
              key={skill.id}
              type="button"
              disabled={locked}
              data-tone={tone}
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
                  {renderMeta(skill, locked)}
                </span>
                <span className="kh-tag !h-5 !px-2 !text-xs font-extrabold tabular-nums" data-tone={tone}>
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
  return (
    <VaultOptionGrid
      label={label}
      skills={skills}
      selectedId={selectedId}
      tone="VT"
      onSelect={onSelect}
      renderMeta={(skill) => (
        <>
          {skill.gamMeta?.vaultGroup ? `Gr.${skill.gamMeta.vaultGroup}` : skill.codeNumber}
          {skill.gamMeta?.bonusHighlightedLevels?.includes(highlightKey) && (
            <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone="OK">★ +0.50</span>
          )}
        </>
      )}
    />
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
  return (
    <VaultOptionGrid
      label={label}
      skills={jumps}
      selectedId={selectedId}
      tone="MT"
      onSelect={onSelect}
      renderMeta={(skill) => (
        <>
          <span className="kh-tag !h-4 !px-1.5 !text-[10px]">M{skill.gamMeta?.mtMatrix ?? 1}</span>
          {skill.gamMeta?.bonusHighlightedLevels?.includes(bonusKey) && (
            <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone="OK">★ +0.50</span>
          )}
        </>
      )}
    />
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

export interface ScoringSystemSwitchConfig {
  value: 'FGI' | 'COP';
  fgiLabel: string;
  copLabel: string;
  onChange: (next: 'FGI' | 'COP') => void;
}

export interface FgiVaultPickerModalProps {
  kind: 'SILVER' | 'GOLD_BASE' | 'GOLD_AVANZATO' | 'GAM_GOLD' | 'GAM_SILVER' | 'GAM_MT';
  apparatus: 'VT' | 'MT';
  silverLevel?: SilverLevelId;
  silverAgeGroup?: SilverAgeGroup;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: Exclude<GamGoldLevel, 'A1'>;
  gamSilverLevel?: Exclude<GamSilverLevel, 'ECCELLENZA'>;
  gamSilverAgeGroup?: GamSilverAgeGroup;
  vault1Id: string | undefined;
  vault2Id: string | undefined;
  onChangeVault1: (id: string | undefined) => void;
  onChangeVault2: (id: string | undefined) => void;
  dResult: DScoreResult;
  shownD: number | undefined;
  scoringSystem?: ScoringSystemSwitchConfig;
  onClose: () => void;
}

/** Stacked picker modal for all FGI pair-vault and Mini-Trampolino modes. */
export function FgiVaultPickerModal({
  kind,
  apparatus,
  silverLevel,
  silverAgeGroup,
  goldLevel,
  gamGoldLevel,
  gamSilverLevel,
  gamSilverAgeGroup,
  vault1Id,
  vault2Id,
  onChangeVault1,
  onChangeVault2,
  dResult,
  shownD,
  scoringSystem,
  onClose,
}: FgiVaultPickerModalProps): ReactElement {
  const { t, lang } = useApp();
  const [filterOpen, setFilterOpen] = useState(false);

  let eyebrow: string | undefined;
  let bannerText: string | undefined;
  let bannerHint: string | undefined;
  let slot1Label = t.goldDscore.vault1;
  let slot2Label = t.goldDscore.vault2;
  let slot1Skills: Skill[] = [];
  let slot2Skills: Skill[] | undefined;
  let lockedCheck: ((skill: Skill) => boolean) | undefined;
  let renderMeta: (skill: Skill) => ReactNode = (skill) => skill.codeNumber;

  if (kind === 'SILVER' && silverLevel) {
    const { baseLevel, tier } = parseSilverLevel(silverLevel);
    const spec = getSilverVaultSpec(baseLevel, silverAgeGroup);
    const allVaults = getSilverSkillsForApparatus('VT', { baseLevel });
    eyebrow = fmt(t.silverDscore.pinnedBadge, { level: silverLevel });
    bannerText = spec.supplementaryMatCm
      ? t.silverDscore.vaultSpecLdJs
      : fmt(t.silverDscore.vaultSpecLine, { h: spec.matHeightCm, run: spec.maxRunUpMeters });
    bannerHint = tier === 'BASE' ? t.silverDscore.vaultBaseLockedHint : undefined;
    slot1Label = t.silverDscore.vaultJump1;
    slot2Label = t.silverDscore.vaultJump2;
    slot1Skills = allVaults.filter((s) => s.silverMeta?.row === 1);
    slot2Skills = allVaults.filter((s) => s.silverMeta?.row === 2);
    lockedCheck = (s) => tier === 'BASE' && (s.silverMeta?.column ?? 'A') === 'B';
    renderMeta = (s) => fmt(t.selector.silverCol, { col: s.silverMeta?.column ?? 'A' });
  } else if (kind === 'GOLD_BASE' && goldLevel) {
    const { level } = parseGoldLevel(goldLevel);
    const baseLevel: GoldBaseLevel = level === 'L4' || level === 'L5' ? level : 'L3';
    const allVaults = getGoldBaseSkillsForApparatus('VT', baseLevel);
    eyebrow = fmt(t.goldDscore.pinnedBaseBadge, { level: baseLevel });
    bannerText = fmt(t.goldDscore.vaultSpecGoldBase, { level: baseLevel });
    slot1Label = t.silverDscore.vaultJump1;
    slot2Label = t.silverDscore.vaultJump2;
    slot1Skills = allVaults.filter((s) => s.goldBaseMeta?.row === 1);
    slot2Skills = allVaults.filter((s) => s.goldBaseMeta?.row === 2);
    renderMeta = (s) => s.goldBaseMeta ? fmt(t.goldDscore.mandatoryRow, { n: s.goldBaseMeta.row }) : s.codeNumber;
  } else if (kind === 'GOLD_AVANZATO' && goldLevel) {
    const { level } = parseGoldLevel(goldLevel);
    const allVaults = getGoldAvanzatoSkillsForApparatus('VT', level);
    eyebrow = fmt(t.goldDscore.pinnedAvanzatoBadge, { level });
    bannerText = fmt(t.goldDscore.vaultSpecGoldAvanzato, { level });
    slot1Skills = allVaults;
    slot2Skills = allVaults;
    lockedCheck = (s) => level === 'L4' && Boolean(s.goldAvanzatoMeta?.isGrey);
    renderMeta = (s) => (
      <>
        {s.goldAvanzatoMeta ? s.goldAvanzatoMeta.rowLabel : s.codeNumber}
        {s.goldAvanzatoMeta?.hasBonusB && (
          <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone="OK">{t.selector.goldBonusB}</span>
        )}
      </>
    );
  } else if (kind === 'GAM_GOLD' && gamGoldLevel) {
    const vaults = getGamGoldSkillsForApparatus('VT', gamGoldLevel);
    eyebrow = fmt(t.gamDscore.pinnedGoldBadge, { level: gamGoldLevel });
    slot1Skills = vaults;
    if (gamGoldLevel === 'A5' || gamGoldLevel === 'A6') slot2Skills = vaults;
    renderMeta = (s) => (
      <>
        {s.gamMeta?.vaultGroup ? `Gr.${s.gamMeta.vaultGroup}` : s.codeNumber}
        {s.gamMeta?.bonusHighlightedLevels?.includes(gamGoldLevel) && (
          <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone="OK">★ +0.50</span>
        )}
      </>
    );
  } else if (kind === 'GAM_SILVER' && gamSilverLevel) {
    const vaults = getGamSilverSkillsForApparatus('VT', gamSilverLevel);
    eyebrow = fmt(t.gamDscore.pinnedSilverBadge, { level: gamSilverLevel });
    bannerText = silverVaultBannerText(gamSilverLevel, gamSilverAgeGroup, t.gamDscore);
    slot1Skills = vaults;
    renderMeta = (s) => (
      <>
        {s.gamMeta?.vaultGroup ? `Gr.${s.gamMeta.vaultGroup}` : s.codeNumber}
        {s.gamMeta?.bonusHighlightedLevels?.includes(gamSilverLevel) && (
          <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone="OK">★ +0.50</span>
        )}
      </>
    );
  } else if (kind === 'GAM_MT' && gamSilverLevel) {
    const jumps = getGamSilverSkillsForApparatus('MT', gamSilverLevel, { ageGroup: gamSilverAgeGroup });
    const bonusKey = getGamSilverMtBonusKey(gamSilverLevel, gamSilverAgeGroup ?? 'A1');
    eyebrow = fmt(t.gamDscore.pinnedSilverBadge, { level: gamSilverLevel });
    slot1Label = t.gamDscore.mtJump1;
    slot2Label = t.gamDscore.mtJump2;
    slot1Skills = jumps;
    slot2Skills = jumps;
    renderMeta = (s) => (
      <>
        <span className="kh-tag !h-4 !px-1.5 !text-[10px]">M{s.gamMeta?.mtMatrix ?? 1}</span>
        {s.gamMeta?.bonusHighlightedLevels?.includes(bonusKey) && (
          <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone="OK">★ +0.50</span>
        )}
      </>
    );
  }

  const meta = dResult.fgiMeta;
  const v1Text = meta?.vault1D !== null && meta?.vault1D !== undefined ? formatScore(meta.vault1D, lang, 2) : '–';
  const v2Text = meta?.vault2D !== null && meta?.vault2D !== undefined ? formatScore(meta.vault2D, lang, 2) : '–';
  const short1 = kind === 'GAM_MT' ? t.gamDscore.mtJump1 : t.goldDscore.vault1;
  const short2 = kind === 'GAM_MT' ? t.gamDscore.mtJump2 : t.goldDscore.vault2;

  return (
    <Modal
      wide
      tone={apparatus}
      onBack={onClose}
      onClose={onClose}
      eyebrow={eyebrow}
      title={t.routinesTab.chooseVaults}
      headerAction={scoringSystem ? (
        <FilterToggleButton
          open={filterOpen}
          onToggle={() => setFilterOpen((v) => !v)}
          label={t.common.filters}
        />
      ) : undefined}
      footer={(
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-extrabold tabular-nums">
            <span className="kh-tag !h-6 !px-2">{short1} {v1Text}</span>
            {slot2Skills && <span className="kh-tag !h-6 !px-2">{short2} {v2Text}</span>}
            <span className="kh-tag !h-6 !px-2" data-tone={apparatus}>
              D {shownD !== undefined ? formatScore(shownD, lang, 2) : '–'}
            </span>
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
      )}
    >
      {scoringSystem && (
        <Collapse open={filterOpen}>
          <div className="rounded-[var(--inner-radius)] border border-line bg-inset p-3 mb-3">
            <Field label={t.silverDscore.trackField}>
              <Segmented
                value={scoringSystem.value}
                label={t.silverDscore.trackField}
                tone={apparatus}
                onChange={scoringSystem.onChange}
                options={[
                  { value: 'FGI', label: scoringSystem.fgiLabel },
                  { value: 'COP', label: scoringSystem.copLabel },
                ]}
              />
            </Field>
          </div>
        </Collapse>
      )}

      <div className="space-y-4">
        {bannerText && (
          <div className="rounded-2xl border border-tone-border bg-tone-soft p-3 space-y-1" data-tone={apparatus}>
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.04em] text-tone-ink" data-tone-ink>
              <Info size={14} className="flex-none" aria-hidden="true" />
              <span>{t.silverDscore.vaultSpecTitle}</span>
            </div>
            <p className="text-xs font-semibold leading-snug text-ink">{bannerText}</p>
            {bannerHint && <p className="text-[11px] font-semibold leading-snug text-muted">{bannerHint}</p>}
          </div>
        )}

        {(meta?.vtBonusAwarded || dResult.warnings.length > 0) && (
          <div className="space-y-2">
            {meta?.vtBonusAwarded && (
              <div className="flex flex-wrap gap-1.5">
                <span className="kh-tag" data-tone="OK">
                  {kind === 'GAM_MT'
                    ? `★ +0.50 ${t.gamDscore.bonusTotalLabel} (${t.gamDscore.mtJump1})`
                    : `+0.50 ${t.gamDscore.bonusTotalLabel}`}
                </span>
              </div>
            )}
            <DScoreWarningsList warnings={dResult.warnings} />
          </div>
        )}

        <VaultOptionGrid
          label={slot1Label}
          skills={slot1Skills}
          selectedId={vault1Id}
          tone={apparatus}
          onSelect={onChangeVault1}
          lockedCheck={lockedCheck}
          renderMeta={renderMeta}
        />

        {slot2Skills && (
          <VaultOptionGrid
            label={slot2Label}
            skills={slot2Skills}
            selectedId={vault2Id}
            tone={apparatus}
            onSelect={onChangeVault2}
            lockedCheck={lockedCheck}
            renderMeta={renderMeta}
          />
        )}
      </div>
    </Modal>
  );
}

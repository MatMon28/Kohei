import { AlertTriangle, ChevronDown, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { isGoldAllieveProfile } from '../../context/appStorage';
import { removeById, restoreCompetition, upsert } from '../../context/actions';
import { DIFFICULTY_LETTERS } from '../../data/apparatus';
import { formatGoldLevelLabel, formatSilverLevelLabel, isEccellenzaLevel } from '../../data/fgiLevels';
import { calculateDScore, computeCompetitionAllAround, computeMeetRoutineDScore, effectiveDScore, validateTwoVaults } from '../../engine/dscore';
import type { Apparatus, Competition, CompetitionEvent, CompetitionVault, DifficultyLetter, SkillOverride, SkillOverrideStatus } from '../../types';
import { cn } from '../../utils/cn';
import { todayKey } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { getCompetitionCountdown, hasCompetitionScores } from '../../utils/itemStats';
import { fmt, formatScore, round3 } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Field, Segmented, Stepper, SwitchRow } from '../common/Controls';
import { DatePickerField } from '../common/DateTimeFields';
import { formatGamSilverLevelLabel } from '../common/GamProfileFields';
import { Modal } from '../common/Modal';
import { SearchPicker } from '../common/SearchPicker';
import { EmptyHint } from '../common/Tile';
import { useTargetItems } from '../common/targetItems';
import { FgiDeductionTags } from './GoldRoutineParts';
import { KeypadNumField, MultiStepKeypadModal } from './NumericKeypadModal';
import { SilverDeductionTags } from './SilverRoutineParts';

const OVERRIDE_STATUSES: SkillOverrideStatus[] = ['CREDITED', 'NOT_RECOGNIZED', 'NOT_EXECUTED', 'DOWNGRADED'];
const SILVER_OVERRIDE_STATUSES: SkillOverrideStatus[] = ['CREDITED', 'NOT_RECOGNIZED', 'NOT_EXECUTED'];

const blankEvent = (apparatus: Apparatus): CompetitionEvent => ({
  apparatus, fallCount: 0, routineMode: 'NONE', skillOverrides: [], vaults: apparatus === 'VT' ? [{}] : undefined,
});

/** Final = D + E − neutral deduction, once D and E are known. */
const total = (d: number | undefined, e: number | undefined, nd: number | undefined): number | undefined =>
  (d !== undefined && e !== undefined ? round3(d + e - (nd ?? 0)) : undefined);

/** VT: one vault = its score; two vaults (vault final) = the average of the two. */
function withVaults(event: CompetitionEvent, vaults: CompetitionVault[]): CompetitionEvent {
  if (vaults.length === 1) {
    const [vault] = vaults;
    return { ...event, vaults, dScore: vault.dScore, eScore: vault.eScore, neutralDeduction: vault.neutralDeduction, finalScore: vault.score };
  }
  const scores = vaults.map((vault) => vault.score);
  const average = scores.every((score) => score !== undefined) ? round3((scores[0]! + scores[1]!) / 2) : undefined;
  return { ...event, vaults, dScore: undefined, eScore: undefined, neutralDeduction: undefined, finalScore: average };
}

function ScoreFields({ apparatus, d, e, nd, score, scoreLabel, onChange }: {
  apparatus: Apparatus; d?: number; e?: number; nd?: number; score?: number; scoreLabel: string;
  onChange: (change: { d?: number; e?: number; nd?: number; score?: number }, recompute: boolean) => void;
}) {
  const { t } = useApp();
  const [openStep, setOpenStep] = useState<'d' | 'e' | 'nd' | 'score' | null>(null);
  return (
    <>
      <div className="grid grid-cols-4 gap-1.5">
        {([['d', t.comp.d, d], ['e', t.comp.e, e], ['nd', t.comp.ndShort, nd]] as const).map(([key, label, value]) => (
          <div key={key} className="min-w-0">
            <span className="mb-1 block truncate text-[0.625rem] font-extrabold uppercase tracking-[0.05em] text-muted" title={key === 'nd' ? t.comp.nd : label}>{label}</span>
            <KeypadNumField
              size="sm"
              className="w-full !px-2"
              value={value}
              onChange={() => {}}
              onOpen={() => setOpenStep(key)}
              label={key === 'nd' ? t.comp.nd : label}
              ariaLabel={key === 'nd' ? t.comp.nd : label}
              placeholder="0.0"
              allowDecimal
              min={0}
              max={30}
              tone={apparatus}
            />
          </div>
        ))}
        <div className="min-w-0">
          <span className="mb-1 block truncate text-[0.625rem] font-extrabold uppercase tracking-[0.05em] text-muted" title={scoreLabel}>{scoreLabel}</span>
          <KeypadNumField
            size="sm"
            className="w-full !bg-tone !px-2 font-extrabold !text-tone-ink [&>span]:font-extrabold"
            value={score}
            onChange={() => {}}
            onOpen={() => setOpenStep('score')}
            label={scoreLabel}
            ariaLabel={scoreLabel}
            placeholder="0.0"
            allowDecimal
            min={0}
            max={30}
            tone={apparatus}
          />
        </div>
      </div>
      {openStep && (
        <MultiStepKeypadModal
          title={scoreLabel}
          tone={apparatus}
          initialStepKey={openStep}
          steps={[
            { key: 'd', label: t.comp.d, value: d, allowDecimal: true, min: 0, max: 30, placeholder: '0.0' },
            { key: 'e', label: t.comp.e, value: e, allowDecimal: true, min: 0, max: 30, placeholder: '0.0' },
            { key: 'nd', label: t.comp.ndShort, value: nd, allowDecimal: true, min: 0, max: 30, placeholder: '0.0' },
            { key: 'score', label: scoreLabel, value: score, allowDecimal: true, min: 0, max: 30, placeholder: '0.0' },
          ]}
          onSave={(vals) => {
            const deNdUnchanged = vals.d === d && vals.e === e && vals.nd === nd;
            const recompute = !((deNdUnchanged && vals.score !== score) || vals.d === undefined || vals.e === undefined);
            onChange({ d: vals.d, e: vals.e, nd: vals.nd, score: vals.score }, recompute);
          }}
          onClose={() => setOpenStep(null)}
        />
      )}
    </>
  );
}

/** Scores, routine / vault traceability and per-meet skill credit for one competed event. */
function EventEditor({ event, isDropped, isFuture, onChange }: {
  event: CompetitionEvent;
  isDropped?: boolean;
  isFuture: boolean;
  onChange: (event: CompetitionEvent) => void;
}) {
  const { state, t, lang, apparatusName, openModal, skillName, resolveSkill, allSkills } = useApp();
  const items = useTargetItems(event.apparatus);
  const isVT = event.apparatus === 'VT';
  const vaults = event.vaults ?? [{}];
  const routine = event.routineId ? state.routines.find((entry) => entry.id === event.routineId) : undefined;
  const [manualDEdited, setManualDEdited] = useState(false);
  const [overridesOpen, setOverridesOpen] = useState(false);
  const [openOverrideSlotId, setOpenOverrideSlotId] = useState<string | null>(null);

  const computeRoutineD = (targetRoutine: NonNullable<typeof routine>, overrides: SkillOverride[], fallCount: number): number | undefined =>
    computeMeetRoutineDScore(targetRoutine, allSkills, overrides, fallCount);

  const engineD = routine ? computeRoutineD(routine, event.skillOverrides, event.fallCount) : undefined;
  const isFgiRoutine = Boolean(
    routine && (routine.track === 'SILVER' || routine.goldProgram || routine.gamGoldLevel || routine.gamSilverLevel),
  );
  const allowsDowngrade = Boolean(
    routine &&
    (routine.track !== 'SILVER' || isEccellenzaLevel(routine.silverLevel) || routine.gamSilverLevel === 'ECCELLENZA') &&
    !routine.goldProgram &&
    !routine.gamGoldLevel,
  );
  const fgiResult = !isFuture && isFgiRoutine && routine
    ? calculateDScore(routine, allSkills, {
      discipline: routine.discipline,
      category: routine.category,
      overrides: event.skillOverrides,
      hasFall: event.fallCount > 0,
    })
    : undefined;

  const attach = (routineId: string | undefined) => {
    setManualDEdited(false);
    const nextRoutine = routineId ? state.routines.find((entry) => entry.id === routineId) : undefined;
    const nextD = !isFuture && nextRoutine ? computeRoutineD(nextRoutine, [], event.fallCount) : event.dScore;
    onChange({
      ...event,
      routineId,
      routineMode: routineId ? 'SAVED' : 'NONE',
      skillOverrides: [],
      dScore: isFuture ? event.dScore : nextD,
      finalScore: !isFuture && nextD !== undefined && event.eScore !== undefined
        ? total(nextD, event.eScore, event.neutralDeduction)
        : event.finalScore,
    });
  };
  const setOverride = (slotId: string, skillId: string, status: SkillOverrideStatus, downgradedTo?: DifficultyLetter) => {
    const rest = event.skillOverrides.filter((override) => override.slotId !== slotId);
    let resolvedLetter = downgradedTo;
    if (status === 'DOWNGRADED' && !resolvedLetter) {
      const baseLetter = resolveSkill(skillId)?.difficultyLetter;
      const idx = baseLetter ? DIFFICULTY_LETTERS.indexOf(baseLetter) : -1;
      resolvedLetter = idx > 0 ? DIFFICULTY_LETTERS[idx - 1] : 'A';
    }
    const skillOverrides = status === 'CREDITED'
      ? rest
      : [...rest, { slotId, skillId, status, ...(status === 'DOWNGRADED' ? { downgradedTo: resolvedLetter } : {}) }];
    const nextD = routine && !manualDEdited ? computeRoutineD(routine, skillOverrides, event.fallCount) : event.dScore;
    onChange({
      ...event,
      skillOverrides,
      routineMode: skillOverrides.length ? 'MODIFIED' : 'SAVED',
      dScore: nextD,
      finalScore: nextD !== undefined && event.eScore !== undefined ? total(nextD, event.eScore, event.neutralDeduction) : event.finalScore,
    });
  };
  const patchVault = (index: number, change: { d?: number; e?: number; nd?: number; score?: number }, recompute: boolean) => {
    const next = vaults.map((vault, i): CompetitionVault => (i === index
      ? { ...vault, dScore: change.d, eScore: change.e, neutralDeduction: change.nd, score: recompute ? total(change.d, change.e, change.nd) ?? change.score : change.score }
      : vault));
    onChange(withVaults(event, next));
  };

  return (
    <section data-tone={event.apparatus} className="kh-tile p-3 space-y-3">
      <div className="flex items-center gap-2" data-tone-ink>
        <span className="kh-tile-icon !size-8" data-tone-ink>
          <ApparatusIcon apparatus={event.apparatus} size={19} />
        </span>
        <span className="min-w-0 flex-1 truncate text-base font-extrabold leading-tight" data-tone-ink>
          {apparatusName(event.apparatus)}
        </span>
        {!isFuture && isDropped && (
          <span className="kh-inner rounded-full px-2 py-0.5 text-[10px] font-extrabold">{t.comp.droppedEvent}</span>
        )}
        {!isFuture && (
          <span className={cn('text-lg font-extrabold tabular-nums', isDropped && 'opacity-50 line-through')} data-tone-ink>
            {formatScore(event.finalScore, lang, 3)}
          </span>
        )}
      </div>

      {isVT ? (
        <>
          <Segmented
            onTile
            value={String(vaults.length)}
            label={t.comp.vaultCount}
            options={[{ value: '1', label: t.comp.oneVault }, { value: '2', label: t.comp.twoVaults }]}
            onChange={(value) => onChange(withVaults(event, value === '2' ? [vaults[0], vaults[1] ?? {}] : [vaults[0]]))}
          />
          {vaults.map((vault, index) => {
            const saved = vault.vaultRoutineId ? state.routines.find((entry) => entry.id === vault.vaultRoutineId) : undefined;
            const setVault = (vaultRoutineId: string | undefined) => {
              const picked = vaultRoutineId ? state.routines.find((entry) => entry.id === vaultRoutineId) : undefined;
              const autoD = !isFuture && picked
                ? effectiveDScore(picked, allSkills, { discipline: picked.discipline, category: picked.category })
                : vault.dScore;
              const nextVaults = vaults.map((entry, i) => (i === index
                ? {
                  ...entry,
                  vaultRoutineId,
                  dScore: isFuture ? entry.dScore : autoD,
                  score: !isFuture ? total(autoD, entry.eScore, entry.neutralDeduction) ?? entry.score : entry.score,
                }
                : entry));
              onChange(withVaults(event, nextVaults));
            };
            return (
              <div key={index} className="kh-inner space-y-2 p-2.5">
                <div className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">{fmt(t.comp.vaultN, { n: index + 1 })}</div>
                {saved ? (
                  <div className="flex items-center gap-2 rounded-xl bg-inset p-2 pl-3">
                    <span className="min-w-0 flex-1 truncate text-[0.875rem] font-bold">{saved.name}</span>
                    <button type="button" className="kh-btn pressable !bg-card" data-size="sm" onClick={() => setVault(undefined)}>{t.comp.detach}</button>
                  </div>
                ) : (
                  <SearchPicker
                    items={items.vaults}
                    placeholder={t.comp.searchVault}
                    onPick={setVault}
                    onCreate={(name) => openModal({ type: 'vault', name, stacked: true, onSaved: setVault })}
                  />
                )}
                {!isFuture && (
                  <ScoreFields
                    apparatus={event.apparatus}
                    d={vault.dScore}
                    e={vault.eScore}
                    nd={vault.neutralDeduction}
                    score={vault.score}
                    scoreLabel={t.common.total}
                    onChange={(change, recompute) => patchVault(index, change, recompute)}
                  />
                )}
              </div>
            );
          })}
          {!isFuture && vaults.length === 2 && (() => {
            const v1 = vaults[0]?.vaultRoutineId ? state.routines.find((e) => e.id === vaults[0].vaultRoutineId) : undefined;
            const v2 = vaults[1]?.vaultRoutineId ? state.routines.find((e) => e.id === vaults[1].vaultRoutineId) : undefined;
            const vtWarnings = validateTwoVaults(v1?.vaultGroup, v2?.vaultGroup);
            return (
              <>
                {vtWarnings.length > 0 && (
                  <div data-tone="FAIL" className="flex items-center gap-2 rounded-2xl bg-tone px-3 py-2 text-xs font-bold text-tone-ink">
                    <AlertTriangle size={14} className="flex-none" aria-hidden="true" />
                    <span>{t.dscore.warnings.VT_SAME_GROUP_WARNING}</span>
                  </div>
                )}
                <div className="kh-inner flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-[0.8125rem] font-bold">{t.comp.average} · {t.comp.final}</span>
                  <span className="text-lg font-extrabold tabular-nums">{formatScore(event.finalScore, lang, 3)}</span>
                </div>
              </>
            );
          })()}
        </>
      ) : (
        <div className="kh-inner p-2">
          {routine ? (
            <div className="flex flex-wrap items-center gap-2 px-1 py-0.5">
              <span className="min-w-0 flex-1 truncate text-[0.875rem] font-bold">{routine.name}</span>
              {routine.discipline === 'WAG' && routine.track === 'SILVER' && routine.silverLevel && (
                <span className="kh-tag !h-6 !px-2 !text-[11px] font-extrabold">
                  {fmt(isEccellenzaLevel(routine.silverLevel) ? t.goldDscore.pinnedEccellenzaBadge : t.silverDscore.pinnedBadge, { level: formatSilverLevelLabel(routine.silverLevel) })}
                </span>
              )}
              {routine.goldProgram && routine.goldLevel && (
                <span className="kh-tag !h-6 !px-2 !text-[11px] font-extrabold">
                  {fmt(routine.goldProgram === 'BASE' ? t.goldDscore.pinnedBaseBadge : t.goldDscore.pinnedAvanzatoBadge, { level: formatGoldLevelLabel(routine.goldLevel) })}
                </span>
              )}
              {routine.discipline === 'MAG' && routine.gamGoldLevel && (
                <span className="kh-tag !h-6 !px-2 !text-[11px] font-extrabold">
                  {fmt(t.gamDscore.pinnedGoldBadge, { level: routine.gamGoldLevel })}
                </span>
              )}
              {routine.discipline === 'MAG' && routine.gamSilverLevel && (
                <span className="kh-tag !h-6 !px-2 !text-[11px] font-extrabold">
                  {fmt(t.gamDscore.pinnedSilverBadge, { level: formatGamSilverLevelLabel(routine.gamSilverLevel) })}
                </span>
              )}
              {!isFuture && engineD !== undefined && event.dScore !== engineD && (
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  onClick={() => {
                    setManualDEdited(false);
                    onChange({
                      ...event,
                      dScore: engineD,
                      finalScore: event.eScore !== undefined ? total(engineD, event.eScore, event.neutralDeduction) : event.finalScore,
                    });
                  }}
                >
                  <RotateCcw size={13} /> {t.dscore.recalculate}
                </button>
              )}
              <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => attach(undefined)}>{t.comp.detach}</button>
            </div>
          ) : (
            <SearchPicker
              items={items.routines}
              placeholder={t.comp.searchRoutine}
              onPick={attach}
              onCreate={(name) => openModal({ type: 'routine', apparatus: event.apparatus, name, stacked: true, onSaved: attach })}
            />
          )}
        </div>
      )}

      {!isFuture && (
        <>
          {!isVT && (
            <div className="kh-inner p-2.5">
              <ScoreFields
                apparatus={event.apparatus}
                d={event.dScore}
                e={event.eScore}
                nd={event.neutralDeduction}
                score={event.finalScore}
                scoreLabel={t.comp.final}
                onChange={(change, recompute) => {
                  if (change.d !== event.dScore) setManualDEdited(true);
                  onChange({
                    ...event,
                    dScore: change.d,
                    eScore: change.e,
                    neutralDeduction: change.nd,
                    finalScore: recompute ? total(change.d, change.e, change.nd) ?? change.score : change.score,
                  });
                }}
              />
            </div>
          )}

          <div className="kh-inner flex flex-wrap items-end gap-x-4 gap-y-2 p-2.5">
            <Field label={t.comp.falls}>
              <Stepper
                value={event.fallCount}
                onChange={(fallCount) => {
                  const nextD = routine && !manualDEdited
                    ? computeRoutineD(routine, event.skillOverrides, fallCount)
                    : event.dScore;
                  onChange({
                    ...event,
                    fallCount,
                    dScore: nextD,
                    finalScore: nextD !== undefined && event.eScore !== undefined
                      ? total(nextD, event.eScore, event.neutralDeduction)
                      : event.finalScore,
                  });
                }}
                max={9}
                label={t.comp.falls}
              />
            </Field>
            <Field label={t.common.placement}>
              <KeypadNumField
                size="sm"
                className="w-20"
                value={event.placement}
                placeholder="#"
                label={t.common.placement}
                ariaLabel={t.common.placement}
                min={1}
                max={999}
                tone={event.apparatus}
                onChange={(placement) => onChange({ ...event, placement: placement ? Math.round(placement) : undefined })}
              />
            </Field>
          </div>

          <div className="kh-inner p-2">
            <textarea
              className="kh-input"
              data-size="sm"
              rows={1}
              value={event.notes ?? ''}
              placeholder={t.common.notes}
              aria-label={`${t.common.notes} · ${apparatusName(event.apparatus)}`}
              style={{ minHeight: '2.75rem', paddingTop: '0.625rem' }}
              onChange={(change) => onChange({ ...event, notes: change.target.value || undefined })}
            />
          </div>

          {!isVT && routine && routine.slots.length > 0 && (
            <div>
              <button
                type="button"
                className="pressable flex w-full items-center justify-between gap-2 rounded-2xl bg-[color-mix(in_srgb,var(--tone-ink)_10%,transparent)] px-3 py-2 text-left text-xs font-extrabold text-tone-ink"
                aria-expanded={overridesOpen}
                onClick={() => setOverridesOpen((open) => !open)}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{t.comp.overrides}</span>
                  {event.skillOverrides.length > 0 && (
                    <span className="kh-inner rounded-full px-2 py-0.5 text-[10px] font-extrabold text-ink">
                      {fmt(t.comp.overridesCount, { n: event.skillOverrides.length })}
                    </span>
                  )}
                </span>
                <ChevronDown size={14} className={cn('flex-none transition-transform duration-200', overridesOpen && 'rotate-180')} aria-hidden="true" />
              </button>
              <Collapse open={overridesOpen}>
                <div className="kh-inner mt-2 space-y-2 p-2.5">
                  <p className="text-xs font-medium text-muted">{t.comp.overridesHint}</p>
                  <ul className="space-y-1">
                    {[...routine.slots].sort((a, b) => a.order - b.order).map((slot, index) => {
                      const skill = resolveSkill(slot.skillId);
                      const override = event.skillOverrides.find((entry) => entry.slotId === slot.slotId);
                      const status = override?.status ?? 'CREDITED';
                      const isOpen = openOverrideSlotId === slot.slotId;
                      return (
                        <li key={slot.slotId}>
                          <div className="flex items-center gap-2">
                            <span className="w-4 flex-none text-center text-xs font-extrabold tabular-nums text-muted">{index + 1}</span>
                            <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-bold">{skill ? skillName(skill) : t.common.deletedItem}</span>
                            <button
                              type="button"
                              className="kh-chip pressable !min-h-7 !px-2.5 !text-xs flex-none"
                              data-tone={status === 'CREDITED' ? 'OK' : status === 'DOWNGRADED' ? 'PB' : 'FAIL'}
                              aria-expanded={isOpen}
                              aria-label={`${t.comp.overrides} · ${index + 1}`}
                              onClick={() => setOpenOverrideSlotId(isOpen ? null : slot.slotId)}
                            >
                              <span>{status === 'DOWNGRADED' && override?.downgradedTo ? `${t.comp.DOWNGRADED} → ${override.downgradedTo}` : t.comp[status]}</span>
                              <ChevronDown size={12} className={cn('transition-transform duration-200', isOpen && 'rotate-180')} aria-hidden="true" />
                            </button>
                          </div>
                          <Collapse open={isOpen}>
                            <div className="mt-1.5 space-y-2 rounded-xl bg-inset p-2">
                              <div className="flex flex-wrap gap-1.5">
                                {(allowsDowngrade ? OVERRIDE_STATUSES : SILVER_OVERRIDE_STATUSES).map((entry) => (
                                  <button
                                    key={entry}
                                    type="button"
                                    className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                                    data-tone={entry === 'CREDITED' ? 'OK' : entry === 'DOWNGRADED' ? 'PB' : 'FAIL'}
                                    aria-pressed={status === entry}
                                    onClick={() => {
                                      setOverride(slot.slotId, slot.skillId, entry, entry === 'DOWNGRADED' ? override?.downgradedTo : undefined);
                                      if (entry !== 'DOWNGRADED') setOpenOverrideSlotId(null);
                                    }}
                                  >
                                    {t.comp[entry]}
                                  </button>
                                ))}
                              </div>
                              {allowsDowngrade && status === 'DOWNGRADED' && (
                                <div className="flex flex-wrap gap-1">
                                  {DIFFICULTY_LETTERS.map((letter) => (
                                    <button
                                      key={letter}
                                      type="button"
                                      className="kh-chip pressable !min-h-7 !px-2 !text-xs"
                                      data-tone="PB"
                                      aria-pressed={override?.downgradedTo === letter}
                                      onClick={() => {
                                        setOverride(slot.slotId, slot.skillId, 'DOWNGRADED', letter);
                                        setOpenOverrideSlotId(null);
                                      }}
                                    >
                                      {letter}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </Collapse>
                        </li>
                      );
                    })}
                  </ul>
                  {fgiResult?.silverDeductions && fgiResult.silverDeductions.length > 0 && (
                    <SilverDeductionTags deductions={fgiResult.silverDeductions} />
                  )}
                  {fgiResult?.fgiDeductions && fgiResult.fgiDeductions.length > 0 && (
                    <FgiDeductionTags deductions={fgiResult.fgiDeductions} />
                  )}
                  {fgiResult && fgiResult.warnings.length > 0 && (
                    <ul className="space-y-1">
                      {fgiResult.warnings.map((codeKey) => (
                        <li key={codeKey} className="flex items-start gap-1.5 text-xs font-semibold text-fail-accent">
                          <AlertTriangle size={14} className="mt-0.5 flex-none" aria-hidden="true" />
                          <span>{t.dscore.warnings[codeKey]}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Collapse>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/**
 * New / edit meet: all competed events are selected right away, the Team | Individual context is set once
 * per meet, and every score is entered immediately. The All-Around total is the sum of the event finals.
 */
export function MeetModal({ meetId, dockId, onClose }: { meetId?: string; dockId?: string; onClose: () => void }) {
  const { state, mutate, t, lang, apparatusList, code, apparatusName, confirm } = useApp();
  const existing = meetId ? state.competitions.find((meet) => meet.id === meetId) : undefined;
  const hiddenSet = new Set(state.settings.hiddenApparatus ?? []);
  const OPTIONAL_HIDDEN: readonly Apparatus[] = ['SB', 'MT'];
  const meetApparatusChoices = apparatusList.filter(
    (ap) => !OPTIONAL_HIDDEN.includes(ap) || !hiddenSet.has(ap) || existing?.events.some((e) => e.apparatus === ap),
  );
  const today = todayKey();
  const [name, setName] = useState(existing?.name ?? '');
  const [date, setDate] = useState(existing?.date ?? today);
  const [location, setLocation] = useState(existing?.location ?? '');
  const [context, setContext] = useState<Competition['competitionContext']>(existing?.competitionContext ?? 'INDIVIDUAL');
  const [events, setEvents] = useState<CompetitionEvent[]>(existing?.events ?? meetApparatusChoices.map(blankEvent));
  const [aaPlacement, setAaPlacement] = useState<number | undefined>(existing?.allAroundPlacement);
  const [trackRoutines, setTrackRoutines] = useState<boolean>(existing?.trackRoutines ?? false);

  const isFuture = date > today;
  const meetDiscipline = existing?.discipline ?? state.profile?.discipline ?? 'MAG';
  const meetCategory = existing?.category ?? state.profile?.category ?? 'SENIOR';
  const meetGoldLevel = existing?.goldLevel ?? (isGoldAllieveProfile(state.profile) ? state.profile?.goldLevel : undefined);

  const ordered = apparatusList.flatMap((apparatus) => events.filter((event) => event.apparatus === apparatus));
  const { allAroundTotal: aaTotal, droppedApparatus } = computeCompetitionAllAround(ordered, {
    discipline: meetDiscipline,
    category: meetCategory,
    goldLevel: meetGoldLevel,
    competitionContext: context,
  });
  const countdown = isFuture ? getCompetitionCountdown(date, today) : null;
  const countdownMain = countdown
    ? (countdown.daysLeft === 1 ? t.comp.daysLeftOne : fmt(t.comp.daysLeft, { n: countdown.daysLeft }))
    : '';
  const countdownBreakdown = countdown && countdown.weeks > 0
    ? (countdown.remDays > 0
      ? fmt(t.comp.weeksDaysShort, { w: countdown.weeks, d: countdown.remDays })
      : fmt(t.comp.weeksShort, { w: countdown.weeks }))
    : null;

  const toggle = (apparatus: Apparatus) => setEvents((list) => (list.some((event) => event.apparatus === apparatus)
    ? list.filter((event) => event.apparatus !== apparatus) : [...list, blankEvent(apparatus)]));

  const save = () => {
    const meet: Competition = {
      id: existing?.id ?? uid(),
      name: name.trim(),
      date,
      location: location.trim() || undefined,
      discipline: meetDiscipline,
      category: meetCategory,
      goldLevel: meetGoldLevel,
      regionalProgram: existing?.regionalProgram,
      gamGoldLevel: existing?.gamGoldLevel,
      gamSilverLevel: existing?.gamSilverLevel,
      competitionContext: context,
      events: ordered,
      allAroundTotal: isFuture ? 0 : aaTotal,
      allAroundPlacement: isFuture ? undefined : (aaPlacement ? Math.round(aaPlacement) : undefined),
      trackRoutines,
      trackingStartedAt: trackRoutines ? (existing?.trackingStartedAt ?? today) : existing?.trackingStartedAt,
    };
    mutate((s) => ({ ...s, competitions: upsert(s.competitions, meet) }));
    onClose();
  };
  const remove = async () => {
    if (!existing) return;
    if (await confirm({ title: t.confirm.deleteTitle, message: fmt(t.comp.deleteMsg, { name: existing.name }) })) {
      mutate((s) => ({ ...s, competitions: removeById(s.competitions, existing.id) }));
      offerRemovalUndo(() => mutate((s) => restoreCompetition(s, existing)), { label: t.common.deleted });
      onClose();
    }
  };

  const { dirty } = useUnsavedGuard({
    name,
    date,
    location,
    context,
    events,
    aaPlacement,
    trackRoutines,
  });

  return (
    <Modal title={existing ? t.comp.editMeet : t.comp.newMeet} onClose={onClose} tone="PB" wide dockId={dockId}
      unsaved={{ dirty, onSave: save, canSave: Boolean(name.trim()) }}
      footer={(
        <div className="flex items-center gap-2">
          {existing && <button type="button" className="kh-btn pressable" data-variant="danger" onClick={() => void remove()} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={17} /></button>}
          {isFuture ? (
            <div className="min-w-0 flex-1 leading-tight">
              <div className="text-[0.625rem] font-extrabold uppercase tracking-[0.06em] text-muted">{t.comp.untilMeet}</div>
              <div className="truncate text-lg font-extrabold tabular-nums">
                {countdownMain}
                {countdownBreakdown && (
                  <>
                    <span className="text-muted" aria-hidden="true"> · </span>
                    <span>{countdownBreakdown}</span>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="min-w-0 flex-1 leading-tight">
              <div className="text-[0.625rem] font-extrabold uppercase tracking-[0.06em] text-muted">{t.comp.aaTotal}</div>
              <div className="text-xl font-extrabold tabular-nums">{formatScore(aaTotal, lang, 3)}</div>
            </div>
          )}
          <button type="button" className="kh-btn pressable px-8" data-variant="tone" data-size="lg" disabled={!name.trim()} onClick={save} title={name.trim() ? undefined : t.comp.needName}>{t.common.save}</button>
        </div>
      )}>
      <div className="space-y-4">
        <Field label={t.comp.meetName}>
          <input className="kh-input" value={name} onChange={(event) => setName(event.target.value)} placeholder={t.comp.meetNamePlaceholder} maxLength={90} aria-label={t.comp.meetName} autoFocus={!existing} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.common.date}>
            <DatePickerField value={date} onChange={setDate} label={t.common.date} />
          </Field>
          <Field label={t.common.location}>
            <input className="kh-input" value={location} onChange={(event) => setLocation(event.target.value)} placeholder={t.comp.locationPlaceholder} maxLength={60} aria-label={t.common.location} />
          </Field>
        </div>
        <Field label={t.comp.context}>
          <Segmented value={context} onChange={setContext} label={t.comp.context}
            options={[{ value: 'INDIVIDUAL', label: t.comp.INDIVIDUAL }, { value: 'TEAM', label: t.comp.TEAM }]} />
        </Field>
        {!isFuture && (
          <Field label={t.comp.aaPlacement}>
            <KeypadNumField className="max-w-36" value={aaPlacement} onChange={setAaPlacement} placeholder="#" label={t.comp.aaPlacement} ariaLabel={t.comp.aaPlacement} min={1} max={999} tone="PB" />
          </Field>
        )}
        {(isFuture || !hasCompetitionScores({ events })) && (
          <div className="rounded-2xl bg-inset px-3.5 py-3">
            <SwitchRow label={t.comp.trackRoutines} checked={trackRoutines} onChange={setTrackRoutines} />
          </div>
        )}
        <Field label={t.comp.events}>
          <div role="group" aria-label={t.comp.events} className="flex flex-wrap gap-2">
            {meetApparatusChoices.map((apparatus) => (
              <button
                key={apparatus}
                type="button"
                className="kh-ap-circle pressable"
                data-tone={apparatus}
                aria-pressed={events.some((event) => event.apparatus === apparatus)}
                aria-label={`${code(apparatus)} · ${apparatusName(apparatus)}`}
                title={apparatusName(apparatus)}
                onClick={() => toggle(apparatus)}
              >
                <ApparatusIcon apparatus={apparatus} size={18} />
              </button>
            ))}
          </div>
        </Field>

        {(!isFuture || trackRoutines) && (
          ordered.length ? ordered.map((event) => (
            <EventEditor
              key={event.apparatus}
              event={event}
              isDropped={event.apparatus === droppedApparatus}
              isFuture={isFuture}
              onChange={(next) => setEvents((list) => list.map((entry) => (entry.apparatus === next.apparatus ? next : entry)))}
            />
          )) : <EmptyHint variant="inset">{t.comp.noEvents}</EmptyHint>
        )}
      </div>
    </Modal>
  );
}

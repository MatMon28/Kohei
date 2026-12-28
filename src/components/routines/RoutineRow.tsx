import { AlertTriangle, Archive, ArchiveRestore, Copy, Pencil, Trash2, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { deleteRoutine, restoreRoutineBundle, snapshotRoutineDelete, upsert } from '../../context/actions';
import { formatGoldLevelLabel, formatSilverLevelLabel, isEccellenzaElementCappedAtC, isEccellenzaLevel } from '../../data/fgiLevels';
import { calculateDScore, resolveScoreTileCoherence } from '../../engine/dscore';
import type { Routine } from '../../types';
import type { UAttempt } from '../../utils/attempts';
import { uid } from '../../utils/ids';
import { fmt, formatScore } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { CollapsibleHistory } from '../common/AttemptParts';
import { formatGamSilverLevelLabel } from '../common/GamProfileFields';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { VaultGroupLabel } from '../common/targetItems';
import { EmptyHint, ExpandRow } from '../common/Tile';
import { FgiDeductionTags } from '../modals/GoldRoutineParts';
import { GoldColBadge } from '../modals/GoldSelectorParts';
import { SilverCompositionChips, SilverDeductionTags } from '../modals/SilverRoutineParts';
import { SilverColBadge } from '../modals/SilverSelectorParts';

/** A saved routine: compressed name + D-score, expanded elements / notes / actions / history. */
export function RoutineRow({ routine, attempts }: { routine: Routine; attempts: UAttempt[] }) {
  const { state, isCoach, t, lang, mutate, openModal, confirm, skillName, resolveSkill, allSkills, groupSessionView } = useApp();
  const readOnly = Boolean(groupSessionView?.lockApparatusTab);
  const [open, setOpen] = useState(false);
  const engine = useMemo(
    () => calculateDScore(routine, allSkills, { discipline: routine.discipline, category: routine.category }),
    [routine, allSkills],
  );
  const { totalIncoherent } = resolveScoreTileCoherence(routine, engine);
  const ov = routine.dScoreOverrides;
  const fmtBreakdown = (
    value: number | null | undefined,
    overrideValue: number | undefined,
    withPlus = false,
  ): string => {
    if (totalIncoherent && overrideValue === undefined) return '--';
    const text = formatScore(value ?? undefined, lang, 2);
    if (!withPlus || value === null || value === undefined || text === '–' || text === '--') return text;
    return `+${text}`;
  };
  const d =
    routine.useManualDScore && routine.manualDScore !== undefined
      ? routine.manualDScore
      : engine.status === 'OK' && engine.total !== null
        ? engine.total
        : routine.manualDScore;
  const slots = useMemo(() => [...routine.slots].sort((a, b) => a.order - b.order), [routine.slots]);
  const isSilver = routine.track === 'SILVER' && routine.discipline === 'WAG';
  const isEccellenza = isSilver && isEccellenzaLevel(routine.silverLevel);
  const isPureSilver = isSilver && !isEccellenza;
  const isGoldAllieve = !isSilver && routine.discipline === 'WAG' && routine.category === 'ALLIEVE' && Boolean(routine.goldProgram && routine.goldLevel);
  const isGamGold = routine.discipline === 'MAG' && (routine.track ?? 'GOLD') === 'GOLD' && Boolean(routine.gamGoldLevel);
  const isGamSilver = routine.discipline === 'MAG' && routine.track === 'SILVER' && Boolean(routine.gamSilverLevel);
  const isGamRoutine = isGamGold || isGamSilver;
  const isGamEccellenza = isGamSilver && routine.gamSilverLevel === 'ECCELLENZA';
  const usesPairVault = isPureSilver || isGoldAllieve || (isGamGold && (routine.gamGoldLevel === 'A5' || routine.gamGoldLevel === 'A6'));
  const isMtRoutine = routine.apparatus === 'MT' && isGamSilver;

  const edit = () => openModal(routine.isVault ? { type: 'vault', routineId: routine.id } : { type: 'routine', routineId: routine.id });
  const duplicate = () => {
    const copy: Routine = {
      ...routine, id: uid(), name: `${routine.name} (${t.common.copySuffix})`, isArchived: false, updatedAt: new Date().toISOString(),
      slots: routine.slots.map((slot) => ({ ...slot, slotId: uid() })),
    };
    mutate((s) => ({ ...s, routines: [...s.routines, copy] }));
  };
  const toggleArchive = () => {
    const now = new Date().toISOString();
    mutate((s) => ({ ...s, routines: upsert(s.routines, { ...routine, isArchived: !routine.isArchived, updatedAt: now }) }));
  };
  const remove = async () => {
    if (await confirm({ title: t.confirm.deleteTitle, message: fmt(t.routinesTab.deleteRoutineMsg, { name: routine.name, n: attempts.length }) })) {
      const snap = snapshotRoutineDelete(state, routine.id);
      mutate((s) => deleteRoutine(s, routine.id));
      if (snap) {
        offerRemovalUndo(() => mutate((s) => restoreRoutineBundle(s, snap)), { label: t.common.deleted });
      }
    }
  };

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)} className={routine.isArchived ? 'opacity-75' : undefined}
      trailing={!isCoach ? (
        <button
          type="button"
          className="kh-mini-btn pressable"
          onClick={() => openModal({ type: 'quickStats', kind: 'routine', targetId: routine.id })}
          aria-label={t.quickStats.buttonLabel}
          title={t.quickStats.buttonLabel}
        >
          <TrendingUp size={15} />
        </button>
      ) : undefined}
      header={(
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{routine.name}</span>
            {isSilver && routine.silverLevel && (
              <span className="kh-tag !h-6 flex-none !px-2 !text-[0.6875rem] font-extrabold">
                {fmt(isEccellenza ? t.goldDscore.pinnedEccellenzaBadge : t.silverDscore.pinnedBadge, { level: formatSilverLevelLabel(routine.silverLevel) })}
              </span>
            )}
            {isGoldAllieve && routine.goldLevel && (
              <span className="kh-tag !h-6 flex-none !px-2 !text-[0.6875rem] font-extrabold">
                {fmt(routine.goldProgram === 'BASE' ? t.goldDscore.pinnedBaseBadge : t.goldDscore.pinnedAvanzatoBadge, { level: formatGoldLevelLabel(routine.goldLevel) })}
              </span>
            )}
            {isGamGold && routine.gamGoldLevel && (
              <span className="kh-tag !h-6 flex-none !px-2 !text-[0.6875rem] font-extrabold">
                {fmt(t.gamDscore.pinnedGoldBadge, { level: routine.gamGoldLevel })}
              </span>
            )}
            {isGamSilver && routine.gamSilverLevel && (
              <span className="kh-tag !h-6 flex-none !px-2 !text-[0.6875rem] font-extrabold">
                {fmt(t.gamDscore.pinnedSilverBadge, { level: formatGamSilverLevelLabel(routine.gamSilverLevel) })}
              </span>
            )}
            {isGamRoutine && (engine.fgiMeta?.gamBonusTotal ?? 0) > 0 && (
              <span className="kh-tag !h-6 flex-none !px-2 !text-[0.6875rem] font-extrabold tabular-nums" data-tone="OK">
                +{formatScore(engine.fgiMeta!.gamBonusTotal!, lang, 2)} {t.gamDscore.bonusTotalLabel}
              </span>
            )}
            {d !== undefined && (
              <span className="kh-tag !h-6 flex-none !px-2 !text-[0.75rem] font-extrabold tabular-nums" data-tone={routine.apparatus}>D {formatScore(d, lang)}</span>
            )}
          </span>
          <span className="mt-0.5 block break-words whitespace-normal text-[0.8125rem] font-semibold leading-snug text-muted">
            {routine.isVault
              ? usesPairVault
                ? `${fmt(t.routinesTab.elementCount, { n: slots.length })} · ${t.silverDscore.vaultAvgD}`
                : (routine.vaultGroup ? <>{t.routinesTab.group} <VaultGroupLabel group={routine.vaultGroup} /></> : t.terms.vault)
              : fmt(t.routinesTab.elementCount, { n: slots.length })}
            {routine.isArchived ? ` · ${t.status.ARCHIVED}` : ''}
          </span>
        </span>
      )}>
      <div className="space-y-3 border-t border-line pt-3">
        {(usesPairVault || !routine.isVault) && (
          <div>
            <div className="kh-label">{routine.isVault ? t.terms.vaults : t.routinesTab.elements}</div>
            {slots.length ? (
              <ol className="space-y-1">
                {slots.map((slot, index) => {
                  const skill = resolveSkill(slot.skillId);
                  const alts = skill?.silverMeta?.alternatives ?? skill?.goldBaseMeta?.alternatives ?? skill?.goldAvanzatoMeta?.alternatives;
                  const displayName = skill
                    ? (slot.selectedAlternativeIndex !== undefined
                        ? (alts?.[slot.selectedAlternativeIndex] ?? skillName(skill))
                        : skillName(skill))
                    : t.common.deletedItem;
                  const boundNames = slot.boundCopSkillIds?.length
                    ? slot.boundCopSkillIds.map((id) => resolveSkill(id)).filter((s): s is NonNullable<typeof s> => Boolean(s)).map((s) => skillName(s)).join(' + ')
                    : undefined;
                  return (
                    <li key={slot.slotId} className="flex items-center gap-2.5 rounded-xl bg-inset p-1.5 pr-3" data-tone={routine.apparatus}>
                      <span className="w-5 flex-none text-center text-xs font-extrabold tabular-nums text-muted">{index + 1}</span>
                      <ShorthandSymbol skill={skill} size={32} />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-[0.875rem] font-bold leading-snug">{displayName}</span>
                        {boundNames && (
                          <span className="block break-words text-xs font-semibold text-muted">
                            {fmt(t.goldDscore.boundCopSkills, { names: boundNames })}
                          </span>
                        )}
                      </span>
                      {skill?.silverMeta ? (
                        <SilverColBadge
                          column={skill.silverMeta.column}
                          value={formatScore(skill.difficultyValue, lang, 2)}
                          ariaLabel={fmt(t.selector.silverCol, { col: skill.silverMeta.column })}
                        />
                      ) : (skill?.goldBaseMeta || skill?.goldAvanzatoMeta) ? (
                        <GoldColBadge
                          tag={skill.goldAvanzatoMeta ? `R${skill.goldAvanzatoMeta.row}${skill.goldAvanzatoMeta.column}` : `R${skill.goldBaseMeta!.row}`}
                          value={formatScore(skill.difficultyValue, lang, 2)}
                          highlighted={Boolean(skill.goldAvanzatoMeta?.isGrey || skill.goldAvanzatoMeta?.hasBonusB || skill.goldBaseMeta?.isMandatory)}
                        />
                      ) : skill?.difficultyLetter ? (
                        <span className="kh-tag" data-tone={routine.apparatus}>
                          {isEccellenza && isEccellenzaElementCappedAtC(routine.silverLevel, routine.apparatus, skill.difficultyValue)
                            ? `${skill.difficultyLetter} → C`
                            : skill.difficultyLetter}
                        </span>
                      ) : skill?.gamMeta && skill.difficultyValue !== undefined ? (
                        <span className="kh-tag tabular-nums" data-tone={routine.apparatus}>
                          {formatScore(skill.difficultyValue, lang, 2)}
                        </span>
                      ) : null}
                      {(!isPureSilver && !isGoldAllieve && !isGamSilver && !(isGamGold && routine.gamGoldLevel === 'A1') || (isGoldAllieve && routine.apparatus === 'SB')) && slot.connectedToNext && <span className="kh-tag" data-tone="PB">{t.dscore.cv}</span>}
                      {!isPureSilver && !isGoldAllieve && !isGamSilver && !(isGamGold && routine.gamGoldLevel === 'A1') && slot.manualConnectionOverride?.enabled && <span className="kh-tag" data-tone="PB">{t.routinesTab.cv} +{formatScore(slot.manualConnectionOverride.value, lang)}</span>}
                    </li>
                  );
                })}
              </ol>
            ) : <EmptyHint variant="inset">{t.routinesTab.noElements}</EmptyHint>}
          </div>
        )}

        {isPureSilver && !routine.isVault && engine.silverComposition && (
          <div className="space-y-2">
            <SilverCompositionChips composition={engine.silverComposition} apparatus={routine.apparatus} />
            {engine.silverDeductions && engine.silverDeductions.length > 0 && (
              <SilverDeductionTags deductions={engine.silverDeductions} />
            )}
          </div>
        )}

        {(isEccellenza || isGoldAllieve || isGamRoutine) && engine.fgiDeductions && engine.fgiDeductions.length > 0 && (
          <FgiDeductionTags deductions={engine.fgiDeductions} />
        )}
        {(isEccellenza || isGamRoutine) && engine.warnings.length > 0 && (
          <ul className="space-y-1">
            {engine.warnings.map((codeKey) => (
              <li key={codeKey} className="flex items-start gap-1.5 text-xs font-semibold text-fail-accent">
                <AlertTriangle size={14} className="mt-0.5 flex-none" aria-hidden="true" />
                <span>{t.dscore.warnings[codeKey]}</span>
              </li>
            ))}
          </ul>
        )}

        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem]">
          {isMtRoutine ? (
            <>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.gamDscore.mtJump1}</dt><dd className="font-extrabold tabular-nums">{fmtBreakdown(engine.fgiMeta?.vault1D, ov?.vault1)}</dd></div>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.gamDscore.mtJump2}</dt><dd className="font-extrabold tabular-nums">{fmtBreakdown(engine.fgiMeta?.vault2D, ov?.vault2)}</dd></div>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.gamDscore.mtAvgScore}</dt><dd className="font-extrabold tabular-nums">{formatScore(d, lang, 2)}</dd></div>
            </>
          ) : routine.isVault && usesPairVault ? (
            <>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.silverDscore.vault1D}</dt><dd className="font-extrabold tabular-nums">{fmtBreakdown(engine.silverComposition?.vault1D ?? engine.fgiMeta?.vault1D, ov?.vault1)}</dd></div>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.silverDscore.vault2D}</dt><dd className="font-extrabold tabular-nums">{fmtBreakdown(engine.silverComposition?.vault2D ?? engine.fgiMeta?.vault2D, ov?.vault2)}</dd></div>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.silverDscore.vaultAvgD}</dt><dd className="font-extrabold tabular-nums">{formatScore(d, lang, 2)}</dd></div>
            </>
          ) : routine.isVault ? (
            <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.routinesTab.dValue}</dt><dd className="font-extrabold tabular-nums">{formatScore(d, lang, 2)}</dd></div>
          ) : isPureSilver || (isGoldAllieve && routine.goldProgram === 'BASE') ? (
            <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.routinesTab.dScore}</dt><dd className="font-extrabold tabular-nums">{formatScore(d, lang, 2)}</dd></div>
          ) : isGamRoutine ? (
            <>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.gamDscore.veLabel}</dt><dd className="font-extrabold tabular-nums">{fmtBreakdown(engine.fgiMeta?.gamVeTotal ?? engine.components?.difficultyValueTotal, ov?.dv)}</dd></div>
              {isGamEccellenza && engine.components && (
                <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.dscore.eg}</dt><dd className="font-extrabold tabular-nums">{fmtBreakdown(engine.components.elementGroupTotal, ov?.eg)}</dd></div>
              )}
              {((engine.fgiMeta?.gamBonusTotal ?? 0) > 0 || ov?.bonus !== undefined) && (
                <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.gamDscore.bonusTotalLabel}</dt><dd className="font-extrabold tabular-nums">{fmtBreakdown(engine.fgiMeta?.gamBonusTotal, ov?.bonus, true)}</dd></div>
              )}
            </>
          ) : engine.components ? (
            <>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.dscore.dv}</dt><dd className="font-extrabold tabular-nums">{fmtBreakdown(engine.components.difficultyValueTotal, ov?.dv)}</dd></div>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{routine.discipline === 'MAG' ? t.dscore.eg : t.dscore.cr}</dt><dd className="font-extrabold tabular-nums">{fmtBreakdown(engine.components.elementGroupTotal, ov?.eg)}</dd></div>
              {engine.components.dismountBonus > 0 && <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.dscore.dmt}</dt><dd className="font-extrabold tabular-nums">{totalIncoherent ? '--' : `+${formatScore(engine.components.dismountBonus, lang, 2)}`}</dd></div>}
              {(engine.components.connectionTotal > 0 || engine.components.seriesBonusTotal > 0 || ov?.cv !== undefined) && (
                <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.dscore.cv}</dt><dd className="font-extrabold tabular-nums">{fmtBreakdown(engine.components.connectionTotal + engine.components.seriesBonusTotal, ov?.cv, true)}</dd></div>
              )}
            </>
          ) : null}
          {routine.isVault && routine.vaultGroup && (
            <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.routinesTab.vaultGroup}</dt><dd className="font-extrabold"><VaultGroupLabel group={routine.vaultGroup} full /></dd></div>
          )}
        </dl>
        {routine.notes && <p className="whitespace-pre-wrap break-words rounded-2xl bg-inset px-3 py-2.5 text-[0.875rem] leading-snug">{routine.notes}</p>}

        <CollapsibleHistory attempts={attempts} showLength={!routine.isVault} />

        {!readOnly && (
          <div className="flex items-center justify-end gap-0.5 border-t border-line pt-2">
            <button type="button" className="kh-mini-btn pressable" onClick={edit} aria-label={t.common.edit} title={t.common.edit}>
              <Pencil size={15} />
            </button>
            <button type="button" className="kh-mini-btn pressable" onClick={duplicate} aria-label={t.common.duplicate} title={t.common.duplicate}>
              <Copy size={15} />
            </button>
            <button
              type="button"
              className="kh-mini-btn pressable"
              onClick={toggleArchive}
              aria-label={routine.isArchived ? t.common.unarchive : t.common.archive}
              title={routine.isArchived ? t.common.unarchive : t.common.archive}
            >
              {routine.isArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
            </button>
            <button type="button" className="kh-mini-btn pressable" onClick={() => void remove()} aria-label={t.common.delete} title={t.common.delete}>
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>
    </ExpandRow>
  );
}

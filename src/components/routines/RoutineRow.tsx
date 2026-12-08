import { Archive, ArchiveRestore, Copy, Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { deleteRoutine, restoreRoutineBundle, snapshotRoutineDelete, upsert } from '../../context/actions';
import { calculateDScore } from '../../engine/dscore';
import type { Routine } from '../../types';
import type { UAttempt } from '../../utils/attempts';
import { uid } from '../../utils/ids';
import { fmt, formatScore } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { CollapsibleHistory } from '../common/AttemptParts';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { VaultGroupLabel } from '../common/targetItems';
import { ExpandRow } from '../common/Tile';

/** A saved routine: compressed name + D-score, expanded elements / notes / actions / history. */
export function RoutineRow({ routine, attempts }: { routine: Routine; attempts: UAttempt[] }) {
  const { state, t, lang, mutate, openModal, confirm, skillName, resolveSkill, allSkills } = useApp();
  const [open, setOpen] = useState(false);
  const engine = useMemo(
    () => calculateDScore(routine, allSkills, { discipline: routine.discipline, category: routine.category }),
    [routine, allSkills],
  );
  const d =
    routine.useManualDScore && routine.manualDScore !== undefined
      ? routine.manualDScore
      : engine.status === 'OK' && engine.total !== null
        ? engine.total
        : routine.manualDScore;
  const slots = useMemo(() => [...routine.slots].sort((a, b) => a.order - b.order), [routine.slots]);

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
      header={(
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{routine.name}</span>
            {d !== undefined && (
              <span className="kh-tag !h-6 flex-none !px-2 !text-[0.75rem] font-extrabold tabular-nums" data-tone={routine.apparatus}>D {formatScore(d, lang)}</span>
            )}
          </span>
          <span className="mt-0.5 block break-words whitespace-normal text-[0.8125rem] font-semibold leading-snug text-muted">
            {routine.isVault
              ? (routine.vaultGroup ? <>{t.routinesTab.group} <VaultGroupLabel group={routine.vaultGroup} /></> : t.terms.vault)
              : fmt(t.routinesTab.elementCount, { n: slots.length })}
            {routine.isArchived ? ` · ${t.status.ARCHIVED}` : ''}
          </span>
        </span>
      )}
      trailing={(
        <div className="flex flex-none items-center gap-0.5">
          <button type="button" className="kh-mini-btn pressable" onClick={edit} aria-label={t.common.edit} title={t.common.edit}>
            <Pencil size={14} />
          </button>
          <button type="button" className="kh-mini-btn pressable" onClick={duplicate} aria-label={t.common.duplicate} title={t.common.duplicate}>
            <Copy size={14} />
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable"
            onClick={toggleArchive}
            aria-label={routine.isArchived ? t.common.unarchive : t.common.archive}
            title={routine.isArchived ? t.common.unarchive : t.common.archive}
          >
            {routine.isArchived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
          </button>
          <button type="button" className="kh-mini-btn pressable !text-fail-accent" onClick={() => void remove()} aria-label={t.common.delete} title={t.common.delete}>
            <Trash2 size={14} />
          </button>
        </div>
      )}>
      <div className="space-y-3 border-t border-line pt-3">
        {!routine.isVault && (
          <div>
            <div className="kh-label">{t.routinesTab.elements}</div>
            {slots.length ? (
              <ol className="space-y-1">
                {slots.map((slot, index) => {
                  const skill = resolveSkill(slot.skillId);
                  return (
                    <li key={slot.slotId} className="flex items-center gap-2.5 rounded-xl bg-inset p-1.5 pr-3" data-tone={routine.apparatus}>
                      <span className="w-5 flex-none text-center text-xs font-extrabold tabular-nums text-muted">{index + 1}</span>
                      <ShorthandSymbol skill={skill} size={32} />
                      <span className="min-w-0 flex-1 break-words text-[0.875rem] font-bold leading-snug">{skill ? skillName(skill) : t.common.deletedItem}</span>
                      {skill?.difficultyLetter && <span className="kh-tag" data-tone={routine.apparatus}>{skill.difficultyLetter}</span>}
                      {slot.connectedToNext && <span className="kh-tag" data-tone="PB">{t.dscore.cv}</span>}
                      {slot.manualConnectionOverride?.enabled && <span className="kh-tag" data-tone="PB">{t.routinesTab.cv} +{formatScore(slot.manualConnectionOverride.value, lang)}</span>}
                    </li>
                  );
                })}
              </ol>
            ) : <p className="rounded-2xl bg-inset px-3 py-3 text-center text-[0.8125rem] font-medium text-muted">{t.routinesTab.noElements}</p>}
          </div>
        )}

        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem]">
          {routine.isVault ? (
            <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.routinesTab.dValue}</dt><dd className="font-extrabold tabular-nums">{formatScore(d, lang, 2)}</dd></div>
          ) : engine.components ? (
            <>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.dscore.dv}</dt><dd className="font-extrabold tabular-nums">{formatScore(engine.components.difficultyValueTotal, lang, 2)}</dd></div>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{routine.discipline === 'MAG' ? t.dscore.eg : t.dscore.cr}</dt><dd className="font-extrabold tabular-nums">{formatScore(engine.components.elementGroupTotal, lang, 2)}</dd></div>
              {engine.components.dismountBonus > 0 && <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.dscore.dmt}</dt><dd className="font-extrabold tabular-nums">+{formatScore(engine.components.dismountBonus, lang, 2)}</dd></div>}
              {(engine.components.connectionTotal > 0 || engine.components.seriesBonusTotal > 0) && (
                <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.dscore.cv}</dt><dd className="font-extrabold tabular-nums">+{formatScore(engine.components.connectionTotal + engine.components.seriesBonusTotal, lang, 2)}</dd></div>
              )}
            </>
          ) : null}
          {routine.isVault && routine.vaultGroup && (
            <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.routinesTab.vaultGroup}</dt><dd className="font-extrabold"><VaultGroupLabel group={routine.vaultGroup} full /></dd></div>
          )}
        </dl>
        {routine.notes && <p className="whitespace-pre-wrap break-words rounded-2xl bg-inset px-3 py-2.5 text-[0.875rem] leading-snug">{routine.notes}</p>}

        <CollapsibleHistory attempts={attempts} showLength={!routine.isVault} />
      </div>
    </ExpandRow>
  );
}

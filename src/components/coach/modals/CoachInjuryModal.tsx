import { CheckCircle2, MoreHorizontal, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { useApp } from '../../../context/AppContext';
import {
  archiveCoachInjury,
  deleteCoachInjury,
  formatInjuryLabel,
  unarchiveCoachInjury,
  upsertCoachInjury,
} from '../../../context/actions';
import { restoreCoachInjury } from '../../../context/coachUndoActions';
import { ALL_APPARATUS, SORENESS_AREAS } from '../../../data/apparatus';
import type { Apparatus, CoachInjury } from '../../../types';
import { todayKey } from '../../../utils/dates';
import { uid } from '../../../utils/ids';
import { sorenessAreaLabel } from '../../../utils/stats';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { BodyPartIcon } from '../../common/BodyPartIcon';
import { ChipMulti, Field } from '../../common/Controls';
import { DatePickerField } from '../../common/DateTimeFields';
import { Modal } from '../../common/Modal';
import { AdvancedDisclosure } from './CoachModalParts';

export function CoachInjuryModal({
  athleteId,
  injuryId,
  contextDate,
  dockId,
  onClose,
}: {
  athleteId: string;
  injuryId?: string;
  contextDate?: string;
  dockId?: string;
  onClose: () => void;
}): ReactElement {
  const { state, mutate, code, apparatusName, confirm, t } = useApp();
  const athlete = state.coachAthletes.find((a) => a.id === athleteId);
  const existing = injuryId ? state.coachInjuries.find((i) => i.id === injuryId) : undefined;

  const [title, setTitle] = useState(existing?.title ?? '');
  const [bodyParts, setBodyParts] = useState<string[]>(existing?.bodyParts ?? []);
  const [areasExpanded, setAreasExpanded] = useState(false);
  const [newAreaText, setNewAreaText] = useState('');
  const [fromDate, setFromDate] = useState(existing?.fromDate ?? contextDate ?? todayKey());
  const [toDate, setToDate] = useState(existing?.toDate ?? '');
  const [restrictedApparatus, setRestrictedApparatus] = useState<Apparatus[]>(existing?.restrictedApparatus ?? []);
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const availableAreas = useMemo(
    () => state.settings.sorenessAreas ?? [...SORENESS_AREAS],
    [state.settings.sorenessAreas],
  );
  const recentAreas = useMemo(
    () => (state.settings.recentSorenessAreas ?? []).filter((a) => availableAreas.includes(a)),
    [state.settings.recentSorenessAreas, availableAreas],
  );

  const areaLabel = (area: string) => sorenessAreaLabel(area, t.areas);

  const collapsedAreas = (() => {
    const top3 = [...recentAreas, ...availableAreas.filter((a) => !recentAreas.includes(a))].slice(0, 3);
    const out = [...top3];
    for (const sel of bodyParts) {
      if (!out.includes(sel)) out.push(sel);
    }
    return out;
  })();

  const expandedAreas = (() => {
    const out = [...availableAreas];
    for (const sel of bodyParts) {
      if (!out.includes(sel)) out.push(sel);
    }
    return out;
  })();

  const toggleArea = (area: string) => {
    const isSelected = bodyParts.includes(area);
    setBodyParts((prev) => (isSelected ? prev.filter((a) => a !== area) : [...prev, area]));
    if (!isSelected) {
      mutate((s) => {
        const prevRecent = s.settings.recentSorenessAreas ?? [];
        return {
          ...s,
          settings: {
            ...s.settings,
            recentSorenessAreas: [area, ...prevRecent.filter((a) => a !== area)],
          },
        };
      });
    }
  };

  const addCustomArea = () => {
    const trimmed = newAreaText.trim();
    if (!trimmed) return;
    const match = availableAreas.find(
      (a) => a.toLowerCase() === trimmed.toLowerCase() || areaLabel(a).toLowerCase() === trimmed.toLowerCase(),
    );
    const targetArea = match ?? trimmed;
    setBodyParts((prev) => (prev.includes(targetArea) ? prev : [...prev, targetArea]));
    mutate((s) => {
      const current = s.settings.sorenessAreas ?? [...SORENESS_AREAS];
      const nextAreas = current.includes(targetArea) ? current : [...current, targetArea];
      const prevRecent = s.settings.recentSorenessAreas ?? [];
      return {
        ...s,
        settings: {
          ...s.settings,
          sorenessAreas: nextAreas,
          recentSorenessAreas: [targetArea, ...prevRecent.filter((a) => a !== targetArea)],
        },
      };
    });
    setNewAreaText('');
  };

  const draft = useMemo(
    () => ({ title, bodyParts, fromDate, toDate, restrictedApparatus, notes }),
    [title, bodyParts, fromDate, toDate, restrictedApparatus, notes],
  );
  const { dirty } = useUnsavedGuard(draft);

  const canSave = Boolean(title.trim() || bodyParts.length > 0);

  const save = () => {
    if (!canSave) return;
    const next: CoachInjury = {
      id: existing?.id ?? uid(),
      athleteId,
      title: title.trim(),
      ...(bodyParts.length > 0 ? { bodyParts } : {}),
      restrictedApparatus,
      fromDate: fromDate || contextDate || todayKey(),
      ...(toDate ? { toDate } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      archived: existing?.archived ?? false,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => upsertCoachInjury(s, next));
    onClose();
  };

  const handleArchiveToggle = () => {
    if (!existing) return;
    if (existing.archived) {
      mutate((s) => unarchiveCoachInjury(s, existing.id));
    } else {
      const endDate = contextDate ?? todayKey();
      mutate((s) => archiveCoachInjury(s, existing.id, endDate));
    }
    onClose();
  };

  const remove = async () => {
    if (!existing) return;
    const label = formatInjuryLabel(existing, t.areas);
    if (!(await confirm({ title: t.confirm.deleteTitle, message: label, danger: true }))) return;
    const deleted = existing;
    mutate((s) => deleteCoachInjury(s, existing.id));
    onClose();
    offerRemovalUndo(() => mutate((s) => restoreCoachInjury(s, deleted)), { label: t.common.deleted });
  };

  return (
    <Modal
      title={existing ? t.coach.injuries.editTitle : t.coach.injuries.addTitle}
      eyebrow={athlete?.name}
      tone="FAIL"
      dockId={dockId}
      onClose={onClose}
      unsaved={{ dirty, onSave: save, canSave }}
      footer={(
        <div className="flex flex-wrap gap-2">
          {existing && (
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={() => void remove()} aria-label={t.common.delete} title={t.common.delete}>
              <Trash2 size={16} />
            </button>
          )}
          <button type="button" className="kh-btn pressable flex-1" data-variant="tone" data-tone="FAIL" disabled={!canSave} onClick={save}>
            {t.common.save}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <Field label={t.coach.injuries.titleLabel} hint={bodyParts.length > 0 ? t.common.optional : undefined}>
          <input
            type="text"
            className="kh-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.coach.injuries.titlePlaceholder}
            autoFocus={!existing}
          />
        </Field>

        <Field label={t.coach.injuries.bodyPartsLabel} hint={title.trim() ? t.common.optional : undefined}>
          <div className="space-y-2">
            <div role="group" aria-label={t.coach.injuries.bodyPartsLabel} className="flex flex-wrap items-center gap-1.5">
              {(areasExpanded ? expandedAreas : collapsedAreas).map((area) => {
                const active = bodyParts.includes(area);
                return (
                  <button
                    key={area}
                    type="button"
                    className="kh-chip pressable"
                    data-tone="FAIL"
                    aria-pressed={active}
                    onClick={() => toggleArea(area)}
                  >
                    <BodyPartIcon area={area} size={14} />
                    {areaLabel(area)}
                  </button>
                );
              })}
              <button
                type="button"
                className="kh-chip pressable"
                aria-expanded={areasExpanded}
                aria-label={t.daily.moreAreas}
                title={t.daily.moreAreas}
                onClick={() => setAreasExpanded((v) => !v)}
              >
                <MoreHorizontal size={15} />
              </button>
            </div>
            {areasExpanded && (
              <div className="flex items-center gap-1.5 pt-1">
                <input
                  type="text"
                  className="kh-input !min-h-9 flex-1 !py-1.5 text-sm"
                  value={newAreaText}
                  placeholder={t.daily.addAreaPlaceholder}
                  onChange={(e) => setNewAreaText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomArea();
                    }
                  }}
                />
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  disabled={!newAreaText.trim()}
                  onClick={addCustomArea}
                  aria-label={t.common.add}
                >
                  <Plus size={15} strokeWidth={2.6} /> {t.common.add}
                </button>
              </div>
            )}
          </div>
        </Field>

        <Field label={t.coach.injuries.fromDate}>
          <DatePickerField mode="day" value={fromDate} onChange={(d) => setFromDate(d || contextDate || todayKey())} label={t.coach.injuries.fromDate} />
        </Field>

        <Field label={t.coach.injuries.restrictedApparatus}>
          <ChipMulti
            values={restrictedApparatus}
            onChange={setRestrictedApparatus}
            label={t.coach.injuries.restrictedApparatus}
            options={ALL_APPARATUS.map((ap) => ({
              value: ap,
              label: <ApparatusIcon apparatus={ap} size={18} />,
              tone: ap,
              ariaLabel: `${code(ap)} · ${apparatusName(ap)}`,
              title: apparatusName(ap),
            }))}
          />
        </Field>

        {existing && (
          existing.archived ? (
            <button type="button" className="kh-btn pressable w-full" onClick={handleArchiveToggle}>
              <RotateCcw size={15} /> {t.coach.injuries.reopenInjury}
            </button>
          ) : (
            <button type="button" className="kh-btn pressable w-full" data-variant="tone" data-tone="OK" onClick={handleArchiveToggle}>
              <CheckCircle2 size={15} /> {t.coach.injuries.markEnded}
            </button>
          )
        )}

        <AdvancedDisclosure label={t.common.advancedOptions}>
          <Field label={t.coach.injuries.toDate}>
            <DatePickerField mode="day" value={toDate} onChange={setToDate} label={t.coach.injuries.toDate} min={fromDate || undefined} clearable />
          </Field>
          <Field label={t.coach.plan.notesOptional}>
            <textarea
              className="kh-input min-h-20 py-2"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.coach.injuries.notesPlaceholder}
            />
          </Field>
        </AdvancedDisclosure>
      </div>
    </Modal>
  );
}

import { ArrowDown, ArrowUp, Info, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { upsert } from '../../context/actions';
import type { Apparatus, Routine, RoutineSlot } from '../../types';
import { uid } from '../../utils/ids';
import { formatScore, round3 } from '../../utils/search';
import { Field, NumField } from '../common/Controls';
import { Modal } from '../common/Modal';
import { SearchPicker } from '../common/SearchPicker';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { useTargetItems } from '../common/targetItems';

interface SlotDraft { slotId: string; skillId: string; cv?: number; auto?: number }

interface Props {
  routineId?: string;
  apparatus?: Apparatus;
  name?: string;
  stacked?: boolean;
  onSaved?: (id: string) => void;
  onClose: () => void;
}

/**
 * Routine Builder (v1): ordered elements per apparatus, reorder, manual D-score and connection notes.
 * Skills are added with the search-first picker; `+ Create` opens the same form as the Skills tab on top of
 * this dialog, with a Back button. Duplicate / Archive / Delete live on the routine row.
 */
export function RoutineBuilderModal({ routineId, apparatus, name, stacked, onSaved, onClose }: Props) {
  const { state, mutate, t, lang, apparatusList, code, apparatusName, skillName, openModal } = useApp();
  const existing = routineId ? state.routines.find((routine) => routine.id === routineId) : undefined;
  const choices = apparatusList.filter((entry) => entry !== 'VT');

  const [ap, setAp] = useState<Apparatus>(existing?.apparatus ?? (apparatus && apparatus !== 'VT' ? apparatus : choices[0]));
  const [title, setTitle] = useState(existing?.name ?? name ?? '');
  const [slots, setSlots] = useState<SlotDraft[]>(() => [...(existing?.slots ?? [])].sort((a, b) => a.order - b.order).map((slot) => ({
    slotId: slot.slotId, skillId: slot.skillId, auto: slot.autoConnectionBonus,
    cv: slot.manualConnectionOverride?.enabled ? slot.manualConnectionOverride.value : undefined,
  })));
  const [dScore, setDScore] = useState<number | undefined>(existing?.manualDScore);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const items = useTargetItems(ap);

  const addSkill = (skillId: string) => setSlots((list) => [...list, { slotId: uid(), skillId }]);
  const move = (index: number, delta: number) => setSlots((list) => {
    const next = [...list];
    const [slot] = next.splice(index, 1);
    next.splice(index + delta, 0, slot);
    return next;
  });
  const cvTotal = round3(slots.reduce((sum, slot) => sum + (slot.cv ?? 0), 0));

  const save = () => {
    const id = existing?.id ?? uid();
    const routine: Routine = {
      id,
      name: title.trim(),
      discipline: existing?.discipline ?? state.profile?.discipline ?? 'MAG',
      category: existing?.category ?? state.profile?.category ?? 'SENIOR',
      apparatus: ap,
      isVault: false,
      manualDScore: dScore,
      slots: slots.map((slot, order): RoutineSlot => ({
        slotId: slot.slotId, skillId: slot.skillId, order, autoConnectionBonus: slot.auto,
        manualConnectionOverride: slot.cv !== undefined ? { enabled: true, value: slot.cv } : undefined,
      })),
      notes: notes.trim(),
      isArchived: existing?.isArchived ?? false,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => ({ ...s, routines: upsert(s.routines, routine) }));
    onSaved?.(id);
    onClose();
  };

  return (
    <Modal title={existing ? t.routinesTab.builderEdit : t.routinesTab.builderNew} eyebrow={`${code(ap)} · ${apparatusName(ap)}`} onClose={onClose}
      onBack={stacked ? onClose : undefined} tone={ap} wide
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="tone" data-size="lg" disabled={!title.trim()} onClick={save} title={title.trim() ? undefined : t.routinesTab.needName}>{t.common.save}</button>}>
      <div className="space-y-4">
        <Field label={t.routinesTab.routineName}>
          <input className="kh-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t.routinesTab.routineNamePlaceholder} maxLength={80}
            aria-label={t.routinesTab.routineName} autoFocus={!existing && !name} />
        </Field>

        {!existing && (
          <Field label={t.common.apparatus}>
            <div role="group" aria-label={t.common.apparatus} className="flex flex-wrap gap-1.5">
              {choices.map((entry) => (
                <button key={entry} type="button" className="kh-chip pressable" data-tone={entry} aria-pressed={entry === ap} aria-label={`${code(entry)} · ${apparatusName(entry)}`} title={apparatusName(entry)}
                  onClick={() => { if (entry !== ap) { setAp(entry); setSlots([]); } }}>{code(entry)}</button>
              ))}
            </div>
          </Field>
        )}

        <Field label={`${t.routinesTab.elements} · ${slots.length}`}>
          {slots.length ? (
            <ol className="space-y-1.5">
              {slots.map((slot, index) => {
                const skill = state.skills.find((entry) => entry.id === slot.skillId);
                return (
                  <li key={slot.slotId} className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-2xl bg-inset p-1.5">
                    {/* Phones: the name gets its own line, the controls sit right-aligned below it. */}
                    <span className="flex min-w-0 basis-full items-center gap-2 sm:basis-0 sm:flex-1">
                      <span className="w-5 flex-none text-center text-xs font-extrabold tabular-nums text-muted">{index + 1}</span>
                      <ShorthandSymbol skill={skill} size={34} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.875rem] font-bold leading-snug">{skill ? skillName(skill) : t.common.deletedItem}</span>
                        {skill?.difficultyLetter && <span className="block text-[0.6875rem] font-bold text-muted">{skill.difficultyLetter}{skill.difficultyValue !== undefined ? ` · ${formatScore(skill.difficultyValue, lang)}` : ''}</span>}
                      </span>
                    </span>
                    <span className="ml-auto flex flex-none items-center gap-1">
                      <span className="text-[0.6875rem] font-extrabold uppercase tracking-wide text-muted">{t.routinesTab.cv}</span>
                      <NumField size="sm" className="w-[4.25rem] flex-none [&_input]:!min-h-9 [&_input]:!bg-card [&_input]:!px-2 [&_input]:text-center" value={slot.cv} placeholder="0.0"
                        ariaLabel={`${t.routinesTab.cvManual} · ${index + 1}`} onChange={(cv) => setSlots((list) => list.map((entry) => (entry.slotId === slot.slotId ? { ...entry, cv } : entry)))} />
                      <button type="button" className="kh-mini-btn pressable" disabled={index === 0} onClick={() => move(index, -1)} aria-label={t.common.moveUp}><ArrowUp size={16} /></button>
                      <button type="button" className="kh-mini-btn pressable" disabled={index === slots.length - 1} onClick={() => move(index, 1)} aria-label={t.common.moveDown}><ArrowDown size={16} /></button>
                      <button type="button" className="kh-mini-btn pressable" onClick={() => setSlots((list) => list.filter((entry) => entry.slotId !== slot.slotId))} aria-label={t.common.remove}><X size={16} /></button>
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : <p className="rounded-2xl bg-inset px-3 py-3 text-center text-[0.8125rem] font-medium text-muted">{t.routinesTab.noElements}</p>}
        </Field>

        <Field label={t.routinesTab.addSkill}>
          <SearchPicker items={items.skills} placeholder={t.routinesTab.searchSkill} onPick={addSkill}
            onCreate={(typed) => openModal({ type: 'skill', apparatus: ap, name: typed, stacked: true, onSaved: addSkill })} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.routinesTab.dScoreManual}>
            <NumField value={dScore} onChange={setDScore} placeholder="0.0" ariaLabel={t.routinesTab.dScoreManual} />
          </Field>
          <Field label={t.routinesTab.manualCvTotal}>
            <div className="kh-input flex items-center tabular-nums" aria-live="polite">+{formatScore(cvTotal, lang)}</div>
          </Field>
        </div>
        <p className="flex gap-2 rounded-2xl bg-tone-soft px-3 py-2.5 text-xs font-medium leading-snug text-tone-ink">
          <Info size={15} className="mt-px flex-none" aria-hidden="true" /> {t.routinesTab.engineHint}
        </p>

        <Field label={t.routinesTab.cvNotes} hint={t.common.optional}>
          <textarea className="kh-input" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={t.routinesTab.cvNotesPlaceholder} aria-label={t.routinesTab.cvNotes} />
        </Field>
      </div>
    </Modal>
  );
}

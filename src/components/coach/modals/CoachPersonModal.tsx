import { Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { deleteCoachPerson, upsertCoachPerson } from '../../../context/actions';
import { COACH_TONES } from '../../../data/coachDefaults';
import type { CoachPerson, PrepTone } from '../../../types';
import { uid } from '../../../utils/ids';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { Field, SwitchRow } from '../../common/Controls';
import { Modal } from '../../common/Modal';

export function CoachPersonModal({
  personId,
  dockId,
  onClose,
}: {
  personId?: string;
  dockId?: string;
  onClose: () => void;
}) {
  const { state, mutate, replaceState, confirm, t } = useApp();
  const existing = personId ? state.coachPeople.find((p) => p.id === personId) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [initials, setInitials] = useState(existing?.initials ?? '');
  const [role, setRole] = useState(existing?.role ?? '');
  const [tone, setTone] = useState<PrepTone>(existing?.tone ?? 'FX');
  const [isMe, setIsMe] = useState(existing?.isMe ?? false);

  const draft = useMemo(() => ({ name, initials, role, tone, isMe }), [name, initials, role, tone, isMe]);
  const { dirty } = useUnsavedGuard(draft);

  const save = () => {
    if (!name.trim()) return;
    const trimmed = name.trim();
    const autoInitials = trimmed
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase();
    const person: CoachPerson = {
      id: existing?.id ?? uid(),
      name: trimmed,
      initials: initials.trim().toUpperCase() || autoInitials || 'C',
      role: role.trim() || t.onboarding.roleCoach,
      tone,
      isMe,
      hourOverrides: existing?.hourOverrides,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => {
      let next = s;
      if (isMe) {
        next = {
          ...next,
          coachPeople: next.coachPeople.map((p) => (p.id !== person.id && p.isMe ? { ...p, isMe: false } : p)),
        };
      }
      return upsertCoachPerson(next, person);
    });
    onClose();
  };

  const remove = async () => {
    if (!existing) return;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: existing.name, danger: true }))) return;
    const snap = state;
    mutate((s) => deleteCoachPerson(s, existing.id));
    onClose();
    offerRemovalUndo(() => replaceState(snap), { label: t.common.deleted });
  };

  return (
    <Modal
      title={existing ? t.coach.coaches.editCoach : t.coach.coaches.addCoach}
      tone={tone}
      dockId={dockId}
      onClose={onClose}
      unsaved={{ dirty, onSave: save, canSave: Boolean(name.trim()) }}
      footer={(
        <div className="flex gap-2">
          {existing && (
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={() => void remove()} aria-label={t.common.delete}>
              <Trash2 size={16} />
            </button>
          )}
          <button type="button" className="kh-btn pressable flex-1" data-variant="solid" disabled={!name.trim()} onClick={save}>
            {t.common.save}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-[1fr_5.5rem] gap-2.5">
          <Field label={t.profile.name}>
            <input type="text" className="kh-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!existing} />
          </Field>
          <Field label={t.coach.coaches.initials}>
            <input type="text" className="kh-input text-center uppercase" maxLength={3} value={initials} onChange={(e) => setInitials(e.target.value)} />
          </Field>
        </div>

        <Field label={t.coach.coaches.roleLabel}>
          <input
            type="text"
            className="kh-input"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder={t.coach.coaches.rolePlaceholder}
          />
        </Field>

        <Field label={t.coach.groups.toneLabel}>
          <div className="flex flex-wrap gap-1.5">
            {COACH_TONES.map((tn) => (
              <button
                key={tn}
                type="button"
                data-tone={tn}
                aria-pressed={tone === tn}
                onClick={() => setTone(tn)}
                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
              >
                {tn}
              </button>
            ))}
          </div>
        </Field>

        <SwitchRow label={t.coach.coaches.isMeLabel} checked={isMe} onChange={setIsMe} />
      </div>
    </Modal>
  );
}

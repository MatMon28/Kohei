import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { upsert } from '../../context/actions';
import { ROMAN, VAULT_GROUPS } from '../../data/apparatus';
import type { Routine } from '../../types';
import { uid } from '../../utils/ids';
import { Field, NumField } from '../common/Controls';
import { Modal } from '../common/Modal';

interface Props {
  routineId?: string;
  name?: string;
  stacked?: boolean;
  onSaved?: (id: string) => void;
  onClose: () => void;
}

/** Saved vault: name, vault group, manual D-value and notes. Stored as a `Routine` with `isVault`. */
export function VaultFormModal({ routineId, name, stacked, onSaved, onClose }: Props) {
  const { state, mutate, t, lang } = useApp();
  const existing = routineId ? state.routines.find((routine) => routine.id === routineId) : undefined;
  const [title, setTitle] = useState(existing?.name ?? name ?? '');
  const [group, setGroup] = useState<Routine['vaultGroup']>(existing?.vaultGroup);
  const [dValue, setDValue] = useState<number | undefined>(existing?.manualDScore);
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const save = () => {
    const id = existing?.id ?? uid();
    const vault: Routine = {
      id,
      name: title.trim(),
      discipline: existing?.discipline ?? state.profile?.discipline ?? 'MAG',
      category: existing?.category ?? state.profile?.category ?? 'SENIOR',
      apparatus: 'VT',
      isVault: true,
      vaultGroup: group,
      vaultGroupName: group ? VAULT_GROUPS.find((entry) => entry.group === group)?.name.en : undefined,
      manualDScore: dValue,
      slots: [],
      notes: notes.trim(),
      isArchived: existing?.isArchived ?? false,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => ({ ...s, routines: upsert(s.routines, vault) }));
    onSaved?.(id);
    onClose();
  };

  return (
    <Modal title={existing ? t.routinesTab.vaultEdit : t.routinesTab.vaultNew} onClose={onClose} onBack={stacked ? onClose : undefined} tone="VT"
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="tone" data-size="lg" disabled={!title.trim()} onClick={save} title={title.trim() ? undefined : t.routinesTab.needName}>{t.common.save}</button>}>
      <div className="space-y-4">
        <Field label={t.routinesTab.vaultName}>
          <input className="kh-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t.routinesTab.vaultNamePlaceholder} maxLength={80}
            aria-label={t.routinesTab.vaultName} autoFocus={!existing && !name} />
        </Field>
        <Field label={t.routinesTab.vaultGroup} hint={t.common.optional}>
          <div role="group" aria-label={t.routinesTab.vaultGroup} className="grid gap-1.5 sm:grid-cols-2">
            {VAULT_GROUPS.map((entry) => (
              <button key={entry.group} type="button" className="kh-chip pressable !justify-start !rounded-2xl !px-3" data-tone="VT" aria-pressed={group === entry.group}
                onClick={() => setGroup(group === entry.group ? undefined : entry.group)}>
                <span className="w-6 flex-none text-center font-extrabold">{ROMAN[entry.group]}</span>
                <span className="truncate">{entry.name[lang]}</span>
              </button>
            ))}
          </div>
        </Field>
        <Field label={t.routinesTab.dValue} hint={t.common.optional}>
          <NumField value={dValue} onChange={setDValue} placeholder="0.0" ariaLabel={t.routinesTab.dValue} className="max-w-40" />
        </Field>
        <Field label={t.common.notes} hint={t.common.optional}>
          <textarea className="kh-input" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} aria-label={t.common.notes} />
        </Field>
      </div>
    </Modal>
  );
}

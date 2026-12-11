import { Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { patchAttempt } from '../../context/actions';
import { findAttempt, targetLabel, type AttemptKind } from '../../utils/attempts';
import { isoAt, timeOf } from '../../utils/dates';
import { AttemptFields, useDeleteAttemptWithUndo } from '../common/AttemptParts';
import { Field, Segmented } from '../common/Controls';
import { DatePickerField, TimePickerField } from '../common/DateTimeFields';
import { Modal } from '../common/Modal';

/** Edit any logged attempt: result, day, time and the optional details. Changes save immediately. */
export function AttemptEditModal({ kind, attemptId, onClose }: { kind: AttemptKind; attemptId: string; onClose: () => void }) {
  const { state, mutate, t, lang } = useApp();
  const deleteAttemptWithUndo = useDeleteAttemptWithUndo();
  const attempt = findAttempt(state, kind, attemptId);
  useEffect(() => { if (!attempt) onClose(); }, [attempt, onClose]);
  if (!attempt) return null;

  const patch = (change: Parameters<typeof patchAttempt>[3]) => mutate((s) => patchAttempt(s, kind, attemptId, change));
  const remove = () => {
    deleteAttemptWithUndo(kind, attemptId);
    onClose();
  };

  return (
    <Modal title={targetLabel(state, kind, attempt.targetId, lang) ?? t.common.deletedItem} eyebrow={t.log.editAttempt} onClose={onClose} tone={attempt.apparatus}
      footer={(
        <div className="flex gap-2">
          <button type="button" className="kh-btn pressable" data-variant="danger" onClick={remove} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={17} /></button>
          <button type="button" className="kh-btn pressable flex-1" data-variant="solid" onClick={onClose}>{t.common.done}</button>
        </div>
      )}>
      <div className="space-y-4">
        <Field label={t.log.result}>
          <Segmented value={attempt.nailed ? 'OK' : 'FAIL'} label={t.log.result} onChange={(value) => patch({ nailed: value === 'OK' })}
            options={[{ value: 'OK', label: `✓ ${t.common.nailed}` }, { value: 'FAIL', label: `✗ ${t.common.missed}` }]} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.common.date}>
            <DatePickerField
              value={attempt.date}
              onChange={(nextDate) => patch({ date: nextDate, loggedAt: isoAt(nextDate, timeOf(attempt.loggedAt)) })}
              label={t.common.date}
            />
          </Field>
          <Field label={t.common.time}>
            <TimePickerField
              value={timeOf(attempt.loggedAt)}
              onChange={(hhmm) => patch({ loggedAt: isoAt(attempt.date, hhmm) })}
              label={t.common.time}
              tone={attempt.apparatus}
            />
          </Field>
        </div>
        <AttemptFields attempt={attempt} onPatch={patch} />
      </div>
    </Modal>
  );
}

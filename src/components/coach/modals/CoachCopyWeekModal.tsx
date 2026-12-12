import { Copy } from 'lucide-react';
import { useMemo } from 'react';
import { useApp } from '../../../context/AppContext';
import { copyCoachWeekFromPast } from '../../../utils/coachSchedule';
import { formatDay, shiftDay } from '../../../utils/dates';
import { Modal } from '../../common/Modal';

export function CoachCopyWeekModal({
  groupId,
  toWeekStart,
  onClose,
}: {
  groupId: string;
  toWeekStart: string;
  onClose: () => void;
}) {
  const { state, mutate, lang, t } = useApp();
  const group = state.coachGroups.find((g) => g.id === groupId);

  const pastWeeks = useMemo(
    () => [1, 2, 3, 4].map((w) => shiftDay(toWeekStart, -7 * w)),
    [toWeekStart],
  );

  if (!group) return null;

  return (
    <Modal title={t.plan.copyPastWeek} eyebrow={group.name} tone={group.tone} fitContent onClose={onClose}>
      <div className="space-y-2">
        {pastWeeks.map((fromWs) => (
          <button
            key={fromWs}
            type="button"
            className="kh-inner pressable flex w-full items-center justify-between gap-2 p-3 text-left"
            onClick={() => {
              mutate((s) => copyCoachWeekFromPast(s, group, fromWs, toWeekStart));
              onClose();
            }}
          >
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-ink capitalize">
                {formatDay(fromWs, lang, 'short')} – {formatDay(shiftDay(fromWs, 6), lang, 'short')}
              </div>
            </div>
            <Copy size={16} className="text-muted" />
          </button>
        ))}
      </div>
    </Modal>
  );
}

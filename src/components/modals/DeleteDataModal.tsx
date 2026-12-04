import { Check, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  countDeletableRecords,
  DATED_DELETE_CATEGORIES,
  deleteDataSubsections,
  type DeleteDataCategory,
  type DeleteDateRange,
} from '../../context/actions';
import { clearAllAudioBinaries } from '../../storage/audioStore';
import { cn } from '../../utils/cn';
import { shiftDay, todayKey } from '../../utils/dates';
import { fmt } from '../../utils/search';
import { Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';

const CATEGORY_ORDER: DeleteDataCategory[] = [
  'attempts',
  'dayMeta',
  'routines',
  'skills',
  'plans',
  'prepLogs',
  'prepPlansAndCategories',
  'focusHistory',
  'competitions',
  'music',
  'settings',
];

export function DeleteDataModal({
  onClose,
  onDeleted,
  onResetAll,
}: {
  onClose: () => void;
  onDeleted: () => void;
  onResetAll: () => Promise<void>;
}) {
  const { state, mutate, confirm, t } = useApp();
  const today = todayKey();
  const [scope, setScope] = useState<'ALL' | 'RANGE'>('ALL');
  const [fromDate, setFromDate] = useState(() => shiftDay(today, -29));
  const [toDate, setToDate] = useState(today);
  const [selected, setSelected] = useState<Record<DeleteDataCategory, boolean>>({
    attempts: false,
    dayMeta: false,
    routines: false,
    skills: false,
    plans: false,
    prepLogs: false,
    prepPlansAndCategories: false,
    focusHistory: false,
    competitions: false,
    music: false,
    settings: false,
  });

  const activeRange: DeleteDateRange | undefined = useMemo(() => {
    if (scope === 'ALL') return undefined;
    return fromDate <= toDate ? { from: fromDate, to: toDate } : { from: toDate, to: fromDate };
  }, [scope, fromDate, toDate]);

  const counts = useMemo(() => countDeletableRecords(state, activeRange), [state, activeRange]);

  const selectableCategories = useMemo(
    () => CATEGORY_ORDER.filter((cat) => scope === 'ALL' || DATED_DELETE_CATEGORIES.has(cat)),
    [scope],
  );

  const selectedActiveCategories = selectableCategories.filter((cat) => selected[cat]);
  const selectedTotalCount = selectedActiveCategories.reduce((sum, cat) => sum + counts[cat], 0);
  const allSelected = selectableCategories.length > 0 && selectedActiveCategories.length === selectableCategories.length;

  const toggleAll = () => {
    const nextVal = !allSelected;
    setSelected((prev) => {
      const next = { ...prev };
      for (const cat of selectableCategories) next[cat] = nextVal;
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    if (selectedActiveCategories.length === 0) return;
    const selection: Partial<Record<DeleteDataCategory, boolean>> = {};
    for (const cat of selectedActiveCategories) selection[cat] = true;
    const ok = await confirm({
      title: t.deleteData.confirmSelectedTitle,
      message: fmt(t.deleteData.confirmSelectedMsg, { n: selectedTotalCount }),
      confirmLabel: t.common.delete,
    });
    if (!ok) return;
    mutate((s) => deleteDataSubsections(s, selection, activeRange));
    if (selection.music && !activeRange) {
      await clearAllAudioBinaries();
    }
    onDeleted();
    onClose();
  };

  const handleFullReset = async () => {
    if (await confirm({ title: t.confirm.resetTitle, message: t.confirm.resetMsg, confirmLabel: t.confirm.resetConfirm })) {
      onClose();
      await onResetAll();
    }
  };

  return (
    <Modal
      title={t.deleteData.title}
      eyebrow={t.deleteData.subtitle}
      onClose={onClose}
      wide
      footer={(
        <button
          type="button"
          disabled={selectedActiveCategories.length === 0}
          className="kh-btn pressable w-full"
          data-variant="danger"
          onClick={() => void handleDeleteSelected()}
        >
          <Trash2 size={15} />
          <span>{fmt(t.deleteData.deleteSelected, { n: selectedTotalCount })}</span>
        </button>
      )}
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <Segmented
            value={scope}
            label={t.deleteData.title}
            options={[
              { value: 'ALL', label: t.deleteData.allDates },
              { value: 'RANGE', label: t.deleteData.dateRange },
            ]}
            onChange={setScope}
          />
          {scope === 'RANGE' && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="space-y-1 text-[11px] font-bold text-muted">
                <span>{t.common.from}</span>
                <input
                  type="date"
                  aria-label={t.common.from}
                  value={fromDate}
                  onChange={(e) => e.target.value && setFromDate(e.target.value)}
                  className="kh-input"
                  data-size="sm"
                />
              </label>
              <label className="space-y-1 text-[11px] font-bold text-muted">
                <span>{t.common.to}</span>
                <input
                  type="date"
                  aria-label={t.common.to}
                  value={toDate}
                  onChange={(e) => e.target.value && setToDate(e.target.value)}
                  className="kh-input"
                  data-size="sm"
                />
              </label>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="kh-label !mb-0">{t.deleteData.categoriesLabel}</span>
            <button
              type="button"
              onClick={toggleAll}
              className="kh-btn pressable !min-h-0 !py-1 !px-2.5 text-[11px]"
            >
              {allSelected ? t.deleteData.clearAll : t.deleteData.selectAll}
            </button>
          </div>

          <div className="space-y-1.5">
            {CATEGORY_ORDER.map((cat) => {
              const supportsDateRange = DATED_DELETE_CATEGORIES.has(cat);
              const disabled = scope === 'RANGE' && !supportsDateRange;
              const on = !disabled && selected[cat];
              const info = t.deleteData.categories[cat];
              const count = counts[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  disabled={disabled}
                  onClick={() => setSelected((prev) => ({ ...prev, [cat]: !prev[cat] }))}
                  className={cn(
                    'pressable flex w-full items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-colors',
                    disabled
                      ? 'border-line bg-inset opacity-45 cursor-not-allowed'
                      : on
                        ? 'border-ink bg-inset'
                        : 'border-line bg-inset/70 hover:bg-hover',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'grid size-5 shrink-0 place-items-center rounded-md border',
                        on ? 'border-ink bg-ink text-on-ink' : 'border-line bg-card',
                      )}
                    >
                      {on && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold text-ink">{info.label}</span>
                      <span className="block text-[11px] font-medium leading-snug text-muted">{info.desc}</span>
                    </span>
                  </span>
                  {disabled ? (
                    <span className="kh-tag shrink-0">{t.deleteData.allDatesOnly}</span>
                  ) : (
                    <span className="kh-tag shrink-0 tabular-nums">{count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="kh-inner space-y-2 border border-fail-border/40 p-3">
          <span className="kh-label !mb-0 text-fail-accent">{t.deleteData.dangerZone}</span>
          <button
            type="button"
            className="kh-btn pressable w-full"
            data-variant="danger"
            onClick={() => void handleFullReset()}
          >
            <Trash2 size={15} />
            <span>{t.deleteData.deleteAllBtn}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

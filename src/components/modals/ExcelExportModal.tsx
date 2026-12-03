import { Check, Download, FileSpreadsheet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppState } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { shiftDay, todayKey } from '../../utils/dates';
import {
  ALL_EXCEL_SHEETS,
  countExcelRecords,
  type ExcelDateRange,
  type ExcelSheetId,
} from '../../utils/excelExport';
import { fmt } from '../../utils/search';
import { Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';

export type ExcelTimeframe = 'week' | 'month' | 'custom';

export interface ExcelExportSelection {
  dateRange: ExcelDateRange;
  sheets: Partial<Record<ExcelSheetId, boolean>>;
  from: string;
  to: string;
}

interface ExcelExportModalProps {
  onClose: () => void;
  onExport: (selection: ExcelExportSelection) => void;
}

export function ExcelExportModal({ onClose, onExport }: ExcelExportModalProps) {
  const { state, t } = useAppState();
  const today = todayKey();
  const [timeframe, setTimeframe] = useState<ExcelTimeframe>('month');
  const [customFrom, setCustomFrom] = useState(() => shiftDay(today, -29));
  const [customTo, setCustomTo] = useState(today);

  const dateRange = useMemo<Required<ExcelDateRange>>(() => {
    if (timeframe === 'week') {
      return { from: shiftDay(today, -6), to: today };
    }
    if (timeframe === 'month') {
      return { from: shiftDay(today, -29), to: today };
    }
    return customFrom <= customTo ? { from: customFrom, to: customTo } : { from: customTo, to: customFrom };
  }, [timeframe, customFrom, customTo, today]);

  const counts = useMemo(() => countExcelRecords(state, dateRange), [state, dateRange]);

  const [selected, setSelected] = useState<Record<ExcelSheetId, boolean>>(() => {
    const initial = countExcelRecords(state, { from: shiftDay(today, -29), to: today });
    return {
      summary: true,
      routinesAndVaults: true,
      skills: true,
      dailyLogs: true,
      prep: initial.prep > 0,
      plan: initial.plan > 0,
      challenges: initial.challenges > 0,
      competitions: initial.competitions > 0,
    };
  });

  const selectedCount = ALL_EXCEL_SHEETS.filter((id) => selected[id]).length;
  const allSelected = selectedCount === ALL_EXCEL_SHEETS.length;

  const toggleAll = () => {
    const nextVal = !allSelected;
    setSelected(Object.fromEntries(ALL_EXCEL_SHEETS.map((id) => [id, nextVal])) as Record<ExcelSheetId, boolean>);
  };

  return (
    <Modal
      title={t.excel.title}
      eyebrow={t.backup.exportXlsxHint}
      onClose={onClose}
      wide
      footer={(
        <button
          type="button"
          disabled={selectedCount === 0}
          className="kh-btn pressable w-full"
          data-variant="solid"
          onClick={() => onExport({
            dateRange,
            sheets: selected,
            from: dateRange.from,
            to: dateRange.to,
          })}
        >
          <FileSpreadsheet size={16} />
          <span>{fmt(t.excel.exportBtn, { n: selectedCount })}</span>
          <Download size={15} />
        </button>
      )}
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <span className="kh-label">{t.excel.timeframe}</span>
          <Segmented
            value={timeframe}
            label={t.excel.timeframe}
            options={[
              { value: 'week', label: t.excel.last7 },
              { value: 'month', label: t.excel.last30 },
              { value: 'custom', label: t.excel.customRange },
            ]}
            onChange={setTimeframe}
          />
          {timeframe === 'custom' && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="space-y-1 text-[11px] font-bold text-muted">
                <span>{t.common.from}</span>
                <input
                  type="date"
                  aria-label={t.common.from}
                  value={customFrom}
                  onChange={(e) => e.target.value && setCustomFrom(e.target.value)}
                  className="kh-input"
                  data-size="sm"
                />
              </label>
              <label className="space-y-1 text-[11px] font-bold text-muted">
                <span>{t.common.to}</span>
                <input
                  type="date"
                  aria-label={t.common.to}
                  value={customTo}
                  onChange={(e) => e.target.value && setCustomTo(e.target.value)}
                  className="kh-input"
                  data-size="sm"
                />
              </label>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="kh-label !mb-0">{t.excel.sheetsLabel}</span>
            <button
              type="button"
              onClick={toggleAll}
              className="kh-btn pressable !min-h-0 !py-1 !px-2.5 text-[11px]"
            >
              {allSelected ? t.deleteData.clearAll : t.deleteData.selectAll}
            </button>
          </div>
          <div className="space-y-1.5">
            {ALL_EXCEL_SHEETS.map((id) => {
              const on = selected[id];
              const info = t.excel.sheets[id];
              const count = counts[id];
              return (
                <button
                  key={id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => setSelected((prev) => ({ ...prev, [id]: !prev[id] }))}
                  className={cn(
                    'pressable flex w-full items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 text-left transition-colors',
                    on
                      ? 'border-ink bg-inset'
                      : 'border-line bg-inset/60 opacity-70 hover:bg-hover',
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
                      <span className="block truncate text-xs font-extrabold text-ink">{info.label}</span>
                      <span className="block truncate text-[11px] font-medium text-muted">{info.desc}</span>
                    </span>
                  </span>
                  {id !== 'summary' && (
                    <span className="kh-tag shrink-0 tabular-nums">{count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}

import { Download, FileSpreadsheet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppState } from '../../context/AppContext';
import { normalizeDateRange, shiftDay, todayKey } from '../../utils/dates';
import {
  ALL_EXCEL_SHEETS,
  countExcelRecords,
  type ExcelDateRange,
  type ExcelSheetId,
} from '../../utils/excelExport';
import { fmt } from '../../utils/search';
import { CheckboxRow, Segmented } from '../common/Controls';
import { DateRangePills } from '../common/DateRangePills';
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
    const norm = normalizeDateRange({ from: customFrom, to: customTo });
    return { from: norm?.from ?? customFrom, to: norm?.to ?? customTo };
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
          data-variant="tone"
          data-tone="COND"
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
            <DateRangePills
              from={customFrom}
              to={customTo}
              max={today}
              fromLabel={t.common.from}
              toLabel={t.common.to}
              onFromChange={(v) => v && setCustomFrom(v)}
              onToChange={(v) => v && setCustomTo(v)}
              className="pt-1"
            />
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
              {allSelected ? t.common.clearAll : t.common.selectAll}
            </button>
          </div>
          <div className="space-y-1.5">
            {ALL_EXCEL_SHEETS.map((id) => {
              const on = selected[id];
              const info = t.excel.sheets[id];
              const count = counts[id];
              return (
                <CheckboxRow
                  key={id}
                  checked={on}
                  truncate
                  onToggle={() => setSelected((prev) => ({ ...prev, [id]: !prev[id] }))}
                  label={info.label}
                  description={info.desc}
                  badge={id !== 'summary' ? <span className="kh-tag shrink-0 tabular-nums">{count}</span> : undefined}
                />
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}

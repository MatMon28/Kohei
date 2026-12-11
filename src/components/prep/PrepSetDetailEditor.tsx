import { ChevronDown, SkipForward } from 'lucide-react';
import type { ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import type { PrepSet } from '../../types';
import { cn } from '../../utils/cn';
import {
  isTimeOnlySet,
  markPrepSet,
  prepSetAchieved,
  prepSetTarget,
  setPrepSetAchieved,
} from '../../utils/prep';
import { Collapse } from '../common/Collapse';
import { Stepper } from '../common/Controls';
import { KeypadNumField } from '../modals/NumericKeypadModal';

interface PrepSetDetailEditorProps {
  set: PrepSet;
  tone: string;
  moreOpen: boolean;
  onToggleMore: () => void;
  onPatchSet: (updater: (set: PrepSet) => PrepSet) => void;
  onDone?: () => void;
}

export function PrepSetDetailEditor({
  set,
  tone,
  moreOpen,
  onToggleMore,
  onPatchSet,
  onDone,
}: PrepSetDetailEditorProps): ReactElement {
  const { t } = useApp();
  const target = prepSetTarget(set);
  const achieved = prepSetAchieved(set);
  const timeOnly = isTimeOnlySet(set);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
          {t.prep.achieved}
        </span>
        <Stepper
          compact
          value={achieved ?? target}
          min={0}
          max={9999}
          label={t.prep.achieved}
          displayValue={(
            <>
              {set.status === 'SKIPPED' ? 0 : (achieved ?? target)}
              {timeOnly ? t.prep.secShort : ''}
              {target > 0 ? (
                <span className="text-xs font-semibold text-muted">
                  /{target}{timeOnly ? t.prep.secShort : ''}
                </span>
              ) : null}
            </>
          )}
          onChange={(next) => onPatchSet((s) => setPrepSetAchieved(s, next))}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="kh-chip pressable !h-8 !px-3 !text-xs"
          data-tone={set.status === 'SKIPPED' ? 'NEUTRAL' : undefined}
          aria-pressed={set.status === 'SKIPPED'}
          onClick={() => onPatchSet((s) => (
            s.status === 'SKIPPED' ? markPrepSet(s, 'FAILED') : markPrepSet(s, 'SKIPPED')
          ))}
        >
          <SkipForward size={13} /> {t.prep.skipSet}
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="kh-chip pressable !h-8 !px-2.5 !text-xs"
            aria-expanded={moreOpen}
            onClick={onToggleMore}
          >
            <ChevronDown
              size={14}
              className={cn('transition-transform duration-200', moreOpen && 'rotate-180')}
            />
            {t.prep.moreOptions}
          </button>
          {onDone && (
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              onClick={onDone}
            >
              {t.common.done}
            </button>
          )}
        </div>
      </div>

      <Collapse open={moreOpen}>
        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-1.5">
            <span className="whitespace-nowrap text-[0.75rem] font-bold text-muted">{t.prep.weightOverride}</span>
            <KeypadNumField
              label={t.prep.weightOverride}
              value={set.actualWeightKg ?? set.weightKg}
              onChange={(v) => onPatchSet((s) => ({ ...s, actualWeightKg: v }))}
              signed
              allowDecimal
              placeholder="0"
              suffix="kg"
              max={500}
              size="sm"
              tone={tone}
              className="!w-24"
            />
          </div>
          <input
            type="text"
            className="kh-input !min-h-8 w-full !py-1 !text-xs"
            value={set.note ?? ''}
            onChange={(e) => onPatchSet((s) => ({ ...s, note: e.target.value || undefined }))}
            placeholder={t.prep.setNotePlaceholder}
          />
        </div>
      </Collapse>
    </div>
  );
}

import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import {
  clampEarlyStartSeconds,
  type EarlyStartSeconds,
  type FocusTabataConfig,
} from '../../utils/focusTimers';
import { MultiStepKeypadModal, NumericKeypadModal } from '../modals/NumericKeypadModal';
import { FocusNumericKeypad } from './FocusNumericKeypad';

export type TabataFieldKey = 'workSeconds' | 'restSeconds' | 'rounds' | 'prepSeconds';
export const TABATA_STEPS: TabataFieldKey[] = ['workSeconds', 'restSeconds', 'rounds', 'prepSeconds'];

interface TabataSetupPanelProps {
  isFull: boolean;
  cardTone: string;
  tabataDraft: FocusTabataConfig;
  setTabataDraft: React.Dispatch<React.SetStateAction<FocusTabataConfig>>;
  tabataStepIdx: number;
  keypadText: string;
  setKeypadText: (next: string) => void;
  keypadDirty: boolean;
  setKeypadDirty: (dirty: boolean) => void;
  selectTabataStep: (idx: number) => void;
  handleKeypadSubmit: () => void;
  showTabataPresets: boolean;
  presetName: string;
  setPresetName: (name: string) => void;
  handleSaveTabataPreset: () => void;
  onClose: () => void;
}

/** Guided 4-step keypad setup panel for Tabata configuration. */
export function TabataSetupPanel({
  isFull,
  cardTone,
  tabataDraft,
  setTabataDraft,
  tabataStepIdx,
  keypadText,
  setKeypadText,
  keypadDirty,
  setKeypadDirty,
  selectTabataStep,
  handleKeypadSubmit,
  showTabataPresets,
  presetName,
  setPresetName,
  handleSaveTabataPreset,
  onClose,
}: TabataSetupPanelProps) {
  const { t } = useApp();

  return (
    <div className="kh-inner flex flex-1 flex-col justify-between gap-2.5 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-[0.06em]">{t.focus.tabataSetup}</span>
        <button
          type="button"
          className="kh-mini-btn pressable !size-7"
          onClick={onClose}
          aria-label={t.common.close}
        >
          <X size={14} />
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1" role="tablist" aria-label={t.focus.tabataSetup}>
        {TABATA_STEPS.map((key, idx) => {
          const label =
            key === 'workSeconds'
              ? t.focus.tabataWork
              : key === 'restSeconds'
                ? t.focus.tabataRest
                : key === 'rounds'
                  ? t.prep.rounds
                  : t.focus.tabataPrepShort;
          const displayVal = idx === tabataStepIdx ? keypadText || '0' : String(tabataDraft[key]);
          const unit = key === 'rounds' ? '×' : 's';
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={idx === tabataStepIdx}
              onClick={() => selectTabataStep(idx)}
              className={cn(
                'pressable rounded-[var(--inner-radius)] px-1.5 py-1.5 text-center transition-colors',
                idx === tabataStepIdx ? 'bg-ink text-on-ink' : 'bg-inset text-ink',
              )}
            >
              <div className="truncate text-[0.625rem] font-extrabold uppercase opacity-80">{label}</div>
              <div className="text-sm font-extrabold tabular-nums">
                {displayVal}
                {unit}
              </div>
            </button>
          );
        })}
      </div>

      <FocusNumericKeypad
        value={keypadText}
        onChange={(next) => {
          setKeypadDirty(true);
          setKeypadText(next);
        }}
        onSubmit={handleKeypadSubmit}
        submitLabel={tabataStepIdx < TABATA_STEPS.length - 1 ? t.common.next : t.common.done}
        compact={!isFull}
        tone={cardTone}
        replaceOnNextKey={!keypadDirty}
        fillHeight={isFull}
      />

      {/* Early-start bell lead (0 = Off, 1s, 3s, 5s) */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span className="text-[0.6875rem] font-extrabold uppercase tracking-[0.05em] text-muted">
          {t.focus.tabataEarlyStart}
        </span>
        <div className="flex items-center gap-1" role="group" aria-label={t.focus.tabataEarlyStart}>
          {([0, 1, 3, 5] as EarlyStartSeconds[]).map((sec) => {
            const active = clampEarlyStartSeconds(tabataDraft.earlyStartSeconds) === sec;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => setTabataDraft((d) => ({ ...d, earlyStartSeconds: sec }))}
                aria-pressed={active}
                className={cn(
                  'pressable kh-chip !min-h-7 !px-2.5 !py-0.5 !text-[0.6875rem] font-extrabold',
                  active && 'bg-ink text-on-ink',
                )}
              >
                {sec === 0 ? t.focus.tabataEarlyStartOff : `${sec}s`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Save Tabata configuration (Focus Mode only) */}
      {showTabataPresets && (
        <div className="flex items-center gap-1.5 border-t border-line pt-2">
          <input
            type="text"
            className="kh-input !min-h-9 flex-1 !text-xs"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder={t.focus.saveTabataPlaceholder}
          />
          <button
            type="button"
            className="kh-btn pressable"
            data-size="sm"
            disabled={!presetName.trim()}
            onClick={handleSaveTabataPreset}
          >
            {t.common.save}
          </button>
        </div>
      )}
    </div>
  );
}

interface FocusTimerModalsProps {
  cardTone: string;
  addingPreset: boolean;
  onCloseAddingPreset: () => void;
  onAddCountdownPreset: (totalSeconds: number) => void;
  cdEditStep: 'min' | 'sec' | null;
  cdMins: number;
  cdSecs: number;
  onCloseCdEdit: () => void;
  onSaveCdEdit: (totalSeconds: number) => void;
  tabataDirectStep: 'workSeconds' | 'restSeconds' | null;
  tabataConfig: FocusTabataConfig;
  onCloseTabataDirect: () => void;
  onSaveTabataDirect: (workSeconds: number, restSeconds: number) => void;
  tabataRoundsModalOpen: boolean;
  onCloseTabataRounds: () => void;
  onSaveTabataRounds: (rounds: number) => void;
}

/** Numeric keypad modals for Countdown preset creation, direct MM:SS edit, and Tabata direct edit. */
export function FocusTimerModals({
  cardTone,
  addingPreset,
  onCloseAddingPreset,
  onAddCountdownPreset,
  cdEditStep,
  cdMins,
  cdSecs,
  onCloseCdEdit,
  onSaveCdEdit,
  tabataDirectStep,
  tabataConfig,
  onCloseTabataDirect,
  onSaveTabataDirect,
  tabataRoundsModalOpen,
  onCloseTabataRounds,
  onSaveTabataRounds,
}: FocusTimerModalsProps) {
  const { t } = useApp();

  return (
    <>
      {addingPreset && (
        <MultiStepKeypadModal
          title={t.focus.customPreset}
          tone={cardTone}
          doneLabel={t.common.add}
          steps={[
            { key: 'min', label: t.common.min, value: 0, min: 0, max: 180, allowEmpty: false },
            { key: 'sec', label: t.prep.secShort, value: 45, min: 0, max: 59, allowEmpty: false },
          ]}
          onSave={(vals) => {
            const total = Math.round((vals.min ?? 0) * 60 + (vals.sec ?? 0));
            if (total > 0) onAddCountdownPreset(total);
          }}
          onClose={onCloseAddingPreset}
        />
      )}

      {cdEditStep !== null && (
        <MultiStepKeypadModal
          title={t.focus.countdown}
          tone={cardTone}
          initialStepKey={cdEditStep}
          steps={[
            { key: 'min', label: t.common.min, value: cdMins, min: 0, max: 180, allowEmpty: false },
            { key: 'sec', label: t.prep.secShort, value: cdSecs, min: 0, max: 59, allowEmpty: false },
          ]}
          onSave={(vals) => {
            const total = Math.round((vals.min ?? 0) * 60 + (vals.sec ?? 0));
            if (total > 0) onSaveCdEdit(total);
          }}
          onClose={onCloseCdEdit}
        />
      )}

      {tabataDirectStep !== null && (
        <MultiStepKeypadModal
          title={t.focus.tabataSetup}
          tone={cardTone}
          initialStepKey={tabataDirectStep}
          steps={[
            { key: 'workSeconds', label: t.focus.tabataWork, value: tabataConfig.workSeconds, suffix: 's', min: 1, max: 999, allowEmpty: false },
            { key: 'restSeconds', label: t.focus.tabataRest, value: tabataConfig.restSeconds, suffix: 's', min: 0, max: 999, allowEmpty: false },
          ]}
          onSave={(vals) => {
            onSaveTabataDirect(
              Math.max(1, Math.round(vals.workSeconds ?? tabataConfig.workSeconds)),
              Math.max(0, Math.round(vals.restSeconds ?? tabataConfig.restSeconds)),
            );
          }}
          onClose={onCloseTabataDirect}
        />
      )}

      {tabataRoundsModalOpen && (
        <NumericKeypadModal
          title={t.prep.rounds}
          tone={cardTone}
          initialValue={tabataConfig.rounds}
          suffix="×"
          min={1}
          max={99}
          allowEmpty={false}
          onSave={(val) => {
            onSaveTabataRounds(Math.max(1, Math.round(val ?? tabataConfig.rounds)));
          }}
          onClose={onCloseTabataRounds}
        />
      )}
    </>
  );
}

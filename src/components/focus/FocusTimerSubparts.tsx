import { useState, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import {
  clampEarlyStartSeconds,
  type EarlyStartSeconds,
  type FocusTabataConfig,
} from '../../utils/focusTimers';
import { ChipChoice } from '../common/Controls';
import { MultiStepKeypadModal, NumericKeypadModal } from '../modals/NumericKeypadModal';

function buildTabataConfig(
  vals: Record<string, number | undefined>,
  fallback: FocusTabataConfig,
  earlyStartSeconds: EarlyStartSeconds,
): FocusTabataConfig {
  return {
    workSeconds: Math.max(1, Math.round(vals.workSeconds ?? fallback.workSeconds)),
    restSeconds: Math.max(0, Math.round(vals.restSeconds ?? fallback.restSeconds)),
    rounds: Math.max(1, Math.round(vals.rounds ?? fallback.rounds)),
    prepSeconds: Math.max(0, Math.round(vals.prepSeconds ?? fallback.prepSeconds)),
    earlyStartSeconds,
  };
}

/** Guided 4-step keypad modal for Tabata configuration, early-start bell lead, and preset saving. */
export function TabataSetupModal({
  cardTone,
  tabataConfig,
  showTabataPresets,
  onSaveConfig,
  onSavePreset,
  onClose,
}: {
  cardTone: string;
  tabataConfig: FocusTabataConfig;
  showTabataPresets: boolean;
  onSaveConfig: (config: FocusTabataConfig) => void;
  onSavePreset: (name: string, config: FocusTabataConfig) => void;
  onClose: () => void;
}): ReactElement {
  const { t } = useApp();
  const [earlyStart, setEarlyStart] = useState<EarlyStartSeconds>(() =>
    clampEarlyStartSeconds(tabataConfig.earlyStartSeconds),
  );
  const [presetName, setPresetName] = useState('');

  return (
    <MultiStepKeypadModal
      title={t.focus.tabataSetup}
      tone={cardTone}
      steps={[
        { key: 'workSeconds', label: t.focus.tabataWork, value: tabataConfig.workSeconds, suffix: 's', min: 1, max: 999, allowEmpty: false },
        { key: 'restSeconds', label: t.focus.tabataRest, value: tabataConfig.restSeconds, suffix: 's', min: 0, max: 999, allowEmpty: false },
        { key: 'rounds', label: t.prep.rounds, value: tabataConfig.rounds, suffix: '×', min: 1, max: 99, allowEmpty: false },
        { key: 'prepSeconds', label: t.focus.tabataPrepShort, value: tabataConfig.prepSeconds, suffix: 's', min: 0, max: 999, allowEmpty: false },
      ]}
      onSave={(vals) => onSaveConfig(buildTabataConfig(vals, tabataConfig, earlyStart))}
      onClose={onClose}
      renderFooter={(vals) => (
        <div className="space-y-2 border-t border-line pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">
              {t.focus.tabataEarlyStart}
            </span>
            <ChipChoice
              allowDeselect={false}
              compact
              tone={cardTone}
              label={t.focus.tabataEarlyStart}
              value={String(earlyStart)}
              options={(['0', '1', '3', '5'] as const).map((v) => ({
                value: v,
                label: v === '0' ? t.focus.tabataEarlyStartOff : `${v}s`,
              }))}
              onChange={(next) => {
                if (next !== undefined) setEarlyStart(Number(next) as EarlyStartSeconds);
              }}
            />
          </div>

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
                data-variant="tone"
                data-tone={cardTone}
                disabled={!presetName.trim()}
                onClick={() => {
                  const trimmed = presetName.trim();
                  if (!trimmed) return;
                  onSavePreset(trimmed, buildTabataConfig(vals, tabataConfig, earlyStart));
                  setPresetName('');
                }}
              >
                {t.common.save}
              </button>
            </div>
          )}
        </div>
      )}
    />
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
}: FocusTimerModalsProps): ReactElement {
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

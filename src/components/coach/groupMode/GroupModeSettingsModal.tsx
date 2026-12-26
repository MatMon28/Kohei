import { KeyRound, Lock } from 'lucide-react';
import { useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { isAndroidApp } from '../../../utils/android';
import {
  clearPinLockout,
  hasCoachPin,
  hasCoachRecovery,
  hashCoachPin,
  hashRecoveryAnswer,
} from '../../../utils/coachPin';
import { SwitchRow } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { GroupPinModal } from './GroupPinModal';
import { GroupRecoverySetupModal } from './GroupPinRecoveryModal';

/**
 * In-session Group Mode settings sheet (opened directly when no PIN is set, or after verifying Coach PIN).
 */
export function GroupModeSettingsModal({ onClose }: { onClose: () => void }) {
  const { t } = useAppState();
  const { session, groupModeSettings, activeGroup, updateSessionSettings } = useCoachGroupMode();
  const gm = t.coach.groupMode;
  const [changingPin, setChangingPin] = useState(false);
  const [confirmRemovePin, setConfirmRemovePin] = useState(false);
  const [editingRecovery, setEditingRecovery] = useState(false);
  const showAndroidPin = isAndroidApp();
  const hasPin = hasCoachPin(groupModeSettings);
  const hasRecovery = hasCoachRecovery(groupModeSettings);

  return (
    <>
      <Modal
        title={gm.settingsTitle}
        onClose={onClose}
        fitContent
        tone={activeGroup?.tone ?? 'COND'}
        footer={
          <button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={onClose}>
            {t.common.done}
          </button>
        }
      >
        <div className="space-y-4">
          <div className="divide-y divide-line rounded-2xl bg-inset px-3.5 [&>div]:min-h-12 [&>div]:py-2.5">
            <SwitchRow
              label={gm.hideApparatusLabel}
              checked={session.hideApparatusTab}
              onChange={(checked) => updateSessionSettings({ hideApparatusTab: checked })}
            />
            {!session.hideApparatusTab && (
              <SwitchRow
                label={gm.lockApparatusLabel}
                checked={session.lockApparatusTab}
                onChange={(checked) => updateSessionSettings({ lockApparatusTab: checked })}
              />
            )}
            <SwitchRow
              label={gm.hideStatsLabel}
              checked={session.hideStatsTab}
              onChange={(checked) => updateSessionSettings({ hideStatsTab: checked })}
            />
            <SwitchRow
              label={gm.keepAwakeLabel}
              checked={session.keepScreenAwake}
              onChange={(checked) => updateSessionSettings({ keepScreenAwake: checked })}
            />
            {showAndroidPin && (
              <SwitchRow
                label={gm.androidPinLabel}
                checked={session.androidPinScreen}
                onChange={(checked) => updateSessionSettings({ androidPinScreen: checked })}
              />
            )}
          </div>

          <div className="divide-y divide-line rounded-2xl bg-inset px-3.5">
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
                <Lock size={15} className="flex-none text-muted" aria-hidden="true" />
                <span className="truncate">{gm.pinSection}</span>
              </div>
              {hasPin ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="kh-btn pressable flex-none bg-card"
                    data-size="sm"
                    onClick={() => setChangingPin(true)}
                  >
                    {gm.changePinBtn}
                  </button>
                  <button
                    type="button"
                    className="kh-btn pressable flex-none"
                    data-size="sm"
                    data-variant="danger"
                    onClick={() => setConfirmRemovePin(true)}
                  >
                    {gm.removePinBtn}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="kh-btn pressable flex-none bg-card"
                  data-size="sm"
                  onClick={() => setChangingPin(true)}
                >
                  {gm.setPinBtn}
                </button>
              )}
            </div>

            {hasPin && (
              <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
                  <KeyRound size={15} className="flex-none text-muted" aria-hidden="true" />
                  <span className="truncate">{gm.recoverySection}</span>
                </div>
                <button
                  type="button"
                  className="kh-btn pressable flex-none bg-card"
                  data-size="sm"
                  data-variant={hasRecovery ? undefined : 'tone'}
                  data-tone="COND"
                  onClick={() => setEditingRecovery(true)}
                >
                  {hasRecovery ? gm.recoveryEditBtn : gm.recoverySetBtn}
                </button>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {confirmRemovePin && (
        <Modal
          title={gm.removePinConfirmTitle}
          fitContent
          onClose={() => setConfirmRemovePin(false)}
          footer={
            <div className="flex gap-2">
              <button
                type="button"
                className="kh-btn pressable flex-1"
                onClick={() => setConfirmRemovePin(false)}
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                className="kh-btn pressable flex-1"
                data-variant="danger"
                onClick={() => {
                  clearPinLockout();
                  updateSessionSettings({
                    pin: undefined,
                    pinHash: undefined,
                    recoveryQuestion: undefined,
                    recoveryAnswerHash: undefined,
                  });
                  setConfirmRemovePin(false);
                }}
              >
                {gm.removePinBtn}
              </button>
            </div>
          }
        >
          <p className="text-[0.9375rem] leading-relaxed text-muted">{gm.removePinConfirmMsg}</p>
        </Modal>
      )}

      {changingPin && (
        <GroupPinModal
          mode="create"
          requireRecovery={!hasRecovery}
          initialRecoveryQuestion={groupModeSettings.recoveryQuestion}
          onCreated={(nextPin) => {
            updateSessionSettings({ pin: undefined, pinHash: hashCoachPin(nextPin) });
            setChangingPin(false);
          }}
          onCreatedWithRecovery={({ pin: nextPin, recoveryQuestion, recoveryAnswer }) => {
            updateSessionSettings({
              pin: undefined,
              pinHash: hashCoachPin(nextPin),
              recoveryQuestion,
              recoveryAnswerHash: hashRecoveryAnswer(recoveryAnswer),
            });
            setChangingPin(false);
          }}
          onClose={() => setChangingPin(false)}
        />
      )}

      {editingRecovery && (
        <GroupRecoverySetupModal
          initialQuestion={groupModeSettings.recoveryQuestion}
          onSave={({ question, answer }) => {
            updateSessionSettings({
              recoveryQuestion: question,
              recoveryAnswerHash: hashRecoveryAnswer(answer),
            });
            setEditingRecovery(false);
          }}
          onClose={() => setEditingRecovery(false)}
        />
      )}
    </>
  );
}

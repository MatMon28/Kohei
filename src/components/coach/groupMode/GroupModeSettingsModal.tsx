import { Settings } from 'lucide-react';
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
        eyebrow={activeGroup?.name}
        onClose={onClose}
        tone={activeGroup?.tone ?? 'COND'}
        headerAction={
          <span className="kh-tile-icon" data-tone={activeGroup?.tone ?? 'COND'} data-tone-ink aria-hidden="true">
            <Settings size={18} />
          </span>
        }
        footer={
          <button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={onClose}>
            {t.common.done}
          </button>
        }
      >
        <div className="space-y-3">
          <div className="kh-card divide-y divide-line px-3">
            <SwitchRow
              label={gm.hideApparatusLabel}
              hint={gm.hideApparatusHint}
              checked={session.hideApparatusTab}
              onChange={(checked) => updateSessionSettings({ hideApparatusTab: checked })}
            />
            <SwitchRow
              label={gm.lockApparatusLabel}
              hint={gm.lockApparatusHint}
              checked={session.lockApparatusTab}
              onChange={(checked) => updateSessionSettings({ lockApparatusTab: checked })}
            />
            <SwitchRow
              label={gm.hideStatsLabel}
              hint={gm.hideStatsHint}
              checked={session.hideStatsTab}
              onChange={(checked) => updateSessionSettings({ hideStatsTab: checked })}
            />
            <SwitchRow
              label={gm.keepAwakeLabel}
              hint={gm.keepAwakeHint}
              checked={session.keepScreenAwake}
              onChange={(checked) => updateSessionSettings({ keepScreenAwake: checked })}
            />
            {showAndroidPin && (
              <SwitchRow
                label={gm.androidPinLabel}
                hint={gm.androidPinHint}
                checked={session.androidPinScreen}
                onChange={(checked) => updateSessionSettings({ androidPinScreen: checked })}
              />
            )}
          </div>

          <div className="kh-card divide-y divide-line">
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold">{gm.pinSection}</div>
                <div className="text-xs font-medium text-muted">
                  {hasPin ? gm.pinSavedHint : gm.pinSetupHint}
                </div>
              </div>
              {hasPin ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    className="kh-btn pressable flex-none"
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
                  className="kh-btn pressable flex-none"
                  data-size="sm"
                  onClick={() => setChangingPin(true)}
                >
                  {gm.setPinBtn}
                </button>
              )}
            </div>

            {hasPin && (
              <div className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <div className="text-sm font-extrabold">{gm.recoverySection}</div>
                  <div className="text-xs font-medium text-muted">
                    {hasRecovery ? gm.recoverySavedHint : gm.recoveryMissingHint}
                  </div>
                </div>
                <button
                  type="button"
                  className="kh-btn pressable flex-none"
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

import { Settings } from 'lucide-react';
import { useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { isAndroidApp } from '../../../utils/android';
import { hasCoachRecovery, hashCoachPin, hashRecoveryAnswer } from '../../../utils/coachPin';
import { SwitchRow } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { GroupPinModal } from './GroupPinModal';
import { GroupRecoverySetupModal } from './GroupPinRecoveryModal';

/**
 * PIN-protected in-session Group Mode settings sheet (opened only after verifying Coach PIN).
 */
export function GroupModeSettingsModal({ onClose }: { onClose: () => void }) {
  const { t } = useAppState();
  const { session, groupModeSettings, activeGroup, updateSessionSettings } = useCoachGroupMode();
  const gm = t.coach.groupMode;
  const [changingPin, setChangingPin] = useState(false);
  const [editingRecovery, setEditingRecovery] = useState(false);
  const showAndroidPin = isAndroidApp();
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
              label={gm.lockApparatusLabel}
              hint={gm.lockApparatusHint}
              checked={session.lockApparatusTab}
              onChange={(checked) => updateSessionSettings({ lockApparatusTab: checked })}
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
            <div className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <div className="text-sm font-extrabold">{gm.pinSection}</div>
                <div className="text-xs font-medium text-muted">{gm.pinSavedHint}</div>
              </div>
              <button
                type="button"
                className="kh-btn pressable flex-none"
                data-size="sm"
                onClick={() => setChangingPin(true)}
              >
                {gm.changePinBtn}
              </button>
            </div>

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
          </div>
        </div>
      </Modal>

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

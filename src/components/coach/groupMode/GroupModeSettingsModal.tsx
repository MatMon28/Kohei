import { Settings } from 'lucide-react';
import { useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { isAndroidApp } from '../../../utils/android';
import { SwitchRow } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { GroupPinModal } from './GroupPinModal';

/**
 * PIN-protected in-session Group Mode settings sheet (opened only after verifying Coach PIN).
 */
export function GroupModeSettingsModal({ onClose }: { onClose: () => void }) {
  const { t } = useAppState();
  const { session, activeGroup, updateSessionSettings } = useCoachGroupMode();
  const gm = t.coach.groupMode;
  const [changingPin, setChangingPin] = useState(false);
  const showAndroidPin = isAndroidApp();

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

          <div className="kh-card flex items-center justify-between gap-3 p-3">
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
        </div>
      </Modal>

      {changingPin && (
        <GroupPinModal
          mode="create"
          onCreated={(nextPin) => {
            updateSessionSettings({ pin: nextPin });
            setChangingPin(false);
          }}
          onClose={() => setChangingPin(false)}
        />
      )}
    </>
  );
}

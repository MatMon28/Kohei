import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Settings } from '../../types';
import { isAndroidApp } from '../../utils/android';
import { onNativeExportFinished, takeNativeExports, type NativeExportRecord } from '../../utils/fileExport';
import { fmt } from '../../utils/search';
import { Modal } from '../common/Modal';
import { DurationKeypadModal } from '../common/TimeKeypadModal';
import { SettingsAppearanceSection } from './settings/SettingsAppearanceSection';
import { SettingsDataSection } from './settings/SettingsDataSection';
import { SettingsPagesSection, SettingsPlanSection } from './settings/SettingsPagesSection';
import { SettingsPrepSection } from './settings/SettingsPrepSection';
import { SettingsScheduleSection, type DurationEditorConfig } from './settings/SettingsScheduleSection';
import { SettingsTrainingSection } from './settings/SettingsTrainingSection';

/**
 * Settings coordinator: manages modal-level state (duration keypad, recovered Android exports)
 * and composes domain sections under `src/components/modals/settings/`.
 */
export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { state, mutate, t } = useApp();
  const patch = (change: Partial<Settings>) => mutate((s) => ({ ...s, settings: { ...s.settings, ...change } }));
  const [profileSectionOpen, setProfileSectionOpen] = useState(false);
  const [recoveredExport, setRecoveredExport] = useState<NativeExportRecord | null>(null);
  const [durationEditor, setDurationEditor] = useState<DurationEditorConfig | null>(null);
  const androidApp = isAndroidApp();

  useEffect(() => {
    if (!androidApp) return undefined;
    let alive = true;
    const consume = () => {
      void takeNativeExports().then((records) => {
        if (!alive || !records.length) return;
        const latest = records[records.length - 1];
        setRecoveredExport(latest);
        setProfileSectionOpen(true);
        if (latest.status === 'saved' && latest.filename?.endsWith('.json')) {
          const now = new Date().toISOString();
          mutate((s) => ({ ...s, settings: { ...s.settings, lastBackupAt: now } }));
        }
      });
    };
    consume();
    const stopListening = onNativeExportFinished(consume);
    return () => {
      alive = false;
      stopListening();
    };
  }, [androidApp, mutate]);

  return (
    <Modal
      title={t.settings.title}
      onClose={onClose}
      wide
      tall
      hideHeaderOnScroll
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={onClose}>{t.common.done}</button>}
    >
      <div className="space-y-3">
        <SettingsAppearanceSection patch={patch} />
        <SettingsTrainingSection patch={patch} />
        <SettingsPlanSection patch={patch} />
        <SettingsPrepSection patch={patch} />
        <SettingsPagesSection patch={patch} />
        <SettingsScheduleSection patch={patch} onEditDuration={setDurationEditor} />
        <SettingsDataSection
          onClose={onClose}
          profileSectionOpen={profileSectionOpen}
          onProfileSectionOpenChange={setProfileSectionOpen}
          recoveredExport={recoveredExport}
          onClearRecoveredExport={() => setRecoveredExport(null)}
        />
        <p className="text-center text-xs font-semibold text-muted">{fmt(t.settings.version, { n: state.schemaVersion })}</p>
      </div>
      {durationEditor && (
        <DurationKeypadModal
          title={durationEditor.title}
          initialMinutes={durationEditor.initialMinutes}
          min={durationEditor.min}
          max={durationEditor.max}
          tone={durationEditor.tone}
          onSave={durationEditor.onSave}
          onClose={() => setDurationEditor(null)}
        />
      )}
    </Modal>
  );
}

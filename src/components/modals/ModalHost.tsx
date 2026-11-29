import { useApp } from '../../context/AppContext';
import { AttemptEditModal } from './AttemptEditModal';
import { ConditioningModal } from './ConditioningModal';
import { LogAttemptModal } from './LogAttemptModal';
import { MeetModal } from './MeetModal';
import { ProfileModal } from './ProfileModal';
import { RoutineBuilderModal } from './RoutineBuilderModal';
import { SettingsModal } from './SettingsModal';
import { SkillFormModal } from './SkillFormModal';
import { VaultFormModal } from './VaultFormModal';

/** Renders the stack of global dialogs opened with `openModal` (later entries sit on top). */
export function ModalHost() {
  const { modals, closeModal } = useApp();
  return (
    <>
      {modals.map((modal) => {
        const onClose = () => closeModal(modal.id);
        switch (modal.type) {
          case 'log': return <LogAttemptModal key={modal.id} apparatus={modal.apparatus} date={modal.date} onClose={onClose} />;
          case 'attempt': return <AttemptEditModal key={modal.id} kind={modal.kind} attemptId={modal.attemptId} onClose={onClose} />;
          case 'skill': return <SkillFormModal key={modal.id} skillId={modal.skillId} apparatus={modal.apparatus} name={modal.name} stacked={modal.stacked} onSaved={modal.onSaved} onClose={onClose} />;
          case 'routine': return <RoutineBuilderModal key={modal.id} routineId={modal.routineId} apparatus={modal.apparatus} name={modal.name} stacked={modal.stacked} onSaved={modal.onSaved} onClose={onClose} />;
          case 'vault': return <VaultFormModal key={modal.id} routineId={modal.routineId} name={modal.name} stacked={modal.stacked} onSaved={modal.onSaved} onClose={onClose} />;
          case 'conditioning': return <ConditioningModal key={modal.id} logId={modal.logId} date={modal.date} onClose={onClose} />;
          case 'meet': return <MeetModal key={modal.id} meetId={modal.meetId} onClose={onClose} />;
          case 'profile': return <ProfileModal key={modal.id} onClose={onClose} />;
          case 'settings': return <SettingsModal key={modal.id} onClose={onClose} />;
        }
      })}
    </>
  );
}

import { useApp } from '../../context/AppContext';
import { AddSkillPickerModal } from './AddSkillPickerModal';
import { AttemptEditModal } from './AttemptEditModal';
import { ConditioningModal } from './ConditioningModal';
import { CopBrowserModal } from './CopBrowserModal';
import { LogAttemptModal } from './LogAttemptModal';
import { MeetModal } from './MeetModal';
import { ProfileModal } from './ProfileModal';
import { RoutineBuilderModal } from './RoutineBuilderModal';
import { SettingsModal } from './SettingsModal';
import { SkillDetailModal } from './SkillDetailModal';
import { SkillFormModal } from './SkillFormModal';

/** Renders the stack of global dialogs opened with `openModal` (later entries sit on top). */
export function ModalHost() {
  const { modals, closeModal } = useApp();
  return (
    <>
      {modals.map((modal) => {
        const onClose = () => closeModal(modal.id);
        switch (modal.type) {
          case 'log': return <LogAttemptModal key={modal.id} apparatus={modal.apparatus} date={modal.date} dockId={modal.dockId} onClose={onClose} />;
          case 'attempt': return <AttemptEditModal key={modal.id} kind={modal.kind} attemptId={modal.attemptId} onClose={onClose} />;
          case 'skill': return <SkillFormModal key={modal.id} skillId={modal.skillId} apparatus={modal.apparatus} name={modal.name} stacked={modal.stacked} addToLearning={modal.addToLearning} dockId={modal.dockId} onSaved={modal.onSaved} onClose={onClose} />;
          case 'skillDetail': return <SkillDetailModal key={modal.id} skillId={modal.skillId} stacked={modal.stacked} onClose={onClose} />;
          case 'addSkill': return <AddSkillPickerModal key={modal.id} apparatus={modal.apparatus} dockId={modal.dockId} onClose={onClose} />;
          case 'copBrowser': return <CopBrowserModal key={modal.id} apparatus={modal.apparatus} onClose={onClose} />;
          case 'routine': return <RoutineBuilderModal key={modal.id} routineId={modal.routineId} apparatus={modal.apparatus} name={modal.name} stacked={modal.stacked} dockId={modal.dockId} onSaved={modal.onSaved} onClose={onClose} />;
          case 'vault': return <RoutineBuilderModal key={modal.id} routineId={modal.routineId} apparatus="VT" name={modal.name} stacked={modal.stacked} dockId={modal.dockId} onSaved={modal.onSaved} onClose={onClose} />;
          case 'conditioning': return <ConditioningModal key={modal.id} logId={modal.logId} date={modal.date} dockId={modal.dockId} onClose={onClose} />;
          case 'meet': return <MeetModal key={modal.id} meetId={modal.meetId} dockId={modal.dockId} onClose={onClose} />;
          case 'profile': return <ProfileModal key={modal.id} onClose={onClose} />;
          case 'settings': return <SettingsModal key={modal.id} onClose={onClose} />;
        }
      })}
    </>
  );
}

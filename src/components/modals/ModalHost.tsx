import { useAppUi } from '../../context/AppContext';
import { AddSkillPickerModal } from './AddSkillPickerModal';
import { ApplyPlanModal } from './ApplyPlanModal';
import { AttemptEditModal } from './AttemptEditModal';
import { CopBrowserModal } from './CopBrowserModal';
import { CopyFromPastModal } from './CopyFromPastModal';
import { LogAttemptModal } from './LogAttemptModal';
import { MeetModal } from './MeetModal';
import { PlanTemplatesModal } from './PlanTemplatesModal';
import { PrepCategoryModal } from './PrepCategoryModal';
import { PrepLogModal } from './PrepLogModal';
import { PrepPlanModal } from './PrepPlanModal';
import { ProfileModal } from './ProfileModal';
import { RoutineBuilderModal } from './RoutineBuilderModal';
import { SaveWeekAsPlanModal } from './SaveWeekAsPlanModal';
import { SettingsModal } from './SettingsModal';
import { SkillDetailModal } from './SkillDetailModal';
import { SkillFormModal } from './SkillFormModal';
import { AthleteProfileModal } from '../coach/modals/AthleteProfileModal';
import { CoachBlockModal } from '../coach/modals/CoachBlockModal';
import { CoachCopyWeekModal } from '../coach/modals/CoachCopyWeekModal';
import { CoachGroupModal } from '../coach/modals/CoachGroupModal';
import { CoachHoursModal } from '../coach/modals/CoachHoursModal';
import { CoachInjuryModal } from '../coach/modals/CoachInjuryModal';
import { CoachPersonModal } from '../coach/modals/CoachPersonModal';
import { CoachPlanTemplatesModal } from '../coach/modals/CoachPlanTemplatesModal';
import { AddSongToFolderModal } from './AddSongToFolderModal';
import { CoachMusicPlayerModal } from './CoachMusicPlayerModal';
import { CopyMusicModal } from './CopyMusicModal';
import { MusicBundleModal } from './MusicBundleModal';
import { MusicImportModal } from './MusicImportModal';
import { NewFolderModal } from './NewFolderModal';
import { TrimSilenceModal } from './TrimSilenceModal';

/** Renders the stack of global dialogs opened with `openModal` (later entries sit on top). */
export function ModalHost() {
  const { modals, closeModal } = useAppUi();
  return (
    <>
      {modals.map((modal) => {
        const onClose = () => closeModal(modal.id);
        switch (modal.type) {
          case 'log': return <LogAttemptModal key={modal.id} apparatus={modal.apparatus} date={modal.date} dockId={modal.dockId} onClose={onClose} />;
          case 'attempt': return <AttemptEditModal key={modal.id} kind={modal.kind} attemptId={modal.attemptId} onClose={onClose} />;
          case 'skill': return <SkillFormModal key={modal.id} skillId={modal.skillId} apparatus={modal.apparatus} name={modal.name} stacked={modal.stacked} addToLearning={modal.addToLearning} dockId={modal.dockId} onSaved={modal.onSaved} onClose={onClose} />;
          case 'skillDetail':
            return (
              <SkillDetailModal
                key={modal.id}
                skillId={modal.skillId}
                stacked={modal.stacked}
                selectorMode={modal.selectorMode}
                selectedCount={modal.selectedCount}
                onAdd={modal.onAddFromSelector}
                onRemove={modal.onRemoveFromSelector}
                onClose={onClose}
              />
            );
          case 'addSkill': return <AddSkillPickerModal key={modal.id} apparatus={modal.apparatus} dockId={modal.dockId} onClose={onClose} />;
          case 'copBrowser': return <CopBrowserModal key={modal.id} apparatus={modal.apparatus} onClose={onClose} />;
          case 'routine': return <RoutineBuilderModal key={modal.id} routineId={modal.routineId} apparatus={modal.apparatus} name={modal.name} stacked={modal.stacked} dockId={modal.dockId} onSaved={modal.onSaved} onClose={onClose} />;
          case 'vault': return <RoutineBuilderModal key={modal.id} routineId={modal.routineId} apparatus="VT" name={modal.name} stacked={modal.stacked} dockId={modal.dockId} onSaved={modal.onSaved} onClose={onClose} />;
          case 'prepPlan': return <PrepPlanModal key={modal.id} planId={modal.planId} categoryId={modal.categoryId} duplicateFromId={modal.duplicateFromId} dockId={modal.dockId} onClose={onClose} />;
          case 'prepLog': return <PrepLogModal key={modal.id} logId={modal.logId} categoryId={modal.categoryId} planId={modal.planId} date={modal.date} blockContext={modal.blockContext} dockId={modal.dockId} onClose={onClose} />;
          case 'prepCategories': return <PrepCategoryModal key={modal.id} dockId={modal.dockId} onClose={onClose} />;
          case 'meet': return <MeetModal key={modal.id} meetId={modal.meetId} dockId={modal.dockId} onClose={onClose} />;
          case 'profile': return <ProfileModal key={modal.id} onClose={onClose} />;
          case 'settings': return <SettingsModal key={modal.id} onClose={onClose} />;
          case 'planTemplates': return <PlanTemplatesModal key={modal.id} initialTemplateId={modal.initialTemplateId} onClose={onClose} />;
          case 'saveWeekAsPlan': return <SaveWeekAsPlanModal key={modal.id} weekStart={modal.weekStart} onClose={onClose} />;
          case 'applyPlanTemplate': return <ApplyPlanModal key={modal.id} templateId={modal.templateId} defaultStartDate={modal.defaultStartDate} onClose={onClose} />;
          case 'copyFromPast':
            if (modal.targetType === 'week') {
              return <CopyFromPastModal key={modal.id} targetType="week" toWeekStart={modal.toWeekStart} onClose={onClose} />;
            }
            if (modal.targetType === 'day') {
              return <CopyFromPastModal key={modal.id} targetType="day" toDate={modal.toDate} onClose={onClose} />;
            }
            return (
              <CopyFromPastModal
                key={modal.id}
                targetType="apparatus"
                toDate={modal.toDate}
                apparatus={modal.apparatus}
                targetSessionId={modal.targetSessionId}
                replaceBlockId={modal.replaceBlockId}
                onClose={onClose}
              />
            );
          case 'coachBlock':
            return (
              <CoachBlockModal
                key={modal.id}
                groupId={modal.groupId}
                date={modal.date}
                sessionId={modal.sessionId}
                blockId={modal.blockId}
                defaultStartTime={modal.defaultStartTime}
                defaultScope={modal.defaultScope}
                dockId={modal.dockId}
                onClose={onClose}
              />
            );
          case 'coachGroup':
            return <CoachGroupModal key={modal.id} groupId={modal.groupId} dockId={modal.dockId} onClose={onClose} />;
          case 'coachAthlete':
            return (
              <AthleteProfileModal
                key={modal.id}
                athleteId={modal.athleteId}
                initialTab={modal.initialTab}
                defaultGroupId={modal.defaultGroupId}
                dockId={modal.dockId}
                onClose={onClose}
              />
            );
          case 'coachInjury':
            return (
              <CoachInjuryModal
                key={modal.id}
                athleteId={modal.athleteId}
                injuryId={modal.injuryId}
                dockId={modal.dockId}
                onClose={onClose}
              />
            );
          case 'coachPerson':
            return <CoachPersonModal key={modal.id} personId={modal.personId} dockId={modal.dockId} onClose={onClose} />;
          case 'coachHours':
            return <CoachHoursModal key={modal.id} personId={modal.personId} onClose={onClose} />;
          case 'coachPlanTemplates':
            return <CoachPlanTemplatesModal key={modal.id} groupId={modal.groupId} weekStart={modal.weekStart} onClose={onClose} />;
          case 'coachCopyWeek':
            return <CoachCopyWeekModal key={modal.id} groupId={modal.groupId} toWeekStart={modal.toWeekStart} onClose={onClose} />;
          case 'musicImport':
            return <MusicImportModal key={modal.id} initialItems={modal.initialItems} source={modal.source} onClose={onClose} />;
          case 'coachMusicPlayer':
            return <CoachMusicPlayerModal key={modal.id} onClose={onClose} />;
          case 'musicNewFolder':
            return <NewFolderModal key={modal.id} folderId={modal.folderId} onClose={onClose} />;
          case 'musicAddSong':
            return <AddSongToFolderModal key={modal.id} targetType={modal.targetType} targetId={modal.targetId} onClose={onClose} />;
          case 'musicTrim':
            return <TrimSilenceModal key={modal.id} assignmentId={modal.assignmentId} onClose={onClose} />;
          case 'musicCopy':
            return <CopyMusicModal key={modal.id} sourceAssignmentId={modal.sourceAssignmentId} onClose={onClose} />;
          case 'musicBundle':
            return <MusicBundleModal key={modal.id} onClose={onClose} />;
        }
      })}
    </>
  );
}

import { lazy, Suspense } from 'react';
import { useAppUi } from '../../context/AppContext';
import { AttemptEditModal } from './AttemptEditModal';
import { LogAttemptModal } from './LogAttemptModal';
import { SkillDetailModal } from './SkillDetailModal';
import { SkillFormModal } from './SkillFormModal';

const ProfileModal = lazy(() => import('./ProfileModal').then((m) => ({ default: m.ProfileModal })));

const AddSkillPickerModal = lazy(() => import('./AddSkillPickerModal').then((m) => ({ default: m.AddSkillPickerModal })));
const ApplyPlanModal = lazy(() => import('./ApplyPlanModal').then((m) => ({ default: m.ApplyPlanModal })));
const CopBrowserModal = lazy(() => import('./CopBrowserModal').then((m) => ({ default: m.CopBrowserModal })));
const CopyFromPastModal = lazy(() => import('./CopyFromPastModal').then((m) => ({ default: m.CopyFromPastModal })));
const GymnastAllNotesModal = lazy(() => import('./GymnastAllNotesModal').then((m) => ({ default: m.GymnastAllNotesModal })));
const MeetModal = lazy(() => import('./MeetModal').then((m) => ({ default: m.MeetModal })));
const PlanTemplatesModal = lazy(() => import('./PlanTemplatesModal').then((m) => ({ default: m.PlanTemplatesModal })));
const PrepCategoryModal = lazy(() => import('./PrepCategoryModal').then((m) => ({ default: m.PrepCategoryModal })));
const PrepLogModal = lazy(() => import('./PrepLogModal').then((m) => ({ default: m.PrepLogModal })));
const PrepPlanModal = lazy(() => import('./PrepPlanModal').then((m) => ({ default: m.PrepPlanModal })));
const QuickStatsModal = lazy(() => import('./QuickStatsModal').then((m) => ({ default: m.QuickStatsModal })));
const RoutineBuilderModal = lazy(() => import('./RoutineBuilderModal').then((m) => ({ default: m.RoutineBuilderModal })));
const SaveWeekAsPlanModal = lazy(() => import('./SaveWeekAsPlanModal').then((m) => ({ default: m.SaveWeekAsPlanModal })));
const SettingsModal = lazy(() => import('./SettingsModal').then((m) => ({ default: m.SettingsModal })));

const AthleteProfileModal = lazy(() => import('../coach/modals/AthleteProfileModal').then((m) => ({ default: m.AthleteProfileModal })));
const CoachAllNotesModal = lazy(() => import('../coach/modals/CoachAllNotesModal').then((m) => ({ default: m.CoachAllNotesModal })));
const CoachBlockModal = lazy(() => import('../coach/modals/CoachBlockModal').then((m) => ({ default: m.CoachBlockModal })));
const CoachCompetitionModal = lazy(() => import('../coach/modals/CoachCompetitionModal').then((m) => ({ default: m.CoachCompetitionModal })));
const CoachCopyWeekModal = lazy(() => import('../coach/modals/CoachCopyWeekModal').then((m) => ({ default: m.CoachCopyWeekModal })));
const CoachGroupModal = lazy(() => import('../coach/modals/CoachGroupModal').then((m) => ({ default: m.CoachGroupModal })));
const CoachGroupAttendanceModal = lazy(() => import('../coach/modals/CoachGroupAttendanceModal').then((m) => ({ default: m.CoachGroupAttendanceModal })));
const CoachHoursModal = lazy(() => import('../coach/modals/CoachHoursModal').then((m) => ({ default: m.CoachHoursModal })));
const CoachInjuryModal = lazy(() => import('../coach/modals/CoachInjuryModal').then((m) => ({ default: m.CoachInjuryModal })));
const CoachPersonModal = lazy(() => import('../coach/modals/CoachPersonModal').then((m) => ({ default: m.CoachPersonModal })));
const CoachPlanTemplatesModal = lazy(() => import('../coach/modals/CoachPlanTemplatesModal').then((m) => ({ default: m.CoachPlanTemplatesModal })));
const CoachSharePlanModal = lazy(() => import('../coach/modals/CoachSharePlanModal').then((m) => ({ default: m.CoachSharePlanModal })));
const CoachImportPlanModal = lazy(() => import('../coach/modals/CoachImportPlanModal').then((m) => ({ default: m.CoachImportPlanModal })));

const AddSongToFolderModal = lazy(() => import('./AddSongToFolderModal').then((m) => ({ default: m.AddSongToFolderModal })));
const CopyMusicModal = lazy(() => import('./CopyMusicModal').then((m) => ({ default: m.CopyMusicModal })));
const MusicBundleModal = lazy(() => import('./MusicBundleModal').then((m) => ({ default: m.MusicBundleModal })));
const MusicImportModal = lazy(() => import('./MusicImportModal').then((m) => ({ default: m.MusicImportModal })));
const NewFolderModal = lazy(() => import('./NewFolderModal').then((m) => ({ default: m.NewFolderModal })));
const TrimSilenceModal = lazy(() => import('./TrimSilenceModal').then((m) => ({ default: m.TrimSilenceModal })));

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
          case 'addSkill': return <Suspense fallback={null} key={modal.id}><AddSkillPickerModal apparatus={modal.apparatus} dockId={modal.dockId} onClose={onClose} /></Suspense>;
          case 'copBrowser': return <Suspense fallback={null} key={modal.id}><CopBrowserModal apparatus={modal.apparatus} onClose={onClose} /></Suspense>;
          case 'routine': return <Suspense fallback={null} key={modal.id}><RoutineBuilderModal routineId={modal.routineId} apparatus={modal.apparatus} name={modal.name} stacked={modal.stacked} dockId={modal.dockId} onSaved={modal.onSaved} onClose={onClose} /></Suspense>;
          case 'vault': return <Suspense fallback={null} key={modal.id}><RoutineBuilderModal routineId={modal.routineId} apparatus="VT" name={modal.name} stacked={modal.stacked} dockId={modal.dockId} onSaved={modal.onSaved} onClose={onClose} /></Suspense>;
          case 'prepPlan': return <Suspense fallback={null} key={modal.id}><PrepPlanModal planId={modal.planId} categoryId={modal.categoryId} duplicateFromId={modal.duplicateFromId} dockId={modal.dockId} trainingContext={modal.trainingContext} onClose={onClose} /></Suspense>;
          case 'prepLog': return <Suspense fallback={null} key={modal.id}><PrepLogModal logId={modal.logId} categoryId={modal.categoryId} planId={modal.planId} date={modal.date} blockContext={modal.blockContext} dockId={modal.dockId} onClose={onClose} /></Suspense>;
          case 'prepCategories': return <Suspense fallback={null} key={modal.id}><PrepCategoryModal dockId={modal.dockId} onClose={onClose} /></Suspense>;
          case 'quickStats': return <Suspense fallback={null} key={modal.id}><QuickStatsModal kind={modal.kind} targetId={modal.targetId} onClose={onClose} /></Suspense>;
          case 'meet': return <Suspense fallback={null} key={modal.id}><MeetModal meetId={modal.meetId} dockId={modal.dockId} onClose={onClose} /></Suspense>;
          case 'profile': return <Suspense fallback={null} key={modal.id}><ProfileModal onClose={onClose} /></Suspense>;
          case 'settings': return <Suspense fallback={null} key={modal.id}><SettingsModal onClose={onClose} /></Suspense>;
          case 'planTemplates': return <Suspense fallback={null} key={modal.id}><PlanTemplatesModal initialTemplateId={modal.initialTemplateId} onClose={onClose} /></Suspense>;
          case 'saveWeekAsPlan': return <Suspense fallback={null} key={modal.id}><SaveWeekAsPlanModal weekStart={modal.weekStart} onClose={onClose} /></Suspense>;
          case 'saveDayAsPlan': return <Suspense fallback={null} key={modal.id}><SaveWeekAsPlanModal singleDate={modal.date} onClose={onClose} /></Suspense>;
          case 'applyPlanTemplate': return <Suspense fallback={null} key={modal.id}><ApplyPlanModal templateId={modal.templateId} defaultStartDate={modal.defaultStartDate} onClose={onClose} /></Suspense>;
          case 'copyFromPast':
            if (modal.targetType === 'week') {
              return <Suspense fallback={null} key={modal.id}><CopyFromPastModal targetType="week" toWeekStart={modal.toWeekStart} onClose={onClose} /></Suspense>;
            }
            if (modal.targetType === 'day') {
              return <Suspense fallback={null} key={modal.id}><CopyFromPastModal targetType="day" toDate={modal.toDate} onClose={onClose} /></Suspense>;
            }
            return (
              <Suspense fallback={null} key={modal.id}>
                <CopyFromPastModal
                  targetType="apparatus"
                  toDate={modal.toDate}
                  apparatus={modal.apparatus}
                  targetSessionId={modal.targetSessionId}
                  replaceBlockId={modal.replaceBlockId}
                  onClose={onClose}
                />
              </Suspense>
            );
          case 'coachBlock':
            return (
              <Suspense fallback={null} key={modal.id}>
                <CoachBlockModal
                  groupId={modal.groupId}
                  athleteId={modal.athleteId}
                  date={modal.date}
                  sessionId={modal.sessionId}
                  blockId={modal.blockId}
                  defaultStartTime={modal.defaultStartTime}
                  defaultScope={modal.defaultScope}
                  dockId={modal.dockId}
                  onClose={onClose}
                />
              </Suspense>
            );
          case 'coachGroup':
            return <Suspense fallback={null} key={modal.id}><CoachGroupModal groupId={modal.groupId} dockId={modal.dockId} onClose={onClose} /></Suspense>;
          case 'coachCompetition':
            return (
              <Suspense fallback={null} key={modal.id}>
                <CoachCompetitionModal
                  groupId={modal.groupId}
                  competitionId={modal.competitionId}
                  defaultDate={modal.defaultDate}
                  dockId={modal.dockId}
                  onClose={onClose}
                />
              </Suspense>
            );
          case 'coachGroupAttendance':
            return (
              <Suspense fallback={null} key={modal.id}>
                <CoachGroupAttendanceModal groupId={modal.groupId} onClose={onClose} />
              </Suspense>
            );
          case 'coachAllNotes':
            return (
              <Suspense fallback={null} key={modal.id}>
                <CoachAllNotesModal groupId={modal.groupId} onJumpToDay={modal.onJumpToDay} onClose={onClose} />
              </Suspense>
            );
          case 'gymnastAllNotes':
            return (
              <Suspense fallback={null} key={modal.id}>
                <GymnastAllNotesModal onClose={onClose} />
              </Suspense>
            );
          case 'coachAthlete':
            return (
              <Suspense fallback={null} key={modal.id}>
                <AthleteProfileModal
                  athleteId={modal.athleteId}
                  initialTab={modal.initialTab}
                  defaultGroupId={modal.defaultGroupId}
                  dockId={modal.dockId}
                  onClose={onClose}
                />
              </Suspense>
            );
          case 'coachInjury':
            return (
              <Suspense fallback={null} key={modal.id}>
                <CoachInjuryModal
                  athleteId={modal.athleteId}
                  injuryId={modal.injuryId}
                  contextDate={modal.date}
                  dockId={modal.dockId}
                  onClose={onClose}
                />
              </Suspense>
            );
          case 'coachPerson':
            return <Suspense fallback={null} key={modal.id}><CoachPersonModal personId={modal.personId} dockId={modal.dockId} onClose={onClose} /></Suspense>;
          case 'coachHours':
            return <Suspense fallback={null} key={modal.id}><CoachHoursModal personId={modal.personId} onClose={onClose} /></Suspense>;
          case 'coachPlanTemplates':
            return <Suspense fallback={null} key={modal.id}><CoachPlanTemplatesModal groupId={modal.groupId} weekStart={modal.weekStart} onClose={onClose} /></Suspense>;
          case 'coachCopyWeek':
            return (
              <Suspense fallback={null} key={modal.id}>
                <CoachCopyWeekModal
                  groupId={modal.groupId}
                  toWeekStart={modal.toWeekStart}
                  athleteId={modal.athleteId}
                  onClose={onClose}
                />
              </Suspense>
            );
          case 'coachSharePlan':
            return (
              <Suspense fallback={null} key={modal.id}>
                <CoachSharePlanModal
                  initialGroupId={modal.groupId}
                  initialWeekStart={modal.weekStart}
                  initialDate={modal.date}
                  initialScope={modal.scope}
                  dockId={modal.dockId}
                  onClose={onClose}
                />
              </Suspense>
            );
          case 'coachImportPlan':
            return (
              <Suspense fallback={null} key={modal.id}>
                <CoachImportPlanModal
                  initialRaw={modal.initialRaw}
                  defaultWeekStart={modal.defaultWeekStart}
                  onImported={modal.onImported}
                  onClose={onClose}
                />
              </Suspense>
            );
          case 'musicImport':
            return <Suspense fallback={null} key={modal.id}><MusicImportModal initialItems={modal.initialItems} source={modal.source} pendingShare={modal.pendingShare} onClose={onClose} /></Suspense>;
          case 'musicNewFolder':
            return <Suspense fallback={null} key={modal.id}><NewFolderModal folderId={modal.folderId} onClose={onClose} /></Suspense>;
          case 'musicAddSong':
            return <Suspense fallback={null} key={modal.id}><AddSongToFolderModal targetType={modal.targetType} targetId={modal.targetId} onClose={onClose} /></Suspense>;
          case 'musicTrim':
            return <Suspense fallback={null} key={modal.id}><TrimSilenceModal assignmentId={modal.assignmentId} onClose={onClose} /></Suspense>;
          case 'musicCopy':
            return <Suspense fallback={null} key={modal.id}><CopyMusicModal sourceAssignmentId={modal.sourceAssignmentId} onClose={onClose} /></Suspense>;
          case 'musicBundle':
            return <Suspense fallback={null} key={modal.id}><MusicBundleModal onClose={onClose} /></Suspense>;
        }
      })}
    </>
  );
}

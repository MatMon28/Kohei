import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { copyMusicAssignment } from '../../context/actions';
import type { CoachMusicTargetType } from '../../types';
import { uid } from '../../utils/ids';
import { ChipChoice, Field, Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';
import { SearchSelectField } from '../common/SearchSelectField';

export function CopyMusicModal({
  sourceAssignmentId,
  onClose,
}: {
  sourceAssignmentId: string;
  onClose: () => void;
}) {
  const { state, mutate, t } = useApp();
  const [targetType, setTargetType] = useState<CoachMusicTargetType>('GYMNAST');
  const [groupId, setGroupId] = useState('');
  const [targetId, setTargetId] = useState('');

  const source = state.coachMusicAssignments.find((a) => a.id === sourceAssignmentId);
  const track = source ? state.coachMusicTracks.find((tr) => tr.id === source.trackId) : undefined;

  const groupAthletes = useMemo(() => {
    if (!groupId) return [];
    return state.coachAthletes
      .filter((a) => (groupId === 'UNASSIGNED' ? a.groupIds.length === 0 : a.groupIds.includes(groupId)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [groupId, state.coachAthletes]);

  const handleCopy = () => {
    if (!targetId) return;
    const nowIso = new Date().toISOString();
    mutate((prev) => copyMusicAssignment(prev, sourceAssignmentId, targetType, targetId, uid(), nowIso));
    onClose();
  };

  return (
    <Modal
      title={t.music.copyModalTitle}
      tone="PH"
      fitContent
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" className="kh-btn pressable" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            className="kh-btn pressable"
            data-variant="tone"
            data-tone="PH"
            disabled={!targetId}
            onClick={handleCopy}
          >
            {t.music.copyLink}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {track && (
          <div className="kh-inner px-3 py-2 text-sm font-bold text-ink">{track.title}</div>
        )}

        <Field label={t.music.copyModalTitle}>
          <Segmented<CoachMusicTargetType>
            uniform
            tone="PH"
            className="w-full"
            label={t.music.copyModalTitle}
            value={targetType}
            onChange={(id) => {
              setTargetType(id);
              setTargetId('');
            }}
            options={[
              { value: 'GYMNAST', label: t.music.sectionGymnasts },
              { value: 'PREP_PLAN', label: t.music.sectionPrepPlans },
              { value: 'FOLDER', label: t.music.sectionFolders },
            ]}
          />
        </Field>

        {targetType === 'GYMNAST' && (
          <div className="space-y-3">
            <Field label={t.music.pickGroup}>
              <ChipChoice
                compact
                value={groupId || undefined}
                onChange={(id) => {
                  setGroupId(id ?? '');
                  setTargetId('');
                }}
                label={t.music.pickGroup}
                options={[
                  ...state.coachGroups.map((g) => ({ value: g.id, label: g.name, tone: g.tone })),
                  { value: 'UNASSIGNED', label: t.music.unassignedGroup },
                ]}
              />
            </Field>

            <Field label={t.music.pickGymnast}>
              <SearchSelectField
                value={targetId || undefined}
                onChange={(id) => setTargetId(id ?? '')}
                placeholder={t.music.pickGymnast}
                ariaLabel={t.music.pickGymnast}
                disabled={!groupId}
                options={groupAthletes.map((a) => ({ id: a.id, label: a.name }))}
              />
            </Field>
          </div>
        )}

        {targetType === 'PREP_PLAN' && (
          <Field label={t.music.pickPrepPlan}>
            <SearchSelectField
              value={targetId || undefined}
              onChange={(id) => setTargetId(id ?? '')}
              placeholder={t.music.pickPrepPlan}
              ariaLabel={t.music.pickPrepPlan}
              options={state.prepPlans.filter((p) => !p.isArchived).map((p) => ({ id: p.id, label: p.name }))}
            />
          </Field>
        )}

        {targetType === 'FOLDER' && (
          <Field label={t.music.sectionFolders}>
            <SearchSelectField
              value={targetId || undefined}
              onChange={(id) => setTargetId(id ?? '')}
              placeholder={t.music.sectionFolders}
              ariaLabel={t.music.sectionFolders}
              options={state.coachMusicFolders.map((f) => ({ id: f.id, label: f.name }))}
            />
          </Field>
        )}
      </div>
    </Modal>
  );
}

import { ChevronDown, Trash2 } from 'lucide-react';
import { type ReactElement, useMemo, useState } from 'react';
import { deleteCoachAthlete, upsertCoachAthlete } from '../../../context/actions';
import { useApp } from '../../../context/AppContext';
import { restoreCoachAthleteBundle, snapshotCoachAthleteDelete } from '../../../context/coachUndoActions';
import { apparatusForCoachDiscipline, DISCIPLINE_APPARATUS } from '../../../data/apparatus';
import { deleteTrackBinaries } from '../../../storage/audioStore';
import type { Apparatus, CoachAthlete, Discipline } from '../../../types';
import { cn } from '../../../utils/cn';
import { isGroupArchived } from '../../../utils/coachGroups';
import { uid } from '../../../utils/ids';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { Collapse } from '../../common/Collapse';
import { ChipChoice, ChipMulti, Field } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { SwipeTabs } from '../../common/SwipeTabs';
import { EmptyHint } from '../../common/Tile';
import { AthleteProfileAttendanceTab } from './AthleteProfileAttendanceTab';
import { AthleteLimitationsTab, AthleteNotesTab, AthleteSkillsTab } from './AthleteProfileTabs';
import { CoachCategoryPicker } from './CoachCategoryPicker';

type AthleteTab = 'attendance' | 'injuries' | 'skills' | 'notes';

function computeDiscipline(
  groupIds: string[],
  coachGroups: Array<{ id: string; discipline: 'MAG' | 'WAG' | 'BOTH' }>,
  fallback: Discipline,
): Discipline {
  for (const gid of groupIds) {
    const g = coachGroups.find((item) => item.id === gid);
    if (g && (g.discipline === 'MAG' || g.discipline === 'WAG')) return g.discipline;
  }
  return fallback;
}

export function AthleteProfileModal({
  athleteId,
  initialTab = 'attendance',
  defaultGroupId,
  dockId,
  onClose,
}: {
  athleteId?: string;
  initialTab?: AthleteTab;
  defaultGroupId?: string;
  dockId?: string;
  onClose: () => void;
}): ReactElement {
  const { state, mutate, confirm, t } = useApp();
  const existing = athleteId ? state.coachAthletes.find((a) => a.id === athleteId) : undefined;

  const [tab, setTab] = useState<AthleteTab>(initialTab);
  const [profileOpen, setProfileOpen] = useState(false);

  // Local name input state (live-persisted for existing athletes; draft-only for new athletes).
  const [name, setName] = useState(existing?.name ?? '');
  // Draft-only fields used when creating a new athlete (!existing).
  const [draftCategoryId, setDraftCategoryId] = useState<string>('');
  const [draftGroupIds, setDraftGroupIds] = useState<string[]>(
    defaultGroupId ? [defaultGroupId] : [],
  );
  const [draftSubgroupByGroup, setDraftSubgroupByGroup] = useState<
    Record<string, string | undefined>
  >({});

  const activeSelectableGroups = useMemo(
    () => state.coachGroups.filter((g) => !g.isTemporary && !isGroupArchived(g)),
    [state.coachGroups],
  );

  const activeGroupIds = useMemo(() => {
    const sourceIds = existing ? existing.groupIds : draftGroupIds;
    return sourceIds.filter((gid) => {
      const grp = state.coachGroups.find((g) => g.id === gid);
      return Boolean(grp && !grp.isTemporary && !isGroupArchived(grp));
    });
  }, [existing, draftGroupIds, state.coachGroups]);

  const activeGroups = useMemo(
    () =>
      activeGroupIds
        .map((gid) => state.coachGroups.find((g) => g.id === gid))
        .filter((g): g is NonNullable<typeof g> => Boolean(g)),
    [activeGroupIds, state.coachGroups],
  );

  const archivedExistingGroupIds = useMemo(() => {
    if (!existing) return [];
    return existing.groupIds.filter((gid) => {
      const grp = state.coachGroups.find((g) => g.id === gid);
      return Boolean(grp && isGroupArchived(grp));
    });
  }, [existing, state.coachGroups]);

  const categoryId = existing ? (existing.categoryId ?? '') : draftCategoryId;
  const subgroupByGroup = existing ? existing.subgroupByGroup : draftSubgroupByGroup;

  const existingCategoryId = existing?.categoryId;
  const existingDiscipline = existing?.discipline ?? 'MAG';

  const categoryName = useMemo(() => {
    if (!existingCategoryId) return undefined;
    return state.coachCategories.find((c) => c.id === existingCategoryId)?.name;
  }, [existingCategoryId, state.coachCategories]);

  const derivedDiscipline = useMemo<Discipline>(
    () => computeDiscipline(activeGroupIds, state.coachGroups, existingDiscipline),
    [activeGroupIds, state.coachGroups, existingDiscipline],
  );

  const skillApparatusOptions = useMemo<Apparatus[]>(() => {
    const sourceIds = existing ? existing.groupIds : draftGroupIds;
    let hasBoth = false;
    let hasMag = false;
    let hasWag = false;
    for (const gid of sourceIds) {
      const g = state.coachGroups.find((item) => item.id === gid);
      if (!g) continue;
      if (g.discipline === 'BOTH') hasBoth = true;
      else if (g.discipline === 'MAG') hasMag = true;
      else if (g.discipline === 'WAG') hasWag = true;
    }
    if (hasBoth || (hasMag && hasWag)) return apparatusForCoachDiscipline('BOTH');
    return DISCIPLINE_APPARATUS[derivedDiscipline];
  }, [existing, draftGroupIds, state.coachGroups, derivedDiscipline]);

  const draft = useMemo(
    () => ({ name, draftCategoryId, draftGroupIds, draftSubgroupByGroup }),
    [name, draftCategoryId, draftGroupIds, draftSubgroupByGroup],
  );
  const { dirty } = useUnsavedGuard(draft);

  const persistAthlete = (updater: (current: CoachAthlete) => CoachAthlete) => {
    if (!existing) return;
    mutate((s) => {
      const current = s.coachAthletes.find((a) => a.id === existing.id) ?? existing;
      return upsertCoachAthlete(s, {
        ...updater(current),
        updatedAt: new Date().toISOString(),
      });
    });
  };

  const handleNameChange = (value: string) => {
    setName(value);
    if (!existing) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    persistAthlete((cur) => ({ ...cur, name: trimmed }));
  };

  const handleNameBlur = () => {
    if (existing && !name.trim()) {
      setName(existing.name);
    }
  };

  const handleCategoryChange = (nextCategoryId: string) => {
    if (!existing) {
      setDraftCategoryId(nextCategoryId);
      return;
    }
    persistAthlete((cur) => {
      const rest = { ...cur };
      if (nextCategoryId) rest.categoryId = nextCategoryId;
      else delete rest.categoryId;
      return rest;
    });
  };

  const handleActiveGroupsChange = (nextActiveIds: string[]) => {
    if (!existing) {
      setDraftGroupIds(nextActiveIds);
      return;
    }
    const nextGroupIds = [...nextActiveIds, ...archivedExistingGroupIds];
    const nextDiscipline = computeDiscipline(nextActiveIds, state.coachGroups, existing.discipline);
    persistAthlete((cur) => ({
      ...cur,
      groupIds: nextGroupIds,
      discipline: nextDiscipline,
    }));
  };

  const handleSubgroupChange = (gid: string, sgId: string | undefined) => {
    if (!existing) {
      setDraftSubgroupByGroup((prev) => ({ ...prev, [gid]: sgId }));
      return;
    }
    persistAthlete((cur) => ({
      ...cur,
      subgroupByGroup: { ...cur.subgroupByGroup, [gid]: sgId },
    }));
  };

  const saveNew = () => {
    const trimmed = name.trim();
    if (existing || !trimmed) return;
    const next: CoachAthlete = {
      id: uid(),
      name: trimmed,
      discipline: derivedDiscipline,
      ...(draftCategoryId ? { categoryId: draftCategoryId } : {}),
      groupIds: draftGroupIds,
      subgroupByGroup: draftSubgroupByGroup,
      skillsToLearn: [],
      notes: '',
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => upsertCoachAthlete(s, next));
    onClose();
  };

  const removeAthlete = async () => {
    if (!existing) return;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: existing.name, danger: true }))) {
      return;
    }
    const snap = snapshotCoachAthleteDelete(state, existing.id);
    mutate((s) => deleteCoachAthlete(s, existing.id));
    onClose();
    if (snap) {
      offerRemovalUndo(() => mutate((s) => restoreCoachAthleteBundle(s, snap)), {
        label: t.common.deleted,
        onExpire: () => {
          if (snap.orphanedTracks.length > 0) {
            void deleteTrackBinaries(snap.orphanedTracks);
          }
        },
      });
    }
  };

  const injuries = useMemo(
    () => (existing ? state.coachInjuries.filter((i) => i.athleteId === existing.id) : []),
    [state.coachInjuries, existing],
  );

  const athleteNotes = useMemo(
    () => (existing ? state.coachNotes.filter((n) => n.athleteId === existing.id) : []),
    [state.coachNotes, existing],
  );

  const defaultNoteGroupId = existing
    ? (defaultGroupId ?? activeGroupIds[0] ?? existing.groupIds[0] ?? '')
    : '';

  const renderProfileFields = (autoFocusName: boolean) => (
    <div className="space-y-3">
      <Field label={t.profile.name}>
        <input
          type="text"
          className="kh-input"
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
          onBlur={handleNameBlur}
          placeholder={t.onboarding.namePlaceholder}
          autoFocus={autoFocusName}
        />
      </Field>

      <CoachCategoryPicker mode="single" value={categoryId} onChange={handleCategoryChange} />

      {activeSelectableGroups.length > 0 && (
        <Field label={t.coach.nav.groups}>
          <div className="space-y-2">
            <ChipMulti
              values={activeGroupIds}
              onChange={handleActiveGroupsChange}
              label={t.coach.nav.groups}
              options={activeSelectableGroups.map((g) => ({
                value: g.id,
                label: g.name,
                tone: g.tone,
              }))}
            />
            {activeGroups.map((grp) => {
              if (grp.subgroups.length === 0) return null;
              return (
                <div
                  key={grp.id}
                  className="kh-inner flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs"
                >
                  <span className="font-extrabold">{grp.name}</span>
                  <ChipChoice
                    compact
                    allowDeselect
                    value={subgroupByGroup[grp.id]}
                    onChange={(sgId) => handleSubgroupChange(grp.id, sgId)}
                    label={grp.name}
                    tone={grp.tone}
                    options={grp.subgroups.map((sg) => ({ value: sg.id, label: sg.name }))}
                  />
                </div>
              );
            })}
          </div>
        </Field>
      )}
    </div>
  );

  return (
    <Modal
      title={existing ? existing.name : t.coach.groups.addAthlete}
      wide
      dockId={dockId}
      onClose={onClose}
      unsaved={existing ? undefined : { dirty, onSave: saveNew, canSave: Boolean(name.trim()) }}
      footer={
        existing ? (
          <div className="flex gap-2">
            <button
              type="button"
              className="kh-btn pressable"
              data-variant="danger"
              onClick={() => void removeAthlete()}
              aria-label={t.common.delete}
              title={t.common.delete}
            >
              <Trash2 size={16} />
            </button>
            <button
              type="button"
              className="kh-btn pressable flex-1"
              data-variant="solid"
              onClick={onClose}
            >
              {t.common.done}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="kh-btn pressable w-full"
            data-variant="tone"
            data-tone="FX"
            disabled={!name.trim()}
            onClick={saveNew}
          >
            {t.common.save}
          </button>
        )
      }
    >
      <div className="space-y-4">
        {existing ? (
          <div className="rounded-2xl border border-line bg-inset">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((v) => !v)}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-extrabold text-ink">{existing.name}</div>
                {(categoryName || activeGroups.length > 0) && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {categoryName && <span className="kh-tag">{categoryName}</span>}
                    {activeGroups.map((g) => (
                      <span key={g.id} className="kh-tag" data-tone={g.tone}>
                        {g.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <ChevronDown
                size={16}
                className={cn(
                  'flex-none text-muted transition-transform duration-200',
                  profileOpen && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </button>
            <Collapse open={profileOpen}>
              <div className="space-y-3 border-t border-line px-3.5 py-3">
                {renderProfileFields(false)}
              </div>
            </Collapse>
          </div>
        ) : (
          renderProfileFields(true)
        )}

        <SwipeTabs
          value={tab}
          onChange={setTab}
          label={t.coach.athletes.profileTabs}
          pillClassName="mb-4"
          options={[
            { value: 'attendance', label: t.coach.groups.attendanceSection },
            { value: 'injuries', label: t.coach.athletes.limitationsTab },
            { value: 'skills', label: t.coach.athletes.skillsTab },
            { value: 'notes', label: t.coach.athletes.notesTab },
          ]}
          renderPane={(paneTab) => {
            if (!existing) {
              return <EmptyHint variant="inset">{t.coach.athletes.saveFirstHint}</EmptyHint>;
            }
            if (paneTab === 'attendance') {
              return <AthleteProfileAttendanceTab athlete={existing} />;
            }
            if (paneTab === 'injuries') {
              return <AthleteLimitationsTab athleteId={existing.id} injuries={injuries} />;
            }
            if (paneTab === 'skills') {
              return (
                <AthleteSkillsTab athlete={existing} apparatusOptions={skillApparatusOptions} />
              );
            }
            return (
              <AthleteNotesTab
                athlete={existing}
                defaultGroupId={defaultNoteGroupId}
                notes={athleteNotes}
              />
            );
          }}
        />
      </div>
    </Modal>
  );
}

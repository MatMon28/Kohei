import {
  AlertTriangle,
  Archive,
  Clock,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  UserCheck,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  archiveCoachGroup,
  deleteCoachGroup,
  formatInjuryLabel,
  isInjuryActiveOnDate,
  unarchiveCoachGroup,
} from '../../context/actions';
import { restoreCoachGroupBundle, snapshotCoachGroupDelete } from '../../context/coachUndoActions';
import { useAppState, useAppUi } from '../../context/AppContext';
import type { Apparatus, CoachAthlete, CoachGroup, CoachInjury, CoachPerson } from '../../types';
import { formatGroupDaysShort, isGroupArchived } from '../../utils/coachGroups';
import { computeCoachRangeHours } from '../../utils/coachHours';
import { resolveEffectiveGroupDay } from '../../utils/coachSchedule';
import { todayKey } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { fmt, matches } from '../../utils/search';
import { computeTileGridSpans, useExpandedTileSet } from '../../utils/tileGrid';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock } from '../common/ActionDock';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, SearchInput } from '../common/Controls';
import { SwipeTabs } from '../common/SwipeTabs';
import { EmptyHint, ExpandRow, StoredTile } from '../common/Tile';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { CoachGroupRosterCard } from './CoachGroupRosterCard';
import { CoachPlacesManager } from './CoachPlacesManager';
import { CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';

type GroupsSubtab = 'groups' | 'athletes' | 'coaches';

export function CoachGroupsView() {
  const { state, mutate, lang, code, apparatusName, t } = useAppState();
  const { openModal, confirm } = useAppUi();
  const { open: tourOpen, closeTour } = useCoachPageTour('groups');
  const [subtab, setSubtab] = useState<GroupsSubtab>('groups');
  const [athleteQuery, setAthleteQuery] = useState(() => readUiState().coachFilters?.athletes?.query ?? '');
  const [athleteGroupFilter, setAthleteGroupFilter] = useState(() => readUiState().coachFilters?.athletes?.groupFilterId ?? '');
  const [athleteFiltersOpen, setAthleteFiltersOpen] = useState(false);
  const [openArchivedIds, setOpenArchivedIds] = useState<Record<string, boolean>>({});

  const toggleArchivedOpen = (groupId: string) => {
    setOpenArchivedIds((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const updateAthleteQuery = (q: string) => {
    setAthleteQuery(q);
    patchCoachFilters('athletes', { query: q, groupFilterId: athleteGroupFilter });
  };
  const updateAthleteGroupFilter = (gid: string) => {
    setAthleteGroupFilter(gid);
    patchCoachFilters('athletes', { query: athleteQuery, groupFilterId: gid });
  };

  // Inline place form toggle (driven by Tile header + button)
  const [placeFormOpen, setPlaceFormOpen] = useState(false);

  const savedGroups = useMemo(() => state.coachGroups.filter((g) => !g.isTemporary), [state.coachGroups]);
  const activeGroups = useMemo(() => savedGroups.filter((g) => !isGroupArchived(g)), [savedGroups]);
  const archivedGroups = useMemo(() => savedGroups.filter((g) => isGroupArchived(g)), [savedGroups]);
  const placeMap = useMemo(() => new Map(state.coachPlaces.map((p) => [p.id, p])), [state.coachPlaces]);
  const personMap = useMemo(() => new Map(state.coachPeople.map((p) => [p.id, p])), [state.coachPeople]);
  const categoryMap = useMemo(() => new Map(state.coachCategories.map((c) => [c.id, c])), [state.coachCategories]);
  const groupMap = useMemo(() => new Map(state.coachGroups.map((g) => [g.id, g])), [state.coachGroups]);

  const athleteFilterGroups = useMemo(() => {
    if (!athleteGroupFilter) return activeGroups;
    if (activeGroups.some((g) => g.id === athleteGroupFilter)) return activeGroups;
    const selected = groupMap.get(athleteGroupFilter);
    return selected && !selected.isTemporary ? [...activeGroups, selected] : activeGroups;
  }, [activeGroups, athleteGroupFilter, groupMap]);

  const handleArchiveGroup = (group: CoachGroup) => {
    mutate((s) => archiveCoachGroup(s, group.id));
    offerRemovalUndo(() => mutate((s) => unarchiveCoachGroup(s, group.id)), {
      label: t.coach.groups.archivedGroupNotice,
    });
  };

  const handleRestoreGroup = (group: CoachGroup) => {
    mutate((s) => unarchiveCoachGroup(s, group.id));
    offerRemovalUndo(() => mutate((s) => archiveCoachGroup(s, group.id, group.archivedAt)), {
      label: t.coach.groups.restoredGroupNotice,
    });
  };

  const handleDeleteGroup = async (group: CoachGroup) => {
    if (!(await confirm({ title: t.confirm.deleteTitle, message: group.name, danger: true }))) {
      return;
    }
    const snap = snapshotCoachGroupDelete(state, group.id);
    mutate((s) => deleteCoachGroup(s, group.id));
    if (snap) {
      offerRemovalUndo(() => mutate((s) => restoreCoachGroupBundle(s, snap)), {
        label: t.common.deleted,
      });
    }
  };

  const formatGroupSummary = (group: CoachGroup, members: CoachAthlete[]) => {
    const membersLabel = members.length === 0
      ? t.coach.training.noAthletesShort
      : `${members.length} ${t.coach.groups.athletes.toLowerCase()}`;
    const daysLabel = formatGroupDaysShort(group.trainingDays, t.plan.weekdaysShort, state.settings.weekStartsOnMonday);
    return `${membersLabel}${daysLabel ? ` · ${daysLabel}` : ''}`;
  };

  const membersByGroupId = useMemo(() => {
    const map = new Map<string, CoachAthlete[]>();
    for (const a of state.coachAthletes) {
      for (const gid of a.groupIds) {
        let list = map.get(gid);
        if (!list) {
          list = [];
          map.set(gid, list);
        }
        list.push(a);
      }
    }
    return map;
  }, [state.coachAthletes]);

  const groupsByCoachId = useMemo(() => {
    const map = new Map<string, CoachGroup[]>();
    for (const g of activeGroups) {
      for (const cid of g.coachIds) {
        let list = map.get(cid);
        if (!list) {
          list = [];
          map.set(cid, list);
        }
        list.push(g);
      }
    }
    return map;
  }, [activeGroups]);

  const activeInjuriesByAthlete = useMemo(() => {
    const today = todayKey();
    const map = new Map<string, { count: number; restricted: Apparatus[]; injuries: CoachInjury[] }>();
    for (const inj of state.coachInjuries) {
      if (!isInjuryActiveOnDate(inj, today)) continue;
      const entry = map.get(inj.athleteId) ?? { count: 0, restricted: [], injuries: [] };
      entry.count += 1;
      entry.injuries.push(inj);
      for (const ap of inj.restrictedApparatus) {
        if (!entry.restricted.includes(ap)) entry.restricted.push(ap);
      }
      map.set(inj.athleteId, entry);
    }
    return map;
  }, [state.coachInjuries]);

  const weekDates = useMemo(
    () => weekDaysOf(weekStartOf(todayKey(), state.settings.weekStartsOnMonday)),
    [state.settings.weekStartsOnMonday],
  );

  const { coachPeople, coachGroups, coachRecurringPlans, coachDayPlans } = state;
  const weeklyHoursByCoachId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeCoachRangeHours>>();
    if (subtab !== 'coaches') return map;
    const sharedResolvedCache = new Map<string, ReturnType<typeof resolveEffectiveGroupDay>>();
    const slice = { coachPeople, coachGroups, coachRecurringPlans, coachDayPlans };
    for (const person of coachPeople) {
      map.set(person.id, computeCoachRangeHours(slice, person.id, weekDates, sharedResolvedCache));
    }
    return map;
  }, [subtab, coachPeople, coachGroups, coachRecurringPlans, coachDayPlans, weekDates]);

  const filteredAthletes = useMemo(
    () =>
      state.coachAthletes.filter((a) => {
        if (athleteGroupFilter && !a.groupIds.includes(athleteGroupFilter)) return false;
        const terms: Array<string | undefined> = [
          a.name,
          a.categoryId ? categoryMap.get(a.categoryId)?.name : undefined,
          a.discipline,
          t.discipline[a.discipline],
          a.notes,
        ];
        for (const gid of a.groupIds) {
          const g = groupMap.get(gid);
          if (!g) continue;
          terms.push(
            g.name,
            g.discipline,
            g.discipline === 'BOTH' ? t.coach.groups.bothDisciplines : t.discipline[g.discipline],
          );
          const sgId = a.subgroupByGroup[gid];
          if (sgId) {
            const sg = g.subgroups.find((item) => item.id === sgId);
            if (sg) terms.push(sg.name, sg.short);
          }
        }
        const activeInjuries = activeInjuriesByAthlete.get(a.id)?.injuries ?? [];
        for (const inj of activeInjuries) {
          terms.push(inj.title, formatInjuryLabel(inj, t.areas), inj.notes);
          for (const bp of inj.bodyParts ?? []) {
            terms.push(bp, t.areas[bp as keyof typeof t.areas]);
          }
          for (const ap of inj.restrictedApparatus) {
            terms.push(ap, code(ap), apparatusName(ap));
          }
        }
        for (const sk of a.skillsToLearn) {
          terms.push(
            sk.name,
            sk.notes,
            t.status[sk.status],
            sk.apparatus,
            code(sk.apparatus),
            apparatusName(sk.apparatus),
          );
        }
        return matches(athleteQuery, ...terms);
      }),
    [
      state.coachAthletes,
      athleteGroupFilter,
      athleteQuery,
      categoryMap,
      groupMap,
      activeInjuriesByAthlete,
      t.discipline,
      t.coach.groups.bothDisciplines,
      t.areas,
      t.status,
      code,
      apparatusName,
    ],
  );

  const dockAction = (() => {
    if (subtab === 'groups') {
      return {
        id: 'add-group',
        icon: <Plus size={20} strokeWidth={2.5} />,
        label: t.coach.groups.createGroup,
        tone: 'PB',
        onClick: () => openModal({ type: 'coachGroup', dockId: 'add-group' }),
      };
    }
    if (subtab === 'athletes') {
      return {
        id: 'add-athlete',
        icon: <Plus size={20} strokeWidth={2.5} />,
        label: t.coach.groups.addAthlete,
        tone: 'FX',
        onClick: () => openModal({ type: 'coachAthlete', defaultGroupId: athleteGroupFilter || undefined, dockId: 'add-athlete' }),
      };
    }
    if (subtab === 'coaches') {
      return {
        id: 'add-coach',
        icon: <Plus size={20} strokeWidth={2.5} />,
        label: t.coach.coaches.addCoach,
        tone: 'SR',
        onClick: () => openModal({ type: 'coachPerson', dockId: 'add-coach' }),
      };
    }
    return undefined;
  })();

  const groupsTourPreview = useMemo(() => (tourOpen && savedGroups.length === 0 ? getCoachTourPreview(lang) : null), [tourOpen, savedGroups.length, lang]);

  const groupTileKeys = useMemo(
    () => [
      ...activeGroups.map((g) => `coach-grp:${g.id}`),
      ...(archivedGroups.length > 0 ? ['coach-grp:archived'] : []),
      'coach-grp:places',
    ],
    [activeGroups, archivedGroups.length],
  );
  const coachTileKeys = useMemo(
    () => state.coachPeople.map((p) => `coach-per:${p.id}`),
    [state.coachPeople],
  );
  const allTileKeys = useMemo(
    () => [...groupTileKeys, ...coachTileKeys],
    [groupTileKeys, coachTileKeys],
  );
  const expandedTileSet = useExpandedTileSet(allTileKeys);
  const groupSpans = useMemo(
    () => computeTileGridSpans(groupTileKeys, expandedTileSet),
    [groupTileKeys, expandedTileSet],
  );
  const coachSpans = useMemo(
    () => computeTileGridSpans(coachTileKeys, expandedTileSet),
    [coachTileKeys, expandedTileSet],
  );
  const placesCount = state.coachPlaces.length;
  const placesSummary = placesCount === 0
    ? t.coach.groups.noPlacesShort
    : placesCount === 1
      ? t.coach.groups.onePlace
      : fmt(t.coach.groups.placesCount, { n: placesCount });
  const archivedGroupsSummary = archivedGroups.length === 1
    ? t.coach.groups.oneGroup
    : fmt(t.coach.groups.groupsCount, { n: archivedGroups.length });

  return (
    <div className="space-y-3">
      <div data-tour-id="coach-groups-subtabs">
        <SwipeTabs<GroupsSubtab>
          value={subtab}
          onChange={setSubtab}
          label={t.coach.nav.groups}
          pillClassName="mb-3"
            options={[
              { value: 'groups', label: t.coach.nav.groups },
              { value: 'athletes', label: t.coach.groups.athletes },
              { value: 'coaches', label: t.coach.groups.coachesSubtab },
            ]}
            renderPane={(tab) => {
              if (tab === 'groups') {
                return (
                  <div className="grid grid-cols-2 gap-2.5" data-tour-id="coach-groups-list">
                    {groupsTourPreview && (
                      <section data-tone={groupsTourPreview.group.tone} className="kh-tile col-span-2 p-3 opacity-90 pointer-events-none" aria-hidden="true">
                        <div className="text-sm font-extrabold" data-tone-ink>{groupsTourPreview.group.name}</div>
                        <div className="text-xs opacity-75" data-tone-ink>
                          {groupsTourPreview.group.startTime}–{groupsTourPreview.group.endTime} · {groupsTourPreview.athletes.length} {t.coach.groups.athletes}
                        </div>
                      </section>
                    )}
                    {activeGroups.length === 0 && archivedGroups.length === 0 ? (
                      <section className="kh-card col-span-2 p-4">
                        <EmptyHint
                          action={
                            <button type="button" className="kh-btn pressable" data-variant="solid" onClick={() => openModal({ type: 'coachGroup' })}>
                              <Plus size={15} /> {t.coach.groups.createGroup}
                            </button>
                          }
                        >
                          {t.coach.training.noGroupsYet}
                        </EmptyHint>
                      </section>
                    ) : (
                      activeGroups.map((group) => {
                        const members = membersByGroupId.get(group.id) ?? [];
                        const place = group.defaultPlaceId ? placeMap.get(group.defaultPlaceId) : undefined;
                        const coaches = group.coachIds
                          .map((id) => personMap.get(id))
                          .filter((c): c is CoachPerson => Boolean(c));
                        const summaryText = formatGroupSummary(group, members);

                        return (
                          <StoredTile
                            key={group.id}
                            tileKey={`coach-grp:${group.id}`}
                            tone={group.tone}
                            icon={<Users size={20} />}
                            code={group.name}
                            label={group.name}
                            compact
                            neutralBody
                            spanFull={groupSpans[`coach-grp:${group.id}`] === 2}
                            compactSummary={summaryText}
                            summary={summaryText}
                          >
                            <CoachGroupRosterCard
                              group={group}
                              members={members}
                              place={place}
                              coaches={coaches}
                              categoryMap={categoryMap}
                              activeInjuriesByAthlete={activeInjuriesByAthlete}
                              allAthletes={state.coachAthletes}
                              allGroups={state.coachGroups}
                              onOpenAttendance={() => openModal({ type: 'coachGroupAttendance', groupId: group.id })}
                              onToggleArchive={() => handleArchiveGroup(group)}
                              onEdit={() => openModal({ type: 'coachGroup', groupId: group.id })}
                              onDelete={() => void handleDeleteGroup(group)}
                              onOpenAthlete={(athleteId) => openModal({ type: 'coachAthlete', athleteId })}
                            />
                          </StoredTile>
                        );
                      })
                    )}

                    {/* Archived Groups Tile */}
                    {archivedGroups.length > 0 && (
                      <StoredTile
                        tileKey="coach-grp:archived"
                        tone="NEUTRAL"
                        icon={<Archive size={20} />}
                        code={t.common.archived}
                        label={t.common.archived}
                        compact
                        spanFull={groupSpans['coach-grp:archived'] === 2}
                        compactSummary={archivedGroupsSummary}
                        summary={archivedGroupsSummary}
                      >
                        <div className="space-y-2">
                          {archivedGroups.map((group) => {
                            const members = membersByGroupId.get(group.id) ?? [];
                            const place = group.defaultPlaceId ? placeMap.get(group.defaultPlaceId) : undefined;
                            const coaches = group.coachIds
                              .map((id) => personMap.get(id))
                              .filter((c): c is CoachPerson => Boolean(c));
                            const summaryText = formatGroupSummary(group, members);

                            return (
                              <ExpandRow
                                key={group.id}
                                open={Boolean(openArchivedIds[group.id])}
                                onToggle={() => toggleArchivedOpen(group.id)}
                                header={
                                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                    <span className="size-2.5 flex-none rounded-full bg-tone-accent" data-tone={group.tone} aria-hidden="true" />
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-sm font-extrabold text-ink">{group.name}</div>
                                      <div className="truncate text-xs text-muted">{summaryText}</div>
                                    </div>
                                  </div>
                                }
                              >
                                <CoachGroupRosterCard
                                  group={group}
                                  members={members}
                                  place={place}
                                  coaches={coaches}
                                  categoryMap={categoryMap}
                                  activeInjuriesByAthlete={activeInjuriesByAthlete}
                                  allAthletes={state.coachAthletes}
                                  allGroups={state.coachGroups}
                                  onOpenAttendance={() => openModal({ type: 'coachGroupAttendance', groupId: group.id })}
                                  onToggleArchive={() => handleRestoreGroup(group)}
                                  onEdit={() => openModal({ type: 'coachGroup', groupId: group.id })}
                                  onDelete={() => void handleDeleteGroup(group)}
                                  onOpenAthlete={(athleteId) => openModal({ type: 'coachAthlete', athleteId })}
                                />
                              </ExpandRow>
                            );
                          })}
                        </div>
                      </StoredTile>
                    )}

                    {/* Gym Places Tile */}
                    <StoredTile
                      tileKey="coach-grp:places"
                      tone="NEUTRAL"
                      icon={<MapPin size={20} />}
                      code={t.coach.settings.placesTitle}
                      label={t.coach.settings.placesTitle}
                      compact
                      spanFull={groupSpans['coach-grp:places'] === 2}
                      empty={placesCount === 0}
                      compactSummary={placesSummary}
                      summary={placesSummary}
                      onAdd={() => setPlaceFormOpen((v) => !v)}
                    >
                      <CoachPlacesManager variant="tile" formOpen={placeFormOpen} onFormOpenChange={setPlaceFormOpen} />
                    </StoredTile>
                  </div>
                );
              }

              if (tab === 'athletes') {
                return (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <SearchInput
                        className="flex-1"
                        value={athleteQuery}
                        onChange={updateAthleteQuery}
                        onClear={() => updateAthleteQuery('')}
                        clearLabel={t.common.clear}
                        placeholder={t.coach.athletes.searchPlaceholder}
                      />
                      {(athleteQuery.trim() || athleteGroupFilter) && (
                        <button
                          type="button"
                          className="kh-icon-btn pressable"
                          aria-label={t.common.resetFilters}
                          title={t.common.resetFilters}
                          onClick={() => {
                            setAthleteQuery('');
                            setAthleteGroupFilter('');
                            patchCoachFilters('athletes', { query: '', groupFilterId: '' });
                          }}
                        >
                          <RotateCcw size={16} />
                        </button>
                      )}
                      {athleteFilterGroups.length > 0 && (
                        <FilterToggleButton
                          open={athleteFiltersOpen}
                          onToggle={() => setAthleteFiltersOpen((v) => !v)}
                          label={t.common.filters}
                        />
                      )}
                    </div>

                    {athleteFilterGroups.length > 0 && (
                      <Collapse open={athleteFiltersOpen}>
                        <div className="kh-card space-y-2 p-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                              aria-pressed={!athleteGroupFilter}
                              onClick={() => updateAthleteGroupFilter('')}
                            >
                              {t.coach.schedule.allGroupsChip}
                            </button>
                            {athleteFilterGroups.map((g) => (
                              <button
                                key={g.id}
                                type="button"
                                data-tone={g.tone}
                                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                                aria-pressed={athleteGroupFilter === g.id}
                                onClick={() => updateAthleteGroupFilter(athleteGroupFilter === g.id ? '' : g.id)}
                              >
                                {g.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      </Collapse>
                    )}

                    {filteredAthletes.length > 0 ? (
                      <div className="space-y-1.5">
                        {filteredAthletes.map((ath) => {
                          const injuryInfo = activeInjuriesByAthlete.get(ath.id);
                          const injuryCount = injuryInfo?.count ?? 0;
                          const restrictedAps = injuryInfo?.restricted ?? [];
                          const cat = ath.categoryId ? categoryMap.get(ath.categoryId) : undefined;
                          const activeAthGroups = ath.groupIds
                            .map((gid) => groupMap.get(gid))
                            .filter((g): g is CoachGroup => Boolean(g && !isGroupArchived(g)));
                          return (
                            <button
                              key={ath.id}
                              type="button"
                              onClick={() => openModal({ type: 'coachAthlete', athleteId: ath.id })}
                              className="kh-card pressable flex w-full items-center justify-between gap-2.5 p-3 text-left"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-extrabold text-ink">{ath.name}</div>
                                {(cat || activeAthGroups.length > 0) && (
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                    {cat && <span>{cat.name}</span>}
                                    {activeAthGroups.map((g) => (
                                      <span key={g.id} className="kh-tag !py-0 text-[10px]" data-tone={g.tone}>{g.name}</span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              {injuryCount > 0 && (
                                <div className="flex flex-none flex-wrap items-center justify-end gap-1">
                                  {restrictedAps.map((ap) => (
                                    <span
                                      key={ap}
                                      className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                                      data-tone={ap}
                                      data-tone-ink
                                      aria-label={apparatusName(ap)}
                                      title={apparatusName(ap)}
                                    >
                                      <ApparatusIcon apparatus={ap} size={13} />
                                    </span>
                                  ))}
                                  <span className="kh-tag flex-none" data-tone="FAIL">
                                    <AlertTriangle size={12} /> {injuryCount}
                                  </span>
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <section className="kh-card p-4">
                        <EmptyHint>{t.coach.athletes.noAthletesFound}</EmptyHint>
                      </section>
                    )}
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-2 gap-2.5">
                  {state.coachPeople.length > 0 ? (
                    state.coachPeople.map((person) => {
                      const weekly = weeklyHoursByCoachId.get(person.id);
                      if (!weekly) return null;
                      const assignedGroups = groupsByCoachId.get(person.id) ?? [];
                      return (
                        <StoredTile
                          key={person.id}
                          tileKey={`coach-per:${person.id}`}
                          tone={person.tone}
                          icon={<UserCheck size={20} />}
                          code={person.name}
                          label={person.name}
                          compact
                          spanFull={coachSpans[`coach-per:${person.id}`] === 2}
                          compactSummary={`${person.role} · ${weekly.totalHours}h/${t.coach.coaches.weekShort}`}
                          summary={`${person.role} · ${weekly.totalHours}h/${t.coach.coaches.weekShort}`}
                        >
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="kh-tag tabular-nums" data-tone={person.tone}>
                                <Clock size={12} /> {weekly.totalHours}h ({weekly.hasManualOverride ? t.coach.coaches.customTag : t.coach.coaches.autoTag})
                              </span>
                              {assignedGroups.map((g) => (
                                <span key={g.id} className="kh-tag" data-tone={g.tone}>{g.name}</span>
                              ))}
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                className="kh-btn pressable flex-1"
                                data-size="sm"
                                onClick={() => openModal({ type: 'coachHours', personId: person.id })}
                              >
                                <Clock size={14} /> {t.coach.coaches.editHours}
                              </button>
                              <button
                                type="button"
                                className="kh-btn pressable flex-1"
                                data-size="sm"
                                onClick={() => openModal({ type: 'coachPerson', personId: person.id })}
                              >
                                <Pencil size={14} /> {t.common.edit}
                              </button>
                            </div>
                          </div>
                        </StoredTile>
                      );
                    })
                  ) : (
                    <section className="kh-card col-span-2 p-4">
                      <EmptyHint>{t.coach.coaches.noCoaches}</EmptyHint>
                    </section>
                  )}
                </div>
              );
            }}
          />
      </div>

      {dockAction && <ActionDock tab="groups" label={t.coach.nav.groups} actions={[dockAction]} />}
      <CoachSpotlightTour
        tab="groups"
        open={tourOpen}
        onClose={closeTour}
        steps={[
          { targetId: 'coach-groups-subtabs', title: t.coach.tour.groups.subtabsTitle, body: t.coach.tour.groups.subtabsBody },
          { targetId: 'coach-groups-list', title: t.coach.tour.groups.listTitle, body: t.coach.tour.groups.listBody },
          {
            targetSelector: '[data-dock-action="add-group"]',
            fallbackSelectors: ['[data-dock-action="add-athlete"]', '[data-dock-action="add-coach"]', '[data-dock]'],
            title: t.coach.tour.groups.dockAddTitle,
            body: t.coach.tour.groups.dockAddBody,
          },
        ]}
      />
    </div>
  );
}

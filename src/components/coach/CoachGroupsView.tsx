import {
  AlertTriangle,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { deleteCoachCategory, deleteCoachPlace, upsertCoachCategory, upsertCoachPlace } from '../../context/actions';
import { COACH_TONES } from '../../data/coachDefaults';
import { ColorSwatchPicker } from '../common/ColorSwatchPicker';
import type { CoachCategory, CoachPlace, PrepTone } from '../../types';
import { computeCoachRangeHours } from '../../utils/coachHours';
import { todayKey } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { matches } from '../../utils/search';
import { ActionDock } from '../common/ActionDock';
import { FilterToggleButton, Segmented } from '../common/Controls';
import { EmptyHint, Tile } from '../common/Tile';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { CoachInfoButton, CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';

type GroupsSubtab = 'groups' | 'athletes' | 'coaches' | 'categories';

export function CoachGroupsView() {
  const { state, mutate, openModal, isExpanded, toggleExpanded, confirm, lang, t } = useApp();
  const { open: tourOpen, startTour, closeTour } = useCoachPageTour('groups');
  const [subtab, setSubtab] = useState<GroupsSubtab>('groups');
  const [athleteQuery, setAthleteQuery] = useState(() => readUiState().coachFilters?.athletes?.query ?? '');
  const [athleteGroupFilter, setAthleteGroupFilter] = useState(() => readUiState().coachFilters?.athletes?.groupFilterId ?? '');
  const [athleteFiltersOpen, setAthleteFiltersOpen] = useState(false);

  const updateAthleteQuery = (q: string) => {
    setAthleteQuery(q);
    patchCoachFilters('athletes', { query: q, groupFilterId: athleteGroupFilter });
  };
  const updateAthleteGroupFilter = (gid: string) => {
    setAthleteGroupFilter(gid);
    patchCoachFilters('athletes', { query: athleteQuery, groupFilterId: gid });
  };

  // Inline category form
  const [catName, setCatName] = useState('');
  // Inline place form
  const [placeFormOpen, setPlaceFormOpen] = useState(false);
  const [placeName, setPlaceName] = useState('');
  const [placeTone, setPlaceTone] = useState<PrepTone>('FX');

  const placeMap = useMemo(() => new Map(state.coachPlaces.map((p) => [p.id, p])), [state.coachPlaces]);
  const personMap = useMemo(() => new Map(state.coachPeople.map((p) => [p.id, p])), [state.coachPeople]);
  const categoryMap = useMemo(() => new Map(state.coachCategories.map((c) => [c.id, c])), [state.coachCategories]);

  const activeInjuriesByAthlete = useMemo(() => {
    const map = new Map<string, number>();
    for (const inj of state.coachInjuries) {
      if (!inj.archived) map.set(inj.athleteId, (map.get(inj.athleteId) ?? 0) + 1);
    }
    return map;
  }, [state.coachInjuries]);

  const weekDates = useMemo(
    () => weekDaysOf(weekStartOf(todayKey(), state.settings.weekStartsOnMonday)),
    [state.settings.weekStartsOnMonday],
  );

  const filteredAthletes = useMemo(
    () =>
      state.coachAthletes.filter((a) => {
        if (athleteGroupFilter && !a.groupIds.includes(athleteGroupFilter)) return false;
        return matches(athleteQuery, a.name);
      }),
    [state.coachAthletes, athleteGroupFilter, athleteQuery],
  );

  const addCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const maxOrder = state.coachCategories.reduce((m, c) => Math.max(m, c.order), 0);
    const cat: CoachCategory = {
      id: uid(),
      name: catName.trim(),
      isBuiltin: false,
      order: maxOrder + 1,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => upsertCoachCategory(s, cat));
    setCatName('');
  };

  const addPlace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!placeName.trim()) return;
    const maxOrder = state.coachPlaces.reduce((m, p) => Math.max(m, p.order), 0);
    const place: CoachPlace = {
      id: uid(),
      name: placeName.trim(),
      tone: placeTone,
      order: maxOrder + 1,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => upsertCoachPlace(s, place));
    setPlaceName('');
    setPlaceFormOpen(false);
  };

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

  const groupsTourPreview = useMemo(() => (tourOpen && state.coachGroups.length === 0 ? getCoachTourPreview(lang) : null), [tourOpen, state.coachGroups.length, lang]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2" data-no-swipe>
        <div className="flex-1 flex justify-center" data-tour-id="coach-groups-subtabs">
          <Segmented
            value={subtab}
            onChange={setSubtab}
            label={t.coach.nav.groups}
            options={[
              { value: 'groups', label: t.coach.nav.groups },
              { value: 'athletes', label: t.coach.groups.athletes },
              { value: 'coaches', label: t.coach.groups.coachesSubtab },
              { value: 'categories', label: t.coach.groups.categoriesSubtab },
            ]}
          />
        </div>
        <CoachInfoButton onClick={startTour} label={t.coach.tour.infoBtn} />
      </div>

      {subtab === 'groups' && (
        <div className="space-y-3" data-tour-id="coach-groups-list">
          {groupsTourPreview && (
            <section data-tone={groupsTourPreview.group.tone} className="kh-tile p-3 opacity-90 pointer-events-none" aria-hidden="true">
              <div className="text-sm font-extrabold" data-tone-ink>{groupsTourPreview.group.name}</div>
              <div className="text-xs opacity-75" data-tone-ink>
                {groupsTourPreview.group.startTime}–{groupsTourPreview.group.endTime} · {groupsTourPreview.athletes.length} {t.coach.groups.athletes}
              </div>
            </section>
          )}
          {state.coachGroups.length > 0 ? (
            state.coachGroups.map((group) => {
              const members = state.coachAthletes.filter((a) => a.groupIds.includes(group.id));
              const place = group.defaultPlaceId ? placeMap.get(group.defaultPlaceId) : undefined;
              const coaches = group.coachIds.map((id) => personMap.get(id)).filter(Boolean);
              const cats = group.categoryIds.map((id) => categoryMap.get(id)?.name).filter(Boolean);

              return (
                <Tile
                  key={group.id}
                  tone={group.tone}
                  icon={<Users size={20} />}
                  code={group.name}
                  label={group.name}
                  summary={`${members.length} ${t.coach.groups.athletes.toLowerCase()} · ${group.discipline === 'BOTH' ? t.coach.groups.bothDisciplines : t.discipline[group.discipline]}${cats.length ? ` · ${cats.join(', ')}` : ''}`}
                  expanded={isExpanded(`coach-grp:${group.id}`)}
                  onToggle={() => toggleExpanded(`coach-grp:${group.id}`)}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      <span className="kh-tag tabular-nums" data-tone={group.tone}>
                        <Clock size={12} /> {group.trainingDays.map((wd) => t.plan.weekdays[wd].slice(0, 3)).join(', ')} · {group.startTime}–{group.endTime}
                      </span>
                      {place && (
                        <span className="kh-tag" data-tone={place.tone ?? 'NEUTRAL'}>
                          <MapPin size={12} /> {place.name}
                        </span>
                      )}
                      {coaches.map((c) => c && (
                        <span key={c.id} className="kh-tag" data-tone={c.tone}>{c.name}</span>
                      ))}
                    </div>

                    {group.subgroups.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.groups.subgroupsTitle}</div>
                        <div className="grid gap-1.5 sm:grid-cols-2">
                          {group.subgroups.map((sg) => {
                            const sgMembers = members.filter((m) => m.subgroupByGroup[group.id] === sg.id);
                            return (
                              <div key={sg.id} className="kh-inner p-2.5 text-xs">
                                <div className="font-extrabold">{sg.name} ({sgMembers.length})</div>
                                {sgMembers.length > 0 && (
                                  <div className="mt-1 text-muted">{sgMembers.map((m) => m.name).join(', ')}</div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      className="kh-btn pressable w-full"
                      data-size="sm"
                      onClick={() => openModal({ type: 'coachGroup', groupId: group.id })}
                    >
                      <Pencil size={14} /> {t.coach.groups.editGroup}
                    </button>
                  </div>
                </Tile>
              );
            })
          ) : (
            <section className="kh-card p-4">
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
          )}

          {/* Gym Places Tile */}
          <Tile
            tone="NEUTRAL"
            icon={<MapPin size={20} />}
            code={t.coach.settings.placesTitle}
            label={t.coach.settings.placesTitle}
            summary={`${state.coachPlaces.length}`}
            expanded={isExpanded('coach-grp:places')}
            onToggle={() => toggleExpanded('coach-grp:places')}
            onAdd={() => setPlaceFormOpen((v) => !v)}
          >
            <div className="space-y-2">
              {placeFormOpen && (
                <form onSubmit={addPlace} className="kh-inner space-y-2 p-2.5">
                  <input
                    type="text"
                    className="kh-input !min-h-9 !text-xs"
                    value={placeName}
                    onChange={(e) => setPlaceName(e.target.value)}
                    placeholder={t.coach.settings.placeNamePlaceholder}
                    autoFocus
                  />
                  <ColorSwatchPicker tones={COACH_TONES} value={placeTone} onChange={setPlaceTone} ariaLabel={t.coach.groups.toneLabel} />
                  <button type="submit" className="kh-btn pressable w-full" data-size="sm" data-variant="solid" disabled={!placeName.trim()}>
                    {t.common.save}
                  </button>
                </form>
              )}
              {state.coachPlaces.map((p) => (
                <div key={p.id} className="kh-inner flex items-center justify-between gap-2 px-3 py-2">
                  <span className="kh-tag" data-tone={p.tone ?? 'NEUTRAL'}>{p.name}</span>
                  <button
                    type="button"
                    className="kh-mini-btn pressable !size-7 !text-fail-accent"
                    onClick={async () => {
                      if (await confirm({ title: t.confirm.deleteTitle, message: p.name, danger: true })) {
                        mutate((s) => deleteCoachPlace(s, p.id));
                      }
                    }}
                    aria-label={t.common.delete}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </Tile>
        </div>
      )}

      {subtab === 'athletes' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="search"
                className="kh-input pl-10"
                value={athleteQuery}
                onChange={(e) => updateAthleteQuery(e.target.value)}
                placeholder={t.coach.athletes.searchPlaceholder}
              />
            </div>
            {state.coachGroups.length > 0 && (
              <FilterToggleButton
                open={athleteFiltersOpen}
                onToggle={() => setAthleteFiltersOpen((v) => !v)}
                activeCount={athleteGroupFilter ? 1 : 0}
                label={t.common.filters}
              />
            )}
          </div>

          {athleteFiltersOpen && state.coachGroups.length > 0 && (
            <div className="kh-card space-y-2 p-2.5" data-no-swipe>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                  aria-pressed={!athleteGroupFilter}
                  onClick={() => updateAthleteGroupFilter('')}
                >
                  {t.coach.schedule.allGroupsChip}
                </button>
                {state.coachGroups.map((g) => (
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
              {athleteGroupFilter && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    className="kh-btn pressable"
                    data-size="sm"
                    onClick={() => updateAthleteGroupFilter('')}
                  >
                    {t.common.resetFilters}
                  </button>
                </div>
              )}
            </div>
          )}

          {filteredAthletes.length > 0 ? (
            <div className="space-y-1.5">
              {filteredAthletes.map((ath) => {
                const injuryCount = activeInjuriesByAthlete.get(ath.id) ?? 0;
                const cat = ath.categoryId ? categoryMap.get(ath.categoryId) : undefined;
                return (
                  <button
                    key={ath.id}
                    type="button"
                    onClick={() => openModal({ type: 'coachAthlete', athleteId: ath.id })}
                    className="kh-card pressable flex w-full items-center justify-between gap-2.5 p-3 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-extrabold text-ink">{ath.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <span>{t.discipline[ath.discipline]}</span>
                        {cat && <span>· {cat.name}</span>}
                        {ath.groupIds.map((gid) => {
                          const g = state.coachGroups.find((grp) => grp.id === gid);
                          return g ? <span key={gid} className="kh-tag !py-0 text-[10px]" data-tone={g.tone}>{g.name}</span> : null;
                        })}
                      </div>
                    </div>
                    {injuryCount > 0 && (
                      <span className="kh-tag flex-none" data-tone="FAIL">
                        <AlertTriangle size={12} /> {injuryCount}
                      </span>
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
      )}

      {subtab === 'coaches' && (
        <div className="space-y-3">
          {state.coachPeople.length > 0 ? (
            state.coachPeople.map((person) => {
              const weekly = computeCoachRangeHours(state, person.id, weekDates);
              const assignedGroups = state.coachGroups.filter((g) => g.coachIds.includes(person.id));
              return (
                <Tile
                  key={person.id}
                  tone={person.tone}
                  icon={<UserCheck size={20} />}
                  code={person.name}
                  label={person.name}
                  summary={`${person.role} · ${weekly.totalHours}h/${t.coach.coaches.weekShort}`}
                  expanded={isExpanded(`coach-per:${person.id}`)}
                  onToggle={() => toggleExpanded(`coach-per:${person.id}`)}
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
                </Tile>
              );
            })
          ) : (
            <section className="kh-card p-4">
              <EmptyHint>{t.coach.coaches.noCoaches}</EmptyHint>
            </section>
          )}
        </div>
      )}

      {subtab === 'categories' && (
        <div className="space-y-3">
          <form onSubmit={addCategory} className="kh-card flex gap-2 p-3">
            <input
              type="text"
              className="kh-input flex-1"
              data-size="sm"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder={t.coach.groups.categoryPlaceholder}
            />
            <button type="submit" className="kh-btn pressable" data-size="sm" data-variant="solid" disabled={!catName.trim()}>
              <Plus size={14} /> {t.common.add}
            </button>
          </form>

          <div className="space-y-1.5">
            {state.coachCategories.map((cat) => (
              <div key={cat.id} className="kh-card flex items-center justify-between gap-2 px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <Tag size={15} className="text-muted" />
                  <span className="text-sm font-extrabold">{cat.name}</span>
                  {cat.isBuiltin && <span className="kh-tag" data-tone="NEUTRAL">{t.coach.groups.builtinTag}</span>}
                </div>
                {!cat.isBuiltin && (
                  <button
                    type="button"
                    className="kh-mini-btn pressable !size-8 !text-fail-accent"
                    aria-label={t.common.delete}
                    onClick={async () => {
                      if (await confirm({ title: t.confirm.deleteTitle, message: cat.name, danger: true })) {
                        mutate((s) => deleteCoachCategory(s, cat.id));
                      }
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {dockAction && <ActionDock tab="groups" label={t.coach.nav.groups} actions={[dockAction]} />}
      <CoachSpotlightTour
        tab="groups"
        open={tourOpen}
        onClose={closeTour}
        steps={[
          { targetId: 'coach-groups-subtabs', title: t.coach.tour.groups.subtabsTitle, body: t.coach.tour.groups.subtabsBody },
          { targetId: 'coach-groups-list', title: t.coach.tour.groups.listTitle, body: t.coach.tour.groups.listBody },
        ]}
      />
    </div>
  );
}

import { MapPin, Pencil, Plus, Trash2, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { removeById, restoreCompetition, upsert } from '../../context/actions';
import { computeCompetitionAllAround } from '../../engine/dscore';
import type { Apparatus, Competition, Routine } from '../../types';
import { type AttemptIndex, getAttemptIndex } from '../../utils/attempts';
import { formatDay, todayKey } from '../../utils/dates';
import {
  getCompetitionCountdown,
  hasCompetitionScores,
  sortCompetitionsForDisplay,
} from '../../utils/itemStats';
import { fmt, formatScore } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock } from '../common/ActionDock';
import { Switch } from '../common/Controls';
import { GymnastPageTour } from '../onboarding/GymnastPageTour';
import {
  computeDisciplinePersonalBests,
  EventScoreGrid,
  EventTrackingGrid,
} from './EventScoreGrid';

/** Full-width PB two-tone meet card supporting upcoming countdowns, tracking charts, and scored grids. */
function MeetCard({
  meet,
  today,
  attemptIndex,
  routinesById,
  allAroundTotal,
  droppedApparatus,
  pbApparatusSet,
  isBestAA,
}: {
  meet: Competition;
  today: string;
  attemptIndex: AttemptIndex;
  routinesById: ReadonlyMap<string, Routine>;
  allAroundTotal: number;
  droppedApparatus?: Apparatus;
  pbApparatusSet: ReadonlySet<Apparatus>;
  isBestAA: boolean;
}) {
  const {
    state,
    t,
    lang,
    code,
    apparatusName,
    skillName,
    resolveSkill,
    mutate,
    openModal,
    confirm,
  } = useApp();
  const [expandedApparatus, setExpandedApparatus] = useState<ReadonlySet<Apparatus>>(() => new Set());

  const hasScores = hasCompetitionScores(meet);
  const countdown = getCompetitionCountdown(meet.date, today);
  const totalFalls = meet.events.reduce((sum, event) => sum + event.fallCount, 0);

  const handleToggleApparatus = (ap: Apparatus) => {
    setExpandedApparatus((cur) => {
      const next = new Set(cur);
      if (next.has(ap)) next.delete(ap);
      else next.add(ap);
      return next;
    });
  };

  const toggleTracking = (nextOn: boolean) => {
    mutate((s) => ({
      ...s,
      competitions: upsert(s.competitions, {
        ...meet,
        trackRoutines: nextOn,
        trackingStartedAt: nextOn ? (meet.trackingStartedAt ?? today) : meet.trackingStartedAt,
      }),
    }));
  };

  const remove = async () => {
    if (await confirm({ title: t.confirm.deleteTitle, message: fmt(t.comp.deleteMsg, { name: meet.name }) })) {
      mutate((s) => ({ ...s, competitions: removeById(s.competitions, meet.id) }));
      offerRemovalUndo(() => mutate((s) => restoreCompetition(s, meet)), { label: t.common.deleted });
    }
  };

  const daysText = countdown.daysLeft === 1
    ? t.comp.daysLeftOne
    : fmt(t.comp.daysLeft, { n: countdown.daysLeft });
  const weeksText = countdown.weeks > 0
    ? countdown.remDays > 0
      ? fmt(t.comp.weeksDaysShort, { w: countdown.weeks, d: countdown.remDays })
      : fmt(t.comp.weeksShort, { w: countdown.weeks })
    : null;
  const showTrackingGrid = Boolean(meet.trackRoutines) && meet.events.length > 0;

  return (
    <article data-tone="PB" className="kh-tile">
      <div className="flex items-start justify-between gap-3 px-3.5 pt-3.5 pb-2.5">
        <div className="min-w-0 flex-1">
          <span
            data-tone-ink
            className="block text-xs font-extrabold uppercase tracking-[0.06em] opacity-80"
          >
            {`${formatDay(meet.date, lang, 'short')} · ${t.comp[meet.competitionContext]}`}
          </span>
          <span
            data-tone-ink
            className="mt-0.5 block truncate text-lg font-extrabold leading-tight tracking-tight"
          >
            {meet.name}
          </span>
          {meet.location && (
            <span
              data-tone-ink
              className="mt-1 flex items-center gap-1 text-xs font-semibold opacity-80"
            >
              <MapPin size={12} className="flex-none" aria-hidden="true" />
              <span className="truncate">{meet.location}</span>
            </span>
          )}
        </div>

        {hasScores && (
          <div className="flex-none text-right">
            <span className="flex items-center justify-end gap-1.5">
              <span
                data-tone-ink
                className="text-[10px] font-extrabold uppercase tracking-[0.06em] opacity-80"
              >
                {t.comp.aaShort}
              </span>
              {isBestAA && (
                <span className="kh-inner rounded-full px-1.5 py-[2px] text-[10px] font-extrabold leading-none">
                  {t.comp.pb}
                </span>
              )}
            </span>
            <span
              data-tone-ink
              className="block text-[24px] font-extrabold leading-none tabular-nums tracking-tight"
            >
              {formatScore(allAroundTotal, lang, 3)}
            </span>
            {meet.allAroundPlacement !== undefined && (
              <span className="kh-inner mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold leading-none">
                <Trophy size={11} aria-hidden="true" /> {fmt(t.comp.place, { n: meet.allAroundPlacement })}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="px-2.5 pb-2.5 sm:px-3 sm:pb-3">
        <div className="kh-tile-neutral-body space-y-3 p-2.5 sm:p-3">
          {countdown.phase === 'UPCOMING' && !hasScores ? (
            <>
              <div className="py-2 text-center">
                <div className="flex flex-wrap items-baseline justify-center gap-2">
                  <span className="text-[1.625rem] font-extrabold leading-none tabular-nums tracking-tight text-ink">
                    {daysText}
                  </span>
                  {weeksText && (
                    <span className="kh-tag !h-6 !px-2.5 !text-xs font-extrabold tabular-nums" data-tone="PB">
                      {weeksText}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs font-semibold text-muted">{t.comp.untilMeet}</p>
              </div>
              {showTrackingGrid && (
                <EventTrackingGrid
                  meet={meet}
                  today={today}
                  expandedApparatus={expandedApparatus}
                  onToggleApparatus={handleToggleApparatus}
                  attemptIndex={attemptIndex}
                  routinesById={routinesById}
                  onEditMeet={() => openModal({ type: 'meet', meetId: meet.id })}
                  lang={lang}
                  t={t}
                  code={code}
                  apparatusName={apparatusName}
                />
              )}
            </>
          ) : !hasScores ? (
            <>
              <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-line bg-inset px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    data-tone="PB"
                    className="grid size-9 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                  >
                    <Trophy size={16} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold leading-tight text-ink">
                      {countdown.phase === 'TODAY' ? t.comp.meetDay : t.comp.addResultsTitle}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-semibold text-muted">
                      {t.comp.addResultsHint}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="kh-btn pressable flex-none"
                  data-variant="tone"
                  data-tone="PB"
                  data-size="sm"
                  onClick={() => openModal({ type: 'meet', meetId: meet.id })}
                >
                  {t.comp.addResults}
                </button>
              </div>
              {showTrackingGrid && (
                <EventTrackingGrid
                  meet={meet}
                  today={today}
                  expandedApparatus={expandedApparatus}
                  onToggleApparatus={handleToggleApparatus}
                  attemptIndex={attemptIndex}
                  routinesById={routinesById}
                  onEditMeet={() => openModal({ type: 'meet', meetId: meet.id })}
                  lang={lang}
                  t={t}
                  code={code}
                  apparatusName={apparatusName}
                />
              )}
            </>
          ) : (
            <EventScoreGrid
              events={meet.events}
              droppedApparatus={droppedApparatus}
              pbApparatusSet={pbApparatusSet}
              expandedApparatus={expandedApparatus}
              onToggleApparatus={handleToggleApparatus}
              routines={state.routines}
              lang={lang}
              t={t}
              code={code}
              apparatusName={apparatusName}
              skillName={skillName}
              resolveSkill={resolveSkill}
            />
          )}

          <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
            {!hasScores ? (
              <div className="flex items-center gap-2.5">
                <Switch
                  checked={Boolean(meet.trackRoutines)}
                  onChange={toggleTracking}
                  label={t.comp.trackRoutines}
                />
                <span className="text-xs font-bold text-muted">{t.comp.trackRoutinesShort}</span>
              </div>
            ) : (
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-muted">
                <span>{fmt(t.comp.eventsCount, { n: meet.events.length })}</span>
                {totalFalls > 0 && (
                  <span>{totalFalls === 1 ? t.comp.oneFall : fmt(t.comp.fallsN, { n: totalFalls })}</span>
                )}
                {droppedApparatus && <span>{t.comp.droppedEvent}</span>}
              </div>
            )}
            <div className="flex flex-none items-center gap-0.5">
              <button
                type="button"
                className="kh-mini-btn pressable"
                onClick={() => openModal({ type: 'meet', meetId: meet.id })}
                aria-label={t.common.edit}
                title={t.common.edit}
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                className="kh-mini-btn pressable"
                onClick={() => void remove()}
                aria-label={t.common.delete}
                title={t.common.delete}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

/** Competition tab: upcoming meets soonest-first, then today and past meets most-recent-first. */
export function CompetitionView() {
  const { state, t, openModal } = useApp();
  const discipline = state.profile?.discipline ?? 'MAG';
  const today = todayKey();
  const disciplineMeets = state.competitions.filter((meet) => meet.discipline === discipline);
  const meets = sortCompetitionsForDisplay(disciplineMeets, today);
  const { pbByApparatus, bestAAMeetId } = computeDisciplinePersonalBests(meets);
  const attemptIndex = useMemo(() => getAttemptIndex(state), [state]);
  const routinesById = useMemo(
    () => new Map(state.routines.map((r) => [r.id, r])),
    [state.routines],
  );

  return (
    <div className="anim-stagger space-y-2.5">
      <div className="space-y-2.5" data-tour-id="gymnast-competition-header">
        {!meets.length && (
          <div data-tone="PB" className="kh-tile px-5 py-10 text-center">
            <span className="kh-tile-icon mx-auto mb-3 !size-14">
              <Trophy size={26} />
            </span>
            <p className="text-lg font-extrabold">{t.comp.empty}</p>
            <p className="mx-auto mt-1 max-w-xs text-sm font-medium opacity-80">{t.comp.emptyHint}</p>
            <button
              type="button"
              className="kh-btn pressable mt-4"
              data-variant="solid"
              onClick={() => openModal({ type: 'meet', dockId: 'new-meet' })}
            >
              <Plus size={16} strokeWidth={2.8} /> {t.comp.newMeet}
            </button>
          </div>
        )}
        {meets.map((meet) => {
          const { allAroundTotal, droppedApparatus } = computeCompetitionAllAround(meet.events, {
            discipline: meet.discipline,
            category: meet.category,
            goldLevel: meet.goldLevel,
            competitionContext: meet.competitionContext,
          });
          const pbApparatusSet = new Set<Apparatus>();
          if (hasCompetitionScores(meet)) {
            for (const event of meet.events) {
              if (event.apparatus === droppedApparatus) continue;
              const pb = pbByApparatus.get(event.apparatus);
              if (pb !== undefined && event.finalScore === pb) {
                pbApparatusSet.add(event.apparatus);
              }
            }
          }
          return (
            <MeetCard
              key={meet.id}
              meet={meet}
              today={today}
              attemptIndex={attemptIndex}
              routinesById={routinesById}
              allAroundTotal={allAroundTotal}
              droppedApparatus={droppedApparatus}
              pbApparatusSet={pbApparatusSet}
              isBestAA={meet.id === bestAAMeetId}
            />
          );
        })}
      </div>
      <ActionDock
        tab="competition"
        label={t.nav.competition}
        actions={[
          {
            id: 'new-meet',
            tone: 'PB',
            label: t.comp.newMeet,
            onClick: () => openModal({ type: 'meet', dockId: 'new-meet' }),
            icon: <Trophy size={22} />,
          },
        ]}
      />
      <GymnastPageTour tab="competition" />
    </div>
  );
}

import { ChevronDown, MapPin, Pencil, Plus, Trash2, Trophy } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { removeById, restoreCompetition } from '../../context/actions';
import { computeCompetitionAllAround } from '../../engine/dscore';
import type { Apparatus, Competition } from '../../types';
import { cn } from '../../utils/cn';
import { formatDay } from '../../utils/dates';
import { useTileExpanded } from '../../utils/expandedStore';
import { fmt, formatScore } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock } from '../common/ActionDock';
import { GymnastPageTour } from '../onboarding/GymnastPageTour';
import { computeDisciplinePersonalBests, EventScoreGrid } from './EventScoreGrid';

/** Full-width meet card: date, name, All-Around total, apparatus score grid, and expanded footer. */
function MeetCard({
  meet,
  allAroundTotal,
  droppedApparatus,
  pbApparatusSet,
  isBestAA,
}: {
  meet: Competition;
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
    toggleExpanded,
  } = useApp();
  const key = `competition:${meet.id}`;
  const open = useTileExpanded(key);
  const [expandedApparatus, setExpandedApparatus] = useState<Apparatus | null>(null);

  const totalFalls = meet.events.reduce((sum, event) => sum + event.fallCount, 0);

  const remove = async () => {
    if (await confirm({ title: t.confirm.deleteTitle, message: fmt(t.comp.deleteMsg, { name: meet.name }) })) {
      mutate((s) => ({ ...s, competitions: removeById(s.competitions, meet.id) }));
      offerRemovalUndo(() => mutate((s) => restoreCompetition(s, meet)), { label: t.common.deleted });
    }
  };

  return (
    <article className="kh-card p-4">
      <button
        type="button"
        className="flex w-full items-start justify-between gap-3 text-left"
        onClick={() => toggleExpanded(key)}
        aria-expanded={open}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
            {`${formatDay(meet.date, lang, 'short')} · ${t.comp[meet.competitionContext]}`}
          </span>
          <span className="mt-0.5 block truncate text-lg font-extrabold leading-tight tracking-tight">
            {meet.name}
          </span>
          {meet.location && (
            <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-muted">
              <MapPin size={12} className="flex-none" aria-hidden="true" />
              <span className="truncate">{meet.location}</span>
            </span>
          )}
        </span>

        <span className="flex flex-none items-start gap-2.5">
          <span className="text-right" data-tone="PB">
            <span className="flex items-center justify-end gap-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted">
                {t.comp.aaShort}
              </span>
              {open && isBestAA && (
                <span className="kh-tag !h-4 !px-1.5 !text-[10px] font-extrabold" data-tone="PB">
                  {t.comp.pb}
                </span>
              )}
            </span>
            <span className="block text-[24px] font-extrabold leading-none tabular-nums tracking-tight">
              {formatScore(allAroundTotal, lang, 3)}
            </span>
            {meet.allAroundPlacement !== undefined && (
              <span className="kh-tag mt-1.5" data-tone="PB">
                <Trophy size={11} aria-hidden="true" /> {fmt(t.comp.place, { n: meet.allAroundPlacement })}
              </span>
            )}
          </span>
          <ChevronDown
            size={15}
            className={cn('mt-1 flex-none text-muted/60 transition-transform duration-200', open && 'rotate-180')}
            aria-hidden="true"
          />
        </span>
      </button>

      <div className="mt-3.5">
        <EventScoreGrid
          events={meet.events}
          droppedApparatus={droppedApparatus}
          pbApparatusSet={pbApparatusSet}
          meetExpanded={open}
          expandedApparatus={expandedApparatus}
          onToggleApparatus={(ap) => setExpandedApparatus((cur) => (cur === ap ? null : ap))}
          routines={state.routines}
          profile={state.profile}
          lang={lang}
          t={t}
          code={code}
          apparatusName={apparatusName}
          skillName={skillName}
          resolveSkill={resolveSkill}
        />
      </div>

      {open && (
        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-muted">
            <span>{fmt(t.comp.eventsCount, { n: meet.events.length })}</span>
            {totalFalls > 0 && (
              <span>{totalFalls === 1 ? t.comp.oneFall : fmt(t.comp.fallsN, { n: totalFalls })}</span>
            )}
            {droppedApparatus && <span>{t.comp.droppedEvent}</span>}
          </div>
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
      )}
    </article>
  );
}

/** Competition tab: meets, most recent first. The dock is a single circular icon-only "new meet" button. */
export function CompetitionView() {
  const { state, t, openModal } = useApp();
  const discipline = state.profile?.discipline ?? 'MAG';
  const meets = state.competitions
    .filter((meet) => meet.discipline === discipline)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const { pbByApparatus, bestAAMeetId } = computeDisciplinePersonalBests(meets);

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
          for (const event of meet.events) {
            if (event.apparatus === droppedApparatus) continue;
            const pb = pbByApparatus.get(event.apparatus);
            if (pb !== undefined && event.finalScore === pb) {
              pbApparatusSet.add(event.apparatus);
            }
          }
          return (
            <MeetCard
              key={meet.id}
              meet={meet}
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

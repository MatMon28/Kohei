import { ChevronDown, MapPin, Pencil, Plus, Trash2, Trophy } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTileExpanded } from '../../utils/expandedStore';
import { removeById, restoreCompetition } from '../../context/actions';
import { APPARATUS, getContextualApparatusAlias } from '../../data/apparatus';
import { computeCompetitionAllAround } from '../../engine/dscore';
import type { Competition, CompetitionEvent } from '../../types';
import { cn } from '../../utils/cn';
import { formatDay } from '../../utils/dates';
import { fmt, formatScore } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock } from '../common/ActionDock';
import { Collapse } from '../common/Collapse';
import { formatGamSilverLevelLabel } from '../common/GamProfileFields';
import { ExpandRow } from '../common/Tile';

function ScoreCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-inset px-2.5 py-2">
      <div className="text-[0.625rem] font-extrabold uppercase tracking-[0.06em] text-muted">{label}</div>
      <div className="text-[0.9375rem] font-extrabold tabular-nums">{value}</div>
    </div>
  );
}

/** One event of a meet: compressed code + final score, expanded scorecard with routine traceability. */
function EventRow({ event, isDropped }: { event: CompetitionEvent; isDropped?: boolean }) {
  const { state, t, lang, code, apparatusName, skillName, resolveSkill } = useApp();
  const [open, setOpen] = useState(false);
  const routine = event.routineId ? state.routines.find((entry) => entry.id === event.routineId) : undefined;
  const vaults = event.apparatus === 'VT' ? event.vaults ?? [] : [];
  const alias = getContextualApparatusAlias(event.apparatus, routine ?? state.profile, lang);
  return (
    <div data-tone={event.apparatus}>
      <ExpandRow open={open} onToggle={() => setOpen(!open)} className={cn('!bg-inset', isDropped && 'opacity-70')}
        header={(
          <>
            <span className="kh-tag !h-7 w-11 flex-none justify-center !text-[0.8125rem] font-extrabold" data-tone={event.apparatus} title={alias ? `${APPARATUS[event.apparatus].name[lang]} · ${alias.name}` : apparatusName(event.apparatus)}>{code(event.apparatus)}</span>
            <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold text-muted">
              {routine?.name ?? (vaults.length === 2 ? t.comp.twoVaults : state.routines.find((entry) => entry.id === vaults[0]?.vaultRoutineId)?.name ?? '')}
              {event.routineMode === 'MODIFIED' ? ` · ${t.comp.modified}` : ''}
            </span>
            {routine?.discipline === 'MAG' && routine.gamGoldLevel && (
              <span className="kh-tag flex-none !text-[10px] font-extrabold">{fmt(t.gamDscore.pinnedGoldBadge, { level: routine.gamGoldLevel })}</span>
            )}
            {routine?.discipline === 'MAG' && routine.gamSilverLevel && (
              <span className="kh-tag flex-none !text-[10px] font-extrabold">{fmt(t.gamDscore.pinnedSilverBadge, { level: formatGamSilverLevelLabel(routine.gamSilverLevel) })}</span>
            )}
            {isDropped && <span className="kh-tag flex-none" data-tone="NEUTRAL">{t.comp.droppedEvent}</span>}
            {event.fallCount > 0 && <span className="kh-tag flex-none" data-tone="FAIL">{event.fallCount === 1 ? t.comp.oneFall : fmt(t.comp.fallsN, { n: event.fallCount })}</span>}
            {event.placement !== undefined && <span className="flex-none text-xs font-extrabold tabular-nums text-muted">{fmt(t.comp.place, { n: event.placement })}</span>}
            <span className={cn('flex-none text-base font-extrabold tabular-nums', isDropped && 'line-through')}>{formatScore(event.finalScore, lang, 3)}</span>
          </>
        )}>
        <div className="space-y-2.5 border-t border-line pt-3 [&_.bg-inset]:!bg-card">
          {vaults.length === 2 ? (
            <>
              {vaults.map((vault, index) => (
                <div key={index}>
                  <div className="mb-1 text-xs font-extrabold text-muted">
                    {fmt(t.comp.vaultN, { n: index + 1 })}{vault.vaultRoutineId ? ` · ${state.routines.find((entry) => entry.id === vault.vaultRoutineId)?.name ?? ''}` : ''}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    <ScoreCell label="D" value={formatScore(vault.dScore, lang, 3)} />
                    <ScoreCell label="E" value={formatScore(vault.eScore, lang, 3)} />
                    <ScoreCell label={t.comp.ndShort} value={formatScore(vault.neutralDeduction, lang, 3)} />
                    <ScoreCell label={t.common.total} value={formatScore(vault.score, lang, 3)} />
                  </div>
                </div>
              ))}
              <ScoreCell label={`${t.comp.average} · ${t.comp.finalShort}`} value={formatScore(event.finalScore, lang, 3)} />
            </>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              <ScoreCell label="D" value={formatScore(event.dScore, lang, 3)} />
              <ScoreCell label="E" value={formatScore(event.eScore, lang, 3)} />
              <ScoreCell label={t.comp.ndShort} value={formatScore(event.neutralDeduction, lang, 3)} />
              <ScoreCell label={t.comp.finalShort} value={formatScore(event.finalScore, lang, 3)} />
            </div>
          )}
          {vaults.length === 1 && vaults[0].vaultRoutineId && (
            <p className="text-[0.8125rem] font-semibold"><span className="text-muted">{t.comp.vaultPerformed}: </span>{state.routines.find((entry) => entry.id === vaults[0].vaultRoutineId)?.name ?? t.common.deletedItem}</p>
          )}
          {routine && <p className="text-[0.8125rem] font-semibold"><span className="text-muted">{t.comp.routine}: </span>{routine.name}</p>}
          {event.skillOverrides.length > 0 && (
            <ul className="space-y-1">
              {event.skillOverrides.map((override) => {
                const skill = resolveSkill(override.skillId);
                return (
                  <li key={override.slotId} className="flex items-center justify-between gap-2 text-[0.8125rem]">
                    <span className="min-w-0 truncate font-semibold">{skill ? skillName(skill) : t.common.deletedItem}</span>
                    <span className="kh-tag flex-none" data-tone={override.status === 'CREDITED' ? 'OK' : override.status === 'DOWNGRADED' ? 'PB' : 'FAIL'}>
                      {override.status === 'DOWNGRADED' && override.downgradedTo
                        ? `${t.comp[override.status]} → ${override.downgradedTo}`
                        : t.comp[override.status]}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {event.notes && <p className="whitespace-pre-wrap break-words text-[0.8125rem] leading-snug text-muted">{event.notes}</p>}
        </div>
      </ExpandRow>
    </div>
  );
}

/** Full-width meet card: date, name, Team / Individual badge, All-Around total, placement and event finals. */
function MeetCard({ meet }: { meet: Competition }) {
  const { t, lang, code, mutate, openModal, confirm, toggleExpanded } = useApp();
  const key = `competition:${meet.id}`;
  const open = useTileExpanded(key);
  const { droppedApparatus } = computeCompetitionAllAround(meet.events, {
    discipline: meet.discipline,
    category: meet.category,
    goldLevel: meet.goldLevel,
    competitionContext: meet.competitionContext,
  });
  const remove = async () => {
    if (await confirm({ title: t.confirm.deleteTitle, message: fmt(t.comp.deleteMsg, { name: meet.name }) })) {
      mutate((s) => ({ ...s, competitions: removeById(s.competitions, meet.id) }));
      offerRemovalUndo(() => mutate((s) => restoreCompetition(s, meet)), { label: t.common.deleted });
    }
  };
  return (
    <article className="kh-card overflow-hidden">
      <button type="button" className="flex w-full items-start gap-3 p-4 pb-3 text-left" onClick={() => toggleExpanded(key)} aria-expanded={open}>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{formatDay(meet.date, lang, 'short')}</span>
          <span className="mt-0.5 block truncate text-lg font-extrabold leading-tight tracking-tight">{meet.name}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="kh-tag" data-tone={meet.competitionContext === 'TEAM' ? 'SR' : 'HB'}>{t.comp[meet.competitionContext]}</span>
            {meet.location && <span className="kh-tag max-w-full"><MapPin size={11} aria-hidden="true" /><span className="truncate">{meet.location}</span></span>}
          </span>
        </span>
        <span className="flex-none text-right" data-tone="PB">
          <span className="block text-[0.625rem] font-extrabold uppercase tracking-[0.06em] text-muted">{t.comp.aa}</span>
          <span className="block text-2xl font-extrabold leading-none tabular-nums tracking-tight">{formatScore(meet.allAroundTotal, lang, 3)}</span>
          {meet.allAroundPlacement !== undefined && (
            <span className="kh-tag mt-1.5" data-tone="PB"><Trophy size={11} aria-hidden="true" /> {fmt(t.comp.place, { n: meet.allAroundPlacement })}</span>
          )}
        </span>
        <ChevronDown size={15} className={cn('mt-1 flex-none text-muted/60 transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <div className="flex flex-wrap gap-1.5 px-4 pb-4">
        {meet.events.map((event) => {
          const isDropped = event.apparatus === droppedApparatus;
          return (
            <span
              key={event.apparatus}
              className={cn('kh-tag !h-7 !px-2.5 !text-[0.8125rem] tabular-nums', isDropped && 'opacity-55 line-through')}
              data-tone={event.apparatus}
              title={isDropped ? t.comp.droppedEvent : undefined}
            >
              <span className="font-extrabold">{code(event.apparatus)}</span> {formatScore(event.finalScore, lang, 3)}
            </span>
          );
        })}
      </div>
      <Collapse open={open}>
        <div className="space-y-1.5 border-t border-line p-3">
          <div className="kh-label px-1">{t.comp.scorecard}</div>
          {meet.events.map((event) => <EventRow key={event.apparatus} event={event} isDropped={event.apparatus === droppedApparatus} />)}
          <div className="flex items-center justify-end gap-0.5 border-t border-line pt-2">
            <button type="button" className="kh-mini-btn pressable" onClick={() => openModal({ type: 'meet', meetId: meet.id })} aria-label={t.common.edit} title={t.common.edit}><Pencil size={15} /></button>
            <button type="button" className="kh-mini-btn pressable" onClick={() => void remove()} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={15} /></button>
          </div>
        </div>
      </Collapse>
    </article>
  );
}

/** Competition tab: meets, most recent first. The dock is a single circular icon-only "new meet" button. */
export function CompetitionView() {
  const { state, t, openModal } = useApp();
  const discipline = state.profile?.discipline ?? 'MAG';
  const meets = state.competitions.filter((meet) => meet.discipline === discipline).sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <div className="anim-stagger space-y-2.5">
      {!meets.length && (
        <div data-tone="PB" className="kh-tile px-5 py-10 text-center">
          <span className="kh-tile-icon mx-auto mb-3 !size-14"><Trophy size={26} /></span>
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
      {meets.map((meet) => <MeetCard key={meet.id} meet={meet} />)}
      <ActionDock tab="competition" label={t.nav.competition}
        actions={[{
          id: 'new-meet', tone: 'PB', label: t.comp.newMeet, onClick: () => openModal({ type: 'meet', dockId: 'new-meet' }),
          icon: <Trophy size={22} />,
        }]} />
    </div>
  );
}

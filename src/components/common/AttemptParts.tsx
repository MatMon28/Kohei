import { ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { deleteAttempt, rememberLog, restoreAttemptRecord, type AttemptPatch } from '../../context/actions';
import { ENVIRONMENTS, LANDINGS, ROUTINE_TYPES, STATUS_TONE } from '../../data/apparatus';
import type { AttemptKind, UAttempt } from '../../utils/attempts';
import { formatDay, timeOf } from '../../utils/dates';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ChipChoice, Field, Mark, RatingPicker, Segmented } from './Controls';
import { Collapse } from './Collapse';
import { EmptyHint, ExpandRow } from './Tile';

/** Instant attempt deletion + 2s swipeable Undo toast, reusable outside `AttemptParts`. */
export function useDeleteAttemptWithUndo(): (kind: AttemptKind, attemptId: string) => void {
  const { state, mutate, t } = useApp();
  return (kind, attemptId) => {
    const record = kind === 'routine'
      ? state.routineAttempts.find((entry) => entry.id === attemptId)
      : kind === 'vault'
        ? state.vaultAttempts.find((entry) => entry.id === attemptId)
        : state.skillAttempts.find((entry) => entry.id === attemptId);
    mutate((s) => deleteAttempt(s, kind, attemptId));
    if (record) {
      offerRemovalUndo(() => mutate((s) => restoreAttemptRecord(s, kind, record)), { label: t.common.deleted });
    }
  };
}

/** Edit / delete for one logged attempt (instant delete + 2s swipeable Undo toast). */
function useAttemptActions() {
  const { openModal } = useApp();
  const removeById = useDeleteAttemptWithUndo();
  return {
    edit: (a: UAttempt) => openModal({ type: 'attempt', kind: a.kind, attemptId: a.id }),
    remove: (a: UAttempt) => removeById(a.kind, a.id),
  };
}

/** Tiny ✓ / ✗ sequence shown on a collapsed group or day row. */
export function MarkStrip({ attempts, max = 10 }: { attempts: UAttempt[]; max?: number }) {
  const shown = attempts.slice(-max);
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {attempts.length > max && <span className="mr-0.5 text-[0.625rem] font-bold text-muted">+{attempts.length - max}</span>}
      {shown.map((a) => <Mark key={a.id} ok={a.nailed} size="xs" />)}
    </span>
  );
}

/** One attempt inside an expanded group: #n, ✓/✗, saved HH:mm, score, landing, environment, note, edit / delete. */
export function AttemptLine({ attempt, index, showLength }: { attempt: UAttempt; index: number; showLength?: boolean }) {
  const { learningSkillById, t } = useApp();
  const { edit, remove } = useAttemptActions();
  const currentPhase = attempt.kind === 'skill'
    ? learningSkillById.get(attempt.targetId)?.status
    : undefined;
  const previousPhase = attempt.kind === 'skill' && attempt.learningStatus && attempt.learningStatus !== currentPhase
    ? attempt.learningStatus
    : undefined;
  return (
    <div className="kh-cv-row flex items-start gap-2 py-2">
      <span className="w-6 flex-none pt-0.5 text-right text-xs font-bold tabular-nums text-muted">#{index}</span>
      <Mark ok={attempt.nailed} className="mt-px" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-0.5 text-[0.8125rem] font-extrabold tabular-nums">{timeOf(attempt.loggedAt)}</span>
          {showLength && attempt.routineType && <span className="kh-tag">{t.routineType[attempt.routineType]}</span>}
          {previousPhase && <span className="kh-tag" data-tone={STATUS_TONE[previousPhase]}>{t.status[previousPhase]}</span>}
          {attempt.execution !== undefined && <span className="kh-tag" data-tone="PB">{fmt(t.log.score, { n: attempt.execution })}</span>}
          {attempt.landing && <span className="kh-tag" data-tone={attempt.landing === 'STUCK' ? 'OK' : attempt.landing === 'FALL' ? 'FAIL' : 'NEUTRAL'}>{t.landing[attempt.landing]}</span>}
          {attempt.environmentTag && <span className="kh-tag" data-tone="SR">{t.env[attempt.environmentTag]}</span>}
        </div>
        {attempt.notes && <p className="mt-1 whitespace-pre-wrap break-words text-[0.8125rem] leading-snug text-muted">{attempt.notes}</p>}
      </div>
      <button type="button" className="kh-mini-btn pressable" onClick={() => edit(attempt)} aria-label={t.common.edit} title={t.common.edit}><Pencil size={15} /></button>
      <button type="button" className="kh-mini-btn pressable" onClick={() => void remove(attempt)} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={15} /></button>
    </div>
  );
}

/** The optional extra details of one attempt. Used by the logging sheet (step 3) and the edit dialog. */
export function AttemptFields({
  attempt,
  onPatch,
  collapsibleDetails = false,
  detailsOpen = true,
  onToggleDetails,
}: {
  attempt: UAttempt;
  onPatch: (patch: AttemptPatch) => void;
  collapsibleDetails?: boolean;
  detailsOpen?: boolean;
  onToggleDetails?: () => void;
}) {
  const { t, mutate } = useApp();
  const remember = (extra: Parameters<typeof rememberLog>[4]) => {
    if (!attempt.targetId) return;
    mutate((state) => rememberLog(state, attempt.apparatus, attempt.kind === 'skill' ? 'SKILL' : 'ROUTINE', attempt.targetId, extra));
  };

  const extraFields = (
    <div className="space-y-4">
      {attempt.scorable && (
        <Field label={t.landing.title}>
          <ChipChoice value={attempt.landing} onChange={(landing) => onPatch({ landing })} label={t.landing.title}
            options={LANDINGS.map((value) => ({ value, label: t.landing[value] }))} />
        </Field>
      )}
      {attempt.kind === 'routine' && (
        <Field label={t.routineType.title}>
          <Segmented value={attempt.routineType ?? 'FULL'} label={t.routineType.title}
            options={ROUTINE_TYPES.map((value) => ({ value, label: t.routineType[value] }))}
            onChange={(routineType) => { onPatch({ routineType }); remember({ routineType }); }} />
        </Field>
      )}
      <Field label={t.env.title}>
        <ChipChoice value={attempt.environmentTag} label={t.env.title} options={ENVIRONMENTS.map((value) => ({ value, label: t.env[value] }))}
          onChange={(environmentTag) => { onPatch({ environmentTag }); remember({ environmentTag: environmentTag ?? null }); }} />
      </Field>
      <Field label={t.log.note}>
        <textarea className="kh-input" rows={2} value={attempt.notes ?? ''} placeholder={t.log.notePlaceholder}
          onChange={(event) => onPatch({ notes: event.target.value || undefined })} />
      </Field>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Execution score stays visible for all scorable attempts (routines, vaults, skills with landing). */}
      {attempt.scorable && (
        <Field label={t.log.execution} hint="1–5">
          <RatingPicker value={attempt.execution} onChange={(execution) => onPatch({ execution })} label={t.log.execution} tone="PB" />
        </Field>
      )}

      {collapsibleDetails ? (
        <div>
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 rounded-xl bg-inset px-3 py-2 text-left text-xs font-extrabold uppercase tracking-[0.04em] text-muted hover:bg-hover"
            aria-expanded={detailsOpen}
            onClick={onToggleDetails}
          >
            <span>{t.log.moreDetails}</span>
            <ChevronDown size={14} className={`text-muted/60 transition-transform duration-200 ${detailsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          <Collapse open={detailsOpen}>
            <div className="pt-3">{extraFields}</div>
          </Collapse>
        </div>
      ) : (
        extraFields
      )}
    </div>
  );
}

/**
 * Chronological history of one routine / vault / skill: grouped by day (most recent first), each day expands
 * to its individual attempts with ✓/✗, timestamps, details and edit / delete. No inline quick-log here.
 */
function HistoryByDay({ attempts, showLength }: { attempts: UAttempt[]; showLength?: boolean }) {
  const { t, lang } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(10);
  const days = useMemo(() => {
    const map = new Map<string, UAttempt[]>();
    for (const a of attempts) {
      let list = map.get(a.date);
      if (!list) {
        list = [];
        map.set(a.date, list);
      }
      list.push(a);
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [attempts]);

  if (!days.length) return <EmptyHint variant="inset">{t.common.noHistory}</EmptyHint>;
  const visibleDays = days.slice(0, visibleCount);
  const remaining = days.length - visibleDays.length;
  return (
    <div className="space-y-1.5">
      {visibleDays.map(([day, list]) => (
        <ExpandRow key={day} className="!bg-inset" open={open === day} onToggle={() => setOpen(open === day ? null : day)}
          header={(
            <>
              <span className="min-w-0 flex-1 truncate text-[0.875rem] font-bold">{formatDay(day, lang)}</span>
              <MarkStrip attempts={list} max={6} />
              <span className="flex-none text-[0.8125rem] font-extrabold tabular-nums">{list.filter((a) => a.nailed).length}/{list.length}</span>
            </>
          )}>
          <div className="kh-divide">
            {list.map((a, index) => <AttemptLine key={a.id} attempt={a} index={index + 1} showLength={showLength} />)}
          </div>
        </ExpandRow>
      ))}
      {remaining > 0 && (
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-size="sm"
          onClick={() => setVisibleCount((count) => count + 15)}
        >
          {fmt(t.common.showMoreLeft, { n: remaining })}
        </button>
      )}
    </div>
  );
}

/** Collapsible wrapper around `HistoryByDay`, collapsed by default. */
export function CollapsibleHistory({ attempts, showLength = false }: { attempts: UAttempt[]; showLength?: boolean }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="flex w-full items-center justify-between gap-2 py-1 text-left"
        aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="flex items-center gap-2">
          <span className="kh-label !mb-0">{t.common.history}</span>
          <span className="kh-tag tabular-nums">{attempts.length}</span>
        </span>
        <ChevronDown size={14} className={`text-muted/60 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <Collapse open={open}>
        <div className="pt-1.5">
          <HistoryByDay attempts={attempts} showLength={showLength} />
        </div>
      </Collapse>
    </div>
  );
}

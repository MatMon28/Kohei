import {
  ArrowLeft,
  ArrowRight,
  Check,
  Crown,
  Flag,
  Maximize2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Trophy,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { useCoachWidgets, useCoachWidgetsClock } from '../../../context/CoachWidgetsContext';
import type { CoachAthlete, FocusChallengeMode } from '../../../types';
import { cn } from '../../../utils/cn';
import {
  ALL_RANKING_RULES,
  defaultRankingRuleForMode,
  evaluateChallengeStandings,
  formatTimedClockMs,
  formatTimedSeconds,
  getChallengeTimedElapsedMs,
} from '../../../utils/focusChallenge';
import { uid } from '../../../utils/ids';
import { fmt } from '../../../utils/search';
import { Field, NumField, Segmented } from '../../common/Controls';
import { FocusNumericKeypad } from '../../focus/FocusNumericKeypad';
import { FocusWidgetHeader } from '../../focus/FocusWidgetHeader';

export function CoachChallengeCard({ groupAthletes }: { groupAthletes: CoachAthlete[] }) {
  const { t, confirm } = useApp();
  const {
    sizes,
    setWidgetSize,
    challenge: ch,
    closeWidget,
    updateChallengeSetup,
    loadChallengeFromGroup,
    startChallenge,
    selectChallengeParticipant,
    logChallengeValue,
    undoLastChallengeAttempt,
    toggleChallengeTimed,
    resetChallengeTimedClock,
    stepChallengeTimedCursor,
    editChallengeTimedSlot,
    endChallenge,
    setChallengeResultsMeta,
    saveChallengeResult,
    rematchChallenge,
    newChallengeSetup,
  } = useCoachWidgets();

  const now = useCoachWidgetsClock();
  const { setup } = ch;
  const size = sizes.challenge ?? 'HALF';
  const [numDraft, setNumDraft] = useState('');
  const [timedKeypadOpen, setTimedKeypadOpen] = useState(false);
  const [timedDraft, setTimedDraft] = useState('');

  const { inSetupOrder, ranked, leaderIds } = evaluateChallengeStandings(
    setup.participants,
    ch.attemptsByParticipant,
    setup.rankingRule,
    setup.mode,
    setup.targetNumber,
  );

  const activeParticipant = setup.participants[ch.activeParticipantIndex] ?? setup.participants[0];
  const formatMetric = (val: number | null) => {
    if (val === null) return '—';
    if (setup.mode === 'TIMED' && setup.rankingRule !== 'FEWEST_ATTEMPTS') return formatTimedSeconds(val);
    return String(val);
  };

  if (size === 'STRIP') {
    const leader = ranked[0];
    return (
      <section data-tone="PB" data-coach-widget="challenge" className="kh-tile flex items-center gap-2 px-2.5 py-1.5">
        <span className="grid size-7 flex-none place-items-center" data-tone-ink>
          <Trophy size={16} />
        </span>
        <button
          type="button"
          onClick={() => setWidgetSize('challenge', 'HALF')}
          className="min-w-0 flex-1 text-left"
        >
          <div className="truncate text-xs font-extrabold uppercase tracking-[0.06em]" data-tone-ink>
            {t.focus.challengeTitle}
          </div>
          <div className="truncate text-[11px] font-bold opacity-75" data-tone-ink>
            {leader && leader.metricValue !== null
              ? `${leader.name}: ${formatMetric(leader.metricValue)}`
              : `${setup.participants.length} ${t.coach.groups.athletes}`}
          </div>
        </button>
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={() => setWidgetSize('challenge', 'HALF')}
          aria-label={t.focus.layoutHalf}
          title={t.focus.layoutHalf}
        >
          <Maximize2 size={13} />
        </button>
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={() => closeWidget('challenge')}
          aria-label={t.common.close}
          title={t.common.close}
        >
          <X size={14} />
        </button>
      </section>
    );
  }

  return (
    <section
      data-tone="PB"
      data-coach-widget="challenge"
      className={size === 'FULL' ? 'kh-tile flex min-h-[55dvh] flex-col overflow-hidden' : 'kh-tile overflow-hidden'}
    >
      <FocusWidgetHeader
        title={t.focus.challengeTitle}
        icon={<Trophy size={16} />}
        size={size}
        onSizeChange={(next) => setWidgetSize('challenge', next)}
        onClose={() => closeWidget('challenge')}
      />

      <div className="flex-1 space-y-3 px-3 pb-3">
          {ch.step === 'SETUP' && (
            <div className="space-y-3">
              {groupAthletes.length > 0 && (
                <button
                  type="button"
                  className="kh-btn pressable w-full"
                  data-size="sm"
                  data-on-tile="true"
                  onClick={() => loadChallengeFromGroup(groupAthletes)}
                >
                  <Users size={14} />
                  <span>{t.coach.widgets.loadFromGroup} ({groupAthletes.length})</span>
                </button>
              )}

              <Field label={t.focus.challengeMode}>
                <Segmented
                  value={setup.mode}
                  onTile
                  label={t.focus.challengeMode}
                  onChange={(mode: FocusChallengeMode) =>
                    updateChallengeSetup((prev) => ({
                      ...prev,
                      mode,
                      rankingRule: defaultRankingRuleForMode(mode),
                    }))
                  }
                  options={[
                    { value: 'FIXED_ATTEMPTS', label: t.focus.modeFixed },
                    { value: 'TARGET_NUMBER', label: t.focus.modeTarget },
                    { value: 'TIMED', label: t.focus.modeTimed },
                  ]}
                />
              </Field>

              {setup.mode === 'FIXED_ATTEMPTS' && (
                <Field label={t.focus.attemptsPerAthlete}>
                  <NumField
                    value={setup.fixedAttemptsCount ?? 3}
                    onChange={(v) =>
                      updateChallengeSetup((prev) => ({ ...prev, fixedAttemptsCount: Math.max(1, Math.round(v ?? 3)) }))
                    }
                    size="sm"
                  />
                </Field>
              )}

              {setup.mode === 'TARGET_NUMBER' && (
                <Field label={t.focus.targetValue}>
                  <NumField
                    value={setup.targetNumber ?? 10}
                    onChange={(v) =>
                      updateChallengeSetup((prev) => ({ ...prev, targetNumber: Math.max(1, Math.round(v ?? 10)) }))
                    }
                    size="sm"
                  />
                </Field>
              )}

              <Field label={t.focus.rankingRule}>
                <div className="flex flex-wrap gap-1">
                  {ALL_RANKING_RULES.map((rule) => (
                    <button
                      key={rule}
                      type="button"
                      className={cn('kh-chip pressable !min-h-7 !px-2 !text-[11px]', setup.rankingRule === rule && 'bg-ink text-on-ink')}
                      onClick={() => updateChallengeSetup((prev) => ({ ...prev, rankingRule: rule }))}
                    >
                      {t.focus.rankingRules[rule]}
                    </button>
                  ))}
                </div>
              </Field>

              <Field label={t.focus.participants}>
                <div className="space-y-1.5">
                  {setup.participants.map((p, idx) => (
                    <div key={p.id} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        className="kh-input !min-h-9 flex-1 !text-xs"
                        value={p.name}
                        onChange={(e) =>
                          updateChallengeSetup((prev) => ({
                            ...prev,
                            participants: prev.participants.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item,
                            ),
                          }))
                        }
                        placeholder={fmt(t.focus.athleteN, { n: idx + 1 })}
                      />
                      {setup.participants.length > 1 && (
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-8"
                          onClick={() =>
                            updateChallengeSetup((prev) => ({
                              ...prev,
                              participants: prev.participants.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label={t.common.remove}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    className="kh-btn pressable w-full"
                    data-size="sm"
                    onClick={() =>
                      updateChallengeSetup((prev) => ({
                        ...prev,
                        participants: [
                          ...prev.participants,
                          { id: uid(), name: fmt(t.focus.athleteN, { n: prev.participants.length + 1 }) },
                        ],
                      }))
                    }
                  >
                    <Plus size={14} /> {t.focus.participants}
                  </button>
                </div>
              </Field>

              <button type="button" className="kh-btn pressable w-full font-extrabold" data-on-tile="true" onClick={startChallenge}>
                <Play size={16} /> {t.focus.startChallenge}
              </button>
            </div>
          )}

          {ch.step === 'LIVE' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  onClick={undoLastChallengeAttempt}
                >
                  <Undo2 size={14} /> {t.common.undo}
                </button>
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  data-variant="solid"
                  onClick={endChallenge}
                >
                  <Flag size={14} /> {t.focus.endChallenge}
                </button>
              </div>

              <div className="space-y-1">
                {inSetupOrder.map((row, idx) => {
                  const isActive = setup.mode === 'TIMED' ? idx === ch.timedCursor : idx === ch.activeParticipantIndex;
                  const isLeader = leaderIds.has(row.participantId);
                  return (
                    <button
                      key={row.participantId}
                      type="button"
                      onClick={() => (setup.mode === 'TIMED' ? undefined : selectChallengeParticipant(idx))}
                      className={cn(
                        'kh-inner flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs',
                        isActive && 'ring-2 ring-tone-border',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 font-extrabold">
                        {isLeader && <Crown size={13} className="flex-none text-tone-accent" />}
                        <span className="truncate">{row.name}</span>
                      </span>
                      <span className="tabular-nums text-muted">
                        {row.attempts.join(', ') || '—'} · <strong className="text-ink">{formatMetric(row.metricValue)}</strong>
                      </span>
                    </button>
                  );
                })}
              </div>

              {setup.mode === 'TIMED' ? (
                <div className="kh-inner space-y-2 p-2.5 text-center">
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <button type="button" className="kh-mini-btn pressable !size-7" onClick={() => stepChallengeTimedCursor(-1)}>
                      <ArrowLeft size={13} />
                    </button>
                    <span>{setup.participants[ch.timedCursor]?.name ?? ''}</span>
                    <button type="button" className="kh-mini-btn pressable !size-7" onClick={() => stepChallengeTimedCursor(1)}>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                  <div data-tone-ink className="text-3xl font-extrabold tabular-nums">
                    {formatTimedClockMs(getChallengeTimedElapsedMs(ch, now))}
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" data-on-tile="true" className="kh-btn pressable flex-1" onClick={toggleChallengeTimed}>
                      {ch.timedStartedAt !== null ? <Pause size={15} /> : <Play size={15} />}
                      {ch.timedStartedAt !== null ? t.focus.stopAndRecord : t.focus.start}
                    </button>
                    <button type="button" className="kh-btn pressable" onClick={resetChallengeTimedClock} aria-label={t.focus.reset}>
                      <RotateCcw size={15} />
                    </button>
                    <button
                      type="button"
                      className="kh-btn pressable"
                      onClick={() => { setTimedDraft(''); setTimedKeypadOpen((v) => !v); }}
                      aria-label={t.common.edit}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                  {timedKeypadOpen && (
                    <FocusNumericKeypad
                      value={timedDraft}
                      onChange={setTimedDraft}
                      allowDecimal
                      onSubmit={() => {
                        const val = parseFloat(timedDraft);
                        if (Number.isFinite(val) && val > 0) {
                          editChallengeTimedSlot(val);
                          setTimedKeypadOpen(false);
                        }
                      }}
                      submitLabel={t.common.save}
                      compact
                      tone="PB"
                    />
                  )}
                </div>
              ) : (
                <div className="kh-inner space-y-2 p-2.5">
                  <div className="text-xs font-extrabold text-muted">
                    {t.focus.turnBadge}: <span className="text-ink">{activeParticipant?.name}</span>
                  </div>
                  <FocusNumericKeypad
                    value={numDraft}
                    onChange={setNumDraft}
                    allowDecimal
                    onSubmit={() => {
                      const val = parseFloat(numDraft);
                      if (Number.isFinite(val)) {
                        logChallengeValue(val);
                        setNumDraft('');
                      }
                    }}
                    submitLabel={t.common.save}
                    compact
                    tone="PB"
                  />
                </div>
              )}
            </div>
          )}

          {ch.step === 'RESULTS' && (
            <div className="space-y-2.5">
              <div className="space-y-1">
                {ranked.map((row) => (
                  <div key={row.participantId} className="kh-inner flex items-center justify-between gap-2 px-2.5 py-2 text-xs">
                    <span className="flex items-center gap-1.5 font-extrabold">
                      <span className="tabular-nums text-muted">#{row.rank}</span>
                      {leaderIds.has(row.participantId) && <Crown size={13} className="text-tone-accent" />}
                      <span>{row.name}</span>
                    </span>
                    <span className="font-extrabold tabular-nums">{formatMetric(row.metricValue)}</span>
                  </div>
                ))}
              </div>
              <input
                type="text"
                className="kh-input !min-h-9 !text-xs"
                value={ch.resultsTitle}
                onChange={(e) => setChallengeResultsMeta({ title: e.target.value })}
                placeholder={t.focus.challengeDefaultTitle}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  className="kh-btn pressable flex-1"
                  data-size="sm"
                  data-on-tile="true"
                  disabled={Boolean(ch.savedLogId)}
                  onClick={saveChallengeResult}
                >
                  {ch.savedLogId ? <Check size={14} /> : <Save size={14} />}
                  <span>{ch.savedLogId ? t.focus.saved : t.common.save}</span>
                </button>
                <button type="button" className="kh-btn pressable" data-size="sm" onClick={rematchChallenge}>
                  <RotateCcw size={14} /> {t.focus.rematch}
                </button>
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  onClick={async () => {
                    if (ch.savedLogId || await confirm({ title: t.focus.newChallenge, message: t.focus.discardResultsMsg, danger: true })) {
                      newChallengeSetup();
                    }
                  }}
                >
                  {t.focus.newChallenge}
                </button>
              </div>
            </div>
          )}
        </div>
    </section>
  );
}

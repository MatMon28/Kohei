import { Check, Crown, Play, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import type { FocusChallengeAthleteResult, FocusChallengeMode, FocusChallengeSetup } from '../../types';
import { cn } from '../../utils/cn';
import { ALL_RANKING_RULES, defaultRankingRuleForMode, formatTimedSeconds } from '../../utils/focusChallenge';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { ChipChoice, Field, Segmented } from '../common/Controls';
import { KeypadNumField } from '../modals/NumericKeypadModal';

export function ChallengeSetupStep({
  setup,
  coexistCompact,
  setupHeaderSlot,
  updateChallengeSetup,
  onStart,
}: {
  setup: FocusChallengeSetup;
  coexistCompact: boolean;
  setupHeaderSlot?: ReactNode;
  updateChallengeSetup: (updater: (prev: FocusChallengeSetup) => FocusChallengeSetup) => void;
  onStart: () => void;
}): ReactElement {
  const { t } = useApp();

  return (
    <div className={cn('kh-inner flex min-h-0 flex-1 flex-col gap-3 p-3', coexistCompact && 'flex-none')}>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
        {setupHeaderSlot}

        <Field label={t.focus.challengeMode}>
          <Segmented
            value={setup.mode}
            label={t.focus.challengeMode}
            onChange={(nextMode: FocusChallengeMode) =>
              updateChallengeSetup((prev) => ({
                ...prev,
                mode: nextMode,
                rankingRule: defaultRankingRuleForMode(nextMode),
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
            <KeypadNumField
              label={t.focus.attemptsPerAthlete}
              value={setup.fixedAttemptsCount ?? 5}
              onChange={(v) =>
                updateChallengeSetup((prev) => ({
                  ...prev,
                  fixedAttemptsCount: Math.max(1, Math.round(v ?? 1)),
                }))
              }
              min={1}
              max={999}
              allowEmpty={false}
              tone="PB"
              size="sm"
            />
          </Field>
        )}

        {setup.mode === 'TARGET_NUMBER' && (
          <Field label={t.focus.targetValue}>
            <KeypadNumField
              label={t.focus.targetValue}
              value={setup.targetNumber ?? 50}
              onChange={(v) =>
                updateChallengeSetup((prev) => ({
                  ...prev,
                  targetNumber: Math.max(1, v ?? 1),
                }))
              }
              min={1}
              max={9999}
              allowEmpty={false}
              tone="PB"
              size="sm"
            />
          </Field>
        )}

        <Field label={t.focus.turnOrder}>
          <Segmented
            value={setup.orderMode}
            label={t.focus.turnOrder}
            onChange={(orderMode) => updateChallengeSetup((prev) => ({ ...prev, orderMode }))}
            options={[
              { value: 'TURN_BASED', label: t.focus.orderTurnBased },
              { value: 'FREE', label: t.focus.orderFree },
            ]}
          />
        </Field>

        <Field label={t.focus.rankingRule}>
          <ChipChoice
            allowDeselect={false}
            compact
            tone="PB"
            label={t.focus.rankingRule}
            value={setup.rankingRule}
            options={ALL_RANKING_RULES.map((rule) => ({ value: rule, label: t.focus.rankingRules[rule] }))}
            onChange={(next) => {
              if (next) updateChallengeSetup((prev) => ({ ...prev, rankingRule: next }));
            }}
          />
        </Field>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="kh-label !mb-0">{t.focus.participants}</span>
            <button
              type="button"
              className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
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
              <Plus size={12} /> {t.common.add}
            </button>
          </div>
          <div className="space-y-1.5">
            {setup.participants.map((p, idx) => (
              <div key={p.id} className="flex items-center gap-1.5">
                <input
                  type="text"
                  className="kh-input !min-h-9 flex-1 !text-sm"
                  value={p.name}
                  onChange={(e) =>
                    updateChallengeSetup((prev) => ({
                      ...prev,
                      participants: prev.participants.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item,
                      ),
                    }))
                  }
                  aria-label={`${t.focus.participants} ${idx + 1}`}
                />
                {setup.participants.length > 1 && (
                  <button
                    type="button"
                    className="kh-mini-btn pressable !size-9"
                    onClick={() =>
                      updateChallengeSetup((prev) => ({
                        ...prev,
                        participants: prev.participants.filter((_, i) => i !== idx),
                      }))
                    }
                    aria-label={t.common.remove}
                    title={t.common.remove}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        data-variant="solid"
        onClick={onStart}
        className="kh-btn pressable w-full flex-none"
        data-size="lg"
      >
        <Play size={17} /> {t.focus.startChallenge}
      </button>
    </div>
  );
}

export function ChallengeResultsStep({
  setup,
  ranked,
  resultsTitle,
  resultsNote,
  savedLogId,
  formatMetric,
  setChallengeResultsMeta,
  onSave,
  onRematch,
  onNewSetup,
}: {
  setup: FocusChallengeSetup;
  ranked: FocusChallengeAthleteResult[];
  resultsTitle: string;
  resultsNote: string;
  savedLogId: string | null;
  formatMetric: (val: number | null) => string;
  setChallengeResultsMeta: (meta: { title?: string; note?: string }) => void;
  onSave: () => void;
  onRematch: () => void;
  onNewSetup: () => void;
}): ReactElement {
  const { t } = useApp();
  const isSaved = Boolean(savedLogId);

  return (
    <div className="flex flex-1 min-h-0 flex-col gap-3">
      <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-0.5">
        {ranked.map((row) => (
          <div key={row.participantId} className="kh-inner flex items-center gap-2.5 px-3 py-2.5">
            <span
              data-tone={row.rank === 1 && row.metricValue !== null ? 'PB' : undefined}
              className="kh-tag flex-none font-extrabold tabular-nums"
            >
              #{row.rank}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {row.rank === 1 && row.metricValue !== null && (
                  <Crown size={14} className="flex-none text-tone-accent" aria-label={t.focus.leaderBadge} />
                )}
                <span className="truncate text-sm font-extrabold">{row.name}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {row.attempts.map((val, i) => (
                  <span key={i} className="kh-tag tabular-nums">
                    {setup.mode === 'TIMED' ? formatTimedSeconds(val) : val}
                  </span>
                ))}
              </div>
            </div>
            <div className="text-base font-extrabold tabular-nums">{formatMetric(row.metricValue)}</div>
          </div>
        ))}
      </div>

      <div className="kh-inner space-y-2 p-2.5">
        <input
          type="text"
          className="kh-input !min-h-9 !text-sm"
          value={resultsTitle}
          onChange={(e) => setChallengeResultsMeta({ title: e.target.value })}
          placeholder={t.focus.challengeTitlePlaceholder}
          aria-label={t.focus.challengeTitlePlaceholder}
          disabled={isSaved}
        />
        <input
          type="text"
          className="kh-input !min-h-9 !text-sm"
          value={resultsNote}
          onChange={(e) => setChallengeResultsMeta({ note: e.target.value })}
          placeholder={t.focus.counterNotePlaceholder}
          aria-label={t.focus.counterNotePlaceholder}
          disabled={isSaved}
        />
        <button
          type="button"
          data-variant="tone"
          data-tone={savedLogId ? 'OK' : 'PB'}
          disabled={isSaved}
          onClick={onSave}
          className="kh-btn pressable w-full"
        >
          {savedLogId ? <Check size={16} /> : <Save size={16} />}
          {savedLogId ? t.focus.savedToHistory : t.common.save}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="kh-btn pressable" onClick={onRematch}>
          <RotateCcw size={15} /> {t.focus.rematch}
        </button>
        <button type="button" className="kh-btn pressable" onClick={onNewSetup}>
          <Plus size={15} /> {t.focus.newChallenge}
        </button>
      </div>
    </div>
  );
}

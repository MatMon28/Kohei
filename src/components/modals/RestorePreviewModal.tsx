import { AlertTriangle, CheckCircle2, Info, Layers, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAppState } from '../../context/AppContext';
import { loadStateForProfile } from '../../storage/repository';
import type { AppState } from '../../types';
import {
  detectBackupConflicts,
  formatProfileSummary,
  mergeConflictSummaries,
  summarizeBackup,
  type BackupAccountScope,
  type KoheiBackupEnvelope,
} from '../../utils/backup';
import { cn } from '../../utils/cn';
import { formatDateTime } from '../../utils/dates';
import { fmt } from '../../utils/search';
import { Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';

export type RestoreMode = 'REPLACE' | 'MERGE';
export type MergePriority = 'device' | 'backup';

interface RestorePreviewModalProps {
  envelope: KoheiBackupEnvelope;
  droppedRecords?: number;
  onApply: (mode: RestoreMode, priority: MergePriority, scope: BackupAccountScope) => void;
  onClose: () => void;
}

export function RestorePreviewModal({ envelope, droppedRecords = 0, onApply, onClose }: RestorePreviewModalProps) {
  const { state, isCoach, profiles, t, lang } = useAppState();
  const [mode, setMode] = useState<RestoreMode>('REPLACE');
  const [priority, setPriority] = useState<MergePriority | null>(null);

  const otherProfile = profiles.find((p) => p.id !== state.profile?.id);
  const [loadedOther, setLoadedOther] = useState<{ profileId: string; state: AppState | null } | null>(null);

  useEffect(() => {
    if (!otherProfile) return;
    let active = true;
    void loadStateForProfile(otherProfile.id).then((loaded) => {
      if (active) setLoadedOther({ profileId: otherProfile.id, state: loaded });
    });
    return () => { active = false; };
  }, [otherProfile]);

  const otherState = otherProfile && loadedOther?.profileId === otherProfile.id ? loadedOther.state : null;
  const otherLoading = Boolean(otherProfile && loadedOther?.profileId !== otherProfile.id);

  const summary = useMemo(() => summarizeBackup(envelope), [envelope]);
  const hasBoth = summary.hasGymnast && summary.hasCoach;
  const [scope, setScope] = useState<BackupAccountScope>(() =>
    hasBoth ? 'BOTH' : summary.hasCoach ? 'COACH' : 'GYMNAST',
  );

  const localGymnast = !isCoach ? state : (otherProfile?.role !== 'COACH' ? otherState : null);
  const localCoach = isCoach ? state : (otherProfile?.role === 'COACH' ? otherState : null);
  const incomingGymnast = envelope.accounts?.gymnast ?? (envelope.state.profile?.role !== 'COACH' ? envelope.state : undefined);
  const incomingCoach = envelope.accounts?.coach ?? (envelope.state.profile?.role === 'COACH' ? envelope.state : undefined);

  const conflicts = useMemo(() => {
    const parts = [];
    if ((scope === 'GYMNAST' || scope === 'BOTH') && localGymnast && incomingGymnast) {
      parts.push(detectBackupConflicts(localGymnast, incomingGymnast));
    }
    if ((scope === 'COACH' || scope === 'BOTH') && localCoach && incomingCoach) {
      parts.push(detectBackupConflicts(localCoach, incomingCoach));
    }
    return mergeConflictSummaries(parts);
  }, [scope, localGymnast, localCoach, incomingGymnast, incomingCoach]);

  const exportedFormatted = useMemo(
    () => formatDateTime(summary.exportedAt, lang) ?? summary.exportedAt,
    [summary.exportedAt, lang],
  );

  const disciplineMismatch = Boolean(
    mode === 'MERGE' &&
    (scope === 'GYMNAST' || scope === 'BOTH') &&
    localGymnast?.profile?.discipline &&
    incomingGymnast?.profile?.discipline &&
    localGymnast.profile.discipline !== incomingGymnast.profile.discipline,
  );
  const needsOtherForScope = Boolean(
    otherProfile &&
    (scope === 'BOTH' ||
      (scope === 'GYMNAST' && otherProfile.role !== 'COACH') ||
      (scope === 'COACH' && otherProfile.role === 'COACH')),
  );
  const needsConflictChoice = mode === 'MERGE' && conflicts.hasConflicts;
  const canApply = (!needsOtherForScope || !otherLoading) && (!needsConflictChoice || priority !== null);

  const showGymnastCounts = (scope === 'GYMNAST' || scope === 'BOTH') && summary.hasGymnast;
  const showCoachCounts = (scope === 'COACH' || scope === 'BOTH') && summary.hasCoach && summary.coachCounts;
  const coachTrackCount = envelope.accounts?.coach?.coachMusicTracks.length
    ?? (envelope.state.profile?.role === 'COACH' ? envelope.state.coachMusicTracks.length : 0);
  const showMusicMetadataNotice = (scope === 'COACH' || scope === 'BOTH') && coachTrackCount > 0;

  const gymnastCountRows: Array<[string, number]> = [
    [t.backup.counts.routines, summary.counts.routines],
    [t.backup.counts.skills, summary.counts.skills],
    [t.backup.counts.attempts, summary.counts.attempts],
    [t.backup.counts.prepLogs, summary.counts.prepLogs],
    [t.backup.counts.plans, summary.counts.plans],
    [t.backup.counts.competitions, summary.counts.competitions],
  ];

  const coachCountRows: Array<[string, number]> = summary.coachCounts
    ? [
        [t.coach.nav.groups, summary.coachCounts.groups],
        [t.coach.groups.athletes, summary.coachCounts.athletes],
        [t.coach.nav.schedule, summary.coachCounts.schedules],
        [t.coach.groups.injuries, summary.coachCounts.injuries],
        [t.coach.nav.prep, summary.coachCounts.prepPlans],
        [t.coach.training.notesTitle, summary.coachCounts.notes],
      ]
    : [];

  return (
    <Modal
      title={t.backup.restoreTitle}
      eyebrow={`v${envelope.version}`}
      onClose={onClose}
      footer={(
        <div className="flex gap-2">
          <button type="button" className="kh-btn pressable flex-1" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            disabled={!canApply}
            className="kh-btn pressable flex-1"
            data-variant="tone"
            data-tone="SR"
            onClick={() => onApply(mode, priority ?? 'device', scope)}
          >
            {t.backup.applyRestore}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        {hasBoth && (
          <div className="space-y-1.5">
            <span className="kh-label">{t.backup.accountScope}</span>
            <Segmented
              value={scope}
              label={t.backup.accountScope}
              onChange={setScope}
              options={[
                { value: 'BOTH', label: t.backup.scopeBoth },
                { value: 'GYMNAST', label: t.onboarding.roleGymnast },
                { value: 'COACH', label: t.onboarding.roleCoach },
              ]}
            />
          </div>
        )}

        <div className="kh-inner space-y-2.5 p-3">
          {showGymnastCounts && summary.gymnastProfile && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-muted">{t.backup.athlete}</span>
              <span className="font-extrabold text-ink truncate">
                {formatProfileSummary(summary.gymnastProfile, t, { includeName: true })}
              </span>
            </div>
          )}
          {showCoachCounts && summary.coachProfile && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-muted">{t.onboarding.roleCoach}</span>
              <span className="font-extrabold text-ink truncate">
                {formatProfileSummary(summary.coachProfile, t, { includeName: true })}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-muted">{t.backup.exportedOn}</span>
            <span className="font-extrabold tabular-nums text-ink">{exportedFormatted}</span>
          </div>

          {showGymnastCounts && (
            <dl className="grid grid-cols-3 gap-1.5 pt-1 text-center">
              {gymnastCountRows.map(([label, count]) => (
                <div key={label} className="rounded-xl bg-inset px-2 py-2">
                  <dt className="truncate text-[0.625rem] font-extrabold uppercase tracking-[0.05em] text-muted">{label}</dt>
                  <dd className="text-sm font-extrabold tabular-nums text-ink">{count}</dd>
                </div>
              ))}
            </dl>
          )}

          {showCoachCounts && (
            <dl className="grid grid-cols-3 gap-1.5 pt-1 text-center">
              {coachCountRows.map(([label, count]) => (
                <div key={`c-${label}`} className="rounded-xl bg-inset px-2 py-2">
                  <dt className="truncate text-[0.625rem] font-extrabold uppercase tracking-[0.05em] text-muted">{label}</dt>
                  <dd className="text-sm font-extrabold tabular-nums text-ink">{count}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {droppedRecords > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-tone-border bg-tone-soft px-3 py-2.5 text-xs font-bold text-tone-accent" data-tone="PB" role="alert">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span>{fmt(t.backup.droppedRecordsWarning, { n: droppedRecords })}</span>
          </div>
        )}

        {showMusicMetadataNotice && (
          <div className="flex items-start gap-2 rounded-xl border border-line bg-inset px-3 py-2.5 text-xs font-medium leading-snug text-muted">
            <Info size={14} className="mt-0.5 shrink-0" />
            <span>{t.backup.musicMetadataOnlyNotice}</span>
          </div>
        )}

        <div className="space-y-2">
          <span className="kh-label">{t.backup.restoreMode}</span>
          <Segmented
            value={mode}
            label={t.backup.restoreMode}
            options={[
              {
                value: 'REPLACE',
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw size={13} />
                    <span>{t.backup.modeReplace}</span>
                  </span>
                ),
              },
              {
                value: 'MERGE',
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Layers size={13} />
                    <span>{t.backup.modeMerge}</span>
                  </span>
                ),
              },
            ]}
            onChange={(next) => {
              setMode(next);
              if (next === 'REPLACE') setPriority(null);
            }}
          />
          <p className="text-xs font-medium leading-relaxed text-muted">
            {mode === 'REPLACE' ? t.backup.modeReplaceDesc : t.backup.modeMergeDesc}
          </p>
        </div>

        {disciplineMismatch && (
          <div className="flex items-start gap-2 rounded-xl border border-tone-border bg-tone-soft px-3 py-2.5 text-xs font-bold text-tone-accent" data-tone="PB" role="alert">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span>{t.backup.disciplineMismatch}</span>
          </div>
        )}

        {mode === 'MERGE' && (
          <div className="space-y-2">
            {conflicts.hasConflicts ? (
              <div className="space-y-2 rounded-2xl border border-tone-border bg-tone-soft p-3" data-tone="PB">
                <div className="flex items-center gap-2 text-xs font-extrabold text-tone-accent">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span>{fmt(t.backup.conflictsTitle, { n: conflicts.totalConflicts })}</span>
                </div>
                <p className="text-xs font-medium leading-snug text-muted">{t.backup.conflictsHint}</p>
                <div className="space-y-1.5 pt-1" role="radiogroup" aria-label={t.backup.conflictsHint}>
                  {(
                    [
                      ['device', t.backup.keepDevice, t.backup.keepDeviceDesc],
                      ['backup', t.backup.preferBackup, t.backup.preferBackupDesc],
                    ] as Array<[MergePriority, string, string]>
                  ).map(([opt, title, desc]) => {
                    const selected = priority === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setPriority(opt)}
                        className={cn(
                          'pressable w-full rounded-xl border p-2.5 text-left transition-colors',
                          selected
                            ? 'border-ink bg-card'
                            : 'border-line bg-inset hover:bg-hover',
                        )}
                      >
                        <span className="block text-xs font-extrabold text-ink">{title}</span>
                        <span className="mt-0.5 block text-[11px] font-medium text-muted">{desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-2xl border border-ok-border bg-ok p-3 text-xs font-bold text-ok-ink">
                <CheckCircle2 size={15} className="shrink-0" />
                <span>{t.backup.noConflicts}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

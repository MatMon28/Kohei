import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileDown,
  Share2,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { useApp } from '../../../context/AppContext';
import { ALL_APPARATUS } from '../../../data/apparatus';
import { prepCategoryName } from '../../../data/prepCategories';
import type {
  Apparatus,
  CoachPlannedBlock,
  PrepCategory,
  SharedPlanScope,
} from '../../../types';
import { cn } from '../../../utils/cn';
import { isGroupArchived } from '../../../utils/coachGroups';
import {
  buildCoachSharedPlanBundle,
  buildSharePlanLink,
  encodeSharedPlanToken,
  isShareLinkTooLarge,
  serializeSharedPlanJson,
  sharedPlanFilename,
} from '../../../utils/coachPlanShare';
import { resolveEffectiveGroupDay } from '../../../utils/coachSchedule';
import { formatDay, shiftDay, weekdayKeyOf } from '../../../utils/dates';
import {
  canShareFile,
  saveLocalFile,
  shareLinkText,
  shareLocalFile,
  withSize,
  type ExportResult,
} from '../../../utils/fileExport';
import { weekDaysOf } from '../../../utils/planning';
import { fmt } from '../../../utils/search';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { Segmented } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { PrepIcon } from '../../common/PrepIcon';
import { SaveOrShareModal } from '../../modals/SaveOrShareModal';

export interface CoachSharePlanModalProps {
  initialGroupId?: string;
  initialWeekStart: string;
  initialDate?: string;
  initialScope?: SharedPlanScope;
  dockId?: string;
  onClose: () => void;
}

interface PendingPlanFile {
  blob: Blob;
  filename: string;
}

interface DaySummary {
  date: string;
  weekday: ReturnType<typeof weekdayKeyOf>;
  blockCount: number;
  hasBlocks: boolean;
  apparatus: Apparatus[];
  prepCategories: PrepCategory[];
}

const APPARATUS_SET = new Set<string>(ALL_APPARATUS);

function collectActivitiesFromBlocks(
  blocks: CoachPlannedBlock[],
  prepCatMap: Map<string, PrepCategory>,
  apparatusSet: Set<Apparatus>,
  prepCatSet: Map<string, PrepCategory>,
): void {
  const record = (kind: 'APPARATUS' | 'PREP', activity: string) => {
    if (kind === 'APPARATUS') {
      if (APPARATUS_SET.has(activity)) {
        apparatusSet.add(activity as Apparatus);
      }
      return;
    }
    const cat = prepCatMap.get(activity);
    if (cat) {
      prepCatSet.set(cat.id, cat);
    }
  };

  for (const block of blocks) {
    const laneValues = block.bySubgroup
      ? Object.values(block.bySubgroup).filter((lane) => lane !== undefined)
      : [];
    if (laneValues.length > 0) {
      for (const lane of laneValues) {
        record(lane.kind, lane.activity);
      }
    } else {
      record(block.kind, block.activity);
    }
  }
}

export function CoachSharePlanModal({
  initialGroupId,
  initialWeekStart,
  initialDate,
  initialScope,
  dockId,
  onClose,
}: CoachSharePlanModalProps): ReactElement {
  const { state, apparatusName, lang, t } = useApp();

  const visibleGroups = useMemo(() => {
    const nonArchived = state.coachGroups.filter(
      (g) => !isGroupArchived(g) || g.id === initialGroupId,
    );
    const filtered = nonArchived.filter((g) => !g.isTemporary || g.id === initialGroupId);
    return filtered.length > 0 ? filtered : nonArchived;
  }, [state.coachGroups, initialGroupId]);

  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => {
    if (initialGroupId && state.coachGroups.some((g) => g.id === initialGroupId)) {
      return initialGroupId;
    }
    return visibleGroups[0]?.id ?? '';
  });
  const [scope, setScope] = useState<SharedPlanScope>(
    () => initialScope ?? (initialDate ? 'DAY' : 'WEEK'),
  );
  const [weekStart, setWeekStart] = useState<string>(initialWeekStart);
  const [pickedSingle, setPickedSingle] = useState<{ key: string; date: string } | null>(null);
  const [pickedMulti, setPickedMulti] = useState<{ key: string; dates: string[] } | null>(null);

  const [encoded, setEncoded] = useState<{ key: string; link: string } | null>(null);
  const [encodeError, setEncodeError] = useState<{ key: string; message: string } | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [pendingFile, setPendingFile] = useState<PendingPlanFile | null>(null);

  const activeGroup = useMemo(
    () => visibleGroups.find((g) => g.id === selectedGroupId) ?? visibleGroups[0] ?? null,
    [visibleGroups, selectedGroupId],
  );

  const weekDates = useMemo(() => weekDaysOf(weekStart), [weekStart]);

  const prepCatMap = useMemo(
    () => new Map(state.prepCategories.map((c) => [c.id, c])),
    [state.prepCategories],
  );

  const daySummaries = useMemo<DaySummary[]>(() => {
    if (!activeGroup) return [];
    return weekDates.map((date) => {
      const resolved = resolveEffectiveGroupDay(state, activeGroup, date);
      const blocks = resolved.isRest
        ? []
        : resolved.sessions.flatMap((session) => session.blocks);
      const apparatusSet = new Set<Apparatus>();
      const prepCatSet = new Map<string, PrepCategory>();
      collectActivitiesFromBlocks(blocks, prepCatMap, apparatusSet, prepCatSet);
      return {
        date,
        weekday: weekdayKeyOf(date),
        blockCount: blocks.length,
        hasBlocks: blocks.length > 0,
        apparatus: Array.from(apparatusSet),
        prepCategories: Array.from(prepCatSet.values()),
      };
    });
  }, [state, activeGroup, weekDates, prepCatMap]);

  const activeWeekDates = useMemo(
    () => daySummaries.filter((d) => d.hasBlocks).map((d) => d.date),
    [daySummaries],
  );

  const selectionKey = `${activeGroup?.id ?? ''}:${weekStart}`;
  const initialDateInWeek = Boolean(initialDate && weekDates.includes(initialDate));

  const effectiveSingleDate = useMemo(() => {
    if (pickedSingle?.key === selectionKey && weekDates.includes(pickedSingle.date)) {
      return pickedSingle.date;
    }
    if (initialDate && initialDateInWeek) {
      return initialDate;
    }
    return activeWeekDates[0] ?? weekDates[0] ?? '';
  }, [pickedSingle, selectionKey, weekDates, initialDate, initialDateInWeek, activeWeekDates]);

  const effectiveMultiDates = useMemo(() => {
    if (pickedMulti?.key === selectionKey) {
      return weekDates.filter((d) => pickedMulti.dates.includes(d));
    }
    if (initialDate && initialDateInWeek) {
      return [initialDate];
    }
    return activeWeekDates;
  }, [pickedMulti, selectionKey, weekDates, initialDate, initialDateInWeek, activeWeekDates]);

  const selectedDates = useMemo(() => {
    if (scope === 'WEEK') return weekDates;
    if (scope === 'DAY') return effectiveSingleDate ? [effectiveSingleDate] : [];
    return effectiveMultiDates;
  }, [scope, weekDates, effectiveSingleDate, effectiveMultiDates]);

  const previewStats = useMemo(() => {
    const selectedSet = new Set(selectedDates);
    const chosen = daySummaries.filter((d) => selectedSet.has(d.date));
    const totalRotations = chosen.reduce((sum, d) => sum + d.blockCount, 0);
    const activeDaysCount = chosen.filter((d) => d.hasBlocks).length;
    const apparatusSet = new Set<Apparatus>();
    const prepCatSet = new Map<string, PrepCategory>();
    for (const day of chosen) {
      for (const ap of day.apparatus) apparatusSet.add(ap);
      for (const cat of day.prepCategories) prepCatSet.set(cat.id, cat);
    }
    return {
      selectedDaysCount: chosen.length,
      activeDaysCount,
      totalRotations,
      apparatus: Array.from(apparatusSet),
      prepCategories: Array.from(prepCatSet.values()),
    };
  }, [daySummaries, selectedDates]);

  const bundleKey = activeGroup && previewStats.totalRotations > 0
    ? `${activeGroup.id}|${scope}|${weekStart}|${selectedDates.join(',')}|${previewStats.totalRotations}|${activeGroup.updatedAt}`
    : '';

  const bundle = useMemo(() => {
    if (!activeGroup || previewStats.totalRotations === 0 || selectedDates.length === 0) {
      return null;
    }
    return buildCoachSharedPlanBundle(state, activeGroup, {
      scope,
      weekStart,
      dates: selectedDates,
    });
  }, [state, activeGroup, scope, weekStart, selectedDates, previewStats.totalRotations]);

  useEffect(() => {
    if (!bundle || !bundleKey) return;
    let cancelled = false;
    encodeSharedPlanToken(bundle)
      .then((token) => {
        if (!cancelled) {
          setEncoded({ key: bundleKey, link: buildSharePlanLink(token) });
          setEncodeError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEncodeError({ key: bundleKey, message: t.coach.share.exportError });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [bundle, bundleKey, t.coach.share.exportError]);

  const currentLink = bundle && encoded?.key === bundleKey ? encoded.link : null;
  const currentEncodeError = bundle && encodeError?.key === bundleKey ? encodeError.message : null;
  const isEncoding = Boolean(bundle) && currentLink === null && currentEncodeError === null;
  const tooLarge = currentLink !== null && isShareLinkTooLarge(currentLink);

  const toggleMultiDate = (date: string) => {
    const next = effectiveMultiDates.includes(date)
      ? effectiveMultiDates.filter((d) => d !== date)
      : [...effectiveMultiDates, date];
    setPickedMulti({ key: selectionKey, dates: next });
  };

  const runFileAction = async (action: () => Promise<ExportResult>): Promise<void> => {
    setNotice(null);
    try {
      const result = await action();
      if (result.cancelled || typeof result.bytes !== 'number') return;
      setNotice({ text: withSize(t.coach.share.fileSharedNotice, result.bytes), error: false });
    } catch {
      setNotice({ text: t.coach.share.exportError, error: true });
    }
  };

  const handleExportFile = () => {
    if (!bundle) return;
    try {
      const json = serializeSharedPlanJson(bundle);
      const blob = new Blob([json], { type: 'application/json' });
      const filename = sharedPlanFilename(bundle);
      if (canShareFile(blob, filename)) {
        setPendingFile({ blob, filename });
      } else {
        void runFileAction(() => saveLocalFile(blob, filename));
      }
    } catch {
      setNotice({ text: t.coach.share.exportError, error: true });
    }
  };

  const savePending = () => {
    if (!pendingFile) return;
    const { blob, filename } = pendingFile;
    setPendingFile(null);
    void runFileAction(() => saveLocalFile(blob, filename));
  };

  const sharePending = () => {
    if (!pendingFile) return;
    const { blob, filename } = pendingFile;
    setPendingFile(null);
    void runFileAction(() => shareLocalFile(blob, filename, activeGroup?.name ?? t.coach.share.exportTitle));
  };

  const handleShareLink = async () => {
    if (!currentLink || !activeGroup) return;
    setNotice(null);
    try {
      const result = await shareLinkText(currentLink, activeGroup.name);
      if (result.copied) {
        setNotice({ text: t.coach.share.copiedNotice, error: false });
      }
    } catch {
      setNotice({ text: t.coach.share.exportError, error: true });
    }
  };

  const handleCopyLink = async () => {
    if (!currentLink) return;
    setNotice(null);
    try {
      await navigator.clipboard.writeText(currentLink);
      setNotice({ text: t.coach.share.copiedNotice, error: false });
    } catch {
      setNotice({ text: t.coach.share.exportError, error: true });
    }
  };

  const activeTone = activeGroup?.tone;
  const weekRangeLabel =
    weekDates.length === 7
      ? `${formatDay(weekDates[0], lang, 'short')} – ${formatDay(weekDates[6], lang, 'short')}`
      : '';

  const daysSummaryLabel =
    previewStats.activeDaysCount === 1
      ? t.plan.singleDayLabel
      : fmt(t.plan.daysCount, { n: previewStats.activeDaysCount });

  const renderFooter = () => {
    if (tooLarge && bundle) {
      return (
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-variant="tone"
          data-tone={activeTone}
          data-size="lg"
          onClick={handleExportFile}
        >
          <FileDown size={16} />
          <span>{t.coach.share.shareFileBtn}</span>
        </button>
      );
    }

    if (currentLink && !tooLarge) {
      return (
        <div className="flex w-full gap-2">
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-variant="tone"
            data-tone={activeTone}
            data-size="lg"
            onClick={() => void handleShareLink()}
          >
            <Share2 size={16} />
            <span>{t.coach.share.shareLinkBtn}</span>
          </button>
          <button
            type="button"
            className="kh-btn pressable border border-line"
            data-size="lg"
            onClick={() => void handleCopyLink()}
          >
            <Copy size={15} />
            <span>{t.coach.share.copyLinkBtn}</span>
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        disabled
        className="kh-btn pressable w-full"
        data-variant="tone"
        data-tone={activeTone}
        data-size="lg"
      >
        <Share2 size={16} />
        <span>{t.coach.share.shareLinkBtn}</span>
      </button>
    );
  };

  return (
    <>
      <Modal
        title={t.coach.share.exportTitle}
        eyebrow={activeGroup?.name}
        dockId={dockId}
        wide
        fitContent
        onClose={onClose}
        footer={renderFooter()}
      >
        <div className="space-y-4">
          {visibleGroups.length > 1 && (
            <div className="space-y-2">
              <span className="kh-label">{t.coach.share.groupLabel}</span>
              <div role="group" aria-label={t.coach.share.groupLabel} className="flex flex-wrap gap-1.5">
                {visibleGroups.map((group) => (
                  <button
                    key={group.id}
                    type="button"
                    className="kh-chip pressable"
                    data-tone={group.tone}
                    aria-pressed={activeGroup?.id === group.id}
                    onClick={() => setSelectedGroupId(group.id)}
                  >
                    {group.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <span className="kh-label">{t.coach.share.periodLabel}</span>
            <Segmented
              value={scope}
              label={t.coach.share.periodLabel}
              uniform
              options={[
                { value: 'DAY', label: t.coach.share.scopeDay },
                { value: 'MULTI_DAY', label: t.coach.share.scopeMulti },
                { value: 'WEEK', label: t.coach.share.scopeWeek },
              ]}
              onChange={setScope}
            />
          </div>

          <div className="space-y-2">
            <div className="kh-inner flex items-center justify-between gap-2 rounded-xl px-2 py-1.5">
              <button
                type="button"
                className="kh-mini-btn pressable"
                aria-label={t.plan.prevWeek}
                title={t.plan.prevWeek}
                onClick={() => setWeekStart((prev) => shiftDay(prev, -7))}
              >
                <ChevronLeft size={16} />
              </button>
              <span className="truncate text-xs font-extrabold tabular-nums text-ink">
                {weekRangeLabel}
              </span>
              <button
                type="button"
                className="kh-mini-btn pressable"
                aria-label={t.plan.nextWeek}
                title={t.plan.nextWeek}
                onClick={() => setWeekStart((prev) => shiftDay(prev, 7))}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {daySummaries.length > 0 && (
              <div className="space-y-1.5">
                {scope !== 'WEEK' && (
                  <span className="kh-label">{t.coach.share.pickDaysLabel}</span>
                )}
                <div
                  role="group"
                  aria-label={t.coach.share.pickDaysLabel}
                  className="grid grid-cols-7 gap-1"
                >
                  {daySummaries.map((day) => {
                    const isSelected =
                      scope === 'WEEK'
                        ? day.hasBlocks
                        : scope === 'DAY'
                          ? effectiveSingleDate === day.date
                          : effectiveMultiDates.includes(day.date);

                    return (
                      <button
                        key={day.date}
                        type="button"
                        disabled={scope === 'WEEK'}
                        className={cn(
                          'kh-chip pressable !min-w-0 !flex-col !gap-0.5 !px-1 !py-1.5 text-center',
                          !day.hasBlocks && !isSelected && 'opacity-55',
                        )}
                        data-tone={isSelected ? activeTone : undefined}
                        aria-pressed={isSelected}
                        onClick={() => {
                          if (scope === 'DAY') {
                            setPickedSingle({ key: selectionKey, date: day.date });
                          } else if (scope === 'MULTI_DAY') {
                            toggleMultiDate(day.date);
                          }
                        }}
                      >
                        <span className="text-[10px] font-bold leading-none">
                          {t.plan.weekdaysShort[day.weekday]}
                        </span>
                        <span className="text-[11px] font-extrabold leading-none tabular-nums">
                          {day.date.slice(8, 10)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="kh-inner space-y-2 rounded-xl p-3">
            {previewStats.totalRotations > 0 ? (
              <>
                <div className="text-xs font-extrabold text-ink tabular-nums">
                  {daysSummaryLabel} · {previewStats.totalRotations} {t.coach.training.blocksCount}
                </div>
                {(previewStats.apparatus.length > 0 || previewStats.prepCategories.length > 0) && (
                  <div className="flex flex-wrap gap-1.5">
                    {previewStats.apparatus.map((ap) => (
                      <span
                        key={`ap:${ap}`}
                        className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                        data-tone={ap}
                        data-tone-ink
                        aria-label={apparatusName(ap)}
                        title={apparatusName(ap)}
                      >
                        <ApparatusIcon apparatus={ap} size={13} />
                      </span>
                    ))}
                    {previewStats.prepCategories.map((cat) => (
                      <span
                        key={`prep:${cat.id}`}
                        className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                        data-tone={cat.tone}
                        data-tone-ink
                        aria-label={prepCategoryName(cat, lang)}
                        title={prepCategoryName(cat, lang)}
                      >
                        <PrepIcon id={cat.icon} size={13} />
                      </span>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs font-bold text-muted">
                {t.coach.share.noDaysSelected}
              </div>
            )}
          </div>

          {currentLink && !tooLarge && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-muted">
                <span className="tabular-nums">
                  {fmt(t.coach.share.linkReadyHint, { chars: currentLink.length })}
                </span>
              </div>
              <button
                type="button"
                className="kh-btn pressable w-full border border-line"
                data-size="sm"
                onClick={handleExportFile}
              >
                <FileDown size={14} />
                <span>{t.coach.share.shareAsFileAlt}</span>
              </button>
            </div>
          )}

          {tooLarge && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-line bg-inset p-2.5 text-xs font-bold text-ink"
            >
              <AlertCircle size={15} className="shrink-0 text-muted" />
              <span className="min-w-0 break-words">{t.coach.share.tooLargeNotice}</span>
            </div>
          )}

          {isEncoding && (
            <div role="status" className="text-xs font-medium text-muted">
              …
            </div>
          )}

          {(notice || currentEncodeError) && (
            <div
              role={(notice?.error || currentEncodeError) ? 'alert' : 'status'}
              className={cn(
                'flex items-center gap-2 rounded-xl border p-2.5 text-xs font-bold',
                (notice?.error || currentEncodeError)
                  ? 'border-fail-border bg-fail text-fail-ink'
                  : 'border-ok-border bg-ok text-ok-ink',
              )}
            >
              {(notice?.error || currentEncodeError) ? (
                <AlertCircle size={15} className="shrink-0" />
              ) : (
                <CheckCircle2 size={15} className="shrink-0" />
              )}
              <span className="min-w-0 break-words">
                {notice?.text ?? currentEncodeError}
              </span>
            </div>
          )}
        </div>
      </Modal>

      {pendingFile && (
        <SaveOrShareModal
          filename={pendingFile.filename}
          bytes={pendingFile.blob.size}
          onSave={savePending}
          onShare={sharePending}
          onClose={() => setPendingFile(null)}
        />
      )}
    </>
  );
}

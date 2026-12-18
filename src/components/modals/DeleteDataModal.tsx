import { Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  countDeletableRecords,
  DATED_DELETE_CATEGORIES,
  deleteCategoriesForRole,
  deleteDataSubsections,
  isCategoryInAccountScope,
  type DeleteAccountScope,
  type DeleteDataCategory,
  type DeleteDateRange,
} from '../../context/actions';
import { clearAllAudioBinaries, deleteTrackBinaries } from '../../storage/audioStore';
import { flushPersistence, getPersistenceError, loadStateForProfile, saveProfileState } from '../../storage/repository';
import type { AppState, GymnastProfile } from '../../types';
import { normalizeDateRange, shiftDay, todayKey } from '../../utils/dates';
import { fmt } from '../../utils/search';
import { CheckboxRow, Segmented } from '../common/Controls';
import { DateRangePills } from '../common/DateRangePills';
import { Modal } from '../common/Modal';

const CATEGORY_ORDER: DeleteDataCategory[] = [
  'attempts',
  'dayMeta',
  'routines',
  'skills',
  'coachRoster',
  'coachAttendance',
  'coachInjuries',
  'coachNotes',
  'plans',
  'prepLogs',
  'prepPlansAndCategories',
  'focusHistory',
  'competitions',
  'music',
  'settings',
];

export function DeleteDataModal({
  onClose,
  onDeleted,
  onResetAll,
}: {
  onClose: () => void;
  onDeleted: () => void;
  onResetAll: () => Promise<void>;
}) {
  const { state, isCoach, profiles, mutate, deleteAccount, confirm, t } = useApp();
  const today = todayKey();
  const [scope, setScope] = useState<'ALL' | 'RANGE'>('ALL');
  const [fromDate, setFromDate] = useState(() => shiftDay(today, -29));
  const [toDate, setToDate] = useState(today);

  const gymnastProfile = profiles.find((p) => p.role !== 'COACH');
  const coachProfile = profiles.find((p) => p.role === 'COACH');
  const hasBothAccounts = Boolean(gymnastProfile && coachProfile);
  const otherProfile = profiles.find((p) => p.id !== state.profile?.id);

  const [accountScope, setAccountScope] = useState<DeleteAccountScope>(() =>
    hasBothAccounts ? 'BOTH' : isCoach ? 'COACH' : 'GYMNAST',
  );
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
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [selected, setSelected] = useState<Record<DeleteDataCategory, boolean>>({
    attempts: false,
    dayMeta: false,
    routines: false,
    skills: false,
    coachRoster: false,
    coachAttendance: false,
    coachInjuries: false,
    coachNotes: false,
    plans: false,
    prepLogs: false,
    prepPlansAndCategories: false,
    focusHistory: false,
    competitions: false,
    music: false,
    settings: false,
  });

  const effectiveAccountScope: DeleteAccountScope = hasBothAccounts
    ? accountScope
    : coachProfile
      ? 'COACH'
      : 'GYMNAST';

  const gymnastInScope = (effectiveAccountScope === 'BOTH' || effectiveAccountScope === 'GYMNAST') && Boolean(gymnastProfile);
  const coachInScope = (effectiveAccountScope === 'BOTH' || effectiveAccountScope === 'COACH') && Boolean(coachProfile);
  const activeInScope = isCoach ? coachInScope : gymnastInScope;
  const otherInScope = otherProfile ? (otherProfile.role === 'COACH' ? coachInScope : gymnastInScope) : false;

  const activeRange: DeleteDateRange | undefined = useMemo(
    () => (scope === 'ALL' ? undefined : normalizeDateRange({ from: fromDate, to: toDate })),
    [scope, fromDate, toDate],
  );

  const counts = useMemo(() => {
    const emptyCounts: Record<DeleteDataCategory, number> = {
      attempts: 0,
      dayMeta: 0,
      routines: 0,
      skills: 0,
      coachRoster: 0,
      coachAttendance: 0,
      coachInjuries: 0,
      coachNotes: 0,
      plans: 0,
      prepLogs: 0,
      prepPlansAndCategories: 0,
      focusHistory: 0,
      competitions: 0,
      music: 0,
      settings: 0,
    };
    const targets: AppState[] = [];
    if (activeInScope) targets.push(state);
    if (otherInScope && otherState) targets.push(otherState);
    for (const target of targets) {
      const part = countDeletableRecords(target, activeRange);
      for (const cat of CATEGORY_ORDER) {
        emptyCounts[cat] += part[cat];
      }
    }
    return emptyCounts;
  }, [activeInScope, otherInScope, state, otherState, activeRange]);

  const visibleCategories = useMemo(
    () => (effectiveAccountScope === 'BOTH'
      ? CATEGORY_ORDER.filter((cat) => isCategoryInAccountScope(cat, 'BOTH'))
      : CATEGORY_ORDER.filter((cat) => deleteCategoriesForRole(effectiveAccountScope).has(cat))),
    [effectiveAccountScope],
  );

  const handleAccountScopeChange = (nextScope: DeleteAccountScope) => {
    setAccountScope(nextScope);
    setSelected((prev) => {
      const next = { ...prev };
      for (const cat of CATEGORY_ORDER) {
        if (!isCategoryInAccountScope(cat, nextScope)) next[cat] = false;
      }
      return next;
    });
  };

  const selectableCategories = useMemo(
    () => visibleCategories.filter((cat) => scope === 'ALL' || DATED_DELETE_CATEGORIES.has(cat)),
    [visibleCategories, scope],
  );

  const selectedActiveCategories = selectableCategories.filter((cat) => selected[cat]);
  const selectedTotalCount = selectedActiveCategories.reduce((sum, cat) => sum + counts[cat], 0);
  const allSelected = selectableCategories.length > 0 && selectedActiveCategories.length === selectableCategories.length;

  const toggleAll = () => {
    const nextVal = !allSelected;
    setSelected((prev) => {
      const next = { ...prev };
      for (const cat of selectableCategories) next[cat] = nextVal;
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    if (selectedActiveCategories.length === 0 || selectedTotalCount === 0) return;
    if (otherInScope && otherLoading) return;
    const selection: Partial<Record<DeleteDataCategory, boolean>> = {};
    for (const cat of selectedActiveCategories) selection[cat] = true;
    const ok = await confirm({
      title: t.deleteData.confirmSelectedTitle,
      message: fmt(t.deleteData.confirmSelectedMsg, { n: selectedTotalCount }),
      confirmLabel: t.common.delete,
      danger: true,
    });
    if (!ok) return;
    setDeleteError(null);
    try {
      const coachBefore = isCoach ? state : otherState;
      const tracksBefore = coachBefore?.coachMusicTracks ?? [];
      let nextCoachTracks = tracksBefore;

      if (activeInScope) {
        const nextActive = deleteDataSubsections(state, selection, activeRange);
        if (isCoach) nextCoachTracks = nextActive.coachMusicTracks;
        mutate((s) => deleteDataSubsections(s, selection, activeRange));
      }
      if (otherInScope && otherState) {
        const updatedOther = deleteDataSubsections(otherState, selection, activeRange);
        if (!isCoach) nextCoachTracks = updatedOther.coachMusicTracks;
        await saveProfileState(updatedOther, { setActive: false, replaceAll: true });
      }
      await flushPersistence();
      if (getPersistenceError()) {
        setDeleteError(t.backup.exportError);
        return;
      }
      if (selection.music && !activeRange && coachInScope) {
        await clearAllAudioBinaries();
      } else if (coachInScope && !activeRange && tracksBefore.length > nextCoachTracks.length) {
        const keptIds = new Set(nextCoachTracks.map((tr) => tr.id));
        const removedTracks = tracksBefore.filter((tr) => !keptIds.has(tr.id));
        if (removedTracks.length > 0) await deleteTrackBinaries(removedTracks);
      }
      onDeleted();
      onClose();
    } catch {
      setDeleteError(t.backup.exportError);
    }
  };

  const handleDeleteAccount = async (targetProfile: GymnastProfile, accountName: string) => {
    const ok = await confirm({
      title: t.deleteData.confirmDeleteAccountTitle,
      message: fmt(t.deleteData.confirmDeleteAccountMsg, { name: accountName }),
      confirmLabel: t.common.delete,
      danger: true,
    });
    if (!ok) return;
    onClose();
    await deleteAccount(targetProfile.id);
  };

  const handleFullReset = async () => {
    if (await confirm({ title: t.confirm.resetTitle, message: t.confirm.resetMsg, confirmLabel: t.confirm.resetConfirm, danger: true })) {
      onClose();
      await onResetAll();
    }
  };

  return (
    <Modal
      title={t.deleteData.title}
      eyebrow={t.deleteData.subtitle}
      onClose={onClose}
      wide
      footer={(
        <button
          type="button"
          disabled={selectedActiveCategories.length === 0 || selectedTotalCount === 0 || (otherInScope && otherLoading)}
          className="kh-btn pressable w-full"
          data-variant="danger"
          onClick={() => void handleDeleteSelected()}
        >
          <Trash2 size={15} />
          <span>{fmt(t.deleteData.deleteSelected, { n: selectedTotalCount })}</span>
        </button>
      )}
    >
      <div className="space-y-4">
        {deleteError && (
          <div role="alert" className="rounded-xl border border-fail-border bg-fail p-2.5 text-xs font-bold text-fail-ink">
            {deleteError}
          </div>
        )}
        {hasBothAccounts && (
          <div className="space-y-1.5">
            <span className="kh-label !mb-0">{t.deleteData.accountLabel}</span>
            <Segmented
              value={accountScope}
              label={t.deleteData.accountLabel}
              options={[
                { value: 'BOTH', label: t.deleteData.allAccounts },
                { value: 'GYMNAST', label: t.deleteData.gymnastAccount },
                { value: 'COACH', label: t.deleteData.coachAccount },
              ]}
              onChange={handleAccountScopeChange}
            />
          </div>
        )}

        <div className="space-y-2">
          <Segmented
            value={scope}
            label={t.deleteData.title}
            options={[
              { value: 'ALL', label: t.deleteData.allDates },
              { value: 'RANGE', label: t.deleteData.dateRange },
            ]}
            onChange={setScope}
          />
          {scope === 'RANGE' && (
            <DateRangePills
              from={fromDate}
              to={toDate}
              max={today}
              fromLabel={t.common.from}
              toLabel={t.common.to}
              onFromChange={(v) => v && setFromDate(v)}
              onToChange={(v) => v && setToDate(v)}
              className="pt-1"
            />
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="kh-label !mb-0">{t.deleteData.categoriesLabel}</span>
            <button
              type="button"
              onClick={toggleAll}
              className="kh-btn pressable !min-h-0 !py-1 !px-2.5 text-[11px]"
            >
              {allSelected ? t.common.clearAll : t.common.selectAll}
            </button>
          </div>

          <div className="space-y-1.5">
            {visibleCategories.map((cat) => {
              const supportsDateRange = DATED_DELETE_CATEGORIES.has(cat);
              const disabled = scope === 'RANGE' && !supportsDateRange;
              const on = !disabled && selected[cat];
              const info = t.deleteData.categories[cat];
              const count = counts[cat];
              return (
                <CheckboxRow
                  key={cat}
                  checked={on}
                  disabled={disabled}
                  onToggle={() => setSelected((prev) => ({ ...prev, [cat]: !prev[cat] }))}
                  label={info.label}
                  description={info.desc}
                  badge={
                    disabled ? (
                      <span className="kh-tag shrink-0">{t.deleteData.allDatesOnly}</span>
                    ) : (
                      <span className="kh-tag shrink-0 tabular-nums">{count}</span>
                    )
                  }
                />
              );
            })}
          </div>
        </div>

        <div className="kh-inner space-y-2 border border-fail-border/40 p-3">
          <span className="kh-label !mb-0 text-fail-accent">{t.deleteData.dangerZone}</span>
          {gymnastProfile && (
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-variant="danger"
              onClick={() => void handleDeleteAccount(gymnastProfile, t.deleteData.gymnastAccount)}
            >
              <Trash2 size={15} />
              <span>{fmt(t.deleteData.deleteAccountBtn, { name: t.deleteData.gymnastAccount })}</span>
            </button>
          )}
          {coachProfile && (
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-variant="danger"
              onClick={() => void handleDeleteAccount(coachProfile, t.deleteData.coachAccount)}
            >
              <Trash2 size={15} />
              <span>{fmt(t.deleteData.deleteAccountBtn, { name: t.deleteData.coachAccount })}</span>
            </button>
          )}
          <button
            type="button"
            className="kh-btn pressable w-full"
            data-variant="danger"
            onClick={() => void handleFullReset()}
          >
            <Trash2 size={15} />
            <span>{t.deleteData.deleteAllBtn}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

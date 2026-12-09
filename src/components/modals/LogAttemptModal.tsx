import { Check, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { addAttempt, deleteAttempt, ensureLearningSkill, patchAttempt, rememberLog, restoreAttemptRecord } from '../../context/actions';
import { patchUiState, readUiState } from '../../storage/uiState';
import type { Apparatus, LogKind } from '../../types';
import { getAttemptIndex, type AttemptKind } from '../../utils/attempts';
import { formatDay, nowOn, shiftDay, timeOf } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { AttemptFields } from '../common/AttemptParts';
import { Mark } from '../common/Controls';
import { Modal } from '../common/Modal';
import { SearchPicker, type PickerItem } from '../common/SearchPicker';
import { SwipeTabs } from '../common/SwipeTabs';
import { useTargetItems } from '../common/targetItems';

function prioritizeYesterdayTargets(
  rawList: PickerItem[],
  byDate: ReturnType<typeof getAttemptIndex>['byDate'],
  date: string,
  apparatus: Apparatus,
  tabKind: AttemptKind,
) {
  const todayAttempts = byDate.get(date) ?? [];
  const hasLoggedToday = todayAttempts.some((a) => a.apparatus === apparatus);
  if (hasLoggedToday) return rawList;
  const prevDate = shiftDay(date, -1);
  const prevAttempts = byDate.get(prevDate) ?? [];
  const yesterdayIds = new Set(prevAttempts.filter((a) => a.apparatus === apparatus && a.kind === tabKind).map((a) => a.targetId));
  if (!yesterdayIds.size) return rawList;
  return rawList.map((item) => (yesterdayIds.has(item.id) ? { ...item, isPersonal: true, recency: `9999-${item.recency}` } : item));
}

/**
 * Speed-first immediate-save logging sheet (dock button or tile `+`).
 * 1. Target: Routine (Vault on VT) | Skill, picked with the search-first picker. Opens on the last-used mode and target.
 * 2. Big ✓ / ✗ buttons save each attempt on tap; the strip below shows them in sequence, the newest selected.
 * 3. Optional details of the selected attempt, trash in the top-right corner.
 */
export function LogAttemptModal({ apparatus, date, dockId, onClose }: { apparatus: Apparatus; date: string; dockId?: string; onClose: () => void }) {
  const { state, mutate, t, lang, code, apparatusName, openModal, resolveSkill } = useApp();
  const { focusActive, session, triggerAutoRest } = useFocus();
  const hasOpenTools = session.toolOpen.timer || session.toolOpen.counter || session.toolOpen.challenge;
  const focusCoexist = focusActive && hasOpenTools;
  const isVT = apparatus === 'VT';
  const prefs = state.settings.lastLogPreferences;
  const remembered = prefs.byApparatus[apparatus];
  const items = useTargetItems(apparatus);

  const [mode, setMode] = useState<LogKind>(remembered?.kind ?? 'ROUTINE');
  const [targetId, setTargetId] = useState<string | undefined>(remembered?.targetId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState<boolean>(() => readUiState().logDetailsExpanded ?? false);

  const toggleDetails = () => {
    setDetailsOpen((prev) => {
      const next = !prev;
      patchUiState({ logDetailsExpanded: next });
      return next;
    });
  };

  const { byDate, byApparatus } = getAttemptIndex(state);
  const kindForMode = (tab: LogKind): AttemptKind => (tab === 'SKILL' ? 'skill' : isVT ? 'vault' : 'routine');
  const routineKind: AttemptKind = isVT ? 'vault' : 'routine';
  const routineList = useMemo(
    () => prioritizeYesterdayTargets(isVT ? items.vaults : items.routines, byDate, date, apparatus, routineKind),
    [byDate, date, apparatus, isVT, items.routines, items.vaults, routineKind],
  );
  const skillList = useMemo(
    () => prioritizeYesterdayTargets(items.skills, byDate, date, apparatus, 'skill'),
    [byDate, date, apparatus, items.skills],
  );
  const kind = kindForMode(mode);
  const list = mode === 'SKILL' ? skillList : routineList;
  const target = list.find((item) => item.id === targetId);

  const attempts = useMemo(
    () => (target ? (byDate.get(date) ?? []).filter((a) => a.kind === kind && a.targetId === target.id) : []),
    [byDate, date, kind, target],
  );

  const lastTargetForMode = (tab: LogKind): string | undefined => {
    const nextKind = kindForMode(tab);
    const pool = tab === 'SKILL' ? items.skills : isVT ? items.vaults : items.routines;
    const poolIds = new Set(pool.map((item) => item.id));
    const apAttempts = byApparatus.get(apparatus) ?? [];
    for (let i = apAttempts.length - 1; i >= 0; i -= 1) {
      const a = apAttempts[i];
      if (a.kind === nextKind && poolIds.has(a.targetId)) {
        return a.targetId;
      }
    }
    return undefined;
  };

  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.scrollTo({ left: strip.current.scrollWidth, behavior: 'smooth' });
  }, [attempts.length]);

  const pickTarget = (id: string, forMode: LogKind = mode) => {
    setTargetId(id);
    setSelectedId(null);
    const resolved = forMode === 'SKILL' ? resolveSkill(id) : undefined;
    const learningId = resolved?.source === 'COP_2025_2028' || resolved?.source === 'FGI_SILVER_2026' ? uid() : undefined;
    mutate((s) => {
      const base = learningId ? ensureLearningSkill(s, id, learningId) : s;
      return rememberLog(base, apparatus, forMode, id);
    });
  };

  const switchMode = (next: LogKind) => {
    if (next === mode) return;
    setMode(next);
    setSelectedId(null);
    // Fall back to the target last logged in that mode on this apparatus.
    const lastTargetId = lastTargetForMode(next);
    setTargetId(lastTargetId);
    mutate((s) => rememberLog(s, apparatus, next, lastTargetId));
  };

  const create = (name: string, forMode: LogKind = mode) => {
    const onSaved = (id: string) => pickTarget(id, forMode);
    if (forMode === 'SKILL') openModal({ type: 'skill', apparatus, name, stacked: true, onSaved });
    else if (isVT) openModal({ type: 'vault', name, stacked: true, onSaved });
    else openModal({ type: 'routine', apparatus, name, stacked: true, onSaved });
  };

  // Immediate save: exact timestamp, inherits the item's last-used environment / routine length.
  const log = (nailed: boolean) => {
    if (!target) return;
    const id = uid();
    const loggedAt = nowOn(date);
    const memory = prefs.byTarget[target.id];
    mutate((s) => rememberLog(
      addAttempt(s, {
        id, kind, apparatus, targetId: target.id, date, loggedAt, nailed,
        routineType: kind === 'routine' ? memory?.routineType ?? 'FULL' : undefined,
        environmentTag: memory?.environmentTag,
      }),
      apparatus, mode, target.id,
    ));
    setSelectedId(id);
    triggerAutoRest();
  };

  return (
    <Modal title={apparatusName(apparatus)} eyebrow={`${code(apparatus)} · ${formatDay(date, lang)}`} onClose={onClose} tone={apparatus} dockId={dockId} focusCoexist={focusCoexist}
      headerAction={<span className="kh-tile-icon" aria-hidden="true"><ApparatusIcon apparatus={apparatus} /></span>}>
      <SwipeTabs
        value={mode}
        onChange={switchMode}
        label={`${t.terms.routine} / ${t.terms.skill}`}
        pillClassName="mb-4"
        options={[
          { value: 'ROUTINE', label: isVT ? t.terms.vault : t.terms.routine },
          { value: 'SKILL', label: t.terms.skill },
        ]}
        renderPane={(tab, isActive) => {
          const paneKind = kindForMode(tab);
          const paneList = tab === 'SKILL' ? skillList : routineList;
          const paneTargetId = isActive ? targetId : lastTargetForMode(tab);
          const paneTarget = paneList.find((item) => item.id === paneTargetId);
          const paneAttempts = isActive
            ? attempts
            : paneTarget
              ? (byDate.get(date) ?? []).filter((a) => a.kind === paneKind && a.targetId === paneTarget.id)
              : [];
          const paneSelected = isActive ? paneAttempts.find((a) => a.id === selectedId) ?? null : null;
          const paneSelectedIndex = paneSelected ? paneAttempts.indexOf(paneSelected) + 1 : 0;
          const panePlaceholder = tab === 'SKILL' ? t.log.searchSkill : isVT ? t.log.searchVault : t.log.searchRoutine;

          return (
            <div className="space-y-4">
              {/* Step 1: target */}
              {paneTarget ? (
                <button
                  type="button"
                  className="kh-soft pressable flex w-full items-center gap-3 p-2.5 pl-3 text-left"
                  onClick={() => { setTargetId(undefined); setSelectedId(null); }}
                >
                  {paneTarget.leading}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-base font-extrabold">{paneTarget.label}</div>
                    {paneTarget.sub && <div className="truncate text-xs font-semibold opacity-80">{paneTarget.sub}</div>}
                  </div>
                  <span className="kh-btn flex-none" data-size="sm">{t.common.change}</span>
                </button>
              ) : (
                <SearchPicker
                  key={tab}
                  items={paneList}
                  typicalDV={tab === 'SKILL' ? items.typicalDV : undefined}
                  onPick={(id) => pickTarget(id, tab)}
                  onCreate={(name) => create(name, tab)}
                  placeholder={panePlaceholder}
                  alwaysOpen
                />
              )}

              {/* Step 2: instant ✓ / ✗ and the live strip */}
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" className="kh-verdict-lg pressable" data-tone="OK" disabled={!paneTarget} onClick={() => log(true)}>
                  <Check size={30} strokeWidth={3.2} /> {t.log.success}
                </button>
                <button type="button" className="kh-verdict-lg pressable" data-tone="FAIL" disabled={!paneTarget} onClick={() => log(false)}>
                  <X size={30} strokeWidth={3.2} /> {t.log.fail}
                </button>
              </div>

              {!paneTarget && <p className="text-center text-[0.8125rem] font-medium text-muted">{t.log.pickFirst}</p>}
              {paneTarget && !paneAttempts.length && <p className="text-center text-[0.8125rem] font-medium text-muted">{t.log.tapHint}</p>}

              {paneAttempts.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <span className="kh-label !mb-0">{t.log.strip}</span>
                    <span className="text-[0.8125rem] font-extrabold tabular-nums">{paneAttempts.filter((a) => a.nailed).length}/{paneAttempts.length}</span>
                  </div>
                  <div ref={isActive ? strip : undefined} className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1.5" role="group" aria-label={t.log.strip}>
                    {paneAttempts.map((a, index) => (
                      <button key={a.id} type="button" onClick={() => setSelectedId(a.id)} aria-pressed={isActive && a.id === selectedId}
                        aria-label={`${fmt(t.log.attemptN, { n: index + 1 })} · ${a.nailed ? t.common.nailed : t.common.missed}`}
                        className="pressable flex-none rounded-full">
                        <Mark ok={a.nailed} size="lg" selected={isActive && a.id === selectedId} className={isActive && a.id === selectedId ? 'anim-pop' : undefined} />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Step 3: extra details of the selected attempt */}
              {paneSelected ? (
                <div className="rounded-[20px] border border-line p-3.5">
                  <div className="mb-3 flex items-center gap-2">
                    <Mark ok={paneSelected.nailed} />
                    <div className="min-w-0 flex-1 text-[0.9375rem] font-extrabold">
                      {fmt(t.log.attemptN, { n: paneSelectedIndex })} <span className="font-semibold tabular-nums text-muted">· {timeOf(paneSelected.loggedAt)}</span>
                    </div>
                    <button type="button" className="kh-mini-btn pressable" aria-label={t.log.deleteAttempt} title={t.log.deleteAttempt}
                      onClick={() => {
                        const targetKind = paneSelected.kind;
                        const targetAttemptId = paneSelected.id;
                        const record = targetKind === 'routine'
                          ? state.routineAttempts.find((entry) => entry.id === targetAttemptId)
                          : targetKind === 'vault'
                            ? state.vaultAttempts.find((entry) => entry.id === targetAttemptId)
                            : state.skillAttempts.find((entry) => entry.id === targetAttemptId);
                        mutate((s) => deleteAttempt(s, targetKind, targetAttemptId));
                        setSelectedId(null);
                        if (record) {
                          offerRemovalUndo(() => mutate((s) => restoreAttemptRecord(s, targetKind, record)), { label: t.common.deleted });
                        }
                      }}>
                      <Trash2 size={18} />
                    </button>
                  </div>
                  <AttemptFields
                    key={paneSelected.id}
                    attempt={paneSelected}
                    onPatch={(patch) => mutate((s) => patchAttempt(s, paneSelected.kind, paneSelected.id, patch))}
                    collapsibleDetails
                    detailsOpen={detailsOpen}
                    onToggleDetails={toggleDetails}
                  />
                </div>
              ) : paneAttempts.length > 0 ? (
                <p className="text-center text-[0.8125rem] font-medium text-muted">{t.log.detailsHint}</p>
              ) : null}
            </div>
          );
        }}
      />
    </Modal>
  );
}

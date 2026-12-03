import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { APPARATUS, DISCIPLINE_APPARATUS, TABS } from '../data/apparatus';
import { getCachedCopCatalog, getCachedCopSkill, loadCopCatalog, toSkill } from '../data/copCatalog';
import { translations, type Translations } from '../i18n/translations';
import { writeBootCache } from '../storage/bootCache';
import { persistState, wipeStorage } from '../storage/repository';
import { patchUiState, readUiState } from '../storage/uiState';
import type { Apparatus, AppState, CopCatalogSkill, Language, Skill, TabId } from '../types';
import type { AttemptKind } from '../utils/attempts';
import { todayKey } from '../utils/dates';
import { uid } from '../utils/ids';
import { disableFocusDnd, stopFocusPinning } from '../utils/focusNative';
import { applyTheme } from '../utils/themes';
import { emptyState } from './appStorage';

/** Dialogs that can be opened from anywhere (and stacked: picker -> new skill -> back). */
export type ModalSpec =
  | { type: 'log'; apparatus: Apparatus; date: string; dockId?: string }
  | { type: 'attempt'; kind: AttemptKind; attemptId: string }
  | { type: 'skill'; skillId?: string; apparatus?: Apparatus; name?: string; stacked?: boolean; addToLearning?: boolean; onSaved?: (id: string) => void; dockId?: string }
  | {
      type: 'skillDetail';
      skillId: string;
      stacked?: boolean;
      selectorMode?: 'routine' | 'vault' | 'skills';
      selectedCount?: number;
      onAddFromSelector?: (skillId: string) => void;
      onRemoveFromSelector?: (skillId: string) => void;
    }
  | { type: 'addSkill'; apparatus?: Apparatus; dockId?: string }
  | { type: 'copBrowser'; apparatus: Apparatus }
  | { type: 'routine'; routineId?: string; apparatus?: Apparatus; name?: string; stacked?: boolean; onSaved?: (id: string) => void; dockId?: string }
  | { type: 'vault'; routineId?: string; name?: string; stacked?: boolean; onSaved?: (id: string) => void; dockId?: string }
  | { type: 'prepPlan'; planId?: string; categoryId?: string; duplicateFromId?: string; dockId?: string }
  | { type: 'prepLog'; logId?: string; categoryId?: string; planId?: string; date?: string; blockContext?: { sessionId: string; blockId: string }; dockId?: string }
  | { type: 'prepCategories'; dockId?: string }
  | { type: 'meet'; meetId?: string; dockId?: string }
  | { type: 'profile' }
  | { type: 'settings' }
  | { type: 'planTemplates'; initialTemplateId?: string }
  | { type: 'saveWeekAsPlan'; weekStart: string }
  | { type: 'applyPlanTemplate'; templateId: string; defaultStartDate?: string }
  | { type: 'copyFromPast'; targetType: 'week'; toWeekStart: string }
  | { type: 'copyFromPast'; targetType: 'day'; toDate: string }
  | { type: 'copyFromPast'; targetType: 'apparatus'; toDate: string; apparatus: Apparatus; targetSessionId?: string; replaceBlockId?: string };

export type OpenModal = ModalSpec & { id: string };

export interface ConfirmOptions { title: string; message?: string; confirmLabel?: string; danger?: boolean }
interface PendingConfirm extends ConfirmOptions { resolve: (ok: boolean) => void }

interface AppContextValue {
  state: AppState;
  /** Applies a pure transition (see context/actions.ts). Persisted to IndexedDB after the render. */
  mutate: (fn: (state: AppState) => AppState) => void;
  replaceState: (next: AppState) => void;
  resetAll: () => Promise<void>;
  lang: Language;
  t: Translations;
  /** Apparatus of the athlete's discipline, in Olympic order. */
  apparatusList: Apparatus[];
  /** Localised short code: FX / CL, PH / CM, ... */
  code: (apparatus: Apparatus) => string;
  apparatusName: (apparatus: Apparatus) => string;
  skillName: (skill: Skill) => string;
  copCatalog: CopCatalogSkill[];
  allSkills: Skill[];
  resolveSkill: (id: string) => Skill | undefined;

  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  /** The diary day shown on the Training tab. */
  selectedDate: string;
  setSelectedDate: (day: string) => void;
  /** Optional target date when jumping from Training -> Plan. */
  planFocusDate: string | null;
  clearPlanFocusDate: () => void;
  openPlanForDate: (date: string) => void;
  isExpanded: (key: string) => boolean;
  setExpanded: (key: string, open: boolean) => void;
  setExpandedMany: (entries: Array<[string, boolean]>) => void;
  clearTrainingExpanded: () => void;
  toggleExpanded: (key: string) => void;
  seenPageTips: TabId[];
  dismissPageTip: (tab: TabId) => void;

  modals: OpenModal[];
  openModal: (spec: ModalSpec) => void;
  closeModal: (id: string) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  pendingConfirm: PendingConfirm | null;
  resolveConfirm: (ok: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ initial, children }: { initial: AppState; children: ReactNode }) {
  const [state, setState] = useState<AppState>(initial);
  const persisted = useRef<AppState>(initial);

  // Write-through persistence: only the records whose reference changed are written.
  useEffect(() => {
    if (persisted.current === state) return;
    void persistState(persisted.current, state);
    persisted.current = state;
    writeBootCache(state);
  }, [state]);

  const mutate = useCallback((fn: (current: AppState) => AppState) => setState(fn), []);
  const replaceState = useCallback((next: AppState) => setState(next), []);

  const [activeTab, setActiveTabState] = useState<TabId>(() => {
    const saved = readUiState().activeTab as string | undefined;
    const normalized = saved === 'skills' ? 'routines' : saved === 'conditioning' ? 'prep' : saved;
    return normalized && (TABS as readonly string[]).includes(normalized) ? (normalized as TabId) : 'training';
  });
  const setActiveTab = useCallback((tab: TabId) => {
    setActiveTabState(tab);
    patchUiState({ activeTab: tab });
  }, []);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [planFocusDate, setPlanFocusDate] = useState<string | null>(null);
  const clearPlanFocusDate = useCallback(() => setPlanFocusDate(null), []);
  const openPlanForDate = useCallback((date: string) => {
    setPlanFocusDate(date);
    setActiveTab('plan');
  }, [setActiveTab]);
  const lastTodayRef = useRef<string>(todayKey());
  useEffect(() => {
    const checkRollover = () => {
      if (document.visibilityState === 'hidden') return;
      const nowToday = todayKey();
      const prevToday = lastTodayRef.current;
      if (nowToday !== prevToday) {
        lastTodayRef.current = nowToday;
        setSelectedDate((current) => (current === prevToday ? nowToday : current));
      }
    };
    document.addEventListener('visibilitychange', checkRollover);
    window.addEventListener('focus', checkRollover);
    return () => {
      document.removeEventListener('visibilitychange', checkRollover);
      window.removeEventListener('focus', checkRollover);
    };
  }, []);
  const [expanded, setExpandedSet] = useState<Set<string>>(
    () => new Set((readUiState().expandedTiles ?? []).filter((k) => !k.startsWith('training:'))),
  );
  const [seenPageTips, setSeenPageTips] = useState<TabId[]>(() => readUiState().seenPageTips ?? []);
  const [modals, setModals] = useState<OpenModal[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const resetAll = useCallback(async () => {
    void stopFocusPinning();
    void disableFocusDnd();
    await wipeStorage();
    const fresh = emptyState();
    persisted.current = fresh;
    applyTheme(fresh.settings.theme, fresh.settings.colorMode, fresh.settings.monoHue);
    setModals([]);
    setExpandedSet(new Set());
    setSeenPageTips([]);
    setActiveTabState('training');
    setSelectedDate(todayKey());
    setState(fresh);
  }, []);

  const { theme, colorMode, monoHue } = state.settings;
  useEffect(() => {
    applyTheme(theme, colorMode, monoHue);
  }, [theme, colorMode, monoHue]);

  const lang: Language = state.profile?.language ?? 'en';
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const setExpanded = useCallback((key: string, open: boolean) => {
    setExpandedSet((current) => {
      if (current.has(key) === open) return current;
      const next = new Set(current);
      if (open) next.add(key); else next.delete(key);
      patchUiState({ expandedTiles: [...next].filter((k) => !k.startsWith('training:')) });
      return next;
    });
  }, []);
  const setExpandedMany = useCallback((entries: Array<[string, boolean]>) => {
    setExpandedSet((current) => {
      const next = new Set(current);
      for (const [key, open] of entries) {
        if (open) next.add(key); else next.delete(key);
      }
      patchUiState({ expandedTiles: [...next].filter((k) => !k.startsWith('training:')) });
      return next;
    });
  }, []);
  const clearTrainingExpanded = useCallback(() => {
    setExpandedSet((current) => {
      const next = new Set([...current].filter((k) => !k.startsWith('training:')));
      patchUiState({ expandedTiles: [...next] });
      return next;
    });
  }, []);
  const toggleExpanded = useCallback((key: string) => {
    setExpandedSet((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key); else next.add(key);
      patchUiState({ expandedTiles: [...next].filter((k) => !k.startsWith('training:')) });
      return next;
    });
  }, []);
  const dismissPageTip = useCallback((tab: TabId) => {
    setSeenPageTips((current) => {
      if (current.includes(tab)) return current;
      const next = [...current, tab];
      patchUiState({ seenPageTips: next });
      return next;
    });
  }, []);

  const openModal = useCallback((spec: ModalSpec) => setModals((list) => [...list, { ...spec, id: uid() }]), []);
  const closeModal = useCallback((id: string) => setModals((list) => list.filter((modal) => modal.id !== id)), []);
  const confirm = useCallback((options: ConfirmOptions) =>
    new Promise<boolean>((resolve) => setPendingConfirm({ ...options, resolve })), []);
  const resolveConfirm = useCallback((ok: boolean) => {
    setPendingConfirm((current) => {
      current?.resolve(ok);
      return null;
    });
  }, []);

  const discipline = state.profile?.discipline ?? 'MAG';
  const [copCatalog, setCopCatalog] = useState<CopCatalogSkill[]>(() => getCachedCopCatalog(discipline));
  useEffect(() => {
    let cancelled = false;
    void loadCopCatalog(discipline).then((entries) => {
      if (!cancelled) setCopCatalog(entries);
    });
    return () => { cancelled = true; };
  }, [discipline]);

  const personalById = useMemo(() => new Map(state.skills.map((s) => [s.id, s])), [state.skills]);
  const copSkills = useMemo(() => copCatalog.map(toSkill), [copCatalog]);
  const copById = useMemo(() => new Map(copSkills.map((s) => [s.id, s])), [copSkills]);
  const allSkills = useMemo(
    () => [...state.skills, ...copSkills.filter((s) => !personalById.has(s.id))],
    [state.skills, copSkills, personalById],
  );
  const resolveSkill = useCallback(
    (id: string) => personalById.get(id) ?? copById.get(id) ?? getCachedCopSkill(id),
    [personalById, copById],
  );

  const value = useMemo<AppContextValue>(() => ({
    state, mutate, replaceState, resetAll, lang, t: translations[lang],
    apparatusList: DISCIPLINE_APPARATUS[discipline],
    code: (apparatus) => APPARATUS[apparatus].code[lang],
    apparatusName: (apparatus) => APPARATUS[apparatus].name[lang],
    skillName: (skill) => {
      const custom = state.learningSkills.find((ls) => ls.skillId === skill.id)?.customName?.trim();
      if (custom) return custom;
      return lang === 'it' && skill.nameIt ? skill.nameIt : skill.nameEn;
    },
    copCatalog, allSkills, resolveSkill,
    activeTab, setActiveTab, selectedDate, setSelectedDate,
    planFocusDate, clearPlanFocusDate, openPlanForDate,
    isExpanded: (key) => expanded.has(key), setExpanded, setExpandedMany, clearTrainingExpanded, toggleExpanded,
    seenPageTips, dismissPageTip,
    modals, openModal, closeModal, confirm, pendingConfirm, resolveConfirm,
  }), [state, mutate, replaceState, resetAll, lang, discipline, copCatalog, allSkills, resolveSkill, activeTab, setActiveTab, selectedDate, planFocusDate, clearPlanFocusDate, openPlanForDate, expanded, setExpanded, setExpandedMany, clearTrainingExpanded, toggleExpanded, seenPageTips, dismissPageTip,
    modals, openModal, closeModal, confirm, pendingConfirm, resolveConfirm]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside <AppProvider>');
  return value;
}

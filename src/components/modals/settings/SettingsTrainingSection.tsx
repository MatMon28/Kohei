import {
  BellOff, GripVertical, Hash, LayoutGrid, Lock, NotebookPen, PanelBottomClose, Plus, ShieldAlert, Timer, Trophy, X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { defaultDock, MAX_DOCK_BUTTONS, normalizeCoachSettings, normalizeFocusModeSettings, shouldShowMiniTrampoline } from '../../../context/appStorage';
import { prepCategoryName, sortPrepCategories } from '../../../data/prepCategories';
import type { Apparatus, CoachSettings, CoachWidgetId, DockButton, FocusModeSettings, FocusWidgetId, Settings } from '../../../types';
import { isAndroidApp } from '../../../utils/android';
import { cn } from '../../../utils/cn';
import { hasFocusDndAccess, requestFocusDndAccess } from '../../../utils/focusNative';
import { fmt } from '../../../utils/search';
import { usePointerReorder } from '../../../utils/usePointerReorder';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { GymnasticsGripIcon } from '../../common/GymnasticsGripIcon';
import { PrepIcon } from '../../common/PrepIcon';
import { ActionRow, SettingsSection, SubSection, ToggleRow } from './SettingsParts';

export function SettingsTrainingSection({
  patch,
}: {
  patch: (change: Partial<Settings>) => void;
}) {
  const { state, isCoach, mutate, t, lang, apparatusList, apparatusName } = useApp();
  const { settings } = state;
  const [dndNeedsAccess, setDndNeedsAccess] = useState(false);
  const androidApp = isAndroidApp();

  const focusMode = normalizeFocusModeSettings(settings.focusMode);
  const patchFocusMode = (change: Partial<FocusModeSettings>) =>
    patch({ focusMode: { ...focusMode, ...change } });

  const coachSettings = normalizeCoachSettings(settings.coach);
  const patchCoachSettings = (change: Partial<CoachSettings>) =>
    patch({ coach: { ...coachSettings, ...change } });

  useEffect(() => {
    if (!androidApp || !dndNeedsAccess) return;
    const recheck = async () => {
      if (document.visibilityState === 'hidden') return;
      const { granted } = await hasFocusDndAccess();
      if (granted) {
        setDndNeedsAccess(false);
        mutate((s) => ({
          ...s,
          settings: {
            ...s.settings,
            focusMode: { ...normalizeFocusModeSettings(s.settings.focusMode), androidDnd: true },
          },
        }));
      }
    };
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
    };
  }, [androidApp, dndNeedsAccess, mutate]);

  const toggleDnd = async () => {
    if (focusMode.androidDnd) {
      setDndNeedsAccess(false);
      patchFocusMode({ androidDnd: false });
      return;
    }
    const { granted } = await hasFocusDndAccess();
    if (granted) {
      setDndNeedsAccess(false);
      patchFocusMode({ androidDnd: true });
    } else {
      setDndNeedsAccess(true);
      await requestFocusDndAccess();
    }
  };

  const dock = settings.trainingDockButtons;
  const prepCandidates: DockButton[] = state.prepCategories.map((c): DockButton => `PREP:${c.id}`);
  const candidates: DockButton[] = [...apparatusList, 'DAILY_LOG', ...prepCandidates];
  const available = candidates.filter((button) => !dock.includes(button));
  const prepCatOf = (button: DockButton) => (button.startsWith('PREP:') ? state.prepCategories.find((c) => c.id === button.slice(5)) : undefined);
  const dockLabel = (button: DockButton) => {
    if (button === 'DAILY_LOG') return t.settings.DAILY_LOG;
    const cat = prepCatOf(button);
    if (cat) return prepCategoryName(cat, lang);
    return apparatusName(button as Apparatus);
  };
  const dockTone = (button: DockButton) => {
    if (button === 'DAILY_LOG') return 'DAILY';
    const cat = prepCatOf(button);
    if (cat) return cat.tone;
    return button;
  };
  const dockIcon = (button: DockButton, size = 16) => {
    if (button === 'DAILY_LOG') return <NotebookPen size={size} />;
    const cat = prepCatOf(button);
    if (cat) return <PrepIcon id={cat.icon} size={size} />;
    return <ApparatusIcon apparatus={button as Apparatus} size={size} />;
  };

  const reorderDock = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= dock.length || to >= dock.length) return;
    const next = [...dock];
    const [button] = next.splice(from, 1);
    next.splice(to, 0, button);
    patch({ trainingDockButtons: next });
  };
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(dock.length, reorderDock);

  const hiddenApparatusSet = new Set(settings.hiddenApparatus ?? []);
  const showDailyLog = settings.showDailyLog ?? true;

  if (isCoach) {
    return (
      <SettingsSection icon={<LayoutGrid size={17} />} tone="COND" title={t.settings.trainingPage} defaultOpen={false}>
        <SubSection title={t.settings.trainingMode.widgetsTitle} hint={t.coach.settings.widgetsHint}>
          {(
            [
              { id: 'timer1', tone: 'COND', icon: <Timer size={16} />, title: t.coach.widgets.timer1 },
              { id: 'timer2', tone: 'SR', icon: <Timer size={16} />, title: t.coach.widgets.timer2 },
              { id: 'counter', tone: 'DAILY', icon: <Hash size={16} />, title: t.focus.counterTitle },
              { id: 'challenge', tone: 'PB', icon: <Trophy size={16} />, title: t.focus.challengeTitle },
            ] as Array<{ id: CoachWidgetId; tone: string; icon: React.ReactNode; title: string }>
          ).map((widget) => {
            const on = coachSettings.enabledWidgets.includes(widget.id);
            return (
              <ToggleRow
                key={widget.id}
                icon={widget.icon}
                tone={widget.tone}
                title={widget.title}
                on={on}
                onToggle={() => {
                  const next = on
                    ? coachSettings.enabledWidgets.filter((w) => w !== widget.id)
                    : [...coachSettings.enabledWidgets, widget.id];
                  patchCoachSettings({ enabledWidgets: next });
                }}
              />
            );
          })}
        </SubSection>
      </SettingsSection>
    );
  }

  return (
    <>
      <SettingsSection icon={<LayoutGrid size={17} />} tone="COND" title={t.settings.trainingPage} defaultOpen={false}>
        <SubSection title={t.settings.dock} hint={`${t.settings.dockHint} (${fmt(t.settings.dockCount, { n: dock.length })})`}>
          <ol className="space-y-1.5">
            {dock.map((button, index) => {
              const dragging = dragIndex === index;
              return (
                <li
                  key={button}
                  ref={registerRow(index)}
                  {...getRowDragProps(index)}
                  className={`flex items-center gap-1.5 rounded-2xl bg-inset p-1.5 transition-shadow ${dragging ? 'shadow-lg ring-2 ring-tone-border' : ''}`}
                >
                  <button
                    type="button"
                    className="kh-mini-btn !size-8 cursor-grab active:cursor-grabbing text-muted"
                    aria-label={`${t.common.dragToReorder}: ${dockLabel(button)}`}
                    title={t.common.dragToReorder}
                    {...getHandleProps(index)}
                  >
                    <GripVertical size={15} />
                  </button>
                  <span data-tone={dockTone(button)} className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink shadow-[inset_0_0_0_var(--tile-border-width)_var(--tone-border)]">{dockIcon(button)}</span>
                  <span className="min-w-0 flex-1 break-words whitespace-normal text-xs font-extrabold leading-snug">
                    {dockLabel(button)}
                  </span>
                  <button type="button" className="kh-mini-btn pressable !size-8" disabled={dock.length === 1} onClick={() => patch({ trainingDockButtons: dock.filter((entry) => entry !== button) })} aria-label={`${t.common.remove}: ${dockLabel(button)}`}><X size={15} /></button>
                </li>
              );
            })}
          </ol>
          {available.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {available.map((button) => (
                <button key={button} type="button" className="kh-chip pressable" data-tone={dockTone(button)} disabled={dock.length >= MAX_DOCK_BUTTONS} title={dock.length >= MAX_DOCK_BUTTONS ? t.settings.dockFull : undefined}
                  onClick={() => { if (dock.length < MAX_DOCK_BUTTONS) patch({ trainingDockButtons: [...dock, button] }); }}>
                  <Plus size={13} strokeWidth={2.8} /> {dockIcon(button, 14)} {dockLabel(button)}
                </button>
              ))}
            </div>
          )}
          {dock.length >= MAX_DOCK_BUTTONS && available.length > 0 && <p className="text-xs font-medium text-muted">{t.settings.dockFull}</p>}
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => patch({ trainingDockButtons: defaultDock(state.profile?.discipline ?? 'MAG', shouldShowMiniTrampoline(state.profile)) })}>{t.settings.resetDock}</button>
        </SubSection>

        <SubSection title={t.settings.trainingTiles} hint={t.settings.trainingTilesHint}>
          <div className="grid grid-cols-3 gap-1.5">
            {apparatusList.map((ap) => {
              const active = !hiddenApparatusSet.has(ap);
              return (
                <button
                  key={ap}
                  type="button"
                  data-tone={active ? ap : undefined}
                  aria-pressed={active}
                  onClick={() => {
                    const next = active
                      ? [...(settings.hiddenApparatus ?? []), ap]
                      : (settings.hiddenApparatus ?? []).filter((item) => item !== ap);
                    patch({ hiddenApparatus: next });
                  }}
                  className={cn(
                    'pressable flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                    active
                      ? 'border-tone-border bg-tone text-tone-ink'
                      : 'border-line bg-inset text-muted opacity-65 hover:bg-hover',
                  )}
                >
                  <span data-tone-ink={active ? '' : undefined}><ApparatusIcon apparatus={ap} size={18} /></span>
                  <span className="line-clamp-2 text-[11px] font-extrabold leading-tight">{apparatusName(ap)}</span>
                </button>
              );
            })}

            {sortPrepCategories(state.prepCategories).map((cat) => {
              const active = settings.visiblePrepCategories.includes(cat.id);
              const label = prepCategoryName(cat, lang);
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-tone={active ? cat.tone : undefined}
                  aria-pressed={active}
                  onClick={() => {
                    const next = active
                      ? settings.visiblePrepCategories.filter((id) => id !== cat.id)
                      : [...settings.visiblePrepCategories, cat.id];
                    patch({ visiblePrepCategories: next });
                  }}
                  className={cn(
                    'pressable flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                    active
                      ? 'border-tone-border bg-tone text-tone-ink'
                      : 'border-line bg-inset text-muted opacity-65 hover:bg-hover',
                  )}
                >
                  <span data-tone-ink={active ? '' : undefined}><PrepIcon id={cat.icon} size={18} /></span>
                  <span className="line-clamp-2 text-[11px] font-extrabold leading-tight">{label}</span>
                </button>
              );
            })}

            <button
              type="button"
              data-tone={showDailyLog ? 'DAILY' : undefined}
              aria-pressed={showDailyLog}
              onClick={() => patch({ showDailyLog: !showDailyLog })}
              className={cn(
                'pressable flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                showDailyLog
                  ? 'border-tone-border bg-tone text-tone-ink'
                  : 'border-line bg-inset text-muted opacity-65 hover:bg-hover',
              )}
            >
              <span data-tone-ink={showDailyLog ? '' : undefined}><NotebookPen size={18} /></span>
              <span className="line-clamp-2 text-[11px] font-extrabold leading-tight">{t.daily.title}</span>
            </button>
          </div>
        </SubSection>
      </SettingsSection>

      {/* Training Mode (Focus widgets + Android Pinning / DND) - Gymnast only */}
      <SettingsSection icon={<GymnasticsGripIcon size={17} />} tone="FX" title={t.settings.trainingMode.title} defaultOpen={false}>
        <SubSection title={t.settings.trainingMode.widgetsTitle} hint={t.settings.trainingMode.widgetsHint}>
          {(
            [
              { id: 'timer', tone: 'COND', icon: <Timer size={16} />, title: t.settings.trainingMode.widgetTimer },
              { id: 'counter', tone: 'DAILY', icon: <Hash size={16} />, title: t.settings.trainingMode.widgetCounter },
              { id: 'challenge', tone: 'PB', icon: <Trophy size={16} />, title: t.settings.trainingMode.widgetChallenge },
            ] as Array<{ id: FocusWidgetId; tone: string; icon: React.ReactNode; title: string }>
          ).map((widget) => {
            const on = focusMode.enabledWidgets.includes(widget.id);
            return (
              <ToggleRow
                key={widget.id}
                icon={widget.icon}
                tone={widget.tone}
                title={widget.title}
                on={on}
                onToggle={() => {
                  const next = on
                    ? focusMode.enabledWidgets.filter((w) => w !== widget.id)
                    : [...focusMode.enabledWidgets, widget.id];
                  patchFocusMode({ enabledWidgets: next });
                }}
              />
            );
          })}
          <ToggleRow
            icon={<PanelBottomClose size={16} />}
            tone="COND"
            title={t.settings.trainingMode.hideDockInFullTitle}
            description={t.settings.trainingMode.hideDockInFullDesc}
            on={focusMode.hideDockInFull}
            onToggle={() => patchFocusMode({ hideDockInFull: !focusMode.hideDockInFull })}
          />
        </SubSection>

        {androidApp && (
          <SubSection title={t.settings.trainingMode.blockingTitle} hint={t.settings.trainingMode.blockingHint}>
            <ToggleRow
              icon={<Lock size={16} />}
              tone="SR"
              title={t.settings.trainingMode.pinTitle}
              description={t.settings.trainingMode.pinDesc}
              on={focusMode.androidPinScreen}
              onToggle={() => patchFocusMode({ androidPinScreen: !focusMode.androidPinScreen })}
            />
            <ToggleRow
              icon={<BellOff size={16} />}
              tone="HB"
              title={t.settings.trainingMode.dndTitle}
              description={t.settings.trainingMode.dndDesc}
              on={focusMode.androidDnd}
              onToggle={() => void toggleDnd()}
            />
            {dndNeedsAccess && !focusMode.androidDnd && (
              <ActionRow
                icon={<ShieldAlert size={16} />}
                tone="PB"
                title={t.settings.trainingMode.grantDndAccess}
                description={t.settings.trainingMode.dndPermissionHint}
                onClick={() => void requestFocusDndAccess()}
              />
            )}
          </SubSection>
        )}
      </SettingsSection>
    </>
  );
}

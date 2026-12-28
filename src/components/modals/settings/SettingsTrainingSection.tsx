import {
  BellOff, Hash, LayoutGrid, Lock, NotebookPen, PanelBottomClose, ShieldAlert, Timer, Trophy,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { defaultDock, MAX_DOCK_BUTTONS, normalizeCoachSettings, normalizeFocusModeSettings, shouldShowMiniTrampoline } from '../../../context/appStorage';
import { prepCategoryName, sortPrepCategories } from '../../../data/prepCategories';
import type { Apparatus, CoachSettings, CoachWidgetId, DockButton, FocusModeSettings, FocusWidgetId, Settings } from '../../../types';
import { isAndroidApp } from '../../../utils/android';
import { hasFocusDndAccess, requestFocusDndAccess } from '../../../utils/focusNative';
import { fmt } from '../../../utils/search';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { GymnasticsGripIcon } from '../../common/GymnasticsGripIcon';
import { PrepIcon } from '../../common/PrepIcon';
import { ActionRow, DockReorderEditor, SettingsSection, SubSection, ToggleRow, VisibilityTileButton, type DockEditorItem } from './SettingsParts';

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
  const toDockItem = (button: DockButton): DockEditorItem<DockButton> => ({
    id: button,
    label: dockLabel(button),
    tone: dockTone(button),
    icon: dockIcon(button),
    chipIcon: dockIcon(button, 14),
  });
  const dockItems = dock.map(toDockItem);
  const availableItems = available.map(toDockItem);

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
        <SubSection title={t.coach.training.notesTitle}>
          <ToggleRow
            icon={<NotebookPen size={16} />}
            tone="DAILY"
            title={t.coach.settings.showAthleteNotesTitle}
            description={t.coach.settings.showAthleteNotesHint}
            on={coachSettings.showAthleteNotesOnTile !== false}
            onToggle={() =>
              patchCoachSettings({
                showAthleteNotesOnTile: coachSettings.showAthleteNotesOnTile === false,
              })
            }
          />
        </SubSection>
      </SettingsSection>
    );
  }

  return (
    <>
      <SettingsSection icon={<LayoutGrid size={17} />} tone="COND" title={t.settings.trainingPage} defaultOpen={false}>
        <SubSection title={t.settings.dock} hint={`${t.settings.dockHint} (${fmt(t.settings.dockCount, { n: dock.length })})`}>
          <DockReorderEditor
            items={dockItems}
            available={availableItems}
            maxItems={MAX_DOCK_BUTTONS}
            dragLabel={t.common.dragToReorder}
            removeLabel={t.common.remove}
            fullLabel={t.settings.dockFull}
            resetLabel={t.settings.resetDock}
            onReorder={reorderDock}
            onRemove={(button) => patch({ trainingDockButtons: dock.filter((entry) => entry !== button) })}
            onAdd={(button) => {
              if (dock.length < MAX_DOCK_BUTTONS) patch({ trainingDockButtons: [...dock, button] });
            }}
            onReset={() =>
              patch({ trainingDockButtons: defaultDock(state.profile?.discipline ?? 'MAG', shouldShowMiniTrampoline(state.profile)) })
            }
          />
        </SubSection>

        <SubSection title={t.settings.trainingTiles} hint={t.settings.trainingTilesHint}>
          <div className="grid grid-cols-3 gap-1.5">
            {apparatusList.map((ap) => {
              const active = !hiddenApparatusSet.has(ap);
              return (
                <VisibilityTileButton
                  key={ap}
                  active={active}
                  tone={ap}
                  icon={<ApparatusIcon apparatus={ap} size={18} />}
                  label={apparatusName(ap)}
                  onToggle={() => {
                    const next = active
                      ? [...(settings.hiddenApparatus ?? []), ap]
                      : (settings.hiddenApparatus ?? []).filter((item) => item !== ap);
                    patch({ hiddenApparatus: next });
                  }}
                />
              );
            })}

            {sortPrepCategories(state.prepCategories).map((cat) => {
              const active = settings.visiblePrepCategories.includes(cat.id);
              return (
                <VisibilityTileButton
                  key={cat.id}
                  active={active}
                  tone={cat.tone}
                  icon={<PrepIcon id={cat.icon} size={18} />}
                  label={prepCategoryName(cat, lang)}
                  onToggle={() => {
                    const next = active
                      ? settings.visiblePrepCategories.filter((id) => id !== cat.id)
                      : [...settings.visiblePrepCategories, cat.id];
                    patch({ visiblePrepCategories: next });
                  }}
                />
              );
            })}

            <VisibilityTileButton
              active={showDailyLog}
              tone="DAILY"
              icon={<NotebookPen size={18} />}
              label={t.daily.title}
              onToggle={() => patch({ showDailyLog: !showDailyLog })}
            />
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

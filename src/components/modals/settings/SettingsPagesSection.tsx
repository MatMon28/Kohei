import { CalendarDays, GripVertical, LayoutGrid } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { getOrderedCoachTabs, getOrderedGymnastTabs, getVisibleCoachTabs, getVisibleGymnastTabs, TAB_TONE } from '../../../data/apparatus';
import type { PlanBlockTapBehavior, Settings, TabId } from '../../../types';
import { usePointerReorder } from '../../../utils/usePointerReorder';
import { Segmented, Switch } from '../../common/Controls';
import { TAB_ICON } from '../../common/Header';
import { SettingsSection, SubSection } from './SettingsParts';

export function SettingsPagesSection({
  patch,
}: {
  patch: (change: Partial<Settings>) => void;
}) {
  const { state, isCoach, t } = useApp();
  const { settings } = state;

  const orderedTabs: TabId[] = isCoach ? getOrderedCoachTabs(settings) : getOrderedGymnastTabs(settings);
  const visibleTabs: TabId[] = isCoach ? getVisibleCoachTabs(settings) : getVisibleGymnastTabs(settings);
  const visibleSet = new Set<TabId>(visibleTabs);

  const reorderPages = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= orderedTabs.length || to >= orderedTabs.length) return;
    const next = [...orderedTabs];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    patch({ pageOrder: next });
  };

  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(orderedTabs.length, reorderPages);

  const toggleTab = (tab: TabId) => {
    if (!isCoach && tab === 'training') return;
    const isVisible = visibleSet.has(tab);
    if (isCoach && isVisible && visibleTabs.length <= 1) return;

    const currentHidden = new Set<TabId>(settings.hiddenPages ?? []);
    if (isVisible) {
      currentHidden.add(tab);
    } else {
      currentHidden.delete(tab);
    }
    const nextHidden = Array.from(currentHidden);
    const nextPatch: Partial<Settings> = { hiddenPages: nextHidden };
    if (isCoach && tab === 'music') {
      nextPatch.coachMusicPageEnabled = !isVisible ? true : false;
    }
    patch(nextPatch);
  };

  const resetPages = () => {
    patch({ pageOrder: undefined, hiddenPages: [], coachMusicPageEnabled: true });
  };

  return (
    <SettingsSection icon={<LayoutGrid size={17} />} tone="FX" title={t.settings.pagesTitle} defaultOpen={false}>
      <p className="mb-2 text-xs text-muted">{t.settings.pagesHint}</p>
      <ol className="space-y-1.5">
        {orderedTabs.map((tab, index) => {
          const Icon = TAB_ICON[tab];
          const tone = TAB_TONE[tab];
          const isVisible = visibleSet.has(tab);
          const locked = (!isCoach && tab === 'training') || (isCoach && isVisible && visibleTabs.length <= 1);
          const dragging = dragIndex === index;
          const lockHint = !isCoach && tab === 'training' ? t.settings.pagesTrainingRequired : t.settings.pagesMinOneRequired;
          return (
            <li
              key={tab}
              ref={registerRow(index)}
              {...getRowDragProps(index)}
              className={`flex items-center gap-2 rounded-2xl bg-inset p-1.5 transition-shadow ${dragging ? 'shadow-lg ring-2 ring-tone-border' : ''}`}
            >
              <button
                type="button"
                className="kh-mini-btn !size-8 cursor-grab active:cursor-grabbing text-muted"
                aria-label={`${t.common.dragToReorder}: ${t.nav[tab]}`}
                title={t.common.dragToReorder}
                {...getHandleProps(index)}
              >
                <GripVertical size={16} />
              </button>
              <span
                className="grid size-8 flex-none place-items-center rounded-xl bg-tone text-tone-ink"
                data-tone={tone}
                data-tone-ink
              >
                <Icon size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">{t.nav[tab]}</span>
                {locked && (
                  <span className="block truncate text-[11px] text-muted">{lockHint}</span>
                )}
              </div>
              <Switch checked={isVisible} disabled={locked} label={t.nav[tab]} onChange={() => toggleTab(tab)} />
            </li>
          );
        })}
      </ol>
      <div className="mt-2.5 flex justify-end">
        <button type="button" className="kh-btn pressable" data-size="sm" onClick={resetPages}>
          {t.settings.pagesReset}
        </button>
      </div>
    </SettingsSection>
  );
}

export function SettingsPlanSection({
  patch,
}: {
  patch: (change: Partial<Settings>) => void;
}) {
  const { state, t } = useApp();
  const { settings } = state;

  return (
    <SettingsSection icon={<CalendarDays size={17} />} tone="HB" title={t.settings.planPage} defaultOpen={false}>
      <SubSection title={t.plan.tapBehaviorTitle} hint={t.plan.tapBehaviorHint}>
        <Segmented<PlanBlockTapBehavior>
          value={settings.planBlockTapBehavior ?? 'ADD'}
          label={t.plan.tapBehaviorTitle}
          className="[&>button]:!px-2 [&>button]:!text-xs"
          options={[
            { value: 'ADD', label: t.plan.tapBehaviorAdd },
            { value: 'TOGGLE', label: t.plan.tapBehaviorToggle },
          ]}
          onChange={(planBlockTapBehavior) => patch({ planBlockTapBehavior })}
        />
      </SubSection>
    </SettingsSection>
  );
}

import { ArrowDown, ArrowUp, Database, Download, Dumbbell, FileSpreadsheet, Monitor, Moon, NotebookPen, Plus, Sun, Trash2, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { apparatusMinutes, defaultDock, MAX_DOCK_BUTTONS } from '../../context/appStorage';
import { buildDemoState } from '../../data/demoData';
import { getStorageInfo, type StorageInfo } from '../../storage/repository';
import type { DockButton, Settings } from '../../types';
import { fmt } from '../../utils/search';
import { THEME_LIST } from '../../utils/themes';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Field, Segmented, Stepper, SwitchRow } from '../common/Controls';
import { Modal } from '../common/Modal';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[0.9375rem] font-extrabold tracking-tight">{title}</h3>
      <div className="space-y-3.5 rounded-[20px] border border-line p-3.5">{children}</div>
    </section>
  );
}

const formatBytes = (bytes: number | undefined): string => {
  if (bytes === undefined) return '–';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * Settings: language, colour mode, the customisable Training dock (max 6), default durations, storage info / reset,
 * and the placeholder hooks of the deferred backup / export (docs/roadmap.md).
 */
export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { state, mutate, replaceState, resetAll, t, lang, apparatusList, code, apparatusName, confirm } = useApp();
  const { settings } = state;
  const patch = (change: Partial<Settings>) => mutate((s) => ({ ...s, settings: { ...s.settings, ...change } }));
  const [info, setInfo] = useState<StorageInfo | null>(null);
  useEffect(() => { void getStorageInfo().then(setInfo); }, [state]);

  const dock = settings.trainingDockButtons;
  const candidates: DockButton[] = [...apparatusList, 'DAILY_LOG', 'CONDITIONING'];
  const available = candidates.filter((button) => !dock.includes(button));
  const dockLabel = (button: DockButton) => (button === 'DAILY_LOG' ? t.settings.DAILY_LOG : button === 'CONDITIONING' ? t.settings.CONDITIONING : code(button));
  const dockTone = (button: DockButton) => (button === 'DAILY_LOG' ? 'DAILY' : button === 'CONDITIONING' ? 'COND' : button);
  const dockIcon = (button: DockButton) => (button === 'DAILY_LOG' ? <NotebookPen size={16} /> : button === 'CONDITIONING' ? <Dumbbell size={16} /> : <ApparatusIcon apparatus={button} size={16} />);
  const moveDock = (index: number, delta: number) => {
    const next = [...dock];
    const [button] = next.splice(index, 1);
    next.splice(index + delta, 0, button);
    patch({ trainingDockButtons: next });
  };

  const records = state.skills.length + state.routines.length + state.routineAttempts.length + state.vaultAttempts.length + state.skillAttempts.length +
    state.conditioningLogs.length + state.dayMeta.length + state.competitions.length;

  const loadSample = async () => {
    if (await confirm({ title: t.confirm.sampleTitle, message: t.confirm.sampleMsg, confirmLabel: t.confirm.sampleConfirm, danger: false })) {
      replaceState(buildDemoState(state));
    }
  };
  const reset = async () => {
    if (await confirm({ title: t.confirm.resetTitle, message: t.confirm.resetMsg, confirmLabel: t.confirm.resetConfirm })) {
      onClose();
      await resetAll();
    }
  };

  return (
    <Modal title={t.settings.title} onClose={onClose} wide
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={onClose}>{t.common.done}</button>}>
      <div className="space-y-5">
        <Section title={t.settings.general}>
          <Field label={t.settings.language}>
            <Segmented value={lang} label={t.settings.language} options={[{ value: 'en', label: 'English' }, { value: 'it', label: 'Italiano' }]}
              onChange={(language) => mutate((s) => (s.profile ? { ...s, profile: { ...s.profile, language } } : s))} />
          </Field>
          <SwitchRow label={t.settings.week} checked={settings.weekStartsOnMonday} onChange={(weekStartsOnMonday) => patch({ weekStartsOnMonday })} />
        </Section>

        <Section title={t.settings.appearance}>
          <Field label={t.settings.mode}>
            <Segmented value={settings.colorMode} onChange={(colorMode) => patch({ colorMode })} label={t.settings.mode}
              options={[
                { value: 'system', label: <span className="inline-flex items-center gap-1.5"><Monitor size={15} /> {t.settings.system}</span> },
                { value: 'light', label: <span className="inline-flex items-center gap-1.5"><Sun size={15} /> {t.settings.light}</span> },
                { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Moon size={15} /> {t.settings.dark}</span> },
              ]} />
          </Field>
          <Field label={t.settings.theme} hint={t.settings.themeHint}>
            <div className="flex flex-wrap gap-1.5">
              {THEME_LIST.map((theme) => (
                <button key={theme.id} type="button" className="kh-chip pressable" aria-pressed={settings.theme === theme.id} onClick={() => patch({ theme: theme.id })}>{theme.label}</button>
              ))}
            </div>
          </Field>
        </Section>

        <Section title={t.settings.dock}>
          <p className="flex items-baseline justify-between gap-3 text-xs font-medium leading-snug text-muted">
            <span>{t.settings.dockHint}</span>
            <span className="flex-none font-extrabold tabular-nums text-ink">{fmt(t.settings.dockCount, { n: dock.length })}</span>
          </p>
          <ol className="space-y-1.5">
            {dock.map((button, index) => (
              <li key={button} className="flex items-center gap-2 rounded-2xl bg-inset p-1.5">
                <span data-tone={dockTone(button)} className="grid size-9 flex-none place-items-center rounded-full bg-tone text-tone-ink shadow-[inset_0_0_0_2px_var(--tone-border)]">{dockIcon(button)}</span>
                <span className="min-w-0 flex-1 truncate text-[0.875rem] font-bold">
                  {dockLabel(button)}{button !== 'DAILY_LOG' && button !== 'CONDITIONING' ? <span className="font-medium text-muted"> · {apparatusName(button)}</span> : null}
                </span>
                <button type="button" className="kh-mini-btn pressable !size-8" disabled={index === 0} onClick={() => moveDock(index, -1)} aria-label={`${t.common.moveUp}: ${dockLabel(button)}`}><ArrowUp size={15} /></button>
                <button type="button" className="kh-mini-btn pressable !size-8" disabled={index === dock.length - 1} onClick={() => moveDock(index, 1)} aria-label={`${t.common.moveDown}: ${dockLabel(button)}`}><ArrowDown size={15} /></button>
                <button type="button" className="kh-mini-btn pressable !size-8" disabled={dock.length === 1} onClick={() => patch({ trainingDockButtons: dock.filter((entry) => entry !== button) })} aria-label={`${t.common.remove}: ${dockLabel(button)}`}><X size={15} /></button>
              </li>
            ))}
          </ol>
          {available.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {available.map((button) => (
                <button key={button} type="button" className="kh-chip pressable" disabled={dock.length >= MAX_DOCK_BUTTONS} title={dock.length >= MAX_DOCK_BUTTONS ? t.settings.dockFull : undefined}
                  onClick={() => { if (dock.length < MAX_DOCK_BUTTONS) patch({ trainingDockButtons: [...dock, button] }); }}>
                  <Plus size={14} strokeWidth={2.8} /> {dockLabel(button)}
                </button>
              ))}
            </div>
          )}
          {dock.length >= MAX_DOCK_BUTTONS && available.length > 0 && <p className="text-xs font-medium text-muted">{t.settings.dockFull}</p>}
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => patch({ trainingDockButtons: defaultDock(state.profile?.discipline ?? 'MAG') })}>{t.settings.resetDock}</button>
        </Section>

        <Section title={t.settings.durations}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[0.875rem] font-bold">{t.settings.session}</span>
            <Stepper value={settings.defaultSessionDurationMinutes} onChange={(defaultSessionDurationMinutes) => patch({ defaultSessionDurationMinutes })} step={15} min={15} max={480} suffix={t.common.min} label={t.settings.session} />
          </div>
          <div className="kh-label !mb-0">{t.settings.perApparatus}</div>
          {apparatusList.map((apparatus) => (
            <div key={apparatus} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <span className="kh-tag !h-7 w-11 flex-none justify-center !text-[0.8125rem] font-extrabold" data-tone={apparatus}>{code(apparatus)}</span>
                <span className="truncate text-[0.8125rem] font-semibold text-muted">{apparatusName(apparatus)}</span>
              </span>
              <Stepper value={apparatusMinutes(settings, apparatus)} step={5} min={5} max={240} suffix={t.common.min} label={apparatusName(apparatus)}
                onChange={(minutes) => patch({ defaultApparatusDurationMinutes: { ...settings.defaultApparatusDurationMinutes, [apparatus]: minutes } })} />
            </div>
          ))}
        </Section>

        <Section title={t.settings.storage}>
          <p className="flex gap-2 text-xs font-medium leading-snug text-muted"><Database size={15} className="mt-px flex-none" aria-hidden="true" /> {t.settings.storageHint}</p>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[[t.settings.engine, info?.engine ?? '…'], [t.settings.used, formatBytes(info?.usedBytes)], [t.settings.records, String(records)]].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-inset px-2 py-2.5">
                <dt className="text-[0.625rem] font-extrabold uppercase tracking-[0.06em] text-muted">{label}</dt>
                <dd className="truncate text-[0.9375rem] font-extrabold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => void loadSample()}>{t.settings.loadSample}</button>
            <button type="button" className="kh-btn pressable" data-size="sm" data-variant="danger" onClick={() => void reset()}><Trash2 size={14} /> {t.settings.resetAll}</button>
          </div>
        </Section>

        {/* Deferred features: visible placeholders so the hooks exist, nothing is implemented in v1. */}
        <Section title={t.settings.backup}>
          {[[t.settings.backupJson, <Download size={16} key="json" />], [t.settings.exportXlsx, <FileSpreadsheet size={16} key="xlsx" />]].map(([label, icon]) => (
            <div key={String(label)} className="flex items-center gap-3 opacity-70" aria-disabled="true">
              <span className="grid size-9 flex-none place-items-center rounded-full bg-inset text-muted">{icon}</span>
              <span className="min-w-0 flex-1 truncate text-[0.875rem] font-bold">{label}</span>
              <span className="kh-tag flex-none">{t.common.comingSoon}</span>
            </div>
          ))}
        </Section>

        <p className="text-center text-xs font-semibold text-muted">{fmt(t.settings.version, { n: state.schemaVersion })}</p>
      </div>
    </Modal>
  );
}

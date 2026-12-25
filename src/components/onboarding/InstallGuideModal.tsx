import { useState, type ComponentType } from 'react';
import {
  Apple,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Laptop,
  Monitor,
  MoreVertical,
  Plus,
  Share,
  Smartphone,
} from 'lucide-react';
import type { Language } from '../../types';
import { cn } from '../../utils/cn';
import { detectInstallTarget, promptInstall, usePwaInstallState, type InstallTarget } from '../../utils/pwaInstall';
import { fmt } from '../../utils/search';
import { useLocale } from '../../utils/useLocale';
import { Modal } from '../common/Modal';

type IconType = ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;

const TARGET_ICONS: Record<InstallTarget, IconType> = {
  ios: Apple,
  android: Smartphone,
  desktop: Monitor,
};

const IOS_STEP_ICONS: IconType[] = [ExternalLink, Share, Plus, CheckCircle2];
const ANDROID_STEP_ICONS: IconType[] = [ExternalLink, MoreVertical, Download, CheckCircle2];
const DESKTOP_STEP_ICONS: IconType[] = [ExternalLink, Download, CheckCircle2];

interface StepListProps {
  steps: ReadonlyArray<{ title: string; body: string }>;
  icons: IconType[];
  stepPrefix: string;
}

function StepList({ steps, icons, stepPrefix }: StepListProps) {
  return (
    <ol className="mt-3.5 space-y-2">
      {steps.map((step, index) => {
        const Icon = icons[index] ?? CheckCircle2;
        return (
          <li key={step.title} className="flex gap-3 rounded-2xl border border-line bg-inset p-3">
            <span
              data-tone="FX"
              className="grid size-8 shrink-0 place-items-center rounded-xl bg-tone text-tone-ink"
            >
              <span data-tone-ink=""><Icon size={16} aria-hidden={true} /></span>
            </span>
            <div className="min-w-0">
              <p className="text-[0.6875rem] font-extrabold uppercase tracking-[0.12em] text-muted">
                {fmt(stepPrefix, { n: index + 1 })}
              </p>
              <h4 className="mt-0.5 text-sm font-extrabold leading-snug text-ink">{step.title}</h4>
              <p className="mt-0.5 text-xs font-medium leading-relaxed text-muted">{step.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Step-by-step PWA installation dialog (one-tap prompt when supported + iOS / Android / Desktop tabs).
 */
export function InstallGuideModal({
  language,
  onClose,
}: {
  language: Language;
  onClose: () => void;
}) {
  const t = useLocale(language);
  const ig = t.installGuide;
  const pwaState = usePwaInstallState();
  const [tab, setTab] = useState<InstallTarget>(() => detectInstallTarget());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'good' | 'neutral'; text: string } | null>(null);

  const canPrompt = pwaState === 'available';

  const handleInstall = async () => {
    setBusy(true);
    setMessage(null);
    const accepted = await promptInstall();
    setBusy(false);
    setMessage({
      kind: accepted ? 'good' : 'neutral',
      text: accepted ? ig.installedNow : ig.cancelled,
    });
  };

  const targetLabel = (key: InstallTarget) => {
    if (key === 'ios') return ig.ios;
    if (key === 'android') return ig.android;
    return ig.desktop;
  };

  return (
    <Modal
      title={ig.title}
      eyebrow={ig.eyebrow}
      subtitle={ig.lede}
      onClose={onClose}
      wide
      fitContent
    >
      <div className="space-y-4">
        {canPrompt ? (
          <section data-tone="FX" className="kh-tile p-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card/80 text-tone-ink">
                <span data-tone-ink=""><Download size={17} aria-hidden="true" /></span>
              </span>
              <div className="min-w-0 flex-1">
                <h3 data-tone-ink="" className="text-sm font-extrabold text-tone-ink">{ig.availableTitle}</h3>
                <p className="mt-0.5 text-xs font-medium leading-relaxed text-tone-ink/85">{ig.availableBody}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleInstall()}
                disabled={busy}
                className="kh-btn pressable w-full sm:w-auto"
                data-variant="solid"
                data-size="sm"
              >
                {busy ? ig.installing : ig.installNow}
                {!busy && <ArrowRight size={14} aria-hidden="true" />}
              </button>
            </div>
          </section>
        ) : !message ? (
          <p className="flex items-center gap-2 rounded-2xl border border-line bg-inset px-3.5 py-2.5 text-xs font-semibold text-muted">
            <ArrowRight size={14} className="shrink-0" aria-hidden="true" />
            <span>{ig.manualNote}</span>
          </p>
        ) : null}

        {message && (
          <div
            role="status"
            data-tone={message.kind === 'good' ? 'OK' : 'NEUTRAL'}
            className={cn(
              'rounded-2xl border p-3 text-xs font-bold leading-relaxed',
              message.kind === 'good'
                ? 'border-ok-border bg-ok text-ok-ink'
                : 'border-line bg-inset text-ink',
            )}
          >
            {message.text}
          </div>
        )}

        <div role="tablist" aria-label={ig.tabsLabel} className="grid grid-cols-3 gap-1.5 rounded-2xl border border-line bg-inset p-1">
          {(['ios', 'android', 'desktop'] as const).map((key) => {
            const active = tab === key;
            const Icon = TARGET_ICONS[key];
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`install-panel-${key}`}
                id={`install-tab-${key}`}
                onClick={() => { setTab(key); setMessage(null); }}
                className={cn(
                  'pressable flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition-colors',
                  active ? 'bg-ink text-on-ink' : 'text-muted hover:bg-hover hover:text-ink',
                )}
              >
                <Icon size={15} className="shrink-0" aria-hidden={true} />
                <span className="truncate">{targetLabel(key)}</span>
              </button>
            );
          })}
        </div>

        <section
          role="tabpanel"
          id={`install-panel-${tab}`}
          aria-labelledby={`install-tab-${tab}`}
          className="space-y-2.5"
        >
          {tab === 'ios' && (
            <div>
              <h3 className="text-sm font-extrabold tracking-tight text-ink">{ig.iosTitle}</h3>
              <p className="mt-0.5 text-xs font-medium leading-relaxed text-muted">{ig.iosLede}</p>
              <div className="mt-2.5 flex gap-2.5 rounded-2xl border border-line bg-inset p-3 text-xs font-medium leading-relaxed text-muted">
                <Apple size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <p>{ig.iosNote}</p>
              </div>
              <StepList steps={ig.iosSteps} icons={IOS_STEP_ICONS} stepPrefix={ig.stepPrefix} />
            </div>
          )}

          {tab === 'android' && (
            <div>
              <h3 className="text-sm font-extrabold tracking-tight text-ink">{ig.androidTitle}</h3>
              <p className="mt-0.5 text-xs font-medium leading-relaxed text-muted">{ig.androidLede}</p>
              <StepList steps={ig.androidSteps} icons={ANDROID_STEP_ICONS} stepPrefix={ig.stepPrefix} />
              <div className="mt-2.5 flex gap-2.5 rounded-2xl border border-line bg-inset p-3 text-xs font-medium leading-relaxed text-muted">
                <Smartphone size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <p>{ig.androidNote}</p>
              </div>
            </div>
          )}

          {tab === 'desktop' && (
            <div>
              <h3 className="text-sm font-extrabold tracking-tight text-ink">{ig.desktopTitle}</h3>
              <p className="mt-0.5 text-xs font-medium leading-relaxed text-muted">{ig.desktopLede}</p>
              <StepList steps={ig.desktopSteps} icons={DESKTOP_STEP_ICONS} stepPrefix={ig.stepPrefix} />
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                <div className="rounded-2xl border border-line bg-inset p-3">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-ink">
                    <Apple size={14} aria-hidden="true" /> {ig.desktopSafari}
                  </p>
                  <p className="mt-1 text-[0.6875rem] font-medium leading-relaxed text-muted">{ig.desktopSafariBody}</p>
                </div>
                <div className="rounded-2xl border border-line bg-inset p-3">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-ink">
                    <Laptop size={14} aria-hidden="true" /> {ig.desktopFirefox}
                  </p>
                  <p className="mt-1 text-[0.6875rem] font-medium leading-relaxed text-muted">{ig.desktopFirefoxBody}</p>
                </div>
              </div>
              <div className="mt-2.5 flex gap-2.5 rounded-2xl border border-line bg-inset p-3 text-xs font-medium leading-relaxed text-muted">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <p>{ig.desktopNote}</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}

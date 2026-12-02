import { useState, type ComponentType } from 'react';
import {
  Apple,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Laptop,
  LockKeyhole,
  Monitor,
  MoreVertical,
  Plus,
  Share,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { translations } from '../../i18n/translations';
import type { Language } from '../../types';
import { cn } from '../../utils/cn';
import { detectInstallTarget, promptInstall, usePwaInstallState, type InstallTarget } from '../../utils/pwaInstall';
import { fmt } from '../../utils/search';
import { Wordmark } from '../common/Brand';

type IconType = ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;

const TARGET_ICONS: Record<InstallTarget, IconType> = {
  ios: Apple,
  android: Smartphone,
  desktop: Monitor,
};

const IOS_STEP_ICONS: IconType[] = [ExternalLink, Share, Plus, CheckCircle2];
const ANDROID_STEP_ICONS: IconType[] = [ExternalLink, MoreVertical, Download, CheckCircle2];
const DESKTOP_STEP_ICONS: IconType[] = [ExternalLink, Download, CheckCircle2];
const BENEFIT_ICONS: IconType[] = [WifiOff, LockKeyhole, Smartphone];

interface StepListProps {
  steps: ReadonlyArray<{ title: string; body: string }>;
  icons: IconType[];
  stepPrefix: string;
}

function StepList({ steps, icons, stepPrefix }: StepListProps) {
  return (
    <ol className="mt-4 space-y-2.5">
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
 * First-visit PWA install instructions shown in the browser before entering Onboarding.
 * Inspired by Kakcal's landing header + InstallGuide, without any feature tour.
 */
export function PwaInstallScreen({
  language,
  onLanguageChange,
  onContinue,
}: {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onContinue: () => void;
}) {
  const t = translations[language];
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
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <Wordmark className="h-9 sm:h-10" />
          <div className="flex items-center gap-2">
            <div role="group" aria-label={ig.languageLabel} className="inline-flex rounded-full border border-line bg-card p-1">
              {(['en', 'it'] as const).map((code) => {
                const active = language === code;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onLanguageChange(code)}
                    className={cn(
                      'min-h-8 rounded-full px-2.5 text-xs font-extrabold uppercase transition-colors',
                      active ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink',
                    )}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onContinue}
              className="kh-btn pressable"
              data-variant="solid"
              data-size="sm"
            >
              <span>{ig.skipCta}</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:pt-10">
        <div className="anim-stagger space-y-5">
          <div>
            <p className="text-[0.6875rem] font-extrabold uppercase tracking-[0.16em] text-muted">{ig.eyebrow}</p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{ig.title}</h1>
            <p className="mt-2 text-sm font-medium leading-relaxed text-muted">{ig.lede}</p>
          </div>

          {canPrompt ? (
            <section data-tone="FX" className="kh-tile p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card/80 text-tone-ink">
                  <span data-tone-ink=""><Download size={18} aria-hidden="true" /></span>
                </span>
                <div className="min-w-0 flex-1">
                  <h2 data-tone-ink="" className="text-sm font-extrabold text-tone-ink">{ig.availableTitle}</h2>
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
                  ? 'border-ok-border bg-ok-bg text-ok-ink'
                  : 'border-line bg-inset text-ink',
              )}
            >
              {message.text}
            </div>
          )}

          <div role="tablist" aria-label={ig.tabsLabel} className="kh-card grid grid-cols-3 gap-1.5 p-1.5">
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
                    'pressable flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition-colors',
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
            className="kh-card p-4 sm:p-5"
          >
            {tab === 'ios' && (
              <div>
                <h2 className="text-base font-extrabold tracking-tight text-ink">{ig.iosTitle}</h2>
                <p className="mt-1 text-xs font-medium leading-relaxed text-muted">{ig.iosLede}</p>
                <div className="mt-3 flex gap-2.5 rounded-2xl border border-line bg-inset p-3 text-xs font-medium leading-relaxed text-muted">
                  <Apple size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p>{ig.iosNote}</p>
                </div>
                <StepList steps={ig.iosSteps} icons={IOS_STEP_ICONS} stepPrefix={ig.stepPrefix} />
              </div>
            )}

            {tab === 'android' && (
              <div>
                <h2 className="text-base font-extrabold tracking-tight text-ink">{ig.androidTitle}</h2>
                <p className="mt-1 text-xs font-medium leading-relaxed text-muted">{ig.androidLede}</p>
                <StepList steps={ig.androidSteps} icons={ANDROID_STEP_ICONS} stepPrefix={ig.stepPrefix} />
                <div className="mt-3 flex gap-2.5 rounded-2xl border border-line bg-inset p-3 text-xs font-medium leading-relaxed text-muted">
                  <Smartphone size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p>{ig.androidNote}</p>
                </div>
              </div>
            )}

            {tab === 'desktop' && (
              <div>
                <h2 className="text-base font-extrabold tracking-tight text-ink">{ig.desktopTitle}</h2>
                <p className="mt-1 text-xs font-medium leading-relaxed text-muted">{ig.desktopLede}</p>
                <StepList steps={ig.desktopSteps} icons={DESKTOP_STEP_ICONS} stepPrefix={ig.stepPrefix} />
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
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
                <div className="mt-3 flex gap-2.5 rounded-2xl border border-line bg-inset p-3 text-xs font-medium leading-relaxed text-muted">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p>{ig.desktopNote}</p>
                </div>
              </div>
            )}
          </section>

          <div className="grid gap-2 sm:grid-cols-3">
            {ig.benefits.map((benefit, index) => {
              const Icon = BENEFIT_ICONS[index] ?? CheckCircle2;
              return (
                <div key={benefit.title} className="kh-card p-3">
                  <span data-tone="FX" className="grid size-8 place-items-center rounded-lg bg-tone text-tone-ink">
                    <span data-tone-ink=""><Icon size={15} aria-hidden={true} /></span>
                  </span>
                  <p className="mt-2 text-xs font-extrabold text-ink">{benefit.title}</p>
                  <p className="mt-0.5 text-[0.6875rem] font-medium leading-relaxed text-muted">{benefit.body}</p>
                </div>
              );
            })}
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={onContinue}
              className="kh-btn pressable w-full"
              data-variant="tone"
              data-tone="FX"
              data-size="lg"
            >
              <span data-tone-ink="">{ig.continueCta}</span>
              <span data-tone-ink=""><ArrowRight size={20} strokeWidth={2.6} aria-hidden="true" /></span>
            </button>
            <p className="mt-3 text-center text-xs font-medium text-muted">{t.onboarding.privacy}</p>
          </div>
        </div>
      </main>
    </div>
  );
}

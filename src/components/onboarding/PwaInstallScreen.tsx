import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Download,
  Moon,
  Music,
  Sun,
  Timer,
  Trophy,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Discipline, Language } from '../../types';
import { cn } from '../../utils/cn';
import type { PreviewColorMode, PreviewProgram, PreviewSectionId } from '../../utils/previewMode';
import { useLocale } from '../../utils/useLocale';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Wordmark } from '../common/Brand';
import { InstallGuideModal } from './InstallGuideModal';
import { LandingAppFrame } from './LandingAppFrame';
import { LandingFeatureSection, type LandingSectionCopy } from './LandingFeatureSection';

type RoleTab = 'gymnast' | 'coach';

const INITIAL_SLIDES: Record<PreviewSectionId, number> = {
  'g-train': 0,
  'g-dscore': 0,
  'g-planprep': 0,
  'g-compstats': 0,
  'c-session': 0,
  'c-schedule': 0,
  'c-music': 0,
  'c-groups': 0,
};

/**
 * First-visit browser presentation page shown before Onboarding (outside standalone PWA / APK).
 * Embeds the real Kohei web app inside isolated 390px phone frames (`?preview=<section>`) with
 * live highlights so every UI or rule change in the app is reflected automatically.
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
  const { state, mutate } = useApp();
  const t = useLocale(language);
  const ig = t.installGuide;
  const ld = ig.landing;

  const [role, setRole] = useState<RoleTab>('gymnast');
  const [discipline, setDiscipline] = useState<Discipline>('MAG');
  const [program, setProgram] = useState<PreviewProgram>('COP');
  const [slides, setSlides] = useState<Record<PreviewSectionId, number>>(INITIAL_SLIDES);
  const [installOpen, setInstallOpen] = useState(false);

  const isDark = state.settings.colorMode === 'dark' || state.settings.colorMode === 'lite-dark';
  const previewMode: PreviewColorMode = isDark ? 'dark' : 'light';
  const toggleColorMode = () => {
    mutate((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: 'classic',
        colorMode: isDark ? 'light' : 'dark',
      },
    }));
  };

  const setSlide = (key: PreviewSectionId, next: number) => {
    setSlides((prev) => (prev[key] === next ? prev : { ...prev, [key]: next }));
  };

  const sectionCopy: LandingSectionCopy = {
    swipeHint: ld.swipeHint,
    prevSlide: ld.prevSlide,
    nextSlide: ld.nextSlide,
    fullViewTitle: ld.fullViewTitle,
    fullViewDesc: ld.fullViewDesc,
    replayHighlights: ld.replayHighlights,
  };

  const gs = ld.gymSections;
  const cs = ld.coachSections;

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      {/* Sticky Header: Wordmark, Light/Dark, EN/IT, Install modal trigger, Open app */}
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2.5">
          <Wordmark className="h-8 shrink-0 sm:h-9" />
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleColorMode}
              aria-label={isDark ? ld.themeToLight : ld.themeToDark}
              title={isDark ? ld.themeToLight : ld.themeToDark}
              className="kh-icon-btn pressable !size-9"
            >
              {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>

            <div role="group" aria-label={ig.languageLabel} className="inline-flex rounded-full border border-line bg-card p-0.5">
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
              data-tone="FX"
              onClick={() => setInstallOpen(true)}
              className="kh-btn pressable"
              data-variant="tone"
              data-size="sm"
            >
              <span data-tone-ink=""><Download size={15} aria-hidden="true" /></span>
              <span data-tone-ink="">{ld.installBtn}</span>
            </button>

            <button
              type="button"
              onClick={onContinue}
              className="kh-btn pressable hidden sm:inline-flex"
              data-variant="solid"
              data-size="sm"
            >
              <span>{ig.skipCta}</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-2.5 pb-16 pt-6 sm:space-y-8 sm:px-4 sm:pt-8">
        {/* Compact Hero + prominent Install CTA */}
        <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">
              {ld.heroTitle}
            </h1>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-muted">
              {ld.heroSub}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              data-tone="FX"
              onClick={() => setInstallOpen(true)}
              className="kh-btn pressable flex-1 sm:flex-none"
              data-variant="tone"
              data-size="lg"
            >
              <span data-tone-ink=""><Download size={18} aria-hidden="true" /></span>
              <span data-tone-ink="">{ld.installCta}</span>
            </button>
            <button
              type="button"
              onClick={onContinue}
              className="kh-btn pressable flex-1 sm:flex-none"
              data-variant="solid"
              data-size="lg"
            >
              <span>{ig.continueCta}</span>
              <ArrowRight size={17} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Gymnast | Coach switcher (+ MAG | WAG switcher when in Gymnast view) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div role="tablist" aria-label={ld.modeLabel} className="inline-flex rounded-full border border-line bg-card p-1">
            {([
              ['gymnast', t.onboarding.roleGymnast],
              ['coach', t.onboarding.roleCoach],
            ] as const).map(([key, label]) => {
              const active = role === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRole(key)}
                  className={cn(
                    'pressable min-h-9 rounded-full px-5 text-sm font-extrabold transition-colors',
                    active ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {role === 'gymnast' && (
            <div role="group" aria-label={t.discipline.title} className="inline-flex rounded-full border border-line bg-card p-1">
              {(['MAG', 'WAG'] as const).map((d) => {
                const active = discipline === d;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDiscipline(d)}
                    className={cn(
                      'pressable min-h-8 rounded-full px-3.5 text-xs font-extrabold transition-colors',
                      active ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink',
                    )}
                  >
                    {t.discipline[d]}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Vertically Scrollable Stack of Real Embedded App Sections */}
        {role === 'gymnast' ? (
          <div key="gymnast" className="space-y-6 sm:space-y-7">
            <LandingFeatureSection
              id="landing-gym-training"
              numberLabel="01"
              tier="primary"
              tone="FX"
              icon={<ApparatusIcon apparatus="FX" size={20} />}
              title={gs.training.title}
              subtitle={gs.training.sub}
              slides={[
                { title: gs.training.s1Title, desc: gs.training.s1Desc },
                { title: gs.training.s2Title, desc: gs.training.s2Desc },
                { title: gs.training.s3Title, desc: gs.training.s3Desc },
              ]}
              slide={slides['g-train']}
              onSlideChange={(next) => setSlide('g-train', next)}
              copy={sectionCopy}
            >
              <LandingAppFrame
                section="g-train"
                title={gs.training.title}
                language={language}
                mode={previewMode}
                discipline={discipline}
                program={program}
                slide={slides['g-train']}
                eager
              />
            </LandingFeatureSection>

            <LandingFeatureSection
              id="landing-gym-dscore"
              numberLabel="02"
              tier="primary"
              tone="BB"
              icon={<ApparatusIcon apparatus="BB" size={20} />}
              title={gs.dscore.title}
              subtitle={gs.dscore.sub}
              slides={[
                { title: gs.dscore.s1Title, desc: gs.dscore.s1Desc },
                { title: gs.dscore.s2Title, desc: gs.dscore.s2Desc },
                { title: gs.dscore.s3Title, desc: gs.dscore.s3Desc },
              ]}
              slide={slides['g-dscore']}
              onSlideChange={(next) => setSlide('g-dscore', next)}
              copy={sectionCopy}
              controlsExtra={(
                <div role="group" aria-label={t.onboarding.regionalProgram} className="inline-flex rounded-full border border-line bg-inset p-1">
                  {([
                    ['COP', ld.programCop],
                    ['FGI_GOLD', ld.programFgiGold],
                    ['FGI_SILVER', ld.programFgiSilver],
                  ] as const).map(([id, label]) => {
                    const active = program === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setProgram(id)}
                        className={cn(
                          'pressable min-h-8 rounded-full px-3 text-xs font-extrabold transition-colors',
                          active ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink',
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            >
              <LandingAppFrame
                section="g-dscore"
                title={gs.dscore.title}
                language={language}
                mode={previewMode}
                discipline={discipline}
                program={program}
                slide={slides['g-dscore']}
              />
            </LandingFeatureSection>

            <LandingFeatureSection
              id="landing-gym-planprep"
              numberLabel="03"
              tier="secondary"
              tone="COND"
              icon={<Calendar size={17} aria-hidden="true" />}
              title={gs.planPrep.title}
              subtitle={gs.planPrep.sub}
              slides={[
                { title: gs.planPrep.s1Title, desc: gs.planPrep.s1Desc },
                { title: gs.planPrep.s2Title, desc: gs.planPrep.s2Desc },
                { title: gs.planPrep.s3Title, desc: gs.planPrep.s3Desc },
              ]}
              slide={slides['g-planprep']}
              onSlideChange={(next) => setSlide('g-planprep', next)}
              copy={sectionCopy}
            >
              <LandingAppFrame
                section="g-planprep"
                title={gs.planPrep.title}
                language={language}
                mode={previewMode}
                discipline={discipline}
                program={program}
                slide={slides['g-planprep']}
              />
            </LandingFeatureSection>

            <LandingFeatureSection
              id="landing-gym-compstats"
              numberLabel="04"
              tier="secondary"
              tone="VT"
              icon={<Trophy size={17} aria-hidden="true" />}
              title={gs.compStats.title}
              subtitle={gs.compStats.sub}
              slides={[
                { title: gs.compStats.s1Title, desc: gs.compStats.s1Desc },
                { title: gs.compStats.s2Title, desc: gs.compStats.s2Desc },
                { title: gs.compStats.s3Title, desc: gs.compStats.s3Desc },
              ]}
              slide={slides['g-compstats']}
              onSlideChange={(next) => setSlide('g-compstats', next)}
              copy={sectionCopy}
            >
              <LandingAppFrame
                section="g-compstats"
                title={gs.compStats.title}
                language={language}
                mode={previewMode}
                discipline={discipline}
                program={program}
                slide={slides['g-compstats']}
              />
            </LandingFeatureSection>
          </div>
        ) : (
          <div key="coach" className="space-y-6 sm:space-y-7">
            <LandingFeatureSection
              id="landing-coach-session"
              numberLabel="01"
              tier="primary"
              tone="FX"
              icon={<Timer size={20} aria-hidden="true" />}
              title={cs.session.title}
              subtitle={cs.session.sub}
              slides={[
                { title: cs.session.s1Title, desc: cs.session.s1Desc },
                { title: cs.session.s2Title, desc: cs.session.s2Desc },
                { title: cs.session.s3Title, desc: cs.session.s3Desc },
              ]}
              slide={slides['c-session']}
              onSlideChange={(next) => setSlide('c-session', next)}
              copy={sectionCopy}
            >
              <LandingAppFrame
                section="c-session"
                title={cs.session.title}
                language={language}
                mode={previewMode}
                discipline={discipline}
                program={program}
                slide={slides['c-session']}
                eager
              />
            </LandingFeatureSection>

            <LandingFeatureSection
              id="landing-coach-schedule"
              numberLabel="02"
              tier="primary"
              tone="SR"
              icon={<Calendar size={20} aria-hidden="true" />}
              title={cs.schedule.title}
              subtitle={cs.schedule.sub}
              slides={[
                { title: cs.schedule.s1Title, desc: cs.schedule.s1Desc },
                { title: cs.schedule.s2Title, desc: cs.schedule.s2Desc },
                { title: cs.schedule.s3Title, desc: cs.schedule.s3Desc },
              ]}
              slide={slides['c-schedule']}
              onSlideChange={(next) => setSlide('c-schedule', next)}
              copy={sectionCopy}
            >
              <LandingAppFrame
                section="c-schedule"
                title={cs.schedule.title}
                language={language}
                mode={previewMode}
                discipline={discipline}
                program={program}
                slide={slides['c-schedule']}
              />
            </LandingFeatureSection>

            <LandingFeatureSection
              id="landing-coach-music"
              numberLabel="03"
              tier="primary"
              tone="CORAL"
              icon={<Music size={20} aria-hidden="true" />}
              title={cs.music.title}
              subtitle={cs.music.sub}
              slides={[
                { title: cs.music.s1Title, desc: cs.music.s1Desc },
                { title: cs.music.s2Title, desc: cs.music.s2Desc },
                { title: cs.music.s3Title, desc: cs.music.s3Desc },
              ]}
              slide={slides['c-music']}
              onSlideChange={(next) => setSlide('c-music', next)}
              copy={sectionCopy}
            >
              <LandingAppFrame
                section="c-music"
                title={cs.music.title}
                language={language}
                mode={previewMode}
                discipline={discipline}
                program={program}
                slide={slides['c-music']}
              />
            </LandingFeatureSection>

            <LandingFeatureSection
              id="landing-coach-groups"
              numberLabel="04"
              tier="secondary"
              tone="PB"
              icon={<Users size={17} aria-hidden="true" />}
              title={cs.groups.title}
              subtitle={cs.groups.sub}
              slides={[
                { title: cs.groups.s1Title, desc: cs.groups.s1Desc },
                { title: cs.groups.s2Title, desc: cs.groups.s2Desc },
                { title: cs.groups.s3Title, desc: cs.groups.s3Desc },
              ]}
              slide={slides['c-groups']}
              onSlideChange={(next) => setSlide('c-groups', next)}
              copy={sectionCopy}
            >
              <LandingAppFrame
                section="c-groups"
                title={cs.groups.title}
                language={language}
                mode={previewMode}
                discipline={discipline}
                program={program}
                slide={slides['c-groups']}
              />
            </LandingFeatureSection>
          </div>
        )}

        {/* Closing CTA */}
        <section className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
          <button
            type="button"
            data-tone="FX"
            onClick={() => setInstallOpen(true)}
            className="kh-btn pressable flex-1 sm:flex-none"
            data-variant="tone"
            data-size="lg"
          >
            <span data-tone-ink=""><Download size={18} aria-hidden="true" /></span>
            <span data-tone-ink="">{ld.installCta}</span>
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="kh-btn pressable flex-1 sm:flex-none"
            data-variant="solid"
            data-size="lg"
          >
            <span>{ig.skipCta}</span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>
        </section>
      </main>

      {installOpen && (
        <InstallGuideModal language={language} onClose={() => setInstallOpen(false)} />
      )}
    </div>
  );
}

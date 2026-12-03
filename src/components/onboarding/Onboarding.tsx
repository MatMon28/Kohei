import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { defaultSettings } from '../../context/appStorage';
import { APPARATUS, DISCIPLINE_APPARATUS } from '../../data/apparatus';
import { buildDemoState } from '../../data/demoData';
import { translations } from '../../i18n/translations';
import type { Category, Discipline, GymnastProfile, Language } from '../../types';
import { uid } from '../../utils/ids';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Wordmark } from '../common/Brand';
import { Field, Segmented } from '../common/Controls';

/** One-screen first-launch setup: language, athlete name, discipline and category, then straight into Training. */
export function Onboarding({ initialLanguage }: { initialLanguage?: Language } = {}) {
  const { state, replaceState } = useApp();
  const [language, setLanguage] = useState<Language>(() => initialLanguage ?? (navigator.language?.toLowerCase().startsWith('it') ? 'it' : 'en'));
  const [name, setName] = useState('');
  const [discipline, setDiscipline] = useState<Discipline>('MAG');
  const [category, setCategory] = useState<Category>('SENIOR');
  const t = translations[language];

  const start = (withSample: boolean) => {
    const profile: GymnastProfile = {
      id: uid(), name: name.trim(), discipline, category, language, defaultNailedRule: 'NO_FALL', onboardingCompleted: true,
    };
    const settings = {
      ...defaultSettings(discipline),
      theme: state.settings.theme,
      monoHue: state.settings.monoHue,
      colorMode: state.settings.colorMode,
    };
    const base = { ...state, profile, settings };
    replaceState(withSample ? buildDemoState(base) : base);
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-8">
      <div className="anim-stagger">
        <div className="mb-6 text-center">
          <Wordmark className="h-16 sm:h-20 mx-auto" />
          <p className="mt-3 text-[0.9375rem] font-semibold text-muted">{t.onboarding.tagline}</p>
        </div>

        <div className="mb-4 flex justify-center gap-1.5" aria-hidden="true">
          {DISCIPLINE_APPARATUS[discipline].map((apparatus) => (
            <span key={apparatus} data-tone={apparatus} className="kh-dock-btn">
              <ApparatusIcon apparatus={apparatus} size={18} />
              <span>{APPARATUS[apparatus].code[language]}</span>
            </span>
          ))}
        </div>

        <form className="kh-card space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); start(false); }}>
          <Field label={t.onboarding.language}>
            <Segmented value={language} onChange={setLanguage} label={t.onboarding.language}
              options={[{ value: 'en', label: 'English' }, { value: 'it', label: 'Italiano' }]} />
          </Field>
          <Field label={t.onboarding.athleteName}>
            <input className="kh-input" value={name} onChange={(event) => setName(event.target.value)} placeholder={t.onboarding.namePlaceholder}
              autoComplete="given-name" maxLength={40} aria-label={t.onboarding.athleteName} />
          </Field>
          <Field label={t.discipline.title}>
            <Segmented value={discipline} onChange={setDiscipline} label={t.discipline.title}
              options={[{ value: 'MAG', label: <span className="flex flex-col items-center py-1.5 leading-tight"><span className="font-extrabold">{t.discipline.MAG}</span><span className="text-[0.6875rem] font-semibold opacity-80">{t.discipline.MAGLong}</span></span> }, { value: 'WAG', label: <span className="flex flex-col items-center py-1.5 leading-tight"><span className="font-extrabold">{t.discipline.WAG}</span><span className="text-[0.6875rem] font-semibold opacity-80">{t.discipline.WAGLong}</span></span> }]} />
          </Field>
          <Field label={t.category.title}>
            <Segmented value={category} onChange={setCategory} label={t.category.title}
              options={[{ value: 'SENIOR', label: t.category.SENIOR }, { value: 'JUNIOR', label: t.category.JUNIOR }]} />
          </Field>
          <button type="submit" className="kh-btn pressable w-full" data-variant="tone" data-tone="FX" data-size="lg">
            {t.onboarding.start} <ArrowRight size={20} strokeWidth={2.6} />
          </button>
          <button type="button" className="kh-btn pressable w-full" data-size="sm" onClick={() => start(true)}>{t.onboarding.sample}</button>
        </form>

        <p className="mt-4 text-center text-xs font-medium text-muted">{t.onboarding.privacy}</p>
      </div>
    </main>
  );
}

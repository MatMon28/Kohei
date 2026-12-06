import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { defaultSettings } from '../../context/appStorage';
import { APPARATUS, DISCIPLINE_APPARATUS } from '../../data/apparatus';
import { defaultCoachPlaces } from '../../data/coachDefaults';
import { translations } from '../../i18n/translations';
import type { Category, CoachPerson, Discipline, GymnastProfile, Language, ProfileRole } from '../../types';
import { uid } from '../../utils/ids';
import { initialsOf } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Wordmark } from '../common/Brand';
import { Field, Segmented } from '../common/Controls';

/** One-screen first-launch setup: role (Gymnast / Coach), language, name, and optional sample data. */
export function Onboarding({ initialLanguage }: { initialLanguage?: Language } = {}) {
  const { state, replaceState } = useApp();
  const [role, setRole] = useState<ProfileRole>('GYMNAST');
  const [language, setLanguage] = useState<Language>(() => initialLanguage ?? (navigator.language?.toLowerCase().startsWith('it') ? 'it' : 'en'));
  const [name, setName] = useState('');
  const [discipline, setDiscipline] = useState<Discipline>('MAG');
  const [category, setCategory] = useState<Category>('SENIOR');
  const [busy, setBusy] = useState(false);
  const t = translations[language];

  const start = async (withSample: boolean) => {
    if (busy) return;
    const profile: GymnastProfile = {
      id: uid(),
      role,
      name: name.trim() || (role === 'COACH' ? (language === 'it' ? 'Coach' : 'Coach') : ''),
      discipline,
      category,
      language,
      onboardingCompleted: true,
    };
    const settings = {
      ...defaultSettings(discipline),
      theme: state.settings.theme,
      monoHue: state.settings.monoHue,
      colorMode: state.settings.colorMode,
    };
    const base = { ...state, profile, settings };

    if (role === 'COACH') {
      if (withSample) {
        setBusy(true);
        try {
          const { buildCoachDemoState } = await import('../../data/coachDemoData');
          replaceState(buildCoachDemoState(base));
        } finally {
          setBusy(false);
        }
      } else {
        const me: CoachPerson = {
          id: 'coach_me',
          name: profile.name || 'Coach',
          initials: initialsOf(profile.name || 'Coach'),
          role: language === 'it' ? 'Allenatore Capo' : 'Head Coach',
          tone: 'FX',
          isMe: true,
          updatedAt: new Date().toISOString(),
        };
        replaceState({
          ...base,
          coachPeople: [me],
          coachPlaces: defaultCoachPlaces(language),
        });
      }
      return;
    }

    if (withSample) {
      setBusy(true);
      try {
        const { buildDemoState } = await import('../../data/demoData');
        replaceState(buildDemoState(base));
      } finally {
        setBusy(false);
      }
      return;
    }

    replaceState(base);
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
          <Field label={t.onboarding.role}>
            <Segmented
              value={role}
              onChange={setRole}
              label={t.onboarding.role}
              options={[
                { value: 'GYMNAST', label: t.onboarding.roleGymnast },
                { value: 'COACH', label: t.onboarding.roleCoach },
              ]}
            />
          </Field>

          <Field label={t.onboarding.language}>
            <Segmented value={language} onChange={setLanguage} label={t.onboarding.language}
              options={[{ value: 'en', label: 'English' }, { value: 'it', label: 'Italiano' }]} />
          </Field>

          <Field label={role === 'COACH' ? t.onboarding.coachName : t.onboarding.athleteName}>
            <input
              className="kh-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={role === 'COACH' ? t.onboarding.coachNamePlaceholder : t.onboarding.namePlaceholder}
              autoComplete="given-name"
              maxLength={40}
              aria-label={role === 'COACH' ? t.onboarding.coachName : t.onboarding.athleteName}
            />
          </Field>

          {role === 'GYMNAST' && (
            <>
              <Field label={t.discipline.title}>
                <Segmented value={discipline} onChange={setDiscipline} label={t.discipline.title}
                  options={[{ value: 'MAG', label: <span className="flex flex-col items-center py-1.5 leading-tight"><span className="font-extrabold">{t.discipline.MAG}</span><span className="text-[0.6875rem] font-semibold opacity-80">{t.discipline.MAGLong}</span></span> }, { value: 'WAG', label: <span className="flex flex-col items-center py-1.5 leading-tight"><span className="font-extrabold">{t.discipline.WAG}</span><span className="text-[0.6875rem] font-semibold opacity-80">{t.discipline.WAGLong}</span></span> }]} />
              </Field>
              <Field label={t.category.title}>
                <Segmented value={category} onChange={setCategory} label={t.category.title}
                  options={[{ value: 'SENIOR', label: t.category.SENIOR }, { value: 'JUNIOR', label: t.category.JUNIOR }]} />
              </Field>
            </>
          )}

          <button type="submit" className="kh-btn pressable w-full" data-variant="tone" data-tone="FX" data-size="lg" disabled={busy}>
            {role === 'COACH' ? t.onboarding.startCoach : t.onboarding.start} <ArrowRight size={20} strokeWidth={2.6} />
          </button>
          <button type="button" className="kh-btn pressable w-full" data-size="sm" disabled={busy} onClick={() => void start(true)}>
            {role === 'COACH' ? t.onboarding.sampleCoach : t.onboarding.sample}
          </button>
        </form>

        <p className="mt-4 text-center text-xs font-medium text-muted">{t.onboarding.privacy}</p>
      </div>
    </main>
  );
}

import { ArrowRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { defaultSettings, isGoldAllieveProfile, shouldShowMiniTrampoline } from '../../context/appStorage';
import { DISCIPLINE_APPARATUS } from '../../data/apparatus';
import { defaultCoachPlaces } from '../../data/coachDefaults';
import { useLocale } from '../../utils/useLocale';
import type {
  Category, CoachPerson, CompetitionTrack, Discipline, GamGoldLevel, GamSilverAgeGroup, GamSilverLevel,
  GoldLevelId, GoldProgram, GymnastProfile, Language, ProfileRole, RegionalProgram, SilverAgeGroup, SilverLevelId,
} from '../../types';
import { uid } from '../../utils/ids';
import { initialsOf } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Wordmark } from '../common/Brand';
import { Field, Segmented } from '../common/Controls';
import { gamAgeGroupToCategory } from '../common/GamProfileFields';
import { SilverProfileFields } from '../common/SilverProfileFields';
import { startCoachIntroTour } from '../coach/coachTourState';
import { startGymnastIntroTour } from './gymnastTourState';

/** One-screen first-launch setup: role (Gymnast / Coach), language, name, and optional sample data. */
export function Onboarding({ initialLanguage }: { initialLanguage?: Language } = {}) {
  const { state, replaceState } = useApp();
  const [role, setRole] = useState<ProfileRole>('GYMNAST');
  const [language, setLanguage] = useState<Language>(() => initialLanguage ?? 'it');
  const [name, setName] = useState('');
  const [discipline, setDiscipline] = useState<Discipline>('MAG');
  const [regionalProgram, setRegionalProgram] = useState<RegionalProgram>(() => ((initialLanguage ?? 'it') === 'it' ? 'FGI' : 'NONE'));
  const [category, setCategory] = useState<Category>('SENIOR');
  const [track, setTrack] = useState<CompetitionTrack>('GOLD');
  const [silverLevel, setSilverLevel] = useState<SilverLevelId>('LA_BASE');
  const [silverAgeGroup, setSilverAgeGroup] = useState<SilverAgeGroup>('A3_A5');
  const [goldProgram, setGoldProgram] = useState<GoldProgram>('AVANZATO');
  const [goldLevel, setGoldLevel] = useState<GoldLevelId>('AVANZATO_L1');
  const [gamGoldLevel, setGamGoldLevel] = useState<GamGoldLevel>('A1');
  const [gamSilverLevel, setGamSilverLevel] = useState<GamSilverLevel>('LA');
  const [gamSilverAgeGroup, setGamSilverAgeGroup] = useState<GamSilverAgeGroup>('A3');
  const [busy, setBusy] = useState(false);
  const programTouchedRef = useRef(false);
  const t = useLocale(language);

  const handleLanguageChange = (nextLanguage: Language) => {
    setLanguage(nextLanguage);
    if (!programTouchedRef.current) {
      setRegionalProgram(nextLanguage === 'it' ? 'FGI' : 'NONE');
    }
  };

  const isFgi = regionalProgram !== 'NONE';
  const isWagSilver = role === 'GYMNAST' && isFgi && discipline === 'WAG' && track === 'SILVER';
  const isGoldAllieve = role === 'GYMNAST' && isFgi && discipline === 'WAG' && track === 'GOLD' && category === 'ALLIEVE';
  const isGamSilver = role === 'GYMNAST' && isFgi && discipline === 'MAG' && track === 'SILVER';
  const isGamGoldAllievi = role === 'GYMNAST' && isFgi && discipline === 'MAG' && track === 'GOLD' && category === 'ALLIEVE';
  const showGamMt = isGamSilver && (gamSilverLevel === 'LA' || gamSilverLevel === 'LB' || gamSilverLevel === 'LC');
  const profileTone = role === 'COACH' ? 'FX' : discipline === 'MAG' ? 'SR' : 'BB';

  const start = async (withSample: boolean) => {
    if (busy) return;
    const finalCategory: Category =
      regionalProgram === 'NONE'
        ? (category === 'ALLIEVE' ? 'SENIOR' : category)
        : isGamSilver
          ? gamAgeGroupToCategory(gamSilverAgeGroup)
          : category;
    const profile: GymnastProfile = {
      id: uid(),
      role,
      name: name.trim() || (role === 'COACH' ? (language === 'it' ? 'Coach' : 'Coach') : ''),
      discipline,
      category: finalCategory,
      language,
      ...(role === 'GYMNAST'
        ? regionalProgram === 'NONE'
          ? { regionalProgram: 'NONE' as const, track: 'GOLD' as const }
          : {
              regionalProgram: 'FGI' as const,
              ...(discipline === 'WAG'
                ? isWagSilver
                  ? { track: 'SILVER' as const, silverLevel, silverAgeGroup }
                  : isGoldAllieve
                    ? { track: 'GOLD' as const, goldProgram, goldLevel }
                    : { track: 'GOLD' as const }
                : isGamSilver
                  ? { track: 'SILVER' as const, gamSilverLevel, gamSilverAgeGroup }
                  : isGamGoldAllievi
                    ? { track: 'GOLD' as const, gamGoldLevel }
                    : { track: 'GOLD' as const }),
            }
        : {}),
      onboardingCompleted: true,
    };
    const settings = {
      ...defaultSettings(
        discipline,
        regionalProgram !== 'NONE' && isGoldAllieveProfile(profile),
        regionalProgram !== 'NONE' && shouldShowMiniTrampoline(profile),
      ),
      theme: state.settings.theme,
      monoHue: state.settings.monoHue,
      colorMode: state.settings.colorMode,
    };
    const base = { ...state, profile, settings };

    if (role === 'COACH') {
      if (withSample) {
        setBusy(true);
        try {
          const { buildCoachDemoState, seedCoachDemoAudio } = await import('../../data/coachDemoData');
          const demo = await seedCoachDemoAudio(buildCoachDemoState(base));
          replaceState(demo);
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
        startCoachIntroTour();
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

    startGymnastIntroTour();
    replaceState({
      ...base,
      settings: {
        ...base.settings,
        hiddenPages: ['plan', 'prep', 'competition'],
      },
    });
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-8">
      <div className="anim-stagger">
        <div className="mb-2 flex justify-end">
          <Segmented
            value={language}
            onChange={handleLanguageChange}
            label={t.onboarding.language}
            variant="pill"
            tone={profileTone}
            className="!p-0.5"
            options={[
              { value: 'en', label: 'EN', ariaLabel: 'English', className: '!min-h-8 !px-3 !text-xs' },
              { value: 'it', label: 'IT', ariaLabel: 'Italiano', className: '!min-h-8 !px-3 !text-xs' },
            ]}
          />
        </div>

        <div className="mb-6 text-center">
          <Wordmark className="h-16 sm:h-20 mx-auto" />
          <p className="mt-3 text-[0.9375rem] font-semibold text-muted">{t.onboarding.tagline}</p>
        </div>

        <div className="mb-4 flex justify-center gap-1.5" aria-hidden="true">
          {DISCIPLINE_APPARATUS[discipline]
            .filter((apparatus) => (apparatus !== 'SB' || isGoldAllieve) && (apparatus !== 'MT' || showGamMt))
            .map((apparatus) => (
              <span key={apparatus} data-tone={apparatus} className="kh-dock-btn">
                <ApparatusIcon apparatus={apparatus} size={18} />
              </span>
            ))}
        </div>

        <form className="kh-card space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); start(false); }}>
          <Segmented
            value={role}
            onChange={setRole}
            label={t.onboarding.role}
            tone={profileTone}
            options={[
              { value: 'GYMNAST', label: t.onboarding.roleGymnast },
              { value: 'COACH', label: t.onboarding.roleCoach },
            ]}
          />

          <input
            className="kh-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t.onboarding.yourNamePlaceholder}
            autoComplete="given-name"
            maxLength={40}
            aria-label={t.onboarding.yourNamePlaceholder}
          />

          {role === 'GYMNAST' && (
            <>
              <Field label={t.discipline.title}>
                <Segmented
                  value={discipline}
                  onChange={setDiscipline}
                  label={t.discipline.title}
                  tone={profileTone}
                  options={[{ value: 'MAG', label: <span className="flex flex-col items-center py-1.5 leading-tight"><span className="font-extrabold">{t.discipline.MAG}</span><span className="text-[0.6875rem] font-semibold opacity-80">{t.discipline.MAGLong}</span></span> }, { value: 'WAG', label: <span className="flex flex-col items-center py-1.5 leading-tight"><span className="font-extrabold">{t.discipline.WAG}</span><span className="text-[0.6875rem] font-semibold opacity-80">{t.discipline.WAGLong}</span></span> }]}
                />
              </Field>
              <SilverProfileFields
                language={language}
                discipline={discipline}
                regionalProgram={regionalProgram}
                category={category}
                track={track}
                silverLevel={silverLevel}
                silverAgeGroup={silverAgeGroup}
                goldProgram={goldProgram}
                goldLevel={goldLevel}
                gamGoldLevel={gamGoldLevel}
                gamSilverLevel={gamSilverLevel}
                gamSilverAgeGroup={gamSilverAgeGroup}
                tone={profileTone}
                onChange={(patch) => {
                  if (patch.regionalProgram !== undefined) {
                    programTouchedRef.current = true;
                    setRegionalProgram(patch.regionalProgram);
                  }
                  if (patch.category !== undefined) setCategory(patch.category);
                  if (patch.track !== undefined) setTrack(patch.track);
                  if (patch.silverLevel !== undefined) setSilverLevel(patch.silverLevel);
                  if (patch.silverAgeGroup !== undefined) setSilverAgeGroup(patch.silverAgeGroup);
                  if (patch.goldProgram !== undefined) setGoldProgram(patch.goldProgram);
                  if (patch.goldLevel !== undefined) setGoldLevel(patch.goldLevel);
                  if (patch.gamGoldLevel !== undefined) setGamGoldLevel(patch.gamGoldLevel);
                  if (patch.gamSilverLevel !== undefined) setGamSilverLevel(patch.gamSilverLevel);
                  if (patch.gamSilverAgeGroup !== undefined) setGamSilverAgeGroup(patch.gamSilverAgeGroup);
                }}
              />
            </>
          )}

          <button type="submit" className="kh-btn pressable w-full" data-variant="tone" data-tone={profileTone} data-size="lg" disabled={busy}>
            {role === 'COACH' ? t.onboarding.startCoach : t.onboarding.start} <ArrowRight size={20} strokeWidth={2.6} />
          </button>
          <button type="button" className="kh-btn pressable w-full" data-size="sm" disabled={busy} onClick={() => void start(true)}>
            {role === 'COACH' ? t.onboarding.sampleCoach : t.onboarding.sample}
          </button>
        </form>
      </div>
    </main>
  );
}

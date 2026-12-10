import { ArrowLeftRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { defaultDock, defaultSettings, emptyState, isGoldAllieveProfile } from '../../context/appStorage';
import { defaultCoachPlaces } from '../../data/coachDefaults';
import { buildCoachDemoState } from '../../data/coachDemoData';
import { buildDemoState } from '../../data/demoData';
import type { Category, CoachPerson, CompetitionTrack, Discipline, GoldLevelId, GoldProgram, GymnastProfile, SilverAgeGroup, SilverLevelId } from '../../types';
import { uid } from '../../utils/ids';
import { initialsOf } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Field, Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';
import { categoryToDefaultAgeGroup, SilverProfileFields } from '../common/SilverProfileFields';

/** Profile: Gymnast or Coach details + creating/switching to the second profile type. */
export function ProfileModal({ onClose }: { onClose: () => void }) {
  const { state, isCoach, profiles, switchProfile, createSecondProfile, mutate, t, lang, apparatusList } = useApp();
  const profile = state.profile;
  const [addingOther, setAddingOther] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDisc, setNewDisc] = useState<Discipline>('MAG');
  const [newCat, setNewCat] = useState<Category>('SENIOR');
  const [newTrack, setNewTrack] = useState<CompetitionTrack>('GOLD');
  const [newSilverLevel, setNewSilverLevel] = useState<SilverLevelId>('LA_BASE');
  const [newSilverAge, setNewSilverAge] = useState<SilverAgeGroup>('A3_A5');
  const [newGoldProgram, setNewGoldProgram] = useState<GoldProgram>('AVANZATO');
  const [newGoldLevel, setNewGoldLevel] = useState<GoldLevelId>('AVANZATO_L1');

  if (!profile) return null;

  const otherProfile = profiles.find((p) => p.id !== profile.id);
  const profileTone = isCoach ? 'FX' : profile.discipline === 'MAG' ? 'SR' : 'BB';
  const newProfileTone = newDisc === 'MAG' ? 'SR' : 'BB';
  const patch = (change: Partial<GymnastProfile>) =>
    mutate((s) => {
      if (!s.profile) return s;
      const nextProfile = { ...s.profile, ...change };
      let nextPeople = s.coachPeople;
      if (change.name !== undefined && isCoach) {
        const trimmed = change.name.trim();
        nextPeople = s.coachPeople.map((p) =>
          p.isMe ? { ...p, name: trimmed || p.name, initials: initialsOf(trimmed || p.name), updatedAt: new Date().toISOString() } : p,
        );
      }
      const wasGoldAllieve = isGoldAllieveProfile(s.profile);
      const isNowGoldAllieve = isGoldAllieveProfile(nextProfile);
      let nextSettings = s.settings;
      if (wasGoldAllieve !== isNowGoldAllieve) {
        const prevHidden = s.settings.hiddenApparatus ?? [];
        const hiddenApparatus = isNowGoldAllieve
          ? prevHidden.filter((ap) => ap !== 'SB')
          : (prevHidden.includes('SB') ? prevHidden : [...prevHidden, 'SB' as const]);
        nextSettings = { ...s.settings, hiddenApparatus };
      }
      return { ...s, profile: nextProfile, settings: nextSettings, coachPeople: nextPeople };
    });

  const handleCreateOther = async (withSample: boolean) => {
    const targetRole = isCoach ? 'GYMNAST' : 'COACH';
    const base = emptyState();
    const newIsSilver = targetRole === 'GYMNAST' && newDisc === 'WAG' && newTrack === 'SILVER';
    const newIsGoldAllieve = targetRole === 'GYMNAST' && newDisc === 'WAG' && newTrack === 'GOLD' && newCat === 'ALLIEVE';
    const nextProfile: GymnastProfile = {
      id: uid(),
      role: targetRole,
      name: newName.trim() || (targetRole === 'COACH' ? 'Coach' : 'Athlete'),
      discipline: newDisc,
      category: newDisc === 'WAG' ? newCat : (newCat === 'ALLIEVE' ? 'JUNIOR' : newCat),
      language: lang,
      ...(targetRole === 'GYMNAST'
        ? newIsSilver
          ? { track: 'SILVER' as const, silverLevel: newSilverLevel, silverAgeGroup: newSilverAge }
          : newIsGoldAllieve
            ? { track: 'GOLD' as const, goldProgram: newGoldProgram, goldLevel: newGoldLevel }
            : { track: 'GOLD' as const }
        : {}),
      onboardingCompleted: true,
    };
    const nextSettings = {
      ...defaultSettings(newDisc, isGoldAllieveProfile(nextProfile)),
      theme: state.settings.theme,
      monoHue: state.settings.monoHue,
      colorMode: state.settings.colorMode,
    };
    const nextBase = { ...base, profile: nextProfile, settings: nextSettings };

    if (targetRole === 'COACH') {
      if (withSample) {
        await createSecondProfile(buildCoachDemoState(nextBase));
      } else {
        const me: CoachPerson = {
          id: 'coach_me',
          name: nextProfile.name,
          initials: initialsOf(nextProfile.name),
          role: lang === 'it' ? 'Allenatore Capo' : 'Head Coach',
          tone: 'FX',
          isMe: true,
          updatedAt: new Date().toISOString(),
        };
        await createSecondProfile({ ...nextBase, coachPeople: [me], coachPlaces: defaultCoachPlaces(lang) });
      }
    } else {
      await createSecondProfile(withSample ? buildDemoState(nextBase) : nextBase);
    }
  };

  return (
    <Modal title={t.profile.title} fitContent onClose={onClose}
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={onClose}>{t.common.done}</button>}>
      <div className="space-y-4">
        {!isCoach && (
          <div className="flex flex-wrap justify-center gap-1.5" aria-hidden="true">
            {apparatusList
              .filter((apparatus) => !(state.settings.hiddenApparatus ?? []).includes(apparatus))
              .map((apparatus) => (
                <span key={apparatus} data-tone={apparatus} className="kh-dock-btn"><ApparatusIcon apparatus={apparatus} size={18} /></span>
              ))}
          </div>
        )}

        <Field label={isCoach ? t.onboarding.coachName : t.profile.name}>
          <input
            className="kh-input"
            value={profile.name}
            onChange={(event) => patch({ name: event.target.value })}
            maxLength={40}
            aria-label={isCoach ? t.onboarding.coachName : t.profile.name}
            placeholder={isCoach ? t.onboarding.coachNamePlaceholder : t.onboarding.namePlaceholder}
          />
        </Field>

        {!isCoach && (
          <>
            <Field label={t.discipline.title} hint={t.profile.changeDisciplineHint}>
              <Segmented value={profile.discipline} label={t.discipline.title} tone={profileTone}
                options={[{ value: 'MAG', label: <span className="flex flex-col items-center py-1.5 leading-tight"><span className="font-extrabold">{t.discipline.MAG}</span><span className="text-[0.6875rem] font-semibold opacity-80">{t.discipline.MAGLong}</span></span> }, { value: 'WAG', label: <span className="flex flex-col items-center py-1.5 leading-tight"><span className="font-extrabold">{t.discipline.WAG}</span><span className="text-[0.6875rem] font-semibold opacity-80">{t.discipline.WAGLong}</span></span> }]}
                onChange={(discipline) => {
                  if (discipline === profile.discipline) return;
                  mutate((s) => {
                    if (!s.profile) return s;
                    const nextProfile: GymnastProfile = {
                      ...s.profile,
                      discipline,
                      ...(discipline !== 'WAG'
                        ? { track: 'GOLD', category: s.profile.category === 'ALLIEVE' ? 'JUNIOR' : s.profile.category, goldProgram: undefined, goldLevel: undefined }
                        : {}),
                    };
                    const prevHidden = s.settings.hiddenApparatus ?? [];
                    const hiddenApparatus = isGoldAllieveProfile(nextProfile)
                      ? prevHidden.filter((ap) => ap !== 'SB')
                      : (prevHidden.includes('SB') ? prevHidden : [...prevHidden, 'SB' as const]);
                    return { ...s, profile: nextProfile, settings: { ...s.settings, trainingDockButtons: defaultDock(discipline), hiddenApparatus } };
                  });
                }} />
            </Field>
            <SilverProfileFields
              language={lang}
              discipline={profile.discipline}
              category={profile.category}
              track={profile.track ?? 'GOLD'}
              silverLevel={profile.silverLevel ?? 'LA_BASE'}
              silverAgeGroup={profile.silverAgeGroup ?? categoryToDefaultAgeGroup(profile.category)}
              goldProgram={profile.goldProgram}
              goldLevel={profile.goldLevel}
              showChangeHint
              tone={profileTone}
              onChange={(change) => patch(change)}
            />
          </>
        )}

        <div className="border-t border-line pt-4 space-y-2.5">
          <span className="kh-label">{t.profile.dualModeTitle}</span>
          {otherProfile ? (
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-variant="tone"
              data-tone="SR"
              onClick={() => void switchProfile(otherProfile.id)}
            >
              <ArrowLeftRight size={16} />
              <span>
                {otherProfile.role === 'COACH' ? t.profile.switchToCoach : t.profile.switchToGymnast}
                {otherProfile.name ? ` · ${otherProfile.name}` : ''}
              </span>
            </button>
          ) : !addingOther ? (
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-variant="tone"
              data-tone="FX"
              onClick={() => setAddingOther(true)}
            >
              <Plus size={16} />
              <span>{isCoach ? t.profile.addGymnastProfile : t.profile.addCoachProfile}</span>
            </button>
          ) : (
            <div className="kh-inner space-y-3 p-3">
              <div className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">
                {isCoach ? t.profile.addGymnastProfile : t.profile.addCoachProfile}
              </div>
              <Field label={isCoach ? t.onboarding.athleteName : t.onboarding.coachName}>
                <input
                  className="kh-input"
                  data-size="sm"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={isCoach ? t.onboarding.namePlaceholder : t.onboarding.coachNamePlaceholder}
                  maxLength={40}
                  autoFocus
                />
              </Field>
              {isCoach && (
                <>
                  <Field label={t.discipline.title}>
                    <Segmented
                      value={newDisc}
                      onChange={(d) => {
                        setNewDisc(d);
                        if (d !== 'WAG' && newTrack === 'SILVER') {
                          setNewTrack('GOLD');
                          if (newCat === 'ALLIEVE') setNewCat('JUNIOR');
                        }
                      }}
                      label={t.discipline.title}
                      tone={newProfileTone}
                      options={[{ value: 'MAG', label: t.discipline.MAG }, { value: 'WAG', label: t.discipline.WAG }]}
                    />
                  </Field>
                  <SilverProfileFields
                    language={lang}
                    discipline={newDisc}
                    category={newCat}
                    track={newTrack}
                    silverLevel={newSilverLevel}
                    silverAgeGroup={newSilverAge}
                    goldProgram={newGoldProgram}
                    goldLevel={newGoldLevel}
                    tone={newProfileTone}
                    onChange={(change) => {
                      if (change.category !== undefined) setNewCat(change.category);
                      if (change.track !== undefined) setNewTrack(change.track);
                      if (change.silverLevel !== undefined) setNewSilverLevel(change.silverLevel);
                      if (change.silverAgeGroup !== undefined) setNewSilverAge(change.silverAgeGroup);
                      if (change.goldProgram !== undefined) setNewGoldProgram(change.goldProgram);
                      if (change.goldLevel !== undefined) setNewGoldLevel(change.goldLevel);
                    }}
                  />
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="kh-btn pressable flex-1"
                  data-size="sm"
                  data-variant="solid"
                  onClick={() => void handleCreateOther(false)}
                >
                  {t.common.create}
                </button>
                <button
                  type="button"
                  className="kh-btn pressable flex-1"
                  data-size="sm"
                  onClick={() => void handleCreateOther(true)}
                >
                  {t.profile.createWithSample}
                </button>
              </div>
              <button
                type="button"
                className="kh-btn pressable w-full"
                data-size="sm"
                onClick={() => setAddingOther(false)}
              >
                {t.common.cancel}
              </button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

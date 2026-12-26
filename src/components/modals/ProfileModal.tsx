import { ArrowLeftRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { defaultDock, defaultSettings, emptyState, isGoldAllieveProfile, shouldShowMiniTrampoline } from '../../context/appStorage';
import { defaultCoachPlaces } from '../../data/coachDefaults';
import type {
  Category, CoachPerson, CompetitionTrack, Discipline, GamGoldLevel, GamSilverAgeGroup, GamSilverLevel,
  GoldLevelId, GoldProgram, GymnastProfile, RegionalProgram, SilverAgeGroup, SilverLevelId,
} from '../../types';
import { uid } from '../../utils/ids';
import { initialsOf } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Field, Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';
import { categoryToDefaultGamAgeGroup, gamAgeGroupToCategory } from '../common/GamProfileFields';
import { categoryToDefaultAgeGroup, SilverProfileFields } from '../common/SilverProfileFields';

/** Profile: Gymnast or Coach details + creating/switching to the second profile type. */
export function ProfileModal({ onClose }: { onClose: () => void }) {
  const { state, isCoach, profiles, switchProfile, createSecondProfile, mutate, t, lang, apparatusList } = useApp();
  const profile = state.profile;
  const [addingOther, setAddingOther] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDisc, setNewDisc] = useState<Discipline>('MAG');
  const [newRegionalProgram, setNewRegionalProgram] = useState<RegionalProgram>(() => (lang === 'it' ? 'FGI' : 'NONE'));
  const [newCat, setNewCat] = useState<Category>('SENIOR');
  const [newTrack, setNewTrack] = useState<CompetitionTrack>('GOLD');
  const [newSilverLevel, setNewSilverLevel] = useState<SilverLevelId>('LA_BASE');
  const [newSilverAge, setNewSilverAge] = useState<SilverAgeGroup>('A3_A5');
  const [newGoldProgram, setNewGoldProgram] = useState<GoldProgram>('AVANZATO');
  const [newGoldLevel, setNewGoldLevel] = useState<GoldLevelId>('AVANZATO_L1');
  const [newGamGoldLevel, setNewGamGoldLevel] = useState<GamGoldLevel>('A1');
  const [newGamSilverLevel, setNewGamSilverLevel] = useState<GamSilverLevel>('LA');
  const [newGamSilverAge, setNewGamSilverAge] = useState<GamSilverAgeGroup>('A3');

  if (!profile) return null;

  const otherProfile = profiles.find((p) => p.id !== profile.id);
  const profileTone = isCoach ? 'FX' : profile.discipline === 'MAG' ? 'SR' : 'BB';
  const newProfileTone = newDisc === 'MAG' ? 'SR' : 'BB';
  const patch = (change: Partial<GymnastProfile>) =>
    mutate((s) => {
      if (!s.profile) return s;
      const nextProfile: GymnastProfile =
        change.regionalProgram === 'NONE'
          ? {
              ...s.profile,
              ...change,
              track: 'GOLD',
              category:
                change.category ??
                (s.profile.category === 'ALLIEVE' ? 'SENIOR' : s.profile.category),
              silverLevel: undefined,
              silverAgeGroup: undefined,
              goldProgram: undefined,
              goldLevel: undefined,
              gamGoldLevel: undefined,
              gamSilverLevel: undefined,
              gamSilverAgeGroup: undefined,
            }
          : { ...s.profile, ...change };
      let nextPeople = s.coachPeople;
      if (change.name !== undefined && isCoach) {
        const trimmed = change.name.trim();
        nextPeople = s.coachPeople.map((p) =>
          p.isMe ? { ...p, name: trimmed || p.name, initials: initialsOf(trimmed || p.name), updatedAt: new Date().toISOString() } : p,
        );
      }
      const wasGoldAllieve = isGoldAllieveProfile(s.profile);
      const isNowGoldAllieve = isGoldAllieveProfile(nextProfile);
      const wasShowMt = shouldShowMiniTrampoline(s.profile);
      const isNowShowMt = shouldShowMiniTrampoline(nextProfile);
      let nextSettings = s.settings;
      if (wasGoldAllieve !== isNowGoldAllieve || wasShowMt !== isNowShowMt) {
        let hiddenApparatus = s.settings.hiddenApparatus ?? [];
        if (wasGoldAllieve !== isNowGoldAllieve) {
          hiddenApparatus = isNowGoldAllieve
            ? hiddenApparatus.filter((ap) => ap !== 'SB')
            : (hiddenApparatus.includes('SB') ? hiddenApparatus : [...hiddenApparatus, 'SB' as const]);
        }
        if (wasShowMt !== isNowShowMt) {
          hiddenApparatus = isNowShowMt
            ? hiddenApparatus.filter((ap) => ap !== 'MT')
            : (hiddenApparatus.includes('MT') ? hiddenApparatus : [...hiddenApparatus, 'MT' as const]);
        }
        nextSettings = { ...s.settings, hiddenApparatus };
      }
      return { ...s, profile: nextProfile, settings: nextSettings, coachPeople: nextPeople };
    });

  const handleCreateOther = async (withSample: boolean) => {
    const targetRole = isCoach ? 'GYMNAST' : 'COACH';
    const base = emptyState();
    const newIsFgi = newRegionalProgram !== 'NONE';
    const newIsWagSilver = targetRole === 'GYMNAST' && newIsFgi && newDisc === 'WAG' && newTrack === 'SILVER';
    const newIsGoldAllieve = targetRole === 'GYMNAST' && newIsFgi && newDisc === 'WAG' && newTrack === 'GOLD' && newCat === 'ALLIEVE';
    const newIsGamSilver = targetRole === 'GYMNAST' && newIsFgi && newDisc === 'MAG' && newTrack === 'SILVER';
    const newIsGamGoldAllievi = targetRole === 'GYMNAST' && newIsFgi && newDisc === 'MAG' && newTrack === 'GOLD' && newCat === 'ALLIEVE';
    const nextProfile: GymnastProfile = {
      id: uid(),
      role: targetRole,
      name: newName.trim() || (targetRole === 'COACH' ? t.profile.defaultCoachName : t.profile.defaultAthleteName),
      discipline: newDisc,
      category:
        newRegionalProgram === 'NONE'
          ? (newCat === 'ALLIEVE' ? 'SENIOR' : newCat)
          : newIsGamSilver
            ? gamAgeGroupToCategory(newGamSilverAge)
            : newCat,
      language: lang,
      ...(targetRole === 'GYMNAST'
        ? newRegionalProgram === 'NONE'
          ? { regionalProgram: 'NONE' as const, track: 'GOLD' as const }
          : {
              regionalProgram: 'FGI' as const,
              ...(newDisc === 'WAG'
                ? newIsWagSilver
                  ? { track: 'SILVER' as const, silverLevel: newSilverLevel, silverAgeGroup: newSilverAge }
                  : newIsGoldAllieve
                    ? { track: 'GOLD' as const, goldProgram: newGoldProgram, goldLevel: newGoldLevel }
                    : { track: 'GOLD' as const }
                : newIsGamSilver
                  ? { track: 'SILVER' as const, gamSilverLevel: newGamSilverLevel, gamSilverAgeGroup: newGamSilverAge }
                  : newIsGamGoldAllievi
                    ? { track: 'GOLD' as const, gamGoldLevel: newGamGoldLevel }
                    : { track: 'GOLD' as const }),
            }
        : {}),
      onboardingCompleted: true,
    };
    const nextSettings = {
      ...defaultSettings(
        newDisc,
        newIsFgi && isGoldAllieveProfile(nextProfile),
        newIsFgi && shouldShowMiniTrampoline(nextProfile),
      ),
      theme: state.settings.theme,
      monoHue: state.settings.monoHue,
      colorMode: state.settings.colorMode,
    };
    const nextBase = { ...base, profile: nextProfile, settings: nextSettings };

    if (targetRole === 'COACH') {
      if (withSample) {
        const { buildCoachDemoState } = await import('../../data/coachDemoData');
        await createSecondProfile(buildCoachDemoState(nextBase));
      } else {
        const me: CoachPerson = {
          id: 'coach_me',
          name: nextProfile.name,
          initials: initialsOf(nextProfile.name),
          role: t.profile.defaultHeadCoachRole,
          tone: 'FX',
          isMe: true,
          updatedAt: new Date().toISOString(),
        };
        await createSecondProfile({ ...nextBase, coachPeople: [me], coachPlaces: defaultCoachPlaces(lang) });
      }
    } else if (withSample) {
      const { buildDemoState } = await import('../../data/demoData');
      await createSecondProfile(buildDemoState(nextBase));
    } else {
      await createSecondProfile(nextBase);
    }
  };

  return (
    <Modal title={t.profile.title} tall={!isCoach} fitContent={isCoach} hideHeaderOnScroll={!isCoach} onClose={onClose}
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
                    const activeTrack = s.profile.track ?? 'GOLD';
                    const nextProfile: GymnastProfile = {
                      ...s.profile,
                      discipline,
                      ...(discipline === 'MAG'
                        ? {
                            silverLevel: undefined,
                            silverAgeGroup: undefined,
                            goldProgram: undefined,
                            goldLevel: undefined,
                            ...(activeTrack === 'SILVER'
                              ? {
                                  gamSilverLevel: s.profile.gamSilverLevel ?? 'LA',
                                  gamSilverAgeGroup: s.profile.gamSilverAgeGroup ?? categoryToDefaultGamAgeGroup(s.profile.category),
                                }
                              : s.profile.category === 'ALLIEVE'
                                ? { gamGoldLevel: s.profile.gamGoldLevel ?? 'A1' }
                                : {}),
                          }
                        : {
                            gamGoldLevel: undefined,
                            gamSilverLevel: undefined,
                            gamSilverAgeGroup: undefined,
                            ...(activeTrack === 'SILVER'
                              ? {
                                  silverLevel: s.profile.silverLevel ?? 'LA_BASE',
                                  silverAgeGroup: s.profile.silverAgeGroup ?? categoryToDefaultAgeGroup(s.profile.category),
                                }
                              : s.profile.category === 'ALLIEVE'
                                ? {
                                    goldProgram: s.profile.goldProgram ?? 'AVANZATO',
                                    goldLevel: s.profile.goldLevel ?? 'AVANZATO_L1',
                                  }
                                : {}),
                          }),
                    };
                    let hiddenApparatus = s.settings.hiddenApparatus ?? [];
                    hiddenApparatus = isGoldAllieveProfile(nextProfile)
                      ? hiddenApparatus.filter((ap) => ap !== 'SB')
                      : (hiddenApparatus.includes('SB') ? hiddenApparatus : [...hiddenApparatus, 'SB' as const]);
                    if (discipline === 'MAG') {
                      hiddenApparatus = shouldShowMiniTrampoline(nextProfile)
                        ? hiddenApparatus.filter((ap) => ap !== 'MT')
                        : (hiddenApparatus.includes('MT') ? hiddenApparatus : [...hiddenApparatus, 'MT' as const]);
                    } else {
                      hiddenApparatus = hiddenApparatus.filter((ap) => ap !== 'MT');
                    }
                    return {
                      ...s,
                      profile: nextProfile,
                      settings: {
                        ...s.settings,
                        trainingDockButtons: defaultDock(discipline, shouldShowMiniTrampoline(nextProfile)),
                        hiddenApparatus,
                      },
                    };
                  });
                }} />
            </Field>
            <SilverProfileFields
              language={lang}
              discipline={profile.discipline}
              regionalProgram={profile.regionalProgram ?? 'FGI'}
              category={profile.category}
              track={profile.track ?? 'GOLD'}
              silverLevel={profile.silverLevel ?? 'LA_BASE'}
              silverAgeGroup={profile.silverAgeGroup ?? categoryToDefaultAgeGroup(profile.category)}
              goldProgram={profile.goldProgram}
              goldLevel={profile.goldLevel}
              gamGoldLevel={profile.gamGoldLevel ?? 'A1'}
              gamSilverLevel={profile.gamSilverLevel ?? 'LA'}
              gamSilverAgeGroup={profile.gamSilverAgeGroup ?? categoryToDefaultGamAgeGroup(profile.category)}
              showChangeHint
              tone={profileTone}
              onChange={(change) => patch(change)}
            />
          </>
        )}

        <div className="border-t border-line pt-4 space-y-2.5">
          <span className="kh-label">
            {otherProfile
              ? t.profile.switchAccountTitle
              : isCoach
                ? t.profile.addGymnastAccountTitle
                : t.profile.addCoachAccountTitle}
          </span>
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
                      onChange={setNewDisc}
                      label={t.discipline.title}
                      tone={newProfileTone}
                      options={[{ value: 'MAG', label: t.discipline.MAG }, { value: 'WAG', label: t.discipline.WAG }]}
                    />
                  </Field>
                  <SilverProfileFields
                    language={lang}
                    discipline={newDisc}
                    regionalProgram={newRegionalProgram}
                    category={newCat}
                    track={newTrack}
                    silverLevel={newSilverLevel}
                    silverAgeGroup={newSilverAge}
                    goldProgram={newGoldProgram}
                    goldLevel={newGoldLevel}
                    gamGoldLevel={newGamGoldLevel}
                    gamSilverLevel={newGamSilverLevel}
                    gamSilverAgeGroup={newGamSilverAge}
                    tone={newProfileTone}
                    onChange={(change) => {
                      if (change.regionalProgram !== undefined) setNewRegionalProgram(change.regionalProgram);
                      if (change.category !== undefined) setNewCat(change.category);
                      if (change.track !== undefined) setNewTrack(change.track);
                      if (change.silverLevel !== undefined) setNewSilverLevel(change.silverLevel);
                      if (change.silverAgeGroup !== undefined) setNewSilverAge(change.silverAgeGroup);
                      if (change.goldProgram !== undefined) setNewGoldProgram(change.goldProgram);
                      if (change.goldLevel !== undefined) setNewGoldLevel(change.goldLevel);
                      if (change.gamGoldLevel !== undefined) setNewGamGoldLevel(change.gamGoldLevel);
                      if (change.gamSilverLevel !== undefined) setNewGamSilverLevel(change.gamSilverLevel);
                      if (change.gamSilverAgeGroup !== undefined) setNewGamSilverAge(change.gamSilverAgeGroup);
                    }}
                  />
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="kh-btn pressable flex-1"
                  data-size="sm"
                  data-variant="tone"
                  data-tone="FX"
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

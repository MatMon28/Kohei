import { Info } from 'lucide-react';
import { translations } from '../../i18n/translations';
import type {
  Category,
  CompetitionTrack,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  Language,
} from '../../types';
import { Field, Segmented } from './Controls';

const GAM_GOLD_LEVELS: readonly GamGoldLevel[] = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
const GAM_SILVER_LEVELS: readonly GamSilverLevel[] = ['LA', 'LB', 'LC', 'ECCELLENZA'];
const GAM_SILVER_AGE_GROUPS: readonly GamSilverAgeGroup[] = ['A1', 'A2', 'A3', 'J1', 'J2', 'SENIOR'];

export function isGamSilverLevelAllowedForAge(
  level: GamSilverLevel,
  ageGroup?: GamSilverAgeGroup,
): boolean {
  if (level === 'ECCELLENZA') {
    return ageGroup !== 'A1' && ageGroup !== 'A2';
  }
  return true;
}

export function gamAgeGroupToCategory(ageGroup: GamSilverAgeGroup): Category {
  if (ageGroup === 'SENIOR') return 'SENIOR';
  if (ageGroup === 'J1' || ageGroup === 'J2') return 'JUNIOR';
  return 'ALLIEVE';
}

export function categoryToDefaultGamAgeGroup(category: Category): GamSilverAgeGroup {
  if (category === 'SENIOR') return 'SENIOR';
  if (category === 'JUNIOR') return 'J1';
  return 'A3';
}

export function formatGamSilverLevelLabel(level: GamSilverLevel): string {
  return level === 'ECCELLENZA' ? 'Eccellenza' : level;
}

export interface GamProfilePatch {
  category?: Category;
  track?: CompetitionTrack;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
}

/**
 * Shared Category + FGI GAM Gold (Allievi A1–A6) / Silver 2026 (LA, LB, LC, Eccellenza)
 * program/level controls used in Onboarding and ProfileModal for MAG athletes.
 */
export function GamProfileFields({
  language,
  category,
  track,
  gamGoldLevel = 'A1',
  gamSilverLevel = 'LA',
  gamSilverAgeGroup = 'A3',
  showChangeHint = false,
  tone,
  onChange,
}: {
  language: Language;
  category: Category;
  track: CompetitionTrack;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
  showChangeHint?: boolean;
  tone?: string;
  onChange: (patch: GamProfilePatch) => void;
}) {
  const t = translations[language];
  const activeTrack: CompetitionTrack = track === 'SILVER' ? 'SILVER' : 'GOLD';

  const handleTrackChange = (nextTrack: CompetitionTrack) => {
    if (nextTrack === activeTrack) return;
    if (nextTrack === 'GOLD') {
      onChange({
        track: 'GOLD',
        ...(category === 'ALLIEVE' ? { gamGoldLevel } : {}),
      });
    } else {
      const nextAge = gamSilverAgeGroup ?? categoryToDefaultGamAgeGroup(category);
      const nextLevel = isGamSilverLevelAllowedForAge(gamSilverLevel, nextAge) ? gamSilverLevel : 'LC';
      onChange({
        track: 'SILVER',
        category: gamAgeGroupToCategory(nextAge),
        gamSilverAgeGroup: nextAge,
        gamSilverLevel: nextLevel,
      });
    }
  };

  const handleGoldCategoryChange = (nextCategory: Category) => {
    if (nextCategory === 'ALLIEVE') {
      onChange({ category: 'ALLIEVE', gamGoldLevel });
    } else {
      onChange({ category: nextCategory });
    }
  };

  const handleAgeChange = (nextAge: GamSilverAgeGroup) => {
    const nextLevel = isGamSilverLevelAllowedForAge(gamSilverLevel, nextAge) ? gamSilverLevel : 'LC';
    onChange({
      category: gamAgeGroupToCategory(nextAge),
      gamSilverAgeGroup: nextAge,
      gamSilverLevel: nextLevel,
    });
  };

  const handleSilverLevelChange = (nextLevel: GamSilverLevel) => {
    if (!isGamSilverLevelAllowedForAge(nextLevel, gamSilverAgeGroup)) return;
    onChange({ gamSilverLevel: nextLevel });
  };

  const showMtAutoNotice = gamSilverLevel === 'LA' || gamSilverLevel === 'LB' || gamSilverLevel === 'LC';
  const showEccAgeNotice = gamSilverAgeGroup === 'A1' || gamSilverAgeGroup === 'A2';

  return (
    <div className="space-y-3.5">
      <Field label={t.gam.program} hint={showChangeHint ? t.silver.changeTrackHint : undefined}>
        <Segmented
          value={activeTrack}
          onChange={handleTrackChange}
          label={t.gam.program}
          tone={tone}
          options={[
            { value: 'GOLD', label: t.gam.trackGold },
            { value: 'SILVER', label: t.gam.trackSilver },
          ]}
        />
      </Field>

      {activeTrack === 'GOLD' ? (
        <div className="space-y-3.5">
          <Field label={t.category.title}>
            <Segmented
              value={category}
              onChange={handleGoldCategoryChange}
              label={t.category.title}
              tone={tone}
              options={[
                { value: 'SENIOR', label: t.category.SENIOR },
                { value: 'JUNIOR', label: t.category.JUNIOR },
                { value: 'ALLIEVE', label: t.category.ALLIEVI },
              ]}
            />
          </Field>

          {category === 'ALLIEVE' && (
            <div className="kh-inner space-y-3 p-3">
              <Field label={t.gam.goldLevel}>
                <div role="group" aria-label={t.gam.goldLevel} className="grid grid-cols-6 gap-1.5">
                  {GAM_GOLD_LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      className="kh-chip pressable !min-h-9 justify-center !text-xs font-extrabold"
                      data-tone={tone}
                      aria-pressed={gamGoldLevel === lvl}
                      onClick={() => onChange({ gamGoldLevel: lvl })}
                    >
                      {t.gam.goldLevels[lvl]}
                    </button>
                  ))}
                </div>
              </Field>
              {gamGoldLevel === 'A1' && (
                <p className="flex items-start gap-1.5 rounded-xl bg-tone-soft px-2.5 py-1.5 text-xs font-semibold leading-snug text-tone-ink" data-tone="PB">
                  <Info size={13} className="mt-0.5 flex-none" aria-hidden="true" />
                  <span>{t.gam.a1CompulsoryNotice}</span>
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="kh-inner space-y-3.5 p-3">
          <Field label={t.gam.ageGroup}>
            <div role="group" aria-label={t.gam.ageGroup} className="flex flex-wrap gap-1.5">
              {GAM_SILVER_AGE_GROUPS.map((age) => (
                <button
                  key={age}
                  type="button"
                  className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                  data-tone={tone}
                  aria-pressed={gamSilverAgeGroup === age}
                  onClick={() => handleAgeChange(age)}
                >
                  {t.gam.ageGroups[age]}
                </button>
              ))}
            </div>
          </Field>

          <Field label={t.gam.silverLevel}>
            <div role="group" aria-label={t.gam.silverLevel} className="grid grid-cols-4 gap-1.5">
              {GAM_SILVER_LEVELS.map((lvl) => {
                const allowed = isGamSilverLevelAllowedForAge(lvl, gamSilverAgeGroup);
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={!allowed}
                    className={`kh-chip pressable !min-h-9 justify-center !text-xs font-extrabold ${!allowed ? 'cursor-not-allowed opacity-40' : ''}`}
                    data-tone={tone}
                    aria-pressed={gamSilverLevel === lvl}
                    onClick={() => handleSilverLevelChange(lvl)}
                  >
                    {t.gam.silverLevels[lvl]}
                  </button>
                );
              })}
            </div>
            {showEccAgeNotice && (
              <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-tone-soft px-2.5 py-1.5 text-xs font-semibold leading-snug text-tone-ink" data-tone="PB">
                <Info size={13} className="mt-0.5 flex-none" aria-hidden="true" />
                <span>{t.gam.eccellenzaAgeNotice}</span>
              </p>
            )}
            {showMtAutoNotice && (
              <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-tone-soft px-2.5 py-1.5 text-xs font-semibold leading-snug text-tone-ink" data-tone="MT">
                <Info size={13} className="mt-0.5 flex-none" aria-hidden="true" />
                <span>{t.gam.mtAutoNotice}</span>
              </p>
            )}
          </Field>
        </div>
      )}
    </div>
  );
}

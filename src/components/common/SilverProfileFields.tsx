import { Info } from 'lucide-react';
import {
  buildSilverLevelId,
  isSilverLevelAllowedForAge,
  parseSilverLevel,
  SILVER_BASE_LEVELS,
} from '../../data/silverCatalog';
import { translations } from '../../i18n/translations';
import type {
  Category,
  CompetitionTrack,
  Discipline,
  Language,
  SilverAgeGroup,
  SilverApparatusMode,
  SilverBaseLevel,
  SilverLevelId,
  SilverTier,
} from '../../types';
import { Field, Segmented } from './Controls';

const AGE_GROUPS: readonly SilverAgeGroup[] = ['A1', 'A2', 'A3_A5', 'JUNIOR', 'SENIOR'];

function ageGroupToCategory(ageGroup: SilverAgeGroup): Category {
  if (ageGroup === 'JUNIOR') return 'JUNIOR';
  if (ageGroup === 'SENIOR') return 'SENIOR';
  return 'ALLIEVE';
}

export function categoryToDefaultAgeGroup(category: Category): SilverAgeGroup {
  if (category === 'JUNIOR') return 'JUNIOR';
  if (category === 'SENIOR') return 'SENIOR';
  return 'A3_A5';
}

function clampSilverBaseForAge(base: SilverBaseLevel, ageGroup: SilverAgeGroup): SilverBaseLevel {
  if (isSilverLevelAllowedForAge(base, ageGroup)) return base;
  return ageGroup === 'A1' ? 'LB' : 'LC';
}

export interface SilverProfilePatch {
  category?: Category;
  track?: CompetitionTrack;
  silverLevel?: SilverLevelId;
  silverAgeGroup?: SilverAgeGroup;
}

/**
 * Shared Category + FGI Silver 2026 program/level controls used in Onboarding and ProfileModal.
 * Silver controls are shown only when `discipline === 'WAG'` and `language === 'it'`.
 */
export function SilverProfileFields({
  language,
  discipline,
  category,
  track,
  silverLevel,
  silverAgeGroup,
  showChangeHint = false,
  onChange,
}: {
  language: Language;
  discipline: Discipline;
  category: Category;
  track: CompetitionTrack;
  silverLevel: SilverLevelId;
  silverAgeGroup: SilverAgeGroup;
  showChangeHint?: boolean;
  onChange: (patch: SilverProfilePatch) => void;
}) {
  const t = translations[language];
  const silverEligible = discipline === 'WAG' && language === 'it';
  const activeTrack: CompetitionTrack = silverEligible ? track : 'GOLD';

  if (!silverEligible) {
    const goldCategory: 'SENIOR' | 'JUNIOR' = category === 'JUNIOR' ? 'JUNIOR' : 'SENIOR';
    return (
      <Field label={t.category.title}>
        <Segmented
          value={goldCategory}
          onChange={(next) => onChange({ category: next, track: 'GOLD' })}
          label={t.category.title}
          options={[
            { value: 'SENIOR', label: t.category.SENIOR },
            { value: 'JUNIOR', label: t.category.JUNIOR },
          ]}
        />
      </Field>
    );
  }

  const parsed = parseSilverLevel(silverLevel);

  const handleTrackChange = (nextTrack: CompetitionTrack) => {
    if (nextTrack === activeTrack) return;
    if (nextTrack === 'GOLD') {
      onChange({
        track: 'GOLD',
        category: category === 'ALLIEVE' ? 'JUNIOR' : category,
      });
    } else {
      const nextAge = silverAgeGroup ?? categoryToDefaultAgeGroup(category);
      const clampedBase = clampSilverBaseForAge(parsed.baseLevel, nextAge);
      onChange({
        track: 'SILVER',
        category: ageGroupToCategory(nextAge),
        silverAgeGroup: nextAge,
        silverLevel: buildSilverLevelId(clampedBase, parsed.tier, parsed.apparatusMode),
      });
    }
  };

  const handleAgeChange = (nextAge: SilverAgeGroup) => {
    const clampedBase = clampSilverBaseForAge(parsed.baseLevel, nextAge);
    onChange({
      category: ageGroupToCategory(nextAge),
      silverAgeGroup: nextAge,
      silverLevel: buildSilverLevelId(clampedBase, parsed.tier, parsed.apparatusMode),
    });
  };

  const handleFormulaChange = (modeStr: '4' | '3') => {
    const nextMode: SilverApparatusMode = modeStr === '3' ? 3 : 4;
    onChange({
      silverLevel: buildSilverLevelId(parsed.baseLevel, parsed.tier, nextMode),
    });
  };

  const handleBaseChange = (nextBase: SilverBaseLevel) => {
    if (!isSilverLevelAllowedForAge(nextBase, silverAgeGroup)) return;
    onChange({
      silverLevel: buildSilverLevelId(nextBase, parsed.tier, parsed.apparatusMode),
    });
  };

  const handleTierChange = (nextTier: SilverTier) => {
    onChange({
      silverLevel: buildSilverLevelId(parsed.baseLevel, nextTier, parsed.apparatusMode),
    });
  };

  return (
    <div className="space-y-3.5">
      <Field label={t.silver.program} hint={showChangeHint ? t.silver.changeTrackHint : undefined}>
        <Segmented
          value={activeTrack}
          onChange={handleTrackChange}
          label={t.silver.program}
          options={[
            { value: 'GOLD', label: t.silver.trackGold },
            { value: 'SILVER', label: t.silver.trackSilver },
          ]}
        />
      </Field>

      {activeTrack === 'GOLD' ? (
        <Field label={t.category.title}>
          <Segmented
            value={category === 'JUNIOR' ? 'JUNIOR' : 'SENIOR'}
            onChange={(next) => onChange({ category: next })}
            label={t.category.title}
            options={[
              { value: 'SENIOR', label: t.category.SENIOR },
              { value: 'JUNIOR', label: t.category.JUNIOR },
            ]}
          />
        </Field>
      ) : (
        <div className="kh-inner space-y-3.5 p-3">
          <Field label={t.category.title}>
            <div role="group" aria-label={t.category.title} className="flex flex-wrap gap-1.5">
              {AGE_GROUPS.map((age) => (
                <button
                  key={age}
                  type="button"
                  className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                  data-tone="BB"
                  aria-pressed={silverAgeGroup === age}
                  onClick={() => handleAgeChange(age)}
                >
                  {t.silver.ageGroups[age]}
                </button>
              ))}
            </div>
          </Field>

          <Field label={t.silver.formula}>
            <Segmented
              value={String(parsed.apparatusMode) as '4' | '3'}
              onChange={handleFormulaChange}
              label={t.silver.formula}
              options={[
                { value: '4', label: t.silver.formula4 },
                { value: '3', label: t.silver.formula3 },
              ]}
            />
            {parsed.apparatusMode === 3 && (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium leading-snug text-muted">
                <Info size={13} className="mt-0.5 flex-none" aria-hidden="true" />
                <span>{t.silver.formula3Hint}</span>
              </p>
            )}
          </Field>

          <Field label={t.silver.sheet}>
            <div role="group" aria-label={t.silver.sheet} className="grid grid-cols-4 gap-1.5">
              {SILVER_BASE_LEVELS.map((lvl) => {
                const allowed = isSilverLevelAllowedForAge(lvl, silverAgeGroup);
                const label = parsed.apparatusMode === 3 ? `${lvl}3` : lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={!allowed}
                    className={`kh-chip pressable !min-h-9 justify-center !text-xs font-extrabold ${!allowed ? 'cursor-not-allowed opacity-40' : ''}`}
                    data-tone="FX"
                    aria-pressed={parsed.baseLevel === lvl}
                    onClick={() => handleBaseChange(lvl)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {(silverAgeGroup === 'A1' || silverAgeGroup === 'A2') && (
              <p className="mt-1.5 flex items-start gap-1.5 rounded-xl bg-tone-soft px-2.5 py-1.5 text-xs font-semibold leading-snug text-tone-ink" data-tone="PB">
                <Info size={13} className="mt-0.5 flex-none" aria-hidden="true" />
                <span>{silverAgeGroup === 'A1' ? t.silver.a1RuleNotice : t.silver.a2RuleNotice}</span>
              </p>
            )}
          </Field>

          <Field label={t.silver.tier}>
            <Segmented
              value={parsed.tier}
              onChange={handleTierChange}
              label={t.silver.tier}
              options={[
                { value: 'BASE', label: t.silver.tierBase },
                { value: 'AVANZATO', label: t.silver.tierAvanzato },
              ]}
            />
          </Field>
        </div>
      )}
    </div>
  );
}

import { Info } from 'lucide-react';
import {
  buildGoldLevelId,
  GOLD_AVANZATO_LEVELS,
  GOLD_BASE_LEVELS,
  parseGoldLevel,
} from '../../data/goldBaseCatalog';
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
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldAvanzatoLevel,
  GoldLevelId,
  GoldProgram,
  Language,
  RegionalProgram,
  SilverAgeGroup,
  SilverApparatusMode,
  SilverBaseLevel,
  SilverLevelId,
  SilverTier,
} from '../../types';
import { Field, Segmented } from './Controls';
import { GamProfileFields } from './GamProfileFields';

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
  if (ageGroup === 'A1') return 'LB';
  if (ageGroup === 'A2') return 'LC';
  return 'LD';
}

export interface SilverProfilePatch {
  regionalProgram?: RegionalProgram;
  category?: Category;
  track?: CompetitionTrack;
  silverLevel?: SilverLevelId;
  silverAgeGroup?: SilverAgeGroup;
  goldProgram?: GoldProgram;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
}

/**
 * Shared Competition program (CoP only / FGI), Category, and FGI Gold / Silver 2026
 * program/level controls used in Onboarding and ProfileModal for both WAG and MAG gymnast profiles.
 */
export function SilverProfileFields({
  language,
  discipline,
  regionalProgram = 'FGI',
  category,
  track,
  silverLevel,
  silverAgeGroup,
  goldProgram = 'AVANZATO',
  goldLevel = 'AVANZATO_L1',
  gamGoldLevel = 'A1',
  gamSilverLevel = 'LA',
  gamSilverAgeGroup = 'A3',
  showChangeHint = false,
  tone,
  onChange,
}: {
  language: Language;
  discipline: Discipline;
  regionalProgram?: RegionalProgram;
  category: Category;
  track: CompetitionTrack;
  silverLevel: SilverLevelId;
  silverAgeGroup: SilverAgeGroup;
  goldProgram?: GoldProgram;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
  showChangeHint?: boolean;
  tone?: string;
  onChange: (patch: SilverProfilePatch) => void;
}) {
  const t = translations[language];
  const activeTrack: CompetitionTrack = track === 'SILVER' ? 'SILVER' : 'GOLD';

  const handleRegionalProgramChange = (nextProgram: RegionalProgram) => {
    if (nextProgram === regionalProgram) return;
    if (nextProgram === 'NONE') {
      onChange({
        regionalProgram: 'NONE',
        track: 'GOLD',
        category: category === 'ALLIEVE' ? 'SENIOR' : category,
      });
    } else {
      onChange({ regionalProgram: 'FGI' });
    }
  };

  const copCategory: 'SENIOR' | 'JUNIOR' = category === 'ALLIEVE' ? 'SENIOR' : category;

  if (regionalProgram === 'NONE') {
    return (
      <div className="space-y-3.5">
        <Field label={t.onboarding.regionalProgram}>
          <Segmented
            value={regionalProgram}
            onChange={handleRegionalProgramChange}
            label={t.onboarding.regionalProgram}
            tone={tone}
            options={[
              { value: 'NONE', label: t.onboarding.programCopOnly },
              { value: 'FGI', label: t.onboarding.programFgi },
            ]}
          />
        </Field>
        <Field label={t.category.title}>
          <Segmented
            value={copCategory}
            onChange={(nextCategory) => onChange({ category: nextCategory })}
            label={t.category.title}
            tone={tone}
            options={[
              { value: 'SENIOR', label: t.category.SENIOR },
              { value: 'JUNIOR', label: t.category.JUNIOR },
            ]}
          />
        </Field>
      </div>
    );
  }

  const parsed = parseSilverLevel(silverLevel);
  const parsedGold = parseGoldLevel(goldLevel);
  const activeGoldProgram: GoldProgram = goldProgram ?? parsedGold.program;
  const activeGoldLevelChoices: readonly GoldAvanzatoLevel[] =
    activeGoldProgram === 'BASE' ? GOLD_BASE_LEVELS : GOLD_AVANZATO_LEVELS;

  const handleTrackChange = (nextTrack: CompetitionTrack) => {
    if (nextTrack === activeTrack) return;
    if (nextTrack === 'GOLD') {
      onChange({
        track: 'GOLD',
        ...(category === 'ALLIEVE'
          ? { goldProgram: activeGoldProgram, goldLevel: buildGoldLevelId(activeGoldProgram, parsedGold.level) }
          : {}),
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

  const handleGoldCategoryChange = (nextCategory: Category) => {
    if (nextCategory === 'ALLIEVE') {
      onChange({
        category: 'ALLIEVE',
        goldProgram: activeGoldProgram,
        goldLevel: buildGoldLevelId(activeGoldProgram, parsedGold.level),
      });
    } else {
      onChange({ category: nextCategory });
    }
  };

  const handleGoldProgramChange = (nextProgram: GoldProgram) => {
    onChange({
      goldProgram: nextProgram,
      goldLevel: buildGoldLevelId(nextProgram, parsedGold.level),
    });
  };

  const handleGoldLevelChange = (nextLvl: GoldAvanzatoLevel) => {
    onChange({
      goldProgram: activeGoldProgram,
      goldLevel: buildGoldLevelId(activeGoldProgram, nextLvl),
    });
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
      <Field label={t.onboarding.regionalProgram}>
        <Segmented
          value={regionalProgram}
          onChange={handleRegionalProgramChange}
          label={t.onboarding.regionalProgram}
          tone={tone}
          options={[
            { value: 'NONE', label: t.onboarding.programCopOnly },
            { value: 'FGI', label: t.onboarding.programFgi },
          ]}
        />
      </Field>

      {discipline === 'MAG' ? (
        <GamProfileFields
          language={language}
          category={category}
          track={activeTrack}
          gamGoldLevel={gamGoldLevel}
          gamSilverLevel={gamSilverLevel}
          gamSilverAgeGroup={gamSilverAgeGroup}
          showChangeHint={showChangeHint}
          tone={tone}
          onChange={onChange}
        />
      ) : (
        <>
          <Field label={t.silver.program} hint={showChangeHint ? t.silver.changeTrackHint : undefined}>
        <Segmented
          value={activeTrack}
          onChange={handleTrackChange}
          label={t.silver.program}
          tone={tone}
          options={[
            { value: 'GOLD', label: t.silver.trackGold },
            { value: 'SILVER', label: t.silver.trackSilver },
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
                { value: 'ALLIEVE', label: t.category.ALLIEVE },
              ]}
            />
          </Field>

          {category === 'ALLIEVE' && (
            <div className="kh-inner space-y-3.5 p-3">
              <Field label={t.gold.programType}>
                <Segmented
                  value={activeGoldProgram}
                  onChange={handleGoldProgramChange}
                  label={t.gold.programType}
                  tone={tone}
                  options={[
                    { value: 'BASE', label: t.gold.programBase },
                    { value: 'AVANZATO', label: t.gold.programAvanzato },
                  ]}
                />
              </Field>

              <Field label={t.gold.level}>
                <div role="group" aria-label={t.gold.level} className="flex flex-wrap gap-1.5">
                  {activeGoldLevelChoices.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      className="kh-chip pressable !min-h-9 flex-1 justify-center !text-xs font-extrabold"
                      data-tone={tone}
                      aria-pressed={parsedGold.level === lvl}
                      onClick={() => handleGoldLevelChange(lvl)}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
          )}
        </div>
      ) : (
        <div className="kh-inner space-y-3.5 p-3">
          <Field label={t.category.title}>
            <div role="group" aria-label={t.category.title} className="flex flex-wrap gap-1.5">
              {AGE_GROUPS.map((age) => (
                <button
                  key={age}
                  type="button"
                  className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                  data-tone={tone}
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
              tone={tone}
              options={[
                { value: '4', label: t.silver.formula4 },
                { value: '3', label: t.silver.formula3 },
              ]}
            />
          </Field>

          <Field label={t.silver.sheet}>
            <div role="group" aria-label={t.silver.sheet} className="grid grid-cols-5 gap-1.5">
              {SILVER_BASE_LEVELS.map((lvl) => {
                const allowed = isSilverLevelAllowedForAge(lvl, silverAgeGroup);
                const label = parsed.apparatusMode === 3 ? `${lvl}3` : lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={!allowed}
                    className={`kh-chip pressable !min-h-9 justify-center !text-xs font-extrabold ${!allowed ? 'cursor-not-allowed opacity-40' : ''}`}
                    data-tone={tone}
                    aria-pressed={parsed.baseLevel === lvl}
                    onClick={() => handleBaseChange(lvl)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <Segmented
              value={parsed.tier}
              onChange={handleTierChange}
              label={t.silver.tier}
              tone={tone}
              className="mt-2"
              options={[
                { value: 'BASE', label: t.silver.tierBase },
                { value: 'AVANZATO', label: t.silver.tierAvanzato },
              ]}
            />
            {(silverAgeGroup === 'A1' || silverAgeGroup === 'A2') && (
              <p className="mt-1.5 flex items-start gap-1.5 rounded-xl bg-tone-soft px-2.5 py-1.5 text-xs font-semibold leading-snug text-tone-ink" data-tone="PB">
                <Info size={13} className="mt-0.5 flex-none" aria-hidden="true" />
                <span>{silverAgeGroup === 'A1' ? t.silver.a1RuleNotice : t.silver.a2RuleNotice}</span>
              </p>
            )}
          </Field>
        </div>
      )}
        </>
      )}
    </div>
  );
}

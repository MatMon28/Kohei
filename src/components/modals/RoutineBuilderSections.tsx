import { Plus, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { DScoreResult } from '../../engine/dscore';
import type {
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldLevelId,
  SilverAgeGroup,
  SilverLevelId,
  Skill,
} from '../../types';
import { formatScore } from '../../utils/search';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { SkillRowCompact } from '../common/SkillRowCompact';
import { ElementSelectorModal } from './ElementSelectorModal';
import { FgiVaultPickerModal, type ScoringSystemSwitchConfig } from './GamRoutineVaultEditors';

export interface RoutineVaultSectionProps {
  isPair: boolean;
  isMT: boolean;
  apparatus: 'VT' | 'MT';
  pairKind: 'SILVER' | 'GOLD_BASE' | 'GOLD_AVANZATO' | 'GAM_GOLD' | 'GAM_SILVER' | 'GAM_MT';
  isSilver: boolean;
  isGamSilver: boolean;
  isGamGoldAllievi: boolean;
  activeSilverLevel?: SilverLevelId;
  activeSilverAge?: SilverAgeGroup;
  activeGoldLevel?: GoldLevelId;
  activeGamGoldLevel?: GamGoldLevel;
  activeGamSilverLevel?: GamSilverLevel;
  activeGamSilverAge?: GamSilverAgeGroup;
  vaultSkillId: string | undefined;
  vault1Id: string | undefined;
  vault2Id: string | undefined;
  onChangeVault1: (id: string | undefined) => void;
  onChangeVault2: (id: string | undefined) => void;
  onPickCopVault: (skillId: string) => void;
  onClearVaultSkill: () => void;
  selectedCounts: Map<string, number>;
  dResult: DScoreResult;
  shownD: number | undefined;
  scoringSystem?: ScoringSystemSwitchConfig;
  selectorOpen: boolean;
  onSetSelectorOpen: (open: boolean) => void;
}

function PairVaultSelectedRow({
  apparatus,
  label,
  skill,
  onRemove,
}: {
  apparatus: 'VT' | 'MT';
  label: string;
  skill: Skill;
  onRemove: () => void;
}) {
  const { t, lang, skillName } = useApp();
  const difficultyText =
    skill.difficultyValue !== undefined
      ? formatScore(skill.difficultyValue, lang, 2)
      : skill.difficultyLetter;

  return (
    <li className="flex items-center gap-2 rounded-2xl bg-inset p-1.5 pr-2">
      <ShorthandSymbol skill={skill} size={32} />
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-extrabold uppercase tracking-[0.04em] text-muted">
          {label}
        </span>
        <span className="block break-words text-[0.875rem] font-bold leading-snug">
          {skillName(skill)}
        </span>
      </span>
      {difficultyText && (
        <span className="kh-tag flex-none tabular-nums" data-tone={apparatus}>
          {difficultyText}
        </span>
      )}
      <button
        type="button"
        className="kh-mini-btn pressable flex-none"
        onClick={onRemove}
        aria-label={t.common.remove}
        title={t.common.remove}
      >
        <X size={16} />
      </button>
    </li>
  );
}

/** Compact Vault / Mini-Trampolino selector section below the score card in RoutineBuilderModal. */
export function RoutineVaultSection(props: RoutineVaultSectionProps) {
  const {
    isPair, isMT, apparatus, pairKind, isSilver, isGamSilver, isGamGoldAllievi,
    activeSilverLevel, activeSilverAge, activeGoldLevel,
    activeGamGoldLevel, activeGamSilverLevel, activeGamSilverAge,
    vaultSkillId, vault1Id, vault2Id, onChangeVault1, onChangeVault2,
    onPickCopVault, onClearVaultSkill, selectedCounts,
    dResult, shownD, scoringSystem, selectorOpen, onSetSelectorOpen,
  } = props;
  const { t, resolveSkill } = useApp();

  if (isPair) {
    const pairSlots: { key: string; label: string; skill: Skill; onRemove: () => void }[] = [];
    const vault1Skill = vault1Id ? resolveSkill(vault1Id) : undefined;
    const vault2Skill = vault2Id ? resolveSkill(vault2Id) : undefined;
    if (vault1Skill) {
      pairSlots.push({
        key: 'v1',
        label: isMT ? t.gamDscore.mtJump1 : t.goldDscore.vault1,
        skill: vault1Skill,
        onRemove: () => onChangeVault1(undefined),
      });
    }
    if (vault2Skill) {
      pairSlots.push({
        key: 'v2',
        label: isMT ? t.gamDscore.mtJump2 : t.goldDscore.vault2,
        skill: vault2Skill,
        onRemove: () => onChangeVault2(undefined),
      });
    }

    return (
      <div className="space-y-2">
        {pairSlots.length === 0 ? (
          <button
            type="button"
            className="kh-btn pressable w-full"
            data-variant="tone"
            data-tone={apparatus}
            onClick={() => onSetSelectorOpen(true)}
          >
            <Plus size={18} /> {t.routinesTab.chooseVaults}
          </button>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="kh-label !mb-0">
                {isMT ? t.routinesTab.elements : t.terms.vaults}
              </span>
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                data-variant="tone"
                data-tone={apparatus}
                onClick={() => onSetSelectorOpen(true)}
              >
                {t.routinesTab.changeVaults}
              </button>
            </div>
            <ol className="space-y-1.5">
              {pairSlots.map((entry) => (
                <PairVaultSelectedRow
                  key={entry.key}
                  apparatus={apparatus}
                  label={entry.label}
                  skill={entry.skill}
                  onRemove={entry.onRemove}
                />
              ))}
            </ol>
          </>
        )}

        {selectorOpen && (
          <FgiVaultPickerModal
            key="fgi-pair-vault-picker"
            kind={pairKind}
            apparatus={apparatus}
            silverLevel={activeSilverLevel}
            silverAgeGroup={activeSilverAge}
            goldLevel={activeGoldLevel}
            gamGoldLevel={activeGamGoldLevel && activeGamGoldLevel !== 'A1' ? activeGamGoldLevel : undefined}
            gamSilverLevel={activeGamSilverLevel && activeGamSilverLevel !== 'ECCELLENZA' ? activeGamSilverLevel : undefined}
            gamSilverAgeGroup={activeGamSilverAge}
            vault1Id={vault1Id}
            vault2Id={vault2Id}
            onChangeVault1={onChangeVault1}
            onChangeVault2={onChangeVault2}
            dResult={dResult}
            shownD={shownD}
            scoringSystem={scoringSystem}
            onClose={() => onSetSelectorOpen(false)}
          />
        )}
      </div>
    );
  }

  const vaultSkill = vaultSkillId ? resolveSkill(vaultSkillId) : undefined;

  return (
    <div className="space-y-2">
      {!vaultSkill ? (
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-variant="tone"
          data-tone="VT"
          onClick={() => onSetSelectorOpen(true)}
        >
          <Plus size={18} /> {t.routinesTab.chooseVault}
        </button>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="kh-label !mb-0">{t.terms.vault}</span>
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              data-variant="tone"
              data-tone="VT"
              onClick={() => onSetSelectorOpen(true)}
            >
              {t.routinesTab.changeVault}
            </button>
          </div>
          <ol className="space-y-1">
            <li className="flex items-center gap-2 rounded-2xl bg-inset p-1.5 pr-2">
              <SkillRowCompact skill={vaultSkill} symbolSize={32} />
              <button
                type="button"
                className="kh-mini-btn pressable flex-none"
                onClick={onClearVaultSkill}
                aria-label={t.common.remove}
                title={t.common.remove}
              >
                <X size={16} />
              </button>
            </li>
          </ol>
        </>
      )}

      {selectorOpen && (
        <ElementSelectorModal
          key="single-vault-selector"
          mode="vault"
          apparatus="VT"
          silverLevel={isSilver ? activeSilverLevel : undefined}
          gamSilverLevel={isGamSilver ? activeGamSilverLevel : undefined}
          gamGoldLevel={isGamGoldAllievi ? activeGamGoldLevel : undefined}
          selectedCounts={selectedCounts}
          onAdd={onPickCopVault}
          onRemove={onClearVaultSkill}
          scoringSystem={scoringSystem}
          stacked
          onClose={() => onSetSelectorOpen(false)}
        />
      )}
    </div>
  );
}

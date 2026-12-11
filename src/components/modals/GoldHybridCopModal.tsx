import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { LETTER_VALUE } from '../../engine/dscore/constants';
import type { GoldCopSlotRequirement, Skill } from '../../types';
import { fmt, formatScore, rankSkillCandidates } from '../../utils/search';
import { SearchInput } from '../common/Controls';
import { Modal } from '../common/Modal';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { EmptyHint } from '../common/Tile';

function matchesRequirement(skill: Skill, req: GoldCopSlotRequirement, relaxCategory = false): boolean {
  if (skill.source !== 'COP_2025_2028') return false;
  const letter = skill.difficultyLetter;
  if (req.exactLetter && letter !== req.exactLetter) return false;
  if (req.minLetter) {
    if (!letter || LETTER_VALUE[letter] < LETTER_VALUE[req.minLetter]) return false;
  }
  if (relaxCategory) return true;

  if (req.category === 'DANCE' && skill.copMeta?.category !== 'DANCE') return false;
  if (req.category === 'TURN') {
    const isTurn = (skill.apparatus === 'BB' && skill.elementGroup === 3) ||
      (skill.apparatus === 'FX' && skill.elementGroup === 2) ||
      Boolean(skill.copMeta?.isTurn360);
    if (!isTurn) return false;
  }
  if (req.category === 'ACRO' && skill.copMeta?.category !== 'ACRO') return false;
  if (req.category === 'DISMOUNT' && !skill.isDismount && skill.copMeta?.category !== 'DISMOUNT') return false;
  if (req.category === 'MOUNT' && skill.elementGroup !== 1) return false;
  if (req.category === 'FLIGHT' && !skill.copMeta?.isFlight) return false;
  if (req.direction && skill.copMeta?.direction && skill.copMeta.direction !== req.direction) return false;
  return true;
}

/**
 * Compact skippable picker for Gold Avanzato L3–L5 cells that reference FIG CoP 2025–2028
 * difficulty letters (e.g. `"B" + "C"` or `Salto ginnico "C"`).
 */
export function GoldHybridCopModal({
  skill,
  onComplete,
  onClose,
}: {
  skill: Skill;
  onComplete: (boundCopSkillIds?: string[]) => void;
  onClose: () => void;
}) {
  const { t, lang, allSkills, skillName } = useApp();
  const reqs = skill.goldAvanzatoMeta?.copRequirements ?? [];
  const [step, setStep] = useState(0);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [query, setQuery] = useState('');

  const activeReq = reqs[step];

  const candidates = useMemo(() => {
    if (!activeReq) return [];
    const byApp = allSkills.filter((s) => s.apparatus === skill.apparatus && s.source === 'COP_2025_2028');
    let matched = byApp.filter((s) => matchesRequirement(s, activeReq, false));
    if (matched.length === 0) {
      matched = byApp.filter((s) => matchesRequirement(s, activeReq, true));
    }
    const typed = query.trim();
    if (!typed) return matched.slice(0, 60);
    return rankSkillCandidates(
      typed,
      matched.map((s) => ({
        id: s.id,
        label: skillName(s),
        alt: [s.nameEn, s.nameIt].filter(Boolean).join(' '),
        codeNumber: s.codeNumber,
        eponym: s.eponym,
        difficultyValue: s.difficultyValue,
        isPersonal: false,
        recency: '',
        skill: s,
      })),
      { limit: 60 },
    ).map((c) => c.skill);
  }, [allSkills, skill.apparatus, activeReq, query, skillName]);

  if (!activeReq) return null;

  const valueLabel = skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : '';
  const eyebrow = `${skill.nameIt ?? skill.nameEn}${valueLabel ? ` · ${valueLabel}` : ''}`;

  const pickSkill = (copSkillId: string) => {
    const nextPicked = [...pickedIds, copSkillId];
    if (step + 1 < reqs.length) {
      setPickedIds(nextPicked);
      setStep(step + 1);
      setQuery('');
    } else {
      onComplete(nextPicked);
    }
  };

  return (
    <Modal
      fitContent
      tone={skill.apparatus}
      title={t.selector.hybridCopTitle}
      eyebrow={eyebrow}
      onBack={onClose}
      onClose={onClose}
      footer={(
        <button
          type="button"
          className="kh-btn pressable w-full"
          onClick={() => onComplete(undefined)}
        >
          {t.selector.hybridCopSkip}
        </button>
      )}
    >
      <div className="space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">
          {fmt(t.selector.hybridCopStep, { i: step + 1, n: reqs.length, req: activeReq.label })}
        </div>

        <SearchInput
          value={query}
          onChange={setQuery}
          onClear={() => setQuery('')}
          clearLabel={t.common.clear}
          placeholder={t.selector.searchElements}
          ariaLabel={t.selector.searchElements}
        />

        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
          {candidates.length === 0 ? (
            <EmptyHint variant="inset">{t.common.noMatches}</EmptyHint>
          ) : (
            candidates.map((cand) => (
              <button
                key={cand.id}
                type="button"
                data-tone={skill.apparatus}
                onClick={() => pickSkill(cand.id)}
                className="pressable flex w-full items-center gap-2.5 rounded-[var(--inner-radius)] border border-line bg-inset px-3 py-2 text-left transition-colors hover:border-tone-border hover:bg-hover"
              >
                <ShorthandSymbol skill={cand} size={28} />
                <div className="min-w-0 flex-1">
                  <div className="text-[0.8125rem] font-bold leading-snug break-words whitespace-normal text-ink">
                    {skillName(cand)}
                  </div>
                  <div className="text-[11px] font-semibold text-muted">
                    {[cand.codeNumber, cand.eponym].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {cand.difficultyLetter && (
                  <span className="kh-tag flex-none tabular-nums" data-tone={skill.apparatus}>
                    {cand.difficultyLetter}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}

import { Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ROMAN, STATUS_TONE, VAULT_GROUPS } from '../../data/apparatus';
import type { Skill } from '../../types';
import { formatScore } from '../../utils/search';
import { ImageLightbox } from '../common/ImageLightbox';
import { Modal } from '../common/Modal';
import { SelectorActionBar, type SelectorMode } from '../common/SelectorActionBar';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { SkillIllustration } from '../common/SkillIllustration';

/** Full skill inspection dialog opened from the `↗` button on any Element Selector card. */
export function SkillDetailModal({
  skillId,
  stacked,
  selectorMode,
  selectedCount = 0,
  onAdd,
  onRemove,
  onClose,
}: {
  skillId: string;
  stacked?: boolean;
  selectorMode?: SelectorMode;
  selectedCount?: number;
  onAdd?: (skillId: string) => void;
  onRemove?: (skillId: string) => void;
  onClose: () => void;
}) {
  const { state, t, lang, code, apparatusName, skillName, resolveSkill, openModal } = useApp();
  const skill = resolveSkill(skillId);
  const learning = state.learningSkills.find((entry) => entry.skillId === skillId);
  const [lightboxSkill, setLightboxSkill] = useState<Skill | null>(null);
  const [localCount, setLocalCount] = useState(selectedCount);
  const [seenSelectedCount, setSeenSelectedCount] = useState(selectedCount);
  if (seenSelectedCount !== selectedCount) {
    setSeenSelectedCount(selectedCount);
    setLocalCount(selectedCount);
  }

  useEffect(() => {
    if (!skill) onClose();
  }, [skill, onClose]);

  if (!skill) return null;

  const primaryName = skillName(skill);

  const isVT = skill.apparatus === 'VT';
  const vaultGroupName = isVT && skill.elementGroup
    ? VAULT_GROUPS.find((g) => g.group === skill.elementGroup)?.name[lang]
    : undefined;

  const difficultyLabel = isVT
    ? (skill.difficultyValue !== undefined ? `D ${formatScore(skill.difficultyValue, lang, 2)}` : undefined)
    : [skill.difficultyLetter, skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 1) : undefined]
        .filter(Boolean)
        .join(' / ');

  return (
    <Modal
      title={skill.eponym || primaryName}
      eyebrow={`${code(skill.apparatus)} · ${apparatusName(skill.apparatus)}${skill.codeNumber ? ` · ${skill.codeNumber}` : ''}`}
      tone={skill.apparatus}
      onBack={stacked ? onClose : undefined}
      onClose={onClose}
      footer={(
        <div className="space-y-2">
          {onAdd && selectorMode && (
            <SelectorActionBar
              standalone
              mode={selectorMode}
              count={localCount}
              onAdd={() => {
                onAdd(skill.id);
                onClose();
              }}
              onRemove={onRemove ? () => {
                onRemove(skill.id);
                setLocalCount((c) => Math.max(0, c - 1));
              } : undefined}
            />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              className="kh-btn pressable"
              onClick={() => openModal({ type: 'skill', skillId: skill.id, stacked: true })}
              aria-label={t.common.edit}
              title={t.common.edit}
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              className="kh-btn pressable flex-1"
              data-variant="solid"
              onClick={onClose}
            >
              {t.common.done}
            </button>
          </div>
        </div>
      )}
    >
      <div className="space-y-4">
        <button
          type="button"
          className="block w-full rounded-xl transition-transform active:scale-[0.98]"
          data-tone={skill.apparatus}
          aria-label={t.selector.zoomIllustration}
          onClick={() => setLightboxSkill(skill)}
        >
          <SkillIllustration skill={skill} className="h-44 w-full" fallbackSize={96} />
        </button>

        <div className="flex items-start gap-3" data-tone={skill.apparatus}>
          <ShorthandSymbol skill={skill} size={44} />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-base font-extrabold leading-snug break-words whitespace-normal text-ink">
              {primaryName}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {skill.codeNumber && (
            <span className="kh-tag tabular-nums">{skill.codeNumber}</span>
          )}
          {skill.elementGroup && (
            <span className="kh-tag">
              {isVT
                ? `${t.routinesTab.vaultGroup} ${ROMAN[skill.elementGroup]}${vaultGroupName ? ` · ${vaultGroupName}` : ''}`
                : `${t.skillsTab.elementGroup} ${ROMAN[skill.elementGroup]}`}
            </span>
          )}
          {difficultyLabel && (
            <span className="kh-tag tabular-nums" data-tone={skill.apparatus}>
              {difficultyLabel}
            </span>
          )}
          {skill.isDismount && (
            <span className="kh-tag">{t.skillsTab.isDismount}</span>
          )}
          {skill.hasLanding && (
            <span className="kh-tag">{t.skillsTab.hasLanding}</span>
          )}
          <span className="kh-tag">
            {skill.source === 'COP_2025_2028' ? t.selector.officialCop : t.selector.custom}
          </span>
        </div>

        {learning && (
          <div className="space-y-2 rounded-[var(--inner-radius)] bg-inset p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="kh-tag" data-tone={STATUS_TONE[learning.status]}>
                {t.status[learning.status]}
              </span>
              {learning.environmentTags.map((env) => (
                <span key={env} className="kh-tag">{t.env[env]}</span>
              ))}
            </div>
            {learning.notes && (
              <p className="whitespace-pre-wrap break-words text-[0.8125rem] leading-snug text-muted">
                {learning.notes}
              </p>
            )}
          </div>
        )}
      </div>
      <ImageLightbox
        skill={lightboxSkill}
        mode={selectorMode}
        selectedCount={localCount}
        onAdd={onAdd ? (id) => {
          onAdd(id);
          setLightboxSkill(null);
          onClose();
        } : undefined}
        onRemove={onRemove ? (id) => {
          onRemove(id);
          setLocalCount((c) => Math.max(0, c - 1));
        } : undefined}
        onClose={() => setLightboxSkill(null)}
      />
    </Modal>
  );
}

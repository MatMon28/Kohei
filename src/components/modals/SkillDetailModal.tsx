import { Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ROMAN, STATUS_TONE, VAULT_GROUPS } from '../../data/apparatus';
import type { Skill } from '../../types';
import { fmt, formatScore } from '../../utils/search';
import { ImageLightbox } from '../common/ImageLightbox';
import { Modal } from '../common/Modal';
import { SelectorActionBar, type SelectorMode } from '../common/SelectorActionBar';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { SkillIllustration } from '../common/SkillIllustration';
import { GoldColBadge } from './GoldSelectorParts';
import { SilverColBadge, silverRoleLabel } from './SilverSelectorParts';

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
  const silverMeta = skill.source === 'FGI_SILVER_2026' ? skill.silverMeta : undefined;
  const goldBaseMeta = skill.source === 'FGI_GOLD_BASE_2026' ? skill.goldBaseMeta : undefined;
  const goldAvzMeta = skill.source === 'FGI_GOLD_AVANZATO_2026' ? skill.goldAvanzatoMeta : undefined;
  const gamMeta = (skill.source === 'FGI_GAM_GOLD_2026' || skill.source === 'FGI_GAM_SILVER_2026') ? skill.gamMeta : undefined;
  const fgiMeta = silverMeta ?? goldBaseMeta ?? goldAvzMeta;

  const isVT = skill.apparatus === 'VT';
  const vaultGroupName = isVT && skill.elementGroup
    ? VAULT_GROUPS.find((g) => g.group === skill.elementGroup)?.name[lang]
    : undefined;

  const difficultyLabel = !fgiMeta && !gamMeta
    ? (isVT
        ? (skill.difficultyValue !== undefined ? `D ${formatScore(skill.difficultyValue, lang, 2)}` : undefined)
        : [skill.difficultyLetter, skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 1) : undefined]
            .filter(Boolean)
            .join(' / '))
    : undefined;

  const sourceLabel =
    skill.source === 'COP_2025_2028'
      ? t.selector.officialCop
      : skill.source === 'FGI_SILVER_2026'
        ? t.selector.officialSilver
        : skill.source === 'FGI_GOLD_BASE_2026'
          ? t.selector.officialGoldBase
          : skill.source === 'FGI_GOLD_AVANZATO_2026'
            ? t.selector.officialGoldAvanzato
            : skill.source === 'FGI_GAM_GOLD_2026'
              ? t.selector.officialGamGold
              : skill.source === 'FGI_GAM_SILVER_2026'
                ? t.selector.officialGamSilver
                : t.selector.custom;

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
        {!fgiMeta && !gamMeta && (
          <button
            type="button"
            className="block w-full rounded-xl transition-transform active:scale-[0.98]"
            data-tone={skill.apparatus}
            aria-label={t.selector.zoomIllustration}
            onClick={() => setLightboxSkill(skill)}
          >
            <SkillIllustration skill={skill} className="h-44 w-full" fallbackSize={96} />
          </button>
        )}

        <div className="flex items-start gap-3" data-tone={skill.apparatus}>
          <ShorthandSymbol skill={skill} size={44} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="text-base font-extrabold leading-snug break-words whitespace-normal text-ink">
              {fgiMeta ? fgiMeta.expandedIt : gamMeta ? gamMeta.expandedIt : primaryName}
            </div>
            {(fgiMeta || (gamMeta && gamMeta.expandedIt !== (skill.nameIt ?? skill.nameEn))) && (
              <div className="rounded-xl bg-inset px-2.5 py-2 space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] text-muted">
                  {t.selector.officialAbbrevRef}
                </div>
                {fgiMeta && fgiMeta.alternatives.length > 1 ? (
                  <div className="space-y-1">
                    {fgiMeta.alternatives.map((alt, idx) => (
                      <div key={`${skill.id}-det-alt-${idx}`}>
                        {idx > 0 && (
                          <div className="my-0.5 text-[10px] font-extrabold uppercase tracking-[0.05em] text-muted">
                            {t.selector.silverOrDivider}
                          </div>
                        )}
                        <div className="text-xs font-semibold leading-snug break-words whitespace-normal text-ink">
                          {alt}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs font-semibold leading-snug break-words whitespace-normal text-ink">
                    {skill.nameIt ?? skill.nameEn}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {!fgiMeta && !gamMeta && skill.codeNumber && (
            <span className="kh-tag tabular-nums">{skill.codeNumber}</span>
          )}
          {gamMeta && (
            <>
              <span className="kh-tag tabular-nums" data-tone={skill.apparatus}>
                {gamMeta.kind === 'COMPULSORY_ROW'
                  ? fmt(t.selector.gamCompulsoryRow, { n: gamMeta.compulsoryRow ?? 1 })
                  : gamMeta.kind === 'MT_JUMP'
                    ? `M${gamMeta.mtMatrix ?? 1}`
                    : gamMeta.kind === 'VAULT'
                      ? `Gr.${gamMeta.vaultGroup ?? 'A'}`
                      : (skill.codeNumber ?? 'P')}
                {skill.difficultyValue !== undefined ? ` · ${formatScore(skill.difficultyValue, lang, 2)}` : ''}
              </span>
              {gamMeta.phVariant && (
                <span className="kh-tag">{gamMeta.phVariant}</span>
              )}
              {gamMeta.noDismount && (
                <span className="kh-tag">{lang === 'it' ? 'No uscita' : 'No dismount'}</span>
              )}
              {gamMeta.noDismountExceptLA && (
                <span className="kh-tag">{lang === 'it' ? 'Uscita solo LA' : 'LA dismount only'}</span>
              )}
              {gamMeta.bonusHighlightedLevels && gamMeta.bonusHighlightedLevels.length > 0 && (
                <span className="kh-tag" data-tone="OK">
                  ★ {t.gamDscore.bonusTotalLabel} +0.50 ({gamMeta.bonusHighlightedLevels.join(', ')})
                </span>
              )}
            </>
          )}
          {skill.elementGroup && (
            <span className="kh-tag">
              {isVT
                ? `${t.routinesTab.vaultGroup} ${ROMAN[skill.elementGroup]}${vaultGroupName ? ` · ${vaultGroupName}` : ''}`
                : `${t.skillsTab.elementGroup} ${ROMAN[skill.elementGroup]}`}
            </span>
          )}
          {silverMeta ? (
            <>
              <span className="kh-tag tabular-nums">{silverMeta.baseLevel}</span>
              <SilverColBadge
                column={silverMeta.column}
                value={skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : ''}
                ariaLabel={fmt(t.selector.silverCol, { col: silverMeta.column })}
              />
            </>
          ) : (goldBaseMeta || goldAvzMeta) ? (
            <GoldColBadge
              tag={goldAvzMeta ? `R${goldAvzMeta.row}${goldAvzMeta.column}` : `R${goldBaseMeta!.row}`}
              value={skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : ''}
              highlighted={Boolean(goldAvzMeta?.isGrey || goldAvzMeta?.hasBonusB || goldBaseMeta?.isMandatory)}
            />
          ) : difficultyLabel ? (
            <span className="kh-tag tabular-nums" data-tone={skill.apparatus}>
              {difficultyLabel}
            </span>
          ) : null}
          {silverMeta && (
            <span className="kh-tag">{silverRoleLabel(silverMeta.role, t)}</span>
          )}
          {skill.isDismount && (
            <span className="kh-tag">{t.skillsTab.isDismount}</span>
          )}
          {skill.hasLanding && (
            <span className="kh-tag">{t.skillsTab.hasLanding}</span>
          )}
          <span className="kh-tag">{sourceLabel}</span>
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

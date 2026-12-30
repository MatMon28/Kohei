import { X } from 'lucide-react';
import { useEffect, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import type { Skill } from '../../types';
import { sanitizeLocalMediaPath } from '../../utils/mediaPath';
import { SelectorActionBar, type SelectorMode } from './SelectorActionBar';
import { ShorthandSymbol } from './ShorthandSymbol';

/**
 * Lightweight centered lightbox for inspecting a skill's illustration (or shorthand fallback)
 * at full size using semantic theme tokens, with optional selector add/remove actions.
 */
export function ImageLightbox({
  skill,
  mode,
  selectedCount = 0,
  onAdd,
  onRemove,
  onClose,
}: {
  skill: Skill | null;
  mode?: SelectorMode;
  selectedCount?: number;
  onAdd?: (skillId: string) => void;
  onRemove?: (skillId: string) => void;
  onClose: () => void;
}) {
  const { t, skillName } = useApp();

  useEffect(() => {
    if (!skill) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [skill, onClose]);

  if (!skill) return null;

  const title = skillName(skill);
  const safeSkillImage = sanitizeLocalMediaPath(skill.skillImagePath);
  const imgPath = safeSkillImage || sanitizeLocalMediaPath(skill.shorthandSvgPath);
  const isMultiColor = Boolean(safeSkillImage && skill.skillImageMultiColor);

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-no-swipe
    >
      <div
        className="kh-dialog-scrim anim-backdrop fixed inset-0 bg-canvas/80 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className="anim-pop relative z-10 flex w-full max-w-md flex-col items-center gap-3 rounded-[var(--card-radius)] border border-line bg-card p-5 text-ink shadow-xl"
        data-tone={skill.apparatus}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex w-full items-center justify-between gap-3">
          <div className="min-w-0 flex-1 text-sm font-extrabold leading-snug break-words text-ink">
            {skill.eponym ? `${skill.eponym} · ${title}` : title}
          </div>
          <button
            type="button"
            className="kh-mini-btn pressable flex-none"
            aria-label={t.common.close}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        {imgPath ? (
          isMultiColor ? (
            <div className="kh-illustration-color flex h-64 w-64 items-center justify-center overflow-hidden rounded-2xl bg-tone-soft p-4 sm:h-80 sm:w-80">
              <img
                src={imgPath}
                alt={title}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div
              className="flex h-64 w-64 items-center justify-center overflow-hidden rounded-2xl bg-tone-soft p-4 text-tone-ink sm:h-80 sm:w-80"
              data-tone-ink
            >
              <span
                className="kh-mono-mask"
                style={{ WebkitMaskImage: `url("${imgPath}")`, maskImage: `url("${imgPath}")` } as CSSProperties}
              />
            </div>
          )
        ) : (
          <ShorthandSymbol skill={skill} size={180} />
        )}

        {onAdd && mode && (
          <SelectorActionBar
            standalone
            mode={mode}
            count={selectedCount}
            onAdd={() => {
              onAdd(skill.id);
              onClose();
            }}
            onRemove={onRemove ? () => onRemove(skill.id) : undefined}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}

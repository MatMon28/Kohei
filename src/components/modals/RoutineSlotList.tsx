import { GripVertical, Link2, Plus, Unlink2, X } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import { isEccellenzaElementCappedAtC } from '../../data/fgiLevels';
import type { DScoreResult } from '../../engine/dscore';
import type { Apparatus, GoldLevelId, SilverLevelId } from '../../types';
import { fmt, formatScore } from '../../utils/search';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { SkillRowCompact } from '../common/SkillRowCompact';
import { NumericKeypadModal } from './NumericKeypadModal';

export interface RoutineSlotDraft {
  slotId: string;
  skillId: string;
  selectedAlternativeIndex?: number;
  boundCopSkillIds?: string[];
  colJFaultOrFall?: boolean;
  connectedToNext?: boolean;
  cv?: number;
  auto?: number;
}

/** Ordered routine element list with pointer-event DnD reordering, Col. J fault toggle, CV link toggles, and keypad CV override. */
export function RoutineSlotList({
  apparatus,
  slots,
  dResult,
  allowCvLinks,
  isEccellenza,
  isGoldAvanzato,
  activeSilverLevel,
  activeGoldLevel,
  onReorder,
  onRemoveSlot,
  onToggleColJ,
  onToggleLink,
  onChangeCv,
  onOpenSelector,
}: {
  apparatus: Apparatus;
  slots: readonly RoutineSlotDraft[];
  dResult: DScoreResult;
  allowCvLinks: boolean;
  isEccellenza: boolean;
  isGoldAvanzato: boolean;
  activeSilverLevel: SilverLevelId;
  activeGoldLevel?: GoldLevelId;
  onReorder: (from: number, to: number) => void;
  onRemoveSlot: (slotId: string) => void;
  onToggleColJ: (slotId: string) => void;
  onToggleLink: (slotId: string) => void;
  onChangeCv: (slotId: string, cv: number | undefined) => void;
  onOpenSelector?: () => void;
}): ReactElement {
  const { t, lang, resolveSkill, skillName } = useApp();
  const [editingCvSlotId, setEditingCvSlotId] = useState<string | null>(null);
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(slots.length, onReorder);

  if (slots.length === 0) {
    return (
      <button
        type="button"
        className="kh-btn pressable w-full"
        data-variant="tone"
        data-tone={apparatus}
        onClick={onOpenSelector}
      >
        <Plus size={18} /> {t.selector.chooseElements}
      </button>
    );
  }

  const editingCvIndex = editingCvSlotId ? slots.findIndex((s) => s.slotId === editingCvSlotId) : -1;
  const editingCvSlot = editingCvIndex >= 0 ? slots[editingCvIndex] : undefined;
  const editingCvLine = editingCvSlot ? dResult.breakdown.find((b) => b.slotId === editingCvSlot.slotId) : undefined;
  const editingAutoCv = editingCvLine?.autoConnectionBonus ?? 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="kh-label !mb-0">{`${t.routinesTab.elements} · ${slots.length}`}</span>
        {onOpenSelector && (
          <button
            type="button"
            className="kh-btn pressable"
            data-size="sm"
            data-variant="tone"
            data-tone={apparatus}
            onClick={onOpenSelector}
          >
            <Plus size={14} strokeWidth={2.8} /> {t.routinesTab.addElement}
          </button>
        )}
      </div>

      <ol className="space-y-1">
        {slots.map((slot, index) => {
          const skill = resolveSkill(slot.skillId);
          const nextSkill = index < slots.length - 1 ? resolveSkill(slots[index + 1].skillId) : undefined;
          const dragging = dragIndex === index;
          const line = dResult.breakdown.find((b) => b.slotId === slot.slotId);
          const effCV = line?.effectiveConnectionBonus ?? 0;
          const showSbLink =
            isGoldAvanzato &&
            apparatus === 'SB' &&
            index < slots.length - 1 &&
            Boolean(skill?.goldAvanzatoMeta?.hasBonusB) &&
            Boolean(nextSkill?.goldAvanzatoMeta?.hasBonusB) &&
            skill?.goldAvanzatoMeta?.row !== nextSkill?.goldAvanzatoMeta?.row;
          const showLink = (allowCvLinks && index < slots.length - 1) || showSbLink;
          const showColJToggle =
            isGoldAvanzato &&
            (activeGoldLevel === 'AVANZATO_L4' || activeGoldLevel === 'AVANZATO_L5') &&
            apparatus !== 'SB' &&
            skill?.goldAvanzatoMeta?.column === 'J';
          const boundCopNames = slot.boundCopSkillIds?.length
            ? slot.boundCopSkillIds
                .map((id) => resolveSkill(id))
                .filter((s): s is NonNullable<typeof s> => Boolean(s))
                .map((s) => skillName(s))
                .join(' + ')
            : undefined;
          const slotAlts = skill?.silverMeta?.alternatives ?? skill?.goldBaseMeta?.alternatives ?? skill?.goldAvanzatoMeta?.alternatives;

          return (
            <li
              key={slot.slotId}
              ref={registerRow(index)}
              {...getRowDragProps(index)}
              className="space-y-1"
            >
              <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-2xl bg-inset p-1.5 transition-shadow ${dragging ? 'shadow-lg ring-2 ring-tone-border' : ''} ${line && !line.counted ? 'opacity-65' : ''}`}>
                <span className="flex min-w-0 basis-full items-center gap-2 sm:basis-0 sm:flex-1">
                  <button
                    type="button"
                    className="kh-mini-btn cursor-grab active:cursor-grabbing text-muted"
                    aria-label={t.common.dragToReorder}
                    title={t.common.dragToReorder}
                    {...getHandleProps(index)}
                  >
                    <GripVertical size={16} />
                  </button>
                  <span className="w-5 flex-none text-center text-xs font-extrabold tabular-nums text-muted">{index + 1}</span>
                  {skill ? (
                    <SkillRowCompact
                      skill={skill}
                      symbolSize={32}
                      showSilverRow
                      extraSub={boundCopNames ? fmt(t.goldDscore.boundCopSkills, { names: boundCopNames }) : undefined}
                      displayNameOverride={
                        slot.selectedAlternativeIndex !== undefined
                          ? slotAlts?.[slot.selectedAlternativeIndex]
                          : undefined
                      }
                      badgeOverride={
                        isEccellenza && skill.difficultyLetter && isEccellenzaElementCappedAtC(activeSilverLevel, apparatus, skill.difficultyValue)
                          ? `${skill.difficultyLetter} → C`
                          : undefined
                      }
                    />
                  ) : (
                    <span className="min-w-0 flex-1 truncate text-[0.875rem] font-bold">{t.common.deletedItem}</span>
                  )}
                </span>
                <span className="ml-auto flex flex-none items-center gap-1">
                  <button
                    type="button"
                    className="kh-mini-btn pressable"
                    onClick={() => onRemoveSlot(slot.slotId)}
                    aria-label={t.common.remove}
                    title={t.common.remove}
                  >
                    <X size={16} />
                  </button>
                </span>
              </div>

              {showColJToggle && (
                <div className="flex flex-wrap items-center gap-1.5 pl-8">
                  <button
                    type="button"
                    aria-pressed={Boolean(slot.colJFaultOrFall)}
                    onClick={() => onToggleColJ(slot.slotId)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold transition-colors ${
                      slot.colJFaultOrFall ? 'bg-tone text-tone-ink' : 'bg-inset text-muted hover:bg-hover'
                    }`}
                    data-tone={slot.colJFaultOrFall ? 'FAIL' : undefined}
                  >
                    {t.goldDscore.colJFault}
                  </button>
                </div>
              )}

              {showLink && (
                <div className="flex flex-wrap items-center gap-1.5 pl-8">
                  <button
                    type="button"
                    onClick={() => onToggleLink(slot.slotId)}
                    aria-pressed={Boolean(slot.connectedToNext)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold transition-colors ${
                      slot.connectedToNext
                        ? 'bg-tone text-tone-ink'
                        : 'bg-inset text-muted hover:bg-hover'
                    }`}
                  >
                    {slot.connectedToNext ? <Link2 size={12} /> : <Unlink2 size={12} />}
                    {slot.connectedToNext ? t.dscore.linked : t.dscore.link}
                  </button>
                  {allowCvLinks && (slot.connectedToNext || slot.cv !== undefined) && (
                    <button
                      type="button"
                      className="kh-chip pressable !min-h-6 !px-2 !text-[11px] tabular-nums"
                      data-tone={slot.cv !== undefined ? apparatus : 'PB'}
                      aria-pressed={slot.cv !== undefined || effCV > 0}
                      onClick={() => setEditingCvSlotId(slot.slotId)}
                    >
                      {formatScore(effCV, lang, 2)} {t.dscore.cv}
                    </button>
                  )}
                  {showSbLink && slot.connectedToNext && effCV > 0 && (
                    <span className="kh-tag !h-5 !text-[11px] tabular-nums" data-tone="PB">
                      {formatScore(effCV, lang, 2)}
                    </span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {editingCvSlot && (
        <NumericKeypadModal
          title={`${t.routinesTab.cvManual} · ${editingCvIndex + 1}`}
          initialValue={editingCvSlot.cv !== undefined ? editingCvSlot.cv : editingAutoCv}
          allowDecimal
          min={0}
          max={5}
          tone={apparatus}
          onSave={(cv) => onChangeCv(editingCvSlot.slotId, cv)}
          onReset={editingCvSlot.cv !== undefined ? () => onChangeCv(editingCvSlot.slotId, undefined) : undefined}
          resetLabel={t.dscore.resetCalculated}
          onClose={() => setEditingCvSlotId(null)}
        />
      )}
    </div>
  );
}

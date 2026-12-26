import { Lock } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { saveSkill } from '../../context/actions';
import { DIFFICULTY_LETTERS, ELEMENT_ICONS, ENVIRONMENTS, LEARNING_STATUSES, ROMAN, STATUS_TONE } from '../../data/apparatus';
import type { Apparatus, DifficultyLetter, ElementIconId, EnvironmentTag, LearningStatus, Skill } from '../../types';
import { uid } from '../../utils/ids';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { ChipChoice, ChipMulti, Field, SwitchRow } from '../common/Controls';
import { Modal } from '../common/Modal';
import { ElementIcon } from '../common/ShorthandSymbol';
import { SkillRowCompact } from '../common/SkillRowCompact';
import { KeypadNumField } from './NumericKeypadModal';

interface Props {
  skillId?: string;
  apparatus?: Apparatus;
  name?: string;
  /** Opened on top of another dialog (routine builder, logging sheet): shows a Back button. */
  stacked?: boolean;
  /** Whether saving should also create/update a LearningSkill record (false when creating inline for a routine). */
  addToLearning?: boolean;
  dockId?: string;
  onSaved?: (id: string) => void;
  onClose: () => void;
}

/**
 * New / edit skill.
 * - Custom skills use a single `name` field (no separate IT input) and allow editing all technical metadata.
 * - Official CoP skills (`source === 'COP_2025_2028'`) lock all technical metadata and allow editing only
 *   personal custom name, LearningSkill status, environments, and notes.
 */
export function SkillFormModal({ skillId, apparatus, name, stacked, addToLearning = true, dockId, onSaved, onClose }: Props) {
  const { state, mutate, t, lang, apparatusList, code, apparatusName, resolveSkill } = useApp();
  const existing = skillId ? resolveSkill(skillId) : undefined;
  const learning = existing ? state.learningSkills.find((entry) => entry.skillId === existing.id) : undefined;
  const locked = Boolean(existing && existing.source !== 'CUSTOM');
  const officialName = existing ? (lang === 'it' && existing.nameIt ? existing.nameIt : existing.nameEn) : '';

  const [ap, setAp] = useState<Apparatus>(existing?.apparatus ?? apparatus ?? apparatusList[0]);
  const [skillTitle, setSkillTitle] = useState(existing?.nameEn ?? name ?? '');
  const [customName, setCustomName] = useState(learning?.customName ?? officialName);
  const [group, setGroup] = useState<string | undefined>(existing?.elementGroup ? String(existing.elementGroup) : undefined);
  const [letter, setLetter] = useState<DifficultyLetter | undefined>(existing?.difficultyLetter);
  const [value, setValue] = useState<number | undefined>(existing?.difficultyValue);
  const [icon, setIcon] = useState<ElementIconId | undefined>(existing?.customIconId);
  const [hasLanding, setHasLanding] = useState(existing?.hasLanding ?? false);
  const [isDismount, setIsDismount] = useState(existing?.isDismount ?? false);
  const [status, setStatus] = useState<LearningStatus>(learning?.status ?? 'LEARNING');
  const [envTags, setEnvTags] = useState<EnvironmentTag[]>(learning?.environmentTags ?? []);
  const [notes, setNotes] = useState(learning?.notes ?? '');

  const save = () => {
    const id = existing?.id ?? uid();
    const skill: Skill = locked && existing
      ? existing
      : {
        id,
        source: 'CUSTOM',
        discipline: existing?.discipline ?? state.profile?.discipline ?? 'MAG',
        apparatus: ap,
        codeNumber: existing?.codeNumber,
        elementGroup: group ? (Number(group) as Skill['elementGroup']) : undefined,
        nameEn: skillTitle.trim(),
        difficultyLetter: letter,
        difficultyValue: value,
        isDismount: isDismount || undefined,
        hasLanding,
        shorthandSvgPath: existing?.shorthandSvgPath ?? null,
        customIconId: icon,
        tags: existing?.tags ?? [],
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };
    const learningId = uid();
    const trimmedCustom = customName.trim();
    const normalizedCustom = locked && trimmedCustom && trimmedCustom !== officialName ? trimmedCustom : undefined;
    mutate((s) => saveSkill(
      s,
      skill,
      addToLearning ? { status, environmentTags: envTags, notes: notes.trim(), customName: normalizedCustom } : undefined,
      learningId,
    ));
    onSaved?.(id);
    onClose();
  };

  const { dirty } = useUnsavedGuard({
    ap,
    skillTitle,
    customName,
    group,
    letter,
    value,
    icon,
    hasLanding,
    isDismount,
    status,
    envTags,
    notes,
  });

  return (
    <Modal title={existing ? t.skillsTab.editSkill : t.skillsTab.newSkill} onClose={onClose} onBack={stacked ? onClose : undefined} tone={ap} dockId={dockId}
      unsaved={{ dirty, onSave: save, canSave: locked || Boolean(skillTitle.trim()) }}
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="tone" data-size="lg" disabled={!locked && !skillTitle.trim()} onClick={save}>{t.common.save}</button>}>
      <div className="space-y-4">
        {locked && existing ? (
          <>
            <div className="rounded-2xl bg-inset p-3">
              <SkillRowCompact skill={existing} symbolSize={38} />
            </div>
            <p className="flex gap-2 rounded-2xl bg-tone-soft px-3 py-2.5 text-xs font-medium leading-snug text-tone-ink">
              <Lock size={14} className="mt-0.5 flex-none" aria-hidden="true" /> {t.skillsTab.copLockedNotice}
            </p>
            <Field label={t.skillsTab.nameEn} hint={t.skillsTab.customCopNameHint}>
              <input
                className="kh-input"
                value={customName}
                onChange={(event) => setCustomName(event.target.value)}
                placeholder={officialName}
                maxLength={90}
                aria-label={t.skillsTab.nameEn}
              />
            </Field>
          </>
        ) : (
          <>
            <Field label={t.skillsTab.nameEn}>
              <input className="kh-input" value={skillTitle} onChange={(event) => setSkillTitle(event.target.value)} placeholder={t.skillsTab.namePlaceholder} maxLength={90}
                aria-label={t.skillsTab.nameEn} autoFocus={!existing && !name} />
            </Field>

            <Field label={t.common.apparatus}>
              <div role="group" aria-label={t.common.apparatus} className="flex flex-wrap gap-1.5">
                {apparatusList.map((entry) => (
                  <button key={entry} type="button" className="kh-chip pressable" data-tone={entry} aria-pressed={entry === ap}
                    onClick={() => setAp(entry)} aria-label={`${code(entry)} · ${apparatusName(entry)}`} title={apparatusName(entry)}>
                    <ApparatusIcon apparatus={entry} size={18} />
                  </button>
                ))}
              </div>
            </Field>

            <Field label={t.elementIcon.title}>
              <div role="group" aria-label={t.elementIcon.title} className="grid grid-cols-4 gap-1.5">
                {ELEMENT_ICONS.map((id) => (
                  <button key={id} type="button" aria-pressed={icon === id} onClick={() => setIcon(icon === id ? undefined : id)}
                    className="kh-chip pressable !h-auto flex-col justify-center !gap-1 !whitespace-normal !rounded-2xl !px-1 py-2.5 text-center !text-[0.6875rem] leading-tight" data-tone={ap}>
                    <ElementIcon id={id} size={20} />
                    {t.elementIcon[id]}
                  </button>
                ))}
              </div>
            </Field>

            <Field label={t.skillsTab.elementGroup} hint={t.common.optional}>
              <ChipChoice value={group} onChange={setGroup} label={t.skillsTab.elementGroup} tone={ap}
                options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: ROMAN[n] }))} />
            </Field>

            <Field label={t.skillsTab.difficulty} hint={t.common.optional}>
              <ChipChoice value={letter} label={t.skillsTab.difficulty} tone={ap} options={DIFFICULTY_LETTERS.map((entry) => ({ value: entry, label: entry }))}
                onChange={(next) => {
                  setLetter(next);
                  setValue(next ? (DIFFICULTY_LETTERS.indexOf(next) + 1) / 10 : undefined);
                }} />
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xs font-bold text-muted">{t.skillsTab.value}</span>
                <KeypadNumField label={t.skillsTab.value} value={value} onChange={setValue} allowDecimal min={0} max={10} placeholder="0.0" size="sm" tone={ap} className="w-24" />
              </div>
            </Field>

            <div className="space-y-3 rounded-2xl bg-inset p-3.5">
              <SwitchRow label={t.skillsTab.hasLanding} hint={t.skillsTab.hasLandingHint} checked={hasLanding} onChange={setHasLanding} />
              <SwitchRow label={t.skillsTab.isDismount} checked={isDismount} onChange={(checked) => { setIsDismount(checked); if (checked) setHasLanding(true); }} />
            </div>
          </>
        )}

        <Field label={t.status.title}>
          <div role="group" aria-label={t.status.title} className="flex flex-wrap gap-1.5">
            {LEARNING_STATUSES.map((entry) => (
              <button key={entry} type="button" className="kh-chip pressable" data-tone={STATUS_TONE[entry]} aria-pressed={status === entry} onClick={() => setStatus(entry)}>{t.status[entry]}</button>
            ))}
          </div>
        </Field>
        <Field label={t.skillsTab.envTags} hint={t.common.optional}>
          <ChipMulti values={envTags} onChange={setEnvTags} label={t.skillsTab.envTags} tone="SR" options={ENVIRONMENTS.map((entry) => ({ value: entry, label: t.env[entry] }))} />
        </Field>
        <Field label={t.skillsTab.learningNotes} hint={t.common.optional}>
          <textarea className="kh-input" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} aria-label={t.skillsTab.learningNotes} />
        </Field>
      </div>
    </Modal>
  );
}

import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { saveSkill } from '../../context/actions';
import { DIFFICULTY_LETTERS, ELEMENT_ICONS, ENVIRONMENTS, LEARNING_STATUSES, ROMAN, STATUS_TONE } from '../../data/apparatus';
import type { Apparatus, DifficultyLetter, ElementIconId, EnvironmentTag, LearningStatus, Skill } from '../../types';
import { uid } from '../../utils/ids';
import { ChipChoice, ChipMulti, Field, NumField, SwitchRow } from '../common/Controls';
import { Modal } from '../common/Modal';
import { ElementIcon } from '../common/ShorthandSymbol';

interface Props {
  skillId?: string;
  apparatus?: Apparatus;
  name?: string;
  /** Opened on top of another dialog (routine builder, logging sheet): shows a Back button. */
  stacked?: boolean;
  onSaved?: (id: string) => void;
  onClose: () => void;
}

/**
 * New / edit skill. Custom skills carry a name, apparatus, optional element group and difficulty, one of the
 * predefined element icons and the `Has landing` toggle. For official CoP skills (`source !== 'CUSTOM'`) the
 * landing flag is locked by the skill definition.
 */
export function SkillFormModal({ skillId, apparatus, name, stacked, onSaved, onClose }: Props) {
  const { state, mutate, t, apparatusList, code, apparatusName } = useApp();
  const existing = skillId ? state.skills.find((skill) => skill.id === skillId) : undefined;
  const learning = existing ? state.learningSkills.find((entry) => entry.skillId === existing.id) : undefined;
  const locked = Boolean(existing && existing.source !== 'CUSTOM');

  const [ap, setAp] = useState<Apparatus>(existing?.apparatus ?? apparatus ?? apparatusList[0]);
  const [nameEn, setNameEn] = useState(existing?.nameEn ?? name ?? '');
  const [nameIt, setNameIt] = useState(existing?.nameIt ?? '');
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
    const skill: Skill = {
      id,
      source: existing?.source ?? 'CUSTOM',
      discipline: existing?.discipline ?? state.profile?.discipline ?? 'MAG',
      apparatus: ap,
      codeNumber: existing?.codeNumber,
      elementGroup: group ? (Number(group) as Skill['elementGroup']) : undefined,
      nameEn: nameEn.trim(),
      nameIt: nameIt.trim() || undefined,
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
    mutate((s) => saveSkill(s, skill, { status, environmentTags: envTags, notes: notes.trim() }, learningId));
    onSaved?.(id);
    onClose();
  };

  return (
    <Modal title={existing ? t.skillsTab.editSkill : t.skillsTab.newSkill} onClose={onClose} onBack={stacked ? onClose : undefined} tone={ap}
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="tone" data-size="lg" disabled={!nameEn.trim()} onClick={save}>{t.common.save}</button>}>
      <div className="space-y-4">
        <Field label={t.skillsTab.nameEn}>
          <input className="kh-input" value={nameEn} onChange={(event) => setNameEn(event.target.value)} placeholder={t.skillsTab.namePlaceholder} maxLength={90}
            aria-label={t.skillsTab.nameEn} autoFocus={!existing && !name} readOnly={locked} />
        </Field>
        <Field label={t.skillsTab.nameIt} hint={t.common.optional}>
          <input className="kh-input" value={nameIt} onChange={(event) => setNameIt(event.target.value)} placeholder={t.skillsTab.nameItPlaceholder} maxLength={90}
            aria-label={t.skillsTab.nameIt} readOnly={locked} />
        </Field>

        <Field label={t.common.apparatus}>
          <div role="group" aria-label={t.common.apparatus} className="flex flex-wrap gap-1.5">
            {apparatusList.map((entry) => (
              <button key={entry} type="button" className="kh-chip pressable" data-tone={entry} aria-pressed={entry === ap} disabled={locked}
                onClick={() => setAp(entry)} aria-label={`${code(entry)} · ${apparatusName(entry)}`} title={apparatusName(entry)}>{code(entry)}</button>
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
              // A = 0.1 ... J = 1.0; still editable below.
              setValue(next ? (DIFFICULTY_LETTERS.indexOf(next) + 1) / 10 : undefined);
            }} />
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xs font-bold text-muted">{t.skillsTab.value}</span>
            <NumField size="sm" className="w-24" value={value} onChange={setValue} placeholder="0.0" ariaLabel={t.skillsTab.value} />
          </div>
        </Field>

        <div className="space-y-3 rounded-2xl bg-inset p-3.5">
          <SwitchRow label={t.skillsTab.hasLanding} hint={locked ? t.skillsTab.lockedLanding : t.skillsTab.hasLandingHint} checked={hasLanding} onChange={setHasLanding} disabled={locked} />
          <SwitchRow label={t.skillsTab.isDismount} checked={isDismount} onChange={(checked) => { setIsDismount(checked); if (checked && !locked) setHasLanding(true); }} disabled={locked} />
        </div>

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

import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ensureLearningSkill } from '../../context/actions';
import type { Apparatus } from '../../types';
import { uid } from '../../utils/ids';
import { Field } from '../common/Controls';
import { Modal } from '../common/Modal';
import { SearchPicker } from '../common/SearchPicker';
import { useTargetItems } from '../common/targetItems';

/**
 * Search-first picker opened by the Skills tab `+` action: searches both personal skills and the
 * FIG 2025-2028 CoP catalog to add an element to the athlete's working skills list.
 */
export function AddSkillPickerModal({
  apparatus,
  dockId,
  onClose,
}: {
  apparatus?: Apparatus;
  dockId?: string;
  onClose: () => void;
}) {
  const { mutate, t, apparatusList, code, apparatusName, openModal } = useApp();
  const [ap, setAp] = useState<Apparatus>(apparatus ?? apparatusList[0]);
  const items = useTargetItems(ap);

  const pickSkill = (skillId: string) => {
    const learningId = uid();
    mutate((s) => ensureLearningSkill(s, skillId, learningId));
    onClose();
  };

  return (
    <Modal
      title={t.skillsTab.addSkillTitle}
      eyebrow={`${code(ap)} · ${apparatusName(ap)}`}
      onClose={onClose}
      tone={ap}
      dockId={dockId}
    >
      <div className="space-y-4">
        <Field label={t.common.apparatus}>
          <div role="group" aria-label={t.common.apparatus} className="flex flex-wrap gap-1.5">
            {apparatusList.map((entry) => (
              <button
                key={entry}
                type="button"
                className="kh-chip pressable"
                data-tone={entry}
                aria-pressed={entry === ap}
                onClick={() => setAp(entry)}
              >
                {code(entry)}
              </button>
            ))}
          </div>
        </Field>
        <SearchPicker
          items={items.skills}
          typicalDV={items.typicalDV}
          placeholder={t.log.searchSkill}
          alwaysOpen
          autoFocus
          onPick={pickSkill}
          onCreate={(typed) => {
            onClose();
            openModal({ type: 'skill', apparatus: ap, name: typed });
          }}
        />
      </div>
    </Modal>
  );
}

import { useApp } from '../../context/AppContext';
import { defaultDock } from '../../context/appStorage';
import { NAILED_RULES } from '../../data/apparatus';
import type { GymnastProfile } from '../../types';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Field, Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';

/** Profile: name, MAG / WAG, Junior / Senior and the default nailed rule. Changes save immediately. */
export function ProfileModal({ onClose }: { onClose: () => void }) {
  const { state, mutate, t, apparatusList, code } = useApp();
  const profile = state.profile;
  if (!profile) return null;
  const patch = (change: Partial<GymnastProfile>) => mutate((s) => (s.profile ? { ...s, profile: { ...s.profile, ...change } } : s));

  return (
    <Modal title={t.profile.title} onClose={onClose}
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={onClose}>{t.common.done}</button>}>
      <div className="space-y-4">
        <div className="flex flex-wrap justify-center gap-1.5" aria-hidden="true">
          {apparatusList.map((apparatus) => (
            <span key={apparatus} data-tone={apparatus} className="kh-dock-btn"><ApparatusIcon apparatus={apparatus} size={18} /><span>{code(apparatus)}</span></span>
          ))}
        </div>
        <Field label={t.profile.name}>
          <input className="kh-input" value={profile.name} onChange={(event) => patch({ name: event.target.value })} maxLength={40} aria-label={t.profile.name} placeholder={t.onboarding.namePlaceholder} />
        </Field>
        <Field label={t.discipline.title} hint={t.profile.changeDisciplineHint}>
          <Segmented value={profile.discipline} label={t.discipline.title}
            options={[{ value: 'MAG', label: <span className="flex flex-col items-center py-1.5 leading-tight"><span className="font-extrabold">{t.discipline.MAG}</span><span className="text-[0.6875rem] font-semibold opacity-80">{t.discipline.MAGLong}</span></span> }, { value: 'WAG', label: <span className="flex flex-col items-center py-1.5 leading-tight"><span className="font-extrabold">{t.discipline.WAG}</span><span className="text-[0.6875rem] font-semibold opacity-80">{t.discipline.WAGLong}</span></span> }]}
            onChange={(discipline) => {
              if (discipline === profile.discipline) return;
              // The dock follows the discipline: 6 MAG events or 4 WAG events by default.
              mutate((s) => (s.profile ? { ...s, profile: { ...s.profile, discipline }, settings: { ...s.settings, trainingDockButtons: defaultDock(discipline) } } : s));
            }} />
        </Field>
        <Field label={t.category.title}>
          <Segmented value={profile.category} onChange={(category) => patch({ category })} label={t.category.title}
            options={[{ value: 'SENIOR', label: t.category.SENIOR }, { value: 'JUNIOR', label: t.category.JUNIOR }]} />
        </Field>
        <Field label={t.nailedRule.title} hint={t.nailedRule.hint}>
          <div role="group" aria-label={t.nailedRule.title} className="flex flex-wrap gap-1.5">
            {NAILED_RULES.map((rule) => (
              <button key={rule} type="button" className="kh-chip pressable" aria-pressed={profile.defaultNailedRule === rule} onClick={() => patch({ defaultNailedRule: rule })}>{t.nailedRule[rule]}</button>
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

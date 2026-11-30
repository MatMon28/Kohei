import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { changeSkillPhase, deleteSkill, restoreSkillBundle, snapshotSkillDelete } from '../../context/actions';
import { LEARNING_STATUSES, STATUS_TONE } from '../../data/apparatus';
import type { Apparatus, Skill } from '../../types';
import { unifiedAttempts, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock } from '../common/ActionDock';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { HistoryByDay } from '../common/AttemptParts';
import { SkillRowCompact } from '../common/SkillRowCompact';
import { EmptyHint, ExpandRow, Tile } from '../common/Tile';

const pct = (list: UAttempt[]) => (list.length ? Math.round((list.filter((a) => a.nailed).length / list.length) * 100) : null);

/** One skill. Tapping its field expands the logged training history (by day, then individual attempts). */
function SkillRow({ skill, attempts }: { skill: Skill; attempts: UAttempt[] }) {
  const { state, t, lang, mutate, openModal, confirm, skillName } = useApp();
  const [open, setOpen] = useState(false);
  const learning = state.learningSkills.find((entry) => entry.skillId === skill.id);
  const rate = pct(attempts);
  const name = skillName(skill);

  const remove = async () => {
    if (await confirm({ title: t.confirm.deleteTitle, message: fmt(t.skillsTab.deleteMsg, { name, n: attempts.length }) })) {
      const snap = snapshotSkillDelete(state, skill.id);
      const now = new Date().toISOString();
      mutate((s) => deleteSkill(s, skill.id, now));
      if (snap) {
        offerRemovalUndo(() => mutate((s) => restoreSkillBundle(s, snap)), { label: t.common.deleted });
      }
    }
  };

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)} className={cn(learning?.status === 'ARCHIVED' && 'opacity-70')}
      header={(
        <>
          <SkillRowCompact
            skill={skill}
            symbolSize={36}
            extraSub={learning ? <span className="font-bold" data-tone={STATUS_TONE[learning.status]}>{t.status[learning.status]}</span> : undefined}
          />
          <span className="flex-none text-right leading-tight">
            <span className="block text-[0.9375rem] font-extrabold tabular-nums">{rate === null ? '–' : `${rate}%`}</span>
            <span className="block text-[0.6875rem] font-bold tabular-nums text-muted">{attempts.filter((a) => a.nailed).length}/{attempts.length}</span>
          </span>
        </>
      )}>
      <div className="space-y-3 border-t border-line pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => openModal({ type: 'skill', skillId: skill.id })}><Pencil size={14} /> {t.common.edit}</button>
          <button type="button" className="kh-btn pressable" data-size="sm" data-variant="danger" onClick={() => void remove()}><Trash2 size={14} /> {t.common.delete}</button>
          {skill.hasLanding && <span className="kh-tag">{t.skillsTab.hasLanding}</span>}
          {skill.isDismount && <span className="kh-tag">{t.skillsTab.isDismount}</span>}
        </div>
        {lang === 'it' && skill.nameIt && skill.nameEn !== skill.nameIt && <p className="text-xs font-medium text-muted">EN · {skill.nameEn}</p>}
        {lang === 'en' && skill.nameIt && <p className="text-xs font-medium text-muted">IT · {skill.nameIt}</p>}
        <div>
          <div className="kh-label">{t.skillsTab.changePhase}</div>
          <div role="group" aria-label={t.skillsTab.changePhase} className="flex flex-wrap gap-1.5">
            {LEARNING_STATUSES.map((entry) => (
              <button key={entry} type="button" className="kh-chip pressable" data-tone={STATUS_TONE[entry]}
                aria-pressed={learning?.status === entry}
                onClick={() => mutate((s) => changeSkillPhase(s, skill.id, entry, uid()))}>
                {t.status[entry]}
              </button>
            ))}
          </div>
        </div>
        {learning?.notes && <p className="whitespace-pre-wrap break-words text-[0.875rem] leading-snug text-muted">{learning.notes}</p>}
        <div>
          <div className="kh-label">{t.common.history}</div>
          <HistoryByDay attempts={attempts} />
        </div>
      </div>
    </ExpandRow>
  );
}

function SkillsTile({ apparatus, skills, attempts }: { apparatus: Apparatus; skills: Skill[]; attempts: UAttempt[] }) {
  const { state, t, apparatusName, isExpanded, toggleExpanded, openModal, skillName } = useApp();
  const key = `skills:${apparatus}`;
  const rate = pct(attempts);
  const archived = (skill: Skill) => state.learningSkills.find((entry) => entry.skillId === skill.id)?.status === 'ARCHIVED';
  const ordered = [...skills].sort((a, b) => Number(archived(a)) - Number(archived(b)) || skillName(a).localeCompare(skillName(b)));
  return (
    <Tile tone={apparatus} icon={<ApparatusIcon apparatus={apparatus} />} code={apparatusName(apparatus)} label={apparatusName(apparatus)}
      expanded={isExpanded(key)} onToggle={() => toggleExpanded(key)}
      onAdd={() => openModal({ type: 'addSkill', apparatus })} addLabel={`${t.skillsTab.addSkillTitle} · ${apparatusName(apparatus)}`}
      summary={(
        <span className="flex flex-wrap gap-x-3 gap-y-0.5">
          <span className={skills.length ? undefined : 'opacity-55'}>{skills.length === 1 ? t.skillsTab.one : fmt(t.skillsTab.count, { n: skills.length })}</span>
          {rate !== null && <span><span className="font-extrabold">{rate}%</span> {t.skillsTab.hitRate}</span>}
        </span>
      )}>
      <div className="mb-2 flex justify-end">
        <button type="button" className="kh-btn pressable" data-size="sm" data-variant="tone" data-tone={apparatus}
          onClick={() => openModal({ type: 'copBrowser', apparatus })}>
          <BookOpen size={14} /> {t.skillsTab.browseCop}
        </button>
      </div>
      {ordered.length ? (
        <div className="space-y-1.5">
          {ordered.map((skill) => <SkillRow key={skill.id} skill={skill} attempts={attempts.filter((a) => a.targetId === skill.id)} />)}
        </div>
      ) : <EmptyHint>{t.skillsTab.empty}</EmptyHint>}
    </Tile>
  );
}

/** Skills tab: full-width apparatus tiles; each lists the athlete's working skills with status, difficulty and logged history. */
export function SkillsView() {
  const { state, t, apparatusList, openModal, allSkills } = useApp();
  const discipline = state.profile?.discipline ?? 'MAG';
  const skillAttempts = useMemo(() => unifiedAttempts(state).filter((a) => a.kind === 'skill'), [state]);
  const workingIds = useMemo(() => {
    const ids = new Set<string>(state.skills.map((s) => s.id));
    for (const ls of state.learningSkills) ids.add(ls.skillId);
    for (const a of state.skillAttempts) ids.add(a.skillId);
    return ids;
  }, [state.skills, state.learningSkills, state.skillAttempts]);

  return (
    <div className="anim-stagger space-y-2.5">
      {apparatusList.map((apparatus) => (
        <SkillsTile key={apparatus} apparatus={apparatus}
          skills={allSkills.filter((skill) => skill.apparatus === apparatus && skill.discipline === discipline && workingIds.has(skill.id))}
          attempts={skillAttempts.filter((a) => a.apparatus === apparatus)} />
      ))}
      <ActionDock tab="skills" label={t.nav.skills}
        actions={[{ id: 'new-skill', tone: 'HB', label: t.skillsTab.addSkillTitle, icon: <Plus size={22} strokeWidth={2.8} />, onClick: () => openModal({ type: 'addSkill', dockId: 'new-skill' }) }]} />
    </div>
  );
}

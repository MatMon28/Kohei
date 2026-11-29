import { Check, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ensureLearningSkill } from '../../context/actions';
import { ROMAN } from '../../data/apparatus';
import { toSkill } from '../../data/copCatalog';
import type { Apparatus } from '../../types';
import { uid } from '../../utils/ids';
import { fmt, rankSkillCandidates } from '../../utils/search';
import { Modal } from '../common/Modal';
import { SkillRowCompact } from '../common/SkillRowCompact';

/**
 * Compact CoP 2025-2028 Browser for one apparatus with EG filter chips and instant `+ Add` to working list.
 */
export function CopBrowserModal({ apparatus, onClose }: { apparatus: Apparatus; onClose: () => void }) {
  const { state, mutate, t, lang, code, apparatusName, copCatalog, skillName } = useApp();
  const [group, setGroup] = useState<number | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

  const learningIds = useMemo(() => new Set(state.learningSkills.map((ls) => ls.skillId)), [state.learningSkills]);

  const entries = useMemo(() => {
    const forAp = copCatalog.filter((entry) => entry.apparatus === apparatus);
    const byGroup = group === 'ALL' ? forAp : forAp.filter((entry) => entry.elementGroup === group);
    const typed = query.trim();
    if (!typed) return byGroup;
    const candidates = byGroup.map((entry) => ({
      id: entry.id,
      label: lang === 'it' ? entry.nameIt : entry.nameEn,
      alt: lang === 'it' ? entry.nameEn : entry.nameIt,
      codeNumber: entry.codeNumber,
      eponym: entry.eponym,
      difficultyValue: entry.difficultyValue,
      isPersonal: learningIds.has(entry.id),
      recency: '',
      entry,
    }));
    return rankSkillCandidates(typed, candidates, { limit: 100 }).map((c) => c.entry);
  }, [copCatalog, apparatus, group, query, lang, learningIds]);

  const groups = useMemo(() => {
    const set = new Set<number>();
    for (const entry of copCatalog) {
      if (entry.apparatus === apparatus) set.add(entry.elementGroup);
    }
    return [...set].sort((a, b) => a - b);
  }, [copCatalog, apparatus]);

  const toggleAdd = (skillId: string) => {
    if (learningIds.has(skillId)) return;
    const learningId = uid();
    mutate((s) => ensureLearningSkill(s, skillId, learningId));
  };

  return (
    <Modal
      title={`${code(apparatus)} · ${t.skillsTab.copBrowserTitle}`}
      eyebrow={apparatusName(apparatus)}
      onClose={onClose}
      tone={apparatus}
      wide
    >
      <div className="space-y-3" data-no-swipe>
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            className="kh-input pl-10"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.skillsTab.searchCop}
            aria-label={t.skillsTab.searchCop}
          />
        </div>

        <div role="group" aria-label={t.skillsTab.elementGroup} className="flex flex-wrap gap-1.5">
          <button type="button" className="kh-chip pressable" data-tone={apparatus} aria-pressed={group === 'ALL'} onClick={() => setGroup('ALL')}>
            {t.common.all}
          </button>
          {groups.map((g) => (
            <button key={g} type="button" className="kh-chip pressable" data-tone={apparatus} aria-pressed={group === g} onClick={() => setGroup(g)}>
              {fmt(t.skillsTab.group, { n: ROMAN[g] || g })}
            </button>
          ))}
        </div>

        <ul className="space-y-1.5">
          {entries.map((entry) => {
            const skill = toSkill(entry);
            const added = learningIds.has(skill.id);
            return (
              <li key={skill.id} className="flex items-center gap-2 rounded-2xl bg-inset px-2.5 py-2">
                <SkillRowCompact skill={skill} symbolSize={32} />
                <button
                  type="button"
                  disabled={added}
                  onClick={() => toggleAdd(skill.id)}
                  aria-label={`${added ? t.skillsTab.addedToMySkills : t.skillsTab.addToMySkills}: ${skillName(skill)}`}
                  className={`kh-btn pressable flex-none !min-h-8 !px-2.5 !text-xs ${added ? 'opacity-70' : ''}`}
                  data-variant={added ? undefined : 'tone'}
                  data-tone={apparatus}
                >
                  {added ? <><Check size={14} /> {t.skillsTab.addedToMySkills}</> : <><Plus size={14} strokeWidth={2.8} /> {t.skillsTab.addToMySkills}</>}
                </button>
              </li>
            );
          })}
          {!entries.length && (
            <li className="rounded-2xl bg-inset px-3 py-4 text-center text-sm font-medium text-muted">
              {t.common.noMatches}
            </li>
          )}
        </ul>
      </div>
    </Modal>
  );
}

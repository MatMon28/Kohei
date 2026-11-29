import { Plus, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { fmt, normalize, rankSkillCandidates } from '../../utils/search';

export interface PickerItem {
  id: string;
  label: string;
  /** Second name searched as well (the other language). */
  alt?: string;
  sub?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  codeNumber?: string;
  eponym?: string;
  difficultyValue?: number;
  isPersonal?: boolean;
  /** ISO timestamp used to order the "recent" suggestions. */
  recency: string;
}

interface SearchPickerProps {
  items: PickerItem[];
  onPick: (id: string) => void;
  /** `+ Create "[typed name]"` shortcut. Omit to hide it. */
  onCreate?: (name: string) => void;
  placeholder: string;
  /** Show the recent suggestions before the field is focused (the logging sheet does). */
  alwaysOpen?: boolean;
  autoFocus?: boolean;
  excludeIds?: string[];
  typicalDV?: number | null;
}

/**
 * The app-wide search-first picker: never an unfiltered list.
 * On focus it suggests personal/recent items first; while typing it uses natural-language
 * bilingual synonym & difficulty-aware ranking across personal skills and the CoP catalog.
 */
export function SearchPicker({ items, onPick, onCreate, placeholder, alwaysOpen, autoFocus, excludeIds, typicalDV }: SearchPickerProps) {
  const { t } = useApp();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const typed = query.trim();

  const sorted = useMemo(() => {
    const skip = new Set(excludeIds ?? []);
    return items
      .filter((item) => !skip.has(item.id))
      .sort((a, b) => {
        if (Boolean(a.isPersonal) !== Boolean(b.isPersonal)) return a.isPersonal ? -1 : 1;
        return a.recency < b.recency ? 1 : a.recency > b.recency ? -1 : 0;
      });
  }, [items, excludeIds]);

  const results = useMemo(() => {
    if (!typed) {
      const personal = sorted.filter((item) => item.isPersonal !== false);
      return (personal.length ? personal : sorted).slice(0, 6);
    }
    return rankSkillCandidates(typed, sorted, { typicalDV, limit: 12 });
  }, [typed, sorted, typicalDV]);

  const exact = typed
    ? sorted.some((item) => normalize(item.label) === normalize(typed) || (item.alt && normalize(item.alt) === normalize(typed)))
    : false;
  const open = alwaysOpen || focused || Boolean(typed);

  const pick = (id: string) => { setQuery(''); onPick(id); };

  return (
    <div data-no-swipe>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input type="search" className="kh-input pl-10" value={query} placeholder={placeholder} aria-label={placeholder} autoFocus={autoFocus}
          autoComplete="off" enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            if (results.length === 1 || (results.length && exact)) pick(results[0].id);
            else if (typed && onCreate && !exact) { setQuery(''); onCreate(typed); }
          }} />
      </div>
      {open && (
        <div className="mt-2 overflow-hidden rounded-2xl bg-inset">
          {!typed && results.length > 0 && (
            <div className="px-3.5 pt-2.5 pb-1 text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-muted">{t.common.recent}</div>
          )}
          <ul role="listbox" aria-label={placeholder}>
            {results.map((item) => (
              <li key={item.id}>
                <button type="button" role="option" aria-selected="false" onMouseDown={(event) => event.preventDefault()} onClick={() => pick(item.id)}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-hover">
                  {item.leading}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-[0.875rem]">{item.label}</span>
                    {item.sub && <span className="block truncate text-xs font-medium text-muted">{item.sub}</span>}
                  </span>
                  {item.trailing}
                </button>
              </li>
            ))}
          </ul>
          {typed && !results.length && <div className="px-3.5 py-2.5 text-sm font-medium text-muted">{t.common.noMatches}</div>}
          {!typed && !results.length && <div className="px-3.5 py-3 text-sm font-medium text-muted">{t.common.typeToCreate}</div>}
          {onCreate && typed && !exact && (
            <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { setQuery(''); onCreate(typed); }}
              className="flex w-full items-center gap-3 border-t border-line px-3.5 py-3 text-left font-bold text-[0.9375rem] hover:bg-hover">
              <span className="grid size-8 flex-none place-items-center rounded-full bg-ink text-on-ink"><Plus size={16} strokeWidth={3} /></span>
              <span className="min-w-0 truncate">{fmt(t.common.createNamed, { name: typed })}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

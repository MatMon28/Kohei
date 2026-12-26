import { Check, ChevronDown, X } from 'lucide-react';
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { rankSkillCandidates } from '../../utils/search';
import { Collapse } from './Collapse';
import { SearchInput } from './Controls';
import { EmptyHint } from './Tile';

export interface SearchSelectOption {
  id: string;
  label: string;
  alt?: string;
  sub?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  recency?: string;
  isPersonal?: boolean;
}

/**
 * App-coherent searchable inline-dropdown select field replacing native `<select>` controls.
 */
export function SearchSelectField({
  value,
  options,
  onChange,
  placeholder,
  emptyOptionLabel,
  ariaLabel,
  tone,
  size,
  disabled = false,
  className,
  inlineSearch = false,
}: {
  value: string | undefined;
  options: readonly SearchSelectOption[];
  onChange: (id: string | undefined) => void;
  placeholder: string;
  emptyOptionLabel?: string;
  ariaLabel?: string;
  tone?: string;
  size?: 'sm';
  disabled?: boolean;
  className?: string;
  /** When true, renders a direct type-to-search input when empty and a selected pill/row with clear (×) when picked. */
  inlineSearch?: boolean;
}): ReactElement {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const typed = query.trim();

  const activeOption = useMemo(
    () => (value !== undefined ? options.find((opt) => opt.id === value) : undefined),
    [options, value],
  );

  const candidates = useMemo(
    () => options.map((opt) => ({ ...opt, recency: opt.recency ?? '' })),
    [options],
  );

  const results = useMemo(() => {
    if (!typed) return candidates.slice(0, 10);
    return rankSkillCandidates(typed, candidates, { limit: 20 });
  }, [typed, candidates]);

  const select = (id: string | undefined) => {
    onChange(id);
    setQuery('');
    setOpen(false);
  };

  if (inlineSearch) {
    return (
      <div className={className}>
        {activeOption && !open ? (
          <div
            data-tone={tone}
            className={cn(
              'kh-input flex w-full items-center justify-between gap-2',
              size === 'sm' && '!min-h-9 !py-1 !text-sm',
              disabled && 'opacity-50',
            )}
          >
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                if (!disabled) {
                  setQuery('');
                  setOpen(true);
                }
              }}
              aria-label={ariaLabel ?? placeholder}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              {activeOption.leading}
              <span className="min-w-0 flex-1 truncate">{activeOption.label}</span>
              {activeOption.trailing}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                if (!disabled) {
                  onChange(undefined);
                  setQuery('');
                  setOpen(false);
                }
              }}
              aria-label={t.common.clear}
              title={t.common.clear}
              className="kh-mini-btn pressable !size-7 flex-none"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <>
            <SearchInput
              size={size}
              value={query}
              onChange={(v) => {
                if (disabled) return;
                setQuery(v);
                if (!open) setOpen(true);
              }}
              onClear={() => setQuery('')}
              clearLabel={t.common.clear}
              placeholder={placeholder}
              ariaLabel={ariaLabel ?? placeholder}
              autoFocus={open && Boolean(activeOption)}
              autoComplete="off"
              className={disabled ? 'pointer-events-none opacity-50' : undefined}
              onFocus={() => {
                if (!disabled) setOpen(true);
              }}
              onBlur={() => setOpen(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results.length === 1) {
                  e.preventDefault();
                  select(results[0].id);
                } else if (e.key === 'Escape') {
                  e.currentTarget.blur();
                  setOpen(false);
                }
              }}
            />

            <Collapse open={open && !disabled}>
              <div className="mt-1.5 space-y-1.5 rounded-2xl border border-line bg-card p-2">
                <ul role="listbox" aria-label={ariaLabel ?? placeholder} className="max-h-60 space-y-0.5 overflow-y-auto">
                  {results.map((opt) => {
                    const selected = opt.id === value;
                    return (
                      <li key={opt.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => select(opt.id)}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-hover',
                            selected && 'bg-inset',
                          )}
                        >
                          {opt.leading}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[0.875rem] font-bold">{opt.label}</span>
                            {opt.sub && <span className="block truncate text-xs font-medium text-muted">{opt.sub}</span>}
                          </span>
                          {opt.trailing}
                          {selected && <Check size={14} className="flex-none text-ink" aria-hidden="true" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {typed && results.length === 0 && (
                  <EmptyHint variant="inset">{t.common.noMatches}</EmptyHint>
                )}
              </div>
            </Collapse>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((v) => !v);
        }}
        aria-expanded={open && !disabled}
        aria-label={ariaLabel ?? placeholder}
        data-tone={tone}
        className={cn(
          'kh-input pressable flex w-full items-center justify-between gap-2 text-left',
          size === 'sm' && '!min-h-9 !py-1 !text-sm',
          disabled && 'opacity-50',
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate', !activeOption && 'text-muted')}>
          {activeOption ? activeOption.label : (emptyOptionLabel ?? placeholder)}
        </span>
        <ChevronDown
          size={15}
          className={cn('flex-none text-muted transition-transform duration-200', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      <Collapse open={open && !disabled}>
        <div className="mt-1.5 space-y-1.5 rounded-2xl border border-line bg-card p-2">
          <SearchInput
            size="sm"
            value={query}
            onChange={setQuery}
            onClear={() => setQuery('')}
            clearLabel={t.common.clear}
            placeholder={placeholder}
            ariaLabel={placeholder}
            autoFocus={open}
            autoComplete="off"
          />

          <ul role="listbox" aria-label={ariaLabel ?? placeholder} className="max-h-60 space-y-0.5 overflow-y-auto">
            {!typed && emptyOptionLabel && (
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={value === undefined}
                  onClick={() => select(undefined)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors hover:bg-hover',
                    value === undefined && 'bg-inset font-bold',
                  )}
                >
                  <span className="min-w-0 flex-1 truncate text-muted">{emptyOptionLabel}</span>
                  {value === undefined && <Check size={14} className="flex-none text-ink" aria-hidden="true" />}
                </button>
              </li>
            )}

            {results.map((opt) => {
              const selected = opt.id === value;
              return (
                <li key={opt.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => select(opt.id)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-hover',
                      selected && 'bg-inset',
                    )}
                  >
                    {opt.leading}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.875rem] font-bold">{opt.label}</span>
                      {opt.sub && <span className="block truncate text-xs font-medium text-muted">{opt.sub}</span>}
                    </span>
                    {opt.trailing}
                    {selected && <Check size={14} className="flex-none text-ink" aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>

          {typed && results.length === 0 && (
            <EmptyHint variant="inset">{t.common.noMatches}</EmptyHint>
          )}
        </div>
      </Collapse>
    </div>
  );
}

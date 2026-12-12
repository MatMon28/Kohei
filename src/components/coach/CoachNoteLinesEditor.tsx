import { Plus, X } from 'lucide-react';
import { type JSX, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { joinNoteLines, parseNoteLines } from '../../utils/coachScheduleSplit';

export interface CoachNoteLinesEditorProps {
  notes: string | undefined;
  onChange: (nextNotes: string | undefined) => void;
  label?: string;
  placeholder?: string;
}

export function CoachNoteLinesEditor({
  notes,
  onChange,
  label,
  placeholder,
}: CoachNoteLinesEditorProps): JSX.Element {
  const { t } = useApp();
  const [draft, setDraft] = useState('');
  const resolvedPlaceholder = placeholder ?? t.coach.plan.exerciseNotePlaceholder;
  const rawLines = (notes ?? '').length > 0 ? (notes ?? '').split(/\r?\n/) : [];

  const updateLine = (idx: number, value: string) => {
    const next = rawLines.map((line, i) => (i === idx ? value : line));
    const joined = next.join('\n');
    onChange(joined.length > 0 ? joined : undefined);
  };

  const normalizeLines = () => {
    onChange(joinNoteLines(rawLines));
  };

  const removeLine = (idx: number) => {
    const next = rawLines.filter((_, i) => i !== idx);
    onChange(joinNoteLines(next));
  };

  const commitDraft = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      if (draft.length > 0) setDraft('');
      return;
    }
    const existing = parseNoteLines(notes);
    onChange(joinNoteLines([...existing, trimmed]));
    setDraft('');
  };

  return (
    <div className="space-y-1.5">
      {label && <div className="kh-label !mb-0">{label}</div>}

      {rawLines.map((line, idx) => (
        <div key={idx} className="flex items-center gap-1.5">
          <input
            type="text"
            className="kh-input !min-h-9 flex-1 !text-xs"
            value={line}
            onChange={(e) => updateLine(idx, e.target.value)}
            onBlur={normalizeLines}
            aria-label={resolvedPlaceholder}
          />
          <button
            type="button"
            className="kh-mini-btn pressable !size-8"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => removeLine(idx)}
            aria-label={t.common.remove}
            title={t.common.remove}
          >
            <X size={14} />
          </button>
        </div>
      ))}

      <div className="flex items-center gap-1.5">
        <input
          type="text"
          className="kh-input !min-h-9 flex-1 !text-xs"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            }
          }}
          onBlur={commitDraft}
          placeholder={resolvedPlaceholder}
          aria-label={resolvedPlaceholder}
        />
        <button
          type="button"
          className="kh-btn pressable"
          data-size="sm"
          disabled={!draft.trim()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={commitDraft}
        >
          <Plus size={14} /> {t.common.add}
        </button>
      </div>
    </div>
  );
}

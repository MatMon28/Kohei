import { MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { deleteCoachPlace, upsertCoachPlace } from '../../context/actions';
import { COACH_TONES } from '../../data/coachDefaults';
import type { CoachPlace, PrepTone } from '../../types';
import { uid } from '../../utils/ids';
import { ColorSwatchPicker } from '../common/ColorSwatchPicker';

/**
 * Shared Coach gym-places list and create/edit/delete form,
 * reused in both CoachGroupsView and SettingsModal.
 */
export function CoachPlacesManager({
  variant = 'settings',
  formOpen: controlledOpen,
  onFormOpenChange,
}: {
  variant?: 'settings' | 'tile';
  formOpen?: boolean;
  onFormOpenChange?: (open: boolean) => void;
}) {
  const { state, mutate, confirm, t } = useApp();
  const [internalOpen, setInternalOpen] = useState(false);
  const formOpen = controlledOpen ?? internalOpen;
  const setFormOpen = onFormOpenChange ?? setInternalOpen;

  const [editingPlaceId, setEditingPlaceId] = useState<string | null>(null);
  const [placeName, setPlaceName] = useState('');
  const [placeTone, setPlaceTone] = useState<PrepTone>('FX');

  const prevControlledOpenRef = useRef(controlledOpen);
  const startedEditRef = useRef(false);

  useEffect(() => {
    const wasOpen = prevControlledOpenRef.current;
    prevControlledOpenRef.current = controlledOpen;
    if (!wasOpen && controlledOpen) {
      if (startedEditRef.current) {
        startedEditRef.current = false;
      } else {
        setEditingPlaceId(null);
        setPlaceName('');
        setPlaceTone('FX');
      }
    } else if (wasOpen && !controlledOpen) {
      startedEditRef.current = false;
    }
  }, [controlledOpen]);

  const savePlace = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = placeName.trim();
    if (!trimmed) return;
    const existing = editingPlaceId ? state.coachPlaces.find((p) => p.id === editingPlaceId) : undefined;
    const maxOrder = state.coachPlaces.reduce((m, p) => Math.max(m, p.order), -1);
    const nextPlace: CoachPlace = {
      id: existing?.id ?? uid(),
      name: trimmed,
      tone: placeTone,
      order: existing?.order ?? maxOrder + 1,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => upsertCoachPlace(s, nextPlace));
    setFormOpen(false);
    setEditingPlaceId(null);
    setPlaceName('');
    setPlaceTone('FX');
  };

  const startEdit = (place: CoachPlace) => {
    if (!formOpen) startedEditRef.current = true;
    setEditingPlaceId(place.id);
    setPlaceName(place.name);
    setPlaceTone(place.tone ?? 'FX');
    setFormOpen(true);
  };

  const removePlace = async (place: CoachPlace) => {
    if (await confirm({ title: t.confirm.deleteTitle, message: place.name, danger: true })) {
      mutate((s) => deleteCoachPlace(s, place.id));
    }
  };

  const placeList = (
    <div className="space-y-1.5">
      {state.coachPlaces.map((place) => (
        <div key={place.id} className="flex items-center gap-2 rounded-2xl bg-inset px-2.5 py-2">
          <span
            data-tone={place.tone ?? 'FX'}
            data-tone-ink
            className="grid size-7 flex-none place-items-center rounded-full bg-tone text-tone-ink"
          >
            <MapPin size={14} />
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-extrabold">{place.name}</span>
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            aria-label={t.common.edit}
            onClick={() => startEdit(place)}
          >
            <Pencil size={13} />
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            aria-label={t.common.delete}
            onClick={() => removePlace(place)}
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
    </div>
  );

  const formEl = formOpen && (
    <form onSubmit={savePlace} className="kh-inner space-y-2.5 p-3">
      <input
        type="text"
        className="kh-input w-full"
        data-size="sm"
        value={placeName}
        onChange={(e) => setPlaceName(e.target.value)}
        placeholder={t.coach.settings.placeNamePlaceholder}
        autoFocus
      />
      <ColorSwatchPicker tones={COACH_TONES} value={placeTone} onChange={setPlaceTone} ariaLabel={t.coach.groups.toneLabel} />
      <div className="flex justify-end gap-1.5">
        <button
          type="button"
          className="kh-btn pressable"
          data-size="sm"
          onClick={() => {
            setFormOpen(false);
            setEditingPlaceId(null);
            setPlaceName('');
            setPlaceTone('FX');
          }}
        >
          {t.common.cancel}
        </button>
        <button
          type="submit"
          className="kh-btn pressable"
          data-size="sm"
          data-variant="solid"
          disabled={!placeName.trim()}
        >
          {t.common.save}
        </button>
      </div>
    </form>
  );

  if (variant === 'tile') {
    return (
      <div className="space-y-2">
        {formEl}
        {placeList}
      </div>
    );
  }

  return (
    <>
      {placeList}
      <div className="pt-1">
        <button
          type="button"
          className="kh-btn pressable"
          data-size="sm"
          onClick={() => {
            if (formOpen) {
              setFormOpen(false);
            } else {
              setEditingPlaceId(null);
              setPlaceName('');
              setPlaceTone('FX');
              setFormOpen(true);
            }
          }}
        >
          {formOpen ? <X size={14} /> : <Plus size={14} />} {t.coach.settings.addPlace}
        </button>
      </div>
      {formEl}
    </>
  );
}

import { useEffect, useState } from 'react';
import {
  patchUiState,
  readUiState,
  type CoachTourState,
  type CoachTourStepId,
} from '../../storage/uiState';
import type { CoachTabId } from '../../types';

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeCoachTour(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function getCoachTourState(): CoachTourState | undefined {
  return readUiState().coachTour;
}

function writeCoachTour(next: CoachTourState | undefined): void {
  patchUiState({ coachTour: next });
  emit();
}

/** Starts the hands-on interactive Coach Mode onboarding tour. */
export function startCoachIntroTour(): void {
  patchUiState({
    coachTour: { phase: 'INTRO', step: 'coach-welcome' },
    seenCoachTours: [],
  });
  emit();
}

/** Advances or sets the active step of the interactive Coach tour (only during INTRO). */
export function setCoachTourStep(step: CoachTourStepId): void {
  const current = getCoachTourState();
  if (!current || current.phase !== 'INTRO') return;
  if (current.step === step) return;
  writeCoachTour({ ...current, step });
}

/** Marks the interactive Coach tour complete and records its covered tabs as seen. */
export function finishCoachIntroTour(): void {
  const prevSeen = readUiState().seenCoachTours ?? [];
  const merged = Array.from(new Set<CoachTabId>([...prevSeen, 'training', 'groups', 'plan']));
  patchUiState({
    coachTour: { phase: 'DONE', step: 'coach-ready' },
    seenCoachTours: merged,
  });
  emit();
}

/** Persists a passive Coach per-page tour as seen and notifies subscribers. */
export function markCoachPageTourSeen(tab: CoachTabId): void {
  const prev = readUiState().seenCoachTours ?? [];
  if (prev.includes(tab)) return;
  patchUiState({ seenCoachTours: [...prev, tab] });
  emit();
}

export function useCoachTour(): CoachTourState | undefined {
  const [tour, setTour] = useState<CoachTourState | undefined>(() => getCoachTourState());
  useEffect(() => {
    const sync = () => setTour(getCoachTourState());
    sync();
    return subscribeCoachTour(sync);
  }, []);
  return tour;
}

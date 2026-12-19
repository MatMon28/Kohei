import { useCallback, useEffect, useState } from 'react';
import {
  patchUiState,
  readUiState,
  type GymnastPageTourId,
  type GymnastTourAttemptRef,
  type GymnastTourState,
  type GymnastTourStepId,
} from '../../storage/uiState';

const listeners = new Set<() => void>();
let focusTourArmed = false;
let focusTourFromGrip = false;

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribeGymnastTour(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function getGymnastTourState(): GymnastTourState | undefined {
  return readUiState().gymnastTour;
}

function writeTour(next: GymnastTourState | undefined): void {
  patchUiState({ gymnastTour: next });
  emit();
}

/** Starts Phase 1 of the interactive Gymnast Mode onboarding tour. */
export function startGymnastIntroTour(): void {
  writeTour({
    phase: 'INTRO',
    step: 'welcome-date',
    trialAttempts: [],
    checklistDone: [],
    checklistDismissed: false,
    pagesPromptAnswered: false,
  });
  patchUiState({ seenGymnastPageTours: [] });
}

/** Advances or sets the active step of Phase 1 (only when currently in INTRO phase). */
export function setGymnastTourStep(step: GymnastTourStepId): void {
  const current = getGymnastTourState();
  if (!current || current.phase !== 'INTRO') return;
  if (current.step === step) return;
  writeTour({ ...current, step });
}

/** Records the apparatus of the element/routine added during the tour so later steps highlight its dock button. */
export function setTourPickedApparatus(apparatus: GymnastTourState['pickedApparatus']): void {
  const current = getGymnastTourState();
  if (!current || current.phase !== 'INTRO' || !apparatus) return;
  if (current.pickedApparatus === apparatus) return;
  writeTour({ ...current, pickedApparatus: apparatus });
}

/**
 * Records a trial attempt created while the interactive tour is running.
 * Automatically advances `log-tap-nailed` -> `log-tap-missed` -> `log-see-strip`.
 */
export function recordTourAttempt(
  attempt: GymnastTourAttemptRef & { nailed: boolean },
): void {
  const current = getGymnastTourState();
  if (!current || current.phase !== 'INTRO') return;
  if (
    current.step !== 'log-tap-nailed' &&
    current.step !== 'log-tap-missed' &&
    current.step !== 'log-select-target'
  ) {
    return;
  }
  const exists = current.trialAttempts.some((a) => a.kind === attempt.kind && a.id === attempt.id);
  const trialAttempts = exists
    ? current.trialAttempts
    : [...current.trialAttempts, { kind: attempt.kind, id: attempt.id }];
  const loggedNailed = Boolean(current.loggedNailed || attempt.nailed);
  const loggedMissed = Boolean(current.loggedMissed || !attempt.nailed);
  let nextStep: GymnastTourStepId = current.step;
  if ((current.step === 'log-tap-nailed' || current.step === 'log-select-target') && attempt.nailed) {
    nextStep = 'log-tap-missed';
  } else if (current.step === 'log-tap-missed' && !attempt.nailed) {
    nextStep = 'log-see-strip';
  }
  writeTour({ ...current, trialAttempts, loggedNailed, loggedMissed, step: nextStep });
}

/** Clears trial attempt references and moves the tour into the post-tour checklist phase. */
export function finishGymnastIntroTour(pagesPromptAnswered = true): void {
  const current = getGymnastTourState();
  if (!current) return;
  writeTour({
    ...current,
    phase: 'CHECKLIST',
    step: 'ready',
    trialAttempts: [],
    checklistDismissed: false,
    pagesPromptAnswered,
  });
}

/** Marks a post-tour checklist item as completed. */
export function markTourChecklistItem(itemId: string): void {
  const current = getGymnastTourState();
  if (!current || current.checklistDone.includes(itemId)) return;
  writeTour({ ...current, checklistDone: [...current.checklistDone, itemId] });
}

/** Dismisses the post-tour checklist card. */
export function dismissTourChecklist(): void {
  const current = getGymnastTourState();
  if (!current) return;
  writeTour({ ...current, checklistDismissed: true, phase: 'DONE' });
}

export function isGymnastPageTourSeen(id: GymnastPageTourId): boolean {
  return (readUiState().seenGymnastPageTours ?? []).includes(id);
}

export function markGymnastPageTourSeen(id: GymnastPageTourId): void {
  const prev = readUiState().seenGymnastPageTours ?? [];
  if (prev.includes(id)) return;
  patchUiState({ seenGymnastPageTours: [...prev, id] });
  emit();
}

/** Arms the ephemeral grip-icon-first Focus Mode tour step. */
export function requestFocusModeTour(): void {
  focusTourArmed = true;
  focusTourFromGrip = true;
  emit();
}

/** Clears the ephemeral grip-icon-first request (keeps `fromGrip` when transitioning into Focus Mode). */
export function clearFocusModeTourRequest(enteredFocus = false): void {
  const nextFromGrip = enteredFocus ? focusTourFromGrip : false;
  if (!focusTourArmed && focusTourFromGrip === nextFromGrip) return;
  focusTourArmed = false;
  focusTourFromGrip = nextFromGrip;
  emit();
}

export function useFocusTourState(): { armed: boolean; fromGrip: boolean } {
  const [snap, setSnap] = useState(() => ({ armed: focusTourArmed, fromGrip: focusTourFromGrip }));
  useEffect(() => {
    const sync = () => setSnap((prev) => (
      prev.armed === focusTourArmed && prev.fromGrip === focusTourFromGrip
        ? prev
        : { armed: focusTourArmed, fromGrip: focusTourFromGrip }
    ));
    sync();
    return subscribeGymnastTour(sync);
  }, []);
  return snap;
}

export function useGymnastTour(): GymnastTourState | undefined {
  const [tour, setTour] = useState<GymnastTourState | undefined>(() => getGymnastTourState());
  useEffect(() => {
    const sync = () => setTour(getGymnastTourState());
    sync();
    return subscribeGymnastTour(sync);
  }, []);
  return tour;
}

export function useGymnastPageTour(id: GymnastPageTourId, enabled = true): {
  open: boolean;
  close: () => void;
} {
  const [seen, setSeen] = useState(() => isGymnastPageTourSeen(id));
  useEffect(() => {
    const sync = () => setSeen(isGymnastPageTourSeen(id));
    sync();
    return subscribeGymnastTour(sync);
  }, [id]);
  const close = useCallback(() => {
    markGymnastPageTourSeen(id);
    setSeen(true);
  }, [id]);
  return { open: enabled && !seen, close };
}

import type { en } from './en';
import { itCore } from './it/core';
import { itGymnast } from './it/gymnast';
import { itPlanPrepFocus } from './it/planPrepFocus';
import { itSettingsData } from './it/settingsData';
import { itCoach } from './it/coach';
import { itMusic } from './it/music';

/** Italian strings (terminologia FGI: Nota D/E, Penalità Neutre, Abbuoni di Collegamento). */
export const it: typeof en = {
  ...itCore,
  ...itGymnast,
  ...itPlanPrepFocus,
  ...itSettingsData,
  ...itCoach,
  ...itMusic,
};

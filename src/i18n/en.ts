import { enCore } from './en/core';
import { enGymnast } from './en/gymnast';
import { enPlanPrepFocus } from './en/planPrepFocus';
import { enSettingsData } from './en/settingsData';
import { enCoach } from './en/coach';
import { enMusic } from './en/music';

/** English strings (FIG terminology). `it.ts` is typed as `typeof en`, so a missing key fails the type check. */
export const en = {
  ...enCore,
  ...enGymnast,
  ...enPlanPrepFocus,
  ...enSettingsData,
  ...enCoach,
  ...enMusic,
};

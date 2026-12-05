# Coach Mode Rules

- **Quick-Start & Spotlight Tour sync:** Whenever any Coach Mode page, control, or workflow changes, update the Quick-Start steps, per-page Spotlight Tour targets/copy (`CoachSpotlightTour.tsx` + `src/i18n/en/coach.ts` & `src/i18n/it/coach.ts`), and temporary preview data (`src/data/coachTourPreview.ts`) in the same task.
- **Coach Music & timer auto-mute coupling:** Preserve `CoachMusicContext` playback state and timer auto-mute coupling with `FocusContext` / `CoachWidgetsContext` when editing music or timer controls.
- **Filter persistence:** Persist and sanitize Coach view filters through `kohei_ui_state.coachFilters` (`patchCoachFilters` and `sanitizeCoachFilters` in `src/storage/uiState.ts`).

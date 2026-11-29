# File map: shared components

> **Scope:** everything in `src/components/common/`.
>
> **Read when:** you look for a shared control or the shell pieces.
>
> **Related:** [file map index](README.md), [../navigation-gestures.md](../navigation-gestures.md), [../themes.md](../themes.md)

| File | Role |
| --- | --- |
| `Header.tsx` | Top shell (Profile, wordmark, Settings) and the six-tab pill whose indicator follows `pagePosition`. |
| `Brand.tsx` | `Wordmark`: lowercase `kohei`, the "o" drawn as a ring on straps. |
| `PageSwiper.tsx` | Horizontal swipe between tabs; mounts the neighbour page during a drag; publishes the fractional position. |
| `ActionDock.tsx` | Floating bottom bar per page (`DockAction`), hides on scroll down. |
| `Modal.tsx` | `Modal` (sheet / centred card, focus trap, Escape, Back), `ConfirmHost`, `getOpenModalCount()`, `closeTopModal()` (Android Back). |
| `Tile.tsx` | `Tile` (the full-width expandable row with `+` next to the chevron), `ExpandRow` (expandable inner row), `EmptyHint`. |
| `Collapse.tsx` | Grid-based inline expand / collapse that mounts its children lazily. |
| `SearchPicker.tsx` | The search-first picker: recent on focus, bilingual live filter, `+ Create "[name]"`. |
| `targetItems.tsx` | `useTargetItems(apparatus)` -> picker items for skills, routines and saved vaults with their recency; `VaultGroupLabel` (number only / number + name by container query). |
| `AttemptParts.tsx` | `AttemptLine` (one attempt with edit / delete), `MarkStrip`, `AttemptFields` (score, landing, length, environment, note), `HistoryByDay`, `useAttemptActions`. |
| `Controls.tsx` | `Field`, `Segmented`, `ChipChoice`, `ChipMulti`, `RatingPicker`, `Switch`, `SwitchRow`, `NumField` (comma or dot decimals), `Stepper`, `Mark` (✓ / ✗ badge). |
| `ApparatusIcon.tsx` | Line glyphs of the eight apparatus. |
| `ShorthandSymbol.tsx` | `<ShorthandSymbol/>` (official SVG -> custom icon -> EG + letter badge) and `ElementIcon` (the eight element icons). |

# Navigation, gestures, dock and dialogs

> **Scope:** the top shell, the tab pill, horizontal page swipes, the floating ActionDock and the dialog system.
>
> **Read when:** you change `Header.tsx`, `PageSwiper.tsx`, `ActionDock.tsx` or `Modal.tsx`, or add a page / dock action.
>
> **Related:** [features.md](features.md), [file-map/components-common.md](file-map/components-common.md), [styles-guide.md](styles-guide.md)

## Tabs and swipe

- `GYMNAST_TABS` (6 tabs) / `COACH_TABS` (7 tabs) and each tab's indicator tone are in `src/data/apparatus.ts`. `Header.tsx` renders the non-sticky top row (Profile + Focus Grip button [hidden in Coach Mode], `kohei` wordmark, optional quick account-switch button when both Gymnast and Coach profiles exist + Settings) and a sticky floating `.kh-nav-wrap` / `.kh-nav-pill` showing the active role's visible tabs (only the active tab shows its short label `t.nav[tab]` beside the icon; the rest remain compact icon-only) and one sliding indicator whose `translate3d` and `width` track the real `offsetLeft` / `offsetWidth` of the buttons (interpolated during `PageSwiper` swipes), using custom line glyphs for `training` (`TrainingTabIcon`), `plan` (`PlanTabIcon`), `prep` (`PrepTabIcon`), and `competition` (`CompetitionTabIcon`), plus `PencilRuler` (`routines`), `CalendarRange` (`schedule`), `Users` (`groups`), `Music` (`music`), and `TrendingUp` (`stats`). Like the dock, `.kh-nav-wrap` hides on scroll down and returns on a small scroll up via `useHideOnScroll()`.
- **Wide Coach container:** in `App.tsx`, `<main>` widens to `md:max-w-6xl` on Tablet/PC for Coach `training` and `schedule` while keeping the Header and `.kh-nav-pill` centered.
- **Training Mode shell:** activating Training Mode locks `activeTab` to `'training'`, hides `.kh-nav-wrap` and `DayNavigator`, disables `PageSwiper` swiping, keeps `ActionDock` visible (except when `hideDockInFull` is enabled and a widget is in Full view), and replaces the top row with the Training Mode Header (Exit Grip button with confirmation, static locked date + Wake Lock indicator, Timer / Counter / Challenge toggles). Half view has a continuous bottom drag handle (`180px`–`72dvh` normal, `180px`–`60dvh` shared). When `LogAttemptModal` opens with Training tools open, it uses `focusCoexist` so only the most recent expanded widget stays in resizable Half view while any others collapse to Strip above it.
- `PageSwiper.tsx` mounts only the active page. During a horizontal drag it mounts the neighbour beside it, moves the rail with the finger and publishes the fractional position through `utils/pagePosition.ts`; the indicator subscribes and follows without a React render.
- Tuning (same feel as kakcal): the page locks to the finger after 6 px of mostly horizontal travel, follows at 0.9, and commits after about 14 % of the width (44-72 px) or a flick faster than 0.22 px / ms. At the first / last tab the page resists.
- On commit the neighbour is promoted (same React key, so its state survives), the page that was left becomes the neighbour on the other side, shifted by the scroll it had, and the window returns to the top.
- A tap on a tab scrolls to the top and fades the new page in from its side. `prefers-reduced-motion` removes every animation.
- **Not swipeable:** only genuine horizontal gesture conflicts carry `[data-no-swipe]` (`DayNavigator` date pill, `PlanView` week pill, `UndoRemovalNotice` toast, `ActionDock`, `Header` tab pill, pointer-reorder grip handles, and modals/lightboxes), plus form fields and horizontally scrollable strips that can still scroll. Segmented controls, pickers, the Training plan card, the daily-log editor, Plan cards, and Stats controls remain swipeable. Vertical scrolling stays native (`touch-action: pan-y`).

## ActionDock

Each page renders its own `<ActionDock tab=...>`; it draws only while that tab is active. It hides when the page scrolls down and returns after a small scroll up, and is hidden while a dialog is open or a swipe is in flight. All dock buttons are icon-only (`aria-label` + `title`), and when a dock has a single action (`data-single="true"`), the outer pill wrapper is transparent with no border/shadow/padding so the button sits directly on the canvas.

| Page | Actions |
| --- | --- |
| Training (Gymnast) | `settings.trainingDockButtons`, max 6: apparatus (icon) -> logging sheet; Daily log -> opens and scrolls to the tile; Conditioning -> new session |
| Training (Coach) | Attendance (scrolls & expands), Notes (scrolls, expands & focuses), Timer 1 (toggles persistent Timer 1 with live running dot), Widgets (opens popover for Timer 2, Counter with badge, Challenge) |
| Schedule (Coach) | `+ Add slot` opening `CoachBlockModal` |
| Groups (Coach) | Context-aware `+` button for active sub-tab (`Add group`, `Add athlete`, `Add coach`) |
| Music (Coach) | `Import audio` (opens file picker) and `New folder` (`NewFolderModal`) |
| Apparatus | two icon-only buttons: `+` (new routine/vault) and skill icon (add skill) |
| Conditioning / Prep | up to 6 category icon buttons |
| Competition | one circular icon-only button (trophy with a plus) |
| Stats (Gymnast) | one circular icon-only filter button |

A `DockAction` has `label` (accessible name and tooltip), `icon`, `tone`, `onClick`, and optional `liveDot` / `badge` indicators.

## Dialogs & Undo

**Android Back** (`App.tsx`, `@capacitor/app`, only inside the APK): closes the top dialog (`closeTopModal()`), else prompts Focus Mode exit confirmation if active, else returns to Training, else leaves the app.

`Modal.tsx` + `dialogExit.ts`: bottom sheet on phones with fixed heights (`58dvh` standard, `88dvh` for `wide` sheets, clamped via `max-height: 100%` to `visualViewport` for the keyboard), centred card from 640 px (`max-height: 88dvh`), swipe-down to close, live-node Web Animations dock-suck exit into `[data-dock-action="<dockId>"]`, `visualViewport` sizing, Escape and scrim close the top-most dialog, focus is trapped and returned to the trigger. Passing `unsaved={{ dirty, onSave, canSave }}` (using `useUnsavedGuard`) prompts a 3-action `Save / Discard / Cancel` confirmation on close, Back, Escape, scrim tap, or swipe-down when edits are unsaved. Global dialogs go through `openModal()` and `ModalHost`; `confirm({ title, message })` returns a promise and is rendered by `ConfirmHost`.

`UndoRemovalNotice.tsx`: 2-second swipeable Undo toast (`PageUndoRemoval` above the dock or inline inside the top modal) for instant deletes (attempts, prep logs, prep plans) and post-confirm major entity deletes (routines, skills, meets).

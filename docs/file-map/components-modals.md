# File map: dialogs

> **Scope:** `src/components/modals/`.
>
> **Read when:** you change a form or the logging sheet.
>
> **Related:** [file map index](README.md), [../navigation-gestures.md](../navigation-gestures.md#dialogs), [../features.md](../features.md)

| File | Opened with | Role |
| --- | --- | --- |
| `ModalHost.tsx` | - | Renders the dialog stack from the context. |
| `LogAttemptModal.tsx` | `{ type: 'log', apparatus, date }` | Speed-first logging sheet: target, instant ✓ / ✗, live strip, details of the selected attempt. |
| `AttemptEditModal.tsx` | `{ type: 'attempt', kind, attemptId }` | Edit one attempt: result, date, time, details, delete. |
| `SkillFormModal.tsx` | `{ type: 'skill', skillId?, apparatus?, name?, stacked?, dockId?, onSaved? }` | New / edit skill: single-name custom skill form, or locked CoP technical metadata with editable personal status/tags/notes. |
| `AddSkillPickerModal.tsx` | `{ type: 'addSkill', apparatus?, dockId? }` | Search-first picker to add a CoP or custom skill to the athlete's working list. |
| `CopBrowserModal.tsx` | `{ type: 'copBrowser', apparatus }` | Apparatus CoP 2025-2028 element browser with EG filters and `+ Add` action. |
| `RoutineBuilderModal.tsx` | `{ type: 'routine' | 'vault', routineId?, apparatus?, name?, stacked?, dockId?, onSaved? }` | Unified Routine & Vault Builder: ordered elements with pointer-event DnD + arrows, VT group/D-value, manual CV and D-score, notes. |
| `ConditioningModal.tsx` | `{ type: 'conditioning', logId?, date?, dockId? }` | Strength sets or artistic / choreography session. |
| `MeetModal.tsx` | `{ type: 'meet', meetId?, dockId? }` | Meet form with `EventEditor` per competed event, one- / two-vault scoring, per-meet skill credit. |
| `ProfileModal.tsx` | `{ type: 'profile' }` | Name, discipline, category, default nailed rule. |
| `SettingsModal.tsx` | `{ type: 'settings' }` | Kakcal-parity grouped settings: Appearance (4 modes), Training & dock (DnD reorder), Profile & data. |
| `settings/SettingsParts.tsx` | - | Collapsible `SettingsSection`, `SubSection`, `ToggleRow`, `ActionRow`. |

`stacked: true` shows a Back button; `onSaved(id)` lets the dialog underneath select what was just created.

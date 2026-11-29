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
| `SkillFormModal.tsx` | `{ type: 'skill', skillId?, apparatus?, name?, stacked?, onSaved? }` | New / edit skill, including the `Has landing` toggle and its lock for official skills. |
| `RoutineBuilderModal.tsx` | `{ type: 'routine', routineId?, apparatus?, name?, stacked?, onSaved? }` | Routine Builder: ordered elements, manual CV and D-score, notes. |
| `VaultFormModal.tsx` | `{ type: 'vault', routineId?, name?, stacked?, onSaved? }` | Saved vault: name, group, D-value, notes. |
| `ConditioningModal.tsx` | `{ type: 'conditioning', logId?, date? }` | Strength sets or artistic / choreography session. |
| `MeetModal.tsx` | `{ type: 'meet', meetId? }` | Meet form with `EventEditor` per competed event, one- / two-vault scoring, per-meet skill credit. |
| `ProfileModal.tsx` | `{ type: 'profile' }` | Name, discipline, category, default nailed rule. |
| `SettingsModal.tsx` | `{ type: 'settings' }` | Language, appearance, dock editor, durations, storage, placeholders for deferred export. |

`stacked: true` shows a Back button; `onSaved(id)` lets the dialog underneath select what was just created.

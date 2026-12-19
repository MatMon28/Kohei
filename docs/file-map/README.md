# File map index

> **Scope:** one line per area of the repository, pointing at the file that lists each file's role.
>
> **Read when:** you need to find *which file implements something*. Open only the one area file you need.
>
> **Related:** [../README.md](../README.md)

| Looking for... | Open |
| --- | --- |
| `index.html`, `main.tsx`, `App.tsx`, context, types, i18n, styles, root configs | [app-shell.md](app-shell.md) |
| Shared components (`components/common/`: Header, PageSwiper, ActionDock, Modal, Tile, SearchPicker, controls) | [components-common.md](components-common.md) |
| Pages and onboarding (Gymnast & Coach tabs, Coach widgets) | [components-pages.md](components-pages.md) |
| Dialogs (`components/modals/`, `components/modals/settings/`, `components/coach/modals/`) | [components-modals.md](components-modals.md) |
| `src/storage/`, `src/data/`, `src/engine/`, `src/utils/` | [utils-data.md](utils-data.md) |
| `scripts/`, `public/`, `src/assets/sounds/`, `.github/workflows/` | [scripts-public.md](scripts-public.md) |
| Android Java / XML / Gradle (`android/`) | [android-native.md](android-native.md) |

Keep these tables in step: add a row to the right area file whenever you add, rename, or remove a file.

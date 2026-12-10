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
| Pages and onboarding (Gymnast & Coach tabs) | [components-pages.md](components-pages.md) |
| Dialogs (`components/modals/`) | [components-modals.md](components-modals.md) |
| `src/utils/`, `src/data/`, `src/storage/`, `src/engine/` | [utils-data.md](utils-data.md) |
| `scripts/`, `public/` (manifest, service worker, icons) | [scripts-public.md](scripts-public.md) |
| Android Java / XML / Gradle | [android-native.md](android-native.md) |

Keep these tables in step: add a row to the right area file whenever you add, rename or remove a file.

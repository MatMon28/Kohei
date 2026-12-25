# kohei

An offline-first, zero-backend gymnastics training, coaching, and competition diary for Men's (MAG) and Women's (WAG) Artistic Gymnastics plus Physical Prep. Supports **Gymnast Mode** (fast routine, vault, and skill consistency logging, automatic FIG 2025–2028 CoP and FGI 2026 Gold/Silver D-score engines, weekly/daily planning, Focus/Training Mode timers & challenges, wellness & competition tracking, stats, and `.xlsx` export) and **Coach Mode** (dual-profile switching, Schedule↔Plan timeline, Multi-Gymnast Group Mode with PIN lock & isolated athlete diaries, serverless Plan/Schedule sharing & PDF export, attendance, injuries, persistent widgets, Android home-screen widgets, interactive onboarding tours, gym hours, and offline floor music), across 9 themes × 3 colour modes.

Built with React 19, TypeScript, Vite and Tailwind CSS v4 on the architecture of [`matmon28/kakcal`](https://github.com/MatMon28/Kakcal): the same modular folders, `lucide-react` icons, lightweight SVG charts, horizontal swipe navigation (`PageSwiper`) and EN / IT localisation. All data stays on the device in IndexedDB. The browser build is an installable, offline-capable PWA; the Capacitor / Android project is prepared so you can build the APK locally.

```sh
npm install
npm run dev        # development server
npm run build      # type check + production build in dist/
npm run preview    # serve dist/
```

**Documentation is the single source of truth and lives in [`docs/`](docs/README.md).** Start with [docs/README.md](docs/README.md) (task -> document) and [docs/file-map/README.md](docs/file-map/README.md) (feature -> file). Implemented features: [docs/features.md](docs/features.md) and [docs/coach-mode.md](docs/coach-mode.md). Known gaps: [docs/known-gaps.md](docs/known-gaps.md). Building the APK: [docs/android-apk.md](docs/android-apk.md).

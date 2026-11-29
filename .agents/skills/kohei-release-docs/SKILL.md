---
name: kohei-release-docs
description: >-
  Use when finishing a feature round, updating Kohei documentation and file maps,
  or running pre-release verification checks.
---

# Kohei Release & Docs Workflow

1. Check `docs/README.md#keeping-the-docs-current` and update the matching `docs/*.md` and `docs/file-map/*.md` rows for every file or behaviour you changed.
2. Check `docs/known-gaps.md` and `docs/roadmap.md` if a documented gap was resolved or a deferred feature was implemented.
3. Run verification per `docs/verification.md`:
   - `npm run typecheck`
   - `npm run lint`
   - `npm run build`
   - `npm run test:browser` (`node scripts/smoke.mjs`, requires Playwright and a fresh `npm run build`) when UI/browser flows changed.
4. Update `docs/verification.md` if `scripts/smoke.mjs` or verified coverage changed.

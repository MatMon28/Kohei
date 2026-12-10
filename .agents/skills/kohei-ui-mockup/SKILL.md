---
name: kohei-ui-mockup
description: >-
  Use when the user wants to design, prototype, or preview a UI mockup of a
  Kohei page, tile, card, or dialog before editing real source code.
---

# Kohei UI Mockup Workflow

1. **Do not touch repo files** (`src/`, `docs/`) while iterating on a mockup.
2. Read `docs/styles-guide.md` only if you need exact token/geometry details, and follow the `generative_ui` skill to build a self-contained `.html` artifact in the artifact directory (`UserFacing: true`, `RequestFeedback: false`).
3. Embed the prototype inline in chat with `<agent-embed src="file:///..."></agent-embed>`.
4. Build the mockup with:
   - The allowlisted Tailwind script: `https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js`.
   - A `390px` phone-width frame so mobile spacing matches Kohei's single-column layout.
   - A compact top preview bar with a **Light / Dark** toggle using **Classic** style (`#EFE9DD` light / `#13151A` dark canvas).
   - Interactive state toggles (e.g., empty/filled, apparatus tone, dialog open/closed) so the user can test layout and contrast directly.
   - Reuse and adapt existing Kohei component patterns, card layouts, and controls from other parts of the app wherever possible, unless a clearly better layout is warranted or the user specifically requests something new.
5. Wait for explicit user approval before modifying real React/TSX source files.

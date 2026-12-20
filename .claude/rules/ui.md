---
paths:
  - "src/components/**"
  - "src/app/**/*.tsx"
  - "src/app/globals.css"
---
# UI rules

- Mobile first: design for a 360–390 px wide phone, then widen. Tap targets at least 44 px.
- Users are busy shop owners, often not native English readers. Use short, plain labels
  ("In stock now", not "Current Stock Quantity"). Add a one-line helper under any field that
  could confuse (`<span className="block font-normal muted">…</span>`).
- No emoji as icons. Use the SVG icons in `src/components/HeaderActions.tsx`.
- One primary button per screen or form. Destructive actions are quiet red text and ask for confirmation.
- Use theme variables (`var(--accent)`, `var(--line)`, …), never fixed colours, so dark and sunlight modes work.
- Long text must wrap or truncate (`min-w-0`, `truncate`, `whitespace-normal`). Check 360 px width.
- New custom CSS goes inside `@layer components` in globals.css.

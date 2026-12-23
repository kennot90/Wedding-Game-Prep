# Wedding Prep: a live quiz game for events

Read `README.md` (what it does, how to run it) and `docs/BRIEF.md` (settled decisions and layout) before working.

## How to work here

- Before starting a task, restate the goal and the problem in plain words.
- Keep changes small and focused. Prefer editing an existing file to adding a new one.

## Code rules

- `shared/quiz.ts`, `shared/protocol.ts` and `shared/event.ts` are the source of truth for data shapes. Types come
  from the zod schemas. Parse external data (quiz files, event.json, network messages, map search responses) at the
  boundary.
- Scoring and state transitions are pure functions (in `shared/` or the server game module) with tests.
- Model variants as discriminated unions with exhaustive switches. No `as` casts on unvalidated data.
- Maps go through `client/src/maps/provider.ts` only. Never call Leaflet, MapLibre, Google or Photon directly from
  game code.
- UI strings live in `shared/i18n.ts` (game) and each page's `strings.ts`, with both `en` and `zh`. The compiler
  enforces that zh has every key.
- Comments only for a non-obvious why.
- Readable over clever. Plain functions and data first. Add an interface, layer or generic helper only when it removes
  real duplication or has a second user today. Name things in event and game words (guest, pin, round, reveal,
  album), not framework words.
- Keep files focused and short enough to read in one sitting (roughly under 300 lines). Split by domain concept, not
  by step.
- No personal data in the repo: examples use the made-up "Alex & Sam", and the host's own content stays in the
  gitignored files under `content/`.
- Formatting is Prettier (`.prettierrc.json`). Run `npm run format` before committing.
- Verify on the real app (phone-size viewport for `/play`, 1920×1080 for `/screen`), not only the type checker.
  `npm run check` (format check, type checks and tests) must pass, and `node scripts/phone-e2e.mjs` after any change
  to the phone pages or the quiz.

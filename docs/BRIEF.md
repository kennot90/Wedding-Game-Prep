# Project brief

## Goal

A live quiz game for a wedding or any other event. It mixes a live quiz show (one room, a big screen plus guests'
phones, a leaderboard) with a map guessing game (drop a pin on a real map, score by distance). It is sized for a
banquet hall of about 100 guests: a few practice rounds, then a dozen or so scored rounds, and a top-five podium. It
runs one live event at a time, so reliability beats features.

## Settled decisions

- Guests join with a QR code in a normal mobile browser (Safari, Chrome). No app, no account.
- The host chooses any two of English, Simplified Chinese, Spanish and Burmese for the big screen and can offer additional languages on phones. Guests choose their own language. The host writes each translation ahead of time.
- Rounds are map pins (optional photo or video clue, worldwide locations, search box plus drag or tap) mixed with
  multiple-choice rounds.
- Scoring for every round is `maxPoints × accuracy × (0.5 + 0.5 × speed)`, so speed counts as much as being right.
  Practice rounds never count. Map accuracy is 1 within `fullRadiusKm`, then `exp(-(d - fullRadiusKm) / falloffKm)`.
  Choice accuracy is 1 or 0. An unconfirmed pin still counts when time runs out. Ties go to the lower total answer
  time.
- Guests' phones use OpenStreetMap (MapLibre, OpenFreeMap tiles, Photon search) by default, or Google Maps with Places
  search when a key is configured, falling back to OpenStreetMap if Google refuses the key. Game code reaches the
  map only through the `MapProvider` interface.
- One laptop drives the projector (`/screen`). After one tap on Start the game can run itself (timed answers,
  leaderboards, photo breaks and the podium); the password-protected host page can pause, skip or change timings.
- Before the game the big screen loops a welcome card (from `content/event.json`) and the photo albums in
  `content/slideshow/` as polaroids. Photo breaks show the same photos full screen.
- Clue photos stay private: served only to guests in the room once their question starts, never indexed. Every photo
  the server serves is stripped of metadata.
- Theme is light pastel and white on phones, deep tones on the big screen. Working title "Wedding Prep".
- Not a multi-tenant product: one deployment serves one event, with cheap seams for reuse (room codes, quiz and event
  as data, a map adapter).

## Screens and devices

- Guests use phones. Phone portrait (360 to 430 px) is the primary layout for `/play`, which must also work at
  desktop width.
- `/screen` is landscape 16:9 for a projector or TV, readable from the back of a hall: large type, high contrast, no
  scrolling, no small controls. It is designed on a 1920×1080 stage that scales to any 16:9 window.
- `/admin` runs on the host's laptop or phone, so it must work at both sizes.

## Code principles

Model the domain in types (discriminated unions, state machines), parse external data at boundaries with zod, keep
scoring and state transitions as pure functions, few layers, small diffs, and verify on the running app.

## Layout

npm workspaces `client/` (Vite, React, MapLibre) and `server/` (Express, Socket.IO, run with tsx), plus `shared/`
imported by both.

- `shared/quiz.ts` holds the zod quiz schema, `shared/protocol.ts` the live game and HTTP contract, `shared/event.ts`
  the event file and slideshow shapes, `shared/scoring.ts` pure scoring, `shared/i18n.ts` game UI strings.
- `server/src/index.ts` wires Express, Socket.IO, admin auth (`auth.ts`), config from the environment (`config.ts`)
  and the event file (`event.ts`). `server/src/game/` holds the live game, `server/src/quiz-editor/` the admin quiz
  editor, `server/src/slideshow/` the photo albums. `server/src/sampleQuiz.ts` is the fallback quiz.
- `content/` holds the host's content (quiz.json, media/, event.json, slideshow/). `data/` holds runtime state
  (gitignored).
- `client/src/App.tsx` holds the routes `/play`, `/screen` and `/admin`; `/` redirects to `/play`.
  `client/src/live/` holds the socket helpers and dev fixtures (`?fixture=`). `client/src/maps/` holds the
  MapProvider. `client/src/game/` holds the phone round components.
- `npm run dev` runs the server on :3001 and the client on :5173, with a proxy between them.

## Browser rehearsal

Run `npm ci` and `npm run build:pages` from the repository root. Open `client/dist-pages/index.html` directly in a browser. The links `#guide`, `#setup`, and `#phones` open the relevant section of the built-in guide. On GitHub Pages, **Save standalone HTML** downloads the same file without the current tab’s data. Maps, place search and web fonts use the internet. To run the browser check, install Chromium with `npx playwright install chromium` and run `npm run test:pages`.

The Pages build uses the host workspace, guest game, seat lookup, projector and game engine from the live app. The demo keeps the room, quiz and seating plan in memory for one tab. Its slideshow includes only the listed sample illustrations. GitHub Pages serves the built file at the project root and at `try.html`. On a live installation the old `/try.html` link opens the host quiz editor and requires a login.

# Wedding Prep configuration and development

[Play a practice game](PLAY.md) · [Put the game online](HOSTING.md)

## Your event

The host can edit the [slideshow](SLIDESHOW.md#put-your-own-photos-on-the-welcome-screen) in the browser. The first save creates `data/presentation/show.json` and WebP copies in the same folder. Back up that folder together with the seating plan. The original albums and event file in `content/` supply the initial slideshow. After saving, use **Restore original albums** to load folder changes into the editor, then preview and save. Wedding details come from the editor after the first save. The seating plan lives in `data/seating.json`. Keep personal photos in a new album folder. The four sample album folders are tracked in Git.

### Event details: `content/event.json`

Copy `content/event.example.json` to `content/event.json` and edit it. Until you do, the example (for "Alex & Sam")
is used. Every field is optional. Use plain text for names or an object such as `{ "en": "Welcome", "es": "Bienvenidos" }` for translations. The welcome card and album titles prefer the selected languages. If only one of the two is available, it appears once. If neither is available, the screen uses English or the first available caption.

```json
{
  "title": { "en": "Wedding celebration", "zh": "婚礼庆典" },
  "names": "Alex & Sam",
  "date": { "en": "Saturday 12 June 2027", "zh": "2027年6月12日 星期六" },
  "venue": "The Garden Pavilion",
  "albums": {
    "01-places": { "title": { "en": "Places we love", "zh": "我们爱的地方" } },
    "02-road-trip": { "title": "Our first road trip" }
  }
}
```

The server checks the file when it starts and stops with the field name if something is wrong. Restart the server
after changing it.

### Slideshow albums: `content/slideshow/`

Each album is one slide. Use a separate folder in `content/slideshow/` for each topic and put one to three photos in it. Number folders to set their order, for example `01-trips` and `02-family`. Photos appear in file-name order (`IMG_2` before `IMG_10`). The title comes from `albums` in `event.json` or from the folder name without its number.

Older saves and larger folders open as separate albums for each group of photos. The importer respects existing `slideSizes` or `perPage` settings and numbers additional titles. Rename these albums in the editor, then save.

Photos can be JPEG, PNG or WebP. HEIC (the iPhone default) is not supported, so export those as JPEG first. The
server turns each photo upright, shrinks it to at most 1920 px, saves it as WebP without any metadata in
`DATA_DIR/slideshow/` and serves only that copy. Before the first editor save, reloading the big screen picks up added photos. Photo breaks during the game show the same photos full screen.

The four sample albums (`01-places`, `02-road-trip`, `03-city-lights`, `04-date-nights`) are drawn by `scripts/make-sample-photos.ts`. Choose **Start with my photos** in the editor to replace them without deleting any originals. Removed editor uploads stop being served on save. The server cleans up unused copies older than a day at startup and after saves.

### The quiz: `content/quiz.json`

The easiest way is the quiz editor in `/admin` (it can only change the quiz while the game is in the lobby). It saves
`content/quiz.json` and puts uploaded clue photos in `content/media/`. Without a `quiz.json` the sample quiz is used.

By hand, the file follows the zod schema in `shared/quiz.ts`, which is the source of truth:

```json
{
  "id": "our-quiz",
  "title": { "en": "Our Story", "zh": "我们的故事" },
  "questions": [
    {
      "id": "practice",
      "kind": "map",
      "practice": true,
      "prompt": { "en": "Practice: drop a pin on the Eiffel Tower", "zh": "练习：在埃菲尔铁塔上放一个图钉" },
      "timeLimitSec": 30,
      "answer": { "lat": 48.8584, "lng": 2.2945 },
      "answerLabel": { "en": "Eiffel Tower", "zh": "埃菲尔铁塔" },
      "view": { "center": { "lat": 48.86, "lng": 2.34 }, "zoom": 11 },
      "fullRadiusKm": 0.3,
      "falloffKm": 3
    },
    {
      "id": "first-date",
      "kind": "choice",
      "prompt": { "en": "Where was our first date?", "zh": "我们第一次约会在哪里？" },
      "timeLimitSec": 20,
      "options": [
        { "en": "A cinema", "zh": "电影院" },
        { "en": "A food market", "zh": "美食市场" }
      ],
      "correctIndex": 1,
      "media": { "type": "image", "src": "/media/quiz/first-date.webp" }
    }
  ]
}
```

- Practice rounds come first and never score. `maxPoints` defaults to 1000 (use 2000 for a double-points finale).
- Map rounds score full accuracy within `fullRadiusKm` of the answer, then fall off by a factor of e every
  `falloffKm`. `view` is where the guest's map starts.
- Clue media live in `content/media/` and are referenced as `/media/quiz/<file>`. They are only served once their
  question has started, so nobody can peek.
- `npx tsx scripts/prepare-photos.ts` turns originals in `content/photos/` into web-sized copies in `content/media/`
  with all metadata removed, and lists each photo's GPS position so you can copy it into the answer.

## Configuration

Environment variables, read from the shell or from a `.env` file at the repo root (see `deploy/env.example`):

| Variable              | Default                 | What it does                                                                         |
| --------------------- | ----------------------- | ------------------------------------------------------------------------------------ |
| `PUBLIC_URL`          | `http://localhost:5173` | The address guests open. The QR code points to `<PUBLIC_URL>/play?room=<ROOM_CODE>`. |
| `ADMIN_PASSWORD`      | Required for hosting    | 12–200 characters. Only local development and the laptop launcher allow `wedding`.   |
| `ROOM_CODE`           | `1234`                  | The room guests join.                                                                |
| `PORT`                | `3001`                  | The server's port.                                                                   |
| `CONTENT_DIR`         | `./content`             | Quiz, clue media, `event.json`, slideshow albums.                                    |
| `DATA_DIR`            | `./data`                | Game state (so a restart resumes the game) and the slideshow copies.                 |
| `GOOGLE_MAPS_API_KEY` | _(empty)_               | Optional. Without it the game uses OpenStreetMap, which needs no key.                |
| `GOOGLE_MAP_ID`       | `DEMO_MAP_ID`           | Optional Google map style ID, used with the key.                                     |

[Set up Google Maps](MAPS.md) for your installation. Use a dedicated browser key restricted to your website and the two required APIs.

## Run from source

Use Node.js 22. Run `npm ci`, then `npm run dev`. Open [the host page](http://localhost:5173/admin). The development password is `wedding`. The development server listens on port 3001 and Vite on port 5173. Stop Docker before running a second server against the same files.

## Running tests

```sh
npm run check     # Prettier check, type checks for client and server, and every unit and integration test
npm test          # just the tests (Vitest)
npm run format    # format everything with Prettier
```

Two browser suites drive the real app with Playwright (run `npx playwright install webkit chromium` once):

- `node scripts/phone-e2e.mjs` builds the client, starts a private server on port 3111 with the quiz in `content/`,
  and plays every round on eight phone profiles per enabled language and one desktop. Profiles include iPhone and Android sizes and forced dark mode. It checks that every screen fits without scrolling or cut-off text and that every tap reaches
  the server, and exits 0 only when all pass. See [docs/PHONE-E2E.md](PHONE-E2E.md).
- `node scripts/e2e-browser.mjs` plays a short game against a running `npm run dev`, with a refresh mid-question,
  and fails if any frame leaks an answer.

`npx tsx scripts/loadtest.ts http://localhost:3001 100` plays a full game with 100 simulated guests against a running
server and reports how long guests wait after each host action.

Pages render from sample data in development with `?fixture=<stage>`, for example
<http://localhost:5173/screen?fixture=welcome> (stages are listed in `client/src/live/fixtures.ts`).

## How it is built

npm workspaces: `client/` (Vite, React, MapLibre) and `server/` (Express, Socket.IO, run with tsx), plus `shared/`,
which both import.

- `shared/quiz.ts`, `shared/protocol.ts` and `shared/event.ts` are the data contracts, as zod schemas. Everything
  from outside (quiz files, socket messages, map search results, `event.json`) is parsed at the boundary.
- `shared/scoring.ts` holds the pure scoring rule. `server/src/game/` holds the live game as pure state transitions
  plus the socket layer. `server/src/quiz-editor/` and `server/src/slideshow/` hold the editor and the albums.
- `client/src/maps/provider.ts` is the only way game code reaches a map, so Google and OpenStreetMap are swappable.
- Set `languages` to two different codes in display order. For example, `["es", "my"]` shows Spanish and Burmese on the projector and gives guests the same two choices. Omitting the list defaults to English and Chinese. Older saved quizzes with more than two codes open with the first two. Maps in the editor and on the projector request the first language. Guest maps request the language chosen on that phone. Each enabled code needs a nonempty value in the title, prompts, choice options and map answer labels. Keep the other translations if you plan to use them later.
- To add another language, start with `LangSchema` and `languageNames` in `shared/quiz.ts`. Translate the guest, screen and seating messages in `shared/i18n.ts`, `client/src/pages/screen/strings.ts` and `client/src/pages/seat/strings.ts`. Keep the brace placeholders. Update the map labels, sample quiz, event example and phone test locales. Run `npm run check`, `npm run test:pages` and the phone check above.

See [docs/BRIEF.md](BRIEF.md) for the design decisions and [CLAUDE.md](../CLAUDE.md) for the code rules.

## Licence

MIT. See [LICENSE](../LICENSE). The sample illustrations in `content/slideshow/` are generated by
`scripts/make-sample-photos.ts` and are covered by the same licence.

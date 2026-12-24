# Phone check before the event

`scripts/phone-e2e.mjs` plays a whole game on eight simulated phones per enabled language and one desktop and checks that every screen fits. Run it after any change to the quiz or the phone pages, and once more in the week of the event.

## Run it

From the repo root:

```sh
node scripts/phone-e2e.mjs
```

The script builds the client, starts a private server on port 3111 with a scratch data folder and the quiz in `content/`, and plays every round. It takes about two minutes. It prints a table and ends with `PASS` (exit code 0) or `FAIL` (exit code 1). Failure screenshots and `summary.txt` go to `e2e-screenshots/phone/`.

To use the live quiz, copy it from the server into a folder of its own with its photos in `media/`, then point the script at that folder:

```sh
node scripts/phone-e2e.mjs --content /path/to/that/folder
```

Other options:

- `--all-shots` saves a screenshot of every screen, for a look by eye.
- `--port 3112` uses another port.
- `--url http://localhost:3111` tests a server that is already running. The script resets that game, so it only accepts a localhost address and never the live site.

It needs internet for the map tiles and web fonts. Playwright's WebKit and Chromium come with `npm install`; if they are missing, run `npx playwright install webkit chromium`.

## What it plays

The phones are iPhone SE (375×667), iPhone SE with Safari's bars showing (375×553), iPhone 13 (390×844) and iPhone 15 Pro Max (430×932) in WebKit, and Android at 360×640, 400×510 (a short window) and 412×915 in Chromium. A second 400×510 Android runs with Chrome's forced dark mode. Each phone joins once per enabled language. With the sample quiz that covers English, Simplified Chinese, Spanish and Burmese. A desktop browser at 1440×900 joins in the first language. One more guest with no screen never answers, so no question ends before every tap is checked. The forced-dark phones sit out rounds 3 and 7, so the "you didn't answer" reveal is checked too.

The host side runs over the admin socket with auto-run off. It steps through every practice and scored round, reveal, leaderboard, photo break and podium place.

## What it checks on every screen

- The question shows in full without scrolling, at 14 px or larger.
- Every answer tile's letter, text and reveal tags sit inside the tile.
- Nothing is wider than the window, and no part of a round (question card, answers, map, button bar) is taller than its box.
- No text is cut off or shortened with "…", and nothing spills out of the fixed-height button bar under the map.
- On map rounds the map is at least 40% of the window height, the search box and Confirm are on screen, uncovered and big enough to tap, and the photo's zoom badge sits on the photo.
- Each tap reaches the server: the host's list shows the guest as answered while the question is still open, and a guest who has not answered is not shown as answered.
- No JavaScript errors.
- On forced dark mode the page still paints light. A plain white test page in the same browser must turn dark first, which proves the check can fail.
- Lobby, reveal, leaderboard, practice card, photo break and podium cards: the guest's own standing, any prize and every podium place announced so far show without scrolling.

## Warnings

Warnings are printed but do not fail the run:

- A card scrolls. The top-10 leaderboard is taller than every phone, and the page is designed to scroll there.
- Answer text shrank below 12 px. This happens on the two longest multiple-choice rounds on a 400×510 window.

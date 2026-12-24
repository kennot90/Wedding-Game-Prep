# Wedding Prep

I built Wedding Prep because I wanted a game about the two of us that everyone at our wedding could play together.

**“Where did we first meet?”** A friend who was there might know the exact spot. A relative meeting one of us for the first time can still take a guess. Both drop a pin on a map. When the guesses appear on the big screen, we get to tell the story.

I started with **English and Chinese** because I didn’t want anyone waiting for a translation while the clock was ticking. Today, the quiz also supports **Spanish and Burmese**. Choose two languages for your wedding. The big screen shows both, and each guest picks one on their phone. I’d love to see that list grow.

Before the game, there’s **“Where am I sitting?”** Couples and their helpers can mix round and rectangular tables, turn them to fit the room, and drag guests between seats. Guests can look up their seats on a floor plan. I’d like them to see [what’s for dinner](#try-drag-and-drop) there, too.

**[Try the free demo](https://kennot90.github.io/Wedding-Game-Prep/)** · **[Host my wedding](docs/HOSTING.md#host-my-wedding-on-render)**

The demo lets you rehearse in one tab. For a real wedding, give guests one shared site they can open on their phones. The [guided Render setup](docs/HOSTING.md#host-my-wedding-on-render) uses paid hosting in your own account. You can also [run the published Docker image](docs/DOCKER-HUB.md#use-the-published-image) on your own server.

[Try your photos](https://kennot90.github.io/Wedding-Game-Prep/#slideshow) · [Arrange the tables](https://kennot90.github.io/Wedding-Game-Prep/#room) · [Find a sample seat](https://kennot90.github.io/Wedding-Game-Prep/#seat)

<p>
  <a href="docs/first-meeting.png"><img src="docs/first-meeting.png" width="76%" style="width:76%;display:inline-block" alt="The projector asks Where did we first meet? in English and Chinese."></a>
  <a href="docs/first-meeting-phone.png"><img src="docs/first-meeting-phone.png" width="19.75%" style="width:19.75%;display:inline-block" alt="A guest playing in Chinese drops a pin on the map of Singapore."></a>
</p>

## What guests see on the big screen

**As guests arrive**, choose **Host controls → Welcome**. In Docker, select **Open big screen window** and move that window to the projector. In the demo, select **Big screen**. Your names, date and venue appear in the center, followed by your photos. [Give each slide a name](#put-your-own-photos-on-the-welcome-screen) such as “How we met” or “Our first trip”.

[![Alex and Sam’s welcome screen with a centered greeting, date and venue in English and Chinese](docs/welcome.png)](https://kennot90.github.io/Wedding-Game-Prep/#screen)

**When the emcee is ready**, switch to **Game lobby**. The projector shows a QR code and room number. Wait for guests’ names to appear under **Players**, then choose **Start game**.

| Where you’re playing                                                            | How to join                                                                                            |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [Browser demo](https://kennot90.github.io/Wedding-Game-Prep/)                   | Choose **Guest** in the same tab. Scanning the demo QR starts a separate rehearsal on the phone.       |
| [Docker on one laptop](#start-wedding-prep)                                     | Open the [Guest tab](http://127.0.0.1:3090/play) on that laptop. The default address works only there. |
| [Private Wi-Fi](docs/PHONE-REHEARSAL.md) or [a hosted wedding](docs/HOSTING.md) | Guests scan the lobby QR on their phones to join the same game. Guests only need a browser.            |

## Rehearse in one tab

[Open the browser demo](https://kennot90.github.io/Wedding-Game-Prep/) to try a sample wedding without an account, installation, or download. The [in-app guide](https://kennot90.github.io/Wedding-Game-Prep/#guide) is under **How to use** on a laptop or **Guide** on a phone.

1. Choose **Start game** to play as Alex. Tap the map near the Merlion in Singapore, then choose **Confirm**. This first round is practice.
2. Choose **Big screen** at the top to see the answer. Switch back to **Guest** for the next question. Choose **Host** to pause the game or **Reset to lobby** to end the rehearsal.
3. To try joining with your own name, start in **Guest**, choose a language and join. Switch to **Host** and choose **Start game**.
4. In the lobby, open **Quiz → Edit**, change a question and choose **Save quiz**. Return to **Host controls → Start game** to play your version. In **Seating**, drag a sample guest to a chair or choose **Room** to arrange the tables.

**A demo link opens the view you’re looking at.** For example, [Big screen](https://kennot90.github.io/Wedding-Game-Prep/#screen) opens the projector preview. Stay in the same tab to keep your game and edits. Refreshing or opening a link in another tab starts a fresh demo. Maps and place searches use online services. Use sample details when practising.

[![Wedding Prep host controls with the Start game button and the Host, Guest and Big screen tabs](docs/quiz-preview.png)](https://kennot90.github.io/Wedding-Game-Prep/)

## Choose your languages

[Open the quiz editor](https://kennot90.github.io/Wedding-Game-Prep/#quiz) while the game is in the lobby. The same controls are in **Host → Quiz** at a live wedding.

1. Choose **First language** and **Second language**. The sample starts in English and Chinese. For an English and Spanish wedding, change **Second language** to **Español (ES)**.
2. Check the two titles, then choose **Edit** on each round. Write the question and answers in both languages. **Save quiz** flags missing translations.
3. Open **Guest** to check the two choices. Open **Big screen** to see both languages in the order you selected. Stay in the same demo tab and choose **Export questions** to keep your work.

[![Quiz editor showing two language selectors and two title fields for English and Spanish](docs/languages.png)](https://kennot90.github.io/Wedding-Game-Prep/#quiz)

You can pair any two of English, Simplified Chinese, Spanish and Burmese. Switching languages keeps your earlier translations. The host controls are in English. [Find seat](https://kennot90.github.io/Wedding-Game-Prep/#seat) has its own language menu. Try searching for `မေသက်` to see a sample seat.

## Try drag and drop

[Open the seating planner](https://kennot90.github.io/Wedding-Game-Prep/#seating). Drag **Jordan Chen** from **Unseated** to **Seat 4** at **Table 1**. Release when the green ring appears. On a phone, press and hold the name before moving it.

[![Jordan Chen moves from the unseated list to the fourth chair at Table 1](docs/seating.gif)](https://kennot90.github.io/Wedding-Game-Prep/#seating)

Choose **Room** and drag the rectangular **Table 2** into place. On a phone, press and hold before dragging. Use the arrows to move it a little, or use the slider to rotate it. Changing the shape or angle keeps everyone’s seat number.

[![Round and rectangular tables on the same floor plan with Table 2 turned to 45 degrees](docs/seating-room.png)](https://kennot90.github.io/Wedding-Game-Prep/#room)

Choose **Find seat** in the same tab and search for **Jordan Chen**. The guest sees the table, seat number, and a gold dot marking their chair. Search for **Jamie Lim** to see the rotated table. To try a fresh [guest lookup](https://kennot90.github.io/Wedding-Game-Prep/#seat), search for **Alex Tan** or **林小雨**.

**What about dinner?** Showing the menu on this page is still an idea for Wedding Prep. The separate Wedding Invite app can already show guests their assigned menu alongside their seat. The two apps don’t sync.

## Keep your work or host a live game

| What do you want to do?                   | Where to start                                                                                                                                                             |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keep a copy of the demo                   | [Open the guide](https://kennot90.github.io/Wedding-Game-Prep/#guide) and choose **Save standalone HTML**. Double-click **Wedding Prep.html** on your laptop to reopen it. |
| Keep changes between sessions on a laptop | [Install Docker Desktop](#install-docker-desktop) and start the laptop app.                                                                                                |
| Collect answers from guest phones         | [Set up a wedding site](docs/HOSTING.md#host-my-wedding-on-render) or [rehearse on private Wi-Fi](docs/PHONE-REHEARSAL.md).                                                |

Before closing the tab, use **Save quiz → All rounds → Export questions** for the game and **Seating → Room → Save plan** for the layout and guest list. Keep the files private. The quiz file includes answers and map pins. Keep the original photos separately.

## Let guests play on their phones

**[Host my wedding on Render](https://render.com/deploy?repo=https://github.com/kennot90/Wedding-Game-Prep)** · [Step-by-step guide](docs/HOSTING.md#host-my-wedding-on-render)

Render gives you an HTTPS address and keeps your site online when you close your laptop. The setup uses one paid service and a 1 GB disk. Check the [current cost](https://render.com/pricing) before approving. Choose a private `ADMIN_PASSWORD` of at least 12 characters. When your site is live, open its address with `/admin` at the end. Guests never need the password.

1. In the demo, save your edits, choose **All rounds**, then **Export questions** to keep a private `quiz.json`. Skip this step if you want to write the questions directly on your live site. The file includes answers and map pins. Add clue photos again on the live site.
2. Sign in at **/admin** on your live site. In the lobby, choose **Quiz → Import browser quiz** and select `quiz.json`. Choose **Preview questions**, check the answers, then **Save quiz**. Saving replaces all live rounds.
3. Choose **Host controls → Game lobby → Open big screen window**. Move only that window to the projector. Guests scan the QR code or open **/play**. When their names appear under **Players**, choose **Start game**.

## Install Docker Desktop

Docker runs the shared game and saves your work in the Wedding Prep folder. The browser demo and Docker use the same quiz, slideshow and seating editors. Your demo changes stay in the browser until you refresh. [Export your quiz and seating plan](#keep-your-work-or-host-a-live-game) and add your photos again in Docker.

**Already have an older copy?** [Update Wedding Prep and keep your work](#update-wedding-prep-on-a-laptop).

Skip this section if you only want to [try the standalone HTML](https://kennot90.github.io/Wedding-Game-Prep/). You can also follow the [laptop setup guide in the app](https://kennot90.github.io/Wedding-Game-Prep/#setup). Only the person running the game needs to install it.

### On a Mac

1. Open **Apple menu → About This Mac**. If the chip name starts with Apple, choose **Apple silicon**. For an Intel processor, choose **Intel**.
2. [Download Docker Desktop for Mac](https://docs.docker.com/desktop/setup/install/mac-install/). Open `Docker.dmg` and drag Docker into **Applications**.
3. Open **Docker** from **Applications**. Complete the setup prompts and wait for the engine to run.

### On Windows

1. [Download Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/). Open `Docker Desktop Installer.exe`.
2. Follow the setup prompts. Keep the default WSL 2 option if offered. Restart Windows if prompted.
3. Open **Docker Desktop** from the Start menu. Wait for the engine to run.

### Start Wedding Prep

1. [Get the Wedding Prep ZIP](https://github.com/kennot90/Wedding-Game-Prep/archive/refs/heads/main.zip). On Mac, double-click the ZIP. On Windows, right-click it and choose **Extract All**.
2. Open the extracted folder containing `compose.local.yaml`. Keep this folder together. It holds your saved questions, photos, and seating plan.
3. Double-click **Start on Mac.command** or **Start on Windows.cmd**. Keep Docker Desktop open. The first run needs the internet to download the software.
4. When the host page opens, enter `wedding` and choose **Log in**. Look for **Lobby** and the green **Connected** indicator. Use this password only for the laptop rehearsal.
5. [Play a practice round](#play-one-round-on-the-laptop). When you finish, [stop the app](#stop-or-fix-the-game). Open the same launcher next time.

### Update Wedding Prep on a laptop

1. Finish any game in progress. In Docker Desktop, open **Containers** and stop **wedding-prep-local**. Keep the old folder as a backup.
2. [Get the latest ZIP](https://github.com/kennot90/Wedding-Game-Prep/archive/refs/heads/main.zip) and extract it into a **new folder**. If you only tried the samples, skip to step 4.
3. Copy your saved files into the same places in the new folder. Keep the new sample files. If you use private Wi-Fi, also copy your private `wifi.env`.

   | What to keep                                        | Copy from the old folder                                              |
   | --------------------------------------------------- | --------------------------------------------------------------------- |
   | Questions and clue photos                           | `content/quiz.json` and `content/media/`                              |
   | Welcome screen and photo albums saved in the editor | The entire `data/presentation/` folder                                |
   | Tables and guest list                               | `data/seating.json`                                                   |
   | Custom albums set up by hand                        | `content/event.json` and your own folders inside `content/slideshow/` |

4. Open **Start on Mac.command** or **Start on Windows.cmd** in the **new folder**. The launcher rebuilds the app. Clicking **Start** on the old container in Docker Desktop reuses its old code. For a phone rehearsal, use the [Wi-Fi command](docs/PHONE-REHEARSAL.md) from the new folder instead.
5. Sign in and check **Quiz**, **Slideshow** and **Seating**. Choose **Host controls → Open big screen window**, then switch from **Welcome** to **Game lobby** to check the QR code. Keep using the new folder next time.

This starts a fresh lobby. Players and scores from the previous session stay in your backup. Older slideshows open with one album per slide. You can rename each album before saving.

### Which address do I open?

The launcher opens [http://127.0.0.1:3090/admin](http://127.0.0.1:3090/admin) on **the computer running Wedding Prep**. You can also use `http://localhost:3090/admin` there.

- `127.0.0.1` and `localhost` mean the device you are using. If you open that link on a phone, it looks for the game on the phone itself.
- `3090` is the port the launcher uses for Wedding Prep. Leave it as shown. The room code `1234` appears inside the game.
- `/admin` opens the host controls. The other pages use the same address with different endings.

If the browser says it cannot connect, check that Docker Desktop is running and start Wedding Prep from the extracted folder. The public HTML demo works even when your laptop app is off.

**To connect a phone**, follow the [private Wi-Fi instructions](docs/PHONE-REHEARSAL.md). The normal launcher accepts connections only from the laptop. Changing the number in the link alone will not connect a phone.

<details>
<summary>If the launcher cannot run</summary>

Open a terminal in the extracted folder. On Mac, open Terminal, type `cd ` with a trailing space, drag the folder into the window, and press Return. On Windows, open the folder in File Explorer, type `powershell` in its address bar, and press Enter. Run this command, then open the host page above.

```sh
docker compose -f compose.local.yaml up -d --build --wait app
```

</details>

### Try your own questions on the laptop

Open [Quiz](http://127.0.0.1:3090/admin#quiz) to edit the rounds or import a `quiz.json` from the demo. You can also import a playable HTML file saved by the old quiz editor. If the import button is hidden, finish or discard your current edits first.

**Save quiz** replaces the rounds. **Discard changes** cancels the import before you save.

## Play one round on the laptop

These steps use the sample game. If your first round is multiple choice, tap an answer instead of placing a pin. Only rounds marked **Practice** are excluded from the score.

Use three browser tabs on the same laptop. The links below work while the local app is running.

| Tab                                          | Who uses it       | What to do                                                                              |
| -------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------- |
| [Host controls](http://127.0.0.1:3090/admin) | You               | Under **Big screen**, select **Game lobby**. Leave **Auto-run** on.                     |
| [Big screen](http://127.0.0.1:3090/screen)   | Everyone watching | Check that the QR code and room `1234` appear. **Welcome** shows the slideshow instead. |
| [Guest](http://127.0.0.1:3090/play)          | A player          | Choose a language, enter `Alex`, and join the game.                                     |

**For this first test, use the Guest link on the laptop.** A phone interprets `127.0.0.1` as the phone itself. [Connect a real phone](docs/PHONE-REHEARSAL.md) after the practice run.

![The host has selected Game lobby. Alex appears in Players and Online reads 1 of 1.](docs/host-joined.png)

1. Return to **Host controls**. When Alex appears under **Players**, select **Start game**.
2. Switch to the **Guest** tab. In the sample quiz, the first question asks you to find the Merlion. Tap the map, move the pin, and select **Confirm**. [See the guest's phone](docs/pin.png).
3. Watch the **Big screen**. The answer appears when everyone answers or the timer expires. Practice points do not count. The first scored round asks where the couple met.
4. To finish the rehearsal early, choose **Reset to lobby** under **Other actions**. Confirm **Reset everything**. This clears the players and scores. Your saved questions and seating plan stay in place.

## Write a question about the couple

You can edit questions while the game is in **Lobby**. In **Quiz**, choose **Edit** on a sample round or scroll down to **+ Choice round**.

| Field    | English                   | 中文                   |
| -------- | ------------------------- | ---------------------- |
| Question | Where was our first date? | 我们第一次约会在哪里？ |
| Option 1 | A café                    | 咖啡馆                 |
| Option 2 | A park                    | 公园                   |

1. Fill the columns for the languages you chose. This example uses English and Chinese.
2. Select the circle beside the right option. Check the **Correct answer** label. Choose a time limit, for example 20 seconds.
3. Select **Save quiz**. Wait for **Quiz saved** or **All changes saved**. Select **All rounds** to return to the list.

![Example of a bilingual question with the first option marked correct and Save quiz at the bottom](docs/question.png)

### Add a photo and map question

1. Choose **+ Map round**. Ask a question such as "Where did we get engaged?"
2. Select **Upload photo** and pick a JPEG, PNG, or WebP. If the photo contains a location, check the suggested answer pin. Otherwise search for the place or tap the map.
3. Drag the pin to the correct spot. Fill in both **Answer name** fields. These names appear after the round.
4. Under **How close counts?**, choose a distance that suits the question. Choose **Show guests' starting view** to check how much of the map guests see.
5. Select **Save quiz**. Use the arrows in **All rounds** to move practice rounds to the top. Keep at least one scored question. Delete unwanted sample rounds and save again.

An accurate pin earns more points. Faster answers earn more points at the same accuracy. A pin left on the map counts when time runs out. For multiple choice, one tap locks the answer immediately.

### Put your own photos on the welcome screen

[Open the slideshow editor](https://kennot90.github.io/Wedding-Game-Prep/#slideshow) to try it privately. The demo keeps photos in this tab until you refresh. For the wedding, sign in to **/admin** on your live site and open **Slideshow**.

**Each album is one slide.** Give each part of your story its own name. For example, “How we met” could show a single photo and “Our first trip” could show three together.

1. Choose **Start with my photos → Start fresh**. Enter an **Album name**. It appears above the photos on the big screen. Add a translation if you want both languages shown.
2. Choose **Add photos** or drop one to three photos into the album. Use JPEG, PNG or WebP, up to 30 MB each. Export iPhone HEIC photos as JPEG first. If you pick more than will fit, the editor asks before creating extra albums.
3. Choose **+ Add album** for the next topic. Drag albums into order or use the arrows. Drag a photo to another album to move it, or drop it onto a photo in a full album to swap them. The first photo in the first nonempty album becomes the welcome background.
4. Choose **Preview** beside an album to check that slide. Enter your names, date and venue, then set the timing. Choose **Preview** at the top to watch the whole loop. Empty albums are skipped.
5. Choose **Save slideshow**. In **Host controls**, choose **Welcome** and open the big screen. An open projector picks up saved changes automatically. The welcome screen keeps your names and wedding details centered. Switch to **Game lobby** to show guests the QR code and room number.

[![Two separately titled slides, Places we love and Our first road trip](docs/slideshow.png)](https://kennot90.github.io/Wedding-Game-Prep/#slideshow)

**Who can see the photos?** Anyone who can open your live projector link can view the saved slideshow. Photo breaks show the same photos full screen on the game timer. Keep your original files. The server saves resized copies without location metadata.

**Want to start over?** Choose **Discard changes** before saving, **Restore sample photos** in the demo, or **Restore original albums** on the live site. Restoring albums keeps your wedding details. Preview the result before saving.

## Choose how guests join

| Where people are                     | Use this guide                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| All on your laptop                   | The three tabs above are enough.                                                                                                            |
| A phone and laptop on your own Wi-Fi | [Rehearse on a phone](docs/PHONE-REHEARSAL.md). Use fictional names on this private test network.                                           |
| Guests on venue Wi-Fi or mobile data | [Host on Render](docs/HOSTING.md#host-my-wedding-on-render) or [use your own server](docs/HOSTING.md#for-the-person-setting-up-the-server). |

For a self-hosted wedding, use the [public Docker image](https://github.com/kennot90/Wedding-Game-Prep/pkgs/container/wedding-game-prep). The [server instructions](docs/DOCKER-HUB.md#use-the-published-image) cover HTTPS, updates and keeping your wedding on a tested version.

```sh
docker pull ghcr.io/kennot90/wedding-game-prep:latest
```

## Run the quiz at the wedding

- Before guests arrive, connect the projector as an **extended display**. Select **Open big screen window** and move only that window to the projector. The host screen shows the answers.
- Select **Welcome** for photos. When the emcee is ready, select **Game lobby**. Scan the QR code from a phone with Wi-Fi turned off to check the public link.
- Tell guests, "Scan the code, choose your language, and enter a name we can call out. The first round is just for practice."
- Check **Online** and choose **Start game**. With **Auto-run** on, the game advances through answers, scores, and prizes. Use **Pause** and **Resume** for speeches. With it off, follow **Next step** after each round.
- Take a photo of the final podium before resetting. **Reset to lobby** clears the scores. To show the slideshow again, use **Welcome**.

## Plan round and rectangular tables

1. In [Seating](https://kennot90.github.io/Wedding-Game-Prep/#seating), choose **Round** or **Rectangular**, pick 2 to 16 seats, then choose **Add table**. You can change the shape on any table card. Rectangular tables with five or more seats include a chair at each end.
2. Use **Paste a list** for one guest per line. Drag guests to the numbered chairs.
3. In [Room](https://kennot90.github.io/Wedding-Game-Prep/#room), select a table and drag it. Use **Move** for small adjustments. Turn the table by 15° or 90°, or use the slider to set any whole degree. Add landmarks such as the stage and entrance.
4. On a live site, wait for **All changes saved**. In the browser demo, choose **Save plan** below the floor plan before refreshing. Keep `seating-plan.json` private. It includes guest names and notes.
5. To use the plan again, choose **Room → Open plan** and select the file. Check the guest and table counts before confirming **Replace plan**. This replaces the current seating plan.

[![A round table and a rectangular table with numbered chairs and guest lists](docs/seating-tables.png)](https://kennot90.github.io/Wedding-Game-Prep/#seating)

| Drag a name to the highlighted chair                                                             | Check the result on a phone                                                                                                     |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| [![Jordan Chen above the highlighted fourth seat](docs/seating-drag.png)](docs/seating-drag.png) | [![Jordan Chen finds Table 1, Seat 4 and the stage and entrance on the floor plan](docs/seat-lookup.png)](docs/seat-lookup.png) |

**Which link should I use?**

- **Trying it out** — [Find a sample seat in your browser](https://kennot90.github.io/Wedding-Game-Prep/#seat). No Docker setup needed.
- **Testing on your laptop** — [Open the local seat page](http://127.0.0.1:3090/seat) only after starting Wedding Prep in Docker. If the browser cannot connect, start the app from the same folder and wait for **Connected** in Host controls.
- **At the wedding** — Send guests your own website address ending in **/seat**. Anyone with that link can search by name. There is no guest PIN.

**Import CSV** adds people to the current plan. Create tables first and use the columns `Name,Table,Seat,Note` in that order. Unmatched names stay unseated. Check the result before sharing it. CSV keeps the guest list and seat assignments. Use **Save plan** to keep table shapes, angles, positions, and landmarks too.

## Stop or fix the game

Open Docker Desktop, choose **Containers**, and stop **wedding-prep-local**. Run the launcher again to resume. The command-line equivalent to stop is `docker compose -f compose.local.yaml down`.

| What you see                     | What to check                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Docker cannot connect            | Start Docker Desktop. Wait for the engine, then run the launcher again.                              |
| Compose cannot find a file       | Extract the ZIP and open the folder containing `compose.local.yaml`.                                 |
| No QR code                       | Select **Game lobby** on the host page.                                                              |
| The phone cannot join            | Check the address under **Copy join link**. A laptop-only address will not work on another device.   |
| Quiz is read-only                | Finish the game or reset to the lobby after recording any scores you need.                           |
| Scores disappear after a warm-up | Practice scores reset by design.                                                                     |
| No map                           | Check internet access on the guest device. Try a multiple-choice round while you fix the connection. |

Back up the **content** and **data** folders with the app stopped. Keep both private. The quiz editor saves `content/quiz.json` and clue photos under `content/media/`. The seating plan lives in `data/seating.json`. Saved wedding details and slideshow photos live in `data/presentation/`.

[Customize the welcome card and slideshow, run from source, or inspect the quiz format](docs/REFERENCE.md) · [MIT licence](LICENSE)

# Wedding Prep

Turn your stories into a wedding quiz. Guests can play on their phones or vote by a show of hands while you reveal each answer on the big screen.

**[Play the three-question demo](https://kennot90.github.io/wedding-prep/)** · Opens in your browser. No sign-up, installation or download.

[![Sample quiz for Alex and Sam. Where did we go on our first date? A rooftop café, the night safari, a hawker centre or a pottery class?](docs/quiz-preview.png)](https://kennot90.github.io/wedding-prep/)

<details>
<summary>Made your guess? Reveal the answer here</summary>

**C · A hawker centre.** That's where Alex and Sam had their first date in the sample quiz.

</details>

## Make it yours

1. Open the [browser demo](https://kennot90.github.io/wedding-prep/) and choose **Make it ours**. Enter your names, replace the questions and mark the correct answers.
2. Choose **Preview quiz** to play as a guest. Your edits stay in this tab. Keep it open while you rehearse.
3. Choose **Present to the room** for a show of hands. Press the right arrow to reveal the answer and again to advance. Press Escape to finish.

The GitHub Pages demo runs in your browser. Your names, questions and answers stay in this tab. Refreshing the page resets the demo. To keep a private copy on your laptop, expand **Optional offline backup** after previewing. The file includes the answers.

## Let guests play on their phones

The public demo is for playing on one screen. Phone voting, live scores and map rounds need a Wedding Prep server.

**Have a Wedding Prep host login?** Open your own site's **/try.html** page. Choose **Make it ours → Host a live game → Open in host controls**. Sign in, select **Preview questions** and check your answers. **Save quiz** replaces all live rounds. Keep your original tab open until you finish.

**Already have a quiz file?** In the host's **/admin** page, choose **Quiz → Import browser quiz** while the game is in the lobby. Preview the questions before saving.

**No live website yet?** [Give the hosting guide to your website helper](docs/HOSTING.md) for guests on mobile data. For a rehearsal at home, [connect a phone on private Wi-Fi](docs/PHONE-REHEARSAL.md). For a laptop-only test, start below.

Once the quiz is saved, open **Host controls → Game lobby → Open big screen window**. Put only that window on the projector. Guests scan the QR code or open **/play**. Wait for a name under **Players** before you choose **Start game**.

## 1. Start the live game on your laptop

1. [Install Docker Desktop](https://docs.docker.com/get-docker/) for Mac or Windows. Open it and wait for the engine to start.
2. [Get the Wedding Prep source ZIP](https://github.com/kennot90/wedding-prep/archive/refs/heads/main.zip) and extract it. Open the folder that contains `compose.local.yaml`. Keep this folder together because the game saves your work here.
3. Double-click **Start on Mac.command** or **Start on Windows.cmd**. The first start downloads and builds the app. Leave Docker Desktop running.
4. When the [host page](http://127.0.0.1:3090/admin) opens, type `wedding` and select **Log in**. Look for **Lobby** and the green **Connected** indicator.

If the launcher cannot run, open a terminal in the extracted folder. On Mac, open Terminal, type `cd ` with a trailing space, drag the folder into the window, and press Return. On Windows, open the folder in File Explorer, type `powershell` in its address bar, and press Enter. Run this command, then open the host page above.

```sh
docker compose -f compose.local.yaml up -d --build --wait app
```

### Try the handoff on your laptop

Open [the browser quiz on this laptop](http://127.0.0.1:3090/try.html#host) and select **Open in host controls**. You can also [open the Quiz tab](http://127.0.0.1:3090/admin#quiz) to import a playable copy or **quiz.json**. If you have unfinished changes, save or discard them first to see the import button.

**Save quiz** replaces all live rounds. **Discard changes** returns to the previous quiz before you save. The browser quiz uses the same wording for both languages and gives players 20 seconds per question. Edit a round to add a translation or change its timer.

## 2. Play one round by yourself

These steps use the sample game. If you imported your own quiz, tap an answer to your first question instead of placing a pin. Your imported rounds count toward the score from the start.

Use three browser tabs on the same laptop. The links below work while the local app is running.

| Tab                                          | Who uses it       | What to do                                                                              |
| -------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------- |
| [Host controls](http://127.0.0.1:3090/admin) | You               | Under **Big screen**, select **Game lobby**. Leave **Auto-run** on.                     |
| [Big screen](http://127.0.0.1:3090/screen)   | Everyone watching | Check that the QR code and room `1234` appear. **Welcome** shows the slideshow instead. |
| [Guest](http://127.0.0.1:3090/play)          | A player          | Choose **English** or **中文**, enter `Alex`, and select **Join the game**.             |

**For this first test, use the Guest link on the laptop.** A phone interprets `127.0.0.1` as the phone itself. [Connect a real phone](docs/PHONE-REHEARSAL.md) after the practice run.

![The host has selected Game lobby. Alex appears in Players and Online reads 1 of 1.](docs/host-joined.png)

1. Return to **Host controls**. When Alex appears under **Players**, select **Start game**.
2. Switch to the **Guest** tab. The first question asks you to find the Merlion. Tap the map, move the pin, and select **Confirm**. [See the guest's phone](docs/pin.png).
3. Watch the **Big screen**. The answer appears when everyone answers or the timer expires. Practice points do not count. The first scored round asks where the couple met.
4. To finish the rehearsal early, choose **Reset to lobby** under **Other actions**. Confirm **Reset everything**. This clears the players and scores. Your saved questions and seating plan stay in place.

## 3. Write a question about the couple

You can edit questions while the game is in **Lobby**. In **Quiz**, choose **Edit** on a sample round or scroll down to **+ Choice round**.

| Field    | English                   | 中文                   |
| -------- | ------------------------- | ---------------------- |
| Question | Where was our first date? | 我们第一次约会在哪里？ |
| Option 1 | A café                    | 咖啡馆                 |
| Option 2 | A park                    | 公园                   |

1. Fill both language columns. If you only need one language, repeat the same text in both columns.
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

1. Open `content/slideshow` in the game folder. Make a new folder named `03-our-story`. Copy in a few JPEG, PNG, or WebP pictures. Export iPhone HEIC photos as JPEG first.
2. Move the two sample folders out of `slideshow` when you are ready to replace them. Reload the **Big screen** tab and select **Welcome** on the host page. Check that only your pictures appear.
3. To replace Alex and Sam's details, duplicate `content/event.example.json` as `content/event.json`. Open the copy in a plain-text editor. Replace the names, date, and venue inside the quotes. Keep the punctuation. In Docker Desktop, restart **wedding-prep-local**, then refresh the big screen. [See the example file and album settings](docs/REFERENCE.md).

## 4. Choose how guests join

| Where people are                     | Use this guide                                                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| All on your laptop                   | The three tabs above are enough.                                                                   |
| A phone and laptop on your own Wi-Fi | [Rehearse on a phone](docs/PHONE-REHEARSAL.md). Use fictional names on this private test network.  |
| Guests on venue Wi-Fi or mobile data | [Put the game online with Docker](docs/HOSTING.md). Send this guide to whoever manages the server. |

Docker Desktop runs the game on your computer. To keep it available when the laptop closes, run it on an internet-connected server. You can deploy the ZIP directly. If your host asks you to push an image, follow the [optional Docker Hub instructions](docs/DOCKER-HUB.md).

## 5. Run the quiz at the wedding

- Before guests arrive, connect the projector as an **extended display**. Select **Open big screen window** and move only that window to the projector. The host screen shows the answers.
- Select **Welcome** for photos. When the emcee is ready, select **Game lobby**. Scan the QR code from a phone with Wi-Fi turned off to check the public link.
- Tell guests, "Scan the code, choose your language, and enter a name we can call out. The first round is just for practice."
- Check **Online** and choose **Start game**. With **Auto-run** on, the game advances through answers, scores, and prizes. Use **Pause** and **Resume** for speeches. With it off, follow **Next step** after each round.
- Take a photo of the final podium before resetting. **Reset to lobby** clears the scores. To show the slideshow again, use **Welcome**.

## Plan round tables

In **Seating**, select **Add table**, choose the number of seats, and name the table. Use **Paste a list** for one guest per line. Drag guests to chairs. In **Room**, position the tables and add landmarks such as the stage and entrance. Wait for **All changes saved**.

Guests can look up a name on [the seat page](http://127.0.0.1:3090/seat). On a public deployment, anyone with the link can search. This page has no guest PIN. Use sample names while rehearsing.

**Import CSV** adds people to the current plan. Create tables first and use the columns `Name,Table,Seat,Note` in that order. Unmatched names stay unseated. Check the result before sharing it. The planner draws round tables. For long tables, Wedding Invite supports table and seat numbers without a floor plan. The two apps do not sync. An exported **Note** is not a meal assignment.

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

Back up the **content** and **data** folders with the app stopped. Keep both private. The quiz editor saves `content/quiz.json` and clue photos under `content/media/`. The seating plan lives in `data/seating.json`.

[Customize the welcome card and slideshow, run from source, or inspect the quiz format](docs/REFERENCE.md) · [MIT licence](LICENSE)

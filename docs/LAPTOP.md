# Run Wedding Prep on a laptop

[Wedding Prep](../README.md)

## Install Docker Desktop

Docker runs the shared game and saves your work in the Wedding Prep folder. The browser demo and Docker use the same quiz, slideshow and seating editors. Your demo changes stay in the browser until you refresh. [Export your quiz and seating plan](PLAY.md#keep-your-work) and add your photos again in Docker.

**Already have an older copy?** [Update Wedding Prep and keep your work](#update-wedding-prep-on-a-laptop).

You can also follow the [laptop setup guide in the app](https://kennot90.github.io/Wedding-Game-Prep/#setup). Only the person running the game needs to install it.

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
4. Enter `wedding` for laptop rehearsal, or your own password if you have set one. Choose **Log in** and look for **Lobby** and the green **Connected** indicator.
5. [Play a practice round](#play-one-round-on-the-laptop). When you finish, [stop the app](#stop-or-fix-the-game). Open the same launcher next time.

The built-in map works without a key. To use Google instead, follow [Google Maps setup](MAPS.md).

### Set or change your host password

**Before inviting guests, choose a unique password of at least 12 characters.** Save it in a password manager. Give guests the QR code or room number and keep the host password private. Change it before the game because restarting disconnects everyone.

- **Laptop rehearsal** — The sample password `wedding` works only on the laptop launcher or in local development. To replace it, create or edit a plain-text file named `.env` beside `compose.local.yaml`. On a new line type `ADMIN_PASSWORD=` followed by your password. If that line already exists, replace its value. Save without a `.txt` extension and reopen the Mac or Windows launcher.
- **Private Wi-Fi** — Set a separate temporary `HOST_PASSWORD` in `wifi.env` and [repeat the Wi-Fi setup](PHONE-REHEARSAL.md#switch-the-game-to-wi-fi).
- **Live wedding** — [Change the password in Render or on your Docker server](HOSTING.md#change-the-host-password). The laptop password does not transfer automatically.

Open **How do I set or change my password?** below **Log in** for a reminder. Keep `.env` and `wifi.env` out of shared folders and ZIP files.

### Update Wedding Prep on a laptop

1. Finish any game in progress. In Docker Desktop, open **Containers** and stop **wedding-prep-local**. Keep the old folder as a backup.
2. [Get the latest ZIP](https://github.com/kennot90/Wedding-Game-Prep/archive/refs/heads/main.zip) and extract it into a **new folder**. If you only tried the samples, skip to step 4.
3. Copy your saved files into the same places in the new folder. Keep the new sample files. If you set a laptop password, keep your private `.env` file. If you use private Wi-Fi, also copy your private `wifi.env`.

   | What to keep                                        | Copy from the old folder                                              |
   | --------------------------------------------------- | --------------------------------------------------------------------- |
   | Questions and clue photos                           | `content/quiz.json` and `content/media/`                              |
   | Welcome screen and photo albums saved in the editor | The entire `data/presentation/` folder                                |
   | Tables and guest list                               | `data/seating.json`                                                   |
   | Custom albums set up by hand                        | `content/event.json` and your own folders inside `content/slideshow/` |

4. Open **Start on Mac.command** or **Start on Windows.cmd** in the **new folder**. The launcher rebuilds the app. Clicking **Start** on the old container in Docker Desktop reuses its old code. For a phone rehearsal, use the [Wi-Fi command](PHONE-REHEARSAL.md) from the new folder instead.
5. Sign in and check **Quiz**, **Slideshow** and **Seating**. Choose **Host controls → Open big screen window**, then switch from **Welcome** to **Game lobby** to check the QR code. Keep using the new folder next time.

This starts a fresh lobby. Players and scores from the previous session stay in your backup. Older slideshows open with one album per slide. You can rename each album before saving.

### Which address do I open?

The launcher opens [http://127.0.0.1:3090/admin](http://127.0.0.1:3090/admin) on **the computer running Wedding Prep**. You can also use `http://localhost:3090/admin` there.

- `127.0.0.1` and `localhost` mean the device you are using. If you open that link on a phone, it looks for the game on the phone itself.
- `3090` is the port the launcher uses for Wedding Prep. Leave it as shown. The room code `1234` appears inside the game.
- `/admin` opens the host controls. The other pages use the same address with different endings.

If the browser says it cannot connect, check that Docker Desktop is running and start Wedding Prep from the extracted folder. The public HTML demo works even when your laptop app is off.

**To connect a phone**, follow the [private Wi-Fi instructions](PHONE-REHEARSAL.md). The normal launcher accepts connections only from the laptop. Changing the number in the link alone will not connect a phone.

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

**For this first test, use the Guest link on the laptop.** A phone interprets `127.0.0.1` as the phone itself. [Connect a real phone](PHONE-REHEARSAL.md) after the practice run.

![The host has selected Game lobby. Alex appears in Players and Online reads 1 of 1.](host-joined.png)

1. Return to **Host controls**. When Alex appears under **Players**, select **Start game**.
2. Switch to the **Guest** tab. In the sample quiz, the first question asks you to find the Merlion. Tap the map, move the pin, and select **Confirm**. [See the guest's phone](pin.png).
3. Watch the **Big screen**. The answer appears when everyone answers or the timer expires. Practice points do not count. The first scored round asks where the couple met.
4. To finish the rehearsal early, choose **Reset to lobby** under **Other actions**. Confirm **Reset everything**. This clears the players and scores. Your saved questions and seating plan stay in place.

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

[Customize the welcome card and slideshow, run from source, or inspect the quiz format](REFERENCE.md) · [MIT licence](../LICENSE)

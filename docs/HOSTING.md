# Put the quiz online

[Play a practice game first](PLAY.md) · [Wedding Prep](../README.md)

For a wedding where guests use their own mobile data, run Wedding Prep on a server that stays online. The laptop and phones open the same website. Closing the laptop no longer stops the server.

## Host my wedding on Render

Use this option if you want a live website without setting up Docker or buying a domain. You control the hosting account. Each deployment is for one couple. The demo stays separate.

**Check the cost first.** The template requests a paid web service with 512 MB of memory in Singapore and a 1 GB persistent disk. At [Render’s listed rates](https://render.com/pricing) the base cost is about US$7.25 for a full month ($7 compute plus $0.25 storage). Review the actual quote, any workspace fees, usage charges and taxes before approving. Closing your browser does not stop billing.

**[Host my wedding on Render →](https://render.com/deploy?repo=https://github.com/kennot90/Wedding-Game-Prep)**

1. Sign in to Render or create an account. The link opens a setup form called a **Blueprint** for `kennot90/Wedding-Game-Prep`. Give it a name you’ll recognize. Avoid guest names and private details in public site names.
2. Enter a unique password of at least 12 characters for `ADMIN_PASSWORD`. Save it in your password manager. Keep the service and disk together. Review the charges, then approve deployment.
3. Open the **wedding-prep** service when it shows **Live**. Copy its HTTPS address ending in `.onrender.com`. Add `/admin` to that address and sign in. If you see a guest language picker, you’re on the guest page.
4. Open the Blueprint’s **Settings** and set **Auto Sync** to **No**. The template already disables automatic app deployments. This extra step keeps future changes to the hosting settings from reaching your event. Avoid manual updates during the wedding.
5. Set up **Quiz**, **Slideshow** and **Seating** on that site. If you rehearsed in the demo, use **Quiz → Import browser quiz** and **Seating → Room → Open plan** with your exported files. Add your photos on the live site. Changes in the demo do not transfer automatically.
6. Share the `/seat` address with arriving guests. On the projector, show **Welcome** until the emcee switches to **Game lobby**. Follow the [phone check below](#for-the-couple-and-emcee) before inviting everyone.

[Set up Google Maps](MAPS.md) if you want to use it. The default map works without a key.

**Privacy and backups.** Anyone with the projector link can see the photos. Guests can search for seats by name. Only use information you’re comfortable sharing with attendees. Keep original photos, exported questions and your seating plan privately. The disk holds the quiz, clue photos, seating, slideshow and game state across restarts. Watch available disk space before uploading a large album.

**After the wedding**, export anything you want to keep. In Render, turn off Blueprint Auto Sync before deleting the wedding service. Remove the dedicated Blueprint and check that the service and disk are gone in the dashboard and billing view. Deleting the disk removes the saved wedding. [Render explains how Blueprint sync can recreate deleted services](https://render.com/docs/infrastructure-as-code#deleting-resources).

## Ask a website helper

If you already have a server, send your helper this request.

> Please run the Wedding Prep ZIP on a Docker server with HTTPS at a hostname such as `quiz.example.com`. Set a private host password, a four-digit room code, and the matching public URL. Keep the content and data folders backed up. Send me the host login privately, plus the projector and player links. Test a phone on mobile data.

## For the couple and emcee

Before sharing the QR code, [choose your quiz languages](PLAY.md#choose-your-languages) and save. Check the projector and join from a phone in each language you plan to offer.

Use your Render address and private password, or ask your helper for them. The addresses below all use the same site. Replace `quiz.example.com` with the hostname your helper sends you.

| Who needs it    | Address                               | What to do                                                                                                                                          |
| --------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Couple          | `https://quiz.example.com/admin#quiz` | Sign in and edit the questions here, or rehearse in the [demo](https://kennot90.github.io/Wedding-Game-Prep/#quiz) and choose **Export questions**. |
| Emcee           | `https://quiz.example.com/admin`      | Sign in privately. If the couple sent you a file, use **Quiz → Import browser quiz** while the game is in the lobby.                                |
| Projector       | `https://quiz.example.com/screen`     | Show the QR code, questions and scores.                                                                                                             |
| Guests          | `https://quiz.example.com/play`       | Scan the lobby code, choose a language and enter a name.                                                                                            |
| Arriving guests | `https://quiz.example.com/seat`       | Search for a name to find a table and chair.                                                                                                        |

1. To import a demo quiz, select the exported `quiz.json` and choose **Preview questions**. Check the answers and add any clue photos again. **Save quiz** replaces all rounds. **Discard changes** cancels the preview.
2. Choose **Host controls → Game lobby → Open big screen window**. Move the new window onto the projector. Keep the host tab and saved quiz files private.
3. Turn off Wi-Fi on a phone and scan the QR code. Join with a test name. Check **Players** on the host page and select **Start game**. Rounds marked **Practice** do not count toward the final score.
4. After rehearsal, select **Reset to lobby → Reset everything**. This removes the test players and scores. Your saved questions stay in place.

If the host link starts with `127.0.0.1` or `localhost`, it only works on that computer. If the QR code opens the sample or a different wedding, check the website address with your helper before you save. Keep exported quiz files private. Anyone who opens the file can read the answers.

## Run the quiz at the wedding

- Before guests arrive, connect the projector as an **extended display**. Select **Open big screen window** and move only that window to the projector. The host screen shows the answers.
- Select **Welcome** for photos. When the emcee is ready, select **Game lobby**. Scan the QR code from a phone with Wi-Fi turned off to check the public link.
- Tell guests, "Scan the code, choose your language, and enter a name we can call out. The first round is just for practice."
- Check **Online** and choose **Start game**. With **Auto-run** on, the game advances through answers, scores, and prizes. Use **Pause** and **Resume** for speeches. With it off, follow **Next step** after each round.
- Take a photo of the final podium before resetting. **Reset to lobby** clears the scores. To show the slideshow again, use **Welcome**.

## For the person setting up the server

The live game needs a running Wedding Prep server with persistent storage and WebSocket support. A regular file upload can display the standalone quiz, but cannot collect live answers. If your web host only offers static pages, ask them about hosting a Docker Compose application on a separate subdomain.

### Choose the deployment method

Use the [published Docker image](DOCKER-HUB.md#use-the-published-image) to skip the build, or let Docker build from the ZIP as described below. Both methods use the same configuration and local folders.

### Set up one server

These steps assume a Linux server with [Docker Engine and the Compose plugin](https://docs.docker.com/engine/install/ubuntu/), a domain, and access to the server terminal. Use an empty installation folder. If another website already uses ports 80 and 443, see the shared-server section below.

1. Create a DNS **A** record for `quiz` pointing to the server's public IPv4 address. Allow incoming TCP ports 80 and 443. Only add an IPv6 record if the server accepts IPv6 traffic.
2. Upload the unmodified Wedding Prep ZIP with your host's file manager or SFTP. Extract it on the server. Open the folder containing `docker-compose.yml` in the server terminal.
3. Run `cp deploy/env.example .env` once. Open the new file with `nano .env`. Replace the example hostname in both places. Enter a unique host password of at least 12 characters and a four-digit room code. Leave the Google fields blank for the built-in map option.

```dotenv
SITE_ADDRESS=quiz.example.com
PUBLIC_URL=https://quiz.example.com
ADMIN_PASSWORD=
ROOM_CODE=4827
GOOGLE_MAPS_API_KEY=
GOOGLE_MAP_ID=
```

**Google Maps is optional.** The GitHub Pages demo and the default Docker setup use OpenStreetMap. If you enable Google Maps on a live site, the browser receives the key through `/api/config`. Use a dedicated browser key, [restrict it to your website and the APIs you use](https://developers.google.com/maps/api-security-best-practices), and keep your `.env` out of Git and shared ZIPs.

4. Fill in the empty password before saving. In nano press **Ctrl+O**, **Enter**, then **Ctrl+X**. Keep `.env` private. The room code appears on the projector and does not protect the host account.
5. Run the following commands on the server. Caddy handles HTTPS. The local launcher is for your laptop only.

```sh
docker compose up -d --build
docker compose ps
```

6. Wait for **app** to become healthy and **caddy** to be running. Open `https://quiz.example.com/admin` and log in. Replace the example domain throughout this guide.

### Transfer an existing server or laptop installation

Skip this section for a demo export or a previously saved playable HTML quiz. Use the import button in the editor. These transfer steps cover live game files, including uploaded photos, slideshows and seating data.

To move an existing rehearsal to a **fresh** server, stop both copies first. Back up any existing server files. Use SFTP to copy these items from the laptop into the same paths on the server. Keep the server's `.env` file.

| Copy from the laptop                          | What it contains                                      |
| --------------------------------------------- | ----------------------------------------------------- |
| `content/quiz.json` and `content/media/`      | Saved questions and uploaded clues                    |
| `content/event.json` and `content/slideshow/` | Optional welcome text and photo albums                |
| `data/presentation/`                          | Saved slideshow, wedding details and processed photos |
| `data/seating.json`                           | Seating plan with table layouts and guest names       |

Do not bring the game snapshot or player sessions from a rehearsal. Start the server with `docker compose up -d`. On the host page, check **Quiz** and **Seating** before guests arrive. A saved game can take precedence over a manually replaced quiz. For later changes, use **Quiz** in the live editor.

## Change the host password

Choose a private password of 12 to 200 characters. **Upgrading an existing installation?** Change any shorter password before updating. The live app will refuse to start with it. Restarting disconnects guests and signs hosts out, so do this before guests join.

- **Render** — Open the service’s **Environment** settings. Change `ADMIN_PASSWORD`, save and redeploy.
- **Docker server** — Edit the existing `ADMIN_PASSWORD=` line in the server’s `.env` file. Save, then run `docker compose up -d app` in the same folder. If you use the [published image](DOCKER-HUB.md#use-the-published-image), rerun its `up` command with both Compose files instead. A simple container restart keeps the old environment.

Open `/admin` in a private browser window and check the new password. If the app does not start, check the service logs or run `docker compose logs --tail=20 app`. If you use a helper, ask them to update the password in the hosting account.

## Test the links before you send them

| Browser              | Open                              | Check                                                     |
| -------------------- | --------------------------------- | --------------------------------------------------------- |
| Host laptop          | `https://quiz.example.com/admin`  | **Connected** appears after login. Choose **Game lobby**. |
| Projector            | `https://quiz.example.com/screen` | The QR code points to your public domain.                 |
| Phone with Wi-Fi off | `https://quiz.example.com/play`   | Join, answer the first question, and check the projector. |

The guest link is public. Treat slides and clues shown during the game as public to people with the link. The seat search at `/seat` has no PIN. Ask the couple before loading real guest data. Take a backup of `content/`, `data/`, and `.env` with the app stopped.

If a link fails, run `docker compose logs --tail=60 app caddy` on the server. Check DNS and both ports for HTTPS issues. If the QR link is wrong, correct `PUBLIC_URL` in `.env` and run `docker compose up -d` again.

## Share a server with Wedding Invite

Only one web server can listen on ports 80 and 443 on the same address. Use separate servers for the two default HTTPS setups, or ask the person who operates your existing reverse proxy to route each hostname to its own app. The quiz needs WebSocket support. The invitation needs large upload support.

On a shared host, keep the production `.env` above and run `docker compose -f docker-compose.yml -f deploy/proxy.yaml up -d --build app`. Point the existing proxy's quiz hostname to `127.0.0.1:3090`. Run Wedding Invite without its HTTPS profile on `127.0.0.1:3080`. Route the invitation hostname there. Keep both app ports private. Do not run the laptop launchers on this server.

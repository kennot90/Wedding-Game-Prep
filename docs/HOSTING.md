# Put the quiz online

[Play a practice game first](../README.md)

For a wedding where guests use their own mobile data, run Wedding Prep on a server that stays online. The laptop and phones open the same website. Closing the laptop no longer stops the server.

**Who does what?** You can write questions, upload photos, and run the quiz from a browser. If someone else manages the website, send them the handoff below. They only need to set up hosting once.

> Please run the Wedding Prep ZIP on a Docker server with HTTPS at a hostname such as `quiz.example.com`. Set a private host password, a four-digit room code, and the matching public URL. Keep the content and data folders backed up. Send me the host login privately, plus the projector and player links. Test a phone on mobile data.

## For the couple and emcee

Before sharing the QR code, [choose your quiz languages](../README.md#choose-your-languages) and save. Check the projector and join from a phone in each language you plan to offer.

Ask your helper for the game website address and your private host password. The addresses below all use the same site. Replace `quiz.example.com` with the hostname your helper sends you.

| Who needs it | Address                               | What to do                                                                                                                                          |
| ------------ | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Couple       | `https://quiz.example.com/admin#quiz` | Sign in and edit the questions here, or rehearse in the [demo](https://kennot90.github.io/Wedding-Game-Prep/#quiz) and choose **Export questions**. |
| Emcee        | `https://quiz.example.com/admin`      | Sign in privately. If the couple sent you a file, use **Quiz → Import browser quiz** while the game is in the lobby.                                |
| Projector    | `https://quiz.example.com/screen`     | Show the QR code, questions and scores.                                                                                                             |
| Guests       | `https://quiz.example.com/play`       | Scan the lobby code, choose a language and enter a name.                                                                                            |

1. To import a demo quiz, select the exported `quiz.json` and choose **Preview questions**. Check the answers and add any clue photos again. **Save quiz** replaces all rounds. **Discard changes** cancels the preview.
2. Choose **Host controls → Game lobby → Open big screen window**. Move the new window onto the projector. Keep the host tab and saved quiz files private.
3. Turn off Wi-Fi on a phone and scan the QR code. Join with a test name. Check **Players** on the host page and select **Start game**. Rounds marked **Practice** do not count toward the final score.
4. After rehearsal, select **Reset to lobby → Reset everything**. This removes the test players and scores. Your saved questions stay in place.

If the host link starts with `127.0.0.1` or `localhost`, it only works on that computer. If the QR code opens the sample or a different wedding, check the website address with your helper before you save. Keep exported quiz files private. Anyone who opens the file can read the answers.

## For the person setting up the server

The live game needs a running Wedding Prep server with persistent storage and WebSocket support. A regular file upload can display the standalone quiz, but cannot collect live answers. If your web host only offers static pages, ask them about hosting a Docker Compose application on a separate subdomain.

### Choose the deployment method

For a first installation, transfer the clean ZIP and let Docker build it on the server. This skips Docker Hub. [Publishing a reusable image](DOCKER-HUB.md) is optional. A registry stores software. It does not run the quiz or copy your wedding data.

### Set up one server

These steps assume a Linux server with [Docker Engine and the Compose plugin](https://docs.docker.com/engine/install/ubuntu/), a domain, and access to the server terminal. Use an empty installation folder. If another website already uses ports 80 and 443, see the shared-server section below.

1. Create a DNS **A** record for `quiz` pointing to the server's public IPv4 address. Allow incoming TCP ports 80 and 443. Only add an IPv6 record if the server accepts IPv6 traffic.
2. Upload the unmodified Wedding Prep ZIP with your host's file manager or SFTP. Extract it on the server. Open the folder containing `docker-compose.yml` in the server terminal.
3. Run `cp deploy/env.example .env` once. Open the new file with `nano .env`. Replace the example hostname in both places. Enter a unique long password and a four-digit room code. Leave the Google fields blank for the built-in map option.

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

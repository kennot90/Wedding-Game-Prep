# Use Google Maps for the quiz

[Wedding Prep](../README.md) · [Write a map question](PLAY.md#add-a-photo-and-map-question)

**You can skip this.** Wedding Prep uses OpenStreetMap without a key. The GitHub Pages demo and standalone HTML always use OpenStreetMap. Both map services need an internet connection.

On your own installation, set `GOOGLE_MAPS_API_KEY` where you host the game. The host editor has no key field. Set it once for the editor, guest phones and projector.

## Prepare a browser key

1. In [Google Cloud](https://developers.google.com/maps/documentation/javascript/get-api-key), choose a project and enable billing. Check your costs and quotas before the wedding.
2. Enable **Maps JavaScript API** for maps and [**Places API (New)**](https://developers.google.com/maps/documentation/javascript/places-migration-overview) for place search.
3. Create a dedicated API key. [Restrict it](https://developers.google.com/maps/api-security-best-practices) to **Websites** and add your actual game address, for example `https://quiz.example.com/*`. Under **API restrictions**, allow only the two APIs above.
4. For your live site, [create a JavaScript map ID](https://developers.google.com/maps/documentation/javascript/advanced-markers/start) for the map pins. For a rehearsal you can leave the ID empty to use Google's test map ID.

**Browsers receive this key** through `/api/config`. Website and API restrictions protect its use. Keep the key out of Git, screenshots, public ZIP files and the demo HTML.

## Put the key in the right place

Choose one setup. Apply changes before guests join because restarting the app interrupts the game.

### Render

1. Open the **wedding-prep** service in the Render dashboard. Select **Environment**.
2. [Add an environment variable](https://render.com/docs/configure-environment-variables) named `GOOGLE_MAPS_API_KEY`. Paste the key in the value field.
3. Add `GOOGLE_MAP_ID` separately with your map ID. Select **Save and deploy** and wait for **Live**.

### Docker

Edit the file for your setup. Keep its other settings. If a line already exists, replace only the value after `=`. Use a plain-text editor and save without a `.txt` extension.

```dotenv
GOOGLE_MAPS_API_KEY=
GOOGLE_MAP_ID=
```

| Setup                  | File to edit                          | Apply the change                                                                         |
| ---------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------- |
| Docker on a server     | `.env` beside `docker-compose.yml`    | Run `docker compose up -d app` in that folder.                                           |
| Published Docker image | The same server `.env`                | Run `docker compose -f docker-compose.yml -f deploy/registry.yaml up -d --no-build app`. |
| Laptop launcher        | `.env` beside `compose.local.yaml`    | Reopen **Start on Mac.command** or **Start on Windows.cmd**.                             |
| Private Wi-Fi          | `wifi.env` beside `compose.wifi.yaml` | Repeat [the Wi-Fi launch command](PHONE-REHEARSAL.md#switch-the-game-to-wi-fi).          |

For rehearsals, use a separate test key restricted to the actual laptop address, such as `http://127.0.0.1:3090/*`. On private Wi-Fi, use the laptop's network address instead. Keep using OpenStreetMap if Google rejects that address.

## Check the map

Reload **Host → Quiz**. Edit a map round, search for a place and select a result. Check for Google branding and a pin. Try the round on a phone and check the answer on the projector.

If OpenStreetMap appears, check that you restarted the right service, allowed its exact address and enabled both APIs. To switch back to OpenStreetMap, remove the two Google settings and repeat the same launch or deploy step.

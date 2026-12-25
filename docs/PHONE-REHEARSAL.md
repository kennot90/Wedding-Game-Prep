# Join a rehearsal from a phone

[Back to the game guide](../README.md)

Use your own trusted Wi-Fi for a practice game with fictional names. The phone and laptop must be on the same network. This mode uses unencrypted HTTP and exposes the game to that network. Use a temporary password and sample photos. For a venue or guests on mobile data, use [the HTTPS guide](HOSTING.md).

OpenStreetMap works without a key. See [Google Maps setup](MAPS.md) to use a separate rehearsal key.

## Find the laptop address

- **Mac** — Open **System Settings**, choose **Wi-Fi**, then **Details** beside the connected network. Look for **IP address** under **TCP/IP**.
- **Windows** — Open **Settings**, **Network & internet**, then **Wi-Fi**. Select your connected network. Look for **IPv4 address**.

The address looks like `192.168.1.64`. Use the actual number from your laptop. It can change on another network.

## Switch the game to Wi-Fi

1. In the game folder, make a copy of `wifi.example` named `wifi.env`. Open it in a plain-text editor. Make sure the filename does not end in `.txt`.
2. After `LAN_IP=`, enter the laptop address. After `HOST_PASSWORD=`, enter a new temporary password with at least 12 characters. To change it later, edit this line and repeat step 3 before guests join. Save the file. Keep it private.
3. Open a terminal in the folder containing `compose.wifi.yaml`. Run the command below. It restarts the same local app with the new network settings. Saved questions remain in the folder.

```sh
docker compose --env-file wifi.env -f compose.wifi.yaml up -d --build --wait app
```

4. On the laptop, open `http://192.168.1.64:3090/admin` and `http://192.168.1.64:3090/screen`. Replace the example address in both links. Log in with the temporary password.
5. Select **Game lobby**. On the phone, scan the projector QR code. The link should begin with your laptop address. You can also type `http://192.168.1.64:3090/play` with your own address.
6. Join as Alex. Check that Alex appears under **Players**. Start the game and answer the practice question.

If the phone cannot connect, check that both devices use the same private network. Some guest networks block communication between devices. Check the laptop firewall's private-network permission for Docker. Keep the firewall on.

## End the rehearsal

Record any scores you need before selecting **Reset to lobby**. Close the Wi-Fi listener with the following command.

```sh
docker compose --env-file wifi.env -f compose.wifi.yaml down
```

For the next laptop-only practice, use the normal launcher. The address returns to `127.0.0.1:3090` and the launcher uses your laptop’s `ADMIN_PASSWORD` from `.env` or the sample password `wedding`.

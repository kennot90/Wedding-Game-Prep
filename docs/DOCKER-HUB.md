# Run Wedding Prep from a Docker image

[Back to the main guide](../README.md) · [Host without a terminal](HOSTING.md#host-my-wedding-on-render)

## Use the published image

The [public GitHub package](https://github.com/kennot90/Wedding-Game-Prep/pkgs/container/wedding-game-prep) supports Linux AMD64 and ARM64. No registry login is required. The image contains the app and sample illustrations. Your saved wedding stays in your own folders.

1. Follow [Set up one server](HOSTING.md#set-up-one-server) through the HTTPS hostname and `.env` steps. Set a private `ADMIN_PASSWORD` of at least 12 characters in `.env` before starting. [Password changes](HOSTING.md#change-the-host-password) require recreating the app container. Keep the extracted folder for Compose, Caddy and the sample content.
2. Add this line to the server’s `.env` file.

```dotenv
WEDDING_IMAGE=ghcr.io/kennot90/wedding-game-prep:latest
```

3. From the project folder, pull and run the image. This example assumes the server has ports 80 and 443 available.

```sh
docker compose -f docker-compose.yml -f deploy/registry.yaml pull app
docker compose -f docker-compose.yml -f deploy/registry.yaml up -d --no-build
docker compose -f docker-compose.yml -f deploy/registry.yaml ps
```

4. Open `/admin`, select **Game lobby** and [test from a phone](HOSTING.md#test-the-links-before-you-send-them). Keep `content/`, `data/` and `.env` private and backed up.

**Updates.** GitHub Actions builds both platforms on pushes to `main`. It checks startup, the guest address, sample albums and storage across container replacement before publishing the combined image. A new release does not restart your server. To keep the exact version you rehearsed with, replace `latest` in `.env` with `sha-` followed by the full Git commit ID from the [package tags](https://github.com/kennot90/Wedding-Game-Prep/pkgs/container/wedding-game-prep/versions). Reuse the commands above when you choose to update.

## Optional private Docker Hub copy

Only follow the remaining steps if you need to publish your own build.

## Build on your laptop

1. Create a **private** Docker Hub repository called `wedding-prep`. Use a fresh copy of the source ZIP. Keep private files out of the build, including the guest list, backups, keys, personal photos, and `.env`.
2. Open a terminal next to `Dockerfile`. Replace `YOUR_USERNAME` with your Docker Hub username. Change `linux/amd64` to `linux/arm64` if the server uses an ARM processor. Use a new tag for each release.

```sh
docker login
docker buildx build --platform linux/amd64 -t YOUR_USERNAME/wedding-prep:v1 --push .
```

3. Confirm that the `v1` tag appears in your private repository. See [Docker's image publishing guide](https://docs.docker.com/get-started/docker-concepts/building-images/build-tag-and-publish-an-image/) for account and tag details.

## Pull on your server

Follow [the hosting guide](HOSTING.md) through the hostname and `.env` steps. Keep the extracted project folder on the server for Compose, the sample content, and the Caddy configuration. Add a line to the server's `.env` using the same username and tag.

```dotenv
WEDDING_IMAGE=YOUR_USERNAME/wedding-prep:v1
```

Run these commands in the project folder on the server. This example assumes the app has its own HTTPS ports. Sign in with an account that can read the image.

```sh
docker login
docker compose -f docker-compose.yml -f deploy/registry.yaml pull app
docker compose -f docker-compose.yml -f deploy/registry.yaml up -d --no-build
docker compose -f docker-compose.yml -f deploy/registry.yaml ps
```

Visit the public host page, select **Game lobby**, and test the QR code. Your saved questions and seating plan must be transferred separately. Keep using the same Compose files for updates. Back up the data before changing the image tag.

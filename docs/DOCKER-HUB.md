# Publish an optional Docker image

[Back to the main guide](../README.md)

Most couples can skip this step. Choose it if your server operator wants to pull a prebuilt image. Docker Hub stores the app. Guests still need a server with a working HTTPS address.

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

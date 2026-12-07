# Production deployment with Docker Compose

This deployment runs Flask through Gunicorn, keeps the adventure JSON in the host's `data` directory, and publishes the app only on the server's loopback interface. Put an HTTPS reverse proxy in front of it for public access.

## 1. Prepare the server

Use a Linux server with Docker Engine and the Docker Compose plugin installed. Copy the project files to a directory on the server, including `Dockerfile`, `compose.yaml`, `requirements.txt`, and the `data` folder.

Make the data directory writable by the non-root user inside the container:

```bash
sudo chown -R 10001:10001 data
```

The `data/adventure.json` file is persisted on the host, so rebuilding or replacing the container does not erase the authored story. Back it up regularly.

## 2. Build and start the container

From the project directory:

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f ethical-debt
```

The app is available on the server itself at `http://127.0.0.1:8000`. Port 8000 is not published to other computers.

## 3. Put HTTPS in front of it

Point a DNS name at the server, allow inbound HTTPS through the firewall, and configure the server's existing Nginx, Caddy, Traefik, or other reverse proxy to forward requests to `http://127.0.0.1:8000`. The proxy should handle the public TLS certificate. Do not open port 8000 directly to the internet.

If the reverse proxy runs in another Docker container, connect it and this service to a shared Docker network and proxy to `ethical-debt:8000` instead of `127.0.0.1:8000`.

## 4. Restrict the editor

The admin page has no login, and `PUT /api/adventure` can change the story. Before making the site public, restrict `/admin` and `PUT /api/adventure` at the reverse proxy to your trusted IP range or VPN. Keep `/`, `/play`, and `GET /api/adventure` available to players. If you do not restrict those admin routes, anyone who can reach the site can edit its adventure.

## 5. Updating the app

Back up `data/adventure.json`, copy the updated project files to the server, then rebuild and restart:

```bash
docker compose up -d --build
```

To see the running logs:

```bash
docker compose logs -f ethical-debt
```

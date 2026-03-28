# Mini Games Hub

A collection of browser-based mini games served via Docker. Each game runs in its own container behind an nginx reverse proxy.

## Games

| Game             | URL                      |
| ---------------- | ------------------------ |
| 🐍 Snake         | `/games/snake/`        |
| ❌⭕ Tic-Tac-Toe | `/games/tic-tac-toe/`  |
| 💣 Minesweeper   | `/games/minesweeper/`  |
| 🃏 Memory Cards  | `/games/memory-cards/` |
| 🔢 2048          | `/games/2048/`         |
| 🧱 Breakout      | `/games/breakout/`     |
| 🟦 Tetris        | `/games/tetris/`       |

## Requirements

- [Docker](https://docs.docker.com/get-docker/) with the Compose plugin

## Running locally

```bash
docker compose up -d
```

The hub is available at **http://localhost:8080**.

---

## Deploying with a domain and HTTPS

### 1. Start the Docker stack

```bash
docker compose up -d
```

The containers listen internally on port **8080**.

### 2. Set the server_name in the Docker nginx config

In `nginx/default.conf.template`, change:

```nginx
server_name localhost;
```

to:

```nginx
server_name yourdomain.com;
```

Then restart the nginx container:

```bash
docker compose up -d nginx
```

### 3. Install the host nginx and Certbot

```bash
sudo apt install nginx certbot python3-certbot-nginx
```

### 4. Create the host nginx site config

Create `/etc/nginx/sites-available/minigames`:

```nginx
server {
    listen 80;
    server_name yourdomain.com;

    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name yourdomain.com;

    ssl_certificate     /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    include             /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam         /etc/letsencrypt/ssl-dhparams.pem;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    location / {
        proxy_pass         http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}
```

Enable it:

```bash
sudo ln -s /etc/nginx/sites-available/minigames /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 5. Get the TLS certificate

```bash
sudo certbot --nginx -d yourdomain.com
```

Certbot will automatically edit the host nginx config and set up auto-renewal.

The hub is now live at **https://yourdomain.com**.

---

## Deploying at a subpath

To serve the app at `yourdomain.com/myapp` instead of `yourdomain.com/`:

### 1. Set BASE_PATH in docker-compose.yml

```yaml
services:
  nginx:
    environment:
      BASE_PATH: "/myapp"
```

Restart nginx:

```bash
docker compose up -d nginx
```

### 2. Update the host nginx location block

In `/etc/nginx/sites-available/minigames`, change the `location` block:

```nginx
location /myapp/ {
    proxy_pass         http://127.0.0.1:8080/myapp/;
    proxy_http_version 1.1;
    proxy_set_header   Host              $host;
    proxy_set_header   X-Real-IP         $remote_addr;
    proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header   X-Forwarded-Proto $scheme;
}
```

Reload host nginx:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

The hub is now at **https://yourdomain.com/myapp/**.

> **Note:** `BASE_PATH` must start with `/` and have no trailing slash, e.g. `/myapp` not `myapp/`.
> Leave it as `""` (empty string, the default) for root deployment.

---

## Auto-start on boot

Containers are configured with `restart: unless-stopped` and will restart automatically after a reboot as long as the Docker daemon starts on boot.

Enable Docker on boot (one-time):

```bash
sudo systemctl enable docker
```

---

## Project structure

```
.
├── docker-compose.yml
├── nginx/
│   └── default.conf.template   # Docker nginx reverse proxy config (BASE_PATH template)
├── host-nginx.conf              # Example host nginx config for TLS termination
├── hub/                         # Landing page
│   ├── Dockerfile
│   ├── index.html
│   ├── css/style.css
│   └── js/main.js
└── games/
    ├── snake/
    ├── tic-tac-toe/
    ├── minesweeper/
    ├── memory-cards/
    ├── 2048/
    ├── breakout/
    └── tetris/
```

Each game directory contains a `Dockerfile`, `index.html`, `style.css`, and `game.js`.

---

## Rebuilding after changes

```bash
# Rebuild all containers (no cache)
docker compose down
docker compose build --no-cache
docker compose up -d

# Rebuild a single game
docker compose build snake
docker compose up -d snake
```

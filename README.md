# Mini Games Hub

A self-hosted collection of browser-based mini games, containerised with Docker and served through a hardened Nginx reverse proxy. Each game runs in an isolated container; the hub landing page lets players pick a game without any page reload or external dependency at runtime.

---

## Table of Contents

- [Games](#games)
- [Hub Features](#hub-features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Security](#security)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Production Deployment](#production-deployment)
- [Development](#development)

---

## Games

| Game | Description |
|---|---|
| **Snake** | Classic snake with combos, bombs and power-ups, plus missions, coins and a shop for perks, skins and tail trails |
| **Tic-Tac-Toe** | Two-player X vs O on a 3×3 grid |
| **Minesweeper** | Uncover tiles without triggering a mine |
| **Memory Cards** | Flip cards and find matching pairs |
| **2048** | Slide and merge numbered tiles to reach 2048 |
| **Breakout** | Smash bricks with a bouncing donut: power-ups, tough and bomb bricks, missions, coins and a shop |
| **Tetris** | Arrange falling tetrominoes to clear lines: hold, next queue, T-spins, combos, missions, coins and a shop |
| **Debris Drift** | Pilot a tiny ship in a wrap-around arena and blast space junk that splits apart |
| **Sky Stacker** | Drop swinging blocks to build the tallest tower; overhangs get sliced off |
| **Orbit Hop** | One-tap arcade: hop between spinning planets, grab stardust, outrun the rising void |
| **Dots & Boxes** | Draw lines between dots and claim boxes — vs a friend or the CPU |
| **Flow Works** | Rotate pipe tiles to route water from the pump to every drain before the valve opens |
| **Solitaire** | Klondike patience: build each suit from Ace to King (draw 1 or draw 3) |
| **Sudoku** | Fill the 9×9 grid: generated puzzles in three difficulties, with notes, hints and undo |
| **Pixel Logic** | Use row and column number clues to paint a hidden pixel picture (nonograms, 5×5 to 15×15) |
| **Jet Courier** | Hold to fire a jetpack and fly a courier across the city, dodging storm rods, drones and rockets |
| **Shamble Town** | Top-down zombie wave shooter: twin-stick aim, pick upgrades and new goo weapons between waves |
| **Daily Weave** | A fresh date-seeded logic puzzle every day (one answer, no guessing): paint beads so no three match, every row and column is balanced and no two lines repeat. Streaks, stats, a spoiler-free shareable result and the last six days for practice |
| **Tidepool Tumble** | Match-3 with reef creatures: Riptide, Urchin and Whirlpool specials, sand-clearing Voyage levels, a 60-second Tide Rush and a relaxed mode |
| **Pest Patrol** | Tower defense: build and upgrade garden towers along three winding paths and stop the bugs reaching the Prize Pumpkin |
| **Duel Party** | Two-player party game on one device (split keyboard or two touch halves): Tug Rope, Splash Draw, Bumper Floe, Blind Clock and Hurdle Dash, first to 3, 5 or 7 |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Game engine | [Phaser 3.90](https://phaser.io/) |
| Bundler | [esbuild 0.25](https://esbuild.github.io/) — targets ES2019, IIFE output, minified |
| Runtime language | Vanilla JavaScript (ES modules at build time) |
| Container runtime | Docker (multi-stage builds) |
| Orchestration | Docker Compose |
| Web server | Nginx Alpine (per-container + reverse proxy) |
| Fonts | Google Fonts (Bangers, Inter) — loaded at hub level only |

Games that use Phaser (Snake, 2048, Breakout, Tetris, Minesweeper, Memory Cards, Debris Drift, Sky Stacker, Orbit Hop, Dots & Boxes, Flow Works, Solitaire, Sudoku, Pixel Logic, Shamble Town, Tidepool Tumble, Daily Weave, Pest Patrol, Duel Party) go through a Node 20 build stage: `npm ci` → `esbuild` bundle → static `dist/` artefact copied into a clean Nginx image. Tic-Tac-Toe ships as plain static files with no build step.

---

## Architecture

```
Browser
   │
   ▼
Host Nginx  (TLS termination, HSTS, port 443)
   │  proxy_pass → 127.0.0.1:3007
   ▼
┌─────────────────────────────────────────────────┐
│  Docker network: frontend (bridge)              │
│                                                 │
│  ┌──────────────┐   /mini-games/         ──►   │
│  │   nginx      │   /mini-games/games/*  ──►   │
│  │ (rev. proxy) │                              │
│  └──────┬───────┘                              │
│         │                                       │
│    ┌────┴──────────────────────────────────┐    │
│    │                                       │    │
│  hub   snake  tic-tac-toe  minesweeper     │    │
│        memory-cards  game-2048  breakout   │    │
│        tetris  debris-drift  sky-stacker  │    │
│        orbit-hop  sudoku  pixel-logic      │    │
│        dots-boxes  flow-works  solitaire   │    │
│        jet-courier  shamble-town           │    │
│        daily-weave                         │    │
│        tidepool-tumble  pest-patrol        │    │
│        duel-party                          │    │
│    └───────────────────────────────────────┘    │
└─────────────────────────────────────────────────┘
```

- The **reverse proxy** container handles all inbound traffic. It strips prefix paths and forwards requests to the correct upstream using Docker's internal DNS (`127.0.0.11`).
- The **hub** container serves only the landing page and its static assets (HTML, CSS, JS).
- Each **game container** is a self-contained Nginx instance serving only that game's built static files — no cross-container file sharing.
- All containers are on an internal Docker bridge network; only the reverse proxy exposes a port to the host (`127.0.0.1:3007`).

---

## Security

The stack is built with a defence-in-depth approach:

**Container hardening**
- `read_only: true` filesystem on all containers
- `no-new-privileges: true` security option on all containers
- Every Nginx process (master and workers) runs as the non-root `nginx` user (uid 101) and listens on unprivileged port `8080` inside the container
- `cap_drop: ALL`: no Linux capabilities are granted to any container
- `tmpfs` mounts for the writable paths Nginx requires (`/var/cache/nginx`, `/var/run`, `/tmp`), owned by uid 101 with mode `0700`
- Served static files and Nginx config are owned by `root`; static files are `0444` and directories `0555`, so the Nginx user can read but never modify them
- Image builds run `npm ci` as the unprivileged `node` user, so package install scripts never run as root
- No git-tracked file has the executable bit set
- Default Nginx config removed to prevent information disclosure via the default page

**Resource limits**
- Reverse proxy: 0.25 CPU / 64 MB RAM
- Each game: 0.50 CPU / 128 MB RAM

**HTTP security headers** (set at the edge, stripped from upstreams)
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy` — camera, microphone, geolocation, payment all disabled
- `Content-Security-Policy` — strict `default-src 'self'`; external resources limited to Google Fonts
- `Strict-Transport-Security` — HSTS with `includeSubDomains` (set at host Nginx level)

**Rate limiting** (reverse proxy)
- General endpoints: 10 req/s per IP, burst 20
- Asset endpoints: 30 req/s per IP, burst 50

**HTTP method restrictions**
- Only `GET` and `HEAD` are permitted; all others return `405`
- `client_max_body_size: 1k`

**Attack surface reduction**
- Dot-files (`/.*`) blocked with `deny all`
- Server-side script extensions (`.php`, `.asp`, `.jsp`, `.cgi`) return `404`
- Nginx version hidden via `server_tokens off`
- All image digests are pinned (`@sha256:…`) to prevent supply-chain drift

---

## Hub Features

The landing page helps you get back to what you like, all stored on the player's own device (`localStorage`, no server, no accounts):

- **Search**: type to filter the cards by name, description or keywords (`puzzle`, `2 player`, `space` ...). Press `/` to jump to the box, `Enter` to open the first match.
- **Favorites**: the star on every card pins a game. The **Favorites** button filters the grid to starred games, and they also appear as quick-play chips above it.
- **Recently played**: the last games you opened show up as chips at the top.
- **High scores**: the **Scores** button opens a board with your best result per game, and each card shows a small trophy badge with its best score.

A new game appears in all of this automatically: the hub reads its card from `hub/index.html` (it only needs the usual `<a class="game-card" href="games/<slug>/">` with `.card-emoji` and `.card-title`). Add `data-tags="puzzle logic ..."` to the card to give it extra search keywords.

### Reporting a best score from a game

The hub and all games share one origin, so a game can load the tiny shared helper straight from the hub (before its own bundle) and report with one guarded line:

```html
<script src="../../js/hub-scores.js"></script>
```

```js
// higher is better (default)
window.HubScores && HubScores.report('snake', score);

// lower is better, shown as m:ss; `variant` keeps one best per mode
window.HubScores && HubScores.report('sudoku', seconds, { lower: true, fmt: 'time', variant: 'hard', label: 'Hard' });

// other units: { unit: 'moves' }, { unit: 'solved' }, ...
```

`report` only keeps a result if it beats the stored one, so call it every time a run ends. Loading the script on a game page also marks that game as "recently played". Storage keys: `hub:scores`, `hub:favorites`, `hub:recent`. Games that already stored a best score under their own key (Snake, Debris Drift, Sky Stacker, Orbit Hop, Jet Courier, Shamble Town, Flow Works, Sudoku, Solitaire, Pixel Logic) are read by the hub directly, so they show up without calling `report`.

---

## Project Structure

```
mini_games-main/
├── docker-compose.yml          # Orchestrates all services
├── host-nginx.conf             # Host-level Nginx config (TLS, HSTS, proxy to Docker)
├── nginx/
│   └── default.conf.template   # Reverse proxy config (envsubst on BASE_PATH)
├── hub/                        # Landing page (no build step)
│   ├── Dockerfile
│   ├── index.html
│   ├── css/
│   │   ├── style.css
│   │   └── library.css         # Search bar, favorites, quick-play chips, high-score board
│   └── js/
│       ├── main.js             # Card interactions
│       ├── hub-scores.js       # Shared data layer: scores, favorites, recent (also loaded by games)
│       ├── library.js          # Search, favorites, recently played, high-score board UI
│       ├── hub-audio.js        # UI sound effects
│       ├── cursor.js           # Custom cursor
│       ├── scenes.js           # Background scene animations
│       ├── ambient.js          # Ambient audio
│       ├── splash.js           # Splash / intro screen
│       └── settings.js         # User preferences (volume, etc.)
└── games/
    ├── snake/
    │   ├── Dockerfile           # Node 20 build → Nginx Alpine
    │   ├── package.json         # phaser@3.90, esbuild@0.25
    │   ├── scripts/build.mjs    # esbuild bundle script
    │   ├── index.html
    │   ├── css/
    │   └── js/
    │       ├── game.js          # Phaser game entry point (bundled)
    │       ├── snake-meta.js    # Missions, perks, skins (built on arcade-meta.js)
    │       ├── arcade-meta.js   # Shared "Locker": coin bank, missions, ranks, shop UI
    │       ├── snake-ambient.js
    │       ├── snake-cursor.js
    │       └── snake-settings.js
    ├── 2048/                    # Same pattern: Phaser + esbuild
    ├── breakout/                # Same pattern: Phaser + esbuild
    ├── tetris/                  # Same pattern: Phaser + esbuild
    ├── sudoku/                  # Same pattern: Phaser + esbuild (puzzle generator in js/sudoku-engine.js)
    ├── minesweeper/             # Same pattern: Phaser + esbuild
    ├── memory-cards/            # Same pattern: Phaser + esbuild
    ├── debris-drift/            # Same pattern: Phaser + esbuild
    ├── sky-stacker/             # Same pattern: Phaser + esbuild
    ├── orbit-hop/               # Same pattern: Phaser + esbuild
    ├── flow-works/              # Same pattern: Phaser + esbuild
    ├── solitaire/               # Same pattern: Phaser + esbuild
    ├── dots-boxes/              # Same pattern: Phaser + esbuild (+ dots-logic.js, CPU AI)
    ├── pixel-logic/             # Same pattern: Phaser + esbuild (+ puzzle check at build)
    ├── jet-courier/             # Same pattern: Phaser + esbuild
    ├── shamble-town/            # Same pattern: Phaser + esbuild
    ├── daily-weave/             # Same pattern: Phaser + esbuild (date-seeded puzzle engine in js/weave-engine.js, checked at build)
    ├── tidepool-tumble/         # Same pattern; rules live in js/engine.js (checked at build time)
    ├── pest-patrol/             # Same pattern; rules live in js/pest-logic.js, balance bot in scripts/simulate.mjs
    ├── duel-party/              # Same pattern; one scene + five mini-duels in js/minis/, shared mascots/particles in js/common.js
    └── tic-tac-toe/             # Plain static files, no build step
```

---

## Prerequisites

- **Docker** ≥ 24
- **Docker Compose** ≥ 2.20 (the `docker compose` plugin, not `docker-compose`)

No Node.js is required on the host — the build runs inside Docker.

---

## Getting Started

```bash
# 1. Clone the repository
git clone <repo-url> mini_games
cd mini_games

# 2. Start all services (builds images on first run)
docker compose up -d

# 3. Open the hub
open http://localhost:3007/mini-games
```

To rebuild after code changes:

```bash
docker compose up -d --build
```

To stop and remove containers:

```bash
docker compose down
```

---

## Configuration

### Domain name (internal reverse proxy)

The internal Nginx reverse proxy config ([`nginx/default.conf.template`](nginx/default.conf.template)) contains a `server_name` directive that should match your actual domain:

```nginx
# nginx/default.conf.template — line 69
server_name yourdomain.com;
```

Replace `yourdomain.com` with your domain before deploying:

```bash
# Example: change to mygames.example.com
sed -i 's/yourdomain.com/mygames.example.com/' nginx/default.conf.template
```

Or edit the file directly. Then rebuild the reverse proxy container to pick up the change:

```bash
docker compose up -d --build nginx
```

> **Note:** For local development this value has no functional effect — Nginx only uses `server_name` for virtual-host matching, and on a single-domain setup any value works. It matters in production when multiple server blocks are present.

---

### Base path

The only runtime variable is `BASE_PATH`, set in `docker-compose.yml` under the `nginx` service:

```yaml
environment:
  BASE_PATH: "/mini-games"   # change to e.g. "/games" if needed
```

This value is substituted into `nginx/default.conf.template` at container start. The hub's internal links are relative, so they follow the prefix automatically.

| Value | Resulting URL |
|---|---|
| `/mini-games` (default) | `http://localhost:3007/mini-games/` |
| `/games` | `http://localhost:3007/games/` |
| `` (empty string) | `http://localhost:3007/` |

---

## Production Deployment

A reference host-level Nginx configuration is provided at [`host-nginx.conf`](host-nginx.conf). It handles:

- HTTP → HTTPS redirect
- TLS termination with Let's Encrypt certificates
- HTTP/2
- HSTS (`max-age=31536000; includeSubDomains`)
- Proxying to the Docker stack on `127.0.0.1:3007`

**Steps:**

1. Obtain a TLS certificate (e.g. via Certbot):
   ```bash
   certbot --nginx -d domain.com
   ```

2. Copy the reference config into your Nginx sites directory and update `domain.com` to your actual domain:
   ```bash
   cp host-nginx.conf /etc/nginx/sites-available/mini-games
   # edit domain.com references
   ln -s /etc/nginx/sites-available/mini-games /etc/nginx/sites-enabled/
   nginx -t && systemctl reload nginx
   ```

3. Start the Docker stack:
   ```bash
   docker compose up -d
   ```

4. Access the hub at `https://domain.com/mini-games/`.

---

## Development

Each game can be built independently outside Docker for faster iteration:

```bash
cd games/snake         # or any game with a build step
npm ci
npm run build          # outputs to dist/
```

The build script (`scripts/build.mjs`) uses esbuild to:
- Bundle `js/game.js` (and Phaser) into a single IIFE, minified, targeting ES2019
- Copy static assets (`index.html`, `css/`, non-bundled JS) into `dist/`

For games without a build step (Tic-Tac-Toe, hub), serve the directory directly with any static file server:

```bash
npx serve games/tic-tac-toe
```

### 3D character models (Shamble Town, Jet Courier)

The characters in **Shamble Town** (survivor, shamblers, runners, brutes, hazmat spitters, the boss) are rigged 3D models from [Sketchfab](https://sketchfab.com). They are pre-rendered offline into sprite atlases, so the game stays plain 2D Phaser and runs smoothly on phones. (**Jet Courier** no longer uses them: it has a hand-made 16-bit pixel-art look, drawn in code by `games/jet-courier/js/jet-scenery.js`, with the Press Start 2P font under the SIL Open Font License.)

- Shamble Town: every character in 16 facing directions from a 50° top-down camera, with walk/run and attack animation frames.

The atlases (`games/*/assets/models/*.webp`) and their frame metadata (`*.json`, bundled into `game.js`) are committed. To change a model, camera or animation, edit `tools/model-bake/models.json` / `tools/model-bake/jobs/*.json` and re-bake:

```bash
cd tools/model-bake
npm ci
SKETCHFAB_TOKEN=... node bake.cjs            # or: node bake.cjs st-boss jc-drone
```

`bake.cjs` downloads the GLBs into `tools/model-bake/.models/` (gitignored), renders them with three.js in headless Chromium (Playwright) and writes the atlases. Model credits (name, author, Sketchfab link) are in `tools/model-bake/models.json` and in each atlas's `.json`.

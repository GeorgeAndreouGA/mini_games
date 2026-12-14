# Mini Games Hub

A self-hosted collection of **21 browser games** with a hub landing page, containerised with Docker and served through a hardened Nginx reverse proxy. Every game runs in its own container. Everything a player does (scores, favorites, missions, coins, settings) stays on their own device in `localStorage`: no accounts, no tracking, no database.

Release notes: [GitHub Releases](https://github.com/GeorgeAndreouGA/mini_games/releases) (first release: [v1.0.0](https://github.com/GeorgeAndreouGA/mini_games/releases/tag/v1.0.0)).

---

## Table of Contents

- [Games](#games)
- [Hub Features](#hub-features)
- [Phones, Tablets and Accessibility](#phones-tablets-and-accessibility)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Security](#security)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Production Deployment](#production-deployment)
- [Development](#development)
- [Credits](#credits)
- [License](#license)

---

## Games

All games work with mouse or keyboard and on touch screens, and all of them have a settings gear (sound, motion, cursor, day/night theme).

### Arcade

| Game | What you do |
|---|---|
| **Snake** | Classic snake with combos, bombs and power-ups. Has the [arcade Locker](#arcade-upgrades-snake-breakout-and-tetris): missions, a coin bank and a shop for perks, skins and tail trails |
| **Breakout** | Smash bricks with a bouncing donut. Power-ups, tough and bomb bricks, level layouts, plus the arcade Locker |
| **Tetris** | Stack falling tetrominoes and clear lines. Hold, a next queue, T-spins, combos and perfect-clear bonuses, plus the arcade Locker |
| **Debris Drift** | Pilot a tiny ship in a wrap-around arena and blast space junk that splits apart |
| **Sky Stacker** | Drop swinging blocks to build the tallest tower; overhangs get sliced off |
| **Orbit Hop** | One-tap arcade: hop between spinning planets, grab stardust and outrun the rising void |
| **Jet Courier** | Hold to fire a jetpack and fly a courier across the city, dodging storm rods, drones and rockets. 16-bit pixel-art look, rides (scooter and flip belt), laser walls, lucky-spin tokens, missions and a Hangar for upgrades |
| **Shamble Town** | Top-down zombie wave shooter: twin-stick aim, pick upgrades and new goo weapons between waves. Characters are 3D models pre-rendered into sprites |
| **Pest Patrol** | Tower defense: build and upgrade four garden towers along three winding paths and stop six kinds of bug (with a boss every fifth wave) reaching the Prize Pumpkin. Survive to wave 20, then keep going in endless mode |

### Puzzle

| Game | What you do |
|---|---|
| **2048** | Slide and merge numbered tiles to reach 2048 |
| **Minesweeper** | Uncover tiles without triggering a mine |
| **Memory Cards** | Flip cards and find matching pairs |
| **Sudoku** | Fill the 9×9 grid: generated puzzles in three difficulties, with notes, hints and undo |
| **Pixel Logic** | Use row and column number clues to paint a hidden pixel picture (nonograms, 5×5 to 15×15) |
| **Flow Works** | Rotate pipe tiles to route water from the pump to every drain before the valve opens |
| **Solitaire** | Klondike patience: build each suit from Ace to King (draw 1 or draw 3) |
| **Daily Weave** | A fresh logic puzzle every day, the same for everyone, with one answer and no guessing: paint beads so no three in a row match, every row and column is balanced and no two lines repeat. Streaks, stats, a spoiler-free shareable result and the last six days for practice |
| **Tidepool Tumble** | Original match-3 with reef creatures. Riptide (four in a row), Urchin (L/T) and Whirlpool (five in a row) specials, endless sand-clearing Voyage levels with stars, a 60-second Tide Rush and a relaxed mode |

### Two players

| Game | What you do |
|---|---|
| **Tic-Tac-Toe** | X vs O on a 3×3 grid |
| **Dots & Boxes** | Draw lines between dots and claim boxes, against a friend or the CPU |
| **Duel Party** | Party game on one device (split keyboard or two touch halves): Tug Rope, Splash Draw, Bumper Floe, Blind Clock and Hurdle Dash, first to 3, 5 or 7 |

### Arcade upgrades: Snake, Breakout and Tetris

Snake, Breakout and Tetris share one reusable **Locker** (`js/arcade-meta.js` + `css/locker.css`, copied into each game because each game builds in its own image). It gives each game:

- **Missions** with stars and ranks, so there is always a next goal.
- A **coin bank** that fills as you play.
- A **shop** for perks and cosmetics, with live previews. Snake has perks, skins and tail trails. Breakout has perks, donut flavours and paddle styles. Tetris has perks, block styles and board themes.

Each game keeps its progress under its own `localStorage` key (`snake:meta`, `breakout:meta`, `tetris:meta`). Press `L` between runs to open the Locker. Jet Courier has the same idea built in (missions, coins and the Hangar).

---

## Hub Features

The landing page has a splash screen, animated card scenes and, on desktop, a day/night sky and a cartoon cursor. It also helps you get back to what you like. All of it is stored on the player's own device:

- **Search**: type to filter the cards by name, description or keywords (`puzzle`, `2 player`, `space` ...). Press `/` to jump to the box, `Enter` to open the first match.
- **Favorites**: the star on every card pins a game. The **Favorites** button filters the grid to starred games, and they also appear as quick-play chips above it.
- **Recently played**: the last games you opened show up as chips at the top.
- **High scores**: the **Scores** button opens a board with your best result per game, and each card shows a small trophy badge with its best score.
- **Settings gear**: sound, motion, cursor (cartoon or native) and theme (auto, day, night). Motion follows the OS "reduce motion" setting until you change it.

A new game appears in all of this automatically; see [Adding a new game](#adding-a-new-game).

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
// counting wins instead of a best: HubScores.add('tic-tac-toe', 1, { unit: 'wins' })
```

`report` only keeps a result if it beats the stored one, so call it every time a run ends. Loading the script on a game page also marks that game as "recently played". Storage keys: `hub:scores`, `hub:favorites`, `hub:recent`. Games that already stored a best score under their own key (Snake, Debris Drift, Sky Stacker, Orbit Hop, Jet Courier, Shamble Town, Flow Works, Sudoku, Solitaire, Pixel Logic, Dots & Boxes) are read by the hub directly (`legacyEntries()` in `hub/js/hub-scores.js`), so they show up without calling `report`.

---

## Phones, Tablets and Accessibility

- **Phone landscape layouts.** Every game has a layout for a phone held sideways, with a settings gear and on-screen controls that fit the screen, as well as layouts for portrait phones, tablets and desktop.
- **Landscape-only games.** Shamble Town, Jet Courier and Duel Party are made for a phone held sideways. In portrait a full-screen "turn your phone" card is shown (pure CSS, so it works before any script runs) and the game pauses. On Chrome for Android the first tap also goes fullscreen and locks the orientation to landscape; iOS cannot lock the screen, so there the card waits for the player to rotate. The logic lives in `js/landscape-guard.js` in each of those games.
- **Reduced motion.** The hub and the games follow the OS "reduce motion" setting by default, and every settings panel has a Motion toggle.
- **Keyboard and screen readers.** The hub's search box and score board are labelled and work from the keyboard. In every settings panel the toggles are labelled groups with pressed states, and a closed panel cannot be reached with Tab. Text that sits on the animated sky switches colour so it stays readable at night. A cross-game QA sweep (axe checks, real-pixel contrast, layouts at 12 screen sizes) fixed the problems it found; see the v1.0.0 release notes.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Game engine | [Phaser 3.90](https://phaser.io/) |
| Bundler | [esbuild 0.25](https://esbuild.github.io/): targets ES2019, IIFE output, minified |
| Runtime language | Vanilla JavaScript (ES modules at build time) |
| Container runtime | Docker (multi-stage builds, Node 20 Alpine build stage) |
| Orchestration | Docker Compose |
| Web server | Nginx Alpine (one per container, plus the reverse proxy) |
| Fonts | [Google Fonts](https://fonts.google.com/) (Bangers, Inter) on the hub and on every game except Jet Courier, which serves Press Start 2P itself. Fonts are the only external request at runtime and the pages fall back to system fonts without them |
| Sound and art | Generated in code (Web Audio and canvas). The only image files are the Shamble Town sprite atlases |

20 of the 21 games use Phaser and go through a Node 20 build stage: `npm ci` → `esbuild` bundle → static `dist/` artefact copied into a clean Nginx image. Tic-Tac-Toe ships as plain static files with no build step, and so does the hub.

---

## Architecture

```
Browser
   │
   ▼
Host Nginx  (TLS termination, HSTS, port 443)
   │  proxy_pass → 127.0.0.1:3007
   ▼
┌───────────────────────────────────────────────────────┐
│  Docker network: frontend (bridge)                    │
│                                                       │
│  nginx (reverse proxy)                                │
│    ├─ /mini-games/                 → hub              │
│    └─ /mini-games/games/<slug>/    → <slug> container │
│                                                       │
│  hub                                                  │
│  snake  breakout  tetris  debris-drift  sky-stacker   │
│  orbit-hop  jet-courier  shamble-town  pest-patrol    │
│  game-2048  minesweeper  memory-cards  sudoku         │
│  pixel-logic  flow-works  solitaire  daily-weave      │
│  tidepool-tumble  tic-tac-toe  dots-boxes  duel-party │
└───────────────────────────────────────────────────────┘
```

- The **reverse proxy** container handles all inbound traffic. It strips the prefix path and forwards each request to the right upstream using Docker's internal DNS (`127.0.0.11`).
- The **hub** container serves only the landing page and its static assets (HTML, CSS, JS). It also serves `js/hub-scores.js`, which the games load from the same origin.
- Each **game container** is a self-contained Nginx instance serving only that game's built static files. There is no cross-container file sharing.
- That makes 23 containers in total (proxy, hub and 21 games). Only the reverse proxy publishes a port to the host (`127.0.0.1:3007`).
- The Compose service for 2048 is called `game-2048`; its URL is still `/games/2048/`.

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
- Reverse proxy and hub: 0.25 CPU / 64 MB RAM each
- Each game: 0.50 CPU / 128 MB RAM

**HTTP security headers** (set at the edge, stripped from upstreams)
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`: camera, microphone, geolocation, payment and USB all disabled
- `Content-Security-Policy`: `default-src 'self'`, scripts only from the same origin, images from the same origin or `data:`, and the only external hosts allowed are Google Fonts (styles and fonts)
- `Strict-Transport-Security`: HSTS with `includeSubDomains` (set at host Nginx level)

**Rate limiting** (reverse proxy)
- General endpoints: 10 req/s per IP, burst 20
- Asset endpoints: 30 req/s per IP, burst 50

**HTTP method restrictions**
- Only `GET` and `HEAD` are permitted; all others return `405`
- `client_max_body_size: 1k`

**Attack surface reduction**
- Dot-files (`/.*`) blocked with `deny all`
- Server-side script extensions (`.php`, `.asp`, `.aspx`, `.jsp`, `.cgi`) return `404`
- Nginx version hidden via `server_tokens off`
- All image digests are pinned (`@sha256:…`) to prevent supply-chain drift

---

## Project Structure

```
mini_games/
├── docker-compose.yml          # Orchestrates the proxy, the hub and all 21 games
├── host-nginx.conf             # Host-level Nginx config (TLS, HSTS, proxy to Docker)
├── nginx/
│   └── default.conf.template   # Reverse proxy config (envsubst on BASE_PATH)
├── hub/                        # Landing page (no build step)
│   ├── Dockerfile
│   ├── index.html              # One <a class="game-card"> per game
│   ├── css/
│   │   ├── style.css
│   │   └── library.css         # Search bar, favorites, quick-play chips, high-score board
│   └── js/
│       ├── main.js             # Card interactions
│       ├── hub-scores.js       # Shared data layer: scores, favorites, recent (also loaded by games)
│       ├── library.js          # Search, favorites, recently played, high-score board UI
│       ├── hub-audio.js        # UI sound effects
│       ├── cursor.js           # Custom cursor
│       ├── scenes.js           # Card scene animations
│       ├── ambient.js          # Day/night sky and ambient audio
│       ├── splash.js           # Splash / intro screen
│       └── settings.js         # Settings gear (sound, motion, cursor, theme)
├── games/
│   └── <slug>/                 # One folder per game, see below
└── tools/
    └── model-bake/             # Offline tool that renders Sketchfab 3D models into sprite atlases
```

Every game under `games/` has the same shape (Tic-Tac-Toe has no `package.json` or `scripts/`, and its Dockerfile just copies the files):

```
games/snake/
├── Dockerfile           # Node 20 build → Nginx Alpine
├── package.json         # phaser@3.90, esbuild@0.25
├── scripts/build.mjs    # esbuild bundle script (also copies the static files into dist/)
├── index.html
├── css/
└── js/
    ├── game.js          # Phaser game entry point (bundled)
    ├── snake-ambient.js # Day/night sky
    ├── snake-cursor.js  # Custom cursor
    ├── snake-settings.js
    ├── snake-meta.js    # Missions, perks, skins (built on arcade-meta.js)
    └── arcade-meta.js   # Shared "Locker": coin bank, missions, ranks, shop UI
```

Most games also have a `<game>-sound.js` (Web Audio sound effects). Where a game keeps its rules or extra systems:

| Game | Notable files |
|---|---|
| Snake, Breakout, Tetris | `js/arcade-meta.js` + `css/locker.css` (shared Locker), `js/<game>-meta.js` (missions, perks, looks) |
| Jet Courier | `js/jet-meta.js` (missions, Hangar, slot spin), `js/jet-scenery.js` (pixel-art scenery), `js/landscape-guard.js`, `css/landscape.css`, `assets/fonts/` (Press Start 2P) |
| Shamble Town | `assets/models/*.webp` + `*.json` (baked sprite atlases), `js/landscape-guard.js` |
| Sudoku | `js/sudoku-engine.js` (puzzle generator and solver) |
| Pixel Logic | `js/pixel-puzzles.mjs`, `js/pixel-solver.mjs`; `scripts/check-puzzles.mjs` runs at build |
| Dots & Boxes | `js/dots-logic.js` (rules and CPU AI) |
| Daily Weave | `js/weave-engine.js` (date-seeded generator and solver); `scripts/check-puzzles.mjs` runs at build |
| Tidepool Tumble | `js/engine.js` (match-3 rules), `js/levels.js`; `scripts/check-engine.mjs` runs at build, `scripts/bot.mjs` is a level-tuning bot |
| Pest Patrol | `js/pest-logic.js` (waves, towers, bugs), `js/pest-art.js`; `scripts/simulate.mjs` is a balance bot |
| Duel Party | `js/scene.js`, `js/stage.js`, `js/common.js`, one file per duel in `js/minis/`, `js/landscape-guard.js` |

---

## Prerequisites

- **Docker** ≥ 24
- **Docker Compose** ≥ 2.20 (the `docker compose` plugin, not `docker-compose`)

No Node.js is required on the host: the build runs inside Docker.

---

## Getting Started

```bash
# 1. Clone the repository
git clone https://github.com/GeorgeAndreouGA/mini_games.git
cd mini_games

# 2. Build and start all services (the first build installs npm packages for 20 games, so give it a few minutes)
docker compose up -d --build

# 3. Open the hub
open http://localhost:3007/mini-games/
```

To rebuild after code changes (rebuild one game with `docker compose up -d --build snake`):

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
# nginx/default.conf.template, in the `server { ... }` block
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

> **Note:** For local development this value has no functional effect. Nginx only uses `server_name` for virtual-host matching, and on a single-domain setup any value works. It matters in production when multiple server blocks are present.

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

If you change `BASE_PATH`, also change the `location /mini-games` block in [`host-nginx.conf`](host-nginx.conf) so the host proxy forwards the same prefix.

---

## Production Deployment

A reference host-level Nginx configuration is provided at [`host-nginx.conf`](host-nginx.conf). It handles:

- HTTP → HTTPS redirect
- TLS termination with Let's Encrypt certificates
- HTTP/2
- The edge security headers, including the Content Security Policy and HSTS (`max-age=31536000; includeSubDomains`)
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

3. Build and start the Docker stack:
   ```bash
   docker compose up -d --build
   ```

4. Access the hub at `https://domain.com/mini-games/`.

To update a running deployment, pull the new code and run `docker compose up -d --build` again; only the images that changed are rebuilt.

---

## Development

Each game can be built independently outside Docker for faster iteration (Node 20 or newer):

```bash
cd games/snake         # or any game with a build step
npm ci
npm run build          # outputs to dist/
```

The build script (`scripts/build.mjs`) uses esbuild to:
- Bundle `js/game.js` (and Phaser) into a single IIFE, minified, targeting ES2019
- Copy static assets (`index.html`, `css/`, non-bundled JS) into `dist/`

Three games also check their content before bundling, so a rules bug fails the image build instead of shipping: Daily Weave and Pixel Logic (`npm run check` verifies every puzzle has exactly one answer reachable by logic) and Tidepool Tumble (`npm run check` runs the match-3 rules checks). Balance helpers that are not part of the build: `node scripts/simulate.mjs` in Pest Patrol (plays whole games with bots) and `node scripts/bot.mjs` in Tidepool Tumble (plays Voyage levels).

The same build also runs for a game on its own, but the hub and the games are meant to be served from one origin. To try a game as it runs in production, build it, copy `dist/` to `<site>/games/<slug>/`, copy `hub/js/hub-scores.js` to `<site>/js/`, and serve `<site>` with any static file server. For games without a build step (Tic-Tac-Toe, hub), serve the directory directly:

```bash
npx serve games/tic-tac-toe
```

### Adding a new game

1. Create `games/<slug>/` by copying a similar game (Dockerfile, `package.json`, `scripts/build.mjs`, `index.html`, `css/`, `js/`). Copy the settings, cursor and ambient scripts too so the gear, theme and reduced-motion behaviour match the other games.
2. Add a service to `docker-compose.yml` (copy an existing one: non-root user, `cap_drop: ALL`, read-only, tmpfs, resource limits) and list it under the `nginx` service's `depends_on`.
3. In `nginx/default.conf.template` add an `upstream` and a `location ${BASE_PATH}/games/<slug>/` block, copying an existing pair.
4. In `hub/index.html` add a card: `<a href="games/<slug>/" class="game-card" data-color="...">` with `.card-emoji`, `.card-title` and `.card-desc`. Optional `data-tags="puzzle logic ..."` adds search keywords. Each `data-color` has its own rules in `hub/css/style.css`, so add one there for a new colour. Search, favorites, recently played and the score board then pick the card up on their own.
5. Load `../../js/hub-scores.js` in the game's `index.html` and call `HubScores.report(...)` when a run ends (see [Reporting a best score](#reporting-a-best-score-from-a-game)).

Two things to remember when you test a new game:

- The production edge CSP only allows `img-src 'self' data:`. Phaser's default image loader uses `blob:` URLs and is blocked, so a game that loads image files must create Phaser with `loader: { imageLoadType: 'HTMLImageElement' }` (Shamble Town does). A plain static file server does not enforce the CSP, so check behind the real proxy.
- Text that sits directly on the animated sky should use `color: var(--sky-ink)` so it stays readable at night.

### 3D character models (Shamble Town)

The characters in **Shamble Town** (survivor, shamblers, runners, brutes, hazmat spitters, the boss) are rigged 3D models from [Sketchfab](https://sketchfab.com). They are pre-rendered offline into sprite atlases (every character in 16 facing directions from a 50° top-down camera, with walk and attack frames), so the game stays plain 2D Phaser and runs smoothly on phones. Heavy late-wave models load in the background after the first wave.

The atlases (`games/shamble-town/assets/models/*.webp`) and their frame metadata (`*.json`, bundled into `game.js`) are committed. To change a model, camera or animation, edit `tools/model-bake/models.json` / `tools/model-bake/jobs/*.json` and re-bake:

```bash
cd tools/model-bake
npm ci
SKETCHFAB_TOKEN=... node bake.cjs            # or: node bake.cjs st-boss st-runner
```

Only the survivor, shambler, hazmat and brute models ship with ready-made walk and attack clips. The runner and boss models come with just an idle or rest pose, so their jobs pose the skeleton in code instead: a row's `proc` list in `jobs/st-runner.json` and `jobs/st-boss.json` swings named bones (thighs, knees, arms, spine) along sine curves or keyframes, and `render.html` applies it on top of the clip's pose (see the comment above `applyProc`).

`bake.cjs` downloads the GLBs into `tools/model-bake/.models/` (gitignored), renders them with three.js in headless Chromium and writes the atlases. It needs Playwright with a Chromium build available (`require('playwright')`), which is not listed in `package.json`. The `jc-*` jobs and the Jet Courier models in `models.json` are left over from an earlier version of Jet Courier, which no longer uses 3D models: it has a hand-made 16-bit pixel-art look drawn in code by `games/jet-courier/js/jet-scenery.js`.

---

## Credits

- **Shamble Town's 3D characters** are from [Sketchfab](https://sketchfab.com). They are baked into sprites, and their names, authors and licences are recorded in `tools/model-bake/models.json` and in each atlas's `.json`. All six are licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), which allows commercial use as long as the author is credited, and this table is that credit (the same credits are in the game, in a Credits panel under the arena). The sprites are modified versions of the models (posed, lit and rendered from above):

  | Used for | Model | Author | Licence |
  |---|---|---|---|
  | Shamblers | [Zombie](https://sketchfab.com/3d-models/73ef58af341e46afba1da53366ed79cf) | pxltiger | CC BY 4.0 |
  | Runners | [Possessed undead](https://sketchfab.com/3d-models/7394bdf26d664810b42b83153411cf74) | giantSwing | CC BY 4.0 |
  | Spitters | [Zombie Hazmat](https://sketchfab.com/3d-models/49b3b4307f6a4d2386fdb02354158d04) | LxNazarov | CC BY 4.0 |
  | Brutes | [Fat Man Zombie](https://sketchfab.com/3d-models/d21f6917d40944a7b92b56a94d474d1e) | MakeCrow | CC BY 4.0 |
  | Boss | [Cyclops Rig](https://sketchfab.com/3d-models/e5cc86878c314f5bae6d7268bb7541d9) | DM-913 | CC BY 4.0 |
  | Survivor | [Futuristic soldier (lowpoly)](https://sketchfab.com/3d-models/5ebade1ccbff4adb91ddd3a4d1fcd541) | SlagPerch 3D | CC BY 4.0 |

- **Jet Courier** uses the [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) font, served from `games/jet-courier/assets/fonts/` under the SIL Open Font License (`OFL.txt` is next to it).
- **Bangers** and **Inter** are loaded from Google Fonts on the hub and most games.
- Built with [Phaser](https://phaser.io/), [esbuild](https://esbuild.github.io/) and [Nginx](https://nginx.org/); the model-baking tool uses [three.js](https://threejs.org/).
- All other art and every sound are made in code.

---

## License

The code in this repository is released under the [MIT License](LICENSE). The third-party assets listed under [Credits](#credits) (the Sketchfab models, the Press Start 2P font) keep their own licences.

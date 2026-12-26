# Mini Games Hub

A self-hosted collection of **28 browser games** with a hub landing page, containerised with Docker and served through a hardened Nginx reverse proxy. Every game runs in its own container. Everything a player does (scores, favorites, missions, coins, settings) stays on their own device in `localStorage`: no accounts, no tracking, no database.

Release notes: [GitHub Releases](https://github.com/GeorgeAndreouGA/mini_games/releases) (first release: [v1.0.0](https://github.com/GeorgeAndreouGA/mini_games/releases/tag/v1.0.0)).

<p align="center">
  <img src="docs/screenshots/hub.jpg" width="860" alt="The Mini Games Hub: a yellow title banner, a search box with Favorites and Scores buttons, and a grid of colourful game cards">
</p>

---

## Table of Contents

- [Games](#games)
- [Hub Features](#hub-features)
- [Online Play](#online-play)
- [Phones, Tablets and Accessibility](#phones-tablets-and-accessibility)
- [Tech Stack](#tech-stack)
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

All games work with mouse or keyboard and on touch screens, and all of them have a settings gear (sound, motion, cursor and, where a sky shows behind the game, a day/night theme), except Bazaar Breach and Byte Bench, which have their own settings menus. The pictures are screenshots of the production build in play; click one to open that game's source folder.

### Arcade

| Game | What you do |
|---|---|
| **Snake** | Classic snake with combos, bombs and power-ups. Has the [arcade Locker](#arcade-upgrades-snake-breakout-and-tetris): missions, a coin bank and a shop for perks, skins and tail trails |
| **Breakout** | Smash bricks with a bouncing donut. Power-ups, tough and bomb bricks, level layouts, plus the arcade Locker |
| **Tetris** | Stack falling tetrominoes and clear lines. Hold, a next queue, T-spins, combos and perfect-clear bonuses, plus the arcade Locker |
| **Debris Drift** | Pilot a tiny ship in a wrap-around arena and blast space junk that splits apart |
| **Sky Stacker** | Drop swinging blocks to build the tallest tower; overhangs get sliced off |
| **Orbit Hop** | One-tap arcade: hop between spinning planets, grab stardust and outrun the rising void |
| **Bramble Bee** | One-tap flyer: keep a bee aloft through gaps between flower vines, fill a pollen jar for a one-bump honey bubble, and fly from morning into night |
| **Jet Courier** | Hold to fire a jetpack and fly a courier across the city, dodging storm rods, drones and rockets. 16-bit pixel-art look, rides (scooter and flip belt), laser walls, lucky-spin tokens, missions and a Hangar for upgrades |
| **Shamble Town** | Top-down zombie wave shooter: twin-stick aim, pick upgrades and new goo weapons between waves. Characters are 3D models pre-rendered into sprites |
| **Pest Patrol** | Tower defense: build and upgrade four garden towers along three winding paths and stop six kinds of bug (with a boss every fifth wave) reaching the Prize Pumpkin. Survive to wave 20, then keep going in endless mode |

<table>
  <tr>
    <td align="center"><a href="games/snake/"><img src="docs/screenshots/snake.jpg" width="270" alt="Snake: a green snake gliding across a checkered lawn, with a combo counter"></a><br><sub><b>Snake</b></sub></td>
    <td align="center"><a href="games/breakout/"><img src="docs/screenshots/breakout.jpg" width="270" alt="Breakout: rainbow rows of bricks, a ball, a paddle and a falling power-up"></a><br><sub><b>Breakout</b></sub></td>
    <td align="center"><a href="games/tetris/"><img src="docs/screenshots/tetris.jpg" width="270" alt="Tetris: a tidy stack of coloured blocks next to the hold box, next queue and score"></a><br><sub><b>Tetris</b></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="games/debris-drift/"><img src="docs/screenshots/debris-drift.jpg" width="270" alt="Debris Drift: a small ship among glowing pink and purple space junk"></a><br><sub><b>Debris Drift</b></sub></td>
    <td align="center"><a href="games/sky-stacker/"><img src="docs/screenshots/sky-stacker.jpg" width="270" alt="Sky Stacker: a tall rainbow tower with a PERFECT combo popup"></a><br><sub><b>Sky Stacker</b></sub></td>
    <td align="center"><a href="games/orbit-hop/"><img src="docs/screenshots/orbit-hop.jpg" width="270" alt="Orbit Hop: an astronaut hopping between a green, a yellow and a pink planet along a stardust trail"></a><br><sub><b>Orbit Hop</b></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="games/jet-courier/"><img src="docs/screenshots/jet-courier.jpg" width="270" alt="Jet Courier: a pixel-art courier on a jetpack flying over a city skyline next to a laser wall"></a><br><sub><b>Jet Courier</b></sub></td>
    <td align="center"><a href="games/shamble-town/"><img src="docs/screenshots/shamble-town.jpg" width="270" alt="Shamble Town: a top-down survivor shooting zombies at a graveyard crossroads"></a><br><sub><b>Shamble Town</b></sub></td>
    <td align="center"><a href="games/pest-patrol/"><img src="docs/screenshots/pest-patrol.jpg" width="270" alt="Pest Patrol: garden towers shooting bugs that march along a winding dirt path"></a><br><sub><b>Pest Patrol</b></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="games/bramble-bee/"><img src="docs/screenshots/bramble-bee.jpg" width="270" alt="Bramble Bee: a bee in a honey bubble flying between pairs of flower vines at sunset"></a><br><sub><b>Bramble Bee</b></sub></td>
  </tr>
</table>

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

<table>
  <tr>
    <td align="center"><a href="games/2048/"><img src="docs/screenshots/2048.jpg" width="270" alt="2048: a 4x4 grid of numbered tiles"></a><br><sub><b>2048</b></sub></td>
    <td align="center"><a href="games/minesweeper/"><img src="docs/screenshots/minesweeper.jpg" width="270" alt="Minesweeper: a big board with several opened areas and number hints"></a><br><sub><b>Minesweeper</b></sub></td>
    <td align="center"><a href="games/memory-cards/"><img src="docs/screenshots/memory-cards.jpg" width="270" alt="Memory Cards: a 4x4 grid with three matched pairs of emoji cards and one card flipped over"></a><br><sub><b>Memory Cards</b></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="games/sudoku/"><img src="docs/screenshots/sudoku.jpg" width="270" alt="Sudoku: a half-filled 9x9 grid with a number pad and the hint tools"></a><br><sub><b>Sudoku</b></sub></td>
    <td align="center"><a href="games/pixel-logic/"><img src="docs/screenshots/pixel-logic.jpg" width="270" alt="Pixel Logic: a half-painted pixel picture next to its row and column clues"></a><br><sub><b>Pixel Logic</b></sub></td>
    <td align="center"><a href="games/flow-works/"><img src="docs/screenshots/flow-works.jpg" width="270" alt="Flow Works: a grid of pipe tiles between a water pump and the drains, with a valve countdown"></a><br><sub><b>Flow Works</b></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="games/solitaire/"><img src="docs/screenshots/solitaire.jpg" width="270" alt="Solitaire: a freshly dealt Klondike table with a drawn card"></a><br><sub><b>Solitaire</b></sub></td>
    <td align="center"><a href="games/daily-weave/"><img src="docs/screenshots/daily-weave.jpg" width="270" alt="Daily Weave: a 6x6 grid of rose circles and sea-blue diamonds with the rules panel"></a><br><sub><b>Daily Weave</b></sub></td>
    <td align="center"><a href="games/tidepool-tumble/"><img src="docs/screenshots/tidepool-tumble.jpg" width="270" alt="Tidepool Tumble: a board of crabs, jellyfish, starfish, shells and pufferfish to match"></a><br><sub><b>Tidepool Tumble</b></sub></td>
  </tr>
</table>

### Two players

| Game | What you do |
|---|---|
| **Tic-Tac-Toe** | X vs O on a 3×3 grid |
| **Dots & Boxes** | Draw lines between dots and claim boxes, against a friend or the CPU |
| **Duel Party** | Party game on one device (split keyboard or two touch halves): Tug Rope, Splash Draw, Bumper Floe, Blind Clock and Hurdle Dash, first to 3, 5 or 7 |

<table>
  <tr>
    <td align="center"><a href="games/tic-tac-toe/"><img src="docs/screenshots/tic-tac-toe.jpg" width="270" alt="Tic-Tac-Toe: a 3x3 board with red and blue playing pieces"></a><br><sub><b>Tic-Tac-Toe</b></sub></td>
    <td align="center"><a href="games/dots-boxes/"><img src="docs/screenshots/dots-boxes.jpg" width="270" alt="Dots & Boxes: a 4x4 dot grid with red and blue claimed boxes"></a><br><sub><b>Dots &amp; Boxes</b></sub></td>
    <td align="center"><a href="games/duel-party/"><img src="docs/screenshots/duel-party.jpg" width="270" alt="Duel Party: two blob mascots facing off in the Splash Draw duel"></a><br><sub><b>Duel Party</b></sub></td>
  </tr>
</table>

### Fighting

| Game | What you do |
|---|---|
| **Ninth Bell** | A pixel-art one-on-one fighter. Eight fighters with three special moves, a super and a Last Rite finisher each, seven arenas, combos, blocks, counters and throws. **Story mode** has six chapters and eleven fights with scenes between them and an ending; there is also an arcade ladder, a fight against the computer (four levels), two players on one keyboard, training, and **online** versus ([online](#online-play)): pick a name and quick match or challenge someone. Keyboard, gamepad or touch |

<table>
  <tr>
    <td align="center"><a href="games/ninth-bell/"><img src="docs/screenshots/ninth-bell.jpg" width="270" alt="Ninth Bell: two pixel fighters trading blows in front of a temple at sunset, above a line-up of all eight fighters"></a><br><sub><b>Ninth Bell</b></sub></td>
  </tr>
</table>

### 3D shooter

| Game | What you do |
|---|---|
| **Bazaar Breach** | Tactical first-person shooter, online or against bots, on three maps (a sun-baked market town, a rusty container port and an old stone citadel) in seven weathers: clear, sunset, night, rain, fog, sandstorm and snow. Attackers plant the bomb, defenders stop them: rounds, an economy and a buy menu, five guns, a knife and three grenades, two bomb sites, first to seven with a side swap. Online, type a username and join a shared 5v5 arena where bots fill the empty places; offline, three bot levels and 3v3 to 5v5. Keyboard and mouse or touch |

<table>
  <tr>
    <td align="center"><a href="games/bazaar-breach/"><img src="docs/screenshots/bazaar-breach.jpg" width="270" alt="Bazaar Breach: a first-person view down a sandy street, firing a carbine past a teammate and an old pickup truck"></a><br><sub><b>Bazaar Breach</b></sub></td>
  </tr>
</table>

### PC building sim

| Game | What you do |
|---|---|
| **Byte Bench** | Run a PC repair shop. Read the emails, take the job, open the case on the bench and do the work by hand in 3D: screws, cables, thermal paste, dust, faulty parts, water loops. A story of 18 missions, everyday jobs that never run out, a parts shop with delivery times, a used market and broken PCs to fix and sell on. The PC really starts (or does not): BIOS, antivirus, benchmark, stress test, temperatures, part checks, overclocking, drive copying and RGB lighting. **Free build** gives you every part with no money and saves your builds. Mouse, keyboard or touch |

<table>
  <tr>
    <td align="center"><a href="games/byte-bench/"><img src="docs/screenshots/byte-bench.jpg" width="270" alt="Byte Bench: a water-cooled PC with rainbow lights on the workshop bench, next to the finished job ticket"></a><br><sub><b>Byte Bench</b></sub></td>
  </tr>
</table>

### Life sim

| Game | What you do |
|---|---|
| **Porchlight Stories** | A life sim with a story mode. Create a character and pick one of three towns (a suburb, a harbor beach or a mountain village), each a large map you can pan and zoom, with a mini map. Look after food, energy, hygiene, fun and social needs, take a job and get promoted, run errands, buy furniture and arrange your house, befriend six neighbours who keep daily routines, and finish a three-act, 15-quest story that ends in a party. Saves on your device, so you can stop and continue. **Play together** ([online](#online-play)): pick a name, join a shared town with up to 12 players, chat or gesture, swap presents and fill the list for a town party |

<table>
  <tr>
    <td align="center"><a href="games/porchlight/"><img src="docs/screenshots/porchlight.jpg" width="270" alt="Porchlight Stories: an isometric view of a town with a house, streets, neighbours, a quest card and a mini map"></a><br><sub><b>Porchlight Stories</b></sub></td>
  </tr>
</table>

### Social world

| Game | What you do |
|---|---|
| **Snowbell Cove** | A snowy village to hang out in with other people ([online](#online-play)): pick a critter and a name and walk in, no account. Chat, wave, throw snowballs, challenge each other, visit each other's cabins and build one snowman together. Eight places, ten computer neighbours to befriend, three mini-games (Snow Toss, Loop Skate, Icicle Chimes), Parcel Run, daily jobs, outfits, furniture, little pals and a stamp book. Up to 16 players share a village; your coins and things are saved on your device |

<table>
  <tr>
    <td align="center"><a href="games/snowbell-cove/"><img src="docs/screenshots/snowbell-cove.jpg" width="270" alt="Snowbell Cove: critters chatting in a snowy village square with a great golden bell, shops and pine trees"></a><br><sub><b>Snowbell Cove</b></sub></td>
  </tr>
</table>

### Live quiz

| Game | What you do |
|---|---|
| **Bright Sparks** | A quiz for a whole room. One screen **hosts** and shows a 6-digit PIN and a QR code; everyone else **joins** from their own phone ([online](#online-play)), no account. Tap Bolt, Star, Moon or Heart before the fuse burns out: faster right answers score more, streaks add a bonus, and there is a leaderboard between questions and a podium with awards at the end. Besides pick-one there are **closest wins** (guess a number) and **put in order** rounds, three one-use **power-ups** (half and half, double up, shield), optional **teams** of 2 to 4, emoji reactions that float up the big screen, and a spark with a hat for each player. Ten built-in packs (238 questions), a **quiz maker** for your own (saved on your device, with save-a-copy and import) and a **solo** mode that needs no server. Up to 60 players per game |

<table>
  <tr>
    <td align="center"><a href="games/bright-sparks/"><img src="docs/screenshots/bright-sparks.jpg" width="270" alt="Bright Sparks: the host screen after a question, with the right answer lit and a count of how many players chose each tile"></a><br><sub><b>Bright Sparks</b></sub></td>
  </tr>
</table>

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

## Online Play

Online games share one small server, [`realtime/`](realtime/). There are no accounts and no database: a player types a name, it is theirs while they are online, and it is free again when they leave. Rooms live in memory and a restart empties them.

- **Names** are 2 to 16 letters, numbers, spaces, `-` or `_`, unique per game ignoring case (in Bright Sparks, per quiz), and rude or reserved names are refused. Bright Sparks also takes names in other alphabets, one alphabet per name (not with `CHAT: "phrases"`); the rude-word filter only reads English, and the host can remove anyone.
- **Chat** is filtered on the server: swearing is masked, and links, email addresses and phone numbers are removed. Set `CHAT: "phrases"` on the `realtime` service in `docker-compose.yml` to allow preset phrases only. There is no private chat, and players can mute each other. Bright Sparks has no chat at all; the text of your own questions is filtered the same way (numbers are kept), and with `CHAT: "phrases"` live games run only the built-in packs.
- **Limits** cover message size and rate, players per room (a full room gets a second copy; a full quiz turns people away), 200 players in total, and only pages from the same host may connect.
- **Adding a game:** add a settings file to [`realtime/games/`](realtime/games/) (room size, update rate and, for games that need them, server-side rules), load [`hub/js/hub-net.js`](hub/js/hub-net.js) from the game page and call `HubNet.connect`. The API is documented at the top of that file.
- **Bazaar Breach** is the game whose match the server runs: rounds, bots, money, ammunition and hits are decided there, and browsers send where they are and what they did. The server uses the game's own rules (`games/bazaar-breach/js/net/host.js`), which `docker-compose.yml` passes to the server image as an extra build context (Docker Compose 2.17 or later).
- **Ninth Bell** is matched by the server (quick match, challenges, rematches) but fought in the two browsers: each runs the same fight and sends only its button presses, and rewinds a few frames when the other's arrive late. Its rules for that are `realtime/games/ninth-bell.js`.
- **Bright Sparks** is timed and scored by the server: the host's browser sends one question at a time, and the correct answer stays on the server until the question closes. The PIN is the room, only the browser that opened it can run it, and nobody can list games or message other players. The rules (`games/bright-sparks/js/match.cjs`) are the ones solo play runs in the browser, passed to the server image as a second build context.
- **Local development:** `cd realtime && npm ci && PORT=8787 node server.js`, then on a `localhost` page set `window.HUB_RT_URL = 'ws://127.0.0.1:8787/ws'`. `npm test` runs the server tests.
- **Behind your own host proxy**, `/mini-games/rt` needs the WebSocket upgrade headers, as in [`host-nginx.conf`](host-nginx.conf). Without them the games still run, but nobody sees anyone else.

---

## Phones, Tablets and Accessibility

- **The game is the whole screen.** No game sits in a frame or card: the play area reaches every edge of the window, scores and buttons float on top of it, and How to Play is behind a **?** button (`hub/css/stage.css`, `hub/js/stage.js`).
- **One way up per game.** On phones and tablets each game is played either upright or sideways, never both. Held the other way, a full-screen "turn your phone" card appears and the game pauses. Chrome on Android locks the screen once the game is full screen; iOS cannot lock it, so there the card waits for the player to turn. A PC is never blocked, and the game's scene fills the whole window.

  | Upright (vertical) | Sideways (horizontal) |
  |---|---|
  | 2048, Tic-Tac-Toe, Sudoku, Daily Weave, Pixel Logic, Memory Cards, Dots & Boxes, Flow Works, Tidepool Tumble, Solitaire, Minesweeper, Tetris, Sky Stacker, Orbit Hop, Bramble Bee, Snake, Bright Sparks | Breakout, Debris Drift, Pest Patrol, Porchlight Stories, Snowbell Cove, Byte Bench, Jet Courier, Shamble Town, Duel Party, Bazaar Breach, Ninth Bell |
- **Full screen.** The first tap or click in a game goes full screen, and a small button beside the settings gear leaves or returns (`hub/js/fullscreen.js`). Leaving, by the button, Esc or the back gesture, is remembered for the visit. iPhone Safari has no full screen for web pages, so there the button explains **Add to Home Screen**, which opens the hub without browser bars (`hub/manifest.json`); the same works on Android and desktop as an installed app.
- **Reduced motion.** The hub and the games follow the OS "reduce motion" setting by default, and every settings panel has a Motion toggle.
- **Keyboard and screen readers.** The hub's search box and score board are labelled and work from the keyboard. In every settings panel the toggles are labelled groups with pressed states, and a closed panel cannot be reached with Tab. Text that sits on the animated sky switches colour so it stays readable at night. A cross-game QA sweep (axe checks, real-pixel contrast, layouts at 12 screen sizes) fixed the problems it found; see the v1.0.0 release notes.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Game engine | [Phaser 3.90](https://phaser.io/); [three.js 0.180](https://threejs.org/) (WebGL) for Bazaar Breach and Byte Bench |
| Bundler | [esbuild 0.25](https://esbuild.github.io/): targets ES2019, IIFE output, minified |
| Runtime language | Vanilla JavaScript (ES modules at build time) |
| Container runtime | Docker (multi-stage builds, Node 20 Alpine build stage) |
| Orchestration | Docker Compose |
| Web server | Nginx Alpine (one per container, plus the reverse proxy) |
| Fonts | [Google Fonts](https://fonts.google.com/) (Bangers, Inter; Barlow and VT323 in Byte Bench) on the hub and on every game except Jet Courier, which serves Press Start 2P itself. Bazaar Breach and Ninth Bell use system fonts (Ninth Bell draws its own pixel lettering). Fonts are the only external request at runtime and the pages fall back to system fonts without them |
| Sound and art | Generated in code (Web Audio and canvas). The only image files are the Shamble Town sprite atlases and Bazaar Breach's models, textures, skies and lightmaps |

20 of the 28 games use Phaser, and 27 of them go through a Node 20 build stage: `npm ci` → `esbuild` bundle → static `dist/` artefact copied into a clean Nginx image. Porchlight Stories, Bramble Bee, Snowbell Cove and Ninth Bell draw with plain Canvas 2D, Bazaar Breach and Byte Bench with three.js, and Bright Sparks is plain HTML and CSS (with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), MIT, for its join code). Tic-Tac-Toe ships as plain static files with no build step, and so does the hub.

---

## Security

The stack is built with a defence-in-depth approach:

**Container hardening**
- Only the reverse proxy publishes a port, and only on `127.0.0.1:3007`; the hub and every game are reachable through it and nothing else.
- `read_only: true` filesystem on all containers
- `no-new-privileges: true` security option on all containers
- Every Nginx process (master and workers) runs as the non-root `nginx` user (uid 101) and listens on unprivileged port `8080` inside the container
- `cap_drop: ALL`: no Linux capabilities are granted to any container
- `tmpfs` mounts for the writable paths Nginx requires (`/var/cache/nginx`, `/var/run`, `/tmp`), owned by uid 101 with mode `0700`
- Served static files and Nginx config are owned by `root`; static files are `0444` and directories `0555`, so the Nginx user can read but never modify them
- Image builds run `npm ci` as the unprivileged `node` user, so package install scripts never run as root
- No git-tracked file has the executable bit set
- Default Nginx config removed to prevent information disclosure via the default page
- The multiplayer server runs as the non-root `node` user with the same read-only, no-capability settings; it stores nothing and logs no names or chat

**Resource limits**
- Reverse proxy and hub: 0.25 CPU / 64 MB RAM each
- Each game: 0.50 CPU / 128 MB RAM
- Multiplayer server: 0.75 CPU / 192 MB RAM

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
├── docker-compose.yml          # Orchestrates the proxy, the hub, the multiplayer server and all 28 games (2048's service is `game-2048`)
├── host-nginx.conf             # Host-level Nginx config (TLS, HSTS, proxy to Docker)
├── LICENSE                     # MIT
├── docs/
│   └── screenshots/            # The pictures used in this README (one JPEG per game and the hub)
├── nginx/
│   └── default.conf.template   # Reverse proxy config (envsubst on BASE_PATH)
├── realtime/                   # Multiplayer server (Node + ws): rooms, usernames, chat filter, tests
├── hub/                        # Landing page (no build step)
│   ├── Dockerfile
│   ├── index.html              # One <a class="game-card"> per game
│   ├── css/
│   │   ├── style.css
│   │   ├── library.css         # Search bar, favorites, quick-play chips, high-score board
│   │   └── stage.css           # Frameless full-window layout (loaded by the games)
│   └── js/
│       ├── main.js             # Card interactions
│       ├── hub-scores.js       # Shared data layer: scores, favorites, recent (also loaded by games)
│       ├── fullscreen.js       # Full screen on the first tap, and the button (loaded by games)
│       ├── stage.js            # One orientation per game, ? button, window sizing (loaded by games)
│       ├── hub-net.js          # Multiplayer client for online games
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
    ├── breach-assets/          # Offline tool that builds Bazaar Breach's models, textures and lightmaps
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
    ├── snake-cursor.js  # Custom cursor
    ├── snake-settings.js
    ├── snake-meta.js    # Missions, perks, skins (built on arcade-meta.js)
    └── arcade-meta.js   # Shared "Locker": coin bank, missions, ranks, shop UI
```

Most games also have a `<game>-sound.js` (Web Audio sound effects). Where a game keeps its rules or extra systems:

| Game | Notable files |
|---|---|
| Snake, Breakout, Tetris | `js/arcade-meta.js` + `css/locker.css` (shared Locker), `js/<game>-meta.js` (missions, perks, looks) |
| Jet Courier | `js/jet-meta.js` (missions, Hangar, slot spin), `js/jet-scenery.js` (pixel-art scenery), `assets/fonts/` (Press Start 2P) |
| Shamble Town | `assets/models/*.webp` + `*.json` (baked sprite atlases) |
| Sudoku | `js/sudoku-engine.js` (puzzle generator and solver) |
| Pixel Logic | `js/pixel-puzzles.mjs`, `js/pixel-solver.mjs`; `scripts/check-puzzles.mjs` runs at build |
| Dots & Boxes | `js/dots-logic.js` (rules and CPU AI) |
| Daily Weave | `js/weave-engine.js` (date-seeded generator and solver); `scripts/check-puzzles.mjs` runs at build |
| Tidepool Tumble | `js/engine.js` (match-3 rules), `js/levels.js`; `scripts/check-engine.mjs` runs at build, `scripts/bot.mjs` is a level-tuning bot |
| Pest Patrol | `js/pest-logic.js` (waves, towers, bugs), `js/pest-art.js`; `scripts/simulate.mjs` is a balance bot |
| Duel Party | `js/scene.js`, `js/stage.js`, `js/common.js`, one file per duel in `js/minis/` |
| Bramble Bee | `js/bee-sim.js` (flight rules), `js/bee-art.js` (drawing); `scripts/check-flight.mjs` flies 60 courses at build |
| Bazaar Breach | `js/sim/` (match rules, bots, navigation; no rendering), `js/map/` (one file per map in `maps/`), `js/engine/` (three.js rendering, weather and sound), `js/net/` (online play), `assets/`; `npm test` plays whole bot matches and online games |
| Snowbell Cove | `js/data.js` (places, neighbours, things to buy), `js/sim.js` (rules, walking), `js/art-*.js` (all drawing), `js/mini.js` (the three games), `js/panels.js`, `js/entry.js`; `scripts/check-cove.mjs` walks the village and plays each game at build. Its server settings are `realtime/games/snowbell-cove.js` |
| Ninth Bell | `js/sim/` (fight rules, moves, computer player; whole numbers only, no DOM), `js/art/` (fighters, arenas and effects drawn in code), `js/screens/`, `js/story.js`, `js/net/` (rollback and lobby); `scripts/check-game.mjs` lands every move, plays 48 matches and checks rollback at build. Its server settings are `realtime/games/ninth-bell.js` |
| Byte Bench | `js/sim/` (parts, building rules, jobs and money; no DOM), `js/view/` (three.js models and the workshop), `js/ui/` (windows, the side panel and the PC's own screen); `scripts/check-game.mjs` plays every mission at build, `npm test` tests the rules |
| Bright Sparks | `js/match.cjs` (rules and scoring, also run by `realtime/games/bright-sparks.js`), `js/packs.cjs` (built-in questions), `js/quiz.js`, `js/session.js` (host, join, solo), `js/editor.js`; `scripts/check-packs.mjs` runs at build, `npm test` tests the rules |
| Porchlight Stories | `js/porch-maps.js` (towns, neighbours, stories), `js/porch-data.js` (actions, items, jobs, furniture), `js/porch-sim.js` (rules), `js/porch-art.js` (isometric drawing), `js/porch-anim.js` (a jointed skeleton and one animation per activity), `js/porch-online.js` and `js/porch-together.js` (shared towns and party rounds); `scripts/check-story.mjs` plays every story and party round at build |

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

# 2. Build and start all services (the first build installs npm packages for 27 games, so give it a few minutes)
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

Nine games also check their content before bundling, so a rules bug fails the image build instead of shipping: Daily Weave and Pixel Logic (`npm run check` verifies every puzzle has exactly one answer reachable by logic), Tidepool Tumble (`npm run check` runs the match-3 rules checks), Porchlight Stories (a bot finishes all three stories and fills every party round) Bramble Bee (a bot flies every course to 200 flowers), Snowbell Cove (every place can be walked, every picture draws and each mini-game plays through) Ninth Bell (every move lands, computer matches finish and a rewound fight agrees with the original) Bright Sparks (every built-in question fits the screen, has distinct answers and appears once) and Byte Bench (a bot plays all 18 story missions and every kind of everyday job, and each one can be finished at a profit). Balance helpers that are not part of the build: `node scripts/simulate.mjs` in Pest Patrol (plays whole games with bots), `node scripts/bot.mjs` in Tidepool Tumble (plays Voyage levels) and `npm test` in Bazaar Breach (bot matches, rules and online play).

The same build also runs for a game on its own, but the hub and the games are meant to be served from one origin. To try a game as it runs in production, build it, copy `dist/` to `<site>/games/<slug>/`, copy `hub/js/hub-scores.js`, `hub/js/fullscreen.js` and `hub/js/stage.js` to `<site>/js/` and `hub/css/stage.css` to `<site>/css/`, and serve `<site>` with any static file server. For games without a build step (Tic-Tac-Toe, hub), serve the directory directly:

```bash
npx serve games/tic-tac-toe
```

### Adding a new game

1. Create `games/<slug>/` by copying a similar game (Dockerfile, `package.json`, `scripts/build.mjs`, `index.html`, `css/`, `js/`). Copy the settings and cursor scripts too so the gear and reduced-motion behaviour match the other games (add an ambient sky script only if the sky shows behind the game).
2. Add a service to `docker-compose.yml` (copy an existing one: non-root user, `cap_drop: ALL`, read-only, tmpfs, resource limits) and list it under the `nginx` service's `depends_on`.
3. In `nginx/default.conf.template` add an `upstream` and a `location ${BASE_PATH}/games/<slug>/` block, copying an existing pair.
4. In `hub/index.html` add a card: `<a href="games/<slug>/" class="game-card" data-color="...">` with `.card-emoji`, `.card-title` and `.card-desc`. Optional `data-tags="puzzle logic ..."` adds search keywords. Each `data-color` has its own rules in `hub/css/style.css`, so add one there for a new colour. Search, favorites, recently played and the score board then pick the card up on their own.
5. Load `../../js/hub-scores.js` in the game's `index.html` and call `HubScores.report(...)` when a run ends (see [Reporting a best score](#reporting-a-best-score-from-a-game)).
6. Make the game the whole screen and pick its one orientation. Load `../../js/fullscreen.js` and then `<script src="../../js/stage.js?v=2" data-orient="portrait"></script>` (or `"landscape"`) before the game's own scripts, and `../../css/stage.css` after its stylesheet. Add `stage` to `<body>`, `stage-root` to the element holding the game, `stage-hud` to the score row and `stage-controls` to any touch buttons. A canvas game puts `stage-canvas` on the canvas wrapper, sizes its world with `hubStage.layout()` and follows `hubStage.onResize()`; a board game puts its board in `.stage-play > .stage-board`. No border, shadow or card around the play area. The comments at the top of `hub/js/stage.js` and `hub/css/stage.css` cover the rest.
7. Add the game to the README: a row in its category table, and a picture in the gallery below it. Pictures are 960×780 JPEGs (quality 80) in `docs/screenshots/<slug>.jpg`, made from a 1280×1040 browser window with the game mid-play on the production build.

Two things to remember when you test a new game:

- The production edge CSP only allows `img-src 'self' data:`. Phaser's default image loader uses `blob:` URLs and is blocked, so a game that loads image files must create Phaser with `loader: { imageLoadType: 'HTMLImageElement' }` (Shamble Town does). A plain static file server does not enforce the CSP, so check behind the real proxy.
- Text that sits directly on the animated sky should use `color: var(--sky-ink)` so it stays readable at night.

### 3D assets (Bazaar Breach)

The soldiers, first-person weapons and props in **Bazaar Breach** are [Sketchfab](https://sketchfab.com) models, the surfaces and skies are from [Poly Haven](https://polyhaven.com/), and each map is built from a grid in `games/bazaar-breach/js/map/maps/` with its sunlight and shadows baked into a lightmap. Weather is applied while the game runs: it changes the light, sky, fog and surfaces, adds rain, snow or dust, and in thick weather shortens how far bots can see. The converted files in `games/bazaar-breach/assets/` are committed (about 22 MB; a match downloads only the map and sky it needs). To rebuild them:

```bash
cd tools/breach-assets
npm ci
SKETCHFAB_TOKEN=... node build.mjs   # or: node build.mjs characters | viewmodels | props | textures
node bake.mjs                        # lightmaps and light probes, after a map changes (or: node bake.mjs docks)
```

The game loads its files through a small queue that stays under the reverse proxy's asset rate limit.

### 3D character models (Shamble Town)

The characters in **Shamble Town** (survivor, shamblers, runners, brutes, hazmat spitters, the boss) are rigged 3D models from [Sketchfab](https://sketchfab.com). They are pre-rendered offline into sprite atlases (every character in 16 facing directions from a 50° top-down camera, with walk and attack frames), so the game stays plain 2D Phaser and runs smoothly on phones. A second `*-x` atlas per character holds the extra moves (flinches, falls, the survivor's side-steps and cheer). Heavy late-wave models and all the extra atlases load in the background after the first wave; until an extra atlas arrives the game simply does without those moves.

The atlases (`games/shamble-town/assets/models/*.webp`) and their frame metadata (`*.json`, bundled into `game.js`) are committed. To change a model, camera or animation, edit `tools/model-bake/models.json` / `tools/model-bake/jobs/*.json` and re-bake:

```bash
cd tools/model-bake
npm ci
SKETCHFAB_TOKEN=... node bake.cjs            # or: node bake.cjs st-boss st-runner
```

Only the survivor, shambler, hazmat and brute models ship with ready-made walk and attack clips. The runner and boss models come with just an idle or rest pose, so their jobs pose the skeleton in code instead: a row's `proc` list in `jobs/st-runner.json` and `jobs/st-boss.json` swings named bones (thighs, knees, arms, spine) along sine curves or keyframes, and `render.html` applies it on top of the clip's pose (see the comment above `applyProc`).

The `*-x` jobs borrow moves from the free KayKit set: a job's `kit` names the animation file and `kitBones` maps its bones onto the model's, and each row picks a clip (see `retarget` in `render.html`). The brute's flinch and fall and the shambler's falls are the models' own clips.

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

- **Bazaar Breach's 3D models** are from [Sketchfab](https://sketchfab.com), all licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They are modified versions (converted, simplified, textures resized, some rigs and parts adjusted). This table is the credit, and the game lists the same names under Credits:

  | Used for | Model | Author | Licence |
  |---|---|---|---|
  | Defenders (body, rifle) | [S.W.A.T. Operator](https://sketchfab.com/3d-models/9e82fabf26194896b5ad4a364d864eab) | jeandiz (M4 carbine by bobeer) | CC BY 4.0 |
  | Attackers (body, rifle) | [FSB Operator](https://sketchfab.com/3d-models/43a561e941704eefb1ab0614be4f0049) | jeandiz (AKS-74u by N-GONE) | CC BY 4.0 |
  | Soldier movement | [Modern Army Soldier with +24 pro Animations](https://sketchfab.com/3d-models/37566d930fa7404f87847b7fca8dca97) | m152027350 | CC BY 4.0 |
  | AK in hand | [FPS AK-74m animations](https://sketchfab.com/3d-models/94be8385c402474cacd39bc096c6ca14) | ccransh (AK-74m by creationwasteland, arms by DJMaesen) | CC BY 4.0 |
  | M4 in hand | [M4 - FPS Weapon Animations Pack (v.1)](https://sketchfab.com/3d-models/662fc74dda2646cfb48fc610705768ef) | barcodegames | CC BY 4.0 |
  | Pistol in hand | [Pistol Animations (BLENDER)](https://sketchfab.com/3d-models/93e5143258aa48b4a20c836177969f34) | martinezequielgorno (weapon mesh by TORI106) | CC BY 4.0 |
  | SMG in hand | [SMG FPS Animations](https://sketchfab.com/3d-models/ca37ea9148dc4fcc9cc632175d311b23) | ccransh (SMG by eNse7en, arms by DJMaesen) | CC BY 4.0 |
  | Sniper rifle in hand | [FPS animations sniper rifle](https://sketchfab.com/3d-models/c15ae8393d824f5b929e3f69691cdd31) | ccransh (rifle by Oleg Anufriev (Naches), arms by DJMaesen) | CC BY 4.0 |
  | Knife in hand | [knife Animated](https://sketchfab.com/3d-models/f3140db917cc43389c14b5b2536c1dc8) | bumstrum (DJMaesen) | CC BY 4.0 |
  | Crates | [Crates And Barrels](https://sketchfab.com/3d-models/5ae3c72285474862a89d69c2f2ad2246) | jeandiz | CC BY 4.0 |
  | Barrels | [Barrels](https://sketchfab.com/3d-models/dd939d6e5f5d478ead53622ddaa120c7) | katykate | CC BY 4.0 |
  | Boxes | [Wooden Boxes](https://sketchfab.com/3d-models/ddecbe4586594bddb4822a90c0cba222) | MaX3Dd | CC BY 4.0 |
  | Road barriers | [Concrete Jersey Barrier with Fence](https://sketchfab.com/3d-models/85c3967de8c24357acc4371339e73c2e) | jeffkolada | CC BY 4.0 |
  | Containers | [Classic Shipping Container (Free/Gameready)](https://sketchfab.com/3d-models/772f4be391a245f699c54e6cf157c58d) | Sebastian.Hamish.Webster | CC BY 4.0 |
  | Sandbags | [Sandbag Barrier (Ready for Unreal Engine)](https://sketchfab.com/3d-models/593800671c8e45eca93b8b7c765c0f77) | G4AGamingLabs | CC BY 4.0 |
  | Truck | [Vintage Pickup Truck](https://sketchfab.com/3d-models/a8236365c20f4574bcba177343ccadc8) | CharlesNG | CC BY 4.0 |
  | Palms | [Realistic HD Canary Island date palm (31/40)](https://sketchfab.com/3d-models/622ffb9dc2904166a1b6f58de6cee854) | PlantCatalog | CC BY 4.0 |
  | Grenades | [M67 Fragmentation Grenade](https://sketchfab.com/3d-models/05e2a29118c3408eaa574bcec6997aba) | vextin | CC BY 4.0 |
  | Bomb | [C4, Explosive, Device](https://sketchfab.com/3d-models/1136e57481274df78877d323cf7e730a) | Tnkii | CC BY 4.0 |

  Its surfaces and skies are from [Poly Haven](https://polyhaven.com/) (CC0).

- **Extra character moves** come from [Kay Lousberg's KayKit](https://github.com/KayKit-Game-Assets) character packs (CC0): in Bazaar Breach they are refitted onto the soldiers (strafing, jumping, getting hit, falling, cheering), in Shamble Town onto the survivor and zombies (side-steps, flinches, falls, cheering, the boss's roar), in Ninth Bell their joint angles shape the fighters' walking, breathing, punches, kicks and hit reactions, and in Porchlight Stories they guided the timing of walking, sitting, picking up, cheering, throwing and chopping.

- **Jet Courier** uses the [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) font, served from `games/jet-courier/assets/fonts/` under the SIL Open Font License (`OFL.txt` is next to it).
- **Bangers** and **Inter** are loaded from Google Fonts on the hub and most games.
- Built with [Phaser](https://phaser.io/), [esbuild](https://esbuild.github.io/) and [Nginx](https://nginx.org/); Bazaar Breach and the model-baking tool use [three.js](https://threejs.org/).
- All other art and every sound are made in code.

---

## License

The code in this repository is released under the [MIT License](LICENSE). The third-party assets listed under [Credits](#credits) (the Sketchfab models, the Poly Haven surfaces and skies, the Press Start 2P font) keep their own licences.

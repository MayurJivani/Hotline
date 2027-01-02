<div align="center">

# HOTLINE

**A con-artist game show for the room you are sitting in.**

[Play it](https://hotline.futile.studio) · [How it works](HOW-IT-WORKS.md) · [Every challenge](GAMES.md) · [Futile Studio](https://futile.studio)

[![live](https://img.shields.io/badge/live-hotline.futile.studio-0d0b19?style=flat-square&labelColor=0b0b0b)](https://hotline.futile.studio)
![React](https://img.shields.io/badge/React-19-0b0b0b?style=flat-square&logo=react)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-0b0b0b?style=flat-square&logo=socketdotio)
![last commit](https://img.shields.io/github/last-commit/MayurJivani/Hotline?style=flat-square&labelColor=0b0b0b&color=0d0b19)

</div>

> **Futile Studio** · Games, party game · Live since Dec 2026

A con-artist game show for 4 to 24 people in the same room. Everyone joins on their phone with a room code or QR code; a laptop on the TV can be the big screen, or you can play without one. The phones hold the secrets and collect the decisions. The people around the table do the lying, dealing and betraying.

Inspired by Scam Line, where players sit in separate rooms and can only talk through an old phone. HOTLINE puts everyone on one sofa instead: the phone calls are replaced by face-to-face talk, with deals, promises, accusations and secret abilities made official on the phone.

## How a round goes

Each challenge runs the same way: an intro, your secret card, then one or more rounds of talking out loud against a shared countdown and locking in a decision on your phone. After that comes a beat-by-beat reveal on the big screen and the scores. After the last challenge the finale hands out awards, unmasks the roles and plays a recap of the night.

- 44 challenges: bluffing, auctions, social deduction, negotiation, drawing, word games, memory, prediction, reflexes, coordination. All of them are in [GAMES.md](GAMES.md).
- Deals with cash, items and on-record promises that the reveal checks. Break a promise and the whole room sees it.
- Ten secret roles: nine with an ability, plus the Mark, who has none. One public accusation per challenge, settled at the finale.
- Secrets stay blurred on your phone until you press and hold.

## Ways to play

- **Modes:** Classic, Social Deception, Chaos, Teams, Quick Party, Tournament and Custom (the host picks the challenges).
- **With or without a big screen:** open `/<CODE>/tv` on a laptop hooked to the TV, or turn the big screen off in settings and the phones show the board and the reveal themselves.

## Stack

One Node process (`server/index.ts`) with Express for the built site and Socket.IO for play. The game is a state machine in `shared/engine.ts`, and each challenge is one object in `shared/challenges.ts`. The front end is React 19, Tailwind 4 and motion, built with Vite. Every device gets its own view of the room, so secrets never go out room-wide. Rooms live in memory and are saved to disk, so a restart keeps games going. All art is SVG and all sound is synthesised.

## Running it locally

Needs Node 20 or newer.

```sh
npm install
npm run dev        # server on :4561, Vite on :5194
```

Open the Vite address on a phone on the same Wi-Fi, host a game, then open `/<CODE>/tv` on the big screen.

For a production build: `npm run build`, then `npm start`.

## Configuration

No `.env` needed. The server reads:

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `4561` | Port for the site and the socket |
| `HOTLINE_DATA` | `./data` | Where `rooms.json` is saved |
| `LOBBY_GRACE_MS` | `30000` | How long a disconnected player keeps their seat in the lobby |
| `HOST_GRACE_MS` | `30000` | How long the host can be gone before the next player takes over |

## Tests

```sh
npm test           # engine simulation: every challenge at 4, 5, 9, 16 and 24 players
npm run typecheck
npm run e2e        # a whole show in real browsers, screenshots in e2e/shots/
```

The e2e run drives a TV and 6 phones through a show. `E2E_ROUNDS` sets the number of challenges and `PICKS` chooses which ones.

## Deploy

Port on Jinx: 4561 (hotline.futile.studio). Check or pick ports with FRC/port.sh; the full table is in FRC/DEPLOY.md.

Pushes to `main` run the typecheck and tests, then build the image to `ghcr.io/mayurjivani/hotline`. Coolify runs it from `deploy/compose.yaml`: read-only, no capabilities, 256 MB, rooms saved in `/var/lib/private/hotline`. `deploy/deploy.sh` sets up the state directory and the Caddy block (`deploy/hotline.caddy`) on the box.

## Licence

No licence file yet, all rights reserved.

---

<p align="center">
  <a href="https://futile.studio"><img src="https://raw.githubusercontent.com/MayurJivani/MayurJivani/main/assets/futile-studio.png" alt="futile.studio" width="180"></a>
  <br>
  <sub>Built by <a href="https://github.com/MayurJivani">Mayur Jivani</a>. Everything is futile. Do it anyway.</sub>
</p>

# How HOTLINE works

## What changed from Scam Line

Scam Line locks every player in a separate virtual room with an old phone, and all talk goes over voice. HOTLINE assumes everyone sits in one room, so there is no voice, no WebRTC and no microphone. What the phone calls did is split in two:

- **Talking** happens out loud. Every challenge has a talk phase with a shared countdown and a prompt on the big screen ("Find your partner. Make a promise.").
- **Making it official** happens on the phone: deals that move cash or items, promises the reveal checks, public accusations, and secret role abilities (the Informant's wiretap replaces Scam Line's eavesdropping CIA agent).

## Shape

Relay shape, copied from Abyss: one Node process (`server/index.ts`) with Express for the built site and Socket.IO for play. Rooms live in memory and are written to `data/rooms.json` (debounced, atomic rename) so a restart keeps games. Phones keep only a random seat token in `localStorage`; reconnecting with it restores the seat. A closed tab only marks the seat disconnected; it stays for the whole game (and in the lobby) until the player leaves on purpose or the host kicks them. On a new device, joining with the same name, or the same Futile Club account, takes back a disconnected seat; a connected seat is never handed over.

```mermaid
flowchart LR
  P[Phones] -- act / submit / deal / ink --> S[server/index.ts]
  S -- view room,pid --> P
  S -- view room,null --> TV[Big screen]
  S --> E[shared/engine.ts]
  E --> C[shared/challenges.ts]
```

Every emit is `view(room, pid)`: a per-device projection. Secrets are never sent room-wide. The TV is a seat with `pid = null` and sees only public data. A test checks that no other phone or the TV gets an Insider's card.

## The engine

`shared/engine.ts` runs the show as a state machine per challenge:

`intro -> secret -> (talk -> decide) per stage -> reveal -> scores -> next challenge | final`

- Timers are absolute `endsAt` times; the server arms one timeout per room (`deadline()`), and clients count down against server time (the view carries `now`).
- A phase ends early when everyone is ready (talk) or has locked in (decide). The host can pause, end a phase, skip a challenge, restart, kick, or go back to the lobby.
- Host migration: if the host's socket is gone for 30 s, the next connected player becomes host.

## The challenge API

Each of the 44 challenges in `shared/challenges.ts` is one object:

- `setup(c)` fills the public board (`ch.pub`), each player's secret card (`ch.priv`) and private data.
- `spec(c, pid, stage)` says what that player must decide: one of nine input kinds (`choice`, `player`, `number`, `allocate`, `text`, `draw`, `rank`, `assign`, `tap`). The phone has one widget per kind, so a new challenge needs no new UI.
- `resolve(c)` returns reveal beats (`say`, `picks`, `tally`, `pairs`, `cards`, `gallery`), cash deltas, stats for the awards and recap lines.
- Optional hooks: `stageEnd` (multi-stage challenges like The Switch or The Tax Audit put public claims on the board between stages), `decideStart` and `wake` (Quick Draw fires DRAW at a random server time), `live` (Sketch Artist checks guesses as they arrive), `onInk` (live drawing).

`check(spec, value)` validates every decision at the trust boundary before it is stored.

## The social layer

- **Deals**: give and ask cash, hand over an item, ask for "one of your items" (the other side chooses which, so they can hand over junk), and attach promises. Promise options come from the current decision ("I'll choose Cooperate", "I'll pick you"). Accepted promises become pacts; at resolve the engine compares each pact with what the player actually locked in, shows broken ones as a betrayal beat and counts them for the Biggest Liar and Most Betrayed awards.
- **Accusations** (roles on): one per challenge, shown on the TV at once, settled at the finale (+$100 right, -$50 wrong).
- **Roles**: nine roles in `shared/types.ts` (`ROLES`) with an ability, a use limit and an end-of-game goal. Abilities land in `resolve`: Jam and Mirror change inputs before the challenge scores; Shield, Double down, Bet and Skim change cash after.

## Modes and lengths

Modes are presets over the same settings (`MODES`): roles, teams, chaos twists (one random modifier per round, `CHAOS`), Quick Party (5 short rounds), Tournament (totals carry across matches in `room.tally`) and Custom (host picks challenges). Lengths set rounds and timers. The plan deals challenges that fit the player count and never repeats a mechanic kind back to back.

## Screens

- `src/Phone.tsx`: the controller. Secrets are blurred until you press and hold. A bottom dock opens Deals, Accuse and Role sheets during talk and decide.
- `src/Tv.tsx`: lobby with QR, cinematic intro, talk prompt with giant countdown, live lock-in lights on the cast strip, beat-by-beat reveal, leaderboard, and a finale of awards, unmasked roles, standings, the champion and a recap.
- With the big screen turned off in settings, phones show the public board and the reveal themselves.
- All art is SVG in `src/art.tsx` (24 procedural con-artist portraits, icons, starbursts, logo). All sound is synthesised in `src/sound.ts`.

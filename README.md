# HOTLINE

![React](https://img.shields.io/badge/React-19-FF2E7E) ![Socket.IO](https://img.shields.io/badge/Socket.IO-4-FFE14D) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-2EE6D6)

A con-artist game show for 4 to 24 people in the same room. Everyone joins on their phone with a room code or QR code; a laptop on the TV can be the big screen, or you can play without one. The phones hold the secrets and collect the decisions. The people around the table do the lying, dealing and betraying.

Inspired by Scam Line, where players sit in separate rooms and can only talk through an old phone. HOTLINE puts everyone on one sofa instead: the phone calls are replaced by face-to-face talk, with deals, promises, accusations and secret abilities made official on the phone.

- 44 challenges: bluffing, auctions, social deduction, negotiation, drawing, word games, memory, prediction, reflexes, coordination
- Deals with cash, items and on-record promises that the reveal checks
- Nine secret roles with abilities, plus public accusations
- Classic, Social Deception, Chaos, Teams, Quick Party, Tournament and Custom modes
- A finale with awards, unmasked roles and a recap of the night

## Run it

```sh
npm install
npm run dev        # server on :4561, Vite on :5194
npm test           # engine simulation: every challenge at 4, 5, 9, 16 and 24 players
npm run e2e        # a whole show in real browsers, screenshots in e2e/shots/
```

Open the Vite address on a phone on the same Wi-Fi, host a game, then open `/<CODE>/tv` on the big screen.

How it works: [HOW-IT-WORKS.md](HOW-IT-WORKS.md).

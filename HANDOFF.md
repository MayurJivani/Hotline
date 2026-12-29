# HOTLINE handoff

## State

Complete and live at hotline.futile.studio (Coolify service `hotline`, port 4561, image ghcr.io/mayurjivani/hotline, state in /var/lib/private/hotline). Pushes to main build the image; forge-watch redeploys. 44 challenges, 10 roles, 7 modes, deals/promises/accusations, TV + phone screens, finale with all 12 awards and recap. `npm test` passes 223 engine sims (every challenge at 4/5/9/16/24 players, roles, chaos, teams). `npm run e2e` plays a 10-challenge show in real browsers (TV + 6 phones) with no page errors.

## Next session prompt

> Continue HOTLINE in ~/Projects/FRC/Hotline. Read HANDOFF.md and HOW-IT-WORKS.md. Run `npm test` and `E2E_ROUNDS=2 npm run e2e` first. Then: (1) play-test with real people and tune payouts in shared/challenges.ts, (2) e2e the 34 challenges the bot has not driven through a browser yet by setting PICKS in e2e/play.ts, (3) deploy with FRC/ship.sh after the owner approves the Jinx changes.

## What failed and the fix

| What failed | Fix |
|---|---|
| Promise options for later stages crashed: later stages are built from earlier answers | `promiseOpts` only offers the current stage; labels are stored on the deal at proposal time |
| First stage of a talk-less challenge skipped `decideStart` (Quick Draw never fired) | One `decide()` entry point runs `decideStart` for every decide phase |
| Cash strip showed new totals before the payout beat, spoiling the reveal | `useShownCash` subtracts the last cash beat until it plays |
| TV finale was blank: slide timer used local time against server time | Finale starts from `serverNow()` and clamps the slide index |
| Award starburst covered the title and caption | Burst gets its own fixed-size box |
| e2e keyed on visible text that contained the countdown, so it screenshotted every second and timed out | TV sections carry `data-phase`; the bot keys on that |
| Stash was visible without peeking | Stash uses the same press-and-hold `Peek` as secrets |

## Known gaps

- Only 10 of 44 challenges have been driven through real browsers; all 44 pass the engine sim.
- Payout balance is untuned; numbers come from reasoning, not play-tests.
- Sound is synthesised and basic.

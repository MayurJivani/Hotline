// Plays one show in real browsers: a TV page and N phones, every move made by tapping the UI.
// Usage: npm run e2e [-- players]   Screenshots land in e2e/shots/.
import { chromium, type Page } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const N = Number(process.argv[2] ?? 6), PORT = Number(process.env.E2E_PORT ?? 4599);
const PICKS = (process.env.PICKS ?? 'The Prisoner\'s Dilemma,Sketch Artist,Contraband,Pump & Dump,Room Numbers,The Ledger,Quick Draw,Fake Expert,The Boss\'s Cut,The Big Claim').split(',');
const SHOTS = join(import.meta.dirname, 'shots');
rmSync(SHOTS, { recursive: true, force: true }); mkdirSync(SHOTS, { recursive: true });

const pw = join(homedir(), '.cache/ms-playwright');
const exe = process.env.CHROME ?? readdirSync(pw).filter(d => d.startsWith('chromium-')).sort().map(d => join(pw, d, 'chrome-linux64/chrome')).filter(existsSync).at(-1);
const srv = spawn('npx', ['tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production', HOTLINE_DATA: join(tmpdir(), `hotline-e2e-${Date.now()}`) }, stdio: 'inherit' });
await new Promise(r => setTimeout(r, 2500));
const URL = `http://localhost:${PORT}`;
const browser = await chromium.launch({ executablePath: exe });
const errors: string[] = [];
const watch = (p: Page, who: string) => { p.on('pageerror', e => errors.push(`${who}: ${e.message}`)); p.on('console', m => m.type() === 'error' && errors.push(`${who}: ${m.text()}`)); };

let shot = 0;
const snap = async (p: Page, name: string) => p.screenshot({ path: join(SHOTS, `${String(++shot).padStart(3, '0')}-${name.replace(/\W+/g, '-')}.jpg`), quality: 60 });

const phones: Page[] = [];
for (let i = 0; i < N; i++) { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage(); p.setDefaultTimeout(4000); watch(p, `phone${i}`); phones.push(p); }
const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); watch(tv, 'tv');

const host = phones[0];
await host.goto(URL);
await snap(host, 'landing');
await host.getByRole('button', { name: 'Host a game' }).click();
await host.getByLabel('Your name').fill('Vera');
await host.getByRole('button', { name: 'Start the show' }).click();
await host.waitForURL(/\/[A-Z]{4}$/);
const code = new globalThis.URL(host.url()).pathname.slice(1);
await tv.goto(`${URL}/${code}/tv`);

const names = ['Vera', 'Bo', 'Cass', 'Duke', 'Eddie', 'Flo', 'Gus', 'Hattie', 'Ike', 'Jo'];
for (let i = 1; i < N; i++) {
  await phones[i].goto(`${URL}/${code.toLowerCase()}`);
  await phones[i].getByLabel('Your name').fill(names[i]);
  await phones[i].getByRole('button', { name: 'Join the show' }).click();
}
await host.getByRole('radio', { name: /Social Deception/ }).click();
await host.waitForTimeout(300);
await host.getByRole('button', { name: 'Pick challenges' }).click();
for (const name of PICKS) { await host.getByRole('button', { name, exact: true }).click(); await host.waitForTimeout(120); }
await host.getByRole('button', { name: 'Hide challenges' }).click();
for (let k = 0; k < 9; k++) await host.getByRole('button', { name: 'Less Talk time' }).click().catch(() => {});
// E2E_ROUNDS=2 for a quick check of the finale
for (let k = Number(process.env.E2E_ROUNDS ?? 10); k < 10; k++) await host.getByRole('button', { name: 'Less Challenges' }).click().catch(() => {});
await tv.waitForTimeout(800);
await snap(tv, 'tv-lobby'); await snap(host, 'phone-host-lobby'); await snap(phones[1], 'phone-guest-lobby');
await host.getByRole('button', { name: 'Start the show' }).click();

const visible = async (p: Page, name: string | RegExp) => { const b = p.getByRole('button', { name, exact: typeof name === 'string' }).first(); return (await b.count()) && await b.isVisible().catch(() => false) && await b.isEnabled({ timeout: 300 }).catch(() => false) ? b : null; };

/** One bot move for a phone. Returns a label when it acted. */
async function move(p: Page, i: number): Promise<string | null> {
  for (const n of ['Got it', 'Seen it. Let\'s talk', 'Ready to decide']) { const b = await visible(p, n); if (b) { if (n === 'Ready to decide' && i === 1 && Math.random() < 0.5) return deal(p); await b.click(); return n; } }
  const tap = p.getByRole('button', { name: /^(WAIT\.\.\.|DRAW!)$/ });
  if (await tap.count()) { if ((await tap.textContent()) === 'DRAW!') { await p.waitForTimeout(150 + i * 40); await tap.dispatchEvent('pointerdown'); return 'tap'; } return null; }
  const pad = p.getByRole('img', { name: 'Drawing pad' });
  if (await pad.count()) {
    const b = (await pad.boundingBox())!;
    await p.mouse.move(b.x + 40, b.y + 60); await p.mouse.down();
    for (let k = 0; k < 12; k++) await p.mouse.move(b.x + 40 + k * 22, b.y + 60 + Math.sin(k) * 80);
    await p.mouse.up();
    await p.getByRole('button', { name: 'Done drawing' }).click(); return 'draw';
  }
  const guess = p.getByLabel('Your guess');
  if (await guess.count()) { await guess.fill(['Pirate', 'Robot', 'Volcano', 'Spy'][Math.floor(Math.random() * 4)]); await p.getByRole('button', { name: 'Guess' }).click(); return 'guess'; }
  const text = p.locator('form input.field');
  if (await text.count() && await text.isVisible()) { await text.fill(`A kind of ${['hat', 'soup', 'dance'][i % 3]}`); await p.getByRole('button', { name: 'Lock it in' }).click(); return 'text'; }
  const radio = p.getByRole('radio');
  if (await radio.count() && await visible(p, 'Lock it in') === null) { await radio.nth(Math.floor(Math.random() * await radio.count())).click(); }
  const pick = p.locator('[role=group] button[aria-pressed]');
  if (await pick.count() && !(await p.locator('[role=group] button[aria-pressed=true]').count())) await pick.nth(Math.floor(Math.random() * await pick.count())).click();
  for (const sel of await p.locator('select.field').all()) { if (await sel.inputValue() === '') await sel.selectOption({ index: 1 + Math.floor(Math.random() * 4) }); }
  const plus = p.getByRole('button', { name: /^More to / });
  if (await plus.count()) for (let k = 0; k < 4; k++) await plus.nth(k % await plus.count()).click().catch(() => {});
  const lock = await visible(p, /^(Lock it in|Stay quiet|Trust everyone|No audit)$/);
  if (lock) { await lock.click(); return 'lock'; }
  return null;
}
async function deal(p: Page) {
  await p.getByRole('button', { name: /^Deals/ }).click();
  await p.waitForTimeout(400);
  await p.locator('[role=dialog] .tile').first().click();
  await p.getByRole('button', { name: 'You pay more' }).click();
  const prom = p.getByLabel('You promise');
  if (await prom.count()) await prom.selectOption({ index: 1 });
  await snap(p, 'phone-deal-compose');
  await p.getByRole('button', { name: 'Send' }).click();
  await p.getByRole('button', { name: 'Close' }).last().click();
  return 'deal';
}
async function answerDeals(p: Page) {
  if (!(await p.getByText(/sent you a deal/).count())) return;
  await p.getByRole('button', { name: /^Deals/ }).click().catch(() => {});
  await p.waitForTimeout(400);
  await snap(p, 'phone-deal-inbox');
  const items = p.locator('[role=dialog] .tile[aria-pressed]');
  if (await items.count()) await items.first().click();
  await p.getByRole('button', { name: 'Accept' }).first().click().catch(() => {});
  await p.getByRole('button', { name: 'Close' }).last().click().catch(() => {});
}

const seen = new Set<string>();
let idle = 0, rolesShot = false;
for (let turn = 0; turn < 600; turn++) {
  const tvPhase = await tv.locator('[data-phase]').first().getAttribute('data-phase', { timeout: 500 }).catch(() => '') ?? '';
  if (tvPhase.includes(':final:')) break;
  let acted = false;
  for (const [i, p] of phones.entries()) {
    await answerDeals(p).catch(() => {});
    const did = await move(p, i).catch(e => { const m = (e as Error).message; if (!/detached|Timeout|not visible|intercepts/.test(m)) errors.push(`move ${i}: ${m.split('\n')[0]}`); return null; });
    if (!did) continue;
    acted = true;
    if (!seen.has(did)) { seen.add(did); await snap(p, `phone${i}-${did}`); }
  }
  if (!rolesShot && await phones[2].getByRole('button', { name: /^Role/ }).count()) {
    rolesShot = true;
    await phones[2].getByRole('button', { name: /^Role/ }).click(); await phones[2].waitForTimeout(500); await snap(phones[2], 'phone-role');
    await phones[2].getByRole('button', { name: 'Close' }).last().click();
    await phones[3].getByRole('button', { name: /^Accuse/ }).click(); await phones[3].waitForTimeout(400);
    await phones[3].locator('[role=dialog] .tile').first().click(); await phones[3].locator('[role=dialog] .tile').nth(7).click();
    await snap(phones[3], 'phone-accuse'); await phones[3].getByRole('button', { name: / is The / }).click().catch(() => {});
  }
  const h = await tv.locator('h1').first().textContent({ timeout: 300 }).catch(() => '');
  const k = `tv:${tvPhase}`;
  if (!seen.has(k)) { seen.add(k); await tv.waitForTimeout(1200); await snap(tv, `tv-${h}-${tvPhase.split(':').slice(1).join('-')}`.slice(0, 60)); await snap(phones[0], `phone0-${h}-${tvPhase.split(':')[1]}`.slice(0, 50)); }
  // reveals run long; after a look, the host moves the show on
  if (await tv.getByText('The payout').count() || tvPhase.includes(':scores:')) {
    if (tvPhase.includes(':reveal:')) { await snap(tv, `tv-${h}-payout`); await snap(phones[1], `phone1-${h}-result`); }
    await host.getByRole('button', { name: 'Host controls' }).click().catch(() => {});
    await host.getByRole('button', { name: 'Next', exact: true }).click().catch(() => {});
    acted = true;
  }
  if (!acted) { if (++idle > 120) { errors.push('stuck'); await snap(tv, 'stuck-tv'); await snap(phones[0], 'stuck-phone'); break; } await tv.waitForTimeout(500); } else idle = 0;
}
for (let k = 0; k < 7; k++) { await tv.waitForTimeout(5500); await snap(tv, `tv-finale-${k}`); }
await snap(phones[0], 'phone0-final'); await snap(phones[1], 'phone1-final');
console.log('steps seen:', [...seen].join(' | '));
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no page errors');
await browser.close(); srv.kill();
process.exit(errors.filter(e => !e.startsWith('move')).length ? 1 : 0);

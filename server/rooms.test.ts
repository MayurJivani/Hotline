import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';
import { io as connect, type Socket } from 'socket.io-client';
import type { View } from '../shared/types';

const data = mkdtempSync(join(tmpdir(), 'hotline-test-'));
const SECRET = 'test-secret';
let base = '', close = () => {};
const open: Socket[] = [];

beforeAll(async () => {
  Object.assign(process.env, { PORT: '0', HOTLINE_DATA: data, CLUB_COOKIE_SECRET: SECRET, REJOIN_ASK_MS: '1500' });
  const { server, io } = await import('./index');
  if (!server.listening) await new Promise(r => server.once('listening', r));
  base = `http://localhost:${(server.address() as { port: number }).port}`;
  close = () => { io.close(); server.close(); };
});
afterAll(() => { open.forEach(s => s.disconnect()); close(); rmSync(data, { recursive: true, force: true }); });

type Reply = { ok?: true; error?: string; room?: string; token?: string; pending?: true };
async function phone(cookie?: string) {
  const s = connect(base, { transports: ['websocket'], forceNew: true, extraHeaders: cookie ? { cookie } : undefined });
  open.push(s);
  let last: View | null = null;
  s.on('state', (v: View) => (last = v));
  await new Promise<void>(r => s.once('connect', () => r()));
  const call = (ev: string, p: object) => new Promise<Reply>(r => s.emit(ev, p, r));
  const seat = () => new Promise<Reply>(r => s.once('seat', r));
  return { s, call, seat, view: () => last, gone: () => { s.disconnect(); return new Promise(r => setTimeout(r, 100)); } };
}
const settle = () => new Promise(r => setTimeout(r, 50));
// what club.finish() sets: an HMAC-signed sub in an httpOnly cookie
const clubId = (sub: string, secret = SECRET) => `hotline_club_id=${Buffer.from(sub).toString('base64url')}.${createHmac('sha256', secret).update(sub).digest('base64url')}`;
// the old page-readable cookie, which anyone can write
const unsigned = (sub: string, name: string) => `hotline_club=${encodeURIComponent(JSON.stringify({ sub, name }))}`;

describe('seats survive a lost connection', () => {
  it('a name on a new device only asks; the host decides, and reconnect or expiry cancels', async () => {
    const host = await phone();
    const { room, token: hostToken } = await host.call('create', { name: 'Vera' });
    const bob = await phone(), cid = await phone(), dee = await phone();
    const bobJoin = await bob.call('join', { room, name: 'Bob' });
    await cid.call('join', { room, name: 'Cid' });
    await dee.call('join', { room, name: 'Dee' });
    expect((await host.call('act', { type: 'start' })).ok).toBe(true);
    await settle();
    const bobId = bob.view()!.me!;
    const cash = bob.view()!.game!.me;

    // a connected seat is never stolen by its name
    const thief = await phone();
    expect((await thief.call('join', { room, name: 'bob' })).error).toBeTruthy();

    // same device: the saved token still resumes silently
    await bob.gone();
    expect(host.view()!.players.find(x => x.id === bobId)!.connected).toBe(false);
    const back = await phone();
    expect((await back.call('resume', { room, token: bobJoin.token })).ok).toBe(true);
    await settle();
    expect(back.view()!.me).toBe(bobId);
    expect(back.view()!.game!.me).toEqual(cash);

    // new device, same name: only a request, nothing private, seat still empty
    await back.gone();
    const other = await phone();
    const ask = await other.call('join', { room, name: 'BOB' });
    expect(ask).toEqual({ ok: true, pending: true });
    await settle();
    expect(other.view()).toBeNull();
    expect(host.view()!.asks).toEqual([{ id: bobId, name: 'Bob' }]);
    expect(cid.view()!.asks).toBeUndefined();
    expect(host.view()!.players.find(x => x.id === bobId)!.connected).toBe(false);
    // one request per seat
    expect((await (await phone()).call('join', { room, name: 'Bob' })).error).toMatch(/already asked/);
    // only the host answers
    expect((await cid.call('act', { type: 'admit', target: bobId, allow: true })).error).toBeTruthy();

    // Allow: fresh token, same private state, the old token is dead
    const got = other.seat();
    expect((await host.call('act', { type: 'admit', target: bobId, allow: true })).ok).toBe(true);
    const given = await got;
    expect(given.token).toBeTruthy();
    expect(given.token).not.toBe(bobJoin.token);
    await settle();
    expect(other.view()!.me).toBe(bobId);
    expect(other.view()!.game!.me).toEqual(cash);
    expect(host.view()!.asks).toBeUndefined();
    expect((await (await phone()).call('resume', { room, token: bobJoin.token })).error).toBeTruthy();

    // Deny: told no, sees nothing
    await other.gone();
    const denied = await phone();
    expect((await denied.call('join', { room, name: 'Bob' })).pending).toBe(true);
    const no = denied.seat();
    expect((await host.call('act', { type: 'admit', target: bobId, allow: false })).ok).toBe(true);
    expect((await no).error).toMatch(/said no/);
    expect(denied.view()).toBeNull();

    // the seat connects again meanwhile: the request is cancelled
    const late = await phone();
    expect((await late.call('join', { room, name: 'Bob' })).pending).toBe(true);
    const cancelled = late.seat();
    const mine = await phone();
    expect((await mine.call('resume', { room, token: given.token })).ok).toBe(true);
    expect((await cancelled).error).toMatch(/back in play/);
    await settle();
    expect(late.view()).toBeNull();
    expect(host.view()!.asks).toBeUndefined();

    // nobody answers: the request expires
    await mine.gone();
    const slow = await phone();
    expect((await slow.call('join', { room, name: 'Bob' })).pending).toBe(true);
    expect((await slow.seat()).error).toMatch(/Nobody let you back in/);
    await settle();
    expect(host.view()!.asks).toBeUndefined();
    expect(host.view()!.players.length).toBe(4);

    // the host reloads and keeps host
    await host.gone();
    const host2 = await phone();
    expect((await host2.call('resume', { room, token: hostToken })).ok).toBe(true);
    await settle();
    expect(host2.view()!.host).toBe(host2.view()!.me);
  });

  it('a dropped host with nobody to approve cannot be claimed by name', async () => {
    const host = await phone();
    const { room } = await host.call('create', { name: 'Solo' });
    await host.gone();
    expect((await (await phone()).call('join', { room, name: 'Solo' })).error).toMatch(/Nobody is here/);
  });

  it('a verified Club account reclaims silently; an unsigned or forged Club cookie does not', async () => {
    const host = await phone();
    const { room } = await host.call('create', { name: 'Host' });
    const ann = await phone(clubId('club-ann'));
    const first = await ann.call('join', { room, name: 'Ann' });
    const annId = ann.view()!.me;
    await ann.gone();
    expect(host.view()!.players.find(p => p.id === annId)?.connected).toBe(false);

    const stranger = await phone(clubId('club-zed'));
    expect((await stranger.call('join', { room, name: 'Annie' })).token).not.toBe(first.token);
    const page = await phone(unsigned('club-ann', 'Ann'));
    expect((await page.call('join', { room, name: 'Ann B' })).token).not.toBe(first.token);
    const forged = await phone(clubId('club-ann', 'wrong-secret'));
    expect((await forged.call('join', { room, name: 'Ann C' })).token).not.toBe(first.token);
    expect(host.view()!.players.find(p => p.id === annId)?.connected).toBe(false);

    const laptop = await phone(clubId('club-ann'));
    expect((await laptop.call('join', { room, name: 'Ann D' })).token).toBe(first.token);
    await settle();
    expect(laptop.view()!.me).toBe(annId);
  });
});

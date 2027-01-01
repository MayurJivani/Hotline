import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io as connect, type Socket } from 'socket.io-client';
import type { View } from '../shared/types';

const data = mkdtempSync(join(tmpdir(), 'hotline-test-'));
let base = '', close = () => {};
const open: Socket[] = [];

beforeAll(async () => {
  Object.assign(process.env, { PORT: '0', HOTLINE_DATA: data });
  const { server, io } = await import('./index');
  if (!server.listening) await new Promise(r => server.once('listening', r));
  base = `http://localhost:${(server.address() as { port: number }).port}`;
  close = () => { io.close(); server.close(); };
});
afterAll(() => { open.forEach(s => s.disconnect()); close(); rmSync(data, { recursive: true, force: true }); });

type Reply = { ok?: true; error?: string; room?: string; token?: string };
async function phone(cookie?: string) {
  const s = connect(base, { transports: ['websocket'], forceNew: true, extraHeaders: cookie ? { cookie } : undefined });
  open.push(s);
  let last: View | null = null;
  s.on('state', (v: View) => (last = v));
  await new Promise<void>(r => s.once('connect', () => r()));
  const call = (ev: string, p: object) => new Promise<Reply>(r => s.emit(ev, p, r));
  return { s, call, view: () => last!, gone: () => { s.disconnect(); return new Promise(r => setTimeout(r, 100)); } };
}
const settle = () => new Promise(r => setTimeout(r, 50));
const club = (sub: string, name: string) => `hotline_club=${encodeURIComponent(JSON.stringify({ sub, name }))}`;

describe('seats survive a lost connection', () => {
  it('rejoins mid-game by token, or by name only while the seat is disconnected', async () => {
    const host = await phone();
    const { room, token: hostToken } = await host.call('create', { name: 'Vera' });
    const bob = await phone(), cid = await phone(), dee = await phone();
    const bobJoin = await bob.call('join', { room, name: 'Bob' });
    await cid.call('join', { room, name: 'Cid' });
    await dee.call('join', { room, name: 'Dee' });
    expect((await host.call('act', { type: 'start' })).ok).toBe(true);
    await settle();
    const bobId = bob.view().me!;
    const cash = bob.view().game!.me;

    // a connected seat is never stolen by its name
    const thief = await phone();
    expect((await thief.call('join', { room, name: 'bob' })).error).toBeTruthy();

    // closed tab: seat stays, marked disconnected, and the token brings back the same seat
    await bob.gone();
    const p = host.view().players.find(x => x.id === bobId)!;
    expect(p.connected).toBe(false);
    const back = await phone();
    expect((await back.call('resume', { room, token: bobJoin.token })).ok).toBe(true);
    await settle();
    expect(back.view().me).toBe(bobId);
    expect(back.view().game!.me).toEqual(cash);

    // new device, no token: same code and name reclaims the disconnected seat
    await back.gone();
    const other = await phone();
    const again = await other.call('join', { room, name: 'BOB' });
    expect(again.token).toBe(bobJoin.token);
    await settle();
    expect(other.view().me).toBe(bobId);
    expect(other.view().players.length).toBe(4);

    // the host reloads and keeps host
    await host.gone();
    const host2 = await phone();
    expect((await host2.call('resume', { room, token: hostToken })).ok).toBe(true);
    await settle();
    expect(host2.view().host).toBe(host2.view().me);
  });

  it('a lobby seat closed by accident stays; the same Club account reclaims it under any name', async () => {
    const host = await phone();
    const { room } = await host.call('create', { name: 'Host' });
    const ann = await phone(club('club-ann', 'Ann'));
    const first = await ann.call('join', { room, name: 'Ann' });
    const annId = ann.view().me;
    await ann.gone();
    expect(host.view().players.find(p => p.id === annId)?.connected).toBe(false);

    const stranger = await phone(club('club-zed', 'Zed'));
    expect((await stranger.call('join', { room, name: 'Annie' })).token).not.toBe(first.token);
    const laptop = await phone(club('club-ann', 'Ann'));
    expect((await laptop.call('join', { room, name: 'Ann B' })).token).toBe(first.token);
  });
});

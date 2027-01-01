import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import { generateKeyPairSync, sign, randomUUID } from 'node:crypto';
import { createClubSso, STATE_COOKIE } from './club-sso.js';
import { clubRoutes, clubSub, CLUB_COOKIE, CLUB_ID_COOKIE } from './club';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const CLUB = 'https://club.test';
let srv: Server;
let base = '';

beforeAll(async () => {
  const app = express();
  app.use(clubRoutes(createClubSso({
    client: 'hotline', publicUrl: 'http://localhost:1', clubUrl: CLUB,
    fetchKeys: async () => ({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] }),
  })));
  srv = app.listen(0);
  await new Promise(r => srv.once('listening', r));
  base = `http://localhost:${(srv.address() as { port: number }).port}`;
});
afterAll(() => { srv.close(); });

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(nonce: string) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'EdDSA', kid: 'k1' })}.${b64({ iss: CLUB, aud: 'hotline', sub: 'u-1', email: 'a@b.c', name: 'Vera', nonce, iat: now, exp: now + 120, jti: randomUUID() })}`;
  return `${body}.${sign(null, Buffer.from(body), privateKey).toString('base64url')}`;
}
const get = (path: string, cookie = '') => fetch(base + path, { redirect: 'manual', headers: { cookie } });

describe('club sign-in', () => {
  it('hands the Club name to the room it started from, and refuses a forged state', async () => {
    const res = await get('/auth/club/start?return=%2FWXYZ');
    const url = new URL(res.headers.get('location')!);
    expect(url.origin + url.pathname).toBe(`${CLUB}/sso/authorize`);
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:1/auth/club/callback');
    const state = url.searchParams.get('state')!;
    const kept = res.headers.getSetCookie().find(c => c.startsWith('club_return='))!.split(';')[0];

    const ok = await get(`/auth/club/callback?state=${state}&token=${token(state)}`, `${STATE_COOKIE}=${state}; ${kept}`);
    expect(ok.headers.get('location')).toBe('/WXYZ?club=ok');
    const mine = ok.headers.getSetCookie().find(c => c.startsWith(CLUB_COOKIE + '='))!;
    expect(JSON.parse(decodeURIComponent(mine.split(';')[0].slice(CLUB_COOKIE.length + 1)))).toEqual({ name: 'Vera' });
    const id = ok.headers.getSetCookie().find(c => c.startsWith(CLUB_ID_COOKIE + '='))!;
    expect(id).toMatch(/HttpOnly/);
    const pair = id.split(';')[0];
    expect(clubSub(pair)).toBe('u-1');
    // a page-readable or tampered cookie proves nothing
    expect(clubSub(`${CLUB_COOKIE}=${encodeURIComponent(JSON.stringify({ sub: 'u-1', name: 'Vera' }))}`)).toBeUndefined();
    expect(clubSub(`${CLUB_ID_COOKIE}=${Buffer.from('u-2').toString('base64url')}.${pair.split('.')[1]}`)).toBeUndefined();
    expect(clubSub(`${CLUB_ID_COOKIE}=${Buffer.from('u-1').toString('base64url')}`)).toBeUndefined();

    const bad = await get(`/auth/club/callback?state=${state}&token=${token(state)}`, `${STATE_COOKIE}=${'x'.repeat(32)}; club_return=%2F%2Fevil.test`);
    expect(bad.headers.get('location')).toBe('/?club=failed');
    expect(bad.headers.getSetCookie().some(c => c.startsWith('hotline_club'))).toBe(false);
  });
});

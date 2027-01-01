import { Router } from 'express';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { STATE_COOKIE, type createClubSso } from './club-sso.js';

/** Readable by the page: HOTLINE has no server session, so the join form takes the Club name from here. Never trusted. */
export const CLUB_COOKIE = 'hotline_club';
/** httpOnly, HMAC-signed Club sub set only after club.finish() verified it; the only proof a seat reclaim trusts. */
export const CLUB_ID_COOKIE = 'hotline_club_id';
// shortcut: random per boot, signed cookies die on restart; set CLUB_COOKIE_SECRET to keep them
const SECRET = process.env.CLUB_COOKIE_SECRET || randomBytes(32);
const mac = (sub: string) => createHmac('sha256', SECRET).update(sub).digest('base64url');
const RETURN_COOKIE = 'club_return';
// Only home or a room link, so the callback can never redirect off-site.
const safeReturn = (p: unknown) => (typeof p === 'string' && /^\/([A-Za-z]{4})?$/.test(p) ? p : '/');

const readCookie = (header: string | undefined, name: string) => {
  const v = header?.split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1);
  return v === undefined ? undefined : decodeURIComponent(v);
};

/** The verified Club account this browser signed in with, from the signed handshake cookie; anything else is undefined. */
export const clubSub = (cookie: string | undefined) => {
  const [b, m] = (readCookie(cookie, CLUB_ID_COOKIE) ?? '').split('.');
  if (!b || !m) return undefined;
  const sub = Buffer.from(b, 'base64url').toString(), want = Buffer.from(mac(sub)), got = Buffer.from(m);
  return sub && got.length === want.length && timingSafeEqual(got, want) ? sub : undefined;
};

/** GET /auth/club/start and /auth/club/callback (Club SSO.md, room-only game). */
export function clubRoutes(club: ReturnType<typeof createClubSso>) {
  const r = Router();
  // The browser reaches us through PUBLIC_URL; behind Caddy req.protocol is plain http.
  const secure = club.callback.startsWith('https:');
  const short = { httpOnly: true, secure, sameSite: 'lax', path: '/auth/club' } as const;

  r.get('/auth/club/start', (req, res) => {
    const { url, state } = club.start();
    res.cookie(STATE_COOKIE, state, { ...short, maxAge: 600_000 });
    res.cookie(RETURN_COOKIE, safeReturn(req.query.return), { ...short, maxAge: 600_000 });
    res.redirect(url);
  });

  r.get('/auth/club/callback', async (req, res) => {
    res.clearCookie(STATE_COOKIE, short);
    res.clearCookie(RETURN_COOKIE, short);
    const back = safeReturn(readCookie(req.headers.cookie, RETURN_COOKIE));
    try {
      const p = await club.finish(req.query, readCookie(req.headers.cookie, STATE_COOKIE));
      res.cookie(CLUB_COOKIE, JSON.stringify({ name: p.name ?? '' }), { secure, sameSite: 'lax', maxAge: 30 * 86400_000, path: '/' });
      res.cookie(CLUB_ID_COOKIE, `${Buffer.from(p.sub).toString('base64url')}.${mac(p.sub)}`, { httpOnly: true, secure, sameSite: 'lax', maxAge: 30 * 86400_000, path: '/' });
      res.redirect(`${back}?club=ok`);
    } catch (e) {
      console.warn('club sign-in failed:', (e as Error).message);
      res.redirect(`${back}?club=failed`);
    }
  });
  return r;
}

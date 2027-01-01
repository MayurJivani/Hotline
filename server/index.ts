import express from 'express';
import { createServer } from 'node:http';
import { randomUUID, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
import { Server, type Socket } from 'socket.io';
import * as E from '../shared/engine';
import { clubRoutes, clubSub } from './club';
import { createClubSso } from './club-sso.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.HOTLINE_DATA ?? join(root, 'data');
const FILE = join(DATA, 'rooms.json');
const PORT = Number(process.env.PORT ?? 4561);
const HOST_GRACE_MS = Number(process.env.HOST_GRACE_MS ?? 30_000);
const ASK_MS = Number(process.env.REJOIN_ASK_MS ?? 120_000);
const ROOM_TTL_MS = 12 * 3600_000;
// Secrets come from a CSPRNG so nobody can predict a deal from earlier ones.
const rng: E.Rng = () => randomInt(0, 2 ** 48 - 1) / (2 ** 48 - 1);

type Stored = E.Room & { touched: number };
const rooms = new Map<string, Stored>();
mkdirSync(DATA, { recursive: true });
if (existsSync(FILE)) {
  for (const r of JSON.parse(readFileSync(FILE, 'utf8')) as Stored[]) {
    r.players.forEach(p => (p.connected = false)); // sockets died with the old process
    rooms.set(r.code, r);
  }
}

let saveTimer: NodeJS.Timeout | null = null;
const save = () => {
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    const cutoff = Date.now() - ROOM_TTL_MS;
    for (const [k, r] of rooms) if (r.touched < cutoff) rooms.delete(k);
    writeFileSync(FILE + '.tmp', JSON.stringify([...rooms.values()]), { mode: 0o600 });
    renameSync(FILE + '.tmp', FILE);
  }, 250);
};

const app = express();
app.disable('x-powered-by');
app.use((_q, s, next) => {
  s.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
  // data: images: the halftone and grain textures in CSS
  s.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
  s.setHeader('X-Content-Type-Options', 'nosniff');
  s.setHeader('Referrer-Policy', 'same-origin'); // the room code is in the path
  next();
});
const server = createServer(app);
// drawings are the biggest message: 12k points of three-digit numbers
const io = new Server(server, { maxHttpBufferSize: 100_000, cors: process.env.NODE_ENV === 'production' ? undefined : { origin: true } });

app.get('/healthz', (_q, s) => { s.json({ ok: true }); });
// PUBLIC_URL is the origin the browser sees; in dev that is Vite, which proxies /auth/club here.
app.use(clubRoutes(createClubSso({ client: 'hotline', publicUrl: process.env.PUBLIC_URL ?? 'http://localhost:5194', clubUrl: process.env.CLUB_URL || undefined })));
const dist = join(root, 'dist');
if (existsSync(dist)) {
  app.use('/assets', express.static(join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist, { maxAge: 0, index: false }));
  app.get(/.*/, (q, s, next) => extname(q.path) ? next() : s.sendFile(join(dist, 'index.html')));
}

interface Seat { room: string; pid: string | null; hits: number[]; misses: number; ip: string | null }
const seat = (s: Socket) => s.data as Seat;

/** A new device asking for a dropped seat by name, keyed room:pid so a seat has one at most. It sees nothing until the host allows it. */
interface Ask { room: string; pid: string; name: string; sock: string; timer: NodeJS.Timeout }
const asks = new Map<string, Ask>();
function answer(a: Ask, reply: { room?: string; token?: string; error?: string }) {
  clearTimeout(a.timer);
  asks.delete(`${a.room}:${a.pid}`);
  io.sockets.sockets.get(a.sock)?.emit('seat', reply);
}

/** Every device gets only its own view: secrets never go out on a room-wide emit. */
async function broadcast(room: Stored) {
  room.touched = Date.now();
  room.seq++;
  save();
  arm(room);
  const now = Date.now();
  for (const a of asks.values()) if (a.room === room.code && !room.players.some(p => p.id === a.pid && !p.connected)) answer(a, { error: 'That seat is back in play, so your request was dropped.' });
  const open = [...asks.values()].filter(a => a.room === room.code).map(a => ({ id: a.pid, name: a.name }));
  for (const s of await io.in(room.code).fetchSockets()) {
    const pid = (s.data as Seat).pid;
    s.emit('state', { ...E.view(room, pid, now), ...(open.length > 0 && pid === room.host && { asks: open }) });
  }
}

function place(s: Socket, room: Stored, pid: string | null) {
  const prev = seat(s).room;
  if (prev && prev !== room.code) s.leave(prev);
  Object.assign(s.data, { room: room.code, pid });
  s.join(room.code);
  broadcast(room);
}

/** The host's answer to an Ask. Allow hands over the seat under a fresh token, so the old device's token dies. */
function admit(room: Stored, pid: string, target: unknown, allow: boolean) {
  if (room.host !== pid) throw new E.RuleError('Only the host can do that.');
  const ask = asks.get(`${room.code}:${String(target)}`) ?? (() => { throw new E.RuleError('That request is gone.'); })();
  const s = io.sockets.sockets.get(ask.sock), p = room.players.find(q => q.id === ask.pid);
  if (!allow || !s || !p) return answer(ask, { error: 'The host said no.' });
  p.token = randomUUID();
  p.connected = true;
  answer(ask, { room: room.code, token: p.token });
  place(s, room, p.id);
}

const timers = new Map<string, NodeJS.Timeout>();
function arm(room: Stored) {
  const at = E.deadline(room.game);
  clearTimeout(timers.get(room.code));
  if (at === null) return void timers.delete(room.code);
  timers.set(room.code, setTimeout(() => { if (E.tick(room, Date.now(), rng)) broadcast(room); else arm(room); }, Math.max(0, at - Date.now()) + 30));
}
rooms.forEach(arm);

const hostTimers = new Map<string, NodeJS.Timeout>();
function watchHost(room: Stored) {
  clearTimeout(hostTimers.get(room.code));
  hostTimers.set(room.code, setTimeout(() => { const h = room.host; E.rehost(room); if (room.host !== h) broadcast(room); }, HOST_GRACE_MS));
}

/** A lobby with nobody left in it is gone, so its code frees up. */
function sink(room: Stored) {
  if (room.game || room.players.length || rooms.get(room.code) !== room) return;
  rooms.delete(room.code);
  clearTimeout(timers.get(room.code)); clearTimeout(hostTimers.get(room.code));
  save();
}

const newCode = () => { let c; do c = E.roomCode(rng); while (rooms.has(c)); return c; };
const clean = (v: unknown) => String(v ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
type Ack = (r: unknown) => void;
const RATE = { window: 10_000, max: 60 }, MAX_MISSES = 8;

/** The caller's address. Behind Caddy on loopback, Cloudflare's header is trustworthy only then. */
function clientIp(s: Socket) {
  const raw = s.handshake.address;
  if (raw === '127.0.0.1' || raw === '::1' || raw === '::ffff:127.0.0.1') return String(s.handshake.headers['cf-connecting-ip'] ?? '').trim() || null;
  return raw || null;
}
function perAddress(window: number, max: number) {
  const seen = new Map<string, number[]>();
  const recent = (ip: string) => (seen.get(ip) ?? []).filter(t => t > Date.now() - window);
  setInterval(() => { for (const ip of seen.keys()) { const a = recent(ip); if (a.length) seen.set(ip, a); else seen.delete(ip); } }, window).unref();
  return { add: (ip: string) => void seen.set(ip, [...recent(ip), Date.now()]), full: (ip: string) => recent(ip).length >= max };
}
// Wrong codes cost the address, generously: a whole party shares one public address.
const codeMisses = perAddress(10 * 60_000, 60);
const creates = perAddress(10 * 60_000, 30), MAX_ROOMS = 10_000;
/** A blocked address still reaches a room its own party is already in, so the TV and late phones get in. */
async function gated(ip: string | null, room: Stored | undefined) {
  if (!ip || !codeMisses.full(ip)) return false;
  return !room || !(await io.in(room.code).fetchSockets()).some(s => (s.data as Seat).ip === ip);
}

io.on('connection', socket => {
  socket.data = { room: '', pid: null, hits: [], misses: 0, ip: clientIp(socket) } satisfies Seat;

  const handle = (fn: (p: any) => unknown) => async (payload: any, ack?: Ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const s = seat(socket), now = Date.now();
    s.hits = s.hits.filter(t => t > now - RATE.window);
    // live drawing sends often; it is cheap and bounded, so it does not spend the budget
    if (fn !== inkFn && s.hits.push(now) > RATE.max) return reply({ error: 'Slow down, hotshot.' });
    try { reply({ ok: true, ...((await fn(payload && typeof payload === 'object' ? payload : {})) as object) }); }
    catch (e) {
      if (e instanceof E.RuleError) return reply({ error: e.message });
      console.error(e);
      reply({ error: 'The line crackled. Try again.' });
    }
  };
  const miss = (msg: string): never => {
    const { ip } = seat(socket);
    if (ip) codeMisses.add(ip);
    if (++seat(socket).misses > MAX_MISSES) setTimeout(() => socket.disconnect(true), 10);
    throw new E.RuleError(msg);
  };
  const find = async (code: unknown, msg: string) => {
    const room = rooms.get(clean(code));
    if (await gated(seat(socket).ip, room)) throw new E.RuleError('Too many wrong codes from this network. Wait a few minutes.');
    return room ?? miss(msg);
  };
  const enter = (room: Stored, pid: string | null) => place(socket, room, pid);
  const current = () => rooms.get(seat(socket).room) ?? (() => { throw new E.RuleError('Not on any line.'); })();

  socket.on('create', handle(({ name }) => {
    const { ip } = seat(socket);
    if (rooms.size >= MAX_ROOMS || (ip && creates.full(ip))) throw new E.RuleError('All lines are busy. Wait a few minutes.');
    if (ip) creates.add(ip);
    const room: Stored = { ...E.createRoom(newCode()), touched: Date.now() };
    const pid = randomUUID(), token = randomUUID();
    E.join(room, pid, token, name, rng, clubSub(socket.handshake.headers.cookie));
    rooms.set(room.code, room);
    enter(room, pid);
    return { room: room.code, token };
  }));

  socket.on('join', handle(async ({ room: code, name }) => {
    const room = await find(code, 'No game on that code.');
    const club = clubSub(socket.handshake.headers.cookie), old = E.vacant(room, name, club);
    if (old && club && old.club === club) {
      E.reconnect(room, old.token); enter(room, old.id);
      if (!room.players.find(q => q.id === room.host)?.connected) watchHost(room);
      return { room: room.code, token: old.token };
    }
    if (old) {
      // a name alone proves nothing: someone still at the table has to let this device into the seat
      if (!room.players.some(p => p.connected && p.id !== old.id)) throw new E.RuleError('Nobody is here to let you back in. Use the phone you joined on.');
      const key = `${room.code}:${old.id}`;
      if (asks.has(key)) throw new E.RuleError('Someone already asked for that seat. Wait for the host.');
      const a: Ask = { room: room.code, pid: old.id, name: old.name, sock: socket.id, timer: setTimeout(() => { answer(a, { error: 'Nobody let you back in. Ask the host, then try again.' }); broadcast(room); }, ASK_MS) };
      asks.set(key, a);
      broadcast(room);
      return { pending: true };
    }
    const pid = randomUUID(), token = randomUUID();
    E.join(room, pid, token, name, rng, club);
    enter(room, pid);
    return { room: room.code, token };
  }));

  socket.on('resume', handle(async ({ room: code, token }) => {
    // a valid seat token is no guess, so it gets in even from a gated address
    const known = rooms.get(clean(code));
    const room = known?.players.some(p => p.token === String(token)) ? known : await find(code, 'That game has ended.');
    let p: E.Player;
    try { p = E.reconnect(room, String(token)); } catch (e) { return miss((e as Error).message); }
    enter(room, p.id);
    if (!room.players.find(q => q.id === room.host)?.connected) watchHost(room);
    return { room: room.code };
  }));

  socket.on('watch', handle(async ({ room: code }) => {
    const room = await find(code, 'No game on that code.');
    enter(room, null);
    return { room: room.code };
  }));

  const inkFn = ({ strokes }: { strokes: unknown }) => { const room = current(), pid = seat(socket).pid; if (!pid) throw new E.RuleError('Watchers cannot draw.'); E.ink(room, pid, strokes); broadcast(room); return {}; };
  socket.on('ink', handle(inkFn));

  socket.on('act', handle(({ type, ...a }) => {
    const room = current();
    const pid = seat(socket).pid ?? (() => { throw new E.RuleError('The big screen only watches.'); })();
    const now = Date.now();
    switch (type) {
      case 'avatar': E.setAvatar(room, pid, a.avatar); break;
      case 'rename': E.rename(room, pid, a.name); break;
      case 'settings': E.configure(room, pid, a.settings ?? {}); break;
      case 'kick': E.kick(room, pid, a.target); break;
      case 'admit': admit(room, pid, a.target, !!a.allow); break;
      case 'start': E.start(room, pid, rng, now); break;
      case 'ready': E.ready(room, pid, rng, now); break;
      case 'submit': E.submit(room, pid, a.value, rng, now); break;
      case 'deal': E.propose(room, pid, a); break;
      case 'answer': E.answer(room, pid, a.id, !!a.accept, a.item); break;
      case 'accuse': E.accuse(room, pid, a.target, a.role); break;
      case 'ability': E.ability(room, pid, a.target); break;
      case 'pause': E.pause(room, pid, now); break;
      case 'next': E.hurry(room, pid, !!a.skip, rng, now); break;
      case 'restart': E.restart(room, pid, rng, now); break;
      case 'rematch': E.rematch(room, pid); break;
      case 'leave':
        if (room.game) throw new E.RuleError('No walking out mid-show.');
        E.drop(room, pid); socket.leave(room.code); Object.assign(socket.data, { room: '', pid: null }); sink(room); break;
      default: throw new E.RuleError('Unknown action.');
    }
    broadcast(room);
    return {};
  }));

  socket.on('disconnect', async () => {
    for (const a of asks.values()) if (a.sock === socket.id) { answer(a, {}); const r = rooms.get(a.room); if (r) broadcast(r); }
    const { room: code, pid } = seat(socket);
    const room = rooms.get(code);
    if (!room || !pid) return;
    if ((await io.in(code).fetchSockets()).some(s => (s.data as Seat).pid === pid)) return;
    E.disconnect(room, pid);
    broadcast(room);
    if (room.host === pid) watchHost(room);
  });
});

server.listen(PORT, () => console.log(`HOTLINE listening on :${PORT}`));
export { server, io };

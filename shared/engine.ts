// The whole game, server-authoritative. The server owns a Room; every device gets view(room, pid) and nothing else.
import {
  type Beat, type Board, type Card, type Pid, type Phase, type RoleId, type Settings, type Spec, type StatKey, type Tone, type View,
  type DealView, type PromiseOpt, type Award, type Stroke, type IconId,
  LIMITS, START_CASH, MODES, LENGTHS, ROLES, CHAOS, AVATARS, COLORS, T,
} from './types';
import { CHALLENGES, BY_ID, type ChallengeDef } from './challenges';

export type Rng = () => number;
export class RuleError extends Error {}
const fail = (m: string): never => { throw new RuleError(m); };

export interface Player { id: Pid; token: string; name: string; avatar: number; color: string; connected: boolean; club?: string }
export interface Item extends Card { id: string; worth: number }
export interface Ch {
  id: string; players: Pid[]; stage: number;
  pub: Board; priv: Record<Pid, Board>; data: any;
  inputs: Record<Pid, unknown>[];
  items: Record<Pid, Item[]> | null;
  notes: Record<Pid, string>;
  ink: Record<Pid, Stroke[]>;
  wakeAt: number | null;
  beats: Beat[] | null;
}
interface Deal { id: string; from: Pid; to: Pid; give: number; ask: number; giveItem?: string; askItem?: string; promise?: string; askPromise?: string; pl?: string; apl?: string; status: DealView['status'] }
interface Pact { pid: Pid; to: Pid; promise: string; label: string }
interface Fx { jam: Pid[]; mirror: Record<Pid, Pid>; shield: Record<Pid, Pid>; doubled: Pid[]; bets: { by: Pid; on: Pid }[]; skim: { by: Pid; from: Pid }[]; used: Pid[] }
export interface Game {
  round: number; plan: string[]; phase: Phase; endsAt: number | null; pausedLeft: number | null;
  cash: Record<Pid, number>; team: Record<Pid, number>;
  roles: Record<Pid, RoleId>; uses: Record<Pid, number>; marks: Record<Pid, Pid>; roleNotes: Record<Pid, string>; sweeten: Pid[];
  fx: Fx; ch: Ch; chaos: string | null;
  deals: Deal[]; pacts: Pact[]; dealCount: number; nextId: number;
  accusations: { from: Pid; target: Pid; role: RoleId; round: number }[];
  ready: Pid[];
  stats: Record<Pid, Record<StatKey, number>>;
  recap: { round: number; text: string; tone: Tone }[];
  results: Record<Pid, { delta: number; note?: string }>;
  awards: Award[] | null;
  roleReveal: { pid: Pid; role: RoleId; delta: number; note: string }[] | null;
}
export interface Room {
  code: string; host: Pid | null; players: Player[]; settings: Settings; game: Game | null; seq: number;
  tally: Record<Pid, { name: string; total: number; wins: number }>; match: number;
}


// ---------- small helpers ----------
export const int = (rng: Rng, a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
export const shuffle = <X>(rng: Rng, a: readonly X[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const roomCode = (rng: Rng) => Array.from({ length: 4 }, () => LETTERS[Math.floor(rng() * LETTERS.length)]).join('');
const cleanText = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const STATS: StatKey[] = ['lies', 'trust', 'betray', 'betrayGain', 'betrayed', 'predict', 'deals', 'luck', 'chaos', 'gamble'];
const blankStats = () => Object.fromEntries(STATS.map(k => [k, 0])) as Record<StatKey, number>;

// ---------- the context a challenge works through ----------
export interface Ctx {
  ps: Pid[]; rng: Rng; ch: Ch; g: Game; settings: Settings;
  int(a: number, b: number): number;
  pick<X>(a: readonly X[]): X;
  shuffle<X>(a: readonly X[]): X[];
  name(p: Pid): string;
  in<X = any>(p: Pid, stage?: number): X | undefined;
  cash(p: Pid): number;
  /** random pairs; an odd player out is paired with null (the House) */
  pairs(): [Pid, Pid | null][];
  others(p: Pid): Pid[];
}
export function ctx(room: Room, rng: Rng): Ctx {
  const g = room.game!, ch = g.ch;
  return {
    ps: ch.players, rng, ch, g, settings: room.settings,
    int: (a, b) => int(rng, a, b),
    pick: a => a[Math.floor(rng() * a.length)],
    shuffle: a => shuffle(rng, a),
    name: p => room.players.find(x => x.id === p)?.name ?? 'Someone',
    in: (p, stage = ch.stage) => ch.inputs[stage]?.[p] as any,
    cash: p => g.cash[p] ?? 0,
    pairs() { const s = shuffle(rng, ch.players), r: [Pid, Pid | null][] = []; for (let i = 0; i < s.length; i += 2) r.push([s[i], s[i + 1] ?? null]); return r; },
    others: p => ch.players.filter(x => x !== p),
  };
}

/** What a challenge hands back. Built with the out() helper so every challenge reads the same way. */
export interface Outcome { beats: Beat[]; delta: Record<Pid, number>; notes: Record<Pid, string>; stats: [Pid, StatKey, number][]; recap: { text: string; tone: Tone }[] }
export function out() {
  const o: Outcome = { beats: [], delta: {}, notes: {}, stats: [], recap: [] };
  const api = {
    o,
    add(p: Pid | null | undefined, n: number) { if (p) o.delta[p] = (o.delta[p] ?? 0) + Math.round(n); return api; },
    beat(b: Beat) { o.beats.push(b); return api; },
    say(text: string, tone?: Tone, sub?: string, icon?: IconId) { o.beats.push({ t: 'say', text, tone, sub, icon }); return api; },
    note(p: Pid, s: string) { o.notes[p] = s; return api; },
    stat(p: Pid | null | undefined, k: StatKey, n = 1) { if (p) o.stats.push([p, k, n]); return api; },
    recap(text: string, tone: Tone = 'info') { o.recap.push({ text, tone }); return api; },
  };
  return api;
}

// ---------- input validation (the trust boundary for every decision) ----------
export function check(spec: Spec, v: unknown): unknown {
  const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);
  switch (spec.kind) {
    case 'choice': { const id = String(v); return spec.options.some(o => o.id === id) ? id : fail('Pick one of the options.'); }
    case 'player': {
      const a = Array.isArray(v) ? v.map(String) : [];
      const min = spec.none !== undefined ? 0 : spec.min ?? 1, max = spec.max ?? 1;
      if (a.length < min || a.length > max || new Set(a).size !== a.length || a.some(p => !spec.options.includes(p))) fail('Pick a valid player.');
      return a;
    }
    case 'number': {
      if (!isInt(v) || v < spec.min || v > spec.max || (spec.step && (v - spec.min) % spec.step)) fail(`Pick a number from ${spec.min} to ${spec.max}.`);
      return v;
    }
    case 'allocate': {
      const a = Array.isArray(v) ? v : [];
      if (a.length !== spec.buckets.length || a.some(x => !isInt(x) || x < 0) || a.reduce((s: number, x: number) => s + x, 0) > spec.total) fail(`Spread at most ${spec.total}.`);
      return a;
    }
    case 'text': { const s = cleanText(v, spec.max); return s || fail('Type something first.'); }
    case 'rank': {
      const a = Array.isArray(v) ? v.map(String) : [];
      const ids = spec.items.map(i => i.id);
      if (a.length !== ids.length || new Set(a).size !== a.length || a.some(x => !ids.includes(x))) fail('Put every item in order.');
      return a;
    }
    case 'assign': {
      const a = Array.isArray(v) ? v.map(String) : [];
      if (a.length !== spec.rows.length || a.some(x => !spec.options.some(o => o.id === x))) fail('Fill in every row.');
      return a;
    }
    case 'tap': { if (!isInt(v) || v < -1 || v > 20_000) fail('Bad reaction.'); return v; }
    case 'draw': return checkInk(v);
  }
}
export function checkInk(v: unknown): Stroke[] {
  const a = Array.isArray(v) ? v : fail('Bad drawing.');
  if (a.length > 400) fail('Drawing too big.');
  let pts = 0;
  return a.map((s: any) => {
    const p = Array.isArray(s?.p) ? s.p : [];
    pts += p.length;
    if (pts > 12_000 || p.length % 2 || p.some((n: unknown) => !Number.isInteger(n) || (n as number) < 0 || (n as number) > 1000)) fail('Bad stroke.');
    const c = Number(s.c), w = Number(s.w);
    if (!Number.isInteger(c) || c < 0 || c > 7 || !Number.isInteger(w) || w < 1 || w > 40) fail('Bad stroke.');
    return { c, w, p: p as number[] };
  });
}
/** A decision in words, for wiretaps and reveals. */
export function describe(spec: Spec, v: unknown, name: (p: Pid) => string): string {
  if (v === undefined || v === null) return 'nothing';
  switch (spec.kind) {
    case 'choice': return spec.options.find(o => o.id === v)?.label ?? String(v);
    case 'player': return (v as Pid[]).length ? (v as Pid[]).map(name).join(' & ') : spec.none ?? 'nobody';
    case 'number': return `${spec.unit === '$' ? '$' : ''}${v}`;
    case 'allocate': return spec.buckets.map((b, i) => `${b.label} ${(v as number[])[i]}`).join(', ');
    case 'text': return `"${v}"`;
    case 'rank': return (v as string[]).map(id => spec.items.find(i => i.id === id)?.label).join(' > ');
    case 'assign': return spec.rows.map((r, i) => `${r.label}: ${spec.options.find(o => o.id === (v as string[])[i])?.label}`).join(', ');
    case 'tap': return v === -1 ? 'false start' : `${v} ms`;
    case 'draw': return 'a drawing';
  }
}

// ---------- lobby ----------
export function defaultSettings(): Settings {
  const l = LENGTHS.standard;
  return { mode: 'classic', length: 'standard', rounds: l.rounds, talk: l.talk, decide: l.decide, roles: false, teams: false, chaos: false, tv: true, stakes: 1, picks: null };
}
export function createRoom(code: string): Room {
  return { code, host: null, players: [], settings: defaultSettings(), game: null, seq: 0, tally: {}, match: 0 };
}
export function join(room: Room, id: Pid, token: string, rawName: unknown, rng: Rng, club?: string) {
  const name = cleanText(rawName, LIMITS.name) || fail('Pick a name first.');
  if (room.players.length >= LIMITS.max) fail('This line is full: 24 players at most.');
  if (room.players.some(p => p.name.toLowerCase() === name.toLowerCase())) fail('Someone here already has that name.');
  const taken = new Set(room.players.map(p => p.avatar));
  const free = Array.from({ length: AVATARS }, (_, i) => i).filter(i => !taken.has(i));
  const p: Player = { id, token, name, avatar: free[Math.floor(rng() * free.length)] ?? 0, color: COLORS[room.players.length % COLORS.length], connected: true, ...(club && { club }) };
  room.players.push(p);
  room.host ??= id;
  const g = room.game;
  if (g) { // late arrival: sits in from the next challenge with the poorest player's cash
    g.cash[id] = Math.min(...Object.values(g.cash), START_CASH);
    g.stats[id] = blankStats();
    if (room.settings.teams) g.team[id] = smallestTeam(g);
  }
  return p;
}
export function reconnect(room: Room, token: string) {
  const p = room.players.find(x => x.token === token) ?? fail('Your seat is gone. Join again.');
  p.connected = true;
  return p;
}
/** The seat a player left behind, found by Club account or name from a new device; a connected seat is never handed over. */
export function vacant(room: Room, rawName: unknown, club?: string) {
  const name = cleanText(rawName, LIMITS.name).toLowerCase(), gone = room.players.filter(p => !p.connected);
  return (club && gone.find(p => p.club === club)) || gone.find(p => p.name.toLowerCase() === name);
}
export const disconnect = (room: Room, pid: Pid) => { const p = room.players.find(x => x.id === pid); if (p) p.connected = false; };
export function rehost(room: Room) {
  if (room.players.find(p => p.id === room.host)?.connected) return;
  room.host = room.players.find(p => p.connected)?.id ?? room.host;
}
export function drop(room: Room, pid: Pid) {
  room.players = room.players.filter(p => p.id !== pid);
  if (room.host === pid) room.host = room.players.find(p => p.connected)?.id ?? room.players[0]?.id ?? null;
}
const isHost = (room: Room, pid: Pid) => room.host === pid || fail('Only the host can do that.');

export function setAvatar(room: Room, pid: Pid, a: unknown) {
  const n = Number(a);
  if (!Number.isInteger(n) || n < 0 || n >= AVATARS) fail('Unknown face.');
  if (room.players.some(p => p.id !== pid && p.avatar === n)) fail('Someone already wears that face.');
  room.players.find(p => p.id === pid)!.avatar = n;
}
export function rename(room: Room, pid: Pid, raw: unknown) {
  const name = cleanText(raw, LIMITS.name) || fail('Pick a name first.');
  if (room.players.some(p => p.id !== pid && p.name.toLowerCase() === name.toLowerCase())) fail('Someone here already has that name.');
  room.players.find(p => p.id === pid)!.name = name;
}

export function configure(room: Room, pid: Pid, raw: Record<string, unknown>) {
  isHost(room, pid);
  if (room.game) fail('Settings lock once the show starts.');
  const s = room.settings;
  const clampInt = (v: unknown, a: number, b: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
  if (typeof raw.mode === 'string' && raw.mode in MODES) {
    s.mode = raw.mode as Settings['mode'];
    Object.assign(s, { roles: false, teams: false, chaos: false, picks: null }, MODES[s.mode].set);
    if (s.mode === 'custom') s.picks = CHALLENGES.map(c => c.id);
  }
  if (typeof raw.length === 'string' && (raw.length in LENGTHS || raw.length === 'custom')) {
    s.length = raw.length as Settings['length'];
    if (s.length !== 'custom') Object.assign(s, (({ rounds, talk, decide }) => ({ rounds, talk, decide }))(LENGTHS[s.length]));
  }
  if ('rounds' in raw) { s.rounds = clampInt(raw.rounds, 3, 44, s.rounds); s.length = 'custom'; }
  if ('talk' in raw) { s.talk = clampInt(raw.talk, 15, 300, s.talk); s.length = 'custom'; }
  if ('decide' in raw) { s.decide = clampInt(raw.decide, 10, 120, s.decide); s.length = 'custom'; }
  for (const k of ['roles', 'teams', 'chaos', 'tv'] as const) if (typeof raw[k] === 'boolean') s[k] = raw[k] as boolean;
  if ('stakes' in raw && [0.5, 1, 2].includes(Number(raw.stakes))) s.stakes = Number(raw.stakes);
  if ('picks' in raw) {
    s.picks = raw.picks === null ? null : Array.isArray(raw.picks) ? [...new Set(raw.picks.map(String).filter(id => BY_ID[id]))].slice(0, 44) : s.picks;
    if (s.picks) s.mode = 'custom';
  }
}

export function kick(room: Room, pid: Pid, target: unknown) {
  isHost(room, pid);
  if (target === pid) fail('You cannot remove yourself. Hand over by leaving.');
  if (!room.players.some(p => p.id === target)) fail('No such player.');
  drop(room, String(target));
}

// ---------- the show ----------
export function eligible(n: number) { return CHALLENGES.filter(c => n >= c.min && n <= c.max); }
export function plan(settings: Settings, n: number, rng: Rng): string[] {
  const ok = new Set(eligible(n).map(c => c.id));
  if (settings.picks) {
    const mine = settings.picks.filter(id => ok.has(id));
    return mine.length ? mine.slice(0, settings.rounds) : plan({ ...settings, picks: null }, n, rng);
  }
  // shuffle, then deal so the same kind of mechanic never comes twice in a row
  let pool = shuffle(rng, [...ok]);
  const out: string[] = [];
  while (out.length < settings.rounds) {
    if (!pool.length) pool = shuffle(rng, [...ok]);
    const last = out.at(-1) ? BY_ID[out.at(-1)!].kind : null;
    const i = Math.max(0, pool.findIndex(id => BY_ID[id].kind !== last));
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
function smallestTeam(g: Game) {
  const n = Math.max(...Object.values(g.team), 0) + 1, counts = Array(n).fill(0);
  Object.values(g.team).forEach(t => counts[t]++);
  return counts.indexOf(Math.min(...counts));
}

export function start(room: Room, pid: Pid, rng: Rng, now: number) {
  isHost(room, pid);
  const ps = room.players.map(p => p.id), n = ps.length;
  if (n < LIMITS.min) fail(`Need at least ${LIMITS.min} players.`);
  if (!eligible(n).length) fail('No challenge fits this many players.');
  const s = room.settings;
  const g: Game = {
    round: 0, plan: plan(s, n, rng), phase: 'intro', endsAt: null, pausedLeft: null,
    cash: Object.fromEntries(ps.map(p => [p, START_CASH])), team: {}, roles: {}, uses: {}, marks: {}, roleNotes: {}, sweeten: [],
    fx: blankFx(), ch: null as unknown as Ch, chaos: null,
    deals: [], pacts: [], dealCount: 0, nextId: 1, accusations: [], ready: [],
    stats: Object.fromEntries(ps.map(p => [p, blankStats()])), recap: [], results: {}, awards: null, roleReveal: null,
  };
  if (s.teams) { const k = n <= 9 ? 2 : n <= 15 ? 3 : 4; shuffle(rng, ps).forEach((p, i) => (g.team[p] = i % k)); }
  if (s.roles) {
    const pool = shuffle(rng, Object.keys(ROLES).filter(r => r !== 'mark') as RoleId[]);
    shuffle(rng, ps).forEach((p, i) => { g.roles[p] = pool[i] ?? 'mark'; g.uses[p] = ROLES[g.roles[p]].uses; });
    for (const p of ps) if (g.roles[p] === 'double') g.marks[p] = shuffle(rng, ps.filter(q => q !== p))[0];
  }
  room.game = g;
  begin(room, 0, rng, now);
}
const blankFx = (): Fx => ({ jam: [], mirror: {}, shield: {}, doubled: [], bets: [], skim: [], used: [] });

function begin(room: Room, round: number, rng: Rng, now: number) {
  const g = room.game!, def = BY_ID[g.plan[round]];
  g.round = round;
  g.fx = blankFx(); g.deals = []; g.pacts = []; g.ready = []; g.results = {};
  g.chaos = room.settings.chaos ? CHAOS[Math.floor(rng() * CHAOS.length)].id : null;
  const players = room.players.map(p => p.id).filter(p => p in g.cash);
  g.ch = { id: def.id, players, stage: 0, pub: {}, priv: {}, data: {}, inputs: [], items: null, notes: {}, ink: {}, wakeAt: null, beats: null };
  def.setup(ctx(room, rng));
  phase(g, 'intro', now + T.intro);
}
function phase(g: Game, p: Phase, endsAt: number | null) { g.phase = p; g.endsAt = endsAt; g.ready = []; }
const chaosIs = (g: Game, id: string) => g.chaos === id;
const talkMs = (room: Room, stage: number) => room.settings.talk * 1000 * (chaosIs(room.game!, 'rush') ? 0.5 : 1) * (stage ? 0.5 : 1);
const decideMs = (room: Room) => room.settings.decide * 1000 * (chaosIs(room.game!, 'rush') ? 0.5 : 1) * (BY_ID[room.game!.ch.id].decideX ?? 1);

function enterStage(room: Room, stage: number, now: number, rng: Rng) {
  const g = room.game!, def = BY_ID[g.ch.id];
  g.ch.stage = stage;
  g.ch.inputs[stage] ??= {};
  const talk = stage === 0 ? !def.noTalk : !!def.stageTalk?.[stage];
  if (talk && !chaosIs(g, 'blackout')) return phase(g, 'talk', now + talkMs(room, stage));
  decide(room, now, rng);
}
function decide(room: Room, now: number, rng: Rng) {
  const g = room.game!;
  phase(g, 'decide', now + decideMs(room));
  BY_ID[g.ch.id].decideStart?.(ctx(room, rng), now);
  // a stage nobody has to answer (an imposter who was never caught) closes at once
  if (!owing(room).length) g.endsAt = now;
}

export function specFor(room: Room, pid: Pid, stage = room.game?.ch.stage ?? 0): Spec | null {
  const g = room.game;
  if (!g || !g.ch.players.includes(pid)) return null;
  return BY_ID[g.ch.id].spec(ctx(room, Math.random), pid, stage);
}
/** Who still owes a decision this stage. Live specs (repeat guesses) count as owed until the challenge marks them done. */
function owing(room: Room): Pid[] {
  const g = room.game!, ch = g.ch, here = new Set(room.players.map(p => p.id));
  return ch.players.filter(p => here.has(p) && specFor(room, p) && !(p in (ch.inputs[ch.stage] ?? {})));
}

/** Advance on a timer or because everyone is done. Returns true when anything changed. */
export function tick(room: Room, now: number, rng: Rng): boolean {
  const g = room.game;
  if (!g || g.pausedLeft !== null) return false;
  const def = BY_ID[g.ch.id];
  if (g.ch.wakeAt !== null && now >= g.ch.wakeAt) { g.ch.wakeAt = null; def.wake?.(ctx(room, rng), now); return true; }
  if (g.endsAt === null || now < g.endsAt) return false;
  next(room, now, rng);
  return true;
}
function next(room: Room, now: number, rng: Rng) {
  const g = room.game!, def = BY_ID[g.ch.id];
  switch (g.phase) {
    case 'intro': return Object.keys(g.ch.priv).length ? phase(g, 'secret', now + T.secret) : enterStage(room, 0, now, rng);
    case 'secret': return enterStage(room, 0, now, rng);
    case 'talk': return decide(room, now, rng);
    case 'decide': {
      const stages = def.stages ?? 1;
      def.stageEnd?.(ctx(room, rng), g.ch.stage);
      if (g.ch.stage + 1 < stages) return enterStage(room, g.ch.stage + 1, now, rng);
      resolve(room, rng);
      return phase(g, 'reveal', now + T.beat * g.ch.beats!.length + T.revealTail);
    }
    case 'reveal': return phase(g, 'scores', now + T.scores);
    case 'scores': return g.round + 1 < g.plan.length ? begin(room, g.round + 1, rng, now) : finish(room);
    case 'final': return;
  }
}

/** The deadline the server's timer should wake for. */
export function deadline(g: Game | null): number | null {
  if (!g || g.pausedLeft !== null) return null;
  const xs = [g.endsAt, g.ch.wakeAt].filter((x): x is number => x !== null);
  return xs.length ? Math.min(...xs) : null;
}

// ---------- player actions ----------
const inGame = (room: Room, pid: Pid) => { const g = room.game ?? fail('The show has not started.'); if (!(pid in g.cash)) fail('You are watching this one.'); return g; };

export function ready(room: Room, pid: Pid, rng: Rng, now: number) {
  const g = inGame(room, pid);
  if (g.phase !== 'secret' && g.phase !== 'talk' && g.phase !== 'intro') return;
  if (!g.ready.includes(pid)) g.ready.push(pid);
  const here = room.players.filter(p => p.connected && g.ch.players.includes(p.id)).map(p => p.id);
  if (here.every(p => g.ready.includes(p))) next(room, now, rng);
}

export function submit(room: Room, pid: Pid, value: unknown, rng: Rng, now: number) {
  const g = inGame(room, pid);
  if (g.phase !== 'decide') fail('Not deciding yet.');
  const spec = specFor(room, pid) ?? fail('Nothing to decide this time. Watch the others.');
  const ins = g.ch.inputs[g.ch.stage];
  if (pid in ins) fail('Already locked in.');
  const v = check(spec, value);
  const def = BY_ID[g.ch.id];
  if (spec.kind === 'text' && spec.repeat && def.live) {
    const r = def.live(ctx(room, rng), pid, v as string, now);
    g.ch.notes[pid] = r.note;
    if (r.done) ins[pid] = v;
  } else ins[pid] = v;
  if (spec.kind === 'draw') { g.ch.ink[pid] = v as Stroke[]; def.onInk?.(g.ch, pid); }
  if (!owing(room).length) next(room, now, rng);
}

/** Live ink from a drawing phone: kept per player, shown where the challenge says. */
export function ink(room: Room, pid: Pid, strokes: unknown) {
  const g = inGame(room, pid);
  if (g.phase !== 'decide' || specFor(room, pid)?.kind !== 'draw') fail('Not drawing now.');
  g.ch.ink[pid] = checkInk(strokes);
  BY_ID[g.ch.id].onInk?.(g.ch, pid);
}

// ---------- host controls ----------
export function pause(room: Room, pid: Pid, now: number) {
  isHost(room, pid);
  const g = room.game ?? fail('Nothing to pause.');
  if (g.pausedLeft === null) { g.pausedLeft = g.endsAt === null ? -1 : Math.max(0, g.endsAt - now); if (g.ch.wakeAt) g.ch.wakeAt -= now; }
  else { g.endsAt = g.pausedLeft < 0 ? null : now + g.pausedLeft; if (g.ch.wakeAt) g.ch.wakeAt += now; g.pausedLeft = null; }
}
/** Host's "next": ends talk, skips a reveal, or with skip=true drops the whole challenge unscored. */
export function hurry(room: Room, pid: Pid, skip: boolean, rng: Rng, now: number) {
  isHost(room, pid);
  const g = room.game ?? fail('Nothing to skip.');
  if (g.pausedLeft !== null) fail('Unpause first.');
  if (skip) {
    if (g.phase === 'final') fail('The show is over.');
    if (g.phase === 'reveal' || g.phase === 'scores') return next(room, now, rng), g.phase === 'scores' && next(room, now, rng);
    return g.round + 1 < g.plan.length ? begin(room, g.round + 1, rng, now) : finish(room);
  }
  if (g.phase === 'final') return;
  next(room, now, rng);
}
export function restart(room: Room, pid: Pid, rng: Rng, now: number) { isHost(room, pid); room.game = null; start(room, pid, rng, now); }
/** Back to the lobby with everyone still seated. A tournament keeps its running total. */
export function rematch(room: Room, pid: Pid) {
  isHost(room, pid);
  if (room.settings.mode !== 'tournament') { room.tally = {}; room.match = 0; }
  room.game = null;
}

// ---------- the social layer: deals, promises, accusations, abilities ----------
function promiseOpts(room: Room, pid: Pid, partner: Pid): PromiseOpt[] {
  const g = room.game!;
  // only the stage at hand: later stages are built from this one's answers
  const def = BY_ID[g.ch.id], s = g.ch.stage, out: PromiseOpt[] = [], spec = specFor(room, pid, s);
  if (spec?.kind === 'choice' && !def.privateChoices) for (const o of spec.options) out.push({ id: `${s}:c:${o.id}`, label: `I'll choose ${o.label}` });
  if (spec?.kind === 'player' && spec.options.includes(partner)) out.push({ id: `${s}:p:1`, label: 'I\'ll pick you' }, { id: `${s}:p:0`, label: 'I won\'t pick you' });
  return out;
}
const promiseLabel = (room: Room, pid: Pid, partner: Pid, id?: string) => id ? promiseOpts(room, pid, partner).find(o => o.id === id)?.label ?? null : null;
function pactKept(room: Room, pact: Pact): boolean | null {
  const [s, kind, val] = pact.promise.split(':');
  const v = room.game!.ch.inputs[Number(s)]?.[pact.pid];
  if (v === undefined) return null;
  if (kind === 'c') return v === val;
  const picked = (v as Pid[]).includes(pact.to);
  return val === '1' ? picked : !picked;
}

export function propose(room: Room, pid: Pid, a: Record<string, unknown>) {
  const g = inGame(room, pid);
  if (!['secret', 'talk', 'decide'].includes(g.phase)) fail('Deals happen while the table talks.');
  const to = String(a.to);
  if (to === pid || !g.ch.players.includes(to) || !g.ch.players.includes(pid)) fail('Pick someone in this challenge.');
  if (g.deals.filter(d => d.from === pid && d.status === 'open').length >= LIMITS.deals) fail('Too many open offers. Wait for answers.');
  const money = (v: unknown) => { const n = Math.round(Number(v ?? 0)); return Number.isFinite(n) && n >= 0 && n <= 1000 ? n : fail('Offer between $0 and $1000.'); };
  const give = money(a.give), ask = money(a.ask);
  if (give > Math.max(0, g.cash[pid])) fail('You cannot offer cash you do not have.');
  const items = g.ch.items;
  // you cannot see their stash, so you ask for "one of your items" and they choose which one on accepting
  const giveItem = a.giveItem ? String(a.giveItem) : undefined, askItem = a.askItem ? 'any' : undefined;
  if ((giveItem || askItem) && !items) fail('No items to trade this round.');
  if (giveItem && !items![pid]?.some(i => i.id === giveItem)) fail('You do not hold that item.');
  const promise = a.promise ? String(a.promise) : undefined, askPromise = a.askPromise ? String(a.askPromise) : undefined;
  if (promise && !promiseOpts(room, pid, to).some(o => o.id === promise)) fail('You cannot promise that.');
  if (askPromise && !promiseOpts(room, to, pid).some(o => o.id === askPromise)) fail('They cannot promise that.');
  if (!give && !ask && !giveItem && !askItem && !promise && !askPromise) fail('An empty deal is just small talk.');
  if (a.counter) { const d = g.deals.find(x => x.id === a.counter && x.to === pid && x.status === 'open'); if (d) d.status = 'rejected'; }
  g.deals.push({ id: `d${g.nextId++}`, from: pid, to, give, ask, giveItem, askItem, promise, askPromise, pl: promiseLabel(room, pid, to, promise) ?? undefined, apl: promiseLabel(room, to, pid, askPromise) ?? undefined, status: 'open' });
  g.stats[pid].deals++;
}
export function answer(room: Room, pid: Pid, id: unknown, accept: boolean, item?: unknown) {
  const g = inGame(room, pid);
  const d = g.deals.find(x => x.id === id && x.status === 'open') ?? fail('That offer is gone.');
  if (d.from === pid && !accept) return void (d.status = 'cancelled');
  if (d.to !== pid) fail('Not your offer to answer.');
  if (!accept) return void (d.status = 'rejected');
  if (!['secret', 'talk', 'decide'].includes(g.phase)) fail('Too late: the round is over.');
  if (d.give > g.cash[d.from]) fail('They cannot cover that any more.');
  if (d.ask > Math.max(0, g.cash[d.to])) fail('You cannot cover that.');
  const items = g.ch.items;
  const take = (who: Pid, itemId?: string) => {
    if (!itemId) return null;
    const list = items?.[who] ?? [], i = list.findIndex(x => x.id === itemId);
    return i < 0 ? fail('That item changed hands already.') : i;
  };
  const handOver = d.askItem ? (item ? String(item) : fail('Choose which item to hand over.')) : undefined;
  const gi = take(d.from, d.giveItem), ai = take(d.to, handOver);
  if (ai !== null) items![d.from].push(items![d.to].splice(ai, 1)[0]);
  if (gi !== null) items![d.to].push(items![d.from].splice(items![d.from].findIndex(x => x.id === d.giveItem), 1)[0]);
  d.askItem = handOver;
  g.cash[d.from] += d.ask - d.give; g.cash[d.to] += d.give - d.ask;
  for (const [who, other] of [[d.from, d.to], [d.to, d.from]]) {
    if (g.sweeten.includes(who)) { g.sweeten = g.sweeten.filter(x => x !== who); g.cash[other] += 50; }
    if (g.roles[who] === 'broker') g.cash[who] += 20;
  }
  if (d.promise) g.pacts.push({ pid: d.from, to: d.to, promise: d.promise, label: d.pl ?? 'a promise' });
  if (d.askPromise) g.pacts.push({ pid: d.to, to: d.from, promise: d.askPromise, label: d.apl ?? 'a promise' });
  d.status = 'accepted';
  g.dealCount++;
}

export function accuse(room: Room, pid: Pid, target: unknown, role: unknown) {
  const g = inGame(room, pid);
  if (!room.settings.roles) fail('No secret roles this game.');
  if (g.phase === 'final') fail('Too late to accuse.');
  if (target === pid || !(String(target) in g.cash)) fail('Accuse another player.');
  if (!(String(role) in ROLES)) fail('Unknown role.');
  if (g.accusations.some(a => a.from === pid && a.round === g.round)) fail('One accusation per challenge.');
  if (g.accusations.some(a => a.from === pid && a.target === target)) fail('You already accused them.');
  g.accusations.push({ from: pid, target: String(target), role: role as RoleId, round: g.round });
  g.stats[pid].chaos++;
}

export function ability(room: Room, pid: Pid, rawTarget: unknown) {
  const g = inGame(room, pid);
  const role = g.roles[pid] ?? fail('You have no role.');
  const info = ROLES[role];
  if (!g.uses[pid]) fail('No uses left.');
  if (g.phase !== 'talk' && g.phase !== 'decide') fail('Use it while the table talks or decides.');
  if (g.fx.used.includes(pid)) fail('Once per challenge.');
  if (!g.ch.players.includes(pid)) fail('Sit this one out.');
  const target = info.target === 'self' || info.target === 'none' ? pid : String(rawTarget);
  if (info.target === 'other' && (target === pid || !g.ch.players.includes(target))) fail('Pick another player in this challenge.');
  if (info.target === 'any' && !g.ch.players.includes(target)) fail('Pick a player in this challenge.');
  const name = room.players.find(p => p.id === target)?.name ?? 'them';
  switch (role) {
    case 'scammer': g.fx.skim.push({ by: pid, from: target }); g.roleNotes[pid] = `You will skim $60 from ${name}.`; break;
    case 'gambler': g.fx.bets.push({ by: pid, on: target }); g.roleNotes[pid] = `$50 on ${name} gaining this round.`; break;
    case 'informant': {
      const v = g.ch.inputs[g.ch.stage]?.[target], spec = specFor(room, target);
      if (g.phase !== 'decide' || v === undefined || !spec) { g.roleNotes[pid] = `${name}'s line is silent. Try once they lock in.`; return; }
      g.roleNotes[pid] = `Wiretap: ${name} locked in ${describe(spec, v, p => room.players.find(x => x.id === p)?.name ?? '?')}.`; break;
    }
    case 'saboteur': g.fx.jam.push(target); g.roleNotes[pid] = `${name}'s decision will be thrown out.`; break;
    case 'guardian': g.fx.shield[target] = pid; g.roleNotes[pid] = `${name} is shielded from losses this round.`; break;
    case 'broker': g.sweeten.push(pid); g.roleNotes[pid] = 'Your next deal comes with $50 from the bank for your partner.'; break;
    case 'oracle': g.roleNotes[pid] = `Vision: ${name} is ${ROLES[g.roles[target]]?.name ?? 'nobody special'}.`; break;
    case 'opportunist': g.fx.doubled.push(pid); g.roleNotes[pid] = 'Doubled: this round counts twice for you.'; break;
    case 'double': g.fx.mirror[pid] = target; g.roleNotes[pid] = `You will mirror ${name}'s final decision.`; break;
    case 'mark': fail('The Mark has no ability.');
  }
  g.uses[pid]--;
  g.fx.used.push(pid);
  g.stats[pid].chaos++;
}

// ---------- resolution ----------
function resolve(room: Room, rng: Rng) {
  const g = room.game!, ch = g.ch, def = BY_ID[ch.id], c = ctx(room, rng);
  const name = c.name;
  // abilities that change decisions land first
  for (const p of g.fx.jam) for (const ins of ch.inputs) if (ins) delete ins[p];
  for (const [p, target] of Object.entries(g.fx.mirror)) {
    for (let s = 0; s < ch.inputs.length; s++) {
      const v = ch.inputs[s]?.[target], spec = specFor(room, p, s);
      if (v === undefined || !spec) continue;
      try { ch.inputs[s][p] = check(spec, v); } catch { /* their decision does not fit yours: the mirror cracks */ }
    }
  }
  const o = def.resolve(c);
  const beats = [...o.beats];
  const delta: Record<Pid, number> = {};
  const all = ch.players.filter(p => p in g.cash);
  const mult = room.settings.stakes * (chaosIs(g, 'double') ? 2 : 1) * (chaosIs(g, 'reverse') ? -1 : 1);
  for (const p of all) delta[p] = Math.round((o.delta[p] ?? 0) * mult);
  for (const p of g.fx.doubled) delta[p] = (delta[p] ?? 0) * 2;
  // promises made in deals, checked against what people actually did
  for (const pact of g.pacts) {
    const kept = pactKept(room, pact);
    const label = pact.label;
    if (kept === true) g.stats[pact.pid].trust++;
    if (kept === false) {
      g.stats[pact.pid].lies++; g.stats[pact.pid].betray++; g.stats[pact.to].betrayed++;
      g.stats[pact.pid].betrayGain = Math.max(g.stats[pact.pid].betrayGain, delta[pact.pid] ?? 0);
      beats.push({ t: 'say', tone: 'betray', icon: 'knife', text: `${name(pact.pid)} broke a promise`, sub: `Told ${name(pact.to)} "${label.replace(/^I'll/, 'I will').replace(/^I won't/, 'I will not')}"` });
      g.recap.push({ round: g.round, text: `${name(pact.pid)} promised ${name(pact.to)} "${label}" and did the opposite.`, tone: 'betray' });
    }
  }
  const notes: Record<Pid, string[]> = {};
  const add = (p: Pid, s: string) => (notes[p] ??= []).push(s);
  for (const [p, s] of Object.entries(o.notes)) add(p, s);
  for (const [p, guard] of Object.entries(g.fx.shield)) if ((delta[p] ?? 0) < 0) { add(p, `A Guardian blocked a $${-delta[p]} loss.`); delta[p] = 0; delta[guard] = (delta[guard] ?? 0) + 50; }
  for (const b of g.fx.bets) { const win = (delta[b.on] ?? 0) > 0; delta[b.by] = (delta[b.by] ?? 0) + (win ? 50 : -50); g.stats[b.by].gamble += win ? 50 : -50; if (win) g.stats[b.by].predict++; add(b.by, win ? `Your bet on ${name(b.on)} paid $100.` : `Your bet on ${name(b.on)} lost.`); }
  for (const s of g.fx.skim) { delta[s.from] = (delta[s.from] ?? 0) - 60; delta[s.by] = (delta[s.by] ?? 0) + 60; add(s.from, 'Someone skimmed $60 off you.'); g.stats[s.from].betrayed++; }
  for (const p of g.fx.jam) add(p, 'Your line was jammed: your decision never arrived.');
  const losers = all.filter(p => (delta[p] ?? 0) < 0).length;
  for (const p of all) if (g.roles[p] === 'saboteur' && losers) delta[p] += 15 * losers;
  if (chaosIs(g, 'jackpot')) { const top = [...all].sort((a, b) => (delta[b] ?? 0) - (delta[a] ?? 0))[0]; if (top && (delta[top] ?? 0) > 0) { delta[top] += 100; add(top, 'Jackpot: +$100 for the round\'s biggest win.'); } }
  for (const p of all) g.cash[p] += delta[p] ?? 0;
  if (chaosIs(g, 'robin')) {
    const byCash = [...all].sort((a, b) => g.cash[b] - g.cash[a]), rich = byCash[0], poor = byCash.at(-1)!;
    if (rich !== poor) { g.cash[rich] -= 75; g.cash[poor] += 75; delta[rich] -= 75; delta[poor] += 75; beats.push({ t: 'say', tone: 'gold', icon: 'crown', text: `Robin Hood: ${name(rich)} pays ${name(poor)} $75` }); }
  }
  for (const [p, k, n] of o.stats) if (g.stats[p]) g.stats[p][k] += n;
  for (const r of o.recap) g.recap.push({ round: g.round, ...r });
  const swing = all.reduce((a, b) => (Math.abs(delta[b] ?? 0) > Math.abs(delta[a] ?? 0) ? b : a), all[0]);
  if (swing && Math.abs(delta[swing]) >= 250) g.recap.push({ round: g.round, text: `${name(swing)} ${delta[swing] > 0 ? 'won' : 'lost'} $${Math.abs(delta[swing])} in ${def.name}.`, tone: delta[swing] > 0 ? 'gold' : 'bad' });
  beats.push({ t: 'cash', deltas: all.map(p => ({ pid: p, d: delta[p] ?? 0 })).sort((a, b) => b.d - a.d) });
  ch.beats = beats;
  for (const p of all) g.results[p] = { delta: delta[p] ?? 0, note: notes[p]?.join(' ') };
  for (const d of g.deals) if (d.status === 'open') d.status = 'cancelled';
}

function finish(room: Room) {
  const g = room.game!;
  phase(g, 'final', null);
  const ps = Object.keys(g.cash), name = (p: Pid) => room.players.find(x => x.id === p)?.name ?? '?';
  // role goals and accusations settle before the winner is known
  if (room.settings.roles) {
    const correctOn = (p: Pid) => g.accusations.filter(a => a.target === p && a.role === g.roles[p]);
    const reveal: Game['roleReveal'] = [];
    for (const a of g.accusations) {
      const right = g.roles[a.target] === a.role;
      g.cash[a.from] += right ? 100 : -50;
      if (right && g.roles[a.from] === 'oracle') g.cash[a.from] += 60;
      if (right && g.roles[a.from] === 'mark') g.cash[a.from] += 75;
      if (right) { g.cash[a.target] -= 50; g.stats[a.from].predict++; }
      g.recap.push({ round: a.round, text: `${name(a.from)} accused ${name(a.target)} of being ${ROLES[a.role].name}: ${right ? 'right' : 'wrong'}.`, tone: right ? 'good' : 'bad' });
    }
    const ranked = [...ps].sort((a, b) => g.cash[b] - g.cash[a]);
    for (const p of ps) {
      const role = g.roles[p];
      let d = 0, note = '';
      if (role === 'scammer') { d = correctOn(p).length ? 0 : 150; note = d ? 'Never exposed.' : 'Exposed.'; }
      if (role === 'informant') { d = correctOn(p).length ? 0 : 100; note = d ? 'Stayed in the shadows.' : 'Blown cover.'; }
      if (role === 'opportunist') { d = ranked.indexOf(p) < 3 ? 100 : 0; note = d ? 'Top three.' : 'Missed the top three.'; }
      if (role === 'double') { const m = g.marks[p]; d = ranked.indexOf(m) >= ps.length / 2 ? 200 : 0; note = `Mark: ${name(m)}. ${d ? 'Sunk.' : 'Still afloat.'}`; }
      if (role === 'gambler') note = `Net on bets: $${g.stats[p].gamble}.`;
      if (role === 'saboteur') note = 'Paid by every loss.';
      if (role === 'guardian') note = 'Paid for every save.';
      if (role === 'broker') note = 'Paid for every deal.';
      if (role === 'oracle') note = 'Paid for every right accusation.';
      if (role === 'mark') note = 'Just here for the snacks.';
      g.cash[p] += d;
      reveal.push({ pid: p, role, delta: d, note });
    }
    g.roleReveal = reveal;
  }
  g.awards = awards(room);
  if (room.settings.mode === 'tournament') room.match++;
  const top = [...ps].sort((a, b) => g.cash[b] - g.cash[a])[0];
  for (const p of ps) {
    const t = (room.tally[p] ??= { name: name(p), total: 0, wins: 0 });
    t.name = name(p); t.total += g.cash[p]; if (p === top) t.wins++;
  }
}

function awards(room: Room): Award[] {
  const g = room.game!, ps = Object.keys(g.cash), name = (p: Pid) => room.players.find(x => x.id === p)?.name ?? '?';
  const best = (k: StatKey) => { const p = [...ps].sort((a, b) => g.stats[b][k] - g.stats[a][k])[0]; return p && g.stats[p][k] > 0 ? p : null; };
  const list: [string, string, StatKey, IconId, (n: number) => string][] = [
    ['liar', 'Biggest Liar', 'lies', 'mask', n => `${n} broken promise${n === 1 ? '' : 's'} and bluffs`],
    ['trust', 'Most Trustworthy', 'trust', 'handshake', n => `Kept their word ${n} time${n === 1 ? '' : 's'}`],
    ['betrayal', 'Most Successful Betrayal', 'betrayGain', 'knife', n => `One knife in the back worth $${n}`],
    ['predictor', 'Most Accurate Predictor', 'predict', 'eye', n => `${n} spot-on call${n === 1 ? '' : 's'}`],
    ['negotiator', 'Most Aggressive Negotiator', 'deals', 'gavel', n => `${n} offer${n === 1 ? '' : 's'} on the table`],
    ['lucky', 'Luckiest Player', 'luck', 'star', n => `Fortune smiled ${n} time${n === 1 ? '' : 's'}`],
    ['chaos', 'Most Chaotic Player', 'chaos', 'bolt', n => `${n} acts of pure mischief`],
    ['betrayed', 'Most Betrayed', 'betrayed', 'skull', n => `Stabbed in the back ${n} time${n === 1 ? '' : 's'}`],
    ['gambler', 'Most Successful Gambler', 'gamble', 'dice', n => `$${n} won on risky calls`],
  ];
  const winner = [...ps].sort((a, b) => g.cash[b] - g.cash[a])[0];
  const out: Award[] = [];
  for (const [id, title, k, icon, line] of list) { const p = best(k); if (p) out.push({ id, title, pid: p, icon, line: line(g.stats[p][k]) }); }
  out.push({ id: 'winner', title: 'Grand Champion', pid: winner, icon: 'crown', line: `$${g.cash[winner]} in the bag, ${name(winner)} takes the show` });
  return out;
}

// ---------- what one device may see ----------
export function view(room: Room, me: Pid | null, now: number): View {
  const g = room.game, s = room.settings;
  const players = room.players.map(p => ({
    id: p.id, name: p.name, avatar: p.avatar, color: p.color, connected: p.connected,
    cash: g?.cash[p.id] ?? START_CASH, team: g && s.teams ? g.team[p.id] : undefined,
    ready: g ? g.ready.includes(p.id) : undefined,
    done: g && g.phase === 'decide' ? p.id in (g.ch.inputs[g.ch.stage] ?? {}) : undefined,
  }));
  const base: View = {
    code: room.code, seq: room.seq, now, me, host: room.host, settings: s, players, tally: room.tally, match: room.match,
    catalog: CHALLENGES.map(c => ({ id: c.id, name: c.name, min: c.min, max: c.max, icon: c.icon, kind: c.kind })), game: null,
  };
  if (!g) return base;
  const def = BY_ID[g.ch.id], ch = g.ch, chaos = CHAOS.find(x => x.id === g.chaos) ?? null;
  const reveal = g.phase === 'reveal' || g.phase === 'scores' || g.phase === 'final';
  const owed = g.phase === 'decide' ? ch.players.filter(p => room.players.some(x => x.id === p) && specFor(room, p)) : [];
  base.game = {
    round: g.round, rounds: g.plan.length, phase: g.phase, paused: g.pausedLeft !== null,
    endsAt: g.pausedLeft !== null ? (g.pausedLeft < 0 ? null : now + g.pausedLeft) : g.endsAt,
    chaos: chaos && { name: chaos.name, text: chaos.text },
    ch: { id: def.id, name: def.name, tag: def.tag, rules: def.rules, icon: def.icon, kind: def.kind, talk: def.talk, stage: ch.stage, stages: def.stages ?? 1 },
    board: ch.pub,
    submitted: owed.filter(p => p in (ch.inputs[ch.stage] ?? {})).length, needed: owed.length,
    beats: reveal ? ch.beats : null,
    deals: g.dealCount,
    accusations: g.accusations.map(({ from, target, role }) => ({ from, target, role })),
    awards: g.phase === 'final' ? g.awards : null,
    recap: g.phase === 'final' ? g.recap : null,
    roleReveal: g.phase === 'final' ? g.roleReveal : null,
    me: null,
  };
  if (!me || !(me in g.cash)) return base;
  const spec = g.phase === 'decide' ? specFor(room, me) : null;
  const items = ch.items?.[me] ?? null;
  const card = (id?: string) => id ? Object.values(ch.items ?? {}).flat().find(i => i.id === id) : undefined;
  const pub = (i?: Item): Card | undefined => i && { label: i.label, icon: i.icon, tone: i.tone, sub: i.sub, value: i.value };
  const mine = g.deals.filter(d => d.from === me || d.to === me);
  const partners = ch.players.includes(me) && ['secret', 'talk', 'decide'].includes(g.phase) ? ch.players.filter(p => p !== me) : [];
  base.game.me = {
    secret: ch.priv[me] ?? null,
    spec,
    locked: !!spec && me in (ch.inputs[ch.stage] ?? {}),
    note: ch.notes[me] ?? null,
    result: reveal ? g.results[me] ?? null : null,
    items: items && items.map(i => ({ ...pub(i)!, id: i.id })),
    deals: mine.map(d => ({
      id: d.id, from: d.from, to: d.to, give: d.give, ask: d.ask, status: d.status,
      // an item you are asked for is yours to see; one offered to you shows only once accepted
      giveItem: d.giveItem ? (d.from === me || d.status === 'accepted' ? pub(card(d.giveItem)) : { label: 'A sealed item', icon: 'case' }) : undefined,
      askItem: d.askItem === 'any' ? { label: 'One item of their choice', icon: 'case' } : d.askItem ? pub(card(d.askItem)) : undefined,
      promise: d.pl,
      askPromise: d.apl,
    })),
    promises: Object.fromEntries(partners.map(p => [p, { mine: promiseOpts(room, me, p), theirs: promiseOpts(room, p, me).filter(o => o.id.split(':')[1] === 'p' || promiseOpts(room, me, p).some(m => m.id === o.id)) }])),
    role: g.roles[me] ?? null,
    uses: g.uses[me] ?? 0,
    roleNote: g.roleNotes[me] ?? null,
    mark: g.marks[me] ?? null,
    accused: g.accusations.some(a => a.from === me && a.round === g.round),
    ready: g.ready.includes(me),
  };
  return base;
}
export type { ChallengeDef };

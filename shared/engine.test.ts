import { describe, it, expect } from 'vitest';
import * as E from './engine';
import { CHALLENGES } from './challenges';
import type { Spec } from './types';

/** Deterministic rng so a failure replays. */
const seeded = (s: number): E.Rng => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);

function randomValue(spec: Spec, r: E.Rng): unknown {
  const pick = <X,>(a: X[]) => a[Math.floor(r() * a.length)];
  switch (spec.kind) {
    case 'choice': return pick(spec.options).id;
    case 'player': return spec.none !== undefined && r() < 0.3 ? [] : [pick(spec.options)].slice(0, spec.max ?? 1);
    case 'number': { const step = spec.step ?? 1, n = Math.floor((spec.max - spec.min) / step); return spec.min + Math.floor(r() * (n + 1)) * step; }
    case 'allocate': { const a = spec.buckets.map(() => 0); let left = spec.total; const step = spec.step ?? 1; while (left >= step) { a[Math.floor(r() * a.length)] += step; left -= step; } return a; }
    case 'text': return pick(['A small fish', 'bank robber', 'Casino', 'a kind of hat']);
    case 'rank': return [...spec.items].sort(() => r() - 0.5).map(i => i.id);
    case 'assign': return spec.rows.map(() => pick(spec.options).id);
    case 'tap': return pick([-1, 150, 230, 400]);
    case 'draw': return [{ c: 1, w: 4, p: [10, 10, 500, 500, 990, 20] }];
  }
}

function play(n: number, ids: string[], opts: Partial<import('./types').Settings>, seed: number) {
  const rng = seeded(seed), room = E.createRoom('TEST');
  for (let i = 0; i < n; i++) E.join(room, `p${i}`, `t${i}`, `P${i}`, rng);
  Object.assign(room.settings, { rounds: ids.length, picks: ids, ...opts });
  let now = 1_000_000;
  E.start(room, 'p0', rng, now);
  const ps = room.players.map(p => p.id);
  for (let guard = 0; guard < 2000 && room.game!.phase !== 'final'; guard++) {
    const g = room.game!;
    if (g.phase === 'talk' || g.phase === 'decide') {
      // the social layer: offers, promises, accusations, abilities
      for (const p of ps) {
        const v = E.view(room, p, now).game!.me!;
        if (r(rng) < 0.3) {
          const to = ps[(ps.indexOf(p) + 1) % n], pr = v.promises[to];
          try { E.propose(room, p, { to, give: 10, ask: 0, promise: pr?.mine[0]?.id, askItem: g.ch.items ? true : undefined }); } catch (e) { if (!(e instanceof E.RuleError)) throw e; }
        }
        for (const d of v.deals) if (d.to === p && d.status === 'open') try { E.answer(room, p, d.id, r(rng) < 0.7, g.ch.items?.[p]?.[0]?.id); } catch (e) { if (!(e instanceof E.RuleError)) throw e; }
        if (room.settings.roles && r(rng) < 0.2) try { E.ability(room, p, ps[(ps.indexOf(p) + 2) % n]); } catch (e) { if (!(e instanceof E.RuleError)) throw e; }
        if (room.settings.roles && r(rng) < 0.1) try { E.accuse(room, p, ps[(ps.indexOf(p) + 3) % n], 'scammer'); } catch (e) { if (!(e instanceof E.RuleError)) throw e; }
      }
    }
    if (g.phase === 'decide') {
      for (const p of ps) {
        const spec = E.specFor(room, p);
        if (!spec || room.game!.phase !== 'decide' || p in (room.game!.ch.inputs[room.game!.ch.stage] ?? {})) continue;
        if (r(rng) < 0.1) continue; // someone always dawdles past the timer
        E.submit(room, p, randomValue(spec, rng), rng, now);
      }
    }
    // never a NaN on any screen
    for (const p of [...ps, null]) expect(JSON.stringify(E.view(room, p, now))).not.toMatch(/NaN|undefined/);
    now = (E.deadline(room.game) ?? now) + 1;
    E.tick(room, now, rng);
    if (room.game!.phase === 'decide' && room.game!.ch.wakeAt === null && r(rng) < 0.5) now += 10;
  }
  return room;
}
const r = (rng: E.Rng) => rng();

describe('every challenge plays to the end', () => {
  for (const c of CHALLENGES) for (const n of [4, 5, 9, 16, 24].filter(n => n >= c.min && n <= c.max)) {
    it(`${c.id} with ${n}`, () => {
      const room = play(n, [c.id], { roles: n % 2 === 1, chaos: n === 9, teams: n === 16 }, n * 97 + c.id.length);
      const g = room.game!;
      expect(g.phase).toBe('final');
      for (const v of Object.values(g.cash)) expect(Number.isFinite(v)).toBe(true);
      expect(g.awards!.some(a => a.id === 'winner')).toBe(true);
    });
  }
});

describe('a whole show', () => {
  it('random plan of 12 with roles and chaos', () => {
    const room = play(8, E.plan({ ...E.defaultSettings(), rounds: 12 }, 8, seeded(5)), { roles: true, chaos: true }, 42);
    expect(room.game!.phase).toBe('final');
    expect(room.game!.roleReveal!.length).toBe(8);
  });
  it('plan never repeats a mechanic back to back', () => {
    const p = E.plan({ ...E.defaultSettings(), rounds: 30 }, 6, seeded(9));
    for (let i = 1; i < p.length; i++) expect(CHALLENGES.find(c => c.id === p[i])!.kind).not.toBe(CHALLENGES.find(c => c.id === p[i - 1])!.kind);
  });
  it('there are at least 40 challenges and every one fits 4 to 16 players', () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(40);
    for (const c of CHALLENGES) expect(c.min <= 4 && c.max >= 16).toBe(true);
  });
});

describe('secrets and deals', () => {
  it('a player never sees another player\'s secret card', () => {
    const rng = seeded(3), room = E.createRoom('ABCD');
    for (let i = 0; i < 5; i++) E.join(room, `p${i}`, `t${i}`, `P${i}`, rng);
    Object.assign(room.settings, { picks: ['insider'], rounds: 1 });
    E.start(room, 'p0', rng, 0);
    const ins = room.game!.ch.data.ins;
    const other = ['p0', 'p1', 'p2'].find(p => p !== ins)!;
    const v = JSON.stringify(E.view(room, other, 0));
    expect(v).not.toContain('You are the Insider');
    expect(JSON.stringify(E.view(room, null, 0))).not.toContain('You are the Insider');
  });
  it('a broken promise is caught and counted', () => {
    const rng = seeded(4), room = E.createRoom('ABCD');
    for (let i = 0; i < 4; i++) E.join(room, `p${i}`, `t${i}`, `P${i}`, rng);
    Object.assign(room.settings, { picks: ['grab'], rounds: 1 });
    E.start(room, 'p0', rng, 0);
    E.tick(room, 10_000, rng); // intro -> talk
    E.propose(room, 'p0', { to: 'p1', promise: '0:c:s' });
    E.answer(room, 'p1', room.game!.deals[0].id, true);
    E.tick(room, 10_000 + 76_000, rng); // talk -> decide
    for (const p of ['p0', 'p1', 'p2', 'p3']) E.submit(room, p, p === 'p0' ? 'g' : 's', rng, 90_000);
    expect(room.game!.stats.p0.lies).toBe(1);
    expect(room.game!.stats.p1.betrayed).toBeGreaterThan(0);
    expect(room.game!.ch.beats!.some(b => b.t === 'say' && b.text.includes('broke a promise'))).toBe(true);
  });
  it('a deal cannot spend cash the player does not have, and transfers when accepted', () => {
    const rng = seeded(6), room = E.createRoom('ABCD');
    for (let i = 0; i < 4; i++) E.join(room, `p${i}`, `t${i}`, `P${i}`, rng);
    Object.assign(room.settings, { picks: ['trust'], rounds: 1 });
    E.start(room, 'p0', rng, 0);
    E.tick(room, 10_000, rng);
    expect(() => E.propose(room, 'p0', { to: 'p1', give: 5000 })).toThrow(E.RuleError);
    E.propose(room, 'p0', { to: 'p1', give: 100, ask: 20 });
    E.answer(room, 'p1', room.game!.deals[0].id, true);
    expect(room.game!.cash.p0).toBe(220);
    expect(room.game!.cash.p1).toBe(380);
  });
  it('rejects a decision outside the spec', () => {
    const rng = seeded(8), room = E.createRoom('ABCD');
    for (let i = 0; i < 4; i++) E.join(room, `p${i}`, `t${i}`, `P${i}`, rng);
    Object.assign(room.settings, { picks: ['twothirds'], rounds: 1 });
    E.start(room, 'p0', rng, 0);
    E.tick(room, 10_000, rng); E.tick(room, 100_000, rng);
    expect(room.game!.phase).toBe('decide');
    expect(() => E.submit(room, 'p0', 101, rng, 100_001)).toThrow(E.RuleError);
    expect(() => E.submit(room, 'p0', '50', rng, 100_001)).toThrow(E.RuleError);
    E.submit(room, 'p0', 50, rng, 100_001);
    expect(() => E.submit(room, 'p0', 40, rng, 100_002)).toThrow('Already locked in.');
  });
});

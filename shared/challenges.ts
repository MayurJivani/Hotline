// Every challenge: what the table sees, what each phone hides, what each player decides, and how it pays out.
import type { Board, IconId, Opt, Pid, Spec, Tone, Card } from './types';
import { out, type Ctx, type Ch, type Outcome, type Item } from './engine';
import * as K from './content';

export interface ChallengeDef {
  id: string; name: string; tag: string; rules: string[]; icon: IconId; kind: string; min: number; max: number;
  /** what the host's voice says when talking starts */
  talk: string;
  noTalk?: boolean;
  stages?: number;
  /** talk before stage i (stage 0 talks unless noTalk) */
  stageTalk?: boolean[];
  decideX?: number;
  /** choice options are private (a hand of items), so never offer them as promises */
  privateChoices?: boolean;
  setup(c: Ctx): void;
  /** must not use c.rng: it is called on every view */
  spec(c: Ctx, p: Pid, stage: number): Spec | null;
  resolve(c: Ctx): Outcome;
  stageEnd?(c: Ctx, stage: number): void;
  decideStart?(c: Ctx, now: number): void;
  wake?(c: Ctx, now: number): void;
  live?(c: Ctx, p: Pid, v: string, now: number): { note: string; done?: boolean };
  onInk?(ch: Ch, p: Pid): void;
}

// ---------- helpers ----------
const $ = (n: number) => (n < 0 ? `-$${-n}` : `$${n}`);
const opt = (id: string, label: string, x: Partial<Opt> = {}): Opt => ({ id, label, ...x });
const one = (v: unknown) => (Array.isArray(v) ? (v[0] as Pid | undefined) : undefined);
const round10 = (n: number) => Math.round(n / 10) * 10;
/** option id -> who chose it */
function groups(c: Ctx, ids: string[], stage?: number) {
  const m = new Map<string, Pid[]>(ids.map(id => [id, []]));
  for (const p of c.ps) { const v = c.in<string>(p, stage); if (v !== undefined && m.has(v)) m.get(v)!.push(p); }
  return m;
}
/** target -> voters, from a player-pick stage */
function votes(c: Ctx, stage?: number) {
  const m = new Map<Pid, Pid[]>();
  for (const p of c.ps) for (const t of (c.in<Pid[]>(p, stage) ?? [])) m.set(t, [...(m.get(t) ?? []), p]);
  return m;
}
const most = (m: Map<Pid, Pid[]>) => { const n = Math.max(0, ...[...m.values()].map(v => v.length)); return n ? [...m].filter(([, v]) => v.length === n).map(([k]) => k) : []; };
const voteBars = (c: Ctx, m: Map<Pid, Pid[]>, hot: Pid[], tone: Tone = 'bad') =>
  ({ t: 'tally' as const, title: 'The votes', bars: [...m].sort((a, b) => b[1].length - a[1].length).map(([t, v]) => ({ label: c.name(t), pids: v, tone: hot.includes(t) ? tone : undefined })) });
const players = (c: Ctx, p: Pid, prompt: string, x: Partial<Extract<Spec, { kind: 'player' }>> = {}): Spec => ({ kind: 'player', options: c.others(p), prompt, ...x });
const choice = (prompt: string, options: Opt[], x: { cols?: number; hint?: string } = {}): Spec => ({ kind: 'choice', options, prompt, ...x });
const partnerCard = (c: Ctx, partner: Pid | null, more: string[] = []): Board => ({ title: 'Your partner', big: partner ? c.name(partner) : 'The House', text: [...(partner ? [] : ['You drew the House. It plays at random.']), ...more], secret: true });
const pairBoard = (n: number): Board => ({ big: `${n} secret pairs`, text: ['Find your partner. Or pretend to be someone else\'s.'] });

// ---------- the library ----------
export const CHALLENGES: ChallengeDef[] = [
  {
    id: 'pd', name: 'The Prisoner\'s Dilemma', tag: 'Trust your partner. Or don\'t.', icon: 'cuffs', kind: 'duel', min: 4, max: 24,
    rules: ['You are secretly paired with one other player.', 'Both cooperate: +$100 each. Betray a cooperator: +$200, they lose $50.', 'Both betray: -$25 each.'],
    talk: 'Find your partner. Look them in the eye. Make a promise.',
    setup(c) { const pairs = c.pairs(); c.ch.data.pairs = pairs; c.ch.pub = pairBoard(pairs.length); for (const [a, b] of pairs) { c.ch.priv[a] = partnerCard(c, b); if (b) c.ch.priv[b] = partnerCard(c, a); } },
    spec: () => choice('Cooperate or betray?', [opt('c', 'Cooperate', { icon: 'handshake', tone: 'good' }), opt('b', 'Betray', { icon: 'knife', tone: 'betray' })]),
    resolve(c) {
      const r = out(), pay = { cc: [100, 100], cb: [-50, 200], bc: [200, -50], bb: [-25, -25] } as Record<string, number[]>;
      const pairs: { a: Pid; b: Pid | null; al: string; bl: string; tone?: Tone; note?: string }[] = [];
      for (const [a, b] of c.ch.data.pairs as [Pid, Pid | null][]) {
        const va = c.in<string>(a) ?? 'c', vb = b ? c.in<string>(b) ?? 'c' : c.rng() < 0.5 ? 'c' : 'b';
        const [da, db] = pay[va + vb];
        r.add(a, da).add(b, db);
        if (va === 'b' && vb === 'c') { r.stat(a, 'betray').stat(a, 'betrayGain', 200).stat(b, 'betrayed').recap(`${c.name(a)} betrayed ${b ? c.name(b) : 'the House'} in the Prisoner's Dilemma.`, 'betray'); }
        if (vb === 'b' && va === 'c' && b) { r.stat(b, 'betray').stat(b, 'betrayGain', 200).stat(a, 'betrayed').recap(`${c.name(b)} betrayed ${c.name(a)} in the Prisoner's Dilemma.`, 'betray'); }
        if (va + vb === 'cc') r.stat(a, 'trust').stat(b, 'trust');
        pairs.push({ a, b, al: va === 'c' ? 'Cooperate' : 'Betray', bl: vb === 'c' ? 'Cooperate' : 'Betray', tone: va + vb === 'cc' ? 'good' : va + vb === 'bb' ? 'bad' : 'betray' });
      }
      return r.beat({ t: 'pairs', title: 'The pairs', pairs }).o;
    },
  },
  {
    id: 'auction', name: 'The Auction', tag: 'Bid on a box nobody can open.', icon: 'gavel', kind: 'bid', min: 4, max: 24,
    rules: ['One mystery lot, worth $0 to $400.', 'Each of you holds a different clue to its value. Clues are true; what you say about them need not be.', 'Highest sealed bid wins the lot and pays the bid.'],
    talk: 'Talk the price down. Or up. Your clue is yours alone.',
    setup(c) {
      const v = c.int(0, 20) * 20, item = c.pick(K.MYSTERY);
      c.ch.data = { v, item };
      c.ch.pub = { title: 'Tonight\'s lot', cards: [{ label: item, icon: 'case', sub: 'Worth $0 to $400', tone: 'gold' }] };
      for (const p of c.ps) {
        const w = c.pick([60, 100, 160, 240]), lo = Math.max(0, Math.min(400 - w, v - c.int(0, w / 20) * 20));
        const kind = c.int(0, 2);
        const clue = kind === 0 ? `Worth between $${lo} and $${lo + w}` : kind === 1 ? `Worth at least $${Math.max(0, v - c.int(1, 8) * 20)}` : `Worth at most $${Math.min(400, v + c.int(1, 8) * 20)}`;
        c.ch.priv[p] = { title: 'Your appraisal', big: clue, secret: true, text: ['Only you saw this.'] };
      }
    },
    spec: (c, p) => ({ kind: 'number', min: 0, max: Math.max(0, Math.min(500, round10(c.cash(p)) - (round10(c.cash(p)) > c.cash(p) ? 10 : 0))), step: 10, unit: '$', prompt: 'Your sealed bid' }),
    resolve(c) {
      const r = out(), { v, item } = c.ch.data;
      const bids = c.ps.map(p => ({ p, b: c.in<number>(p) ?? 0 })).sort((a, b) => b.b - a.b);
      r.beat({ t: 'picks', title: 'Sealed bids', rows: bids.map(x => ({ pid: x.p, label: $(x.b) })) });
      const top = bids.filter(x => x.b === bids[0].b && x.b > 0);
      r.say(`The ${item} was worth ${$(v)}`, v >= 200 ? 'gold' : 'bad', undefined, 'case');
      if (!top.length) return r.say('Nobody bid. The lot goes home.').o;
      const w = top[Math.floor(c.rng() * top.length)].p, gain = v - bids[0].b;
      if (top.length > 1) r.stat(w, 'luck');
      r.add(w, gain).stat(w, 'gamble', gain).say(`${c.name(w)} wins it for ${$(bids[0].b)}`, gain >= 0 ? 'good' : 'bad', gain >= 0 ? `A steal: +${$(gain)}` : `Overpaid by ${$(-gain)}`, 'gavel');
      return r.o;
    },
  },
  {
    id: 'cups', name: 'The Poisoned Cup', tag: 'Some cups pay. Some cups bite.', icon: 'cup', kind: 'risk', min: 4, max: 24,
    rules: ['Each cup shows its prize, shared by everyone who drinks from it.', 'A few cups are poisoned: -$100 for each drinker.', 'Each of you knows one true fact about the cups.'],
    talk: 'Trade clues. Steer the crowd away from your cup.',
    setup(c) {
      const k = Math.min(8, Math.max(4, Math.ceil(c.ps.length / 2) + 2)), bad = new Set(c.shuffle([...Array(k).keys()]).slice(0, Math.max(1, Math.floor(k / 3))));
      const prize = Array.from({ length: k }, () => c.int(2, 6) * 50);
      c.ch.data = { k, bad: [...bad], prize };
      c.ch.pub = { title: 'The cups', cols: Math.min(4, k), cards: prize.map((pz, i) => ({ label: `Cup ${i + 1}`, value: $(pz), icon: 'cup' as IconId })) };
      const safe = [...Array(k).keys()].filter(i => !bad.has(i)), poison = [...bad];
      for (const p of c.ps) {
        const t = c.int(0, 2), n = (i: number) => `Cup ${i + 1}`;
        const fact = t === 0 ? `${n(c.pick(safe))} is safe.` : t === 1 ? `${n(c.pick(poison))} is poisoned.` : (() => { const a = c.pick(poison), b = c.pick([...Array(k).keys()].filter(i => i !== a)); const [x, y] = c.shuffle([a, b]); return `${n(x)} or ${n(y)} is poisoned. Maybe both.`; })();
        c.ch.priv[p] = { title: 'What you know', big: fact, secret: true };
      }
    },
    spec: c => choice('Drink from', Array.from({ length: c.ch.data.k as number }, (_, i) => opt(String(i), `Cup ${i + 1}`, { sub: $(c.ch.data.prize[i]), icon: 'cup' })), { cols: 4 }),
    resolve(c) {
      const r = out(), { k, bad, prize } = c.ch.data as { k: number; bad: number[]; prize: number[] };
      const g = groups(c, Array.from({ length: k }, (_, i) => String(i)));
      const cards: Card[] = [];
      for (const [id, ps] of g) {
        const i = Number(id), poisoned = bad.includes(i), share = ps.length ? round10(prize[i] / ps.length) : 0;
        for (const p of ps) { r.add(p, poisoned ? -100 : share); if (!poisoned) r.stat(p, 'luck'); }
        cards.push({ label: `Cup ${i + 1}`, value: poisoned ? 'POISON' : `${$(prize[i])}${ps.length > 1 ? ` / ${ps.length}` : ''}`, tone: poisoned ? 'bad' : 'good', icon: poisoned ? 'skull' : 'cup', sub: ps.map(c.name).join(', ') || 'untouched' });
      }
      return r.beat({ t: 'cards', title: 'Bottoms up', cards, cols: Math.min(4, k) }).o;
    },
  },
  {
    id: 'majority', name: 'The Majority', tag: 'Think like the crowd.', icon: 'scale', kind: 'vote', min: 4, max: 24,
    rules: ['Pick the answer you think most players will pick.', 'Everyone in the biggest group wins $100.'],
    talk: 'Announce your answer. Mean it, or don\'t.',
    setup(c) { const q = c.pick(K.MAJORITY); c.ch.data = q; c.ch.pub = { big: q.q, cards: q.a.map(a => ({ label: a })) }; },
    spec: c => choice(c.ch.data.q, (c.ch.data.a as string[]).map((a, i) => opt(String(i), a)), { cols: 2 }),
    resolve(c) {
      const r = out(), a = c.ch.data.a as string[], g = groups(c, a.map((_, i) => String(i)));
      const n = Math.max(...[...g.values()].map(v => v.length));
      for (const [, ps] of g) if (ps.length === n && n) for (const p of ps) r.add(p, 100).stat(p, 'predict');
      return r.beat({ t: 'tally', title: c.ch.data.q, bars: [...g].map(([id, ps]) => ({ label: a[Number(id)], pids: ps, tone: ps.length === n ? 'good' as Tone : undefined })) }).o;
    },
  },
  {
    id: 'minority', name: 'The Minority', tag: 'Be where the crowd is not.', icon: 'fist', kind: 'vote', min: 4, max: 24,
    rules: ['Two doors. Pick one in secret.', 'Everyone on the smaller side wins $150. A tie pays nobody.'],
    talk: 'Convince them all to join you. Then go the other way.',
    setup(c) { const [a, b] = c.pick(K.MINORITY); c.ch.data = { a: [a, b] }; c.ch.pub = { big: `${a} or ${b}?`, cards: [{ label: a, icon: 'door' }, { label: b, icon: 'door' }], cols: 2 }; },
    spec: c => choice('Which side?', (c.ch.data.a as string[]).map((a, i) => opt(String(i), a, { icon: 'door' })), { cols: 2 }),
    resolve(c) {
      const r = out(), a = c.ch.data.a as string[], g = groups(c, ['0', '1']), [x, y] = [g.get('0')!, g.get('1')!];
      const win = x.length === y.length ? null : x.length < y.length ? x : y;
      for (const p of win ?? []) r.add(p, 150).stat(p, 'chaos');
      r.beat({ t: 'tally', bars: [{ label: a[0], pids: x, tone: win === x ? 'good' : 'bad' }, { label: a[1], pids: y, tone: win === y ? 'good' : 'bad' }] });
      return (win ? r : r.say('Dead heat. Nobody wins.', 'warn')).o;
    },
  },
  {
    id: 'insider', name: 'The Insider', tag: 'One of you knows. Everyone claims to.', icon: 'eye', kind: 'deduce', min: 4, max: 24,
    stages: 2, stageTalk: [true, false],
    rules: ['One player was told the vault symbol. Everyone else must bluff that they were.', 'Pick the symbol: +$100 if right.', 'Then vote for the real Insider. Caught: they lose $100 and their voters win $50. Missed: they win $150.'],
    talk: 'Everyone says they know the symbol. Interrogate each other.',
    setup(c) {
      const ins = c.pick(c.ps), ans = c.int(0, K.SYMBOLS.length - 1);
      c.ch.data = { ins, ans };
      c.ch.pub = { title: 'The vault symbol', cards: K.SYMBOLS.map(s => ({ label: s.label, icon: s.icon })), cols: 3 };
      for (const p of c.ps) c.ch.priv[p] = p === ins
        ? { title: 'You are the Insider', big: K.SYMBOLS[ans].label, text: ['Stay hidden: +$150 if the table does not vote you out.'], secret: true, cards: [{ label: K.SYMBOLS[ans].label, icon: K.SYMBOLS[ans].icon, tone: 'gold' }] }
        : { title: 'You know nothing', big: 'Bluff', text: ['Act like you know the symbol. Find the real Insider.'], secret: true };
    },
    spec: (c, p, s) => s === 0 ? choice('The vault symbol is', K.SYMBOLS.map((x, i) => opt(String(i), x.label, { icon: x.icon })), { cols: 3 }) : players(c, p, 'Who is the Insider?'),
    resolve(c) {
      const r = out(), { ins, ans } = c.ch.data;
      const g = groups(c, K.SYMBOLS.map((_, i) => String(i)), 0);
      for (const p of g.get(String(ans))!) if (p !== ins) r.add(p, 100);
      r.beat({ t: 'tally', title: 'Symbol picks', bars: [...g].filter(([, v]) => v.length).map(([id, ps]) => ({ label: K.SYMBOLS[Number(id)].label, icon: K.SYMBOLS[Number(id)].icon, pids: ps, tone: Number(id) === ans ? 'good' as Tone : 'bad' as Tone })) });
      const v = votes(c, 1), hot = most(v);
      r.beat(voteBars(c, v, hot));
      if (hot.includes(ins)) { r.add(ins, -100).say(`Caught! ${c.name(ins)} was the Insider`, 'good', 'Their voters win $50', 'eye'); for (const p of v.get(ins) ?? []) r.add(p, 50).stat(p, 'predict'); }
      else r.add(ins, 150).stat(ins, 'lies').say(`${c.name(ins)} was the Insider all along`, 'betray', 'Nobody caught them: +$150', 'mask').recap(`${c.name(ins)} hid as the Insider in plain sight.`, 'betray');
      return r.o;
    },
  },
  {
    id: 'ultimatum', name: 'The Ultimatum', tag: 'Take it or leave it.', icon: 'handshake', kind: 'duel', min: 4, max: 24,
    stages: 2, stageTalk: [true, false],
    rules: ['Secret pairs. One holds $200 and offers a share.', 'The other accepts or rejects.', 'Rejected: nobody gets a cent.'],
    talk: 'Haggle. Threaten. Plead.',
    setup(c) {
      const pairs = c.pairs(); c.ch.data.pairs = pairs; c.ch.pub = pairBoard(pairs.length);
      for (const [a, b] of pairs) {
        c.ch.priv[a] = partnerCard(c, b, ['You hold the $200. You make the offer.']);
        if (b) c.ch.priv[b] = partnerCard(c, a, ['They hold $200. You accept or reject their offer.']);
      }
    },
    spec(c, p, s) {
      const pair = (c.ch.data.pairs as [Pid, Pid | null][]).find(x => x.includes(p))!;
      if (s === 0) return pair[0] === p ? { kind: 'number', min: 0, max: 200, step: 10, unit: '$', prompt: `Offer ${pair[1] ? c.name(pair[1]) : 'the House'} a share of $200` } : null;
      if (pair[1] !== p) return null;
      const offer = c.in<number>(pair[0], 0) ?? 0;
      return choice(`${c.name(pair[0])} offers you ${$(offer)}`, [opt('y', `Accept ${$(offer)}`, { tone: 'good', icon: 'handshake' }), opt('n', 'Reject: nobody gets paid', { tone: 'bad', icon: 'fist' })], { hint: `They keep ${$(200 - offer)}` });
    },
    resolve(c) {
      const r = out(), pairs: { a: Pid; b: Pid | null; al: string; bl: string; tone?: Tone }[] = [];
      for (const [a, b] of c.ch.data.pairs as [Pid, Pid | null][]) {
        const offer = c.in<number>(a, 0) ?? 0, ok = b ? (c.in<string>(b, 1) ?? 'y') === 'y' : offer >= 60;
        if (ok) r.add(a, 200 - offer).add(b, offer); else r.stat(b, 'chaos').recap(`${b ? c.name(b) : 'The House'} rejected ${c.name(a)}'s ${$(offer)} offer.`, 'bad');
        pairs.push({ a, b, al: `Offers ${$(offer)}`, bl: ok ? 'Accepts' : 'Rejects', tone: ok ? 'good' : 'bad' });
      }
      return r.beat({ t: 'pairs', title: 'Offers', pairs }).o;
    },
  },
  {
    id: 'twothirds', name: 'The Secret Number', tag: 'Two thirds of the average wins.', icon: 'question', kind: 'number', min: 4, max: 24,
    rules: ['Everyone picks a number from 0 to 100.', 'The target is two thirds of the average.', 'Closest wins $200, runner-up $100.'],
    talk: 'Share your strategy. Or a fake one.',
    setup(c) { c.ch.pub = { big: '0 to 100', text: ['Target: two thirds of the average of all picks.'] }; },
    spec: () => ({ kind: 'number', min: 0, max: 100, prompt: 'Your number' }),
    resolve(c) {
      const r = out(), picks = c.ps.map(p => ({ p, v: c.in<number>(p) ?? 50 }));
      const target = Math.round((picks.reduce((s, x) => s + x.v, 0) / picks.length) * 2 / 3);
      const ds = [...new Set(picks.map(x => Math.abs(x.v - target)))].sort((a, b) => a - b);
      picks.sort((a, b) => Math.abs(a.v - target) - Math.abs(b.v - target));
      r.beat({ t: 'picks', title: 'Numbers', rows: picks.map(x => ({ pid: x.p, label: String(x.v), tone: Math.abs(x.v - target) === ds[0] ? 'good' as Tone : undefined })) });
      r.say(`The target was ${target}`, 'gold', 'Two thirds of the average', 'question');
      for (const x of picks) { const d = Math.abs(x.v - target); if (d === ds[0]) r.add(x.p, 200).stat(x.p, 'predict'); else if (d === ds[1]) r.add(x.p, 100); }
      return r.o;
    },
  },
  {
    id: 'contraband', name: 'Contraband', tag: 'Trade your loot. Lie about your loot.', icon: 'case', kind: 'trade', min: 4, max: 24, privateChoices: true,
    rules: ['You each hold three secret items. Some are gold, some are junk, some are hot.', 'Trade items and cash through Deals. A sealed item stays a mystery until it is yours.', 'At the border, dump one item. The rest cash out.'],
    talk: 'Swap, sell and swindle. Open Deals to trade items.',
    setup(c) {
      let n = 0;
      c.ch.items = Object.fromEntries(c.ps.map(p => [p, Array.from({ length: 3 }, () => { const l = c.pick(K.LOOT); return { id: `i${n++}`, label: l.label, worth: l.worth, icon: l.icon, value: $(l.worth), tone: l.worth > 0 ? 'good' : l.worth < 0 ? 'bad' : 'info' } as Item; })]));
      c.ch.pub = { title: 'Street prices', cols: 4, cards: K.LOOT.map(l => ({ label: l.label, value: $(l.worth), icon: l.icon, tone: l.worth > 0 ? 'good' : l.worth < 0 ? 'bad' : 'info' })) };
      for (const p of c.ps) c.ch.priv[p] = { title: 'Your stash', text: ['Your items are in your hand below. Trade them in Deals.'], secret: true, cards: c.ch.items[p].map(i => ({ label: i.label, value: i.value, icon: i.icon, tone: i.tone })) };
    },
    spec: (c, p) => choice('Dump one item at the border', [...(c.ch.items![p] ?? []).map(i => opt(i.id, i.label, { sub: i.value, icon: i.icon, tone: i.tone })), opt('none', 'Dump nothing')]),
    resolve(c) {
      const r = out(), rows: { pid: Pid; label: string; sub?: string; tone?: Tone }[] = [];
      for (const p of c.ps) {
        const dump = c.in<string>(p), keep = (c.ch.items![p] ?? []).filter(i => i.id !== dump), total = keep.reduce((s, i) => s + i.worth, 0);
        r.add(p, total);
        rows.push({ pid: p, label: $(total), sub: keep.map(i => i.label).join(', ') || 'empty-handed', tone: total > 0 ? 'good' : total < 0 ? 'bad' : undefined });
      }
      return r.beat({ t: 'picks', title: 'Through customs', rows: rows.sort((a, b) => parseInt(b.label.replace(/[^-\d]/g, '')) - parseInt(a.label.replace(/[^-\d]/g, ''))) }).o;
    },
  },
  {
    id: 'trust', name: 'The Trust Vote', tag: 'Who here is honest? Really?', icon: 'handshake', kind: 'nominate', min: 4, max: 24,
    rules: ['Secretly vote for the player you trust most.', 'Most trusted wins $150. Everyone who voted for them wins $50.', 'Nobody voted for you? Lose $50.'],
    talk: 'Make your case. Why should they trust you?',
    setup(c) { c.ch.pub = { big: 'Who do you trust?' }; },
    spec: (c, p) => players(c, p, 'I trust'),
    resolve(c) {
      const r = out(), v = votes(c), hot = most(v);
      for (const t of hot) { r.add(t, 150); for (const p of v.get(t) ?? []) r.add(p, 50).stat(p, 'predict'); }
      for (const [t, vs] of v) r.stat(t, 'trust', vs.length);
      for (const p of c.ps) if (!v.has(p)) r.add(p, -50);
      return r.beat(voteBars(c, v, hot, 'good')).say(hot.length ? `Most trusted: ${hot.map(c.name).join(' & ')}` : 'Nobody trusts anybody', 'good', undefined, 'handshake').o;
    },
  },
  {
    id: 'sketch', name: 'Sketch Artist', tag: 'Draw the crime. Guess the crime.', icon: 'pencil', kind: 'draw', min: 4, max: 24, noTalk: true, decideX: 2.5,
    rules: ['One player draws a secret word on their phone. The drawing appears for everyone.', 'Everyone else types guesses. No shouting!', 'Faster correct guesses earn more. The artist earns $40 per correct guess.'],
    talk: '',
    setup(c) {
      const artist = c.pick(c.ps), word = c.pick(K.DRAW_WORDS);
      c.ch.data = { artist, word, correct: [] as Pid[] };
      c.ch.pub = { title: `${c.name(artist)} is drawing`, ink: [] };
      c.ch.priv[artist] = { title: 'Draw this', big: word, text: ['No letters, no numbers. Tap Done when finished.'], secret: true };
    },
    spec: (c, p) => p === c.ch.data.artist ? { kind: 'draw', word: c.ch.data.word, prompt: `Draw: ${c.ch.data.word}` } : { kind: 'text', max: 30, repeat: true, prompt: 'Your guess', placeholder: 'Type, don\'t shout' },
    live(c, p, v) {
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '');
      if (norm(v) !== norm(c.ch.data.word)) return { note: `Not "${v}". Keep guessing.` };
      (c.ch.data.correct as Pid[]).push(p);
      return { note: `Correct! You were number ${c.ch.data.correct.length}.`, done: true };
    },
    onInk(ch, p) { if (p === ch.data.artist) ch.pub.ink = ch.ink[p]; },
    resolve(c) {
      const r = out(), { artist, word, correct } = c.ch.data as { artist: Pid; word: string; correct: Pid[] };
      const pay = [150, 110, 80, 60, 50];
      correct.forEach((p, i) => r.add(p, pay[i] ?? 40).stat(p, 'predict'));
      r.add(artist, correct.length ? 40 * correct.length : -50);
      r.beat({ t: 'gallery', title: `It was: ${word}`, items: [{ pid: artist, ink: c.ch.ink[artist] ?? [], label: word }] });
      return r.beat({ t: 'picks', title: 'Who got it', rows: correct.map((p, i) => ({ pid: p, label: `#${i + 1}`, tone: 'good' as Tone })) }).say(correct.length ? `${correct.length} cracked it` : 'Nobody got it', correct.length ? 'good' : 'bad').o;
    },
  },
  {
    id: 'switch', name: 'The Switch', tag: 'Stay or switch? Who are you listening to?', icon: 'door', kind: 'doors', min: 4, max: 24,
    stages: 2, stageTalk: [true, true],
    rules: ['Three doors: a $400 jackpot shared by everyone behind it, a $100 door that pays each, and a bomb that costs $100.', 'Everyone knows one true thing about one door.', 'Pick a door. See the queues. Then stay or switch.'],
    talk: 'Swap tips about the doors. Keep yours to yourself if you like.',
    setup(c) {
      const vals = c.shuffle(['jackpot', 'hundred', 'bomb']), L = ['A', 'B', 'C'];
      c.ch.data = { vals };
      c.ch.pub = { title: 'Three doors', cols: 3, cards: L.map(l => ({ label: `Door ${l}`, icon: 'door' as IconId })) };
      for (const p of c.ps) {
        const i = c.int(0, 2), v = vals[i], t = c.int(0, 1);
        const fact = t ? `Door ${L[i]} is ${v === 'bomb' ? 'the bomb' : 'not the bomb'}.` : `Door ${L[i]} is ${v === 'jackpot' ? 'the jackpot' : 'not the jackpot'}.`;
        c.ch.priv[p] = { title: 'Your tip', big: fact, secret: true };
      }
    },
    spec(c, p, s) {
      const doors = ['A', 'B', 'C'].map((l, i) => opt(String(i), `Door ${l}`, { icon: 'door' }));
      if (s === 0) return choice('Pick a door', doors, { cols: 3 });
      const was = c.in<string>(p, 0);
      return choice('Final answer: stay or switch?', doors, { cols: 3, hint: was ? `You picked Door ${'ABC'[Number(was)]}` : 'You did not pick a door yet' });
    },
    stageEnd(c, s) {
      if (s) return;
      const g = groups(c, ['0', '1', '2'], 0);
      c.ch.pub = { ...c.ch.pub, title: 'The queues', cards: ['A', 'B', 'C'].map((l, i) => ({ label: `Door ${l}`, icon: 'door' as IconId, value: `${g.get(String(i))!.length} waiting` })) };
    },
    resolve(c) {
      const r = out(), vals = c.ch.data.vals as string[];
      for (const p of c.ps) { const a = c.in<string>(p, 1) ?? c.in<string>(p, 0); if (a !== undefined) c.ch.inputs[1][p] = a; }
      const g = groups(c, ['0', '1', '2'], 1), cards: Card[] = [];
      for (const [id, ps] of g) {
        const v = vals[Number(id)], each = v === 'jackpot' ? (ps.length ? round10(400 / ps.length) : 0) : v === 'hundred' ? 100 : -100;
        for (const p of ps) { r.add(p, each); if (c.in(p, 0) !== id) r.stat(p, 'chaos'); if (each > 0) r.stat(p, 'luck'); }
        cards.push({ label: `Door ${'ABC'[Number(id)]}`, value: v === 'jackpot' ? `$400${ps.length > 1 ? ` / ${ps.length}` : ''}` : v === 'hundred' ? '$100 each' : 'BOMB', tone: v === 'bomb' ? 'bad' : v === 'jackpot' ? 'gold' : 'good', icon: v === 'bomb' ? 'bomb' : v === 'jackpot' ? 'crown' : 'coin', sub: ps.map(c.name).join(', ') || 'nobody' });
      }
      const sw = c.ps.filter(p => c.in(p, 0) !== undefined && c.in(p, 0) !== c.in(p, 1));
      if (sw.length) r.say(`${sw.length} switched`, 'warn', sw.map(c.name).join(', '), 'door');
      return r.beat({ t: 'cards', title: 'Behind the doors', cards, cols: 3 }).o;
    },
  },
  {
    id: 'claim', name: 'The Big Claim', tag: 'Claim high. Hope nobody checks.', icon: 'dice', kind: 'bluff', min: 4, max: 24,
    stages: 2, stageTalk: [false, true],
    rules: ['Everyone rolls a secret die. Claim any number.', 'Uncaught, you earn $25 per point you claimed.', 'Then call one liar. Right: take $100 from them. Wrong: pay them $50.'],
    talk: 'Who rolled what they claimed? Read the faces.',
    setup(c) { for (const p of c.ps) { const d = c.int(1, 6); c.ch.data[p] = d; c.ch.priv[p] = { title: 'Your roll', big: String(d), secret: true, cards: [{ label: `You rolled ${d}`, icon: 'dice', tone: 'gold' }] }; } c.ch.pub = { big: 'Claim your roll', text: ['Claims go up on the board. Then the accusations start.'] }; },
    spec: (c, p, s) => s === 0 ? choice('I rolled a', [1, 2, 3, 4, 5, 6].map(n => opt(String(n), String(n), { icon: 'dice' })), { cols: 3 }) : players(c, p, 'Call a liar', { none: 'Trust everyone' }),
    stageEnd(c, s) { if (s === 0) c.ch.pub = { title: 'The claims', cols: 4, cards: c.ps.map(p => ({ label: c.name(p), pid: p, value: c.in<string>(p, 0) ?? '?', icon: 'dice' as IconId })) }; },
    resolve(c) {
      const r = out(), claim = (p: Pid) => Number(c.in<string>(p, 0) ?? c.ch.data[p]), liar = (p: Pid) => claim(p) !== c.ch.data[p];
      const caught = new Set<Pid>();
      for (const p of c.ps) {
        const t = one(c.in(p, 1));
        if (!t) continue;
        if (liar(t)) { r.add(p, 100).add(t, -100).stat(p, 'predict'); caught.add(t); } else r.add(p, -50).add(t, 50);
      }
      for (const p of c.ps) if (!caught.has(p)) { r.add(p, 25 * claim(p)); if (liar(p)) r.stat(p, 'lies'); }
      r.beat({ t: 'picks', title: 'Claimed vs rolled', rows: c.ps.map(p => ({ pid: p, label: `${claim(p)} / ${c.ch.data[p]}`, sub: liar(p) ? (caught.has(p) ? 'Liar, caught' : 'Liar, got away') : 'Honest', tone: liar(p) ? (caught.has(p) ? 'bad' as Tone : 'betray' as Tone) : 'good' as Tone })) });
      return r.o;
    },
  },
  {
    id: 'package', name: 'The Package', tag: 'Someone is holding a bomb.', icon: 'bomb', kind: 'chain', min: 4, max: 24,
    rules: ['One of you secretly holds a ticking package. Everyone else holds an empty one.', 'Everyone passes their package to someone. The bomb travels three hops.', 'Whoever ends up holding it loses $150. Everyone else gets $30.'],
    talk: 'Who has it? Who will they pass it to?',
    setup(c) { const h = c.pick(c.ps); c.ch.data.holder = h; c.ch.pub = { big: 'Tick... tick...' }; for (const p of c.ps) c.ch.priv[p] = p === h ? { title: 'Your package', big: 'IT\'S THE BOMB', secret: true, cards: [{ label: 'Ticking', icon: 'bomb', tone: 'bad' }] } : { title: 'Your package', big: 'Empty', secret: true, cards: [{ label: 'Harmless', icon: 'gift', tone: 'good' }] }; },
    spec: (c, p) => players(c, p, 'Pass your package to'),
    resolve(c) {
      const r = out();
      let at: Pid = c.ch.data.holder;
      const path: Pid[] = [at];
      for (let i = 0; i < 3; i++) { at = one(c.in(at)) ?? c.pick(c.others(at)); path.push(at); }
      for (const p of c.ps) r.add(p, p === at ? -150 : 30);
      r.stat(at, 'betrayed').stat(path[0], 'chaos');
      r.beat({ t: 'picks', title: 'The bomb\'s journey', rows: path.map((p, i) => ({ pid: p, label: i === 0 ? 'Started with it' : i === 3 ? 'BOOM' : `Hop ${i}`, tone: i === 3 ? 'bad' as Tone : undefined })) });
      return r.say(`${c.name(at)} is left holding the bomb`, 'bad', '-$150', 'bomb').o;
    },
  },
  {
    id: 'grab', name: 'Share or Grab', tag: 'A shared pot. One greedy hand ruins it.', icon: 'vault', kind: 'dilemma', min: 4, max: 24,
    rules: ['A pot of $60 per player sits on the table.', 'Everyone shares: split it evenly. One grabber: they take it all.', 'Two or more grabbers: the pot burns and each grabber loses $50.'],
    talk: 'Swear you will share. Everyone will.',
    setup(c) { c.ch.data.pot = 60 * c.ps.length; c.ch.pub = { big: $(60 * c.ps.length), cards: [{ label: 'The pot', icon: 'vault', tone: 'gold', value: $(60 * c.ps.length) }] }; },
    spec: () => choice('Share or grab?', [opt('s', 'Share', { icon: 'handshake', tone: 'good' }), opt('g', 'Grab', { icon: 'fist', tone: 'betray' })], { cols: 2 }),
    resolve(c) {
      const r = out(), pot = c.ch.data.pot as number, g = groups(c, ['s', 'g']), grab = g.get('g')!;
      for (const p of c.ps) if (c.in(p) === undefined) g.get('s')!.push(p);
      r.beat({ t: 'tally', bars: [{ label: 'Share', pids: g.get('s')!, tone: 'good' }, { label: 'Grab', pids: grab, tone: 'betray' }] });
      if (!grab.length) { for (const p of c.ps) r.add(p, round10(pot / c.ps.length)).stat(p, 'trust'); return r.say('Honour among thieves', 'good', `Everyone takes ${$(round10(pot / c.ps.length))}`, 'handshake').o; }
      if (grab.length === 1) { r.add(grab[0], pot).stat(grab[0], 'betray').stat(grab[0], 'betrayGain', pot); for (const p of c.ps) if (p !== grab[0]) r.stat(p, 'betrayed'); return r.say(`${c.name(grab[0])} grabs the lot`, 'betray', $(pot), 'fist').recap(`${c.name(grab[0])} grabbed the whole ${$(pot)} pot.`, 'betray').o; }
      for (const p of grab) r.add(p, -50).stat(p, 'betray');
      return r.say('The pot burns', 'bad', `${grab.length} grabbers lose $50 each`, 'bomb').o;
    },
  },
  {
    id: 'plate', name: 'The Collection Plate', tag: 'Give to the pot. It doubles. Or let others give.', icon: 'coin', kind: 'pool', min: 4, max: 24,
    rules: ['Put $0 to $100 of your own cash in the plate.', 'The plate is doubled and split evenly among everyone.', 'Free riders win. Unless everyone free rides.'],
    talk: 'Pledge generously. Out loud.',
    setup(c) { c.ch.pub = { big: 'Doubled and shared', cards: [{ label: 'The plate', icon: 'coin', tone: 'gold' }] }; },
    spec: (c, p) => ({ kind: 'number', min: 0, max: Math.max(0, Math.min(100, Math.floor(c.cash(p) / 10) * 10)), step: 10, unit: '$', prompt: 'Into the plate' }),
    resolve(c) {
      const r = out(), gave = c.ps.map(p => ({ p, v: c.in<number>(p) ?? 0 })), pot = gave.reduce((s, x) => s + x.v, 0) * 2, share = Math.floor(pot / c.ps.length);
      for (const x of gave) { r.add(x.p, share - x.v); if (x.v >= 50) r.stat(x.p, 'trust'); if (!x.v) r.stat(x.p, 'chaos'); }
      return r.beat({ t: 'picks', title: 'Who gave what', rows: gave.sort((a, b) => b.v - a.v).map(x => ({ pid: x.p, label: $(x.v), tone: x.v ? 'good' as Tone : 'betray' as Tone })) }).say(`The plate: ${$(pot)}`, 'gold', `Everyone receives ${$(share)}`, 'coin').o;
    },
  },
  {
    id: 'lowest', name: 'Lowest Unique', tag: 'Go low. But not where anyone else went.', icon: 'key', kind: 'unique', min: 4, max: 24,
    rules: ['Pick a number from 1 to 20.', 'The lowest number nobody else picked wins $200.'],
    talk: 'Call your number. Scare them off it.',
    setup(c) { c.ch.pub = { big: '1 to 20', text: ['Lowest number that only one person picked wins $200.'] }; },
    spec: () => ({ kind: 'number', min: 1, max: 20, prompt: 'Your number' }),
    resolve(c) {
      const r = out(), picks = c.ps.map(p => ({ p, v: c.in<number>(p) })).filter(x => x.v !== undefined) as { p: Pid; v: number }[];
      const count = new Map<number, Pid[]>(); for (const x of picks) count.set(x.v, [...(count.get(x.v) ?? []), x.p]);
      const win = [...count].filter(([, ps]) => ps.length === 1).sort((a, b) => a[0] - b[0])[0];
      r.beat({ t: 'tally', title: 'Numbers', bars: [...count].sort((a, b) => a[0] - b[0]).map(([n, ps]) => ({ label: String(n), pids: ps, tone: win?.[0] === n ? 'good' as Tone : ps.length > 1 ? 'bad' as Tone : undefined })) });
      if (!win) return r.say('No unique number. House wins.', 'bad').o;
      return r.add(win[1][0], 200).stat(win[1][0], 'luck').say(`${c.name(win[1][0])} wins with ${win[0]}`, 'good', '+$200', 'key').o;
    },
  },
  {
    id: 'longshot', name: 'The Long Shot', tag: 'Go big, alone.', icon: 'star', kind: 'unique', min: 4, max: 24,
    rules: ['Pick a number from 1 to 10.', 'The highest number only one player picked wins $30 times that number.'],
    talk: 'Who is going for ten? Who is bluffing?',
    setup(c) { c.ch.pub = { big: '1 to 10', text: ['Highest unique number pays $30 per point.'] }; },
    spec: () => ({ kind: 'number', min: 1, max: 10, prompt: 'Your number' }),
    resolve(c) {
      const r = out(), count = new Map<number, Pid[]>();
      for (const p of c.ps) { const v = c.in<number>(p); if (v !== undefined) count.set(v, [...(count.get(v) ?? []), p]); }
      const win = [...count].filter(([, ps]) => ps.length === 1).sort((a, b) => b[0] - a[0])[0];
      r.beat({ t: 'tally', title: 'Numbers', bars: [...count].sort((a, b) => b[0] - a[0]).map(([n, ps]) => ({ label: String(n), pids: ps, tone: win?.[0] === n ? 'good' as Tone : ps.length > 1 ? 'bad' as Tone : undefined })) });
      if (!win) return r.say('Everyone collided. Nobody wins.', 'bad').o;
      return r.add(win[1][0], 30 * win[0]).stat(win[1][0], 'gamble', 30 * win[0]).say(`${c.name(win[1][0])} hits with ${win[0]}`, 'gold', `+${$(30 * win[0])}`, 'star').o;
    },
  },
  {
    id: 'gut', name: 'Gut Check', tag: 'Guess the number. Some of you got a hint.', icon: 'chart', kind: 'guess', min: 4, max: 24,
    rules: ['One question, one number.', 'Some of you were slipped a true hint. Some got nothing.', 'Closest wins $150. Within 10% wins $50.'],
    talk: 'Share your hint. Or invent one.',
    setup(c) {
      const f = c.pick(K.FACTS); c.ch.data = f; c.ch.pub = { big: f.q };
      for (const p of c.ps) {
        const t = c.int(0, 2), span = Math.max(1, Math.round(f.a * (c.int(5, 40) / 100)));
        c.ch.priv[p] = { title: 'Your hint', secret: true, big: t === 0 ? 'No hint. Bluff.' : t === 1 ? `More than ${Math.max(0, f.a - span)}` : `Less than ${f.a + span}` };
      }
    },
    spec: c => ({ kind: 'number', min: 0, max: c.ch.data.max, prompt: c.ch.data.q }),
    resolve(c) {
      const r = out(), a = c.ch.data.a as number, picks = c.ps.map(p => ({ p, v: c.in<number>(p) })).filter(x => x.v !== undefined) as { p: Pid; v: number }[];
      picks.sort((x, y) => Math.abs(x.v - a) - Math.abs(y.v - a));
      const best = picks.length ? Math.abs(picks[0].v - a) : -1;
      for (const x of picks) { const d = Math.abs(x.v - a); if (d === best) r.add(x.p, 150).stat(x.p, 'predict'); else if (d <= a * 0.1) r.add(x.p, 50); }
      return r.beat({ t: 'picks', title: 'Guesses', rows: picks.map(x => ({ pid: x.p, label: String(x.v), tone: Math.abs(x.v - a) === best ? 'good' as Tone : undefined })) }).say(`The answer: ${a}`, 'gold', c.ch.data.q, 'chart').o;
    },
  },
  {
    id: 'mind', name: 'Mind Reader', tag: 'Answer. Then guess how the room answered.', icon: 'eye', kind: 'predict', min: 4, max: 24,
    stages: 2,
    rules: ['Answer a yes-or-no style question.', 'Then predict how many players picked the first answer.', 'Exact: $150. Off by one: $50.'],
    talk: 'Poll the room. Who is lying about their answer?',
    setup(c) { const q = c.pick(K.BINARY); c.ch.data = q; c.ch.pub = { big: q.q, cols: 2, cards: q.a.map(a => ({ label: a })) }; },
    spec: (c, _p, s) => s === 0 ? choice(c.ch.data.q, (c.ch.data.a as string[]).map((a, i) => opt(String(i), a)), { cols: 2 }) : { kind: 'number', min: 0, max: c.ps.length, prompt: `How many said "${c.ch.data.a[0]}"?` },
    resolve(c) {
      const r = out(), g = groups(c, ['0', '1'], 0), n = g.get('0')!.length;
      for (const p of c.ps) { const v = c.in<number>(p, 1); if (v === n) r.add(p, 150).stat(p, 'predict'); else if (v !== undefined && Math.abs(v - n) === 1) r.add(p, 50); }
      r.beat({ t: 'tally', title: c.ch.data.q, bars: [{ label: c.ch.data.a[0], pids: g.get('0')! }, { label: c.ch.data.a[1], pids: g.get('1')! }] });
      return r.beat({ t: 'picks', title: 'Predictions', rows: c.ps.map(p => ({ pid: p, label: String(c.in(p, 1) ?? '-'), tone: c.in(p, 1) === n ? 'good' as Tone : undefined })) }).o;
    },
  },
  {
    id: 'hotseat', name: 'The Hot Seat', tag: 'Someone takes the fall.', icon: 'skull', kind: 'nominate', min: 4, max: 24,
    rules: ['Secretly nominate a player for punishment.', 'Most nominated loses $150. Everyone who nominated them wins $40.', 'Nobody nominated you? +$25.'],
    talk: 'Build a voting bloc. Pick a scapegoat.',
    setup(c) { c.ch.pub = { big: 'Who takes the fall?' }; },
    spec: (c, p) => players(c, p, 'Nominate'),
    resolve(c) {
      const r = out(), v = votes(c), hot = most(v);
      for (const t of hot) { r.add(t, -150).stat(t, 'betrayed'); for (const p of v.get(t) ?? []) r.add(p, 40); }
      for (const p of c.ps) if (!v.has(p)) r.add(p, 25);
      return r.beat(voteBars(c, v, hot)).say(hot.length ? `${hot.map(c.name).join(' & ')} in the hot seat` : 'No votes cast', 'bad', '-$150', 'skull').o;
    },
  },
  {
    id: 'ticket', name: 'The Golden Ticket', tag: 'Crown a winner. Hope they remember you.', icon: 'gift', kind: 'reward', min: 4, max: 24,
    stages: 2, stageTalk: [true, true],
    rules: ['Secretly vote someone else for the Golden Ticket: $200.', 'The winner then hands a $100 kickback to one of their voters.', 'Promises are cheap. Make them anyway.'],
    talk: 'Promise kickbacks. Collect votes.',
    setup(c) { c.ch.pub = { big: 'Who gets the ticket?', cards: [{ label: 'Golden Ticket', icon: 'gift', tone: 'gold', value: '$200' }] }; },
    spec(c, p, s) {
      if (s === 0) return players(c, p, 'Give the ticket to');
      if (p !== c.ch.data.winner) return null;
      const voters = (votes(c, 0).get(p) ?? []);
      return voters.length ? { kind: 'player', options: voters, prompt: 'Give the $100 kickback to' } : null;
    },
    stageEnd(c, s) {
      if (s) return;
      const hot = most(votes(c, 0)), w = hot.length ? c.pick(hot) : c.pick(c.ps);
      if (hot.length !== 1) c.ch.data.lucky = true;
      c.ch.data.winner = w;
      c.ch.pub = { title: 'Golden Ticket winner', big: c.name(w), text: ['Voters: plead for your kickback.'], cards: [{ label: c.name(w), pid: w, icon: 'gift', tone: 'gold' }] };
    },
    resolve(c) {
      const r = out(), w = c.ch.data.winner as Pid, v = votes(c, 0), k = one(c.in(w, 1));
      r.beat(voteBars(c, v, [w], 'gold')).add(w, 200);
      if (c.ch.data.lucky) r.stat(w, 'luck');
      if (k) { r.add(k, 100).stat(k, 'trust'); for (const p of v.get(w) ?? []) if (p !== k) r.stat(p, 'betrayed'); }
      return r.say(`${c.name(w)} takes the ticket`, 'gold', k ? `Kickback to ${c.name(k)}` : 'No kickback for anyone', 'gift').o;
    },
  },
  {
    id: 'ledger', name: 'The Ledger', tag: 'Each of you saw half the books.', icon: 'card', kind: 'memory', min: 4, max: 24,
    rules: ['Six suspects in a secret order. You each saw only some positions.', 'Pool what you know. Or feed people wrong positions.', 'Rebuild the order: $30 per correct position. Best score +$50.'],
    talk: 'Compare notes. Who is lying about the order?',
    setup(c) {
      const order = c.shuffle(K.SYMBOLS.map((_, i) => i)), n = c.ps.length;
      c.ch.data.order = order;
      c.ch.pub = { title: 'The suspects', cols: 3, cards: K.SYMBOLS.map(s => ({ label: s.label, icon: s.icon })) };
      c.ps.forEach((p, k) => {
        const seen = new Set(c.shuffle([0, 1, 2, 3, 4, 5]).slice(0, 2)); seen.add(k % 6); if (n < 6) seen.add((k + n) % 6);
        c.ch.priv[p] = { title: 'Your page of the ledger', secret: true, cols: 3, cards: order.map((s, pos) => seen.has(pos) ? { label: `#${pos + 1}`, value: K.SYMBOLS[s].label, icon: K.SYMBOLS[s].icon, tone: 'gold' as Tone } : { label: `#${pos + 1}`, value: '???', hidden: true }) };
      });
    },
    spec: () => ({ kind: 'rank', items: K.SYMBOLS.map((s, i) => opt(String(i), s.label, { icon: s.icon })), prompt: 'First to last' }),
    resolve(c) {
      const r = out(), order = (c.ch.data.order as number[]).map(String), scores = c.ps.map(p => ({ p, n: (c.in<string[]>(p) ?? []).filter((x, i) => x === order[i]).length }));
      const best = Math.max(...scores.map(s => s.n));
      for (const s of scores) { r.add(s.p, 30 * s.n + (s.n === best && best ? 50 : 0)); if (s.n === 6) r.stat(s.p, 'predict'); }
      r.beat({ t: 'cards', title: 'The true order', cols: 6, cards: order.map((s, i) => ({ label: `#${i + 1}`, value: K.SYMBOLS[Number(s)].label, icon: K.SYMBOLS[Number(s)].icon, tone: 'gold' as Tone })) });
      return r.beat({ t: 'picks', title: 'Correct positions', rows: scores.sort((a, b) => b.n - a.n).map(s => ({ pid: s.p, label: `${s.n} / 6`, tone: s.n === best ? 'good' as Tone : undefined })) }).o;
    },
  },
  {
    id: 'imposter', name: 'The Imposter', tag: 'Everyone knows the word. Almost everyone.', icon: 'mask', kind: 'impostor', min: 4, max: 24,
    stages: 2, stageTalk: [true, false],
    rules: ['Everyone gets the same secret word, except the Imposter.', 'Go round the table: each says one word linked to it.', 'Vote out the Imposter. Caught: voters +$75, unless they guess the word (+$100). Escaped: +$200.'],
    talk: 'One word each, round the table. Not too obvious.',
    setup(c) {
      const cat = c.pick(K.CATEGORIES), word = c.pick(cat.words), imp = c.pick(c.ps);
      c.ch.data = { cat: cat.cat, words: cat.words, word, imp };
      c.ch.pub = { big: `Category: ${cat.cat}`, text: ['Say one word each. Find the one who is faking.'] };
      for (const p of c.ps) c.ch.priv[p] = p === imp ? { title: 'You are the Imposter', big: '???', secret: true, text: [`Category: ${cat.cat}`, 'Blend in.'] } : { title: 'The secret word', big: word, secret: true, text: [`Category: ${cat.cat}`] };
    },
    spec(c, p, s) {
      if (s === 0) return players(c, p, 'The Imposter is');
      return c.ch.data.caught && p === c.ch.data.imp ? choice('Caught! Guess the word to steal the win', (c.ch.data.words as string[]).map(w => opt(w, w)), { cols: 2 }) : null;
    },
    stageEnd(c, s) { if (s === 0) { const hot = most(votes(c, 0)); c.ch.data.caught = hot.length === 1 && hot[0] === c.ch.data.imp; if (c.ch.data.caught) c.ch.pub = { big: `${c.name(c.ch.data.imp)} is caught!`, text: ['But can they guess the word?'] }; } },
    resolve(c) {
      const r = out(), { imp, word, caught } = c.ch.data, v = votes(c, 0);
      r.beat(voteBars(c, v, most(v)));
      if (!caught) return r.add(imp, 200).stat(imp, 'lies').say(`${c.name(imp)} was the Imposter`, 'betray', `Got away with it. The word was ${word}.`, 'mask').recap(`${c.name(imp)} faked their way through The Imposter.`, 'betray').o;
      if (c.in(imp, 1) === word) return r.add(imp, 100).say(`${c.name(imp)} guessed "${word}"`, 'betray', 'Caught, but stole the win', 'mask').o;
      for (const p of v.get(imp) ?? []) r.add(p, 75).stat(p, 'predict');
      return r.add(imp, -50).say(`Gotcha, ${c.name(imp)}`, 'good', `The word was ${word}`, 'mask').o;
    },
  },
  {
    id: 'suit', name: 'The Odd Suit', tag: 'Someone is dressed differently. Maybe you.', icon: 'suit', kind: 'impostor', min: 4, max: 24,
    rules: ['Everyone wears the same outfit, except one or two players who differ in one detail.', 'Nobody knows if they are the odd one.', 'Vote. Voters for an odd player +$80. Odd players who escape +$150.'],
    talk: 'Describe your outfit. Lie a little if you are worried.',
    setup(c) {
      const S = K.SUITS, base = [c.int(0, 2), c.int(0, 2), c.int(0, 2)], odd = c.shuffle(c.ps).slice(0, c.ps.length >= 8 ? 2 : 1);
      c.ch.data.odd = odd;
      c.ch.pub = { big: 'Spot the odd suit', text: [`${odd.length === 1 ? 'One player is' : 'Two players are'} dressed differently.`] };
      const keys = ['hat', 'tie', 'eyes'] as const, icons: IconId[] = ['crown', 'suit', 'eye'];
      for (const p of c.ps) {
        const mine = [...base];
        if (odd.includes(p)) { const k = c.int(0, 2); mine[k] = (mine[k] + c.int(1, 2)) % 3; }
        c.ch.priv[p] = { title: 'Your outfit', secret: true, cols: 3, cards: keys.map((k, i) => ({ label: S[k][mine[i]], icon: icons[i] })) };
      }
    },
    spec: (c, p) => players(c, p, 'The odd one is'),
    resolve(c) {
      const r = out(), odd = c.ch.data.odd as Pid[], v = votes(c), hot = most(v);
      for (const o of odd) {
        for (const p of v.get(o) ?? []) r.add(p, 80).stat(p, 'predict');
        if (!hot.includes(o)) r.add(o, 150).stat(o, 'luck');
      }
      return r.beat(voteBars(c, v, odd)).say(`Odd suit${odd.length > 1 ? 's' : ''}: ${odd.map(c.name).join(' & ')}`, 'warn', undefined, 'suit').o;
    },
  },
  {
    id: 'rooms', name: 'Room Numbers', tag: 'Learn their room numbers. Guard your own.', icon: 'door', kind: 'intel', min: 4, max: 24,
    rules: ['Everyone has a secret room number.', 'You must find the rooms of three named players: +$60 for each right.', 'Every player who finds your room costs you $30.'],
    talk: 'Trade room numbers. Real ones, if you want.',
    setup(c) {
      const nums = c.shuffle(Array.from({ length: 40 }, (_, i) => 101 + i)).slice(0, c.ps.length);
      const room: Record<Pid, number> = {}, targets: Record<Pid, Pid[]> = {};
      c.ps.forEach((p, i) => (room[p] = nums[i]));
      for (const p of c.ps) targets[p] = c.shuffle(c.others(p)).slice(0, Math.min(3, c.ps.length - 1));
      c.ch.data = { room, targets, nums: [...nums].sort((a, b) => a - b) };
      c.ch.pub = { title: 'Rooms in play', cols: 6, cards: c.ch.data.nums.map((n: number) => ({ label: String(n), icon: 'door' as IconId })) };
      for (const p of c.ps) c.ch.priv[p] = { title: 'Your room', big: String(room[p]), secret: true, text: [`Find: ${targets[p].map(c.name).join(', ')}`] };
    },
    spec: (c, p) => ({ kind: 'assign', rows: (c.ch.data.targets[p] as Pid[]).map(t => opt(t, c.name(t))), options: (c.ch.data.nums as number[]).map(n => opt(String(n), String(n))), prompt: 'Which room is each in?' }),
    resolve(c) {
      const r = out(), { room, targets } = c.ch.data as { room: Record<Pid, number>; targets: Record<Pid, Pid[]> };
      const rows: { pid: Pid; label: string; tone?: Tone }[] = [];
      for (const p of c.ps) {
        const a = c.in<string[]>(p) ?? [];
        let n = 0;
        targets[p].forEach((t, i) => { if (a[i] === String(room[t])) { n++; r.add(p, 60).add(t, -30); } });
        if (n) r.stat(p, 'predict', n);
        rows.push({ pid: p, label: `${n} found`, tone: n ? 'good' : undefined });
      }
      r.beat({ t: 'cards', title: 'The rooms', cols: 6, cards: c.ps.map(p => ({ label: c.name(p), pid: p, value: String(room[p]), icon: 'door' as IconId })) });
      return r.beat({ t: 'picks', title: 'Doors found', rows }).o;
    },
  },
  {
    id: 'attrition', name: 'War of Attrition', tag: 'Everyone pays. One wins.', icon: 'clock', kind: 'bid', min: 4, max: 24,
    rules: ['Bid for a $300 prize.', 'Everyone pays their bid, win or lose.', 'Highest bid takes the prize. A tie at the top: nobody does.'],
    talk: 'Scare them out of bidding.',
    setup(c) { c.ch.pub = { big: '$300 prize', cards: [{ label: 'The prize', icon: 'crown', tone: 'gold', value: '$300' }], text: ['Everyone pays what they bid.'] }; },
    spec: (c, p) => ({ kind: 'number', min: 0, max: Math.max(0, Math.min(300, Math.floor(c.cash(p) / 10) * 10)), step: 10, unit: '$', prompt: 'Your bid (you pay it regardless)' }),
    resolve(c) {
      const r = out(), bids = c.ps.map(p => ({ p, b: c.in<number>(p) ?? 0 })).sort((a, b) => b.b - a.b);
      for (const x of bids) r.add(x.p, -x.b).stat(x.p, 'gamble', -x.b);
      const top = bids.filter(x => x.b === bids[0].b);
      r.beat({ t: 'picks', title: 'Bids (all paid)', rows: bids.map(x => ({ pid: x.p, label: $(x.b), tone: top.length === 1 && x.p === top[0].p ? 'good' as Tone : 'bad' as Tone })) });
      if (top.length > 1 || !bids[0].b) return r.say('Tie at the top. The prize stays in the vault.', 'bad', undefined, 'clock').o;
      return r.add(top[0].p, 300).stat(top[0].p, 'gamble', 300).say(`${c.name(top[0].p)} outlasts everyone`, 'gold', `Net ${$(300 - top[0].b)}`, 'crown').o;
    },
  },
  {
    id: 'envelopes', name: 'The Envelopes', tag: 'Sealed money. Swap it, keep it, or cash out.', icon: 'envelope', kind: 'trade', min: 4, max: 24, privateChoices: true,
    rules: ['Each of you holds one sealed envelope: between -$100 and $400. Only you know yours.', 'Sell or swap envelopes through Deals.', 'At the end: keep what you hold, or swap it for a flat $100.'],
    talk: 'Talk up your envelope. Buy someone else\'s.',
    setup(c) {
      const vals = [-100, 0, 0, 50, 100, 150, 250, 400];
      let n = 0;
      c.ch.items = Object.fromEntries(c.ps.map(p => { const w = c.pick(vals); return [p, [{ id: `e${n++}`, label: 'Envelope', worth: w, value: $(w), icon: 'envelope' as IconId, tone: (w > 100 ? 'good' : w < 0 ? 'bad' : 'info') as Tone }]]; }));
      c.ch.pub = { big: 'Sealed envelopes', text: ['Worth -$100 to $400. Or take a flat $100.'] };
      for (const p of c.ps) c.ch.priv[p] = { title: 'Your envelope', big: c.ch.items[p][0].value, secret: true };
    },
    spec: (c, p) => { const it = c.ch.items![p] ?? [], sum = it.reduce((s, i) => s + i.worth, 0); return choice('Keep or cash out?', [opt('keep', it.length ? `Keep ${it.length > 1 ? `${it.length} envelopes` : 'my envelope'}` : 'Keep nothing', { sub: it.length ? $(sum) : undefined, icon: 'envelope' }), opt('flat', 'Take $100 flat', { icon: 'coin', tone: 'good' })], { cols: 2 }); },
    resolve(c) {
      const r = out(), rows: { pid: Pid; label: string; sub: string; tone?: Tone }[] = [];
      for (const p of c.ps) {
        const it = c.ch.items![p] ?? [], sum = it.reduce((s, i) => s + i.worth, 0), flat = c.in(p) === 'flat';
        r.add(p, flat ? 100 : sum);
        if (!flat && sum > 100) r.stat(p, 'luck');
        if (flat && sum > 100) r.stat(p, 'betrayed');
        rows.push({ pid: p, label: flat ? '$100 flat' : $(sum), sub: `Held ${it.length ? it.map(i => i.value).join(' + ') : 'nothing'}`, tone: (flat ? 100 : sum) >= 100 ? 'good' : 'bad' });
      }
      return r.beat({ t: 'picks', title: 'Envelopes opened', rows }).o;
    },
  },
  {
    id: 'pump', name: 'Pump & Dump', tag: 'Hot tips. Some are rumours.', icon: 'chart', kind: 'invest', min: 4, max: 24,
    rules: ['Three stocks. One moons (x2.5), one drifts (x1.2), one crashes (x0).', 'Each of you got a tip. Most are true; some are rumours.', 'Invest $100 across them. The most bought stock loses half its gain: the crowd dumps it.'],
    talk: 'Pump your stock. Spread a rumour.',
    setup(c) {
      const names = c.shuffle(K.STOCKS).slice(0, 3), mult = c.shuffle([2.5, 1.2, 0]);
      c.ch.data = { names, mult };
      c.ch.pub = { title: 'The market', cols: 3, cards: names.map(n => ({ label: n, icon: 'chart' as IconId })) };
      for (const p of c.ps) {
        const i = c.int(0, 2), truth = c.rng() < 0.7, real = mult[i];
        const says = truth ? real : c.pick([2.5, 1.2, 0].filter(m => m !== real));
        c.ch.priv[p] = { title: 'Your tip', secret: true, big: `${names[i]} will ${says === 2.5 ? 'go to the moon' : says === 0 ? 'crash' : 'drift up a little'}`, text: ['Tips are usually right. Usually.'] };
      }
    },
    spec: c => ({ kind: 'allocate', total: 100, step: 10, buckets: (c.ch.data.names as string[]).map((n, i) => opt(String(i), n, { icon: 'chart' })), prompt: 'Invest $100' }),
    resolve(c) {
      const r = out(), { names, mult } = c.ch.data as { names: string[]; mult: number[] };
      const totals = [0, 0, 0];
      for (const p of c.ps) (c.in<number[]>(p) ?? [0, 0, 0]).forEach((v, i) => (totals[i] += v));
      const hot = totals.indexOf(Math.max(...totals)), eff = mult.map((m, i) => (i === hot && m > 1 ? 1 + (m - 1) / 2 : m));
      for (const p of c.ps) { const a = c.in<number[]>(p) ?? [0, 0, 0], d = round10(a.reduce((s, v, i) => s + v * eff[i] - v, 0)); r.add(p, d).stat(p, 'gamble', d); }
      r.beat({ t: 'cards', title: 'Closing bell', cols: 3, cards: names.map((n, i) => ({ label: n, value: `x${eff[i]}`, sub: `$${totals[i]} invested${i === hot ? ', dumped' : ''}`, tone: eff[i] > 1 ? 'good' as Tone : 'bad' as Tone, icon: 'chart' as IconId })) });
      return r.o;
    },
  },
  {
    id: 'fuse', name: 'The Fuse', tag: 'Hold on. Let go before it blows.', icon: 'bolt', kind: 'risk', min: 4, max: 24,
    rules: ['A fuse burns for a secret number of seconds, 3 to 10.', 'Choose how long you hold on: $30 per second.', 'Still holding when it blows? -$60.'],
    talk: 'How long is the fuse? Your hint may help.',
    setup(c) {
      const t = c.int(3, 10); c.ch.data.t = t;
      c.ch.pub = { big: '3 to 10 seconds', text: ['$30 per second held. Hold too long: -$60.'] };
      for (const p of c.ps) { const k = c.int(0, 1); c.ch.priv[p] = { title: 'Your hint', secret: true, big: k ? `It lasts at least ${c.int(3, t)} seconds` : `It blows by second ${c.int(t, 10)}` }; }
    },
    spec: () => ({ kind: 'number', min: 1, max: 10, prompt: 'Seconds to hold', unit: '' }),
    resolve(c) {
      const r = out(), t = c.ch.data.t as number, rows = c.ps.map(p => ({ p, v: c.in<number>(p) ?? 1 })).sort((a, b) => b.v - a.v);
      for (const x of rows) { const ok = x.v < t; r.add(x.p, ok ? 30 * x.v : -60).stat(x.p, 'gamble', ok ? 30 * x.v : -60); }
      r.beat({ t: 'picks', title: 'Holding on', rows: rows.map(x => ({ pid: x.p, label: `${x.v}s`, tone: x.v < t ? 'good' as Tone : 'bad' as Tone, sub: x.v < t ? `+$${30 * x.v}` : 'BOOM' })) });
      return r.say(`The fuse blew at ${t} seconds`, 'bad', undefined, 'bolt').o;
    },
  },
  {
    id: 'meet', name: 'The Meeting Point', tag: 'Meet your crew. Avoid the crowd. Avoid the cop.', icon: 'map', kind: 'coord', min: 4, max: 24,
    rules: ['Pick a spot in town.', 'Two or three of you meet: +$40 each per other crook there. Four or more: busted, -$50.', 'One of you may be an undercover cop: everyone they meet loses $75 to them.'],
    talk: 'Name a spot. Lead them into a trap. Or not.',
    setup(c) {
      const cop = c.ps.length >= 6 ? c.pick(c.ps) : null; c.ch.data.cop = cop;
      c.ch.pub = { title: 'Town', cols: 3, cards: K.SPOTS.map(s => ({ label: s.label, icon: s.icon })) };
      for (const p of c.ps) c.ch.priv[p] = p === cop ? { title: 'Undercover', big: 'You are the cop', secret: true, text: ['Everyone at your spot pays you $75.'] } : { title: 'You are a crook', big: 'Find your crew', secret: true, text: [c.ps.length >= 6 ? 'There may be a cop among you.' : 'No cops tonight. Probably.'] };
    },
    spec: () => choice('Meet at', K.SPOTS.map((s, i) => opt(String(i), s.label, { icon: s.icon })), { cols: 3 }),
    resolve(c) {
      const r = out(), cop = c.ch.data.cop as Pid | null, g = groups(c, K.SPOTS.map((_, i) => String(i))), cards: Card[] = [];
      for (const [id, ps] of g) {
        if (!ps.length) continue;
        const crooks = ps.filter(p => p !== cop);
        let tone: Tone = 'info', note = 'Alone';
        if (cop && ps.includes(cop)) { for (const p of crooks) r.add(p, -75).add(cop, 75).stat(p, 'betrayed'); tone = 'betray'; note = 'Raided by the cop'; }
        else if (ps.length >= 4) { for (const p of ps) r.add(p, -50); tone = 'bad'; note = 'Busted'; }
        else if (ps.length >= 2) { for (const p of ps) r.add(p, 40 * (ps.length - 1)).stat(p, 'trust'); tone = 'good'; note = 'Crew assembled'; }
        cards.push({ label: K.SPOTS[Number(id)].label, icon: K.SPOTS[Number(id)].icon, tone, value: note, sub: ps.map(c.name).join(', ') });
      }
      r.beat({ t: 'cards', title: 'Who went where', cols: 3, cards });
      return (cop ? r.say(`The cop was ${c.name(cop)}`, 'betray', undefined, 'cuffs') : r).o;
    },
  },
  {
    id: 'boss', name: 'The Boss\'s Cut', tag: 'The Boss splits the vault. The crew can mutiny.', icon: 'crown', kind: 'split', min: 4, max: 16,
    stages: 2,
    rules: ['One player is the Boss and splits a $60-per-player vault however they like.', 'Everyone else votes: approve or mutiny.', 'A majority mutinies: the Boss loses $100 and the mutineers split the vault.'],
    talk: 'Boss: make promises. Crew: make demands.',
    setup(c) { const b = c.pick(c.ps); c.ch.data = { boss: b, vault: 60 * c.ps.length }; c.ch.pub = { big: `${c.name(b)} is the Boss`, cards: [{ label: 'The vault', value: $(60 * c.ps.length), icon: 'vault', tone: 'gold' }] }; c.ch.priv[b] = { title: 'You are the Boss', big: $(60 * c.ps.length), secret: true, text: ['Split it. Keep them loyal, or keep it all.'] }; },
    spec(c, p, s) {
      const { boss, vault } = c.ch.data;
      if (s === 0) return p === boss ? { kind: 'allocate', total: vault, step: 10, buckets: c.ps.map(q => opt(q, q === p ? 'Me' : c.name(q))), prompt: `Split ${$(vault)}` } : null;
      if (p === boss) return null;
      const a = c.in<number[]>(boss, 0), mine = a ? a[c.ps.indexOf(p)] : Math.floor(vault / c.ps.length), bossCut = a ? a[c.ps.indexOf(boss)] : 0;
      return choice(`Your cut: ${$(mine)}`, [opt('y', 'Approve', { icon: 'handshake', tone: 'good' }), opt('n', 'Mutiny', { icon: 'fist', tone: 'betray' })], { cols: 2, hint: `The Boss keeps ${$(bossCut)}` });
    },
    resolve(c) {
      const r = out(), { boss, vault } = c.ch.data as { boss: Pid; vault: number };
      const a = c.in<number[]>(boss, 0) ?? c.ps.map(() => Math.floor(vault / c.ps.length / 10) * 10);
      const crew = c.ps.filter(p => p !== boss), g = groups(c, ['y', 'n'], 1), mut = g.get('n')!;
      r.beat({ t: 'picks', title: 'The split', rows: c.ps.map((p, i) => ({ pid: p, label: $(a[i] ?? 0), tone: p === boss ? 'gold' as Tone : undefined })) });
      r.beat({ t: 'tally', bars: [{ label: 'Approve', pids: g.get('y')!, tone: 'good' }, { label: 'Mutiny', pids: mut, tone: 'betray' }] });
      if (mut.length * 2 > crew.length) {
        r.add(boss, -100).stat(boss, 'betrayed');
        for (const p of mut) r.add(p, Math.floor(vault / mut.length / 10) * 10).stat(p, 'betray');
        return r.say('MUTINY!', 'betray', `${c.name(boss)} is thrown overboard`, 'fist').recap(`The crew mutinied against ${c.name(boss)}.`, 'betray').o;
      }
      c.ps.forEach((p, i) => r.add(p, a[i] ?? 0));
      for (const p of g.get('y')!) r.stat(p, 'trust');
      return r.say('The split stands', 'gold', `${c.name(boss)} keeps ${$(a[c.ps.indexOf(boss)] ?? 0)}`, 'crown').o;
    },
  },
  {
    id: 'poker', name: 'Poker Face', tag: 'One card. All the bluff.', icon: 'card', kind: 'bluff', min: 4, max: 24,
    rules: ['Everyone gets a card from 1 to 10.', 'Raise ($50 in) or fold.', 'Highest card among the raisers takes the pot: $100 from the house plus every raise.'],
    talk: 'Show confidence. Make them fold.',
    setup(c) { for (const p of c.ps) { const v = c.int(1, 10); c.ch.data[p] = v; c.ch.priv[p] = { title: 'Your card', big: String(v), secret: true, cards: [{ label: String(v), icon: 'card', tone: v >= 8 ? 'good' : v <= 3 ? 'bad' : 'info' }] }; } c.ch.pub = { big: 'Raise or fold', cards: [{ label: 'The pot', value: '$100 + raises', icon: 'coin', tone: 'gold' }] }; },
    spec: () => choice('Raise or fold?', [opt('r', 'Raise $50', { icon: 'coin', tone: 'gold' }), opt('f', 'Fold', { icon: 'card' })], { cols: 2 }),
    resolve(c) {
      const r = out(), raisers = c.ps.filter(p => c.in(p) === 'r'), pot = 100 + 50 * raisers.length;
      for (const p of raisers) r.add(p, -50);
      const best = Math.max(0, ...raisers.map(p => c.ch.data[p])), win = raisers.filter(p => c.ch.data[p] === best);
      for (const p of win) { r.add(p, round10(pot / win.length)).stat(p, 'gamble', round10(pot / win.length) - 50); if (best <= 5) r.stat(p, 'lies').recap(`${c.name(p)} won Poker Face holding a ${best}.`, 'betray'); }
      r.beat({ t: 'picks', title: 'Cards up', rows: c.ps.map(p => ({ pid: p, label: String(c.ch.data[p]), sub: raisers.includes(p) ? 'Raised' : 'Folded', tone: win.includes(p) ? 'good' as Tone : raisers.includes(p) ? 'bad' as Tone : undefined })).sort((a, b) => Number(b.label) - Number(a.label)) });
      return (win.length ? r.say(`${win.map(c.name).join(' & ')} take${win.length > 1 ? '' : 's'} ${$(pot)}`, 'gold', `Best card: ${best}`, 'card') : r.say('Everyone folded', 'warn')).o;
    },
  },
  {
    id: 'quickdraw', name: 'Quick Draw', tag: 'Wait for it...', icon: 'clock', kind: 'reflex', min: 4, max: 24, noTalk: true, decideX: 0.8,
    rules: ['Hold your thumb over your phone. Stare down your rivals.', 'When your screen says DRAW, tap.', 'Fastest three win $150, $80, $40. Tap early: -$50.'],
    talk: '',
    setup(c) { c.ch.pub = { big: 'Get ready', text: ['Wait for DRAW. Then tap.'] }; },
    decideStart(c, now) { c.ch.data.fired = false; c.ch.wakeAt = now + 3000 + Math.floor(c.rng() * 4000); c.ch.pub = { big: 'WAIT...' }; },
    wake(c) { c.ch.data.fired = true; c.ch.pub = { big: 'DRAW!' }; },
    spec: () => ({ kind: 'tap', prompt: 'Tap on DRAW' }),
    resolve(c) {
      const r = out(), t = c.ps.map(p => ({ p, v: c.in<number>(p) })), valid = t.filter(x => x.v !== undefined && x.v >= 80).sort((a, b) => a.v! - b.v!);
      [150, 80, 40].forEach((n, i) => valid[i] && r.add(valid[i].p, n));
      for (const x of t) if (x.v !== undefined && x.v < 80) r.add(x.p, -50).stat(x.p, 'chaos');
      return r.beat({ t: 'picks', title: 'Reaction times', rows: [...valid.map((x, i) => ({ pid: x.p, label: `${x.v} ms`, tone: i < 3 ? 'good' as Tone : undefined })), ...t.filter(x => x.v === undefined || x.v < 80).map(x => ({ pid: x.p, label: x.v === undefined ? 'Asleep' : 'False start', tone: 'bad' as Tone }))] }).o;
    },
  },
  {
    id: 'alibi', name: 'The Alibi', tag: 'Get your story straight.', icon: 'cuffs', kind: 'pairs', min: 4, max: 24, privateChoices: true,
    stages: 3, decideX: 0.6,
    rules: ['Secret pairs. You were together last night, supposedly.', 'You will be questioned separately, three questions.', 'Every matching answer: +$50 each.'],
    talk: 'Find your partner. Agree on a story without knowing the questions.',
    setup(c) {
      const pairs = c.pairs(); c.ch.data = { pairs, qs: c.shuffle(K.ALIBI).slice(0, 3) }; c.ch.pub = pairBoard(pairs.length);
      for (const [a, b] of pairs) { c.ch.priv[a] = partnerCard(c, b, ['Questions come later. Prepare.']); if (b) c.ch.priv[b] = partnerCard(c, a, ['Questions come later. Prepare.']); }
    },
    spec: (c, _p, s) => { const q = c.ch.data.qs[s]; return choice(`Question ${s + 1}: ${q.q}`, (q.a as string[]).map((a, i) => opt(String(i), a)), { cols: 2 }); },
    resolve(c) {
      const r = out(), pairs: { a: Pid; b: Pid | null; al: string; bl: string; tone?: Tone }[] = [];
      for (const [a, b] of c.ch.data.pairs as [Pid, Pid | null][]) {
        let n = 0;
        for (let s = 0; s < 3; s++) { const x = c.in(a, s), y = b ? c.in(b, s) : String(c.int(0, 3)); if (x !== undefined && x === y) n++; }
        r.add(a, 50 * n).add(b, 50 * n); if (n === 3) r.stat(a, 'predict').stat(b, 'predict');
        pairs.push({ a, b, al: `${n} / 3`, bl: n === 3 ? 'Airtight' : n ? 'Shaky' : 'Busted', tone: n >= 2 ? 'good' : 'bad' });
      }
      return r.beat({ t: 'pairs', title: 'Stories checked', pairs }).o;
    },
  },
  {
    id: 'expert', name: 'Fake Expert', tag: 'Invent a definition. Spot the real one.', icon: 'pencil', kind: 'words', min: 4, max: 16,
    stages: 2, noTalk: true, stageTalk: [false, true],
    rules: ['A strange real word. Write a fake definition that sounds true.', 'Then vote for the real definition.', 'Find it: +$100. Each player fooled by yours: +$50 to you.'],
    talk: 'Defend your definition. Attack the others.',
    setup(c) { const w = c.pick(K.WORDS_DEFS); c.ch.data = { w }; c.ch.pub = { big: w.word, text: ['What does it mean?'] }; },
    spec(c, p, s) {
      if (s === 0) return { kind: 'text', max: 70, prompt: `Fake a definition for "${c.ch.data.w.word}"`, placeholder: 'Sounds legit...' };
      return choice('Which is the real definition?', (c.ch.data.opts as { id: string; text: string; by: Pid[] }[]).filter(o => !o.by.includes(p)).map(o => opt(o.id, o.text)));
    },
    stageEnd(c, s) {
      if (s) return;
      const truth: string = c.ch.data.w.def, norm = (x: string) => x.toLowerCase().replace(/[^a-z]/g, '');
      const opts: { id: string; text: string; by: Pid[]; real?: boolean }[] = [{ id: 'real', text: truth, by: [], real: true }];
      for (const p of c.ps) {
        const t = c.in<string>(p, 0);
        if (!t) continue;
        const same = opts.find(o => norm(o.text) === norm(t));
        if (same?.real) { c.ch.data.psychic = [...(c.ch.data.psychic ?? []), p]; continue; }
        if (same) same.by.push(p); else opts.push({ id: `f${opts.length}`, text: t[0].toUpperCase() + t.slice(1), by: [p] });
      }
      c.ch.data.opts = c.shuffle(opts);
      c.ch.pub = { big: c.ch.data.w.word, cards: c.ch.data.opts.map((o: { text: string }, i: number) => ({ label: `${i + 1}. ${o.text}` })), cols: 1 };
    },
    resolve(c) {
      const r = out(), opts = c.ch.data.opts as { id: string; text: string; by: Pid[]; real?: boolean }[], g = groups(c, opts.map(o => o.id), 1);
      for (const p of c.ch.data.psychic ?? []) r.add(p, 100).note(p, 'You wrote the real definition!');
      for (const o of opts) for (const p of g.get(o.id)!) { if (o.real) r.add(p, 100).stat(p, 'predict'); else for (const a of o.by) r.add(a, 50).stat(a, 'lies'); }
      return r.beat({ t: 'tally', title: c.ch.data.w.word, bars: opts.map(o => ({ label: o.real ? `REAL: ${o.text}` : `${o.text} (${o.by.map(c.name).join(', ')})`, pids: g.get(o.id)!, tone: o.real ? 'good' as Tone : 'betray' as Tone })) }).o;
    },
  },
  {
    id: 'scale', name: 'The Scale', tag: 'Describe your number without saying it.', icon: 'scale', kind: 'words', min: 4, max: 16,
    rules: ['Everyone has a secret number from 1 to 100.', 'Describe it with something from the theme, nothing more.', 'Then guess your rank in the group, lowest is 1. Exact: +$80. Off by one: +$20.'],
    talk: 'Name a thing that matches your number. Argue about the order.',
    setup(c) {
      const t = c.pick(K.SCALES), nums = c.shuffle(Array.from({ length: 100 }, (_, i) => i + 1)).slice(0, c.ps.length);
      c.ch.data = { t, n: Object.fromEntries(c.ps.map((p, i) => [p, nums[i]])) };
      c.ch.pub = { big: t.theme, cards: [{ label: '1', sub: t.low }, { label: '100', sub: t.high }], cols: 2 };
      for (const p of c.ps) c.ch.priv[p] = { title: 'Your number', big: String(c.ch.data.n[p]), secret: true, text: [`1 = ${t.low}, 100 = ${t.high}`] };
    },
    spec: c => ({ kind: 'number', min: 1, max: c.ps.length, prompt: `Your rank (1 = lowest, ${c.ps.length} = highest)` }),
    resolve(c) {
      const r = out(), n = c.ch.data.n as Record<Pid, number>, order = [...c.ps].sort((a, b) => n[a] - n[b]);
      order.forEach((p, i) => { const g = c.in<number>(p); if (g === i + 1) r.add(p, 80).stat(p, 'predict'); else if (g !== undefined && Math.abs(g - i - 1) === 1) r.add(p, 20); });
      return r.beat({ t: 'picks', title: 'True order', rows: order.map((p, i) => ({ pid: p, label: String(n[p]), sub: `Rank ${i + 1}, guessed ${c.in(p) ?? '-'}`, tone: c.in(p) === i + 1 ? 'good' as Tone : undefined })) }).o;
    },
  },
  {
    id: 'partners', name: 'Partners in Crime', tag: 'Pick your crew. Hope they pick you back.', icon: 'handshake', kind: 'alliance', min: 4, max: 24,
    rules: ['Pick up to two partners in secret.', 'Every mutual pick: +$100 to both.', 'Picked but not picking back: +$20. Nobody picked you: -$30.'],
    talk: 'Form alliances. Then see who meant it.',
    setup(c) { c.ch.pub = { big: 'Choose your crew' }; },
    spec: (c, p) => players(c, p, 'My partners', { min: 1, max: 2 }),
    resolve(c) {
      const r = out(), picks = (p: Pid) => c.in<Pid[]>(p) ?? [], pairs: { a: Pid; b: Pid | null; al: string; bl: string; tone?: Tone }[] = [];
      const picked = new Set<Pid>();
      for (const p of c.ps) for (const q of picks(p)) {
        picked.add(q);
        if (picks(q).includes(p)) { if (p < q) { r.add(p, 100).add(q, 100).stat(p, 'trust').stat(q, 'trust'); pairs.push({ a: p, b: q, al: 'Partner', bl: 'Partner', tone: 'good' }); } }
        else { r.add(q, 20).stat(p, 'betrayed'); pairs.push({ a: p, b: q, al: 'Picked', bl: 'Ignored them', tone: 'betray' }); }
      }
      for (const p of c.ps) if (!picked.has(p)) r.add(p, -30);
      return r.beat({ t: 'pairs', title: 'Alliances', pairs }).o;
    },
  },
  {
    id: 'snitch', name: 'The Snitch', tag: 'Stay quiet together, or sell someone out.', icon: 'phone', kind: 'betray', min: 4, max: 24,
    rules: ['Snitch on one player, or stay quiet.', 'Each snitched player loses $100, split between their snitches. Two who snitch on each other both lose $50 instead.', 'If nobody snitches at all, everyone gets $60.'],
    talk: 'Swear the code of silence.',
    setup(c) { c.ch.pub = { big: 'The code of silence', cards: [{ label: 'Everyone quiet', value: '+$60 each', icon: 'handshake', tone: 'good' }] }; },
    spec: (c, p) => players(c, p, 'Snitch on', { none: 'Stay quiet' }),
    resolve(c) {
      const r = out(), v = votes(c);
      if (!v.size) { for (const p of c.ps) r.add(p, 60).stat(p, 'trust'); return r.say('Nobody talked', 'good', 'Everyone gets $60', 'handshake').o; }
      const rows: { pid: Pid; label: string; tone?: Tone }[] = [];
      for (const [t, snitches] of v) {
        const mutual = snitches.filter(s => one(c.in(t)) === s);
        for (const s of mutual) r.add(s, -50);
        const rest = snitches.filter(s => !mutual.includes(s));
        if (mutual.length) r.add(t, -50);
        if (rest.length) { r.add(t, -100).stat(t, 'betrayed'); for (const s of rest) r.add(s, round10(100 / rest.length)).stat(s, 'betray'); }
        rows.push({ pid: t, label: `Snitched on by ${snitches.map(c.name).join(', ')}`, tone: 'betray' });
      }
      return r.beat({ t: 'picks', title: 'Rats', rows }).recap(`${v.size} player${v.size > 1 ? 's were' : ' was'} snitched on.`, 'betray').o;
    },
  },
  {
    id: 'showdown', name: 'The Showdown', tag: 'Lawyer beats Cop. Cop beats Crook. Crook beats Lawyer.', icon: 'fist', kind: 'rps', min: 4, max: 24,
    rules: ['Pick Lawyer, Cop or Crook.', 'Lawyer beats Cop, Cop beats Crook, Crook beats Lawyer.', '+$20 for every player you beat, -$20 for every player who beats you.'],
    talk: 'Announce your pick. Call their bluff.',
    setup(c) { c.ch.pub = { cols: 3, cards: [{ label: 'Lawyer', sub: 'beats Cop', icon: 'gavel' }, { label: 'Cop', sub: 'beats Crook', icon: 'cuffs' }, { label: 'Crook', sub: 'beats Lawyer', icon: 'mask' }] }; },
    spec: () => choice('Your pick', [opt('l', 'Lawyer', { icon: 'gavel' }), opt('p', 'Cop', { icon: 'cuffs' }), opt('k', 'Crook', { icon: 'mask' })], { cols: 3 }),
    resolve(c) {
      const r = out(), beats: Record<string, string> = { l: 'p', p: 'k', k: 'l' }, g = groups(c, ['l', 'p', 'k']);
      for (const p of c.ps) { const v = c.in<string>(p); if (!v) continue; r.add(p, 20 * (g.get(beats[v])!.length - g.get(Object.keys(beats).find(k => beats[k] === v)!)!.length)); }
      return r.beat({ t: 'tally', bars: [{ label: 'Lawyer', pids: g.get('l')!, icon: 'gavel' }, { label: 'Cop', pids: g.get('p')!, icon: 'cuffs' }, { label: 'Crook', pids: g.get('k')!, icon: 'mask' }] }).o;
    },
  },
  {
    id: 'vault', name: 'The Vault Code', tag: 'Crack it together. Someone wants you to fail.', icon: 'vault', kind: 'intel', min: 4, max: 24,
    rules: ['A four-digit code. Each of you knows one or two digits.', 'A secret Forger knows the whole code and wants most of you to get it wrong.', 'Enter the code: right gets $150. Forger wins $200 if fewer than half crack it.'],
    talk: 'Share digits. Spot the Forger feeding you fakes.',
    setup(c) {
      const code = Array.from({ length: 4 }, () => c.int(0, 9)), forger = c.pick(c.ps);
      c.ch.data = { code, forger };
      c.ch.pub = { big: '_ _ _ _', text: ['Four digits. One Forger.'] };
      c.ps.forEach((p, k) => {
        if (p === forger) { c.ch.priv[p] = { title: 'You are the Forger', big: code.join(' '), secret: true, text: ['Make most of them get it wrong: +$200.'] }; return; }
        const pos = new Set([k % 4, c.int(0, 3)]);
        c.ch.priv[p] = { title: 'Your digits', secret: true, cols: 4, cards: [0, 1, 2, 3].map(i => pos.has(i) ? { label: `#${i + 1}`, value: String(code[i]), tone: 'gold' as Tone } : { label: `#${i + 1}`, value: '?', hidden: true }) };
      });
    },
    spec: (c, p) => p === c.ch.data.forger ? null : ({ kind: 'assign', rows: [1, 2, 3, 4].map(i => opt(String(i), `Digit ${i}`)), options: Array.from({ length: 10 }, (_, i) => opt(String(i), String(i))), prompt: 'Enter the code' }),
    resolve(c) {
      const r = out(), { code, forger } = c.ch.data as { code: number[]; forger: Pid }, crew = c.ps.filter(p => p !== forger);
      const right = crew.filter(p => (c.in<string[]>(p) ?? []).join('') === code.join(''));
      for (const p of right) r.add(p, 150).stat(p, 'predict');
      r.beat({ t: 'picks', title: 'Codes entered', rows: crew.map(p => ({ pid: p, label: (c.in<string[]>(p) ?? ['-', '-', '-', '-']).join(' '), tone: right.includes(p) ? 'good' as Tone : 'bad' as Tone })) });
      r.say(`The code: ${code.join(' ')}`, 'gold', undefined, 'vault');
      if (right.length * 2 < crew.length) return r.add(forger, 200).stat(forger, 'lies').say(`The Forger was ${c.name(forger)}`, 'betray', 'Most of you fell for it: +$200', 'mask').recap(`${c.name(forger)} forged the vault code and fooled the table.`, 'betray').o;
      return r.say(`The Forger was ${c.name(forger)}`, 'good', 'Foiled', 'mask').o;
    },
  },
  {
    id: 'santa', name: 'Evil Santa', tag: 'Every gift must go. Some of them bite.', icon: 'gift', kind: 'gift', min: 4, max: 24,
    rules: ['You hold a wrapped gift worth between -$150 and $250. Only you know its value.', 'You must send it to someone.', 'You keep whatever gets sent to you.'],
    talk: 'Convince them to send you the good stuff.',
    setup(c) {
      const vals = [-150, -80, 0, 40, 80, 150, 250];
      for (const p of c.ps) { const v = c.pick(vals); c.ch.data[p] = v; c.ch.priv[p] = { title: 'Your gift', big: $(v), secret: true, cards: [{ label: 'Wrapped gift', value: $(v), icon: v < 0 ? 'bomb' : 'gift', tone: v < 0 ? 'bad' : v > 50 ? 'good' : 'info' }] }; }
      c.ch.pub = { big: 'Every gift must go', cards: [{ label: 'Gifts', value: '-$150 to $250', icon: 'gift', tone: 'gold' }] };
    },
    spec: (c, p) => players(c, p, 'Send my gift to'),
    resolve(c) {
      const r = out(), got = new Map<Pid, { from: Pid; v: number }[]>();
      for (const p of c.ps) { const t = one(c.in(p)) ?? c.pick(c.others(p)); got.set(t, [...(got.get(t) ?? []), { from: p, v: c.ch.data[p] }]); }
      const rows = c.ps.map(p => {
        const gs = got.get(p) ?? [], sum = gs.reduce((s, x) => s + x.v, 0);
        r.add(p, sum); if (sum > 0) r.stat(p, 'luck'); for (const x of gs) if (x.v < 0) r.stat(p, 'betrayed').stat(x.from, 'betray');
        return { pid: p, label: $(sum), sub: gs.length ? gs.map(x => `${$(x.v)} from ${c.name(x.from)}`).join(', ') : 'No gifts', tone: (sum > 0 ? 'good' : sum < 0 ? 'bad' : undefined) as Tone | undefined };
      });
      return r.beat({ t: 'picks', title: 'Unwrapped', rows: rows.sort((a, b) => parseInt(b.label.replace(/[^-\d]/g, '')) - parseInt(a.label.replace(/[^-\d]/g, ''))) }).o;
    },
  },
  {
    id: 'audit', name: 'The Tax Audit', tag: 'Declare your income. Or don\'t.', icon: 'envelope', kind: 'audit', min: 4, max: 24,
    stages: 2, stageTalk: [false, true],
    rules: ['You earned a secret income. Declare any amount; you pay 30% tax on what you declare.', 'Declarations go public. Then everyone may audit one player.', 'Caught under-declaring: pay double the gap to your auditors. Audit an honest player: pay them $30.'],
    talk: 'Who is hiding money? Who looks nervous?',
    setup(c) { for (const p of c.ps) { const v = c.int(5, 30) * 10; c.ch.data[p] = v; c.ch.priv[p] = { title: 'Your income', big: $(v), secret: true }; } c.ch.pub = { big: 'Declare your income', text: ['30% tax on what you declare.'] }; },
    spec: (c, p, s) => s === 0 ? { kind: 'number', min: 0, max: 300, step: 10, unit: '$', prompt: 'I declare' } : players(c, p, 'Audit', { none: 'No audit' }),
    stageEnd(c, s) { if (s === 0) c.ch.pub = { title: 'Declared incomes', cols: 4, cards: c.ps.map(p => ({ label: c.name(p), pid: p, value: $(c.in<number>(p, 0) ?? 0), icon: 'envelope' as IconId })) }; },
    resolve(c) {
      const r = out(), inc = (p: Pid) => c.ch.data[p] as number, dec = (p: Pid) => c.in<number>(p, 0) ?? 0;
      for (const p of c.ps) r.add(p, inc(p) - Math.round(dec(p) * 0.3));
      const v = votes(c, 1), rows: { pid: Pid; label: string; sub?: string; tone?: Tone }[] = [];
      for (const [t, auditors] of v) {
        const gap = inc(t) - dec(t);
        if (gap > 0) { r.add(t, -2 * gap); for (const a of auditors) r.add(a, round10(2 * gap / auditors.length)).stat(a, 'predict'); rows.push({ pid: t, label: 'Caught', sub: `Hid ${$(gap)}`, tone: 'bad' }); }
        else { for (const a of auditors) r.add(a, -30).add(t, 30); rows.push({ pid: t, label: 'Clean', sub: `Audited by ${auditors.map(c.name).join(', ')}`, tone: 'good' }); }
      }
      for (const p of c.ps) if (!v.has(p) && dec(p) < inc(p)) { r.stat(p, 'lies'); rows.push({ pid: p, label: 'Got away', sub: `Hid ${$(inc(p) - dec(p))}`, tone: 'betray' }); }
      return r.beat({ t: 'picks', title: 'The audit', rows }).o;
    },
  },
  {
    id: 'forgery', name: 'The Forgery', tag: 'Everyone draws the word. One of you never saw it.', icon: 'pencil', kind: 'draw', min: 4, max: 16,
    stages: 2, noTalk: true, stageTalk: [false, true], decideX: 2,
    rules: ['Everyone draws the secret word on their phone, except the Forger, who only knows the category.', 'All drawings go up on the board.', 'Vote for the Forger. Caught: voters +$75. Escaped: Forger +$200.'],
    talk: 'Whose drawing is a fake?',
    setup(c) {
      const cat = c.pick(K.CATEGORIES), word = c.pick(cat.words), f = c.pick(c.ps);
      c.ch.data = { word, f, cat: cat.cat };
      c.ch.pub = { big: `Category: ${cat.cat}`, text: ['Everyone is drawing. One is faking.'] };
      for (const p of c.ps) c.ch.priv[p] = p === f ? { title: 'You are the Forger', big: '???', secret: true, text: [`Category: ${cat.cat}`, 'Draw something that fits.'] } : { title: 'Draw this', big: word, secret: true, text: [`Category: ${cat.cat}`] };
    },
    spec: (c, p, s) => s === 0 ? { kind: 'draw', word: p === c.ch.data.f ? undefined : c.ch.data.word, prompt: p === c.ch.data.f ? `Fake it: ${c.ch.data.cat}` : `Draw: ${c.ch.data.word}` } : players(c, p, 'The Forger is'),
    stageEnd(c, s) { if (s === 0) c.ch.pub = { big: `Category: ${c.ch.data.cat}`, gallery: c.ps.map(p => ({ pid: p, ink: c.in<any>(p, 0) ?? c.ch.ink[p] ?? [] })) }; },
    resolve(c) {
      const r = out(), { f, word } = c.ch.data, v = votes(c, 1), hot = most(v);
      r.beat(voteBars(c, v, hot));
      r.beat({ t: 'gallery', title: `The word was ${word}`, items: c.ps.map(p => ({ pid: p, ink: c.in<any>(p, 0) ?? c.ch.ink[p] ?? [], tone: p === f ? 'betray' as Tone : undefined, label: p === f ? 'FORGER' : undefined })) });
      if (hot.length === 1 && hot[0] === f) { for (const p of v.get(f) ?? []) r.add(p, 75).stat(p, 'predict'); return r.add(f, -50).say(`Caught: ${c.name(f)}`, 'good', undefined, 'pencil').o; }
      return r.add(f, 200).stat(f, 'lies').say(`${c.name(f)} forged it`, 'betray', 'And got away: +$200', 'mask').recap(`${c.name(f)} faked a masterpiece in The Forgery.`, 'betray').o;
    },
  },
];

export const BY_ID: Record<string, ChallengeDef> = Object.fromEntries(CHALLENGES.map(c => [c.id, c]));

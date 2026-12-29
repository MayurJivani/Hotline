// One control per decision kind. Every widget ends in the same big Lock it in button.
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { Board, PlayerView, Pid, Spec, Stroke } from '../shared/types';
import { Icon, INK, InkView, Portrait } from './art';
import { act, call } from './net';
import { buzz, sfx } from './sound';

type Props = { spec: Spec; board: Board; players: Record<Pid, PlayerView>; note: string | null };

export function Decide(props: Props) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (value: unknown) => {
    setBusy(true); setError(null);
    const r = await act('submit', { value });
    setBusy(false);
    if (r.error) { setError(r.error); buzz([40, 40, 40]); return false; }
    sfx.lock(); buzz(30);
    return true;
  };
  const { spec } = props;
  return (
    <div className="flex flex-col gap-3 w-full">
      <h2 className="display text-2xl text-center leading-tight">{spec.prompt}</h2>
      {spec.hint && <p className="text-center font-bold text-acid">{spec.hint}</p>}
      {spec.kind === 'choice' && <Choice spec={spec} send={send} busy={busy} />}
      {spec.kind === 'player' && <PlayerPick spec={spec} players={props.players} send={send} busy={busy} />}
      {spec.kind === 'number' && <NumberPick spec={spec} send={send} busy={busy} />}
      {spec.kind === 'allocate' && <Allocate spec={spec} send={send} busy={busy} />}
      {spec.kind === 'text' && <TextIn spec={spec} send={send} busy={busy} note={props.note} />}
      {spec.kind === 'rank' && <Rank spec={spec} send={send} busy={busy} />}
      {spec.kind === 'assign' && <Assign spec={spec} send={send} busy={busy} />}
      {spec.kind === 'draw' && <Draw spec={spec} send={send} busy={busy} />}
      {spec.kind === 'tap' && <Tap board={props.board} send={send} />}
      {error && <p role="alert" className="text-center font-bold text-bad">{error}</p>}
    </div>
  );
}

type S<K extends Spec['kind']> = { spec: Extract<Spec, { kind: K }>; send: (v: unknown) => Promise<boolean>; busy: boolean };
const Lock = ({ ok, busy, onClick, label = 'Lock it in' }: { ok: boolean; busy: boolean; onClick: () => void; label?: string }) =>
  <button type="button" className="btn btn-pink w-full sticky bottom-3 z-10" disabled={!ok || busy} onClick={onClick}>{label}</button>;

function Choice({ spec, send, busy }: S<'choice'>) {
  const [v, set] = useState<string | null>(null);
  const cols = spec.cols ?? 1;
  return <>
    <div role="radiogroup" aria-label={spec.prompt} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {spec.options.map(o => (
        <button key={o.id} type="button" role="radio" aria-checked={v === o.id} className={`tile ${cols === 1 ? '!flex-row !justify-start text-left' : ''}`} onClick={() => { set(o.id); sfx.tap(); buzz(10); }}>
          {o.icon && <Icon id={o.icon} className="w-7 h-7 shrink-0" />}
          <span className="flex flex-col"><span className="leading-tight">{o.label}</span>{o.sub && <span className="text-sm opacity-75 font-semibold">{o.sub}</span>}</span>
        </button>
      ))}
    </div>
    <Lock ok={v !== null} busy={busy} onClick={() => void send(v)} />
  </>;
}

function PlayerPick({ spec, players, send, busy }: S<'player'> & { players: Record<Pid, PlayerView> }) {
  const [v, set] = useState<Pid[]>([]);
  const max = spec.max ?? 1, min = spec.none !== undefined ? 0 : spec.min ?? 1;
  const toggle = (p: Pid) => { sfx.tap(); buzz(10); set(s => s.includes(p) ? s.filter(x => x !== p) : max === 1 ? [p] : s.length < max ? [...s, p] : s); };
  return <>
    {max > 1 && <p className="text-center font-bold text-mute">Pick up to {max}</p>}
    <div role="group" aria-label={spec.prompt} className="grid grid-cols-3 gap-2">
      {spec.options.map(p => (
        <button key={p} type="button" aria-pressed={v.includes(p)} className="tile !min-h-0 !p-2" onClick={() => toggle(p)}>
          <Portrait i={players[p]?.avatar ?? 0} className="w-14 h-14" />
          <span className="text-sm truncate max-w-full">{players[p]?.name}</span>
        </button>
      ))}
    </div>
    {spec.none !== undefined && <button type="button" aria-pressed={v.length === 0} className="tile" onClick={() => set([])}>{spec.none}</button>}
    <Lock ok={v.length >= Math.max(min, spec.none !== undefined ? 0 : 1)} busy={busy} onClick={() => void send(v)} label={spec.none !== undefined && !v.length ? spec.none : 'Lock it in'} />
  </>;
}

function NumberPick({ spec, send, busy }: S<'number'>) {
  const step = spec.step ?? 1, steps = (spec.max - spec.min) / step;
  const [v, set] = useState(spec.min + Math.round(steps / 2) * step);
  const [typed, setTyped] = useState('');
  const keypad = steps > 200;
  const n = keypad ? Number(typed) : v;
  const valid = Number.isInteger(n) && n >= spec.min && n <= spec.max && (keypad ? typed !== '' : true);
  const bump = (d: number) => { sfx.tap(); set(x => Math.min(spec.max, Math.max(spec.min, x + d * step))); };
  return <>
    {keypad ? (
      <input className="field comic text-5xl text-center" inputMode="numeric" pattern="[0-9]*" aria-label={spec.prompt} value={typed} onChange={e => setTyped(e.target.value.replace(/\D/g, '').slice(0, 7))} placeholder={`${spec.min} to ${spec.max}`} />
    ) : <>
      <div className="flex items-center justify-between gap-3">
        <button type="button" className="btn btn-ghost !w-16 !h-16 !p-0 text-4xl" aria-label="Less" onClick={() => bump(-1)} disabled={v <= spec.min}>-</button>
        <motion.div key={v} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="comic text-7xl text-acid tnum" aria-live="polite">{spec.unit === '$' ? '$' : ''}{v}</motion.div>
        <button type="button" className="btn btn-ghost !w-16 !h-16 !p-0 text-4xl" aria-label="More" onClick={() => bump(1)} disabled={v >= spec.max}>+</button>
      </div>
      <input type="range" className="w-full accent-[#FF2E7E] h-10" min={spec.min} max={spec.max} step={step} value={v} onChange={e => set(Number(e.target.value))} aria-label={spec.prompt} />
      <div className="flex justify-between text-sm font-bold text-mute"><span>{spec.unit}{spec.min}</span><span>{spec.unit}{spec.max}</span></div>
    </>}
    <Lock ok={valid} busy={busy} onClick={() => void send(n)} />
  </>;
}

function Allocate({ spec, send, busy }: S<'allocate'>) {
  const step = spec.step ?? 1;
  const [a, set] = useState(spec.buckets.map(() => 0));
  const used = a.reduce((s, x) => s + x, 0), left = spec.total - used;
  const bump = (i: number, d: number) => { sfx.tap(); set(s => s.map((x, j) => j === i ? Math.max(0, Math.min(x + d * step, x + left)) : x)); };
  return <>
    <div className="comic text-3xl text-center text-acid" aria-live="polite">${left} left to place</div>
    <div className="flex flex-col gap-2">
      {spec.buckets.map((b, i) => (
        <div key={b.id} className="flex items-center gap-2 rounded-2xl bg-plum2 border-2 border-cream/15 p-2">
          <Icon id={b.icon} className="w-6 h-6 text-cyan shrink-0" />
          <span className="font-extrabold flex-1 min-w-0 truncate">{b.label}</span>
          <button type="button" className="btn btn-ghost btn-sm !w-11 !p-0" aria-label={`Less to ${b.label}`} onClick={() => bump(i, -1)} disabled={!a[i]}>-</button>
          <span className="comic text-2xl w-16 text-center tnum">${a[i]}</span>
          <button type="button" className="btn btn-sm !w-11 !p-0" aria-label={`More to ${b.label}`} onClick={() => bump(i, 1)} disabled={left < step}>+</button>
        </div>
      ))}
    </div>
    <Lock ok busy={busy} onClick={() => void send(a)} />
  </>;
}

function TextIn({ spec, send, busy, note }: S<'text'> & { note: string | null }) {
  const [v, set] = useState('');
  return (
    <form className="flex flex-col gap-2" onSubmit={async e => { e.preventDefault(); if (await send(v) && spec.repeat) set(''); }}>
      <input className="field text-xl" value={v} onChange={e => set(e.target.value)} maxLength={spec.max} placeholder={spec.placeholder} aria-label={spec.prompt} autoComplete="off" autoCapitalize="sentences" />
      {note && <p className="text-center font-bold text-acid" aria-live="polite">{note}</p>}
      <button className="btn btn-pink w-full" disabled={!v.trim() || busy}>{spec.repeat ? 'Guess' : 'Lock it in'}</button>
    </form>
  );
}

function Rank({ spec, send, busy }: S<'rank'>) {
  const [order, set] = useState(spec.items.map(i => i.id));
  const move = (k: number, d: number) => { sfx.tap(); set(o => { const n = [...o]; [n[k], n[k + d]] = [n[k + d], n[k]]; return n; }); };
  return <>
    <ol className="flex flex-col gap-2">
      {order.map((id, k) => { const it = spec.items.find(i => i.id === id)!; return (
        <motion.li layout key={id} className="flex items-center gap-2 rounded-2xl bg-cream text-ink border-[3px] border-ink p-2">
          <span className="comic text-2xl w-8 text-center">{k + 1}</span><Icon id={it.icon} className="w-6 h-6" /><span className="font-extrabold flex-1">{it.label}</span>
          <button type="button" className="btn btn-ghost btn-sm !w-11 !p-0" aria-label={`Move ${it.label} up`} disabled={k === 0} onClick={() => move(k, -1)}>↑</button>
          <button type="button" className="btn btn-ghost btn-sm !w-11 !p-0" aria-label={`Move ${it.label} down`} disabled={k === order.length - 1} onClick={() => move(k, 1)}>↓</button>
        </motion.li>
      ); })}
    </ol>
    <Lock ok busy={busy} onClick={() => void send(order)} />
  </>;
}

function Assign({ spec, send, busy }: S<'assign'>) {
  const [a, set] = useState<string[]>(spec.rows.map(() => ''));
  return <>
    <div className="flex flex-col gap-2">
      {spec.rows.map((r, i) => (
        <label key={r.id} className="flex items-center gap-2 rounded-2xl bg-plum2 border-2 border-cream/15 p-2 font-extrabold">
          <span className="flex-1 min-w-0 truncate">{r.label}</span>
          <select className="field !w-32 !py-2 comic text-2xl" value={a[i]} onChange={e => set(s => s.map((x, j) => j === i ? e.target.value : x))}>
            <option value="" disabled>?</option>
            {spec.options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
      ))}
    </div>
    <Lock ok={a.every(Boolean)} busy={busy} onClick={() => void send(a)} />
  </>;
}

/** The sketch pad. Live strokes go up as you draw so the table can watch. */
function Draw({ spec, send, busy }: S<'draw'>) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [color, setColor] = useState(0), [w, setW] = useState(5);
  const box = useRef<HTMLDivElement>(null), cur = useRef<Stroke | null>(null), dirty = useRef(false), latest = useRef(strokes);
  latest.current = strokes;
  useEffect(() => { const i = setInterval(() => { if (dirty.current) { dirty.current = false; void call('ink', { strokes: latest.current }); } }, 700); return () => clearInterval(i); }, []);
  const pt = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return [Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 1000), Math.round(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * 1000)]; };
  const down = (e: React.PointerEvent) => { (e.target as Element).setPointerCapture(e.pointerId); cur.current = { c: color, w, p: pt(e) }; setStrokes(s => [...s, cur.current!]); };
  const moveP = (e: React.PointerEvent) => {
    const s = cur.current; if (!s) return;
    const [x, y] = pt(e), n = s.p.length;
    if (Math.abs(x - s.p[n - 2]) + Math.abs(y - s.p[n - 1]) < 6 || n > 580) return;
    s.p = [...s.p, x, y]; setStrokes(a => [...a.slice(0, -1), { ...s }]);
  };
  const up = () => { cur.current = null; dirty.current = true; };
  return <>
    {spec.word && <p className="text-center font-extrabold">Draw: <span className="comic text-2xl text-acid">{spec.word}</span></p>}
    <div ref={box} className="relative w-full aspect-square touch-none rounded-xl border-[3px] border-ink overflow-hidden" onPointerDown={down} onPointerMove={moveP} onPointerUp={up} onPointerCancel={up} aria-label="Drawing pad" role="img">
      <InkView strokes={strokes} className="w-full h-full pointer-events-none" />
    </div>
    <div className="flex items-center gap-1.5 flex-wrap justify-center">
      {INK.slice(0, 6).map((c, i) => <button key={c} type="button" aria-label={`Colour ${i + 1}`} aria-pressed={color === i} className={`w-9 h-9 rounded-full border-[3px] ${color === i ? 'border-acid scale-110' : 'border-ink'}`} style={{ background: c }} onClick={() => setColor(i)} />)}
      <button type="button" className="tile !min-h-0 !px-3 !py-1.5" aria-pressed={w === 12} onClick={() => setW(x => x === 5 ? 12 : 5)}>{w === 5 ? 'Thin' : 'Thick'}</button>
      <button type="button" className="tile !min-h-0 !px-3 !py-1.5" onClick={() => { setStrokes(s => s.slice(0, -1)); dirty.current = true; }}>Undo</button>
      <button type="button" className="tile !min-h-0 !px-3 !py-1.5" onClick={() => { setStrokes([]); dirty.current = true; }}>Clear</button>
    </div>
    <Lock ok={strokes.length > 0} busy={busy} onClick={() => void send(strokes)} label="Done drawing" />
  </>;
}

/** Quick Draw: the button arms when the board says DRAW, and the reaction is timed on this phone. */
function Tap({ board, send }: { board: Board; send: (v: unknown) => Promise<boolean> }) {
  const fired = board.big === 'DRAW!';
  const at = useRef<number | null>(null), done = useRef(false);
  useEffect(() => { if (fired) { at.current = performance.now(); buzz(80); } }, [fired]);
  const hit = () => { if (done.current) return; done.current = true; void send(at.current === null ? -1 : Math.round(performance.now() - at.current)); };
  return (
    <button type="button" onPointerDown={hit} className={`w-full aspect-square rounded-full border-[6px] border-ink comic text-7xl grid place-items-center transition-colors ${fired ? 'bg-good text-ink' : 'bg-bad text-cream'}`}>
      {fired ? 'DRAW!' : 'WAIT...'}
    </button>
  );
}

// Pieces both the big screen and the phones draw: boards, reveals, timers, money, faces.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, animate } from 'motion/react';
import qrcode from 'qrcode-generator';
import type { Beat, Board, PlayerView, Pid, Tone, View } from '../shared/types';
import { T } from '../shared/types';
import { Icon, InkView, Portrait, Burst } from './art';
import { clubPlayer, serverNow } from './net';
import { sfx } from './sound';

/** Futile Club sign-in link; names the Club player once signed in. */
export const ClubLink = () => clubPlayer?.name
  ? <p className="text-center font-bold text-mute">Signed in as {clubPlayer.name} · Futile Club</p>
  : <a className="text-center font-extrabold underline underline-offset-4 decoration-2 decoration-pink" href={`/auth/club/start?return=${encodeURIComponent(location.pathname)}`}>Sign in with Futile Club</a>;

export type Size = 'tv' | 'phone';
export const money = (n: number) => (n < 0 ? `-$${-n}` : `$${n}`);
export const signed = (n: number) => (n > 0 ? `+$${n}` : n < 0 ? `-$${-n}` : '$0');
export const toneText = (t?: Tone) => (t ? `tone-${t}` : '');

export function useNow(ms = 250) {
  const [now, set] = useState(serverNow);
  useEffect(() => { const i = setInterval(() => set(serverNow()), ms); return () => clearInterval(i); }, [ms]);
  return now;
}

export function usePlayers(view: View) {
  return useMemo(() => Object.fromEntries(view.players.map(p => [p.id, p])) as Record<Pid, PlayerView>, [view.players]);
}

/** The shared countdown. Ticks in the last five seconds when `sound` is on. */
export function Countdown({ endsAt, paused, size = 'phone', sound = false }: { endsAt: number | null; paused?: boolean; size?: Size; sound?: boolean }) {
  const now = useNow(200);
  const left = endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000));
  const last = useRef(left);
  useEffect(() => { if (sound && left !== null && left !== last.current && left <= 5 && left > 0) sfx.tick(); last.current = left; }, [left, sound]);
  if (left === null) return null;
  const hot = left <= 5;
  return (
    <div className={`relative grid place-items-center ${size === 'tv' ? 'w-36 h-36' : 'w-14 h-14'}`} role="timer" aria-label={`${left} seconds left`}>
      <Burst className={`absolute inset-0 w-full h-full ${hot ? '' : 'spin-slow'}`} fill={hot ? '#FF2E7E' : '#FFE14D'} points={14} />
      <motion.span key={hot ? left : 'x'} initial={hot ? { scale: 1.6 } : false} animate={{ scale: 1 }} className={`comic relative tnum ${size === 'tv' ? 'text-6xl' : 'text-2xl'} ${hot ? 'text-cream' : 'text-ink'}`}>
        {paused ? '❚❚' : left}
      </motion.span>
    </div>
  );
}

/** A cash figure that rolls to its new value. */
export function Money({ n, className = '' }: { n: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null), prev = useRef(n);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const c = animate(prev.current, n, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: v => (el.textContent = money(Math.round(v))) });
    prev.current = n;
    return () => c.stop();
  }, [n]);
  return <span ref={ref} className={`tnum ${className}`}>{money(n)}</span>;
}

export function Face({ p, size = 'w-12 h-12', name = false, dim, className = '' }: { p?: PlayerView; size?: string; name?: boolean; dim?: boolean; className?: string }) {
  if (!p) return null;
  return (
    <div className={`flex flex-col items-center gap-1 min-w-0 ${className}`}>
      <Portrait i={p.avatar} className={size} dim={dim ?? !p.connected} />
      {name && <span className="text-xs font-extrabold truncate max-w-[6rem]">{p.name}</span>}
    </div>
  );
}

/** The public board, or a secret card: title, a big line, facts, illustrated cards, a drawing. */
export function BoardView({ board, players, size = 'phone', dark = false }: { board: Board; players: Record<Pid, PlayerView>; size?: Size; dark?: boolean }) {
  const tv = size === 'tv';
  const cols = board.cols ?? Math.min(4, board.cards?.length ?? 1);
  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {board.title && <div className={`label ${tv ? 'text-base' : ''} ${dark ? '' : '!text-pinkdk'}`}>{board.title}</div>}
      {board.big && <div className={`display text-center ${tv ? 'text-6xl extrude-sm text-acid' : 'text-3xl'} leading-tight`}>{board.big}</div>}
      {board.text?.map((t, i) => <p key={i} className={`text-center font-semibold ${tv ? 'text-2xl text-mute' : 'text-base opacity-80'}`}>{t}</p>)}
      {board.ink && <InkView strokes={board.ink} className={tv ? 'h-[46vh] w-[46vh] shrink-0 shadow-2xl border-4 border-ink' : 'w-full max-w-xs aspect-square border-[3px] border-ink'} />}
      {board.gallery && (
        <div className={`grid gap-3 w-full ${tv ? 'grid-cols-4 max-w-6xl' : 'grid-cols-2'}`}>
          {board.gallery.map(g => <figure key={g.pid} className="flex flex-col items-center gap-1"><InkView strokes={g.ink} className="w-full aspect-square border-[3px] border-ink" /><figcaption className="font-extrabold text-sm">{players[g.pid]?.name}</figcaption></figure>)}
        </div>
      )}
      {board.cards && (
        <div className={`grid gap-2 w-full ${tv ? 'gap-4 max-w-6xl' : ''}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {board.cards.map((c, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 14, rotate: -2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: i * 0.05, type: 'spring', stiffness: 300, damping: 22 }}
              className={`rounded-2xl border-[3px] border-ink flex flex-col items-center justify-center text-center gap-1 ${tv ? 'p-4 min-h-32' : 'p-2 min-h-20'} ${c.hidden ? 'bg-plum text-mute halftone' : c.tone ? `bg-tone-${c.tone}` : 'bg-cream text-ink'}`}>
              {c.pid && players[c.pid] ? <Portrait i={players[c.pid].avatar} className={tv ? 'w-14 h-14' : 'w-8 h-8'} /> : <Icon id={c.icon} className={tv ? 'w-10 h-10' : 'w-6 h-6'} />}
              <span className={`font-extrabold leading-tight ${tv ? 'text-xl' : 'text-sm'}`}>{c.label}</span>
              {c.value && <span className={`comic ${tv ? 'text-3xl' : 'text-xl'}`}>{c.value}</span>}
              {c.sub && <span className={`font-semibold opacity-75 ${tv ? 'text-base' : 'text-xs'}`}>{c.sub}</span>}
            </motion.div>
          ))}
        </div>
      )}
      {board.pairs && (
        <div className="flex flex-wrap justify-center gap-3">
          {board.pairs.map(([a, b], i) => (
            <div key={i} className="flex items-center gap-1 rounded-full bg-plum px-2 py-1 border-2 border-cream/20">
              <Face p={players[a]} size="w-8 h-8" /><Icon id="handshake" className="w-5 h-5 text-acid" />{b ? <Face p={players[b]} size="w-8 h-8" /> : <span className="text-xs font-bold px-1">House</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- the reveal: one beat at a time, timed off the server's clock ----------
export function useBeat(view: View) {
  const g = view.game, beats = g?.beats ?? [];
  const now = useNow(150);
  const start = (g?.endsAt ?? now) - (beats.length * T.beat + T.revealTail);
  return g?.phase === 'reveal' ? Math.min(beats.length - 1, Math.max(0, Math.floor((now - start) / T.beat))) : beats.length - 1;
}
/** Cash as the screens should show it: during a reveal, the old totals until the payout beat lands. */
export function useShownCash(view: View): Record<Pid, number> {
  const g = view.game, i = useBeat(view);
  const last = g?.beats?.at(-1);
  if (!g || g.phase !== 'reveal' || last?.t !== 'cash' || i >= g.beats!.length - 1) return {};
  return Object.fromEntries(view.players.map(p => [p.id, p.cash - (last.deltas.find(d => d.pid === p.id)?.d ?? 0)]));
}
const CUE: Partial<Record<Tone, () => void>> = { good: sfx.ding, bad: sfx.buzz, betray: sfx.betray, gold: sfx.ding };

export function Reveal({ view, size, sound = false }: { view: View; size: Size; sound?: boolean }) {
  const beats = view.game!.beats ?? [], players = usePlayers(view), i = useBeat(view), beat = beats[i];
  useEffect(() => {
    if (!sound || !beat) return;
    if (beat.t === 'cash') sfx.cash(); else if (beat.t === 'say') (CUE[beat.tone ?? 'good'] ?? sfx.ding)(); else sfx.drum();
  }, [i, sound]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!beat) return null;
  return (
    <div className="w-full flex flex-col items-center gap-3">
      <div className="flex gap-1.5" aria-hidden="true">{beats.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-8 bg-acid' : k < i ? 'w-3 bg-pink' : 'w-3 bg-cream/20'}`} />)}</div>
      <AnimatePresence mode="wait">
        <motion.div key={i} className="w-full flex justify-center" initial={{ opacity: 0, scale: 0.85, filter: 'blur(8px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 1.05, filter: 'blur(6px)' }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }} aria-live="polite">
          <BeatView beat={beat} players={players} size={size} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export function BeatView({ beat, players, size }: { beat: Beat; players: Record<Pid, PlayerView>; size: Size }) {
  const tv = size === 'tv';
  const stagger = (k: number) => ({ initial: { opacity: 0, x: -30 }, animate: { opacity: 1, x: 0 }, transition: { delay: 0.15 + k * (tv ? 0.12 : 0.07), type: 'spring' as const, stiffness: 320, damping: 24 } });
  switch (beat.t) {
    case 'say':
      return (
        <div className={`relative grid place-items-center ${tv ? 'w-[min(80vw,64rem)] min-h-[46vh]' : 'w-full min-h-48'}`}>
          <motion.div className="absolute inset-0 grid place-items-center" initial={{ rotate: -30, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }}>
            <Burst className={tv ? 'w-[46vh] h-[46vh]' : 'w-56 h-56'} fill={beat.tone === 'betray' ? '#FF2E7E' : beat.tone === 'bad' ? '#FF4E4E' : beat.tone === 'good' ? '#4BE58A' : beat.tone === 'info' ? '#2EE6D6' : '#FFE14D'} points={beat.tone === 'betray' ? 11 : 18} />
          </motion.div>
          <motion.div className="relative text-center px-4 flex flex-col items-center gap-2" initial={{ scale: 2.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.15, type: 'spring', stiffness: 260, damping: 16 }}>
            {beat.icon && <Icon id={beat.icon} className={`${tv ? 'w-16 h-16' : 'w-9 h-9'} text-ink`} stroke={2.6} />}
            <div className={`comic text-ink ${tv ? 'text-7xl max-w-[50rem]' : 'text-3xl'} leading-none [text-shadow:2px_2px_0_#FFF4DC]`}>{beat.text}</div>
            {beat.sub && <div className={`font-extrabold text-ink bg-cream border-[3px] border-ink rounded-full ${tv ? 'text-2xl px-5 py-1' : 'text-sm px-3 py-0.5'}`}>{beat.sub}</div>}
          </motion.div>
        </div>
      );
    case 'picks':
      return (
        <div className={`w-full ${tv ? 'max-w-5xl' : ''} flex flex-col gap-2`}>
          {beat.title && <h3 className={`display text-center text-acid ${tv ? 'text-5xl extrude-sm mb-2' : 'text-2xl'}`}>{beat.title}</h3>}
          <div className={`grid gap-2 ${tv && beat.rows.length > 8 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {beat.rows.map((r, k) => (
              <motion.div key={r.pid + k} {...stagger(k)} className={`flex items-center gap-3 rounded-2xl border-[3px] border-ink px-3 ${tv ? 'py-2' : 'py-1.5'} ${r.tone ? `bg-tone-${r.tone}` : 'bg-cream text-ink'}`}>
                <Portrait i={players[r.pid]?.avatar ?? 0} className={tv ? 'w-12 h-12' : 'w-9 h-9'} />
                <span className={`font-extrabold truncate ${tv ? 'text-2xl' : 'text-base'}`}>{players[r.pid]?.name}</span>
                <span className="flex-1 text-right min-w-0">
                  <span className={`comic block ${tv ? 'text-4xl' : 'text-2xl'}`}>{r.label}</span>
                  {r.sub && <span className={`block font-semibold opacity-80 truncate ${tv ? 'text-base' : 'text-xs'}`}>{r.sub}</span>}
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      );
    case 'tally': {
      const max = Math.max(1, ...beat.bars.map(b => b.pids.length));
      return (
        <div className={`w-full ${tv ? 'max-w-5xl' : ''} flex flex-col gap-3`}>
          {beat.title && <h3 className={`display text-center text-acid ${tv ? 'text-4xl extrude-sm' : 'text-xl'}`}>{beat.title}</h3>}
          {beat.bars.map((b, k) => (
            <div key={k} className="flex flex-col gap-1">
              <div className={`flex items-center gap-2 font-extrabold ${tv ? 'text-2xl' : 'text-sm'}`}><Icon id={b.icon} className={tv ? 'w-7 h-7' : 'w-4 h-4'} /><span className="min-w-0">{b.label}</span><span className="comic ml-auto text-acid">{b.pids.length}</span></div>
              <div className={`relative rounded-full bg-plum border-2 border-ink ${tv ? 'h-16' : 'h-10'}`}>
                <motion.div className={`absolute inset-y-0 left-0 rounded-full ${b.tone ? `bg-tone-${b.tone}` : 'bg-cyan'}`} initial={{ width: 0 }} animate={{ width: `${Math.max(b.pids.length ? 12 : 0, (b.pids.length / max) * 100)}%` }} transition={{ delay: 0.2 + k * 0.15, duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
                <div className="relative h-full flex items-center gap-0.5 px-1.5 overflow-hidden">
                  {b.pids.map((p, j) => <motion.div key={p} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5 + k * 0.15 + j * 0.05 }}><Portrait i={players[p]?.avatar ?? 0} className={tv ? 'w-12 h-12' : 'w-7 h-7'} /></motion.div>)}
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }
    case 'pairs':
      return (
        <div className={`w-full ${tv ? 'max-w-6xl' : ''} flex flex-col gap-2`}>
          {beat.title && <h3 className={`display text-center text-acid ${tv ? 'text-5xl extrude-sm mb-2' : 'text-2xl'}`}>{beat.title}</h3>}
          <div className={`grid gap-2 ${tv && beat.pairs.length > 4 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {beat.pairs.map((x, k) => (
              <motion.div key={k} {...stagger(k)} className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl border-[3px] border-ink px-3 py-1.5 ${x.tone ? `bg-tone-${x.tone}` : 'bg-cream text-ink'}`}>
                <div className="flex items-center gap-2 min-w-0"><Portrait i={players[x.a]?.avatar ?? 0} className={tv ? 'w-11 h-11' : 'w-8 h-8'} /><div className="min-w-0"><div className={`font-extrabold truncate ${tv ? 'text-xl' : 'text-xs'}`}>{players[x.a]?.name}</div><div className={`comic ${tv ? 'text-3xl' : 'text-lg'}`}>{x.al}</div></div></div>
                <Icon id={x.tone === 'betray' ? 'knife' : x.tone === 'good' ? 'handshake' : 'fist'} className={tv ? 'w-9 h-9' : 'w-6 h-6'} />
                <div className="flex items-center gap-2 min-w-0 justify-end text-right"><div className="min-w-0"><div className={`font-extrabold truncate ${tv ? 'text-xl' : 'text-xs'}`}>{x.b ? players[x.b]?.name : 'The House'}</div><div className={`comic ${tv ? 'text-3xl' : 'text-lg'}`}>{x.bl}</div></div>{x.b && <Portrait i={players[x.b]?.avatar ?? 0} className={tv ? 'w-11 h-11' : 'w-8 h-8'} />}</div>
              </motion.div>
            ))}
          </div>
        </div>
      );
    case 'cards':
      return <div className={`w-full ${tv ? 'max-w-6xl' : ''}`}><BoardView board={{ title: beat.title, cards: beat.cards, cols: beat.cols }} players={players} size={size} dark /></div>;
    case 'gallery':
      return (
        <div className={`w-full flex flex-col items-center gap-3 ${tv ? 'max-w-6xl' : ''}`}>
          {beat.title && <h3 className={`display text-center text-acid ${tv ? 'text-5xl extrude-sm' : 'text-2xl'}`}>{beat.title}</h3>}
          <div className={`grid gap-3 w-full ${beat.items.length === 1 ? 'grid-cols-1 max-w-md' : tv ? 'grid-cols-4' : 'grid-cols-2'}`}>
            {beat.items.map(g => (
              <figure key={g.pid} className="flex flex-col items-center gap-1">
                <InkView strokes={g.ink} className={`w-full aspect-square border-4 ${g.tone === 'betray' ? 'border-pink' : 'border-ink'}`} />
                <figcaption className={`font-extrabold ${tv ? 'text-xl' : 'text-sm'} ${g.tone ? toneText(g.tone) : ''}`}>{players[g.pid]?.name}{g.label ? `: ${g.label}` : ''}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      );
    case 'cash':
      return (
        <div className={`w-full ${tv ? 'max-w-6xl' : ''} flex flex-col gap-2`}>
          <h3 className={`display text-center text-acid ${tv ? 'text-5xl extrude-sm mb-2' : 'text-2xl'}`}>The payout</h3>
          <div className={`grid gap-2 ${tv ? (beat.deltas.length > 8 ? 'grid-cols-3' : 'grid-cols-2') : 'grid-cols-2'}`}>
            {beat.deltas.map((d, k) => (
              <motion.div key={d.pid} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: k * 0.06, type: 'spring', stiffness: 400, damping: 18 }}
                className={`flex items-center gap-2 rounded-2xl border-[3px] border-ink px-2 py-1 ${d.d > 0 ? 'bg-good text-ink' : d.d < 0 ? 'bg-bad text-ink' : 'bg-plum text-cream'}`}>
                <Portrait i={players[d.pid]?.avatar ?? 0} className={tv ? 'w-11 h-11' : 'w-7 h-7'} />
                <span className={`font-extrabold truncate ${tv ? 'text-xl' : 'text-xs'}`}>{players[d.pid]?.name}</span>
                <span className={`comic ml-auto ${tv ? 'text-4xl' : 'text-xl'}`}>{signed(d.d)}</span>
              </motion.div>
            ))}
          </div>
        </div>
      );
  }
}

/** Ranked players; rows slide into their new places. */
export function Leaderboard({ view, size, deltas }: { view: View; size: Size; deltas?: Record<Pid, number> }) {
  const tv = size === 'tv', ranked = [...view.players].sort((a, b) => b.cash - a.cash);
  const teams = view.settings.teams ? [...new Set(view.players.map(p => p.team ?? 0))].sort().map(t => ({ t, cash: view.players.filter(p => p.team === t).reduce((s, p) => s + p.cash, 0) })).sort((a, b) => b.cash - a.cash) : null;
  return (
    <div className={`w-full flex flex-col gap-2 ${tv ? 'max-w-5xl' : ''}`}>
      {teams && <div className="flex gap-2 justify-center flex-wrap">{teams.map(t => <span key={t.t} className={`tag ${TEAM_BG[t.t]} ${tv ? 'text-xl px-4 py-1' : ''}`}>Crew {TEAM_NAMES[t.t]}: {money(t.cash)}</span>)}</div>}
      <div className={`grid gap-2 ${tv && ranked.length > 8 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {ranked.map((p, k) => (
          <motion.div layout key={p.id} transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className={`flex items-center gap-3 rounded-2xl border-[3px] border-ink px-3 ${tv ? 'py-2' : 'py-1.5'} ${k === 0 ? 'bg-acid text-ink' : p.id === view.me ? 'bg-cyan text-ink' : 'bg-cream text-ink'}`}>
            <span className={`comic w-8 text-center ${tv ? 'text-4xl' : 'text-2xl'}`}>{k + 1}</span>
            <Portrait i={p.avatar} className={tv ? 'w-12 h-12' : 'w-9 h-9'} dim={!p.connected} />
            <span className={`font-extrabold truncate ${tv ? 'text-2xl' : 'text-base'}`}>{p.name}</span>
            {p.team !== undefined && <span className={`tag ${TEAM_BG[p.team]}`}>{TEAM_NAMES[p.team]}</span>}
            {deltas?.[p.id] ? <span className={`font-extrabold ml-auto ${deltas[p.id] > 0 ? 'text-[#0E7A3A]' : 'text-[#B3102E]'} ${tv ? 'text-xl' : 'text-sm'}`}>{signed(deltas[p.id])}</span> : <span className="ml-auto" />}
            <Money n={p.cash} className={`comic ${tv ? 'text-4xl' : 'text-2xl'}`} />
          </motion.div>
        ))}
      </div>
    </div>
  );
}
export const TEAM_NAMES = ['Pink', 'Gold', 'Cyan', 'Orange'];
export const TEAM_BG = ['bg-pink text-cream', 'bg-acid text-ink', 'bg-cyan text-ink', 'bg-orange text-ink'];

export function JoinQR({ url, className = '' }: { url: string; className?: string }) {
  const qr = useMemo(() => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q; }, [url]);
  const n = qr.getModuleCount();
  const d = useMemo(() => { let s = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) s += `M${c} ${r}h1v1h-1z`; return s; }, [qr, n]);
  return (
    <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} className={`bg-cream rounded-xl ${className}`} role="img" aria-label={`QR code to join at ${url}`} shapeRendering="crispEdges">
      <path d={d} fill="#140716" />
    </svg>
  );
}

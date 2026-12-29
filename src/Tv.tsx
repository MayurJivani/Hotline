// The big screen: the central board of the show. Public information only; it never holds a seat.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MODES, ROLES, type View } from '../shared/types';
import { Burst, Icon, Logo, Portrait } from './art';
import { serverNow, useRoom } from './net';
import { isMuted, setMuted, sfx } from './sound';
import { BoardView, Countdown, JoinQR, Leaderboard, Reveal, money, usePlayers, useNow, useShownCash, TEAM_BG, TEAM_NAMES } from './ui';

export function Tv({ room }: { room: string }) {
  const { view, online, error } = useRoom(room, 'tv');
  const [armed, setArmed] = useState(false);
  if (error) return <main className="stage stage-tv min-h-dvh grid place-items-center"><p className="comic text-5xl text-pink">{error}</p></main>;
  if (!view) return <main className="stage stage-tv min-h-dvh grid place-items-center"><p className="comic text-5xl text-acid blink">Tuning in to {room}...</p></main>;
  return (
    <main className="stage stage-tv h-dvh overflow-hidden flex flex-col text-cream">
      {!online && <div className="bg-bad text-ink text-center font-extrabold py-1 text-xl">Reconnecting...</div>}
      <div className="flex-1 min-h-0 relative">
        <Screen view={view} />
        {view.game?.paused && <div className="absolute inset-0 bg-ink/80 grid place-items-center z-20"><p className="display text-9xl text-acid extrude">Paused</p></div>}
      </div>
      {view.game && view.game.phase !== 'final' && <Strip view={view} />}
      {/* browsers only allow sound after a click; one tap on the TV page arms it */}
      {!armed && <button type="button" className="fixed bottom-4 right-4 btn btn-sm btn-ghost z-30" onClick={() => { setArmed(true); setMuted(false); sfx.sting(); }}>Tap for sound</button>}
      {armed && <button type="button" className="fixed bottom-4 right-4 btn btn-sm btn-ghost z-30 opacity-40 hover:opacity-100" onClick={() => { setMuted(!isMuted()); }}>{isMuted() ? 'Sound off' : 'Sound on'}</button>}
    </main>
  );
}

function useCue(view: View) {
  const g = view.game, key = g ? `${g.round}:${g.phase}:${g.ch.stage}` : 'lobby';
  const prev = useRef(key);
  useEffect(() => {
    if (prev.current === key) return;
    prev.current = key;
    if (!g) return;
    ({ intro: sfx.sting, secret: sfx.ring, talk: sfx.ding, decide: sfx.lock, reveal: sfx.drum, scores: sfx.cash, final: sfx.fanfare } as Record<string, () => void>)[g.phase]?.();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const acc = g?.accusations.length ?? 0, prevAcc = useRef(acc);
  useEffect(() => { if (acc > prevAcc.current) sfx.betray(); prevAcc.current = acc; }, [acc]);
}

function Screen({ view }: { view: View }) {
  useCue(view);
  const g = view.game;
  const key = g ? `${g.round}:${g.phase}:${g.ch.stage}` : 'lobby';
  return (
    <AnimatePresence mode="wait">
      <motion.section key={key} data-phase={key} className="absolute inset-0 flex flex-col items-center px-[4vw] py-[3vh] overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }} aria-live="polite">
        {!g ? <Lobby view={view} /> : g.phase === 'intro' ? <Intro view={view} /> : g.phase === 'final' ? <Finale view={view} /> : <Show view={view} />}
      </motion.section>
    </AnimatePresence>
  );
}

function Lobby({ view }: { view: View }) {
  const url = `${location.origin}/${view.code}`, s = view.settings;
  return (
    <div className="w-full h-full grid grid-cols-[1.1fr_1fr] gap-[4vw] items-center">
      <div className="flex flex-col items-start gap-6">
        <Logo className="text-[9vw]" />
        <p className="comic text-4xl text-acid tracking-widest">The con show for the room you are in</p>
        <div className="flex flex-col gap-2 text-3xl font-bold">
          <span>{MODES[s.mode].name} · {s.rounds} challenges</span>
          <span className="text-mute text-2xl">{[s.roles && 'Secret roles', s.teams && 'Teams', s.chaos && 'Chaos twists', s.stakes !== 1 && `Stakes x${s.stakes}`].filter(Boolean).join(' · ') || MODES[s.mode].blurb}</span>
        </div>
        <div className="flex flex-wrap gap-4 max-w-[48vw]">
          <AnimatePresence>
            {view.players.map(p => (
              <motion.div key={p.id} layout initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }} className="flex flex-col items-center gap-1 w-24">
                <Portrait i={p.avatar} className="w-20 h-20" dim={!p.connected} />
                <span className="font-extrabold text-xl truncate max-w-full">{p.name}</span>
              </motion.div>
            ))}
          </AnimatePresence>
          {view.players.length < 4 && <p className="text-2xl font-bold text-mute self-center">Need {4 - view.players.length} more to start</p>}
        </div>
      </div>
      <div className="bulbs slab p-8 flex flex-col items-center gap-4">
        <span className="label !text-pinkdk text-xl">Join on your phone</span>
        <JoinQR url={url} className="w-[min(30vw,46vh)] h-auto" />
        <p className="text-3xl font-extrabold">{location.host}</p>
        <p className="comic text-[7vw] leading-none tracking-[.25em] pl-[.25em] text-pink">{view.code}</p>
      </div>
    </div>
  );
}

function Intro({ view }: { view: View }) {
  const g = view.game!, ch = g.ch;
  return (
    <div className="relative w-full h-full grid place-items-center">
      <motion.div className="absolute" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 90, damping: 14 }}>
        <Burst className="w-[min(90vh,70vw)] h-[min(90vh,70vw)] spin-slow" fill="#8A1236" points={24} />
      </motion.div>
      <div className="relative flex flex-col items-center gap-5 text-center max-w-[80vw]">
        <motion.p initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="comic text-4xl text-acid tracking-widest">Challenge {g.round + 1} of {g.rounds}</motion.p>
        <motion.div initial={{ scale: 0, rotate: 30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.35, type: 'spring', stiffness: 220, damping: 12 }} className="w-32 h-32 rounded-3xl bg-acid text-ink border-4 border-ink grid place-items-center"><Icon id={ch.icon} className="w-20 h-20" stroke={2} /></motion.div>
        <motion.h1 initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.55, type: 'spring', stiffness: 200, damping: 15 }} className="display text-[8vw] leading-none text-pink extrude">{ch.name}</motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }} className="text-4xl font-bold">{ch.tag}</motion.p>
        <motion.ul initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6 }} className="slab p-6 text-left flex flex-col gap-2 text-2xl font-semibold max-w-5xl">
          {ch.rules.map((r, i) => <li key={i} className="flex gap-3"><span className="comic text-pink text-3xl">{i + 1}</span>{r}</li>)}
        </motion.ul>
        {g.chaos && <motion.div initial={{ scale: 0, rotate: -10 }} animate={{ scale: 1, rotate: -3 }} transition={{ delay: 2.2, type: 'spring' }} className="absolute -right-[6vw] top-0 rounded-3xl bg-pink border-4 border-ink p-5 max-w-sm"><b className="comic text-4xl block">Twist: {g.chaos.name}</b><span className="text-xl font-bold">{g.chaos.text}</span></motion.div>}
      </div>
    </div>
  );
}

const PHASE: Record<string, { title: string; icon: Parameters<typeof Icon>[0]['id'] }> = {
  secret: { title: 'Check your phone. Shield the screen.', icon: 'eye' },
  talk: { title: 'Phones down. Talk!', icon: 'handshake' },
  decide: { title: 'Lock it in', icon: 'key' },
  reveal: { title: 'The reveal', icon: 'star' },
  scores: { title: 'The money', icon: 'coin' },
};

function Show({ view }: { view: View }) {
  const g = view.game!, players = usePlayers(view), ph = PHASE[g.phase];
  return (
    <div className="w-full h-full flex flex-col gap-[2vh]">
      <header className="flex items-center gap-5">
        <div className="w-20 h-20 rounded-2xl bg-acid text-ink border-4 border-ink grid place-items-center shrink-0"><Icon id={g.ch.icon} className="w-12 h-12" /></div>
        <div className="flex-1 min-w-0">
          <p className="comic text-2xl text-mute tracking-widest">Challenge {g.round + 1} of {g.rounds}{g.ch.stages > 1 && g.phase !== 'reveal' && g.phase !== 'scores' ? ` · part ${g.ch.stage + 1} of ${g.ch.stages}` : ''}</p>
          <h1 className="display text-6xl leading-none truncate">{g.ch.name}</h1>
        </div>
        {g.chaos && <span className="tag bg-pink text-cream text-xl !px-4 !py-2 border-2 border-ink"><Icon id="bolt" className="w-6 h-6" />{g.chaos.name}</span>}
        {['secret', 'talk', 'decide'].includes(g.phase) && <Countdown endsAt={g.endsAt} paused={g.paused} size="tv" sound={g.phase !== 'secret'} />}
      </header>

      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-[2.5vh]">
        {g.phase !== 'reveal' && g.phase !== 'scores' && (
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }} className="flex items-center gap-4 rounded-full bg-acid text-ink border-4 border-ink px-8 py-3">
            <Icon id={ph.icon} className="w-12 h-12" />
            <span className="comic text-6xl">{g.phase === 'talk' && g.ch.talk ? g.ch.talk : ph.title}</span>
          </motion.div>
        )}
        {g.phase === 'secret' && <p className="text-3xl font-bold">{view.players.filter(p => p.ready).length} of {view.players.length} have seen their secret</p>}
        {g.phase === 'decide' && <Progress n={g.submitted} of={g.needed} />}
        {(g.phase === 'talk' || g.phase === 'decide' || g.phase === 'secret') && <div className="w-full flex justify-center min-h-0 overflow-hidden"><BoardView board={g.board} players={players} size="tv" dark /></div>}
        {g.phase === 'reveal' && <Reveal view={view} size="tv" sound />}
        {g.phase === 'scores' && <Leaderboard view={view} size="tv" deltas={Object.fromEntries((g.beats?.at(-1)?.t === 'cash' ? (g.beats.at(-1) as { deltas: { pid: string; d: number }[] }).deltas : []).map(d => [d.pid, d.d]))} />}
      </div>

      {(g.phase === 'talk' || g.phase === 'decide') && <Ticker view={view} />}
    </div>
  );
}

function Progress({ n, of }: { n: number; of: number }) {
  return (
    <div className="flex items-center gap-4">
      <span className="comic text-8xl text-acid tnum">{n}<span className="text-cream/60">/{of}</span></span>
      <span className="text-3xl font-extrabold">locked in</span>
    </div>
  );
}

/** Public social noise: deals struck and accusations made. Nobody learns the terms. */
function Ticker({ view }: { view: View }) {
  const g = view.game!, players = usePlayers(view);
  const last = g.accusations.slice(-3);
  if (!g.deals && !last.length) return null;
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-ink/70 border-2 border-pink px-5 py-2 text-2xl font-bold">
      {g.deals > 0 && <span className="flex items-center gap-2 text-acid"><Icon id="handshake" className="w-8 h-8" />{g.deals} deal{g.deals === 1 ? '' : 's'} struck in secret</span>}
      <AnimatePresence>
        {last.map((a, i) => (
          <motion.span key={`${a.from}${a.target}${i}`} initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-2 text-pink">
            <Icon id="cuffs" className="w-7 h-7" />{players[a.from]?.name} accuses {players[a.target]?.name}: {ROLES[a.role].name}!
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** The cast, always on the bottom of the screen: faces, cash and who has decided. */
function Strip({ view }: { view: View }) {
  const g = view.game!, big = view.players.length <= 12, cash = useShownCash(view);
  return (
    <footer className="flex items-end justify-center gap-[1vw] px-4 pb-3 pt-2 bg-gradient-to-t from-ink to-transparent flex-wrap">
      {view.players.map(p => {
        const lit = g.phase === 'decide' ? p.done : g.phase === 'secret' || g.phase === 'talk' ? p.ready : false;
        return (
          <motion.div key={p.id} layout className="flex flex-col items-center gap-0.5">
            <div className="relative">
              <Portrait i={p.avatar} className={big ? 'w-16 h-16' : 'w-11 h-11'} dim={!p.connected} ring={lit ? '#4BE58A' : undefined} />
              {lit && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-good border-2 border-ink grid place-items-center text-ink"><Icon id="key" className="w-3.5 h-3.5" stroke={3} /></motion.span>}
              {p.team !== undefined && <span className={`absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-ink ${TEAM_BG[p.team]}`} />}
            </div>
            <span className={`font-extrabold truncate ${big ? 'text-base max-w-[6rem]' : 'text-xs max-w-[4rem]'}`}>{p.name}</span>
            <span className={`comic text-acid ${big ? 'text-xl' : 'text-base'}`}>{money(cash[p.id] ?? p.cash)}</span>
          </motion.div>
        );
      })}
    </footer>
  );
}

// ---------- the ceremony: awards one by one, roles unmasked, the winner crowned, then the recap ----------
function Finale({ view }: { view: View }) {
  const g = view.game!, players = usePlayers(view);
  const awards = (g.awards ?? []).filter(a => a.id !== 'winner'), winner = g.awards?.find(a => a.id === 'winner');
  const slides = [...awards.map(a => ({ k: `a${a.id}`, a })), ...(g.roleReveal ? [{ k: 'roles' }] : []), { k: 'board' }, { k: 'winner' }, { k: 'recap' }] as { k: string; a?: typeof awards[number] }[];
  const start = useRef(serverNow()), now = useNow(500);
  const i = Math.min(slides.length - 1, Math.max(0, Math.floor((now - start.current) / 5500)));
  useEffect(() => { if (slides[i]?.k === 'winner') sfx.fanfare(); else sfx.drum(); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = slides[i];
  const teams = view.settings.teams ? [...new Set(view.players.map(p => p.team ?? 0))].map(t => ({ t, cash: view.players.filter(p => p.team === t).reduce((a, p) => a + p.cash, 0) })).sort((a, b) => b.cash - a.cash) : null;
  return (
    <AnimatePresence mode="wait">
      <motion.div key={s.k} className="w-full h-full flex flex-col items-center justify-center gap-6" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.1 }} transition={{ duration: 0.5 }}>
        {s.a && <>
          <p className="comic text-5xl text-acid tracking-widest">And the award for</p>
          <h1 className="display text-[min(7vw,13vh)] leading-none text-pink extrude text-center relative z-10">{s.a.title}</h1>
          <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 1.2, type: 'spring', stiffness: 200, damping: 11 }} className="relative grid place-items-center w-[40vh] h-[40vh] shrink-0">
            <Burst className="absolute inset-0 w-full h-full spin-slow" />
            <div className="relative flex flex-col items-center gap-1"><Portrait i={players[s.a.pid!]?.avatar ?? 0} className="w-[18vh] h-[18vh]" /><span className="comic text-5xl text-ink [text-shadow:2px_2px_0_#FFF4DC]">{players[s.a.pid!]?.name}</span></div>
          </motion.div>
          <p className="text-3xl font-bold relative z-10">{s.a.line}</p>
        </>}
        {s.k === 'roles' && <>
          <h1 className="display text-7xl text-pink extrude">Masks off</h1>
          <div className="grid grid-cols-4 gap-4 max-w-7xl w-full">
            {g.roleReveal!.map((r, k) => (
              <motion.div key={r.pid} initial={{ rotateY: 180, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: k * 0.25, duration: 0.6 }} className="slab p-3 flex items-center gap-3">
                <Portrait i={players[r.pid]?.avatar ?? 0} className="w-16 h-16" />
                <div className="min-w-0"><b className="text-xl block truncate">{players[r.pid]?.name}</b><span className="comic text-2xl flex items-center gap-1"><Icon id={ROLES[r.role].icon} className="w-6 h-6" />{ROLES[r.role].name}</span><span className="text-sm font-semibold block">{r.note}{r.delta ? ` +$${r.delta}` : ''}</span></div>
              </motion.div>
            ))}
          </div>
        </>}
        {s.k === 'board' && <><h1 className="display text-7xl text-acid extrude-sm">Final standings</h1>{teams && <div className="flex gap-4">{teams.map(t => <span key={t.t} className={`tag ${TEAM_BG[t.t]} text-3xl !px-6 !py-2`}>Crew {TEAM_NAMES[t.t]}: {money(t.cash)}</span>)}</div>}<Leaderboard view={view} size="tv" /></>}
        {s.k === 'winner' && winner?.pid && <>
          <Confetti />
          <p className="comic text-5xl text-acid tracking-widest">Tonight's grand champion</p>
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 150, damping: 9, delay: 0.5 }} className="relative grid place-items-center w-[52vh] h-[52vh] shrink-0">
            <Burst className="absolute inset-0 w-full h-full spin-slow" fill="#FFE14D" points={26} />
            <div className="relative flex flex-col items-center"><Icon id="crown" className="w-[12vh] h-[12vh] text-ink -mb-4" stroke={2.4} /><Portrait i={players[winner.pid]?.avatar ?? 0} className="w-[30vh] h-[30vh]" /></div>
          </motion.div>
          <h1 className="display text-[8vw] leading-none text-pink extrude">{players[winner.pid]?.name}</h1>
          <p className="text-4xl font-bold">{winner.line}</p>
        </>}
        {s.k === 'recap' && <>
          <h1 className="display text-7xl text-acid extrude-sm">The night in review</h1>
          <ul className="flex flex-col gap-2 max-w-6xl w-full overflow-hidden">
            {(g.recap ?? []).slice(-10).map((r, k) => <motion.li key={k} initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: k * 0.15 }} className={`rounded-2xl border-[3px] border-ink px-5 py-2 text-2xl font-bold flex gap-3 bg-tone-${r.tone}`}><span className="comic">R{r.round + 1}</span>{r.text}</motion.li>)}
            {!(g.recap ?? []).length && <li className="text-3xl font-bold text-center">A suspiciously honest evening.</li>}
          </ul>
          <p className="comic text-3xl text-mute">The host can start a rematch from their phone</p>
        </>}
      </motion.div>
    </AnimatePresence>
  );
}

function Confetti() {
  const bits = Array.from({ length: 60 }, (_, k) => k);
  const colors = ['#FF2E7E', '#FFE14D', '#2EE6D6', '#FF8A3D', '#A77BFF'];
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-10" aria-hidden="true">
      {bits.map(k => (
        <motion.span key={k} className="absolute top-0 w-3 h-5 rounded-sm" style={{ left: `${(k * 37) % 100}%`, background: colors[k % 5] }}
          initial={{ y: -40, rotate: 0 }} animate={{ y: '110vh', rotate: 720 + k * 20 }} transition={{ duration: 3 + (k % 7) * 0.4, delay: (k % 11) * 0.15, ease: 'linear', repeat: Infinity }} />
      ))}
    </div>
  );
}

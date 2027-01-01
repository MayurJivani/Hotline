// The phone: a private game-show controller. Secrets, decisions, deals and nothing anyone else should see.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LENGTHS, LIMITS, MODES, ROLES, type DealView, type Mode, type Pid, type RoleId, type Settings, type View } from '../shared/types';
import { Burst, Icon, Logo, Portrait } from './art';
import { act, clubError, clubPlayer, go, useRoom } from './net';
import { buzz, isMuted, setMuted, sfx } from './sound';
import { BoardView, ClubLink, Countdown, Face, JoinQR, Leaderboard, Money, Reveal, money, signed, usePlayers, useShownCash } from './ui';
import { Decide } from './inputs';

export function Phone({ room }: { room: string }) {
  const { view, online, error, token, join } = useRoom(room, 'seat');
  if (!token) return <JoinForm room={room} join={join} error={error} />;
  if (!view) return <main className="stage min-h-dvh grid place-items-center"><p className="comic text-3xl text-acid blink">Dialling {room}...</p></main>;
  if (!view.players.some(p => p.id === view.me)) return <JoinForm room={room} join={join} error="You were removed from this game. Join again?" />;
  return <Controller view={view} online={online} />;
}

function JoinForm({ room, join, error }: { room: string; join: (n: string, waiting: () => void) => Promise<{ error?: string }>; error: string | null }) {
  const [name, setName] = useState(clubPlayer?.name.slice(0, LIMITS.name) ?? ''), [busy, setBusy] = useState(false), [err, setErr] = useState(error ?? clubError);
  return (
    <main className="stage min-h-dvh flex flex-col items-center px-5 py-10 gap-6">
      <Logo className="text-6xl" />
      <form className="slab p-5 w-full max-w-sm flex flex-col gap-3" onSubmit={async e => { e.preventDefault(); setBusy(true); const r = await join(name, () => setErr('Asked the host to give you your seat back. Hang on...')); setBusy(false); if (r.error) setErr(r.error); }}>
        <h1 className="display text-3xl text-center">Room <span className="comic tracking-widest text-pink">{room}</span></h1>
        <label className="flex flex-col gap-1 font-extrabold">Your name<input className="field" value={name} onChange={e => setName(e.target.value)} maxLength={LIMITS.name} autoFocus required autoComplete="nickname" /></label>
        {err && <p role="alert" className="font-bold text-pinkdk text-center">{err}</p>}
        <button className="btn btn-pink w-full" disabled={busy || !name.trim()}>Join the show</button>
        <button type="button" className="font-extrabold" onClick={() => go('/')}>Different room</button>
        <ClubLink />
      </form>
    </main>
  );
}

type SheetId = 'deals' | 'accuse' | 'role' | 'host' | 'face' | null;

function Controller({ view, online }: { view: View; online: boolean }) {
  const g = view.game, me = view.players.find(p => p.id === view.me)!, players = usePlayers(view);
  const isHost = view.host === view.me, shown = useShownCash(view);
  const [sheet, setSheet] = useState<SheetId>(null);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (s: string) => { setToast(s); setTimeout(() => setToast(t => (t === s ? null : t)), 3200); };
  const run = async (type: string, p: object = {}) => { const r = await act(type, p); if (r.error) { flash(r.error); buzz([40, 40, 40]); } return r; };

  // phase changes buzz the phone; without a big screen, the phone plays the show's cues too
  const phaseKey = g ? `${g.round}:${g.phase}:${g.ch.stage}` : 'lobby';
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    buzz(g?.phase === 'decide' ? [60, 40, 60] : 50);
    if (!view.settings.tv && g?.phase === 'intro') sfx.sting();
    if (g?.phase === 'final') sfx.fanfare();
  }, [phaseKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const incoming = g?.me?.deals.filter(d => d.to === view.me && d.status === 'open') ?? [];
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const fresh = incoming.filter(d => !seen.current.has(d.id));
    fresh.forEach(d => seen.current.add(d.id));
    if (fresh.length) { sfx.ring(); buzz([100, 60, 100]); flash(`${players[fresh[0].from]?.name ?? 'Someone'} sent you a deal`); }
  }, [incoming.map(d => d.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const social = !!g?.me && ['secret', 'talk', 'decide'].includes(g.phase);

  return (
    <main className="stage min-h-dvh flex flex-col">
      <header className="sticky top-0 z-30 flex items-center gap-2 px-3 py-2 bg-velvet/90 backdrop-blur border-b-2 border-pink/50">
        <button type="button" onClick={() => !g && setSheet('face')} aria-label={g ? me.name : 'Change your face'} className="shrink-0"><Portrait i={me.avatar} className="w-11 h-11" /></button>
        <div className="min-w-0 flex-1">
          <div className="font-extrabold truncate leading-tight">{me.name}{isHost && <span className="tag bg-acid text-ink ml-1.5 !text-[10px]">Host</span>}</div>
          {g ? <Money n={shown[me.id] ?? me.cash} className="comic text-2xl text-acid leading-none" /> : <div className="text-sm text-mute font-bold">Room {view.code}</div>}
        </div>
        {g && g.phase !== 'final' && <div className="text-right text-xs font-extrabold text-mute leading-tight">Round<br /><span className="comic text-xl text-cream">{g.round + 1}/{g.rounds}</span></div>}
        {g && ['talk', 'decide', 'secret'].includes(g.phase) && <Countdown endsAt={g.endsAt} paused={g.paused} />}
        <button type="button" className="w-10 h-10 grid place-items-center rounded-full bg-plum2" aria-label={isMuted() ? 'Sound on' : 'Mute'} onClick={() => { setMuted(!isMuted()); flash(isMuted() ? 'Muted' : 'Sound on'); }}><Icon id={isMuted() ? 'mute' : 'speaker'} className="w-5 h-5" /></button>
        {isHost && g && <button type="button" className="w-10 h-10 grid place-items-center rounded-full bg-acid text-ink" aria-label="Host controls" onClick={() => setSheet('host')}><Icon id="crown" className="w-5 h-5" /></button>}
      </header>
      {!online && <div className="bg-bad text-ink text-center font-extrabold py-1" role="status">Reconnecting...</div>}
      {g?.paused && <div className="bg-acid text-ink text-center font-extrabold py-1" role="status">Paused by the host</div>}
      {isHost && !!view.asks?.length && (
        <div className="fixed top-16 inset-x-4 z-40 mx-auto max-w-sm flex flex-col gap-2">
          {view.asks.map(a => (
            <div key={a.id} role="alertdialog" aria-label={`${a.name} wants their seat back`} className="rounded-2xl bg-cream text-ink border-[3px] border-ink px-4 py-3 font-extrabold shadow-xl flex flex-col gap-2">
              <p className="text-center">{a.name} wants their seat back</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn btn-sm btn-cyan" onClick={() => run('admit', { target: a.id, allow: true })}>Allow</button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => run('admit', { target: a.id, allow: false })}>Deny</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className={`flex-1 w-full max-w-md mx-auto px-4 pt-4 ${social ? 'pb-28' : 'pb-8'}`}>
        <AnimatePresence mode="wait">
          <motion.div key={phaseKey} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} className="flex flex-col gap-4">
            {!g ? <Lobby view={view} run={run} openFace={() => setSheet('face')} /> : <Stage view={view} run={run} />}
          </motion.div>
        </AnimatePresence>
      </div>

      {social && g?.me && (
        <nav className="fixed bottom-0 inset-x-0 z-30 px-3 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-2 bg-gradient-to-t from-velvet via-velvet/95 to-transparent">
          <div className="max-w-md mx-auto grid grid-flow-col auto-cols-fr gap-2">
            <Dock icon="handshake" label="Deals" badge={incoming.length} onClick={() => setSheet('deals')} />
            {view.settings.roles && <Dock icon="cuffs" label="Accuse" done={g.me.accused} onClick={() => setSheet('accuse')} />}
            {g.me.role && <Dock icon={ROLES[g.me.role].icon} label="Role" badge={g.me.uses} onClick={() => setSheet('role')} />}
          </div>
        </nav>
      )}

      <AnimatePresence>
        {sheet && (
          <Sheet key={sheet} onClose={() => setSheet(null)} title={{ deals: 'Deals', accuse: 'Accuse', role: 'Your role', host: 'Host controls', face: 'Pick your face' }[sheet]}>
            {sheet === 'deals' && <Deals view={view} run={run} />}
            {sheet === 'accuse' && <Accuse view={view} run={run} done={() => setSheet(null)} />}
            {sheet === 'role' && <RoleCard view={view} run={run} />}
            {sheet === 'host' && <HostControls view={view} run={run} done={() => setSheet(null)} />}
            {sheet === 'face' && <FacePicker view={view} run={run} done={() => setSheet(null)} />}
          </Sheet>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && <motion.div role="status" initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }} className="fixed top-16 inset-x-4 z-50 mx-auto max-w-sm rounded-2xl bg-cream text-ink border-[3px] border-ink px-4 py-2 font-extrabold text-center shadow-xl">{toast}</motion.div>}
      </AnimatePresence>
    </main>
  );
}

const Dock = ({ icon, label, badge, done, onClick }: { icon: Parameters<typeof Icon>[0]['id']; label: string; badge?: number; done?: boolean; onClick: () => void }) => (
  <button type="button" onClick={onClick} className={`relative btn btn-sm !min-h-14 flex-col !gap-0 ${done ? 'btn-ghost' : 'btn-cyan'}`}>
    <Icon id={icon} className="w-6 h-6" /><span className="text-base">{label}</span>
    {!!badge && <span className="absolute -top-2 -right-1 min-w-6 h-6 px-1 rounded-full bg-pink text-cream border-2 border-ink text-sm grid place-items-center">{badge}</span>}
  </button>
);

function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <motion.button type="button" aria-label="Close" className="absolute inset-0 bg-ink/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div className="relative max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-plum border-t-4 border-pink px-4 pt-3 pb-8" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}>
        <div className="max-w-md mx-auto flex flex-col gap-4">
          <div className="flex items-center"><h2 className="display text-3xl flex-1">{title}</h2><button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button></div>
          {children}
        </div>
      </motion.div>
    </div>
  );
}

type Run = (type: string, p?: object) => Promise<{ error?: string }>;

// ---------- lobby ----------
function Lobby({ view, run, openFace }: { view: View; run: Run; openFace: () => void }) {
  const isHost = view.host === view.me, s = view.settings, n = view.players.length;
  const url = `${location.origin}/${view.code}`;
  const [qr, setQr] = useState(false);
  return <>
    <section className="slab p-4 flex flex-col items-center gap-2 text-center">
      <span className="label !text-pinkdk">Room code</span>
      <span className="comic text-6xl tracking-[.3em] pl-[.3em]">{view.code}</span>
      <p className="font-semibold text-sm">Friends open <b>{location.host}</b> and type the code, or scan.</p>
      <div className="flex gap-2 flex-wrap justify-center">
        <button type="button" className="btn btn-sm btn-cyan" onClick={() => setQr(q => !q)}>{qr ? 'Hide QR' : 'Show QR'}</button>
        {'share' in navigator && <button type="button" className="btn btn-sm" onClick={() => navigator.share({ title: 'HOTLINE', text: `Join my HOTLINE game: ${view.code}`, url }).catch(() => {})}>Share link</button>}
      </div>
      {qr && <JoinQR url={url} className="w-56 h-56 border-[3px] border-ink" />}
      {isHost && s.tv && <p className="text-sm font-semibold">Big screen: open <b>{location.host}/{view.code}/tv</b> on a laptop or TV.</p>}
    </section>

    <section className="flex flex-col gap-2">
      <h2 className="display text-2xl">{n} on the line <span className="text-mute text-lg font-sans font-bold">(4 to 24)</span></h2>
      <ul className="grid grid-cols-3 gap-2">
        {view.players.map(p => (
          <motion.li layout key={p.id} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative flex flex-col items-center gap-1 rounded-2xl bg-plum2 p-2 border-2 border-cream/10">
            <button type="button" disabled={p.id !== view.me} onClick={openFace} aria-label={p.id === view.me ? 'Change your face' : p.name}><Portrait i={p.avatar} className="w-14 h-14" dim={!p.connected} /></button>
            <span className="text-sm font-extrabold truncate max-w-full">{p.name}</span>
            {view.host === p.id && <span className="absolute top-1 left-1 text-acid"><Icon id="crown" className="w-4 h-4" /></span>}
            {isHost && p.id !== view.me && <button type="button" className="absolute top-0.5 right-1 text-mute font-extrabold text-lg leading-none" aria-label={`Remove ${p.name}`} onClick={() => void run('kick', { target: p.id })}>×</button>}
          </motion.li>
        ))}
      </ul>
    </section>

    {isHost ? <HostSetup view={view} run={run} /> : (
      <section className="slab-dark p-4 text-center flex flex-col gap-1">
        <p className="comic text-2xl text-acid">{MODES[s.mode].name} · {s.rounds} challenges</p>
        <p className="font-semibold text-mute">{[s.roles && 'Secret roles', s.teams && 'Teams', s.chaos && 'Chaos twists'].filter(Boolean).join(' · ') || MODES[s.mode].blurb}</p>
        <p className="font-bold mt-2 blink">Waiting for the host to start</p>
      </section>
    )}
    {Object.keys(view.tally).length > 0 && <Tally view={view} />}
  </>;
}

function HostSetup({ view, run }: { view: View; run: Run }) {
  const s = view.settings, n = view.players.length;
  const set = (p: Partial<Settings> & { picks?: string[] | null }) => void run('settings', { settings: p });
  const [pick, setPick] = useState(false);
  const fits = view.catalog.filter(c => n <= c.max);
  const Toggle = ({ k, label, sub }: { k: 'roles' | 'teams' | 'chaos' | 'tv'; label: string; sub: string }) => (
    <button type="button" role="switch" aria-checked={s[k]} className="tile !flex-row !justify-between !min-h-14 text-left" onClick={() => set({ [k]: !s[k] })}>
      <span><span className="block">{label}</span><span className="block text-xs opacity-75 font-semibold">{sub}</span></span>
      <span className={`w-12 h-7 rounded-full border-2 border-ink relative shrink-0 ${s[k] ? 'bg-pink' : 'bg-cream/30'}`}><span className={`absolute top-0.5 w-5 h-5 rounded-full bg-cream border-2 border-ink transition-all ${s[k] ? 'left-6' : 'left-0.5'}`} /></span>
    </button>
  );
  const Step = ({ label, k, step, min, max, unit = '' }: { label: string; k: 'rounds' | 'talk' | 'decide'; step: number; min: number; max: number; unit?: string }) => (
    <div className="flex items-center gap-2 rounded-2xl bg-plum2 p-2">
      <span className="font-extrabold flex-1">{label}</span>
      <button type="button" className="btn btn-ghost btn-sm !w-11 !p-0" aria-label={`Less ${label}`} disabled={s[k] <= min} onClick={() => set({ [k]: s[k] - step })}>-</button>
      <span className="comic text-2xl w-16 text-center tnum">{s[k]}{unit}</span>
      <button type="button" className="btn btn-sm !w-11 !p-0" aria-label={`More ${label}`} disabled={s[k] >= max} onClick={() => set({ [k]: s[k] + step })}>+</button>
    </div>
  );
  return (
    <section className="flex flex-col gap-3">
      <h2 className="display text-2xl">Set up the show</h2>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Game mode">
        {(Object.keys(MODES) as Mode[]).map(m => <button key={m} type="button" role="radio" aria-checked={s.mode === m} className="tile !min-h-16" onClick={() => set({ mode: m })}><span>{MODES[m].name}</span><span className="text-xs font-semibold opacity-75">{MODES[m].blurb}</span></button>)}
      </div>
      <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Length">
        {(['quick', 'standard', 'extended', 'custom'] as const).map(l => <button key={l} type="button" role="radio" aria-checked={s.length === l} className="tile !min-h-14 !p-1 text-sm" onClick={() => set(l === 'custom' ? { rounds: s.rounds } : { length: l })}><span>{l === 'custom' ? 'Custom' : LENGTHS[l].name}</span><span className="text-[10px] font-semibold opacity-75">{l === 'custom' ? 'your call' : LENGTHS[l].time}</span></button>)}
      </div>
      <Step label="Challenges" k="rounds" step={1} min={3} max={44} />
      <Step label="Talk time" k="talk" step={15} min={15} max={300} unit="s" />
      <Step label="Decide time" k="decide" step={5} min={10} max={120} unit="s" />
      <Toggle k="roles" label="Secret roles" sub="Hidden goals, abilities and accusations" />
      <Toggle k="teams" label="Teams" sub="Crews pool their cash" />
      <Toggle k="chaos" label="Chaos twists" sub="A random modifier every round" />
      <Toggle k="tv" label="Shared big screen" sub="Off: every phone shows the reveals" />
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Stakes">
        {[0.5, 1, 2].map(x => <button key={x} type="button" role="radio" aria-checked={s.stakes === x} className="tile !min-h-12" onClick={() => set({ stakes: x })}>Stakes x{x}</button>)}
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => setPick(p => !p)}>{pick ? 'Hide challenges' : s.picks ? `Your ${s.picks.length} picks` : 'Pick challenges'}</button>
        <button type="button" className="btn btn-sm btn-cyan flex-1" onClick={() => set({ picks: null, mode: s.mode === 'custom' ? 'classic' : s.mode })}>Randomize</button>
      </div>
      {pick && (
        <ul className="grid grid-cols-2 gap-1.5">
          {view.catalog.map(c => { const on = s.picks?.includes(c.id) ?? false, ok = n <= c.max; return (
            <li key={c.id}><button type="button" aria-pressed={on} disabled={!ok} className="tile !min-h-12 !flex-row !justify-start !gap-2 !p-2 w-full text-left text-sm"
              onClick={() => set({ picks: on ? s.picks!.filter(x => x !== c.id) : [...(s.picks ?? []), c.id] })}><Icon id={c.icon} className="w-5 h-5 shrink-0" />{c.name}</button></li>
          ); })}
        </ul>
      )}
      <p className="text-center text-sm font-semibold text-mute">{fits.length} of {view.catalog.length} challenges fit {n} players.</p>
      <button type="button" className="btn btn-pink w-full !min-h-16 !text-3xl" disabled={n < LIMITS.min} onClick={() => void run('start')}>{n < LIMITS.min ? `Need ${LIMITS.min - n} more` : 'Start the show'}</button>
    </section>
  );
}

function FacePicker({ view, run, done }: { view: View; run: Run; done: () => void }) {
  const taken = new Set(view.players.filter(p => p.id !== view.me).map(p => p.avatar));
  return <div className="grid grid-cols-4 gap-2">{Array.from({ length: 24 }, (_, i) => <button key={i} type="button" disabled={taken.has(i)} aria-label={`Face ${i + 1}`} className="disabled:opacity-25" onClick={async () => { if (!(await run('avatar', { avatar: i })).error) done(); }}><Portrait i={i} className="w-full h-auto" ring={view.players.find(p => p.id === view.me)?.avatar === i ? '#FFE14D' : undefined} /></button>)}</div>;
}

// ---------- the show ----------
function Stage({ view, run }: { view: View; run: Run }) {
  const g = view.game!, players = usePlayers(view), me = g.me;
  const ch = g.ch;
  const head = (
    <div className="flex items-center gap-3">
      <div className="w-14 h-14 rounded-2xl bg-acid text-ink border-[3px] border-ink grid place-items-center shrink-0"><Icon id={ch.icon} className="w-8 h-8" /></div>
      <div className="min-w-0"><h1 className="display text-2xl leading-tight">{ch.name}</h1><p className="font-semibold text-mute text-sm">{ch.tag}</p></div>
    </div>
  );
  const chaos = g.chaos && <div className="rounded-2xl bg-pink text-cream border-[3px] border-ink p-3 flex items-center gap-2"><Icon id="bolt" className="w-7 h-7 shrink-0" /><div><b className="comic text-xl block">{g.chaos.name}</b><span className="font-semibold text-sm">{g.chaos.text}</span></div></div>;
  if (!me) return <>{head}<p className="slab-dark p-4 text-center font-bold">You joined mid-show. You are in from the next challenge.</p>{g.phase === 'reveal' && <Reveal view={view} size="phone" />}</>;

  switch (g.phase) {
    case 'intro':
      return <>
        <div className="relative grid place-items-center py-4">
          <Burst className="absolute w-64 h-64 spin-slow" fill="#FF2E7E" />
          <motion.div initial={{ scale: 0.3, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }} className="relative slab p-4 w-64 flex flex-col items-center gap-2 text-center">
            <span className="label !text-pinkdk">Challenge {g.round + 1} of {g.rounds}</span>
            <Icon id={ch.icon} className="w-12 h-12" />
            <h1 className="display text-3xl leading-tight">{ch.name}</h1>
          </motion.div>
        </div>
        {chaos}
        <ul className="slab-dark p-4 flex flex-col gap-2 font-semibold">{ch.rules.map((r, i) => <li key={i} className="flex gap-2"><span className="comic text-acid text-xl">{i + 1}</span>{r}</li>)}</ul>
        <button type="button" className="btn w-full" disabled={me.ready} onClick={() => void run('ready')}>{me.ready ? 'Waiting for the others' : 'Got it'}</button>
      </>;
    case 'secret':
      return <>{head}<SecretCard view={view} /><button type="button" className="btn btn-pink w-full" disabled={me.ready} onClick={() => void run('ready')}>{me.ready ? 'Waiting for the others' : 'Seen it. Let\'s talk'}</button></>;
    case 'talk':
      return <>
        {head}{chaos}
        <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="rounded-3xl bg-acid text-ink border-[3px] border-ink p-4 text-center">
          <span className="label !text-pinkdk">Phones down. Talk.</span>
          <p className="comic text-3xl leading-tight mt-1">{ch.talk || 'Talk it over.'}</p>
        </motion.div>
        {!view.settings.tv && <BoardView board={g.board} players={players} dark />}
        {me.secret && <SecretCard view={view} compact />}
        {me.items && <Hand view={view} />}
        <button type="button" className="btn w-full" disabled={me.ready} onClick={() => void run('ready')}>{me.ready ? 'Ready. Waiting for the rest' : 'Ready to decide'}</button>
      </>;
    case 'decide':
      return <>
        {head}
        {(ch.kind === 'draw' || !view.settings.tv) && (g.board.ink || g.board.gallery || !view.settings.tv) && me.spec?.kind !== 'draw' && <BoardView board={g.board} players={players} dark />}
        {me.secret && me.spec?.kind !== 'draw' && <SecretCard view={view} compact />}
        {me.spec && !me.locked ? <Decide key={`${g.round}:${ch.stage}`} spec={me.spec} board={g.board} players={players} note={me.note} /> : (
          <div className="slab p-5 text-center flex flex-col items-center gap-2">
            <Icon id={me.spec ? 'key' : 'eye'} className="w-12 h-12" />
            <p className="comic text-3xl">{me.spec ? 'Locked in' : 'Sit tight'}</p>
            {me.note && <p className="font-bold">{me.note}</p>}
            <p className="font-semibold">{g.submitted} of {g.needed} have decided</p>
          </div>
        )}
      </>;
    case 'reveal': {
      const res = me.result;
      return <>
        {head}
        {view.settings.tv ? <div className="slab-dark p-5 text-center flex flex-col items-center gap-2"><Icon id="eye" className="w-12 h-12 text-acid" /><p className="comic text-3xl">Eyes on the big screen</p></div> : <Reveal view={view} size="phone" sound />}
        {res && <Result delta={res.delta} note={res.note} />}
      </>;
    }
    case 'scores': return <>{me.result && <Result delta={me.result.delta} note={me.result.note} />}<Leaderboard view={view} size="phone" /></>;
    case 'final': return <Finale view={view} run={run} />;
  }
}

function Result({ delta, note }: { delta: number; note?: string }) {
  useEffect(() => { buzz(delta > 0 ? [40, 30, 40, 30, 120] : delta < 0 ? 300 : 30); }, [delta]);
  return (
    <motion.div initial={{ scale: 0.4, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.3 }} className={`rounded-3xl border-[3px] border-ink p-4 text-center ${delta > 0 ? 'bg-good' : delta < 0 ? 'bg-bad' : 'bg-plum2'} ${delta ? 'text-ink' : ''}`}>
      <span className="label !text-ink">Your round</span>
      <p className="comic text-6xl">{signed(delta)}</p>
      {note && <p className="font-bold mt-1">{note}</p>}
    </motion.div>
  );
}

/** Blurred until pressed and held, so the person beside you sees nothing. */
function Peek({ children, label, className }: { children: ReactNode; label: string; className: string }) {
  const [peek, setPeek] = useState(false);
  const hold = { onPointerDown: () => { setPeek(true); buzz(15); }, onPointerUp: () => setPeek(false), onPointerLeave: () => setPeek(false), onPointerCancel: () => setPeek(false), onContextMenu: (e: React.MouseEvent) => e.preventDefault() };
  return (
    <button type="button" {...hold} onKeyDown={e => e.key === ' ' && setPeek(true)} onKeyUp={() => setPeek(false)} aria-label={`Hold to see ${label}`} className={`relative w-full select-none touch-none ${className} ${peek ? 'peek' : ''}`}>
      <div className="veil">{children}</div>
      {!peek && <div className="absolute inset-0 grid place-items-center"><span className="comic text-2xl bg-ink text-acid rounded-full px-4 py-1.5 flex items-center gap-2"><Icon id="eye" className="w-6 h-6" />Hold to peek</span></div>}
    </button>
  );
}

function SecretCard({ view, compact = false }: { view: View; compact?: boolean }) {
  const me = view.game!.me!, players = usePlayers(view);
  if (!me.secret) return <div className="slab-dark p-4 text-center font-bold">No secret this round. Trust nobody.</div>;
  return <>{!compact && <p className="text-center font-bold text-acid">Cover your screen, then hold the card.</p>}<Peek label="your secret" className={`slab ${compact ? 'p-3' : 'p-5'}`}><BoardView board={me.secret} players={players} /></Peek></>;
}

function Hand({ view }: { view: View }) {
  const items = view.game!.me!.items ?? [];
  return (
    <Peek label="your stash" className="slab-dark p-3 text-left">
      <h3 className="label mb-2">Your stash</h3>
      <div className="grid grid-cols-3 gap-2">{items.map(i => <div key={i.id} className={`rounded-xl border-[3px] border-ink p-2 text-center bg-tone-${i.tone ?? 'info'}`}><Icon id={i.icon} className="w-6 h-6 mx-auto" /><div className="text-xs font-extrabold">{i.label}</div><div className="comic text-lg">{i.value}</div></div>)}</div>
      {!items.length && <p className="text-center font-bold text-mute">Empty-handed</p>}
    </Peek>
  );
}

// ---------- deals ----------
function Deals({ view, run }: { view: View; run: Run }) {
  const g = view.game!, me = g.me!, players = usePlayers(view);
  const [draft, setDraft] = useState<null | { to: Pid; counter?: string; give?: number; ask?: number }>(null);
  const open = me.deals.filter(d => d.status === 'open'), past = me.deals.filter(d => d.status !== 'open');
  if (draft) return <Compose view={view} run={run} draft={draft} done={() => setDraft(null)} />;
  return <>
    <p className="font-semibold text-mute">Agree it out loud, then make it official. Cash and items move the moment a deal is accepted. Promises are on record, and the reveal shows who broke theirs.</p>
    <div className="grid grid-cols-4 gap-2">
      {Object.keys(me.promises).map(p => <button key={p} type="button" className="tile !min-h-0 !p-1.5" onClick={() => setDraft({ to: p })}><Portrait i={players[p]?.avatar ?? 0} className="w-12 h-12" /><span className="text-xs truncate max-w-full">{players[p]?.name}</span></button>)}
    </div>
    {open.length > 0 && <h3 className="label">On the table</h3>}
    {open.map(d => <DealCard key={d.id} d={d} view={view} run={run} counter={() => setDraft({ to: d.from, counter: d.id, give: d.ask, ask: d.give })} />)}
    {past.length > 0 && <h3 className="label">Earlier</h3>}
    {past.map(d => <DealCard key={d.id} d={d} view={view} run={run} />)}
  </>;
}

function DealCard({ d, view, run, counter }: { d: DealView; view: View; run: Run; counter?: () => void }) {
  const players = usePlayers(view), mine = d.from === view.me, other = players[mine ? d.to : d.from];
  const items = view.game!.me!.items ?? [];
  const [item, setItem] = useState<string | null>(null);
  const lines: string[] = [];
  const who = mine ? 'You' : other?.name;
  if (d.give) lines.push(`${who} pay${mine ? '' : 's'} ${money(d.give)}`);
  if (d.ask) lines.push(`${mine ? other?.name : 'You'} pay${mine ? 's' : ''} ${money(d.ask)}`);
  if (d.giveItem) lines.push(`${who} hand${mine ? '' : 's'} over: ${d.giveItem.label}${d.giveItem.value ? ` (${d.giveItem.value})` : ''}`);
  if (d.askItem) lines.push(d.askItem.label === 'One item of their choice' ? (mine ? `${other?.name} hands over one item of their choice` : 'You hand over one item of your choice') : `Item: ${d.askItem.label}${d.askItem.value ? ` (${d.askItem.value})` : ''}`);
  if (d.promise) lines.push(`${who} promise${mine ? '' : 's'}: "${d.promise}"`);
  if (d.askPromise) lines.push(`${mine ? other?.name : 'You'} promise${mine ? 's' : ''}: "${d.askPromise}"`);
  const needItem = !mine && d.status === 'open' && d.askItem?.label === 'One item of their choice';
  return (
    <div className={`rounded-2xl border-[3px] border-ink p-3 flex flex-col gap-2 ${d.status === 'open' ? 'bg-cream text-ink' : 'bg-plum2 opacity-80'}`}>
      <div className="flex items-center gap-2"><Portrait i={other?.avatar ?? 0} className="w-9 h-9" /><b className="flex-1">{mine ? `To ${other?.name}` : `From ${other?.name}`}</b><span className="tag bg-ink text-cream">{d.status}</span></div>
      <ul className="font-semibold text-sm list-disc pl-5">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      {needItem && <div className="flex gap-1.5 flex-wrap">{items.map(i => <button key={i.id} type="button" aria-pressed={item === i.id} className="tile !min-h-0 !p-1.5 text-xs" onClick={() => setItem(i.id ?? null)}>{i.label} {i.value}</button>)}</div>}
      {d.status === 'open' && (mine
        ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => void run('answer', { id: d.id, accept: false })}>Withdraw</button>
        : <div className="grid grid-cols-3 gap-2">
            <button type="button" className="btn btn-sm" disabled={needItem && !item} onClick={async () => { if (!(await run('answer', { id: d.id, accept: true, item })).error) { sfx.cash(); buzz([30, 30, 80]); } }}>Accept</button>
            <button type="button" className="btn btn-sm btn-cyan" onClick={counter}>Counter</button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => void run('answer', { id: d.id, accept: false })}>Reject</button>
          </div>)}
    </div>
  );
}

function Compose({ view, run, draft, done }: { view: View; run: Run; draft: { to: Pid; counter?: string; give?: number; ask?: number }; done: () => void }) {
  const g = view.game!, me = g.me!, players = usePlayers(view), to = players[draft.to];
  const cash = view.players.find(p => p.id === view.me)!.cash;
  const [give, setGive] = useState(draft.give ?? 0), [ask, setAsk] = useState(draft.ask ?? 0);
  const [giveItem, setGiveItem] = useState<string | null>(null), [askItem, setAskItem] = useState(false);
  const [promise, setPromise] = useState(''), [askPromise, setAskPromise] = useState('');
  const pr = me.promises[draft.to] ?? { mine: [], theirs: [] };
  const Money$ = ({ label, v, set, max }: { label: string; v: number; set: (n: number) => void; max: number }) => (
    <div className="flex items-center gap-2 rounded-2xl bg-plum2 p-2">
      <span className="font-extrabold flex-1">{label}</span>
      <button type="button" className="btn btn-ghost btn-sm !w-11 !p-0" aria-label={`${label} less`} disabled={v <= 0} onClick={() => set(Math.max(0, v - 10))}>-</button>
      <span className="comic text-2xl w-16 text-center tnum">${v}</span>
      <button type="button" className="btn btn-sm !w-11 !p-0" aria-label={`${label} more`} disabled={v + 10 > max} onClick={() => set(v + 10)}>+</button>
    </div>
  );
  const send = async () => { if (!(await run('deal', { to: draft.to, give, ask, giveItem, askItem, promise: promise || undefined, askPromise: askPromise || undefined, counter: draft.counter })).error) { sfx.lock(); done(); } };
  return <>
    <div className="flex items-center gap-3"><Portrait i={to?.avatar ?? 0} className="w-14 h-14" /><div><span className="label">{draft.counter ? 'Counter-offer to' : 'Deal with'}</span><p className="display text-2xl">{to?.name}</p></div></div>
    <Money$ label="You pay" v={give} set={setGive} max={Math.max(0, cash)} />
    <Money$ label="They pay" v={ask} set={setAsk} max={1000} />
    {me.items && <>
      <h3 className="label">Hand over one of yours</h3>
      <div className="flex gap-1.5 flex-wrap">{me.items.map(i => <button key={i.id} type="button" aria-pressed={giveItem === i.id} className="tile !min-h-0 !p-2 text-sm" onClick={() => setGiveItem(x => x === i.id ? null : i.id ?? null)}>{i.label} {i.value}</button>)}</div>
      <button type="button" role="switch" aria-checked={askItem} className="tile !flex-row !min-h-12" onClick={() => setAskItem(a => !a)}>Ask for one of their items (they choose)</button>
    </>}
    {pr.mine.length > 0 && <label className="flex flex-col gap-1 font-extrabold">You promise<select className="field" value={promise} onChange={e => setPromise(e.target.value)}><option value="">Nothing</option>{pr.mine.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>}
    {pr.theirs.length > 0 && <label className="flex flex-col gap-1 font-extrabold">They promise<select className="field" value={askPromise} onChange={e => setAskPromise(e.target.value)}><option value="">Nothing</option>{pr.theirs.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>}
    <div className="grid grid-cols-2 gap-2"><button type="button" className="btn btn-ghost" onClick={done}>Back</button><button type="button" className="btn btn-pink" onClick={() => void send()}>Send</button></div>
  </>;
}

// ---------- roles ----------
function Accuse({ view, run, done }: { view: View; run: Run; done: () => void }) {
  const players = usePlayers(view), me = view.game!.me!;
  const [target, setTarget] = useState<Pid | null>(null), [role, setRole] = useState<RoleId | null>(null);
  if (me.accused) return <p className="font-bold text-center">One accusation per challenge. Wait for the next one.</p>;
  return <>
    <p className="font-semibold text-mute">Accuse out loud, then here. The table sees it at once; the truth comes out at the finale. Right: +$100 and they lose $50. Wrong: -$50.</p>
    <div className="grid grid-cols-4 gap-2">{view.players.filter(p => p.id !== view.me).map(p => <button key={p.id} type="button" aria-pressed={target === p.id} className="tile !min-h-0 !p-1.5" onClick={() => setTarget(p.id)}><Portrait i={p.avatar} className="w-12 h-12" /><span className="text-xs truncate max-w-full">{p.name}</span></button>)}</div>
    <div className="grid grid-cols-2 gap-2">{(Object.keys(ROLES) as RoleId[]).filter(r => r !== 'mark').map(r => <button key={r} type="button" aria-pressed={role === r} className="tile !min-h-12 !flex-row !justify-start !gap-2 text-sm" onClick={() => setRole(r)}><Icon id={ROLES[r].icon} className="w-5 h-5" />{ROLES[r].name}</button>)}</div>
    <button type="button" className="btn btn-pink w-full" disabled={!target || !role} onClick={async () => { if (!(await run('accuse', { target, role })).error) { sfx.betray(); done(); } }}>{target && role ? `${players[target]?.name} is ${ROLES[role].name}!` : 'Pick a player and a role'}</button>
  </>;
}

function RoleCard({ view, run }: { view: View; run: Run }) {
  const me = view.game!.me!, role = me.role!, info = ROLES[role], players = usePlayers(view);
  const [target, setTarget] = useState<Pid | null>(null);
  const can = me.uses > 0 && ['talk', 'decide'].includes(view.game!.phase);
  return <>
    <div className="slab p-4 flex flex-col items-center gap-2 text-center">
      <Icon id={info.icon} className="w-12 h-12" />
      <h3 className="display text-3xl">{info.name}</h3>
      <p className="font-bold">{info.goal}</p>
      {me.mark && <p className="font-bold text-pinkdk">Your mark: {players[me.mark]?.name}</p>}
    </div>
    {info.uses > 0 && <>
      <p className="font-semibold"><b className="comic text-xl text-acid">{info.act}</b> ({me.uses} left): {info.ability}</p>
      {(info.target === 'other' || info.target === 'any') && <div className="grid grid-cols-4 gap-2">{view.players.filter(p => info.target === 'any' || p.id !== view.me).map(p => <button key={p.id} type="button" aria-pressed={target === p.id} className="tile !min-h-0 !p-1.5" onClick={() => setTarget(p.id)}><Portrait i={p.avatar} className="w-12 h-12" /><span className="text-xs truncate max-w-full">{p.name}</span></button>)}</div>}
      <button type="button" className="btn btn-pink w-full" disabled={!can || (info.target !== 'self' && info.target !== 'none' && !target)} onClick={async () => { if (!(await run('ability', { target })).error) { sfx.sting(); buzz([30, 30, 30]); } }}>{can ? `${info.act}${target ? ` ${players[target]?.name}` : ''}` : me.uses ? 'Use it while talking or deciding' : 'All used up'}</button>
    </>}
    {me.roleNote && <p className="rounded-2xl bg-cyan text-ink border-[3px] border-ink p-3 font-extrabold" aria-live="polite">{me.roleNote}</p>}
  </>;
}

// ---------- host ----------
function HostControls({ view, run, done }: { view: View; run: Run; done: () => void }) {
  const g = view.game!;
  const [sure, setSure] = useState<string | null>(null);
  const confirm = (k: string, f: () => void) => (sure === k ? (f(), done()) : setSure(k));
  return <>
    <div className="grid grid-cols-2 gap-2">
      <button type="button" className="btn btn-cyan" onClick={() => { void run('pause'); done(); }}>{g.paused ? 'Resume' : 'Pause'}</button>
      <button type="button" className="btn" disabled={g.phase === 'final'} onClick={() => { void run('next'); done(); }}>{g.phase === 'talk' ? 'End talk' : g.phase === 'decide' ? 'Close voting' : 'Next'}</button>
      <button type="button" className="btn btn-ghost" disabled={g.phase === 'final'} onClick={() => confirm('skip', () => void run('next', { skip: true }))}>{sure === 'skip' ? 'Tap again to skip' : 'Skip challenge'}</button>
      <button type="button" className="btn btn-ghost" onClick={() => confirm('restart', () => void run('restart'))}>{sure === 'restart' ? 'Tap again: restart' : 'Restart match'}</button>
    </div>
    <button type="button" className="btn btn-pink w-full" onClick={() => confirm('lobby', () => void run('rematch'))}>{sure === 'lobby' ? 'Tap again: back to lobby' : 'End show, back to lobby'}</button>
    <h3 className="label">Players</h3>
    <ul className="flex flex-col gap-1.5">{view.players.map(p => <li key={p.id} className="flex items-center gap-2 rounded-xl bg-plum2 p-1.5"><Portrait i={p.avatar} className="w-9 h-9" dim={!p.connected} /><span className="font-extrabold flex-1">{p.name}</span><span className="comic text-xl">{money(p.cash)}</span>{p.id !== view.me && <button type="button" className="btn btn-ghost btn-sm" onClick={() => confirm(`kick${p.id}`, () => void run('kick', { target: p.id }))}>{sure === `kick${p.id}` ? 'Sure?' : 'Remove'}</button>}</li>)}</ul>
  </>;
}

// ---------- the finale on the phone ----------
function Finale({ view, run }: { view: View; run: Run }) {
  const g = view.game!, players = usePlayers(view), isHost = view.host === view.me;
  const ranked = [...view.players].sort((a, b) => b.cash - a.cash), rank = ranked.findIndex(p => p.id === view.me) + 1;
  const mine = (g.awards ?? []).filter(a => a.pid === view.me);
  const myRole = g.roleReveal?.find(r => r.pid === view.me);
  return <>
    <motion.div initial={{ scale: 0.3 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }} className="relative grid place-items-center py-6">
      <Burst className="absolute w-72 h-72 spin-slow" fill={rank === 1 ? '#FFE14D' : '#FF2E7E'} />
      <div className="relative text-center"><p className="label !text-ink">You finished</p><p className="comic text-8xl text-ink">#{rank}</p></div>
    </motion.div>
    {myRole && <div className="slab p-3 text-center"><span className="label !text-pinkdk">You were</span><p className="display text-2xl">{ROLES[myRole.role].name}</p><p className="font-semibold">{myRole.note} {myRole.delta ? signed(myRole.delta) : ''}</p></div>}
    {mine.map(a => <div key={a.id} className="rounded-2xl bg-acid text-ink border-[3px] border-ink p-3 flex items-center gap-3"><Icon id={a.icon} className="w-9 h-9" /><div><b className="comic text-2xl block">{a.title}</b><span className="font-semibold text-sm">{a.line}</span></div></div>)}
    <Leaderboard view={view} size="phone" />
    {g.awards && <section className="flex flex-col gap-2"><h3 className="label">Awards</h3>{g.awards.filter(a => a.id !== 'winner').map(a => <div key={a.id} className="flex items-center gap-2 rounded-xl bg-plum2 p-2"><Icon id={a.icon} className="w-6 h-6 text-acid" /><span className="font-extrabold flex-1 text-sm">{a.title}</span><Face p={a.pid ? players[a.pid] : undefined} size="w-8 h-8" /><span className="font-bold text-sm">{a.pid ? players[a.pid]?.name : ''}</span></div>)}</section>}
    {view.settings.mode === 'tournament' && <Tally view={view} />}
    {isHost && <div className="grid grid-cols-2 gap-2"><button type="button" className="btn btn-pink" onClick={() => void run('restart')}>Play again</button><button type="button" className="btn btn-cyan" onClick={() => void run('rematch')}>{view.settings.mode === 'tournament' ? 'Next match' : 'Back to lobby'}</button></div>}
  </>;
}

function Tally({ view }: { view: View }) {
  const rows = Object.entries(view.tally).sort((a, b) => b[1].total - a[1].total);
  return (
    <section className="slab-dark p-3 flex flex-col gap-1.5">
      <h3 className="label">Tournament after {view.match} match{view.match === 1 ? '' : 'es'}</h3>
      {rows.map(([id, t], k) => <div key={id} className="flex items-center gap-2 font-bold"><span className="comic text-xl w-6">{k + 1}</span><span className="flex-1">{t.name}</span><span className="text-mute text-sm">{t.wins} win{t.wins === 1 ? '' : 's'}</span><span className="comic text-xl text-acid">{money(t.total)}</span></div>)}
    </section>
  );
}

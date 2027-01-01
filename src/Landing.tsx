import { useState } from 'react';
import { motion } from 'motion/react';
import { Burst, Logo, Portrait, Icon } from './art';
import { call, clubError, clubPlayer, go, lastRoom, saveToken } from './net';
import { ClubLink } from './ui';
import { LIMITS } from '../shared/types';

type Mode = 'home' | 'host' | 'join' | 'tv';

export function Landing() {
  const [mode, setMode] = useState<Mode>('home');
  const [name, setName] = useState(clubPlayer?.name.slice(0, LIMITS.name) ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(clubError);
  const last = lastRoom();

  const host = async () => {
    setBusy(true); setError(null);
    const r = await call('create', { name });
    setBusy(false);
    if (r.error) return setError(r.error);
    saveToken(r.room!, r.token!);
    go(`/${r.room}`);
  };
  const clean = code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

  return (
    <main className="stage min-h-dvh flex flex-col items-center px-5 py-8 overflow-hidden">
      <div className="relative w-full max-w-md flex flex-col items-center gap-2 mt-4">
        <Burst className="absolute -top-16 w-80 h-80 opacity-90 spin-slow" fill="#8A1236" points={22} />
        <Logo className="relative text-7xl sm:text-8xl" />
        <p className="relative comic text-2xl text-acid tracking-widest mt-3 text-center text-balance">The con show for the room you are in</p>
      </div>

      <div className="relative flex -space-x-3 my-7" aria-hidden="true">
        {[3, 8, 13, 0, 17, 6].map((i, k) => <motion.div key={i} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 + k * 0.07, type: 'spring', stiffness: 260, damping: 18 }}><Portrait i={i} className="w-14 h-14" /></motion.div>)}
      </div>

      <section className="w-full max-w-md slab p-5 flex flex-col gap-4">
        {mode === 'home' && <>
          <p className="font-semibold text-center">Everyone grabs a phone. Your phone keeps the secrets; the people around you do the lying, dealing and betraying.</p>
          <button type="button" className="btn btn-pink w-full" onClick={() => setMode('host')}>Host a game</button>
          <button type="button" className="btn w-full" onClick={() => setMode('join')}>Join with a code</button>
          {last && <button type="button" className="btn btn-cyan w-full" onClick={() => go(`/${last}`)}>Back to game {last}</button>}
          <button type="button" className="font-extrabold underline underline-offset-4 decoration-2 decoration-pink" onClick={() => setMode('tv')}><Icon id="eye" className="w-5 h-5 inline mr-1 -mt-1" />Use this screen as the big screen</button>
          <ClubLink />
        </>}

        {(mode === 'host' || mode === 'join') && (
          <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); if (mode === 'host') void host(); else go(`/${clean}`); }}>
            <h2 className="display text-3xl text-center">{mode === 'host' ? 'Open a line' : 'Dial in'}</h2>
            {mode === 'host'
              ? <label className="flex flex-col gap-1 font-extrabold">Your name<input className="field" value={name} onChange={e => setName(e.target.value)} maxLength={LIMITS.name} autoComplete="nickname" autoFocus required /></label>
              : <label className="flex flex-col gap-1 font-extrabold">Room code<input className="field comic text-3xl tracking-[.4em] text-center uppercase" value={clean} onChange={e => setCode(e.target.value)} inputMode="text" autoCapitalize="characters" autoComplete="off" autoFocus required minLength={4} maxLength={4} /></label>}
            {error && <p role="alert" className="font-bold text-pinkdk text-center">{error}</p>}
            <button className="btn btn-pink w-full" disabled={busy || (mode === 'host' ? !name.trim() : clean.length !== 4)}>{mode === 'host' ? 'Start the show' : 'Join'}</button>
            <button type="button" className="font-extrabold" onClick={() => setMode('home')}>Back</button>
          </form>
        )}

        {mode === 'tv' && (
          <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); go(`/${clean}/tv`); }}>
            <h2 className="display text-3xl text-center">Big screen</h2>
            <p className="text-center font-semibold">Host on a phone first, then type its code here. This screen shows the show, never anyone's secrets.</p>
            <input className="field comic text-3xl tracking-[.4em] text-center uppercase" aria-label="Room code" value={clean} onChange={e => setCode(e.target.value)} autoFocus minLength={4} maxLength={4} required />
            <button className="btn btn-cyan w-full" disabled={clean.length !== 4}>Put it on screen</button>
            <button type="button" className="font-extrabold" onClick={() => setMode('home')}>Back</button>
          </form>
        )}
      </section>

      <ul className="w-full max-w-md grid grid-cols-3 gap-2 mt-6 text-center text-sm font-bold text-mute">
        <li className="flex flex-col items-center gap-1"><Icon id="phone" className="w-7 h-7 text-pink" />4 to 24 players</li>
        <li className="flex flex-col items-center gap-1"><Icon id="mask" className="w-7 h-7 text-acid" />44 challenges</li>
        <li className="flex flex-col items-center gap-1"><Icon id="handshake" className="w-7 h-7 text-cyan" />No app, no sign-up</li>
      </ul>
    </main>
  );
}

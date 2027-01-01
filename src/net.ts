import { io } from 'socket.io-client';
import { useEffect, useState } from 'react';
import type { View } from '../shared/types';

export const socket = io({ autoConnect: true });
export type Reply = { ok?: true; error?: string; room?: string; token?: string; pending?: true };
export const call = (ev: string, p: object) => new Promise<Reply>(r => socket.emit(ev, p, r));
export const act = (type: string, p: object = {}) => call('act', { type, ...p });

// The token is the only thing stored: no role, card or secret ever touches browser storage.
export const tokenFor = (room: string) => localStorage.getItem(`hotline:${room}`);
export const saveToken = (room: string, t: string) => { localStorage.setItem(`hotline:${room}`, t); localStorage.setItem('hotline:last', room); };
export const lastRoom = () => { const r = localStorage.getItem('hotline:last'); return r && tokenFor(r) ? r : null; };
export const go = (path: string) => { history.pushState(null, '', path); dispatchEvent(new PopStateEvent('popstate')); };

/** Futile Club player set by /auth/club/callback, if signed in; the account is optional. */
export const clubPlayer = ((): { name: string } | null => {
  try { return JSON.parse(decodeURIComponent(document.cookie.match(/(?:^|; )hotline_club=([^;]*)/)?.[1] ?? '')); } catch { return null; }
})();
const clubFlag = new URLSearchParams(location.search).get('club');
if (clubFlag) history.replaceState(null, '', location.pathname);
export const clubError = clubFlag === 'failed' ? 'Futile Club sign-in failed. You can still play without it.' : null;

export function usePath() {
  const [p, set] = useState(location.pathname);
  useEffect(() => { const f = () => set(location.pathname); addEventListener('popstate', f); f(); return () => removeEventListener('popstate', f); }, []);
  return p;
}

/** Server time minus local time, so every screen counts down to the same instant. */
let skew = 0;
export const serverNow = () => Date.now() + skew;

/** Attaches this tab to a room as a seat (token) or as the big screen. */
export function useRoom(room: string, mode: 'tv' | 'seat') {
  const [view, setView] = useState<View | null>(null);
  const [online, setOnline] = useState(socket.connected);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState(() => tokenFor(room));

  useEffect(() => {
    const attach = async () => {
      setOnline(true);
      if (mode === 'tv') { const r = await call('watch', { room }); setError(r.error ?? null); return; }
      if (!token) return;
      const r = await call('resume', { room, token });
      if (r.error) { localStorage.removeItem(`hotline:${room}`); setToken(null); setError(r.error); }
    };
    const onState = (v: View) => { skew = v.now - Date.now(); setView(v); };
    const down = () => setOnline(false);
    socket.on('state', onState);
    socket.on('connect', attach);
    socket.on('disconnect', down);
    if (socket.connected) attach();
    return () => { socket.off('state', onState); socket.off('connect', attach); socket.off('disconnect', down); };
  }, [room, mode, token]);

  const join = async (name: string, waiting: () => void) => {
    let r = await call('join', { room, name });
    if (r.pending) {
      waiting();
      r = await new Promise<Reply>(res => {
        const done = (x: Reply) => { socket.off('seat', done); socket.off('disconnect', lost); res(x); };
        const lost = () => done({ error: 'Lost the line. Try again.' });
        socket.on('seat', done); socket.on('disconnect', lost);
      });
    }
    if (r.token) { saveToken(r.room!, r.token); setToken(r.token); setError(null); }
    return r;
  };
  return { view, online, error, token, join };
}

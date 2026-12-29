// Every picture in HOTLINE is drawn here in SVG: icons, the cast of con-artist portraits, the logo and starbursts.
import { useId } from 'react';
import type { IconId, Stroke } from '../shared/types';

const PATHS: Record<IconId, string> = {
  cup: 'M6 4h12l-1.5 9a4.5 4.5 0 0 1-9 0zM12 17.5v3M8 21h8M7 8h10',
  gavel: 'M14 3l7 7-3 3-7-7zM12.5 8.5L4 17l3 3 8.5-8.5M3 21h9',
  cuffs: 'M7 11V8a2.5 2.5 0 0 1 5 0M12 8a2.5 2.5 0 0 1 5 0v3M3 15a4 4 0 1 0 8 0a4 4 0 1 0-8 0M13 15a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  bomb: 'M4 14a7 7 0 1 0 14 0a7 7 0 1 0-14 0M15 8.5l3-3M18 2v2M21 5h-2M20 2.5l-1 1M8 12a3 3 0 0 1 3-3',
  dice: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8.5 8.5h.01M15.5 15.5h.01M12 12h.01M15.5 8.5h.01M8.5 15.5h.01',
  envelope: 'M3 6h18v12H3zM3 7l9 7 9-7',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  case: 'M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 7V5h6v2M3 12h18M11 12v2h2v-2',
  coin: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M14.5 9.5c0-1.2-1.1-2-2.5-2s-2.5.8-2.5 2c0 2.5 5 1.5 5 4.5 0 1.2-1.1 2-2.5 2s-2.5-.8-2.5-2M12 6v1.5M12 16.5V18',
  card: 'M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM12 8.5l3 3.5-3 3.5-3-3.5z',
  pencil: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
  door: 'M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14.5 12h.01',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5zM5 16h14',
  chart: 'M3 3v18h18M7 15l4-4 3 3 6-7M16 7h4v4',
  clock: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3 2',
  mask: 'M2 9c3-3 7-2 10 0 3-2 7-3 10 0-1 6-6 8-10 4-4 4-9 2-10-4zM6 10.5h3M15 10.5h3',
  scale: 'M12 3v17M6 20h12M4 7h16M7 7l-3 6h6zM17 7l-3 6h6z',
  key: 'M3 15a4 4 0 1 0 8 0a4 4 0 1 0-8 0M10 12l10-8M17 6l2 2M14.5 8l2 2',
  gift: 'M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9c-1.5-4-6-4.5-5.5-1.5S12 9 12 9zM12 9c1.5-4 6-4.5 5.5-1.5S12 9 12 9z',
  handshake: 'M2 11l4-4 3 1 3-2 3 1 3-1 4 4M6 7l-2 7 2.5 2.5M9.5 13.5l3 3M8 15l3 3M11 12l4.5 4.5a1.5 1.5 0 0 0 2-2L14 11M20 11l-2 5',
  knife: 'M3 21l7-7M10 14l10-10c1 4-2 9-7 11zM6.5 17.5l-2-2',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  fist: 'M7 10V7a1.5 1.5 0 0 1 3 0v3M10 9V6a1.5 1.5 0 0 1 3 0v3M13 9V7a1.5 1.5 0 0 1 3 0v3M16 10a1.5 1.5 0 0 1 3 0v3a7 7 0 0 1-7 7h-1a6 6 0 0 1-6-6v-2a2 2 0 0 1 2-2h3',
  star: 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z',
  skull: 'M12 3a8 8 0 0 0-8 8c0 3 1.5 4.5 3 5.5V20h10v-3.5c1.5-1 3-2.5 3-5.5a8 8 0 0 0-8-8zM8 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M13 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M10 20v-2M14 20v-2',
  question: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5M12 17h.01',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  suit: 'M10 3h4l-1 3 2 11-3 3-3-3 2-11z',
  speaker: 'M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6M19.5 6a8 8 0 0 1 0 12',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6',
  vault: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 7v2M12 15v2M7 12h2M15 12h2',
};

export function Icon({ id, className = 'w-6 h-6', stroke = 2.2 }: { id?: IconId; className?: string; stroke?: number }) {
  if (!id) return null;
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[id]} /></svg>;
}

// ---------- the cast: 24 stylised con artists, one per avatar index ----------
const SKIN = ['#F7D2B6', '#E9B48A', '#C98A5E', '#9A5F3A', '#6E4125', '#F2C9A0'];
const BG = ['#FF2E7E', '#FFE14D', '#2EE6D6', '#FF8A3D', '#A77BFF', '#7CF06B'];
const HAIR = ['#1B0F12', '#5A2E14', '#D9A441', '#B8342E', '#E8E3D9', '#2E3A6B'];

/** A portrait from an index: hat, eyes, mouth, facial hair and neckwear all vary, so faces stay telling apart across a room. */
export function Portrait({ i, className = 'w-16 h-16', dim = false, ring }: { i: number; className?: string; dim?: boolean; ring?: string }) {
  const uid = useId().replace(/:/g, '');
  const h = (k: number, n: number) => Math.floor(i * [7, 11, 13, 5, 3, 17][k] / [1, 2, 3, 1, 2, 4][k] + k * 3) % n;
  const skin = SKIN[h(0, 6)], bg = BG[i % 6], hair = HAIR[h(1, 6)];
  const hat = i % 8, eyes = h(2, 4), mouth = h(3, 4), face = h(4, 3), extra = h(5, 4);
  const ink = '#140716';
  return (
    <svg viewBox="0 0 100 100" className={`${className} ${dim ? 'grayscale opacity-50' : ''}`} aria-hidden="true">
      <defs>
        <pattern id={`d${uid}`} width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.1" fill={ink} fillOpacity=".28" /></pattern>
        <clipPath id={`c${uid}`}><circle cx="50" cy="50" r="48" /></clipPath>
      </defs>
      <circle cx="50" cy="50" r="48" fill={bg} stroke={ring ?? ink} strokeWidth="4" />
      <g clipPath={`url(#c${uid})`}>
        <circle cx="50" cy="50" r="48" fill={`url(#d${uid})`} />
        {/* shoulders and neckwear */}
        <path d="M14 100c2-18 16-26 36-26s34 8 36 26z" fill={['#2A1233', '#1B2B4B', '#4A1020', '#EDE6D6'][extra]} stroke={ink} strokeWidth="3.5" />
        {extra === 0 && <path d="M43 76l7 6 7-6-7 22z" fill="#FF2E7E" stroke={ink} strokeWidth="3" />}
        {extra === 1 && <path d="M40 78l10 5 10-5v9l-10-4-10 4z" fill="#FFE14D" stroke={ink} strokeWidth="3" />}
        {extra === 3 && <path d="M47 77h6l2 21h-10z" fill="#B3104F" stroke={ink} strokeWidth="3" />}
        {/* head */}
        <path d={['M30 46c0-16 9-26 20-26s20 10 20 26-8 30-20 30-20-14-20-30z', 'M29 48c0-17 10-27 21-27s21 10 21 27c0 14-9 28-21 28s-21-14-21-28z', 'M31 44c0-14 9-24 19-24s19 10 19 24-6 32-19 32-19-18-19-32z'][face]} fill={skin} stroke={ink} strokeWidth="3.5" />
        <path d="M33 58c4 10 10 16 17 16" fill="none" stroke={ink} strokeOpacity=".22" strokeWidth="5" />
        <circle cx="31" cy="50" r="4" fill={skin} stroke={ink} strokeWidth="3" />
        <circle cx="69" cy="50" r="4" fill={skin} stroke={ink} strokeWidth="3" />
        {/* eyes */}
        {eyes === 0 && <g fill={ink}><circle cx="42" cy="47" r="3" /><circle cx="58" cy="47" r="3" /></g>}
        {eyes === 1 && <path d="M34 43h32l-2 8c-1 3-9 3-11 0l-1-3h-2l-1 3c-2 3-10 3-11 0z" fill={ink} />}
        {eyes === 2 && <g><circle cx="42" cy="47" r="2.6" fill={ink} /><circle cx="58" cy="47" r="6" fill="#fff" fillOpacity=".5" stroke="#D9A441" strokeWidth="2.4" /><circle cx="58" cy="47" r="2.4" fill={ink} /><path d="M64 49l4 18" stroke="#D9A441" strokeWidth="1.6" /></g>}
        {eyes === 3 && <g stroke={ink} strokeWidth="3" strokeLinecap="round"><path d="M38 47q4-3 8 0M54 47q4-3 8 0" fill="none" /></g>}
        <path d="M37 40q5-3 9-1M54 39q5-2 9 1" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
        {/* mouth and facial hair */}
        {mouth === 0 && <path d="M43 62q7 4 14-2" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />}
        {mouth === 1 && <path d="M42 60h16q-1 8-8 8t-8-8z" fill="#fff" stroke={ink} strokeWidth="2.6" />}
        {mouth === 2 && <g><path d="M38 58q6-5 12-1 6-4 12 1-6 2-12 0-6 2-12 0z" fill={hair} stroke={ink} strokeWidth="2" /><path d="M45 64h10" stroke={ink} strokeWidth="2.6" strokeLinecap="round" /></g>}
        {mouth === 3 && <g><circle cx="50" cy="63" r="3" fill={ink} /><path d="M40 66q10 12 20 0" fill="none" stroke={hair} strokeWidth="4" /></g>}
        {/* hats and hair */}
        {hat === 0 && <g stroke={ink} strokeWidth="3.5" strokeLinejoin="round"><path d="M18 36q32-8 64 0-4 4-32 4t-32-4z" fill="#2A1233" /><path d="M30 34c0-14 6-20 20-20s20 6 20 20q-20 4-40 0z" fill="#2A1233" /><path d="M31 30q19 4 38 0" fill="none" stroke="#FF2E7E" strokeWidth="5" /></g>}
        {hat === 1 && <g stroke={ink} strokeWidth="3.5"><rect x="33" y="2" width="34" height="32" fill="#140716" /><path d="M22 35h56" strokeWidth="6" strokeLinecap="round" /><rect x="33" y="24" width="34" height="6" fill="#FFE14D" /></g>}
        {hat === 2 && <path d="M28 42c-4-22 8-30 22-30s28 6 23 30c-4-8-10-12-23-12s-18 4-22 12z" fill={hair} stroke={ink} strokeWidth="3.5" />}
        {hat === 3 && <g stroke={ink} strokeWidth="3.5"><path d="M28 38c0-14 10-22 22-22s22 8 22 22z" fill="#2EE6D6" /><circle cx="50" cy="14" r="5" fill="#FF2E7E" /><path d="M28 36h44" strokeWidth="7" stroke="#140716" /></g>}
        {hat === 4 && <path d="M44 30l6-22 6 22c4-4 10-4 14 2-10-6-30-6-40 0 4-6 10-6 14-2z" fill={hair} stroke={ink} strokeWidth="3" />}
        {hat === 5 && <g stroke={ink} strokeWidth="3.5"><path d="M26 34c6-12 14-16 24-16s18 4 24 16q-24-6-48 0z" fill="#FF8A3D" /><path d="M48 18l3-6" /></g>}
        {hat === 6 && <path d="M27 48c-6-26 8-36 23-36s30 10 22 36c-2-12-6-18-10-20-6 4-18 4-25 0-4 2-8 8-10 20z" fill={hair} stroke={ink} strokeWidth="3.5" />}
        {hat === 7 && <path d="M30 36c2-10 10-14 20-14s18 4 20 14q-20-6-40 0z" fill={hair} stroke={ink} strokeWidth="3" />}
      </g>
    </svg>
  );
}

/** A comic starburst, the shape behind every big announcement. */
export function Burst({ className = '', fill = '#FFE14D', points = 18 }: { className?: string; fill?: string; points?: number }) {
  const d = Array.from({ length: points * 2 }, (_, k) => {
    const r = k % 2 ? 34 : 50, a = (Math.PI * k) / points;
    return `${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  return <svg viewBox="0 0 100 100" className={className} aria-hidden="true"><polygon points={d} fill={fill} stroke="#140716" strokeWidth="2.5" strokeLinejoin="round" /></svg>;
}

/** The wordmark: HOTLINE in fat 70s script over a coiled phone cord. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <div className={`relative inline-flex flex-col items-center select-none ${className}`} role="img" aria-label="HOTLINE">
      <svg viewBox="0 0 400 40" className="absolute -bottom-[6%] w-[110%] h-[30%] text-cyan" aria-hidden="true">
        <path d={'M0 20' + ' q10 -18 20 0 q10 18 20 0'.repeat(10)} fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <span className="display extrude text-pink relative" aria-hidden="true">Hotline</span>
    </div>
  );
}

export const INK = ['#140716', '#FF2E7E', '#2E8BFF', '#1FB86B', '#FF8A3D', '#A77BFF', '#C9A500', '#FFFFFF'];
/** Strokes as SVG, on a paper card. */
export function InkView({ strokes, className = '' }: { strokes: Stroke[]; className?: string }) {
  return (
    <svg viewBox="0 0 1000 1000" className={`bg-cream rounded-xl ${className}`} aria-label="A drawing">
      {strokes.map((s, k) => {
        if (s.p.length === 2) return <circle key={k} cx={s.p[0]} cy={s.p[1]} r={s.w * 1.4} fill={INK[s.c]} />;
        const pts = []; for (let j = 0; j < s.p.length; j += 2) pts.push(`${s.p[j]},${s.p[j + 1]}`);
        return <polyline key={k} points={pts.join(' ')} fill="none" stroke={INK[s.c]} strokeWidth={s.w * 2.8} strokeLinecap="round" strokeLinejoin="round" />;
      })}
    </svg>
  );
}

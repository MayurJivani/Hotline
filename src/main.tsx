import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource/shrikhand';
import '@fontsource/bangers';
import '@fontsource-variable/archivo';
import './styles.css';
import { usePath } from './net';
import { Landing } from './Landing';
// the landing page should not wait for the whole game
const Phone = lazy(() => import('./Phone').then(m => ({ default: m.Phone })));
const Tv = lazy(() => import('./Tv').then(m => ({ default: m.Tv })));

function App() {
  const [room, sub] = usePath().split('/').filter(Boolean);
  const code = room?.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const page = !code || code.length < 4 ? <Landing /> : sub === 'tv' ? <Tv room={code} /> : <Phone room={code} key={code} />;
  return <MotionConfig reducedMotion="user"><Suspense>{page}</Suspense></MotionConfig>;
}

createRoot(document.getElementById('root')!).render(<App />);

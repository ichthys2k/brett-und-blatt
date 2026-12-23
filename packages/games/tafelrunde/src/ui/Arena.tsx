/**
 * Das Feld im Wettstreit: 2D oder, nach dem Knopf „3D“, dieselbe Partie in 3D. three.js wird erst dann geladen; ohne
 * WebGL oder wenn das Laden scheitert, bleibt es bei 2D. Die Wahl merkt sich das Gerät.
 */
import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import type { Film } from '../sim';
import { FilmArena } from './Film';

const Arena3d = lazy(() => import('./three/Arena3d'));
const STORE_KEY = 'brett-und-blatt:tafelrunde-3d';

let webgl: boolean | undefined;

/** Einmal je Seite: Jede Probe belegt sonst einen weiteren WebGL-Kontext. */
function webglAvailable(): boolean {
  if (webgl === undefined) {
    try {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      webgl = !!context;
      context?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

function stored(): boolean {
  try {
    return window.localStorage.getItem(STORE_KEY) === '1';
  } catch {
    return false;
  }
}

export function useArena3d(): { possible: boolean; on: boolean; toggle: () => void; fail: () => void } {
  const [possible, setPossible] = useState(() => typeof document !== 'undefined' && webglAvailable());
  const [wanted, setWanted] = useState(stored);
  const toggle = () => {
    setWanted(!wanted);
    try {
      window.localStorage.setItem(STORE_KEY, wanted ? '0' : '1');
    } catch {
      // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
    }
  };
  return { possible, on: possible && wanted, toggle, fail: () => setPossible(false) };
}

class Fallback extends Component<{ onFail: () => void; fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onFail();
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Arena({ film, time, cell, maxWidth, three, onFail }: { film: Film; time: number; cell: number; maxWidth: number; three: boolean; onFail: () => void }) {
  const flat = <FilmArena film={film} time={time} cell={cell} />;
  if (!three) return flat;
  return (
    <Fallback onFail={onFail} fallback={flat}>
      <Suspense fallback={flat}>
        <Arena3d film={film} time={time} cell={cell} maxWidth={maxWidth} onFail={onFail} />
      </Suspense>
    </Fallback>
  );
}

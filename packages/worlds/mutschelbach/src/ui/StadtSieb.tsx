import type { KenneySieve } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { Vector3 } from 'three';
import { zelleAn } from '../stadtNeu/sicht';
import type { Welt } from '../welt';
import { SiebPlan } from './siebPlan';

export type Sieb = { -readonly [K in keyof KenneySieve]: KenneySieve[K] };

/** So weit (in Sekunden) wird vorausgeschaut, damit die nächste Zelle schon gerechnet ist, wenn man sie betritt. */
const VORAUS = 0.8;

/** Stellt das Sieb der Kenney-Schichten nach dem Standort der Kamera ein (`stadtNeu/sicht.ts`). Der Boden der Stadt ist eben; auf dem Kirchberg steht das Auge über allen Stufen. */
export function StadtSieb({ welt, siebRef }: { welt: Welt; siebRef: RefObject<Sieb | null> }) {
  const plan = useRef<SiebPlan | null>(null);
  const stand = useRef(0);
  const auge = useRef(new Vector3());
  const zuletzt = useRef(new Vector3());
  const tempo = useRef(new Vector3());
  useEffect(() => {
    // Ohne Arbeitsfaden bleibt einfach alles gezeichnet.
    if (typeof Worker !== 'function') return;
    const faden = new Worker(new URL('./siebWorker.ts', import.meta.url), { type: 'module' });
    faden.postMessage({ teile: welt.teile, haeuser: welt.zeilenHaeuser });
    const neu = new SiebPlan((frage) => faden.postMessage(frage));
    faden.onmessage = (e) => neu.antwort(e.data);
    plan.current = neu;
    stand.current = -1;
    return () => {
      faden.terminate();
      plan.current = null;
      const sieb = siebRef.current;
      if (sieb) {
        sieb.hidden = () => false;
        sieb.version += 1;
      }
    };
  }, [welt, siebRef]);
  useFrame(({ camera }, dt) => {
    const sieb = siebRef.current;
    const p = plan.current;
    if (!sieb || !p) return;
    const hier = auge.current;
    camera.getWorldPosition(hier);
    if (dt > 0) tempo.current.subVectors(hier, zuletzt.current).divideScalar(dt);
    zuletzt.current.copy(hier);
    const weit = tempo.current.length() < 30 ? VORAUS : 0;
    p.stehe(zelleAn(hier.x, hier.y, hier.z), zelleAn(hier.x + tempo.current.x * weit, hier.y, hier.z + tempo.current.z * weit));
    if (p.version === stand.current) return;
    stand.current = p.version;
    sieb.hidden = p.verdeckt;
    sieb.version += 1;
  });
  return null;
}

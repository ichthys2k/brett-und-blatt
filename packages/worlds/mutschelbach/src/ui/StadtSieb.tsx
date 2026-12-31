import type { KenneySieve } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Vector3 } from 'three';
import { Sichttabelle, zelleAn, zellenName, type Zelle } from '../stadtNeu/sicht';
import type { Welt } from '../welt';

export type Sieb = { -readonly [K in keyof KenneySieve]: KenneySieve[K] };

/** Stellt das Sieb der Kenney-Schichten nach dem Standort der Kamera ein (`stadtNeu/sicht.ts`). Der Boden der Stadt ist eben; auf dem Kirchberg steht das Auge über allen Stufen. */
export function StadtSieb({ welt, siebRef }: { welt: Welt; siebRef: RefObject<Sieb | null> }) {
  const tabelle = useMemo(() => new Sichttabelle(welt.teile, welt.zeilenHaeuser), [welt]);
  const stand = useRef<string | null>(null);
  const zelle = useRef<Zelle | null>(null);
  const auge = useMemo(() => new Vector3(), []);
  useEffect(() => {
    stand.current = null;
  }, [tabelle]);
  useFrame(({ camera }) => {
    const sieb = siebRef.current;
    if (!sieb) return;
    camera.getWorldPosition(auge);
    const z = zelleAn(auge.x, auge.y, auge.z);
    const neu = z ? zellenName(z) : '';
    zelle.current = z;
    if (neu === stand.current) return;
    stand.current = neu;
    sieb.hidden = (box) => (zelle.current ? tabelle.verdeckt(zelle.current, box) : false);
    sieb.version += 1;
  });
  return null;
}

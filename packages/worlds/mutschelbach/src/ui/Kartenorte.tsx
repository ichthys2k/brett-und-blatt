/*
 * Zeichnet die Kartenorte (`../kartenorte.ts`) mit den Kartenbildern aus Figurenzauber, nur in der Nähe.
 */
import { useFrame } from '@react-three/fiber';
import { AltstadtKarte, BurgKarte, Kaesten, SchuleKarte, type Look } from '@brett-und-blatt/world-figurenzauber/karten';
import { useRef, useState } from 'react';
import { KARTEN_ORTE, type KartenOrt } from '../kartenorte';

const NICHTS: { doors: string[]; winches: { id: string; held: boolean }[] } = { doors: [], winches: [] };
/** Bis hierhin steht der Ort im Bild (die Burg sieht man von weither). */
const WEITE: Record<KartenOrt['id'], number> = { altstadt: 350, burg: 700, schule: 350 };

export const KARTEN_LOOKS: Record<string, Look> = {
  mauer: { color: '#b9bfcc', muster: 'quader', kalk: true, kanten: true },
  stein: { color: '#8d8378', muster: 'quader', kanten: true },
  fels: { color: '#a1958a', muster: 'quader', kanten: true },
};

function Ort({ ort }: { ort: KartenOrt }) {
  const [nah, setNah] = useState(false);
  const zuletzt = useRef(-1);
  useFrame(({ camera, clock }) => {
    if (clock.elapsedTime - zuletzt.current < 0.5) return;
    zuletzt.current = clock.elapsedTime;
    const d = Math.hypot(camera.position.x - ort.lage[0], camera.position.z - ort.lage[2]);
    setNah(d < WEITE[ort.id]);
  });
  if (!nah) return null;
  const Karte = { altstadt: AltstadtKarte, burg: BurgKarte, schule: SchuleKarte }[ort.id];
  return (
    <group position={[...ort.lage]}>
      <Karte map={ort.map} view={NICHTS} kulisse={false} />
      <Kaesten map={{ ...ort.map, ladders: [] }} view={NICHTS} boxes={ort.zutaten} looks={KARTEN_LOOKS} />
    </group>
  );
}

export function Kartenorte() {
  return (
    <>
      {KARTEN_ORTE.map((o) => (
        <Ort key={o.id} ort={o} />
      ))}
    </>
  );
}

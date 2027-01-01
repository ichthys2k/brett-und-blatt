/*
 * Die Spiel-Schauplätze draußen (#2577): Ein Ort wird erst gezeichnet, wenn man ihm nahekommt, dann bleibt er stehen. So
 * laden seine Modelle nicht schon beim Betreten der Stadt. Kollision und Tisch gelten immer (`../spielorte/welt.ts`).
 */
import { KenneyMerged, type KenneyOutline } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { useMemo, useState, type RefObject } from 'react';
import { mitFelsen } from '../felsen';
import { ORTS_ZELLE } from '../sicht';
import { naheOrte, type OrtsGruppe } from '../spielorte/schichten';

/** So viel früher als die Sichtweite beginnt der Bau, damit beim Ankommen alles steht (m). */
const VORLAUF = 40;

export function SpielortSchicht({ gruppen, focusRef, sicht, outline, blenden }: { gruppen: readonly OrtsGruppe[]; focusRef: RefObject<{ pos: readonly [number, number, number] } | null>; sicht: number; outline?: KenneyOutline | undefined; blenden: boolean }) {
  const [da, setDa] = useState<ReadonlySet<string>>(() => new Set());
  useFrame(() => {
    const pos = focusRef.current?.pos;
    if (!pos) return;
    const neu = naheOrte(gruppen, pos[0], pos[2], sicht + VORLAUF, da);
    if (neu !== da) setDa(neu);
  });
  const teile = useMemo(() => mitFelsen(gruppen.filter((g) => da.has(g.id)).flatMap((g) => g.teile)), [gruppen, da]);
  if (!teile.length) return null;
  return <KenneyMerged placements={teile} cellSize={ORTS_ZELLE} focusRef={focusRef} maxDistance={sicht} outline={outline} detail blenden={blenden} />;
}

import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { memo, useRef, useState, type RefObject } from 'react';
import { mitFelsen } from '../felsen';
import { kachelnUm, type FernKacheln } from '../fernKacheln';
import { ABSCHNITT } from '../physik';
import { duennerBambus } from '../sicht';

/*
 * Zeichnet Pflanzen und Felsen des fernen Landes (#2257) kachelweise rund um die Figur: höchstens eine neue Kachel je
 * Durchgang, damit beim Laufen nichts ruckelt; was weit genug weg ist, wird samt seinen Netzen wieder entfernt.
 */

export interface FernLandProps {
  kacheln: FernKacheln;
  focusRef: RefObject<{ pos: readonly [number, number, number] }>;
  /** Sichtweiten in Metern: Bäume und Felsen, Gras und Kleinzeug. */
  gross: number;
  klein: number;
  zelleKlein: number;
  /** Dünnerer Bambus (Handy). */
  duenn?: boolean;
}

/** Erst so viel weiter weg fällt eine Kachel wieder weg. */
const NACHLAUF = 48;
const PAUSE_S = 0.08;

const Kachel = memo(function Kachel({ ix, iz, art, kacheln, focusRef, zelle, weite, duenn }: { duenn?: boolean; ix: number; iz: number; art: 'gross' | 'klein'; kacheln: FernKacheln; focusRef: FernLandProps['focusRef']; zelle: number; weite: number }) {
  const [teile] = useState(() => {
    const alle = kacheln.at(ix, iz)?.[art] ?? [];
    return mitFelsen(duenn ? duennerBambus(alle) : alle);
  });
  return teile.length > 0 ? <KenneyMerged placements={teile} cellSize={zelle} focusRef={focusRef} maxDistance={weite} /> : null;
});

interface Eintrag {
  ix: number;
  iz: number;
  art: 'gross' | 'klein';
}
const kennung = (e: Eintrag) => `${e.art}:${e.ix},${e.iz}`;

export function FernLand({ kacheln, focusRef, gross, klein, zelleKlein, duenn }: FernLandProps) {
  const [sicht, setSicht] = useState<readonly Eintrag[]>([]);
  const pause = useRef(0);
  useFrame((_, dt) => {
    pause.current -= dt;
    if (pause.current > 0) return;
    pause.current = PAUSE_S;
    const [x, , z] = focusRef.current.pos;
    const soll = (weiter: number) =>
      (['gross', 'klein'] as const).flatMap((art) => kachelnUm(x, z, (art === 'gross' ? gross : klein) + weiter).map(([ix, iz, d]) => ({ ix, iz, art, d })));
    const behalten = new Set(soll(NACHLAUF).map(kennung));
    const bleibt = sicht.filter((e) => behalten.has(kennung(e)));
    const da = new Set(bleibt.map(kennung));
    const neu = soll(0).sort((a, b) => a.d - b.d).find((e) => !da.has(kennung(e)));
    if (neu || bleibt.length !== sicht.length) setSicht(neu ? [...bleibt, { ix: neu.ix, iz: neu.iz, art: neu.art }] : bleibt);
  });
  return (
    <>
      {sicht.map((e) => (
        <Kachel key={`${kennung(e)}:${zelleKlein}`} ix={e.ix} iz={e.iz} art={e.art} kacheln={kacheln} focusRef={focusRef} zelle={e.art === 'gross' ? ABSCHNITT : zelleKlein} weite={e.art === 'gross' ? gross : klein} {...(duenn ? { duenn } : {})} />
      ))}
    </>
  );
}

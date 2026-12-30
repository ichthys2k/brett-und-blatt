import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef, useState, type RefObject } from 'react';
import { bodenFehlt } from '../abbau';
import { mitFelsen } from '../felsen';
import { kachelnUm, type FernKacheln } from '../fernKacheln';
import { KACHEL } from '../gelaende';
import { ABSCHNITT } from '../physik';
import type { Relief } from '../relief';
import { duennerBambus } from '../sicht';
import { wildSource } from '../wildwald';

/*
 * Zeichnet Pflanzen und Felsen des fernen Landes (#2257) kachelweise rund um die Figur: höchstens eine neue Kachel je
 * Durchgang, damit beim Laufen nichts ruckelt; was weit genug weg ist, wird samt seinen Netzen wieder entfernt.
 */

export interface FernLandProps {
  kacheln: FernKacheln;
  /** Das gespielte Relief: Wo Boden abgetragen ist, verschwindet, was darauf stand. */
  relief: Relief;
  focusRef: RefObject<{ pos: readonly [number, number, number] }>;
  /** Sichtweiten in Metern: Bäume und Felsen, Gras und Kleinzeug. */
  gross: number;
  klein: number;
  zelleKlein: number;
  /** Dünnerer Bambus (Handy). */
  duenn?: boolean;
}

const LEER: readonly never[] = [];
/** Erst so viel weiter weg fällt eine Kachel wieder weg. */
const NACHLAUF = 48;
const PAUSE_S = 0.08;
/** So oft wird nachgesehen, ob irgendwo der Boden fehlt (s). */
const BODEN_S = 2;

const Kachel = memo(function Kachel({ ix, iz, art, kacheln, relief, fehlt, focusRef, zelle, weite, duenn }: { duenn?: boolean; relief: Relief; fehlt: string; ix: number; iz: number; art: 'gross' | 'klein'; kacheln: FernKacheln; focusRef: FernLandProps['focusRef']; zelle: number; weite: number }) {
  // Andere Flächen (ein neuer Bauplatz) geben neue Kacheln; unberührte sind dieselben und behalten ihre Netze.
  const roh = kacheln.at(ix, iz)?.[art] ?? LEER;
  const alle = useMemo(() => mitFelsen(duenn ? duennerBambus(roh) : roh), [roh, duenn]);
  const teile = useMemo(() => (fehlt ? alle.filter((p) => !bodenFehlt(relief, p.pos[0], p.pos[2])) : alle), [alle, relief, fehlt]);
  return teile.length > 0 ? <KenneyMerged placements={teile} cellSize={zelle} focusRef={focusRef} maxDistance={weite} gone={wildSource} /> : null;
});

interface Eintrag {
  ix: number;
  iz: number;
  art: 'gross' | 'klein';
}
const kennung = (e: Eintrag) => `${e.art}:${e.ix},${e.iz}`;

function ohneBoden(sicht: readonly Eintrag[], kacheln: FernKacheln, relief: Relief): Record<string, string> {
  const out: Record<string, string> = {};
  const { abbau } = relief;
  if (!abbau) return out;
  const je = ABSCHNITT / KACHEL;
  for (const e of sicht) {
    let offen = false;
    for (let k = 0; k < je * je && !offen; k += 1) offen = abbau.offen(e.ix * je + (k % je), e.iz * je + Math.floor(k / je));
    if (!offen) continue;
    const weg = (kacheln.at(e.ix, e.iz)?.[e.art] ?? []).flatMap((p, n) => (bodenFehlt(relief, p.pos[0], p.pos[2]) ? [n] : []));
    if (weg.length) out[kennung(e)] = weg.join();
  }
  return out;
}

export function FernLand({ kacheln, relief, focusRef, gross, klein, zelleKlein, duenn }: FernLandProps) {
  const [sicht, setSicht] = useState<readonly Eintrag[]>([]);
  const pause = useRef(0);
  /** Je Kachel die Nummern der Teile ohne Boden; Kacheln außerhalb der Abbaugebiete stehen nicht darin. */
  const [fehlt, setFehlt] = useState<Readonly<Record<string, string>>>({});
  const bodenAb = useRef(0);
  useFrame((_, dt) => {
    pause.current -= dt;
    bodenAb.current -= dt;
    if (bodenAb.current <= 0) {
      bodenAb.current = BODEN_S;
      const neu = ohneBoden(sicht, kacheln, relief);
      if (Object.keys({ ...neu, ...fehlt }).some((k) => neu[k] !== fehlt[k])) setFehlt(neu);
    }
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
        <Kachel key={`${kennung(e)}:${zelleKlein}`} ix={e.ix} iz={e.iz} art={e.art} kacheln={kacheln} relief={relief} fehlt={fehlt[kennung(e)] ?? ''} focusRef={focusRef} zelle={e.art === 'gross' ? ABSCHNITT : zelleKlein} weite={e.art === 'gross' ? gross : klein} {...(duenn ? { duenn } : {})} />
      ))}
    </>
  );
}

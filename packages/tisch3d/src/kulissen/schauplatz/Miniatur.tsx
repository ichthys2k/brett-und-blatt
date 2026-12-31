/*
 * Miniaturwelt eines Spiel-Schauplatzes um den 3D-Tisch (1 m der Welt = 3 cm am Tisch, gezeichnet vom Diorama). Die Teile
 * liefert die Welt (`spielorte/miniatur.ts` von Mutschelbach). Bewusst nicht in `BACKDROPS`: Ohne den Testschalter taucht
 * nichts davon auf.
 */
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { Diorama } from '../diorama/Diorama';
import type { KulisseDoc } from '../diorama/doc';
import { trayX } from '../marktplatz/Marktplatz';
import { squareFootprint } from '../tischart';
import type { BackdropProps } from '../types';

export interface MiniaturVorgabe {
  id: string;
  name: string;
  teile: KenneyPlacement[];
  boden: string;
  himmel: { oben: string; horizont: string };
  streu: KulisseDoc['streu'];
  gras: number;
  /** Halbe Kante einer Holzplatte unter dem Spiel (Meter am Tisch); 0 = keine. */
  platte: number;
  ablagen?: boolean;
}

/** Halbe Kante des Schachbretts am Tisch (Meter). */
const BRETT_HALB = squareFootprint(0.45).halfWidth;
const ABLAGE = { breite: 0.088, hoehe: 0.018, tiefe: 0.42 };

export function miniaturDoc(v: MiniaturVorgabe): KulisseDoc {
  return {
    v: 1,
    id: v.id,
    name: v.name,
    himmel: v.himmel,
    // `frei` 12 m hält den Maßstab bei 1 m = 3 cm (`dioramaMass`).
    gelaende: { frei: 12, halb: 70, kruemmungAb: 40, kruemmung: 0.012, huegel: [], farben: { wiese: v.boden, weide: v.boden, acker: v.boden, matsch: v.boden, hof: v.boden, weizen: v.boden } },
    flaechen: [],
    wege: [],
    streu: v.streu,
    reihen: [],
    zaeune: [],
    gruppen: [{ name: v.name, x: 0, z: 0, teile: v.teile }],
    tiere: [],
    rauch: [],
    gras: { anzahl: v.gras, bis: 32, farbe: '#6d9a3f' },
  };
}

export function miniaturKulisse(v: MiniaturVorgabe): (props: BackdropProps) => React.ReactNode {
  const doc = miniaturDoc(v);
  return function SchauplatzMiniatur(props: BackdropProps) {
    const { worldScale = 1, yOffset = 0 } = props;
    return (
      <>
        <Diorama {...props} doc={doc} />
        <group position={[0, yOffset, 0]} scale={worldScale}>
          {v.ablagen &&
            [-1, 1].map((s) => (
              <mesh key={s} position={[s * trayX(BRETT_HALB), ABLAGE.hoehe / 2, 0]} receiveShadow castShadow>
                <boxGeometry args={[ABLAGE.breite, ABLAGE.hoehe, ABLAGE.tiefe]} />
                <meshStandardMaterial color="#6b4526" roughness={0.7} />
              </mesh>
            ))}
          {v.platte > 0 && (
            // Tischplatte knapp unter der Spielfläche.
            <mesh position={[0, -0.009, 0]} receiveShadow>
              <cylinderGeometry args={[v.platte, v.platte, 0.012, 40]} />
              <meshStandardMaterial color="#7a5130" roughness={0.75} />
            </mesh>
          )}
        </group>
      </>
    );
  };
}

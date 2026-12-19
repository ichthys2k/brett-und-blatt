import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import type { VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { pistonZ, sweeperAngle } from '@brett-und-blatt/welt3d/light';
import { BAHN, BAHN_MITTE_Z, START_X, ZIEL_X, hindernisse, parcoursLesen } from '../parcours';

/*
 * Zeichnet die Parcours-Kurzstrecke (#2047): Bahn, Startlinie mit Torbalken, Zielbogen, zwei Drehbalken und einen Klopfer.
 * Nichts davon sind Voxel und nichts hat ein Licht (Lichtbudget bleibt bei drei Lichtern); höchstens 12 Zeichenaufrufe (mit Sichtkegel-Auslese, außerhalb des Bildes keine),
 * alle mit einer gemeinsamen Einheitsbox. Lagen der Hindernisse sind reine Funktionen der Zeit (`welt3d/light`), darum
 * sehen alle dasselbe, ohne dass etwas übers Netz geht. Logik und Maße stehen in `../parcours.ts`.
 */

/** Geteilte Karte: Boden der Bahn (`null` = noch nicht gelesen), `fehlt` = Gelände ungeeignet. */
export interface ParcoursKarte {
  boden: number | null;
  fehlt: boolean;
}

const BAHN_FARBE = '#e8d9b0';
const TOR_FARBE = '#d9694a';
const ZIEL_FARBE = '#4aa3d9';
const HOLZ = '#8f6239';

interface Props {
  gridRef: RefObject<VoxelWorldGrid>;
  karteRef: RefObject<ParcoursKarte>;
}

export function ParcoursProps({ gridRef, karteRef }: Props) {
  const wurzel = useRef<Group>(null);
  const balken = useRef<(Mesh | null)[]>([]);
  const klopfer = useRef<Mesh | null>(null);
  const acc = useRef(0);
  const versuche = useRef(0);
  const platziert = useRef<number | null>(null);

  const box = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const mats = useMemo(
    () => ({
      bahn: new MeshLambertMaterial({ color: BAHN_FARBE }),
      tor: new MeshLambertMaterial({ color: TOR_FARBE }),
      ziel: new MeshLambertMaterial({ color: ZIEL_FARBE }),
      holz: new MeshLambertMaterial({ color: HOLZ }),
      arm: new MeshLambertMaterial({ color: '#e0a23a' }),
      klopfer: new MeshLambertMaterial({ color: '#d9694a' }),
    }),
    [],
  );
  useEffect(
    () => () => {
      box.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
    [box, mats],
  );

  useFrame((_, rawDt) => {
    const karte = karteRef.current;
    const g = wurzel.current;
    if (!g) return;
    if (karte.boden === null && !karte.fehlt) {
      acc.current += Math.min(0.05, rawDt);
      if (acc.current >= 0.5) {
        acc.current = 0;
        versuche.current += 1;
        const r = parcoursLesen(gridRef.current);
        if (r === 'fehlt') karte.fehlt = true;
        else if (r !== null) karte.boden = r;
        else if (versuche.current >= 40) karte.fehlt = true;
      }
    }
    const boden = karte.boden;
    if (boden === null || karte.fehlt) {
      if (g.visible) g.visible = false;
      return;
    }
    g.visible = true;
    // Der Boden ist nur einmal bekannt: die ganze Gruppe wird auf seine Höhe gehoben.
    if (platziert.current !== boden) {
      platziert.current = boden;
      g.position.set(0, boden, 0);
    }
    const jetzt = Date.now();
    const h = hindernisse(0);
    h.sweepers.forEach((sw, i) => {
      const m = balken.current[i];
      if (m) m.rotation.y = -sweeperAngle(sw, jetzt);
    });
    const kl = h.pistons[0];
    if (kl && klopfer.current) klopfer.current.position.z = pistonZ(kl, jetzt);
  });

  const laenge = BAHN.x1 - BAHN.x0;
  const tiefe = BAHN.z1 - BAHN.z0;
  const sw = hindernisse(0).sweepers;
  const kl = hindernisse(0).pistons[0]!;
  return (
    <group ref={wurzel} visible={false}>
      {/* Bahn: flache Platte knapp über dem Boden */}
      <mesh geometry={box} material={mats.bahn} position={[BAHN.x0 + laenge / 2, 0.02, BAHN_MITTE_Z]} scale={[laenge, 0.04, tiefe]} />
      {/* Start: zwei Pfosten und ein Balken */}
      {[BAHN.z0 + 0.1, BAHN.z1 - 0.1].map((z, i) => (
        <mesh key={`sp${i}`} geometry={box} material={mats.tor} position={[START_X, 0.9, z]} scale={[0.2, 1.8, 0.2]} />
      ))}
      <mesh geometry={box} material={mats.tor} position={[START_X, 1.75, BAHN_MITTE_Z]} scale={[0.16, 0.2, tiefe - 0.2]} />
      {/* Ziel: blauer Bogen */}
      {[BAHN.z0 + 0.1, BAHN.z1 - 0.1].map((z, i) => (
        <mesh key={`zp${i}`} geometry={box} material={mats.ziel} position={[ZIEL_X, 1.1, z]} scale={[0.22, 2.2, 0.22]} />
      ))}
      <mesh geometry={box} material={mats.ziel} position={[ZIEL_X, 2.15, BAHN_MITTE_Z]} scale={[0.18, 0.24, tiefe - 0.2]} />
      {/* Drehbalken: Säule und Arm (der Arm dreht sich nach der Zeit) */}
      {sw.map((s, i) => (
        <group key={s.id} position={[s.x, 0, s.z]}>
          <mesh geometry={box} material={mats.holz} position={[0, 0.5, 0]} scale={[0.5, 1, 0.5]} />
          <mesh
            ref={(el) => {
              balken.current[i] = el;
            }}
            geometry={box}
            material={mats.arm}
            position={[0, s.height / 2, 0]}
            scale={[s.length, s.height, s.thickness]}
           
          />
        </group>
      ))}
      {/* Klopfer: ein Block, der quer über die Bahn fährt */}
      <mesh
        ref={klopfer}
        geometry={box}
        material={mats.klopfer}
        position={[kl.x, kl.half[1], kl.z0]}
        scale={[kl.half[0] * 2, kl.half[1] * 2, kl.half[2] * 2]}
       
      />
    </group>
  );
}

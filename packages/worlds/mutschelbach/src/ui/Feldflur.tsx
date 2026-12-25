import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Matrix4, MeshStandardMaterial, Object3D, SphereGeometry, Vector3, type Group } from 'three';
import { BEET_KANTE, FELDFLUR, beetPlatz, beeteAusCodes, feldHoehe, schildPlatz, type FeldBeet, type Nachbarfeld, type Parzelle } from '../feldflur';
import type { Welt } from '../welt';
import { netz, type Teil } from './netz';

/*
 * Die Feldflur: Pflöcke und Leinen um jede freie Parzelle (ein Netz), dazu auf der eigenen die Beete, Pflanzen und das
 * Schild. Die Pflanzen sind aus wenigen einfachen Formen.
 */

const HOLZ = '#8a5a30';
const ERDE = '#6b4a2f';
const ERDE_NASS = '#4f3524';
const GRUEN = '#4f9d4a';
const GRUEN_HELL = '#7cc06a';
/** Halber Rand zwischen Pflöcken und Parzellenkante. */
const RAND = 0.6;

function zaunGeo(welt: Welt, parzellen: readonly Parzelle[]): BufferGeometry {
  const teile: Teil[] = [];
  const dreh = new Object3D();
  const [hx, hz] = [FELDFLUR.breite / 2 - RAND, FELDFLUR.tiefe / 2 - RAND];
  for (const p of parzellen) {
    // Acht Punkte im Kreis herum; nach Norden bleibt in der Mitte ein Durchgang.
    const punkte = [[0, -hz], [hx, -hz], [hx, 0], [hx, hz], [0, hz], [-hx, hz], [-hx, 0], [-hx, -hz]].map(([dx, dz]) => {
      const [x, z] = [p.x + dx!, p.z + dz!];
      return new Vector3(x, feldHoehe(welt, x, z), z);
    });
    punkte.forEach((a, i) => {
      teile.push([new BoxGeometry(0.14, 0.6, 0.14), HOLZ, [a.x, a.y + 0.3, a.z]]);
      if (i === 0 || i === 7) return;
      const b = punkte[i + 1]!;
      const m = new Matrix4().lookAt(b, a, new Object3D().up);
      dreh.quaternion.setFromRotationMatrix(m);
      const r = dreh.rotation;
      teile.push([new BoxGeometry(0.06, 0.06, a.distanceTo(b)), '#c9a66b', [(a.x + b.x) / 2, (a.y + b.y) / 2 + 0.45, (a.z + b.z) / 2], [r.x, r.y, r.z]]);
    });
  }
  return netz(teile);
}

function beetTeile(nass: boolean): Teil[] {
  const k = BEET_KANTE;
  const teile: Teil[] = [[new BoxGeometry(k, 0.24, k), nass ? ERDE_NASS : ERDE, [0, 0.06, 0]]];
  for (const [x, z, w, d] of [[0, -k / 2, k + 0.16, 0.16], [0, k / 2, k + 0.16, 0.16], [-k / 2, 0, 0.16, k], [k / 2, 0, 0.16, k]] as const) {
    teile.push([new BoxGeometry(w, 0.32, d), HOLZ, [x, 0.1, z]]);
  }
  return teile;
}

/** Vier Pflanzen im Beet, je nach Stufe größer; ausgewachsen trägt jede eine Frucht. */
function pflanzenTeile(stufe: 1 | 2 | 3, farbe: string): Teil[] {
  const teile: Teil[] = [];
  for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]] as const) {
    if (stufe === 1) {
      teile.push([new ConeGeometry(0.12, 0.28, 5), GRUEN_HELL, [x, 0.32, z]]);
      continue;
    }
    const h = stufe === 2 ? 0.45 : 0.7;
    teile.push([new CylinderGeometry(0.04, 0.05, h, 5), GRUEN, [x, 0.18 + h / 2, z]]);
    teile.push([new ConeGeometry(stufe === 2 ? 0.24 : 0.32, h * 0.8, 6), GRUEN, [x, 0.18 + h * 0.65, z]]);
    if (stufe === 3) teile.push([new SphereGeometry(0.17, 8, 6), farbe, [x, 0.22 + h * 1.08, z]]);
  }
  return teile;
}

function schildTeile(): Teil[] {
  return [
    [new CylinderGeometry(0.07, 0.08, 1.2, 6), HOLZ, [-0.55, 0.6, 0]],
    [new CylinderGeometry(0.07, 0.08, 1.2, 6), HOLZ, [0.55, 0.6, 0]],
    [new BoxGeometry(1.5, 0.6, 0.1), '#c99a5b', [0, 1.15, 0]],
    [new SphereGeometry(0.16, 8, 6), '#f0b429', [0, 1.62, 0]],
  ];
}

const versetzt = (teile: Teil[], x: number, y: number, z: number): Teil[] => teile.map(([g, farbe, p, r, s]) => [g, farbe, [p[0] + x, p[1] + y, p[2] + z], r, s]);

/** Schild und alle eigenen Beete samt Pflanzen in einem Netz. */
function eigeneGeo(welt: Welt, eigene: Parzelle, beete: readonly FeldBeet[]): BufferGeometry {
  const [sx, sz] = schildPlatz(eigene);
  const teile = versetzt(schildTeile(), sx, feldHoehe(welt, sx, sz), sz);
  beete.forEach((beet, i) => {
    const [x, z] = beetPlatz(eigene, i);
    const y = feldHoehe(welt, x, z);
    teile.push(...versetzt(beetTeile(beet.stufe > 0 && beet.stand !== 'durstig'), x, y, z));
    if (beet.stufe > 0) teile.push(...versetzt(pflanzenTeile(beet.stufe as 1 | 2 | 3, beet.farbe ?? '#f0b429'), x, y, z));
  });
  return netz(teile);
}

/** Die Felder der anderen: Schild und Beete aller Nachbarn in einem einzigen Netz. */
function nachbarGeo(welt: Welt, nachbarn: readonly Nachbarfeld[]): BufferGeometry {
  const teile: Teil[] = [];
  for (const n of nachbarn) {
    const [sx, sz] = schildPlatz(n.parzelle);
    teile.push(...versetzt(schildTeile(), sx, feldHoehe(welt, sx, sz), sz));
    beeteAusCodes(n.codes).forEach((beet, i) => {
      const [x, z] = beetPlatz(n.parzelle, i);
      const y = feldHoehe(welt, x, z);
      teile.push(...versetzt(beetTeile(beet.stufe > 0), x, y, z));
      if (beet.stufe > 0) teile.push(...versetzt(pflanzenTeile(beet.stufe as 1 | 2 | 3, beet.farbe), x, y, z));
    });
  }
  return netz(teile);
}

/** Über dem Beet: Stern bei Reife, blauer Tropfen bei Durst. */
function BeetZeichen({ stand, x, y, z }: { stand: FeldBeet['stand']; x: number; y: number; z: number }) {
  const zeichen = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!zeichen.current) return;
    zeichen.current.position.y = y + 1.55 + Math.sin(clock.elapsedTime * 2.4) * 0.08;
    zeichen.current.rotation.y = clock.elapsedTime;
  });
  return (
    <group ref={zeichen} position={[x, y + 1.55, z]}>
      <mesh>
        <octahedronGeometry args={[0.18]} />
        <meshBasicMaterial color={stand === 'reif' ? '#ffd34d' : '#4fb4ff'} />
      </mesh>
    </group>
  );
}

/** `zaeune`: die Pflöcke aller Parzellen; in VR bleiben sie weg (Dreiecksgrenze der Stadt). */
export function Feldflur({ welt, parzellen, eigene, beete, nachbarn, zaeune }: { welt: Welt; parzellen: readonly Parzelle[]; eigene: Parzelle | null; beete: readonly FeldBeet[]; nachbarn: readonly Nachbarfeld[]; zaeune: boolean }) {
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  const zaun = useMemo(() => zaunGeo(welt, parzellen), [welt, parzellen]);
  // `beete` kommt je Zeichnung als neues Feld; neu gebaut wird nur, wenn sich sichtbar etwas ändert.
  const kennung = beete.map((b) => `${b.stufe}:${b.stand === 'durstig'}:${b.farbe}`).join();
  const eigen = useMemo(() => (eigene ? eigeneGeo(welt, eigene, beete) : null), [welt, eigene, kennung]);
  // In VR nur die ersten Nachbarn (Dreiecksgrenze).
  const sichtbar = zaeune ? nachbarn : nachbarn.slice(0, 6);
  const fremdKennung = sichtbar.map((n) => `${n.parzelle.nr}:${n.codes.join()}`).join(';');
  const fremd = useMemo(() => (sichtbar.length ? nachbarGeo(welt, sichtbar) : null), [welt, fremdKennung]);
  useEffect(() => () => fremd?.dispose(), [fremd]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => zaun.dispose(), [zaun]);
  useEffect(() => () => eigen?.dispose(), [eigen]);
  return (
    <>
      {zaeune && <mesh geometry={zaun} material={material} />}
      {fremd && <mesh geometry={fremd} material={material} />}
      {eigen && <mesh geometry={eigen} material={material} />}
      {eigene &&
        beete.map((beet, i) => {
          if (beet.stand !== 'reif' && beet.stand !== 'durstig') return null;
          const [x, z] = beetPlatz(eigene, i);
          return <BeetZeichen key={i} stand={beet.stand} x={x} y={feldHoehe(welt, x, z)} z={z} />;
        })}
    </>
  );
}

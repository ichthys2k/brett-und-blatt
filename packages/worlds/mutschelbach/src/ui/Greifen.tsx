import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D, SphereGeometry, TorusGeometry } from 'three';
import type { Horst } from '../greifen';

/*
 * Die Greife der Greifenreisen (#2409): eigenes Modell aus einfachen Formen, keine Fremddateien. Alle Horste, wartenden und
 * fliegenden Greife sind zusammen vier instanzierte Netze (Horst, Körper, linker und rechter Flügel). Fußpunkt im Ursprung,
 * Blick nach +z.
 */

export interface GreifLage {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Neigung (positiv: Schnabel hoch). */
  neigung: number;
  fliegt: boolean;
}

/** So hoch über den Füßen des Greifs sitzt die Figur. */
export const REITHOEHE = 0.95;
const PLATZ = 48;

type Teil = [BufferGeometry, string, readonly [number, number, number], (readonly [number, number, number])?, (readonly [number, number, number])?];

/** Fügt die Formen zu einem Netz mit Punktfarben zusammen. */
function netz(teile: readonly Teil[]): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const o = new Object3D();
  for (const [roh, farbe, p, r, s] of teile) {
    const g = roh.toNonIndexed();
    o.position.set(...p);
    o.rotation.set(...(r ?? [0, 0, 0]));
    o.scale.set(...(s ?? [1, 1, 1]));
    o.updateMatrix();
    g.applyMatrix4(o.matrix);
    const c = new Color(farbe);
    const punkte = g.getAttribute('position').array;
    pos.push(...punkte);
    nor.push(...g.getAttribute('normal').array);
    for (let i = 0; i < punkte.length; i += 3) col.push(c.r, c.g, c.b);
    g.dispose();
    roh.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  out.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return out;
}

const FELL = '#b98442';
const FEDER = '#f4ead4';
const DUNKEL = '#6d4a2a';
const SCHNABEL = '#f0b429';

function koerper(): BufferGeometry {
  return netz([
    // Löwenrumpf und Federbrust.
    [new SphereGeometry(0.5, 10, 8), FELL, [0, 0.8, -0.35], [0, 0, 0], [1, 0.9, 1.6]],
    [new SphereGeometry(0.46, 10, 8), FEDER, [0, 0.95, 0.45], [-0.3, 0, 0], [1, 1, 1.15]],
    // Adlerhals, Kopf, Schnabel, Augen, Ohrfedern.
    [new CylinderGeometry(0.2, 0.3, 0.6, 8), FEDER, [0, 1.3, 0.85], [0.6, 0, 0]],
    [new SphereGeometry(0.29, 10, 8), FEDER, [0, 1.56, 1.07]],
    [new ConeGeometry(0.14, 0.42, 6), SCHNABEL, [0, 1.52, 1.45], [1.75, 0, 0]],
    [new SphereGeometry(0.055, 6, 4), '#1f1a14', [0.22, 1.63, 1.22]],
    [new SphereGeometry(0.055, 6, 4), '#1f1a14', [-0.22, 1.63, 1.22]],
    [new ConeGeometry(0.08, 0.34, 5), DUNKEL, [0.16, 1.85, 0.94], [-0.7, 0, -0.25]],
    [new ConeGeometry(0.08, 0.34, 5), DUNKEL, [-0.16, 1.85, 0.94], [-0.7, 0, 0.25]],
    // Vorne Adlerklauen, hinten Pranken.
    ...([-0.3, 0.3].flatMap((x): Teil[] => [
      [new CylinderGeometry(0.09, 0.07, 0.62, 6), SCHNABEL, [x, 0.34, 0.55]],
      [new BoxGeometry(0.2, 0.08, 0.34), DUNKEL, [x, 0.05, 0.64]],
      [new CylinderGeometry(0.16, 0.1, 0.66, 6), FELL, [x, 0.4, -0.85], [0.15, 0, 0]],
      [new SphereGeometry(0.15, 8, 6), FELL, [x, 0.1, -0.86], [0, 0, 0], [1, 0.65, 1.3]],
    ])),
    // Schweif mit Quaste und eine Satteldecke.
    [new CylinderGeometry(0.05, 0.08, 1.1, 6), FELL, [0, 0.98, -1.5], [-1.25, 0, 0]],
    [new SphereGeometry(0.15, 8, 6), DUNKEL, [0, 1.15, -2.05], [0, 0, 0], [1, 1, 1.5]],
    [new BoxGeometry(0.72, 0.1, 0.62), '#b23a48', [0, 1.26, -0.15]],
  ]);
}

/** Ein Flügel nach +x, Drehpunkt an der Schulter; die linke Seite ist sein Spiegelbild. */
function fluegel(seite: 1 | -1): BufferGeometry {
  const feder = (i: number): Teil => [new BoxGeometry(0.46, 0.04, 1.05 - i * 0.14), i % 2 ? DUNKEL : FELL, [seite * (0.78 + i * 0.42), 0, -0.3 - i * 0.1], [0, seite * i * 0.09, 0]];
  return netz([
    [new BoxGeometry(1.5, 0.12, 0.34), FEDER, [seite * 0.75, 0.03, 0.16], [0, seite * 0.12, 0]],
    [new BoxGeometry(0.62, 0.06, 0.8), FEDER, [seite * 0.34, 0, -0.2]],
    ...[0, 1, 2, 3, 4].map(feder),
  ]);
}

function horst(): BufferGeometry {
  return netz([
    [new CylinderGeometry(1.55, 1.75, 0.1, 14), '#d9b25a', [0, 0.05, 0]],
    [new TorusGeometry(1.6, 0.17, 5, 16), DUNKEL, [0, 0.14, 0], [Math.PI / 2, 0, 0]],
    [new TorusGeometry(1.48, 0.09, 4, 12), '#8a6236', [0, 0.27, 0], [Math.PI / 2, 0, 0.4]],
    // Ein Pfahl mit Wimpel, damit man den Horst von weitem findet.
    [new CylinderGeometry(0.07, 0.09, 3.4, 6), DUNKEL, [1.6, 1.7, -1.1]],
    [new ConeGeometry(0.32, 1.1, 3), '#b23a48', [2.15, 3.1, -1.1], [0, 0, -Math.PI / 2], [1, 1, 0.15]],
    [new SphereGeometry(0.13, 8, 6), SCHNABEL, [1.6, 3.45, -1.1]],
  ]);
}

export function Greife({ horste, flieger }: { horste: readonly Horst[]; flieger: RefObject<Map<string, GreifLage>> }) {
  const geo = useMemo(() => ({ koerper: koerper(), links: fluegel(-1), rechts: fluegel(1), horst: horst() }), []);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide }), []);
  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose();
      material.dispose();
    },
    [geo, material],
  );
  const nester = useRef<InstancedMesh>(null);
  const rumpf = useRef<InstancedMesh>(null);
  const links = useRef<InstancedMesh>(null);
  const rechts = useRef<InstancedMesh>(null);
  const hilf = useMemo(() => ({ o: new Object3D(), m: new Matrix4(), fl: new Object3D() }), []);

  useEffect(() => {
    const mesh = nester.current;
    if (!mesh) return;
    horste.forEach((h, i) => {
      hilf.o.position.set(h.x, h.y, h.z);
      hilf.o.rotation.set(0, 0, 0);
      hilf.o.updateMatrix();
      mesh.setMatrixAt(i, hilf.o.matrix);
    });
    mesh.count = horste.length;
    mesh.instanceMatrix.needsUpdate = true;
  }, [horste, hilf]);

  useFrame(({ clock }) => {
    const [r, l, re] = [rumpf.current, links.current, rechts.current];
    if (!r || !l || !re) return;
    const t = clock.elapsedTime;
    let n = 0;
    const setze = (g: GreifLage, takt: number) => {
      if (n >= PLATZ) return;
      const { o, m, fl } = hilf;
      o.position.set(g.x, g.y, g.z);
      o.rotation.set(-g.neigung, g.yaw, 0, 'YXZ');
      o.updateMatrix();
      r.setMatrixAt(n, o.matrix);
      // Im Flug schlagen die Flügel, am Horst liegen sie angelegt.
      const schlag = g.fliegt ? Math.sin(t * 5 + takt) * 0.55 + 0.05 : -0.2;
      const falte = g.fliegt ? 0 : 1.3;
      for (const [mesh, seite] of [[l, -1], [re, 1]] as const) {
        fl.position.set(seite * 0.36, 1.15, 0.2);
        fl.rotation.set(0, seite * falte, seite * schlag, 'YXZ');
        fl.scale.setScalar(g.fliegt ? 1 : 0.7);
        fl.updateMatrix();
        mesh.setMatrixAt(n, m.multiplyMatrices(o.matrix, fl.matrix));
      }
      n += 1;
    };
    const flug = flieger.current ?? new Map<string, GreifLage>();
    horste.forEach((h, i) => {
      // Ist der Greif gerade unterwegs (oder landet er), steht hier keiner.
      for (const f of flug.values()) if (Math.hypot(f.x - h.x, f.z - h.z) < 6 && f.y - h.y < 8) return;
      // Er schaut zur Stadt.
      setze({ x: h.x, y: h.y + 0.1, z: h.z, yaw: Math.atan2(-h.x, -h.z), neigung: 0, fliegt: false }, i);
    });
    let i = 0;
    for (const f of flug.values()) setze(f, (i += 1.7));
    for (const mesh of [r, l, re]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh ref={nester} args={[geo.horst, material, 16]} frustumCulled={false} />
      <instancedMesh ref={rumpf} args={[geo.koerper, material, PLATZ]} frustumCulled={false} />
      <instancedMesh ref={links} args={[geo.links, material, PLATZ]} frustumCulled={false} />
      <instancedMesh ref={rechts} args={[geo.rechts, material, PLATZ]} frustumCulled={false} />
    </>
  );
}

/*
 * Zeichnet die Zeilenhäuser der neuen Stadt (`stadtNeu/hausNetz.ts`): je Rasterzelle ein Netz mit Eckfarben. Verdeckte
 * Häuser fallen wie bei den Kenney-Schichten über das Sichtsieb aus dem Index.
 */
import type { KenneySieve } from '@brett-und-blatt/kenney3d';
import { mitWetter } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Uint32BufferAttribute } from 'three';
import type { ZeilenHaus } from '../stadtNeu/haeuser';
import { hausNetz, type HausNetz } from '../stadtNeu/hausNetz';

/** Kantenlänge der Zellen in Metern: wenige Zeichenaufrufe, und außer Sicht fällt eine ganze Zelle weg. */
const ZELLE = 64;

interface Stueck {
  box: [number, number, number, number, number, number];
  von: number;
  anzahl: number;
}

function baue(haeuser: readonly ZeilenHaus[], stoff: MeshStandardMaterial): Group {
  const zellen = new Map<string, { netz: HausNetz; stuecke: Stueck[] }>();
  haeuser.forEach((h, nr) => {
    const key = `${Math.floor(h.cx / ZELLE)},${Math.floor(h.cz / ZELLE)}`;
    let z = zellen.get(key);
    if (!z) zellen.set(key, (z = { netz: { p: [], c: [] }, stuecke: [] }));
    const von = z.netz.c.length;
    hausNetz(h, nr, z.netz);
    const box: Stueck['box'] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = von * 3; i < z.netz.p.length; i += 1) {
      const a = i % 3;
      box[a] = Math.min(box[a]!, z.netz.p[i]!);
      box[a + 3] = Math.max(box[a + 3]!, z.netz.p[i]!);
    }
    z.stuecke.push({ box, von, anzahl: z.netz.c.length - von });
  });
  const gruppe = new Group();
  gruppe.name = 'stadt-haeuser';
  const farbe = new Color();
  for (const { netz, stuecke } of zellen.values()) {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(netz.p, 3));
    const farben = new Float32Array(netz.c.length * 3);
    netz.c.forEach((c, i) => farbe.setHex(c).toArray(farben, i * 3));
    geo.setAttribute('color', new Float32BufferAttribute(farben, 3));
    geo.computeVertexNormals();
    geo.setIndex(new Uint32BufferAttribute(Uint32Array.from(netz.c, (_, i) => i), 1));
    geo.computeBoundingSphere();
    geo.userData.stuecke = stuecke;
    const mesh = new Mesh(geo, stoff);
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    gruppe.add(mesh);
  }
  return gruppe;
}

export function StadtHaeuser({ haeuser, sieb }: { haeuser: readonly ZeilenHaus[]; sieb?: KenneySieve | undefined }) {
  // Beidseitig: So zählt beim Drehsinn der schmalen Vierecke nichts.
  const stoff = useMemo(() => mitWetter(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: DoubleSide, flatShading: true })), []);
  const gruppe = useMemo(() => baue(haeuser, stoff), [haeuser, stoff]);
  useEffect(() => () => gruppe.children.forEach((m) => (m as Mesh).geometry.dispose()), [gruppe]);
  useEffect(() => () => stoff.dispose(), [stoff]);
  const stand = useRef<{ gruppe: Group | null; version: number }>({ gruppe: null, version: -1 });
  useFrame(() => {
    if (!sieb || (stand.current.gruppe === gruppe && stand.current.version === sieb.version)) return;
    stand.current = { gruppe, version: sieb.version };
    for (const mesh of gruppe.children as Mesh[]) {
      const geo = mesh.geometry;
      const index = geo.getIndex()!;
      const array = index.array as Uint32Array;
      let n = 0;
      for (const s of geo.userData.stuecke as Stueck[]) {
        if (sieb.hidden(s.box)) continue;
        for (let i = 0; i < s.anzahl; i += 1) array[n + i] = s.von + i;
        n += s.anzahl;
      }
      geo.setDrawRange(0, n);
      index.needsUpdate = true;
      mesh.visible = n > 0;
    }
  });
  return <primitive object={gruppe} />;
}

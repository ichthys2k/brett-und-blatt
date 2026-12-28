/*
 * Zeichnet die losen Brocken über den Lagern (`../durchschimmern.ts`): je Rohstoff ein Zeichenaufruf, neu gefüllt erst, wenn
 * die Figur einige Meter gelaufen ist. Fern von jedem Lager kostet das nichts.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, MeshLambertMaterial, Object3D, OctahedronGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ZEICHEN, brockenUm, type BrockenForm } from '../durchschimmern';
import { freieAnlage, type Belegung } from '../grasnarbe';
import { WASSER_Y, type Relief } from '../relief';
import { seedNumber } from '../rng';
import { WELT_SEED } from '../spec';
import { bodenAt } from '../umland';

const SEED = seedNumber(WELT_SEED);
/** Höchstzahl je Rohstoff und so weit läuft die Figur, bis neu gefüllt wird (Meter). */
const PLAETZE = 700;
const SCHRITT = 5;

function teil(g: BufferGeometry, hex: string): BufferGeometry {
  const roh = g.index ? g.toNonIndexed() : g;
  const f = new Color(hex);
  roh.setAttribute('color', new Float32BufferAttribute(Array.from({ length: roh.getAttribute('position').count }, () => [f.r, f.g, f.b]).flat(), 3));
  roh.deleteAttribute('uv');
  return roh;
}

const ring = (k: number, r: number): [number, number] => [Math.cos(k * 2.4) * r, Math.sin(k * 2.4) * r];

/** Je Form ein kleines Häufchen, höchstens 80 Dreiecke. */
const FORMEN: Record<BrockenForm, () => BufferGeometry[]> = {
  // Lehm: flache Schollen.
  schollen: () => [[0, 0, 0.36, '#b8692c'], [0.42, 0.2, 0.23, '#c98042'], [-0.1, 0.44, 0.18, '#a85c26']].map(([x, z, r, f]) => teil(new CylinderGeometry((r as number) * 0.85, r as number, 0.09, 5).translate(x as number, 0.05, z as number), f as string)),
  // Flusssand: runde Kiesel.
  kiesel: () => [0, 1, 2, 3].map((k) => teil(new IcosahedronGeometry(0.11 + (k % 2) * 0.05, 0).scale(1, 0.65, 1).translate(ring(k, 0.09 * k)[0], 0.07, ring(k, 0.09 * k)[1]), k % 2 ? '#f3dfa0' : '#d9bd72')),
  // Kalkstein: kantige Quader.
  quader: () => [teil(new BoxGeometry(0.55, 0.38, 0.42).rotateY(0.4).rotateZ(0.18).translate(0, 0.14, 0), '#ece8da'), teil(new BoxGeometry(0.28, 0.24, 0.3).rotateY(-0.6).translate(0.36, 0.09, 0.18), '#d6d1c0')],
  // Ölschiefer: dünne, schräg stehende Platten.
  platten: () => [0, 1, 2].map((k) => teil(new BoxGeometry(0.5, 0.42, 0.06).rotateX(-0.6).translate((k - 1) * 0.08, 0.13, (k - 1) * 0.2), k % 2 ? '#3d3d4a' : '#5a5a6a')),
  // Bohnerz: Häufchen dunkler Bohnen.
  bohnen: () => [0, 1, 2, 3].map((k) => teil(new IcosahedronGeometry(0.13, 0).translate(ring(k, 0.08 * k)[0], k === 0 ? 0.2 : 0.09, ring(k, 0.08 * k)[1]), k % 2 ? '#5a2a20' : '#8c3a24')),
  // Kupfer: grüne Zacken.
  zacken: () => [0, 1, 2, 3].map((k) => teil(new ConeGeometry(0.11, 0.55 - k * 0.07, 4).translate(0, 0.24, 0).rotateZ(k ? 0.5 : 0).rotateY((k / 3) * Math.PI * 2), k % 2 ? '#2f9a80' : '#1f6f5c')),
  // Salz: helle Doppelspitzen.
  kristalle: () => [0, 1, 2].map((k) => teil(new OctahedronGeometry(0.2 - k * 0.04).scale(1, 1.4, 1).translate(ring(k, 0.17 * k)[0], 0.17 - k * 0.03, ring(k, 0.17 * k)[1]), k % 2 ? '#e6cdd8' : '#fbf4f6')),
};

export function Brocken({ relief, focusRef, belegt, weite }: { relief: Relief; focusRef: { current: { pos: readonly number[] } }; belegt: Belegung; weite: number }) {
  const gruppe = useRef<Group>(null);
  const material = useMemo(() => new MeshLambertMaterial({ vertexColors: true }), []);
  const netze = useRef(new Map<BrockenForm, InstancedMesh>());
  const zuletzt = useRef<{ x: number; z: number; stand: number; relief: Relief | null; weite: number }>({ x: 0, z: 0, stand: 0, relief: null, weite: 0 });

  useEffect(() => () => {
    for (const netz of netze.current.values()) {
      netz.removeFromParent();
      netz.geometry.dispose();
      netz.dispose();
    }
    netze.current.clear();
    zuletzt.current.relief = null;
    material.dispose();
  }, [material]);

  useFrame(() => {
    const g = gruppe.current;
    if (!g) return;
    const x = focusRef.current.pos[0] ?? 0;
    const z = focusRef.current.pos[2] ?? 0;
    // Gegrabenes räumt die Brocken weg.
    const stand = relief.abbau?.stand(Math.floor(x / 64), Math.floor(z / 64)) ?? 0;
    const alt = zuletzt.current;
    if (alt.relief === relief && alt.weite === weite && alt.stand === stand && Math.hypot(x - alt.x, z - alt.z) < SCHRITT) return;
    zuletzt.current = { x, z, stand, relief, weite };

    const zahl = new Map<BrockenForm, number>();
    const ort = new Object3D();
    for (const b of brockenUm(x, z, weite)) {
      if (relief.abbau?.stoff(b.x, b.z) || belegt.belegt(b.x, b.z) || !freieAnlage(b.x, b.z)) continue;
      const h = relief.y(b.x, b.z);
      if (h < WASSER_Y + 0.3 || bodenAt(SEED, b.x, b.z, h, relief.steigung(b.x, b.z)) === 'weg') continue;
      const { form } = ZEICHEN[b.stoff]!;
      let netz = netze.current.get(form);
      if (!netz) {
        netz = new InstancedMesh(mergeGeometries(FORMEN[form]())!, material, PLAETZE);
        netz.frustumCulled = false;
        netz.userData.keinSchattenwurf = true;
        netze.current.set(form, netz);
        g.add(netz);
      }
      const n = zahl.get(form) ?? 0;
      if (n >= PLAETZE) continue;
      ort.position.set(b.x, h, b.z);
      ort.rotation.y = b.drehung;
      ort.scale.setScalar(b.groesse);
      ort.updateMatrix();
      netz.setMatrixAt(n, ort.matrix);
      zahl.set(form, n + 1);
    }
    for (const [form, netz] of netze.current) {
      netz.count = zahl.get(form) ?? 0;
      netz.visible = netz.count > 0;
      netz.instanceMatrix.needsUpdate = true;
    }
  });

  return <group ref={gruppe} />;
}

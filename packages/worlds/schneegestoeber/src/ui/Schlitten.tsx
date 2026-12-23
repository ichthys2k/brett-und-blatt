import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { slopeAt, type MapSpec } from '../map';
import { headingOf } from '../schlitten';
import type { SledKind } from '../types';
import { MAX_TRACKS, TRACK_GAP, TRACK_SECONDS, type ClientStore } from './store';

/*
 * Schlitten und ihre Spur: je Bauart ein Netz aus Kästen mit Farben je Ecke, gezeichnet als Instanzen (zwei Aufrufe), die Spur im Schnee
 * als ein weiterer. Der Schneestaub nutzt den Vorrat der Puffs (`store.puffs`).
 */

/** Höhe der Sitzfläche über dem Schnee. */
export const SEAT_HEIGHT: Readonly<Record<SledKind, number>> = { rodel: 0.34, hoerner: 0.42 };

const WOOD = '#a8703f';
const DARK = '#6e4526';
const IRON = '#59636e';

/** Kasten: Mitte, Maße, Farbe und Neigung um die Querachse; +z ist vorn. */
type Bar = readonly [x: number, y: number, z: number, w: number, h: number, d: number, tint: string, rx?: number];

const sides = (list: readonly Bar[]): Bar[] => list.flatMap((b) => [b, [-b[0], ...b.slice(1)] as unknown as Bar]);

/** Rodel: zwei Kufen mit aufgebogener Spitze, Streben und rote Sitzlatten. */
const RODEL: readonly Bar[] = [
  ...sides([
    [0.24, 0.05, -0.05, 0.05, 0.06, 1, IRON],
    [0.24, 0.13, 0.52, 0.05, 0.06, 0.26, IRON, -0.7],
    [0.24, 0.27, 0.62, 0.05, 0.2, 0.06, WOOD],
    [0.22, 0.17, 0.28, 0.05, 0.24, 0.06, WOOD],
    [0.22, 0.17, -0.38, 0.05, 0.24, 0.06, WOOD],
  ]),
  [0, 0.36, 0.62, 0.54, 0.05, 0.05, WOOD],
  ...[-0.18, -0.06, 0.06, 0.18].map((x): Bar => [x, 0.31, -0.05, 0.09, 0.04, 0.95, '#c43d31']),
];

/** Hörnerschlitten: lang, vorn zwei hohe Hörner, hinten eine Lehne, zwei Sitzbretter. */
const HOERNER: readonly Bar[] = [
  ...sides([
    [0.34, 0.06, -0.1, 0.07, 0.08, 1.7, IRON],
    [0.34, 0.2, 0.86, 0.07, 0.08, 0.42, WOOD, -0.85],
    [0.34, 0.52, 1.02, 0.07, 0.42, 0.08, WOOD, 0.12],
    [0.34, 0.79, 0.94, 0.07, 0.08, 0.24, WOOD, 0.35],
    [0.31, 0.21, 0.5, 0.06, 0.3, 0.07, DARK],
    [0.31, 0.21, -0.1, 0.06, 0.3, 0.07, DARK],
    [0.31, 0.3, -0.8, 0.06, 0.5, 0.07, DARK],
  ]),
  [0, 0.56, -0.82, 0.72, 0.1, 0.05, WOOD],
  [0, 0.34, -0.12, 0.08, 0.05, 1.5, DARK],
  [0, 0.39, 0.42, 0.66, 0.05, 0.46, '#2f6fae'],
  [0, 0.39, -0.42, 0.66, 0.05, 0.52, '#2f6fae'],
];

function build(bars: readonly Bar[]): THREE.BufferGeometry {
  const [pos, nor, col]: [number[], number[], number[]] = [[], [], []];
  const [m, q, e, c] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Color()];
  for (const [x, y, z, w, h, d, tint, rx = 0] of bars) {
    const box = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    box.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, 0, 0)), new THREE.Vector3(1, 1, 1)));
    pos.push(...(box.attributes.position!.array as Float32Array));
    nor.push(...(box.attributes.normal!.array as Float32Array));
    c.set(tint);
    for (let i = 0; i < box.attributes.position!.count; i += 1) col.push(c.r, c.g, c.b);
    box.dispose();
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  return g;
}

/** Zwei schmale Streifen, so lang wie der Abstand der Marken. */
function trackGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const x of [-0.27, 0.27]) {
    const [l, r, b, f] = [x - 0.07, x + 0.07, -TRACK_GAP * 0.55, TRACK_GAP * 0.55];
    pos.push(l, 0, f, r, 0, f, r, 0, b, l, 0, f, r, 0, b, l, 0, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

const [side, normal, ahead] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const basis = new THREE.Matrix4();
const dummy = new THREE.Object3D();

/** Lage auf dem Hang: Die Fahrtrichtung bleibt von oben gesehen genau `yaw`, geneigt wird mit dem Gelände. */
export function lieOn(map: MapSpec, x: number, z: number, yaw: number, out: THREE.Quaternion): THREE.Quaternion {
  const g = slopeAt(map, x, z);
  const h = headingOf(yaw);
  normal.set(-g.gx, 1, -g.gz).normalize();
  ahead.set(h.x, g.gx * h.x + g.gz * h.z, h.z).normalize();
  return out.setFromRotationMatrix(basis.makeBasis(side.crossVectors(normal, ahead), normal, ahead));
}

const MAX_SLEDS = 24;

export function Schlitten({ store, map }: { store: ClientStore; map: MapSpec }) {
  const rodel = useRef<THREE.InstancedMesh>(null);
  const hoerner = useRef<THREE.InstancedMesh>(null);
  const tracks = useRef<THREE.InstancedMesh>(null);
  const shapes = useMemo(() => ({ rodel: build(RODEL), hoerner: build(HOERNER), track: trackGeometry() }), []);
  useEffect(() => () => Object.values(shapes).forEach((g) => g.dispose()), [shapes]);
  useFrame(() => {
    const count = { rodel: 0, hoerner: 0 };
    for (const s of store.sleds.values()) {
      const mesh = (s.kind === 'rodel' ? rodel : hoerner).current!;
      if (count[s.kind] >= MAX_SLEDS) continue;
      dummy.position.set(s.x, s.y + 0.02, s.z);
      lieOn(map, s.x, s.z, s.yaw, dummy.quaternion);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(count[s.kind]++, dummy.matrix);
    }
    let n = 0;
    for (const t of store.tracks) {
      if (n >= MAX_TRACKS) break;
      dummy.position.set(t.x, t.y + 0.05, t.z);
      lieOn(map, t.x, t.z, t.yaw, dummy.quaternion);
      // In den letzten Sekunden verweht die Spur.
      dummy.scale.set(Math.min(1, (TRACK_SECONDS - t.age) / 4), 1, 1.08);
      dummy.updateMatrix();
      tracks.current!.setMatrixAt(n++, dummy.matrix);
    }
    for (const [mesh, k] of [[rodel.current!, count.rodel], [hoerner.current!, count.hoerner], [tracks.current!, n]] as const) {
      mesh.count = k;
      mesh.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      <instancedMesh ref={rodel} args={[shapes.rodel, undefined, MAX_SLEDS]} frustumCulled={false}>
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <instancedMesh ref={hoerner} args={[shapes.hoerner, undefined, MAX_SLEDS]} frustumCulled={false}>
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <instancedMesh ref={tracks} args={[shapes.track, undefined, MAX_TRACKS]} frustumCulled={false}>
        <meshBasicMaterial color="#9db4c9" side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </instancedMesh>
    </>
  );
}

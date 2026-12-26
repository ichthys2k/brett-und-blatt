/*
 * Die Burg Lichtenstein im Kenney-Stil: jeder Kasten der Karte genau so, wie er die Sicht versperrt, je Aussehen zu einem
 * Netz zusammengefasst (wenige Zeichenaufrufe), dazu Fenster, Leitern, Winden und die Kenney-Teile aus `burg-decor`.
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import type { FzBox, FzMap, FzView } from '@brett-und-blatt/world-figurenzauber';
import { BURG_DECOR, VALLEY_Y } from '@brett-und-blatt/world-figurenzauber/burg-decor';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, EdgesGeometry, RepeatWrapping, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { center } from './logic';

type Muster = 'quader' | 'bretter' | 'pflaster' | 'ziegel' | 'fels';

/** Farben in der Art der Kenney-Palette. Was hier fehlt (`kiste`, `fass`, `dachkern`), zeichnet die Zierde oder niemand. */
const LOOKS: Record<string, { color: string; muster: Muster; kanten?: boolean }> = {
  mauer: { color: '#b9bfcc', muster: 'quader', kanten: true },
  turm: { color: '#cdd2dd', muster: 'quader' },
  palas: { color: '#eadfc6', muster: 'quader', kanten: true },
  kapelle: { color: '#f0d9b8', muster: 'quader', kanten: true },
  altar: { color: '#f4f1e8', muster: 'quader', kanten: true },
  dach: { color: '#d9745a', muster: 'ziegel' },
  holz: { color: '#c98f56', muster: 'bretter', kanten: true },
  hof: { color: '#cbb995', muster: 'pflaster' },
  fels: { color: '#a1958a', muster: 'quader' },
  grund: { color: '#8f8a7c', muster: 'pflaster' },
  rand: { color: '#8d8378', muster: 'fels', kanten: true },
  sockel: { color: '#80786f', muster: 'fels' },
};

function musterTexture(muster: Muster): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 128, 128);
  let s = 7;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const tile = (x: number, y: number, w: number, h: number) => {
    const v = Math.round(228 + next() * 27);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(70,60,60,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  };
  // Eine Kachel deckt 2 × 2 m.
  if (muster === 'quader') for (let row = 0; row < 4; row += 1) for (let i = -1; i < 3; i += 1) tile(i * 64 + (row % 2) * 32, row * 32, 64, 32);
  else if (muster === 'ziegel') for (let row = 0; row < 6; row += 1) for (let i = -1; i < 5; i += 1) tile(i * 32 + (row % 2) * 16, (row * 128) / 6, 32, 128 / 6);
  else if (muster === 'bretter') for (let i = 0; i < 5; i += 1) tile((i * 128) / 5, -2, 128 / 5, 132);
  else if (muster === 'pflaster') for (let row = 0; row < 3; row += 1) for (let i = -1; i < 4; i += 1) tile((i * 128) / 3 + (row % 2) * 21, (row * 128) / 3, 128 / 3, 128 / 3);
  else for (let i = 0; i < 26; i += 1) tile(next() * 128 - 12, next() * 128 - 12, 18 + next() * 30, 14 + next() * 22);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Kasten mit Muster aus den Weltkoordinaten: aneinanderstoßende Kästen laufen nahtlos weiter. */
function boxGeometry(b: FzBox): BufferGeometry {
  const geo = new BoxGeometry(b.w, b.h, b.d);
  geo.translate(...center(b));
  const pos = geo.getAttribute('position');
  const normal = geo.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const top = Math.abs(normal.getY(i)) > 0.5;
    const side = Math.abs(normal.getX(i)) > 0.5;
    uv[i * 2] = (top || !side ? pos.getX(i) : pos.getZ(i)) / 2;
    uv[i * 2 + 1] = (top ? pos.getZ(i) : pos.getY(i)) / 2;
  }
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  return geo;
}

/** Felssporn unter der Burg (nur Kulisse). */
const BASE: FzBox = { x: 0, y: VALLEY_Y, z: -5.5, w: 44, h: -5 - VALLEY_Y, d: 57, look: 'sockel' };

/** Fenster: flache dunkle Scheiben mit hellem Rahmen auf den Außenwänden. `[x, y, z, entlang x?]`. */
const WINDOWS: readonly (readonly [number, number, number, boolean])[] = [
  ...[-5.5, -3, 3, 5.5].map((x) => [x, 2.6, -15.99, true] as const),
  ...[-5.5, -3, 3, 5.5].map((x) => [x, 2.6, -29.41, true] as const),
  ...[-26, -19].map((z) => [-8.01, 2.8, z, false] as const),
  [8.01, 2.8, -26, false],
  [8.01, 2.8, -18.5, false],
  [15.51, 2.3, -5.5, false],
  [15.51, 2.3, -2, false],
  [12, 3.1, 1.01, true],
  ...[-12, -8, 8, 12].map((x) => [x, 2.6, 18.01, true] as const),
];

function windowGeometries(): { glass: BufferGeometry; frame: BufferGeometry } {
  const glass: BufferGeometry[] = [];
  const frame: BufferGeometry[] = [];
  for (const [x, y, z, alongX] of WINDOWS) {
    const pane = (w: number, h: number, t: number, dy = 0) => {
      const g = new BoxGeometry(alongX ? w : t, h, alongX ? t : w);
      g.translate(x, y + dy, z);
      return g;
    };
    frame.push(pane(0.95, 1.3, 0.03));
    glass.push(pane(0.7, 1.05, 0.06));
    frame.push(pane(0.7, 0.07, 0.08), pane(0.08, 1.05, 0.08));
  }
  return { glass: mergeGeometries(glass)!, frame: mergeGeometries(frame)! };
}

function ladderGeometry(map: FzMap): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new BoxGeometry(w, h, d);
    g.translate(x, y, z);
    parts.push(g);
  };
  for (const l of map.ladders ?? []) {
    const alongX = l.d <= l.w; // Sprossen quer zur Wandnormale.
    const n = l.n ?? [1, 0, 0];
    // Ganz an der Wand, damit sie nichts verdeckt.
    const x = l.x - n[0] * 0.14;
    const z = l.z - n[2] * 0.14;
    for (let y = l.y + 0.25; y < l.y + l.h - 0.1; y += 0.34) add(alongX ? 0.8 : 0.07, 0.06, alongX ? 0.07 : 0.8, x, y, z);
    for (const side of [-0.42, 0.42]) add(0.09, l.h - 0.1, 0.09, x + (alongX ? side : 0), l.y + (l.h - 0.1) / 2, z + (alongX ? 0 : side));
  }
  return mergeGeometries(parts)!;
}

function Winde({ pos, radius, held }: { pos: readonly [number, number, number]; radius: number; held: boolean }) {
  const glow = held ? '#59c36a' : '#d9a441';
  return (
    <group position={[pos[0], pos[1], pos[2]]}>
      <mesh position={[0, held ? 0.02 : 0.04, 0]}>
        <cylinderGeometry args={[radius, radius + 0.08, held ? 0.05 : 0.09, 20]} />
        <meshToonMaterial color={glow} />
      </mesh>
      {/* Winde neben der Platte: Pfosten und Trommel. */}
      {[-0.35, 0.35].map((x) => (
        <mesh key={x} position={[x, 0.45, -radius + 0.15]}>
          <boxGeometry args={[0.14, 0.9, 0.14]} />
          <meshToonMaterial color="#7a5130" />
        </mesh>
      ))}
      <mesh position={[0, 0.7, -radius + 0.15]} rotation={[held ? 1.2 : 0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.2, 0.2, 0.62, 8]} />
        <meshToonMaterial color="#c98f56" />
      </mesh>
    </group>
  );
}

/** Fallgatter bzw. Torgitter; liegt um seinen Mittelpunkt, die Bühne bewegt die Gruppe. */
export function Gatter({ box }: { box: FzBox }) {
  const geo = useMemo(() => {
    const parts: BufferGeometry[] = [];
    const add = (w: number, h: number, d: number, x: number, y: number) => {
      const g = new BoxGeometry(w, h, d);
      g.translate(x, y, 0);
      parts.push(g);
    };
    // Dicht genug, dass nichts hindurch zu sehen ist: Der Server hält das Tor für undurchsichtig.
    add(box.w, box.h, box.d * 0.4, 0, 0);
    for (let x = -box.w / 2 + 0.15; x <= box.w / 2 - 0.1; x += 0.45) add(0.16, box.h, box.d, x, 0);
    for (const y of [-box.h / 2 + 0.25, 0, box.h / 2 - 0.25]) add(box.w, 0.16, box.d + 0.02, 0, y);
    return mergeGeometries(parts)!;
  }, [box]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo}>
      <meshToonMaterial color="#8a5a34" />
    </mesh>
  );
}

export function BurgKarte({ map, view }: { map: FzMap; view: FzView }) {
  const meshes = useMemo(() => {
    const groups = new Map<string, FzBox[]>();
    for (const b of [...map.solids, BASE]) {
      if (!b.look || !LOOKS[b.look]) continue;
      // Vorburg und Vorplatz: derselbe Boden, als Wiese.
      const look = (b.look === 'hof' && b.z > 6) || (b.look === 'fels' && b.z > 24) ? 'wiese' : b.look;
      groups.set(look, [...(groups.get(look) ?? []), b]);
    }
    const textures = new Map<Muster, CanvasTexture>();
    const edges: BufferGeometry[] = [];
    const list = [...groups].map(([look, boxes]) => {
      const style = look === 'wiese' ? { color: '#93c47a', muster: 'fels' as const } : LOOKS[look]!;
      if (!textures.has(style.muster)) textures.set(style.muster, musterTexture(style.muster));
      const parts = boxes.map(boxGeometry);
      if ('kanten' in style && style.kanten) for (const g of parts) edges.push(new EdgesGeometry(g));
      const geometry = mergeGeometries(parts)!;
      for (const g of parts) g.dispose();
      return { look, geometry, color: style.color, texture: textures.get(style.muster)! };
    });
    const lines = mergeGeometries(edges)!;
    for (const g of edges) g.dispose();
    return { list, lines, textures: [...textures.values()], windows: windowGeometries(), ladders: ladderGeometry(map) };
  }, [map]);
  useEffect(
    () => () => {
      for (const m of meshes.list) m.geometry.dispose();
      for (const t of meshes.textures) t.dispose();
      meshes.lines.dispose();
      meshes.windows.glass.dispose();
      meshes.windows.frame.dispose();
      meshes.ladders.dispose();
    },
    [meshes],
  );
  return (
    <>
      {meshes.list.map((m) => (
        <mesh key={m.look} geometry={m.geometry}>
          <meshToonMaterial color={m.color} map={m.texture} />
        </mesh>
      ))}
      <lineSegments geometry={meshes.lines}>
        <lineBasicMaterial color="#5a5266" transparent opacity={0.45} />
      </lineSegments>
      <mesh geometry={meshes.windows.frame}>
        <meshToonMaterial color="#f7f2e6" />
      </mesh>
      <mesh geometry={meshes.windows.glass}>
        <meshToonMaterial color="#4f78a8" />
      </mesh>
      <mesh geometry={meshes.ladders}>
        <meshToonMaterial color="#9a6232" />
      </mesh>
      {(map.winches ?? []).map((w) => (
        <Winde key={w.id} pos={w.pos} radius={w.radius} held={view.winches.some((v) => v.id === w.id && v.held)} />
      ))}
      <mesh position={[0, VALLEY_Y, -20]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[600, 600]} />
        <meshToonMaterial color="#86b46c" />
      </mesh>
      <KenneyMerged placements={BURG_DECOR} cellSize={64} />
    </>
  );
}

/*
 * Gemeinsame Teile der Kartenbilder: Kästen mit Muster (je Aussehen ein Netz), Leitern, Winden und Gatter. Was die Sicht
 * versperrt, ist genau so zu zeichnen wie im Datenmodul.
 */
import type { FzBox, FzMap } from '../map';
import type { FzView } from '../types';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, EdgesGeometry, MeshToonMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { mitKalkmauer } from '@brett-und-blatt/kenney3d';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Muster = 'quader' | 'bretter' | 'pflaster' | 'ziegel' | 'fels';
export interface Look {
  color: string;
  muster: Muster;
  kanten?: boolean;
  /** Verwittertes Kalksteinmauerwerk statt Muster und Farbe. */
  kalk?: boolean;
}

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
  geo.translate(b.x, b.y + b.h / 2, b.z);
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
  // `mergeGeometries` verträgt keine leere Liste (Kästen ohne Leitern).
  return parts.length ? mergeGeometries(parts)! : new BufferGeometry();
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

/**
 * Alle Kästen mit bekanntem Aussehen (je Aussehen ein Netz, `lookOf` darf umfärben), Kanten, Leitern und Winden.
 */
const mauerStoff = mitKalkmauer(new MeshToonMaterial());

export function Kaesten({ map, view, boxes, looks, lookOf = (b) => b.look }: { map: FzMap; view: Pick<FzView, 'winches'>; boxes: readonly FzBox[]; looks: Record<string, Look>; lookOf?: (b: FzBox) => string | undefined }) {
  const meshes = useMemo(() => {
    const groups = new Map<string, FzBox[]>();
    for (const b of boxes) {
      const look = lookOf(b);
      if (!look || !looks[look]) continue;
      groups.set(look, [...(groups.get(look) ?? []), b]);
    }
    const textures = new Map<Muster, CanvasTexture>();
    const edges: BufferGeometry[] = [];
    const list = [...groups].map(([look, group]) => {
      const style = looks[look]!;
      if (!textures.has(style.muster)) textures.set(style.muster, musterTexture(style.muster));
      const parts = group.map(boxGeometry);
      if (style.kanten) for (const g of parts) edges.push(new EdgesGeometry(g));
      const geometry = mergeGeometries(parts)!;
      for (const g of parts) g.dispose();
      return { look, geometry, color: style.color, texture: textures.get(style.muster)!, kalk: style.kalk };
    });
    const lines = edges.length ? mergeGeometries(edges)! : new BufferGeometry();
    for (const g of edges) g.dispose();
    return { list, lines, textures: [...textures.values()], ladders: ladderGeometry(map) };
    // `boxes`, `looks` und `lookOf` gehören fest zur Karte.
  }, [map]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      for (const m of meshes.list) m.geometry.dispose();
      for (const t of meshes.textures) t.dispose();
      meshes.lines.dispose();
      meshes.ladders.dispose();
    },
    [meshes],
  );
  return (
    <>
      {meshes.list.map((m) => (
        <mesh key={m.look} geometry={m.geometry}>
          {m.kalk ? <primitive object={mauerStoff} attach="material" /> : <meshToonMaterial color={m.color} map={m.texture} />}
        </mesh>
      ))}
      <lineSegments geometry={meshes.lines}>
        <lineBasicMaterial color="#5a5266" transparent opacity={0.45} />
      </lineSegments>
      <mesh geometry={meshes.ladders}>
        <meshToonMaterial color="#9a6232" />
      </mesh>
      {(map.winches ?? []).map((w) => (
        <Winde key={w.id} pos={w.pos} radius={w.radius} held={view.winches.some((v) => v.id === w.id && v.held)} />
      ))}
    </>
  );
}

/** Trittplatten an den Türen: grün, solange die Tür offen ist. */
export function Platten({ map, view }: { map: FzMap; view: Pick<FzView, 'doors'> }) {
  return (
    <>
      {(map.doors ?? []).flatMap((d) =>
        [d.plate, d.back].map((plate, i) =>
          plate ? (
            <mesh key={`${d.id}${i}`} position={[plate.pos[0], plate.pos[1] + 0.03, plate.pos[2]]}>
              <cylinderGeometry args={[plate.radius, plate.radius, view.doors.includes(d.id) ? 0.03 : 0.07, 24]} />
              <meshToonMaterial color={view.doors.includes(d.id) ? '#59c36a' : d.holdMs ? '#d9a441' : '#b0762f'} />
            </mesh>
          ) : null,
        ),
      )}
    </>
  );
}

/** Lose Dielen: verraten den Geheimweg nur dem, der genau hinsieht. */
export function Dielen({ map }: { map: FzMap }) {
  return (
    <>
      {(map.secrets ?? []).flatMap((s) =>
        [s.a, s.b].map((p, i) => (
          <group key={`${s.id}${i}`} position={[p[0], p[1] + 0.02, p[2]]}>
            {[-0.24, 0, 0.24].map((x, n) => (
              <mesh key={x} position={[x, 0, 0]} rotation-y={(n - 1) * 0.12}>
                <boxGeometry args={[0.18, 0.02, 0.9]} />
                <meshToonMaterial color="#8a6a45" />
              </mesh>
            ))}
          </group>
        )),
      )}
    </>
  );
}

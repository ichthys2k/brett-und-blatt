import { CHUNK_SIZE, biomeAt, getVoxelBlockDef, hashVoxelSeed, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, Points, PointsMaterial } from 'three';
import {
  WETTER_MAX_TEILCHEN,
  gelandet,
  teilchenAnzahl,
  teilchenPose,
  wetterZustand,
  type WetterBiom,
  type WetterGeraet,
  type WetterSync,
  type WetterZustand,
} from '../wetter';

/*
 * Zeichnet das Wetter (3.H, #1849): EINE Partikelwolke um die Kamera, ein `Points`-Objekt, ein Zeichenaufruf. Die Logik
 * (welches Wetter, wo jedes Teilchen ist) steckt in `wetter.ts`; hier entstehen nur Puffer, Oberflächenkarte und Zustand.
 * Teilchen enden an der Oberfläche ihrer Spalte (Höhenkarte, keine Kollision je Teilchen).
 */

/** Zustand fürs Licht und den Nebel, den die Bühne jeden Takt liest. */
export interface WetterAnzeige {
  zustand: WetterZustand;
}

function ruhig(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Oberste feste oder flüssige Schicht einer Spalte, plus 1; 0 ohne Boden. */
export function spaltenOberflaeche(grid: VoxelWorldGrid, wx: number, wz: number): number {
  if (!grid.isInsideWorld(wx, 2, wz)) return 0;
  for (let y = (grid.bounds.maxCy + 1) * CHUNK_SIZE - 1; y >= 1; y -= 1) {
    const def = getVoxelBlockDef(grid.getBlock(wx, y, wz));
    if (def.solid || def.liquid) return y + 1;
  }
  return 0;
}

export function WorldWetter({
  gridRef,
  sync,
  anzeigeRef,
  geraet,
  jahreszeiten = false,
}: {
  gridRef: RefObject<VoxelWorldGrid>;
  sync: WetterSync;
  anzeigeRef: RefObject<WetterAnzeige>;
  geraet?: WetterGeraet;
  /** Wetter nach Jahreszeit gewichten (aus der Wetteruhr, bei allen im Raum gleich). */
  jahreszeiten?: boolean;
}) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const calm = useMemo(() => ruhig(), []);
  const { geometry, material, points, positions } = useMemo(() => {
    const max = WETTER_MAX_TEILCHEN.desktop;
    const positions = new Float32Array(max * 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    const material = new PointsMaterial({ size: 0.07, sizeAttenuation: true, transparent: true, opacity: 0.7, depthWrite: false, color: '#cfe3f5' });
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 6;
    points.visible = false;
    return { geometry, material, points, positions };
  }, []);
  const haeute = useRef(new Map<number, number>());
  const haeuteAt = useRef(0);
  const biomeAtMs = useRef(-1e9);
  const biom = useRef<WetterBiom>('wiese');

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useFrame(() => {
    const grid = gridRef.current;
    const now = Date.now();
    const cam = camera.position;
    // Biom am Standort (nur wo Version 2 Biome gebaut hat); ein paar Mal je Sekunde reicht.
    if (now - biomeAtMs.current > 800) {
      biomeAtMs.current = now;
      biom.current = grid.gen >= 2 ? biomeAt(Math.floor(cam.x), Math.floor(cam.z), hashVoxelSeed(grid.seed)) : 'wiese';
    }
    const z = wetterZustand(grid.seed, sync.uhr(now), biom.current, jahreszeiten);
    anzeigeRef.current.zustand = z;
    const device: WetterGeraet = geraet ?? (gl.xr.isPresenting ? 'quest' : typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 'handy' : 'desktop');
    const n = Math.min(WETTER_MAX_TEILCHEN[device], teilchenAnzahl(device, z.staerke, calm));
    if (n <= 0) {
      points.visible = false;
      return;
    }
    if (now - haeuteAt.current > 1500) {
      haeuteAt.current = now;
      haeute.current.clear();
    }
    const schnee = z.schnee;
    material.size = schnee ? 0.11 : 0.06;
    material.color.set(schnee ? '#ffffff' : '#b9d4ee');
    material.opacity = calm ? 0.45 : schnee ? 0.85 : 0.6;
    const t = now / 1000;
    const pose = { x: 0, y: 0, z: 0 };
    const camPos = { x: cam.x, y: cam.y, z: cam.z };
    const speedScale = calm ? 0.3 : 1;
    for (let i = 0; i < n; i += 1) {
      teilchenPose(i, t * speedScale, camPos, schnee, pose);
      const col = (Math.floor(pose.x) + 4096) * 8192 + (Math.floor(pose.z) + 4096);
      let top = haeute.current.get(col);
      if (top === undefined) {
        top = spaltenOberflaeche(grid, Math.floor(pose.x), Math.floor(pose.z));
        haeute.current.set(col, top);
      }
      const ground = gelandet(pose.y, top);
      positions[i * 3] = pose.x;
      positions[i * 3 + 1] = ground ? -10_000 : pose.y;
      positions[i * 3 + 2] = pose.z;
    }
    geometry.setDrawRange(0, n);
    (geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    points.visible = true;
  });

  return <primitive object={points} />;
}

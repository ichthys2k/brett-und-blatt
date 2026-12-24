import { CHUNK_SIZE, biomeAt, getVoxelBlockDef, hashVoxelSeed, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, CanvasTexture, LineBasicMaterial, LineSegments, Points, PointsMaterial } from 'three';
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

/** Weiche runde Schneeflocke statt eines eckigen Punkts. */
function flockenBild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const v = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  v.addColorStop(0, 'rgba(255,255,255,1)');
  v.addColorStop(0.55, 'rgba(255,255,255,.9)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 32, 32);
  return new CanvasTexture(c);
}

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
    const material = new PointsMaterial({ map: flockenBild(), size: 0.14, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false, color: '#ffffff' });
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 6;
    points.visible = false;
    return { geometry, material, points, positions };
  }, []);
  // Regen: schräge Striche und, wo ein Tropfen gerade aufschlägt, ein kurzer Spritzer (ein zweiter Zeichenaufruf statt der Punkte).
  const striche = useMemo(() => {
    const orte = new Float32Array(WETTER_MAX_TEILCHEN.desktop * 6);
    const geometrie = new BufferGeometry();
    geometrie.setAttribute('position', new BufferAttribute(orte, 3));
    const material = new LineBasicMaterial({ color: '#d6e8ff', transparent: true, opacity: 0.55, depthWrite: false });
    const linien = new LineSegments(geometrie, material);
    linien.frustumCulled = false;
    linien.renderOrder = 6;
    linien.visible = false;
    return { orte, geometrie, material, linien };
  }, []);
  useEffect(() => () => {
    striche.geometrie.dispose();
    striche.material.dispose();
  }, [striche]);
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
      striche.linien.visible = false;
      return;
    }
    if (now - haeuteAt.current > 1500) {
      haeuteAt.current = now;
      haeute.current.clear();
    }
    const schnee = z.schnee;
        material.opacity = calm ? 0.45 : 0.85;
    striche.material.opacity = calm ? 0.35 : 0.55;
    let ende = 0;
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
      if (schnee) {
        positions[i * 3] = pose.x;
        positions[i * 3 + 1] = ground ? -10_000 : pose.y;
        positions[i * 3 + 2] = pose.z;
        continue;
      }
      if (!ground) striche.orte.set([pose.x, pose.y, pose.z, pose.x + 0.07, pose.y + 0.55, pose.z + 0.02], ende);
      else if (top - pose.y < 0.7) striche.orte.set([pose.x - 0.09, top + 0.02, pose.z, pose.x + 0.09, top + 0.09, pose.z], ende);
      else continue;
      ende += 6;
    }
    if (schnee) {
      geometry.setDrawRange(0, n);
      (geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    } else {
      striche.geometrie.setDrawRange(0, ende / 3);
      (striche.geometrie.getAttribute('position') as BufferAttribute).needsUpdate = true;
    }
    points.visible = schnee;
    striche.linien.visible = !schnee;
  });

  return (
    <>
      <primitive object={points} />
      <primitive object={striche.linien} />
    </>
  );
}

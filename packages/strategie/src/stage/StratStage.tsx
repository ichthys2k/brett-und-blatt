import { useWorldIntentGuard } from '@brett-und-blatt/ui';
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import { hasKenneyModel, placementBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Group, Vector2, type Mesh, type Object3D, type PerspectiveCamera } from 'three';

import { ActorLayer } from './actors';
import { cameraPosition, clampView, easeStep, fovFor, groundFrame, groundPoint, projectPoint, zoomView, type CameraLimits, type Viewport } from './camera';
import { DECAL, DecalLayer } from './decals';
import { EffectLayer } from './effects';
import { GroundMesh } from './ground';
import { MarkLayer } from './marks';
import { THEMES, createShared, dressScenery } from './material';
import { PuffLayer } from './particles';
import { pickActor, type PickTarget } from './picking';
import { BarLayer, IconLayer, TextLayer } from './sprites';
import type { CameraView, StageApi, StageFx, StratStageProps } from './types';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import { GrafikRegler } from '@brett-und-blatt/welt3d/grafik';

const reducedMotion = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Runde Schatten unter fester Landschaft (nur Teile, die über den Boden ragen). */
export function sceneryShadows(list: readonly KenneyPlacement[]): { x: number; z: number; rx: number; rz: number }[] {
  const out: { x: number; z: number; rx: number; rz: number }[] = [];
  for (const p of list) {
    if (!hasKenneyModel(p)) continue;
    const b = placementBox(p);
    const h = b.max[1] - Math.max(0, b.min[1]);
    if (h < 0.35 || b.min[1] > 0.6) continue;
    const w = b.max[0] - b.min[0];
    const d = b.max[2] - b.min[2];
    if (w > 9 || d > 9) continue;
    const lift = Math.min(0.7, h * 0.12);
    out.push({ x: (b.min[0] + b.max[0]) / 2 - lift, z: (b.min[2] + b.max[2]) / 2 - lift, rx: w * 0.62 + 0.15, rz: d * 0.62 + 0.15 });
  }
  return out;
}

/** Alles, was die Bühne je Bild anfasst – ohne React. */
class StageEngine {
  readonly root = new Group();
  readonly view: Vector2 = new Vector2(1, 1);
  readonly shared;
  readonly ground: GroundMesh;
  readonly decals: DecalLayer;
  /** Feste Schatten der Landschaft: einmal hochgeladen. */
  readonly still: DecalLayer;
  readonly actors: ActorLayer;
  readonly bars: BarLayer;
  readonly icons: IconLayer;
  readonly texts: TextLayer;
  readonly puffs: PuffLayer;
  readonly effects: EffectLayer;
  readonly marks: MarkLayer;
  readonly limits: CameraLimits;
  /** Gezeigte Kamera und ihr Ziel. */
  shown: CameraView;
  goal: CameraView;
  rate = 12;
  port: Viewport = { width: 1, height: 1 };

  constructor(readonly props: Pick<StratStageProps, 'size' | 'cell' | 'theme' | 'kinds' | 'floor' | 'water' | 'start' | 'minDist' | 'maxDist' | 'scenery' | 'glows'>) {
    const { size, cell, theme } = props;
    const reduced = reducedMotion();
    this.shared = createShared(size, cell, theme, reduced);
    this.ground = new GroundMesh(size, cell, theme, this.shared, props.floor, props.water);
    this.still = new DecalLayer(this.shared);
    this.decals = new DecalLayer(this.shared);
    this.root.add(this.ground.group, this.still.pool.mesh, this.decals.pool.mesh);
    this.actors = new ActorLayer(this.root, props.kinds, this.shared, reduced);
    this.bars = new BarLayer(this.view);
    this.icons = new IconLayer(this.view);
    this.texts = new TextLayer(this.view);
    this.puffs = new PuffLayer();
    this.root.add(this.puffs.pool.mesh, this.bars.pool.mesh, this.icons.pool.mesh, this.texts.pool.mesh);
    this.effects = new EffectLayer(this.puffs, reduced);
    this.marks = new MarkLayer(this.root, this.shared, reduced);
    this.limits = { half: (size * cell) / 2, minDist: props.minDist ?? 12, maxDist: props.maxDist ?? 46 };
    this.shown = clampView(props.start, this.limits);
    this.goal = { ...this.shown };
    this.still.pool.begin();
    for (const g of props.glows ?? []) this.still.add(DECAL.shadowRound, g.x, g.z, g.r, g.r, 0, g.color, g.alpha ?? 0.5);
    for (const s of sceneryShadows(props.scenery)) this.still.add(DECAL.shadowRound, s.x, s.z, s.rx, s.rz, 0, '#0d1024', 0.4);
    this.still.pool.end();
  }

  moveCamera(dt: number): void {
    const k = easeStep(this.rate, dt);
    const { shown, goal } = this;
    shown.x += (goal.x - shown.x) * k;
    shown.z += (goal.z - shown.z) * k;
    shown.dist += (goal.dist - shown.dist) * k;
  }

  place(camera: PerspectiveCamera): void {
    const [x, y, z] = cameraPosition(this.shown);
    camera.position.set(x, y, z);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.shown.x, 0, this.shown.z);
    const fov = fovFor(this.port);
    const aspect = this.port.width / Math.max(1, this.port.height);
    if (camera.fov !== fov || camera.aspect !== aspect) {
      camera.fov = fov;
      camera.aspect = aspect;
      camera.near = 1;
      camera.far = 260;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  dispose(): void {
    this.ground.dispose();
    this.still.dispose();
    this.decals.dispose();
    this.actors.dispose();
    this.bars.dispose();
    this.icons.dispose();
    this.texts.dispose();
    this.puffs.dispose();
    this.marks.dispose();
    this.shared.uNoise.value.dispose();
  }
}

function StageScene({ latest }: { latest: { current: StratStageProps } }) {
  const { size, cell, theme, kinds, floor, water, scenery, minDist, maxDist, glows } = latest.current;
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const landscape = useRef<Group>(null);
  const undressed = useRef(true);

  const engine = useMemo(
    () => new StageEngine({ ...latest.current }),
    // Neu gebaut wird nur bei anderer Karte, Landschaft oder Artenliste.
    [size, cell, theme, kinds, floor, water, scenery, minDist, maxDist, glows],
  );
  useEffect(() => {
    undressed.current = true;
    return () => engine.dispose();
  }, [engine]);

  useLayoutEffect(() => {
    engine.port = { width: Math.max(1, width), height: Math.max(1, height) };
    engine.view.set(engine.port.width, engine.port.height);
    engine.place(camera);
  }, [engine, camera, width, height]);

  useLayoutEffect(() => {
    const e = engine;
    const release = () => {
      const f = latest.current.follow;
      if (f) f.current = null;
    };
    const targets = function* (accept?: (id: number) => boolean): Generator<PickTarget> {
      for (const v of latest.current.book.list) {
        const k = kinds[v.kind];
        if (!k || (accept && !accept(v.id))) continue;
        yield { id: v.id, x: v.x, z: v.z, radius: k.radius, height: k.height };
      }
    };
    const api: StageApi = {
      toScreen: (x, y, z) => {
        const p = projectPoint(e.shown, e.port, x, y, z);
        return p ? { x: p.x, y: p.y } : null;
      },
      groundAt: (px, py) => groundPoint(e.shown, e.port, px, py),
      actorAt: (px, py, accept, slack = 0) => pickActor(e.shown, e.port, px, py, targets(accept), slack),
      camera: () => ({ ...e.shown }),
      focus: (x, z, opts) => {
        release();
        e.goal = clampView({ x, z, dist: opts?.dist ?? e.goal.dist }, e.limits);
        e.rate = 7;
        if (!opts?.glide) e.shown = { ...e.goal };
      },
      pan: (dx, dz) => {
        release();
        // Ziel und Anzeige zugleich: Der Boden klebt beim Ziehen am Finger.
        const next = clampView({ ...e.goal, x: e.goal.x + dx, z: e.goal.z + dz }, e.limits);
        const shown = clampView({ ...e.shown, x: e.shown.x + dx, z: e.shown.z + dz }, e.limits);
        e.goal = next;
        e.shown = shown;
      },
      zoom: (factor, px, py) => {
        const held = latest.current.follow?.current != null;
        const anchor = !held && px !== undefined && py !== undefined ? groundPoint(e.goal, e.port, px, py) : null;
        e.goal = zoomView(e.goal, factor, e.limits, anchor);
        e.rate = 14;
      },
      frame: () => groundFrame(e.shown, e.port),
      fx: (effect: StageFx) => e.effects.add(effect),
      size: () => ({ ...e.port }),
    };
    const { apiRef } = latest.current;
    apiRef.current = api;
    return () => {
      if (apiRef.current === api) apiRef.current = null;
    };
  }, [engine, kinds, latest]);

  useFrame((_, delta) => {
    const p = latest.current;
    const e = engine;
    const dt = Math.min(0.1, delta);
    const now = performance.now();
    p.book.advance(dt);
    const followed = p.follow?.current;
    const target = followed != null ? p.book.byId.get(followed) : undefined;
    if (target) {
      e.goal = clampView({ x: target.x, z: target.z, dist: e.goal.dist }, e.limits);
      e.rate = 9;
    }
    e.moveCamera(dt);
    e.place(camera);
    p.onTick?.(dt, now);

    e.shared.uTime.value = (now / 1000) % 3600;
    e.ground.update(p.ground, dt);
    // Balken schrumpfen beim Herauszoomen nur wenig, damit sie lesbar bleiben.
    const barScale = Math.max(0.72, Math.min(1.25, 25 / e.shown.dist)) * (e.port.height < 500 ? 0.92 : 1.08);
    e.decals.pool.begin();
    e.actors.begin();
    e.bars.pool.begin();
    e.icons.pool.begin();
    e.texts.pool.begin();
    e.actors.draw(p.book, p.live, e.decals, e.bars, e.puffs, dt, now, barScale);
    e.marks.aims(p.live.aims, e.decals);
    e.marks.marks(p.live.marks, e.decals, e.actors, e.icons, e.texts, now);
    e.effects.update(dt, e.actors, e.decals, e.texts);
    e.actors.end();
    e.decals.pool.end();
    e.bars.pool.end();
    e.icons.pool.end();
    e.texts.pool.end();
    e.puffs.update(dt);

    if (undressed.current && landscape.current) {
      landscape.current.traverse((o: Object3D) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh || Array.isArray(mesh.material)) return;
        dressScenery(mesh.material, e.shared);
        undressed.current = false;
      });
    }
  });

  return (
    <>
      <primitive object={engine.root} />
      <group ref={landscape}>{scenery.length > 0 && <KenneyMerged placements={scenery} cellSize={32} />}</group>
    </>
  );
}

/**
 * Gemeinsame Bühne von Farbenland und Schneeball-Arena. Liest jedes Bild aus `book`, `ground` und `live`; React rendert
 * nur bei anderer Karte neu. Die Bühne schreibt `book` selbst fort (`advance`), das Spiel ruft nur `apply`.
 */
export function StratStage(props: StratStageProps) {
  useWorldIntentGuard();
  const latest = useRef(props);
  latest.current = props;
  const sky = THEMES[props.theme].sky;
  return (
    <Canvas flat dpr={[1, 1.75]} camera={{ fov: 38, near: 1, far: 260, position: [0, 20, 16] }} gl={{ antialias: true, powerPreference: 'high-performance' }} style={{ touchAction: 'none' }}>
      <GrafikRegler />
      <Leuchten />
      <color attach="background" args={[sky]} />
      {/* Nur für die Kenney-Landschaft; Figuren, Gebäude und Boden rechnen ihr Licht selbst (gleiche Sonne). */}
      <hemisphereLight args={['#f4f6ff', '#8f8a99', 1.7]} />
      <directionalLight position={[4.2, 7.8, 4.6]} intensity={2.1} color="#fff4e0" />
      <StageScene latest={latest} />
      {props.children}
    </Canvas>
  );
}

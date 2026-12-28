/*
 * Bühne der Abbau-Probe: rechnet 20 Takte je Sekunde, liest Finger und Maus und meldet jede Sekunde die Messwerte.
 * Ein Finger gräbt, malt oder dreht je nach Werkzeug, zwei Finger drehen und zoomen immer.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3, type PerspectiveCamera } from 'three';
import { clearArea, createExcavator, paint, stepExcavator } from './excavator';
import { SecondMeter, type Second } from './measure';
import { DigScene, heightAt, toCell, toWorld } from './scene';
import { SIZE, TICKS_PER_SECOND, createTerrain, dig, isEdge, slide } from './terrain';

export type Tool = 'dig' | 'paint' | 'look';

export interface StageProps {
  tool: Tool;
  surroundings: boolean;
  /** Während der Messung gräbt die Probe von selbst, solange kein Finger gräbt. */
  automatic: boolean;
  /** Zählt hoch, wenn das Gebiet gelöscht werden soll. */
  clearCount: number;
  dpr: number;
  onSecond: (second: Second, state: { dug: readonly number[]; sliding: number }) => void;
}

const HAND_POWER = 12;
const HAND_RADIUS = 2;
const PAINT_RADIUS = 3;
const FOV = 50;
/** Hier malt die Messung reihum neue Baggergebiete, wenn das alte fertig ist (Felder). */
const AREAS = [[86, 64], [64, 40], [42, 66], [64, 88], [78, 48], [50, 82], [70, 66]] as const;

/** Trifft der Strahl das Gelände? Schrittweise statt über die Dreiecke, das kostet fast nichts. */
function hit(world: World, camera: PerspectiveCamera, x: number, y: number): { x: number; z: number } | null {
  const direction = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
  const p = camera.position.clone();
  for (let i = 0; i < 700; i++) {
    p.add(direction);
    if (Math.abs(p.x) < SIZE && Math.abs(p.z) < SIZE && p.y <= heightAt(world.terrain, p.x, p.z)) return { x: p.x, z: p.z };
    if (p.y < -20) return null;
  }
  return null;
}

function createWorld() {
  const terrain = createTerrain();
  const excavator = createExcavator(102, 84);
  return { terrain, excavator, scene: new DigScene(terrain, excavator) };
}
type World = ReturnType<typeof createWorld>;

function Scene({ tool, surroundings, automatic, clearCount, onSecond }: Omit<StageProps, 'dpr'>) {
  const world = useMemo(createWorld, []);
  const { terrain, excavator, scene } = world;
  useEffect(() => () => scene.dispose(), [scene]);
  useEffect(() => scene.showSurroundings(surroundings), [scene, surroundings]);
  useEffect(() => {
    if (clearCount) clearArea(excavator, terrain);
  }, [clearCount, excavator, terrain]);

  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const canvas = useThree((s) => s.gl.domElement);
  const view = useRef({ angle: 0.9, pitch: 0.36, distance: window.innerWidth < window.innerHeight ? 190 : 135 });
  const pointers = useRef(new Map<number, { x: number; y: number; turn: boolean }>());
  /** Eine Geste mit zwei Fingern bleibt Kamera, bis alle Finger weg sind. */
  const cameraOnly = useRef(false);
  const run = useRef({ tick: 0, rest: 0, area: 0, meter: new SecondMeter() });
  const latest = useRef({ tool, automatic, onSecond });
  latest.current = { tool, automatic, onSecond };

  useEffect(() => {
    const active = pointers.current;
    const turn = (dx: number, dy: number) => {
      view.current.angle -= dx * 0.007;
      view.current.pitch = Math.max(0.12, Math.min(1.4, view.current.pitch + dy * 0.006));
    };
    const zoom = (factor: number) => {
      view.current.distance = Math.max(30, Math.min(300, view.current.distance * factor));
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      active.set(e.pointerId, { x: e.clientX, y: e.clientY, turn: e.button === 2 || latest.current.tool === 'look' });
      if (active.size > 1) cameraOnly.current = true;
    };
    const move = (e: PointerEvent) => {
      const own = active.get(e.pointerId);
      if (!own) return;
      const dx = e.clientX - own.x;
      const dy = e.clientY - own.y;
      if (active.size > 1) {
        const other = [...active].find(([id]) => id !== e.pointerId)![1];
        const before = Math.hypot(own.x - other.x, own.y - other.y);
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (before > 10 && after > 10) zoom(before / after);
        turn(dx / 2, dy / 2);
      } else if (own.turn || cameraOnly.current) turn(dx, dy);
      own.x = e.clientX;
      own.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      active.delete(e.pointerId);
      if (!active.size) cameraOnly.current = false;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(Math.exp(e.deltaY * 0.001));
    };
    const menu = (e: Event) => e.preventDefault();
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('contextmenu', menu);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('contextmenu', menu);
      active.clear();
    };
  }, [canvas]);

  const digAt = (x: number, z: number) => {
    if (isEdge(x, z)) return;
    if (dig(terrain, x, z, HAND_RADIUS, HAND_POWER) && run.current.tick % 3 === 0) scene.spray(z * SIZE + x, 2);
  };

  useFrame(({ gl }, delta) => {
    const r = run.current;
    const { angle, pitch, distance } = view.current;
    camera.position.set(Math.sin(angle) * Math.cos(pitch) * distance, 12 + Math.sin(pitch) * distance, Math.cos(angle) * Math.cos(pitch) * distance);
    camera.position.y = Math.max(camera.position.y, heightAt(terrain, camera.position.x, camera.position.z) + 3);
    camera.lookAt(0, 12, 0);
    camera.updateMatrixWorld();

    const begin = performance.now();
    const finger = !cameraOnly.current && pointers.current.size === 1 ? [...pointers.current.values()][0]! : null;
    let point: { x: number; z: number } | null = null;
    if (finger && !finger.turn) {
      const area = canvas.getBoundingClientRect();
      point = hit(world, camera, ((finger.x - area.left) / area.width) * 2 - 1, 1 - ((finger.y - area.top) / area.height) * 2);
    }
    const hand = point && latest.current.tool === 'dig';
    if (point && latest.current.tool === 'paint') paint(excavator, terrain, toCell(point.x), toCell(point.z), PAINT_RADIUS);

    // Höchstens vier Takte je Bild, sonst schaukelt sich ein langsames Gerät auf.
    r.rest = Math.min(4, r.rest + delta * TICKS_PER_SECOND);
    for (; r.rest >= 1; r.rest--) {
      r.tick++;
      if (hand) digAt(toCell(point!.x), toCell(point!.z));
      else if (latest.current.automatic) {
        const turn = r.tick / 90;
        const far = 14 + 12 * Math.sin(r.tick / 700);
        point = { x: toWorld(64 + Math.cos(turn) * far), z: toWorld(64 + Math.sin(turn) * far) };
        digAt(toCell(point.x), toCell(point.z));
      }
      if (latest.current.automatic && excavator.target < 0 && r.tick % 20 === 0) {
        const [x, z] = AREAS[r.area++ % AREAS.length]!;
        clearArea(excavator, terrain);
        paint(excavator, terrain, x, z, 7);
      }
      const scooped = stepExcavator(excavator, terrain);
      if (scooped >= 0) scene.spray(scooped, 6);
      slide(terrain);
    }
    scene.updateGround();
    scene.pointAt(point?.x ?? 0, point?.z ?? 0, point !== null);
    scene.animate(Math.min(delta, 0.1));
    const compute = performance.now() - begin;

    // Die Zähler gehören zum zuletzt gezeichneten Bild.
    const second = r.meter.add(delta * 1000, compute, gl.info.render.triangles, gl.info.render.calls);
    if (second) latest.current.onSecond(second, { dug: terrain.dug, sliding: terrain.waiting });
  });

  return (
    <>
      <color attach="background" args={['#bfdcea']} />
      <fog attach="fog" args={['#bfdcea', 260, 760]} />
      <hemisphereLight args={['#ffffff', '#5d6b52', 1.05]} />
      <directionalLight position={[90, 60, -40]} intensity={2.6} />
      <primitive object={scene.root} />
    </>
  );
}

export default function Stage({ dpr, ...props }: StageProps) {
  return (
    <Canvas dpr={dpr} camera={{ fov: FOV, near: 0.5, far: 900 }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
      <Scene {...props} />
    </Canvas>
  );
}

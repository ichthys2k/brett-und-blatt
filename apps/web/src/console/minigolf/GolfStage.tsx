/*
 * Lazy-geladene 3D-Bühne für `#/minigolf` (#2112, B1): Bahn von oben schräg, Ball, Bande, Sand, Eis, Wasser und
 * Klopfer als einfache Körper. Die Logik steht in `golfCourse.ts`; hier nur Eingabe (Ziehen wie eine Schleuder,
 * mit Maus und Finger), fester Schritt pro Bild und Zeichnen.
 */
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Plane, Vector3, type Group, type Mesh } from 'three';
import {
  GOLF_BALL_RADIUS,
  GOLF_DT,
  GOLF_HOLE_RADIUS,
  aimFromDrag,
  createBall,
  holeScore,
  moverRect,
  shoot,
  stepBall,
  type GolfBall,
  type GolfLevel,
  type GolfPhase,
  type GolfRect,
} from './golfCourse';

export interface GolfHud {
  strokes: number;
  phase: GolfPhase;
  splashed: boolean;
  /** Zugstärke 0..1 während des Ziehens. */
  power: number;
}

export interface GolfStageProps {
  level: GolfLevel;
  /** Ändert sich bei „Neu starten“, damit die Bahn frisch beginnt. */
  resetNonce: number;
  onHud: (hud: GolfHud) => void;
  onSunk: (strokes: number) => void;
}

const COLORS = { grass: '#6fbf5a', sand: '#e8d28a', ice: '#bfe6f5', water: '#4a90d9', wall: '#8a5a3a', mover: '#d9573f', hole: '#1e1e1e', ball: '#fffdf5' };
const WALL_H = 0.35;

function RectBox({ r, color, height, y = 0 }: { r: GolfRect; color: string; height: number; y?: number }) {
  return (
    <mesh position={[r.x + r.w / 2, y + height / 2, r.z + r.d / 2]}>
      <boxGeometry args={[r.w, height, r.d]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

/** Kamera so, dass die ganze Bahn ins Bild passt (Breite und Tiefe, Hoch- und Querformat). */
function FitCamera({ level }: { level: GolfLevel }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const fov = (45 * Math.PI) / 180;
    const half = Math.tan(fov / 2);
    const margin = 1.8;
    const distW = (level.w + margin) / (2 * half * aspect);
    const distD = (level.d + margin) / (2 * half);
    const dist = Math.max(distW, distD * 1.1);
    const tilt = 0.25; // etwas schräg nach vorn, damit die Banden Tiefe zeigen
    camera.position.set(level.w / 2, dist * Math.cos(tilt), level.d / 2 + dist * Math.sin(tilt));
    camera.lookAt(level.w / 2, 0, level.d / 2);
    camera.updateProjectionMatrix();
  }, [camera, level, size.width, size.height]);
  return null;
}

function Course({ level, onHud, onSunk }: Omit<GolfStageProps, 'resetNonce'>) {
  const ball = useRef<GolfBall>(createBall(level));
  const ballMesh = useRef<Mesh>(null);
  const moverMeshes = useRef<(Mesh | null)[]>([]);
  const arrow = useRef<Group>(null);
  const acc = useRef(0);
  const drag = useRef<{ x: number; z: number } | null>(null);
  const aim = useRef<{ angle: number; power: number } | null>(null);
  const reported = useRef('');
  const done = useRef(false);
  const sinkT = useRef(0);
  const plane = useMemo(() => new Plane(new Vector3(0, 1, 0), 0), []);
  const tmp = useMemo(() => new Vector3(), []);

  const report = (power: number) => {
    const b = ball.current;
    const key = `${b.strokes}|${b.phase}|${b.splashed}|${Math.round(power * 20)}`;
    if (key === reported.current) return;
    reported.current = key;
    onHud({ strokes: b.strokes, phase: b.phase, splashed: b.splashed, power });
  };

  useEffect(() => report(0), []); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, dt) => {
    const b = ball.current;
    acc.current += Math.min(dt, 0.1);
    let n = 0;
    while (acc.current >= GOLF_DT && n < 24) {
      stepBall(level, b);
      acc.current -= GOLF_DT;
      n++;
    }
    const m = ballMesh.current;
    if (m) {
      if (b.phase === 'sunk') {
        sinkT.current = Math.min(1, sinkT.current + dt / 0.35);
        m.scale.setScalar(Math.max(0.05, 1 - sinkT.current));
        m.position.set(b.x, GOLF_BALL_RADIUS - sinkT.current * 0.2, b.z);
        if (!done.current && sinkT.current >= 1) {
          done.current = true;
          onSunk(holeScore(b));
        }
      } else {
        m.position.set(b.x, GOLF_BALL_RADIUS, b.z);
      }
    }
    level.movers.forEach((mv, i) => {
      const mesh = moverMeshes.current[i];
      if (!mesh) return;
      const r = moverRect(mv, b.clock);
      mesh.position.set(r.x + r.w / 2, 0.3, r.z + r.d / 2);
    });
    const a = arrow.current;
    if (a) {
      const show = b.phase === 'aim' && aim.current !== null;
      a.visible = show;
      if (show && aim.current) {
        a.position.set(b.x, 0.05, b.z);
        a.rotation.y = -aim.current.angle;
        a.scale.set(0.4 + aim.current.power * 3, 1, 1);
      }
    }
    report(aim.current?.power ?? 0);
  });

  const worldPoint = (e: ThreeEvent<PointerEvent>): { x: number; z: number } | null => {
    const hit = e.ray.intersectPlane(plane, tmp);
    return hit ? { x: hit.x, z: hit.z } : null;
  };

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (ball.current.phase !== 'aim') return;
    const p = worldPoint(e);
    if (!p) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = p;
    aim.current = null;
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    const p = worldPoint(e);
    if (!p) return;
    aim.current = aimFromDrag(p.x - drag.current.x, p.z - drag.current.z);
  };
  const up = () => {
    const a = aim.current;
    drag.current = null;
    aim.current = null;
    if (a && ball.current.phase === 'aim') shoot(ball.current, a.angle, a.power);
  };

  return (
    <>
      {/* Boden mit Rand: die Wiese */}
      <RectBox r={{ x: -0.3, z: -0.3, w: level.w + 0.6, d: level.d + 0.6 }} color="#4f9a45" height={0.1} y={-0.1} />
      <RectBox r={{ x: 0, z: 0, w: level.w, d: level.d }} color={COLORS.grass} height={0.02} />
      {level.zones.map((z, i) => (
        <RectBox key={i} r={z} color={COLORS[z.surface]} height={0.04} />
      ))}
      {/* Außenbande */}
      <RectBox r={{ x: -0.3, z: -0.3, w: level.w + 0.6, d: 0.3 }} color={COLORS.wall} height={WALL_H} />
      <RectBox r={{ x: -0.3, z: level.d, w: level.w + 0.6, d: 0.3 }} color={COLORS.wall} height={WALL_H} />
      <RectBox r={{ x: -0.3, z: 0, w: 0.3, d: level.d }} color={COLORS.wall} height={WALL_H} />
      <RectBox r={{ x: level.w, z: 0, w: 0.3, d: level.d }} color={COLORS.wall} height={WALL_H} />
      {level.walls.map((w, i) => (
        <RectBox key={i} r={w} color={COLORS.wall} height={WALL_H} />
      ))}
      {level.movers.map((mv, i) => (
        <mesh key={i} ref={(m) => void (moverMeshes.current[i] = m)} position={[mv.cx, 0.3, mv.cz]}>
          <boxGeometry args={[mv.w, 0.6, mv.d]} />
          <meshStandardMaterial color={COLORS.mover} />
        </mesh>
      ))}
      {/* Loch und Fahne */}
      <mesh position={[level.hole.x, 0.045, level.hole.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[GOLF_HOLE_RADIUS, 24]} />
        <meshStandardMaterial color={COLORS.hole} />
      </mesh>
      <mesh position={[level.hole.x + 0.02, 0.7, level.hole.z - 0.02]}>
        <cylinderGeometry args={[0.02, 0.02, 1.4, 6]} />
        <meshStandardMaterial color="#f2f2f2" />
      </mesh>
      <mesh position={[level.hole.x + 0.25, 1.2, level.hole.z - 0.02]}>
        <boxGeometry args={[0.45, 0.28, 0.02]} />
        <meshStandardMaterial color="#e5483a" />
      </mesh>
      {/* Abschlag */}
      <mesh position={[level.tee.x, 0.045, level.tee.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.28, 0.36, 24]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {/* Ball */}
      <mesh ref={ballMesh} position={[level.tee.x, GOLF_BALL_RADIUS, level.tee.z]}>
        <sphereGeometry args={[GOLF_BALL_RADIUS, 20, 14]} />
        <meshStandardMaterial color={COLORS.ball} />
      </mesh>
      {/* Zielpfeil: zeigt in Schlagrichtung, Länge = Stärke */}
      <group ref={arrow} visible={false}>
        <mesh position={[0.5, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1, 0.14]} />
          <meshBasicMaterial color="#ffb703" />
        </mesh>
        <mesh position={[1.05, 0, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
          <circleGeometry args={[0.22, 3]} />
          <meshBasicMaterial color="#ffb703" />
        </mesh>
      </group>
      {/* Unsichtbare Eingabefläche über der ganzen Szene */}
      <mesh position={[level.w / 2, 0.01, level.d / 2]} rotation={[-Math.PI / 2, 0, 0]} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <planeGeometry args={[level.w + 40, level.d + 40]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </>
  );
}

export function GolfStage({ level, resetNonce, onHud, onSunk }: GolfStageProps) {
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 45, near: 0.1, far: 200 }} style={{ touchAction: 'none' }}>
      <color attach="background" args={['#cfe6f5']} />
      <ambientLight intensity={0.8} />
      <hemisphereLight args={['#fff7e4', '#6d7a55', 0.6]} />
      <directionalLight position={[6, 14, 8]} intensity={1.0} />
      <FitCamera level={level} />
      <Course key={`${level.id}-${resetNonce}`} level={level} onHud={onHud} onSunk={onSunk} />
    </Canvas>
  );
}

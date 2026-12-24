import { useWorldIntentGuard } from '@brett-und-blatt/ui';
/*
 * Lazy-geladene 3D-Bühne für `#/minigolf` (#2112, B1): Bahn von oben schräg, Ball, Bande, Sand, Eis, Wasser und
 * Klopfer als einfache Körper. Die Logik steht in `golfCourse.ts`; hier nur Eingabe (Ziehen wie eine Schleuder,
 * mit Maus und Finger), fester Schritt pro Bild und Zeichnen.
 */
import { KenneyParts, type KenneyPlacement } from '@brett-und-blatt/kenney3d';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { sound } from '../../lib/sound';
import { Plane, Vector3, type Group } from 'three';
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

/** Ergebnis eines Schlags, den die Bühne bis zum Stillstand gerechnet hat. */
export interface GolfRestReport {
  x: number;
  z: number;
  strokes: number;
  sunk: boolean;
  clock: number;
}

/** Sicht auf eine Partie zu mehreren (B1b): wer dran ist, wo die anderen liegen, was gerade geschlagen wird. */
export interface GolfMatchView {
  /** Wechselt mit jedem Zug (`Bahn:Zugnummer`), dann beginnt die Bühne den Zug frisch. */
  turnKey: string;
  /** Ich bin dran und darf ziehen. */
  mine: boolean;
  /** Ausgangslage des Balls, der dran ist. */
  active: { x: number; z: number; strokes: number; clock: number; color: string };
  /** Schlag, der gerade läuft, für alle, die zuschauen. */
  incoming: { angle: number; power: number; clock: number } | null;
  /** Ruhende Bälle der anderen (nur die, die noch im Spiel sind). */
  others: readonly { id: string; x: number; z: number; color: string }[];
  /** Ich melde das Ergebnis für den Schlagenden (er selbst oder ein Mitspieler, wenn er gegangen ist). */
  reports: boolean;
  onShot: (angle: number, power: number, clock: number) => void;
  onRest: (report: GolfRestReport) => void;
}

export interface GolfStageProps {
  level: GolfLevel;
  /** Ändert sich bei „Neu starten“, damit die Bahn frisch beginnt. */
  resetNonce: number;
  onHud: (hud: GolfHud) => void;
  onSunk: (strokes: number) => void;
  match?: GolfMatchView;
}

const COLORS = { sand: '#e8d28a', ice: '#bfe6f5', water: '#4a90d9', hole: '#1e1e1e' };
/** Innenbanden und Klopfer: eigene, kräftige Körper (Rumpf und helle Oberseite), deckungsgleich mit den Kollisionsrechtecken. */
const WALL_COLORS = { side: '#5b3420', top: '#f2c14e' };
const MOVER_COLORS = { side: '#7f1a14', top: '#e0402f' };
const INNER_H = 0.55;
const WALL_H = 0.35;
const KIT = 'minigolf-kit';
/** Oberkante der Kenney-Bodenplatte (`open`); Ball und Loch sitzen darauf. */
const FLOOR_Y = 0.0633;
/** Der Kenney-Ball ist 7 cm dick, unserer hat `GOLF_BALL_RADIUS`. */
const BALL_SCALE = GOLF_BALL_RADIUS / 0.035;

function part(model: string, x: number, y: number, z: number, scale?: number | [number, number, number]): KenneyPlacement {
  return { kit: KIT, model, pos: [x, y, z], ...(scale !== undefined ? { scale } : {}) };
}

/** Boden, Randblöcke und Fahne als Kenney-Teile (alles instanziert, wenige Zeichenaufrufe). */
function courseParts(level: GolfLevel): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  for (let i = 0; i < level.w; i++) for (let j = 0; j < level.d; j++) out.push(part('open', i + 0.5, 0, j + 0.5));
  // Randring außen: Blöcke strecken sich auf Bandenhöhe.
  const h = WALL_H / 0.1467;
  for (let i = -1; i <= level.w; i++) {
    out.push(part('block', i + 0.5, 0, -0.5, [1, h, 1]));
    out.push(part('block', i + 0.5, 0, level.d + 0.5, [1, h, 1]));
  }
  for (let j = 0; j < level.d; j++) {
    out.push(part('block', -0.5, 0, j + 0.5, [1, h, 1]));
    out.push(part('block', level.w + 0.5, 0, j + 0.5, [1, h, 1]));
  }
  out.push(part('flag-red', level.hole.x, FLOOR_Y, level.hole.z));
  return out;
}

function RectBox({ r, color, height, y = 0 }: { r: GolfRect; color: string; height: number; y?: number }) {
  return (
    <mesh position={[r.x + r.w / 2, y + height / 2, r.z + r.d / 2]}>
      <boxGeometry args={[r.w, height, r.d]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

/** Fester Körper auf der Bodenplatte, um den Ursprung: genau so breit und tief wie das Kollisionsrechteck. */
function Solid({ w, d, colors }: { w: number; d: number; colors: { side: string; top: string } }) {
  return (
    <>
      <mesh position={[0, FLOOR_Y + INNER_H / 2, 0]}>
        <boxGeometry args={[w, INNER_H, d]} />
        <meshStandardMaterial color={colors.side} />
      </mesh>
      <mesh position={[0, FLOOR_Y + INNER_H + 0.03, 0]}>
        <boxGeometry args={[w, 0.06, d]} />
        <meshStandardMaterial color={colors.top} />
      </mesh>
    </>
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

function startBall(level: GolfLevel, match: GolfMatchView | undefined): GolfBall {
  const b = createBall(level);
  if (match) {
    b.x = b.restX = match.active.x;
    b.z = b.restZ = match.active.z;
    b.strokes = match.active.strokes;
    b.clock = match.active.clock;
  }
  return b;
}

function Course({ level, onHud, onSunk, match }: Omit<GolfStageProps, 'resetNonce'>) {
  const ball = useRef<GolfBall>(startBall(level, match));
  const matchRef = useRef(match);
  matchRef.current = match;
  const shotFired = useRef(false);
  const restSent = useRef(false);
  const otherParts = useMemo(() => [part('ball-blue', 0, 0, 0, BALL_SCALE)], []);
  const ballMesh = useRef<Group>(null);
  const lastBounces = useRef(0);
  const sunkSound = useRef(false);
  const lastSound = useRef(0);
  const lastSplash = useRef(false);
  const parts = useMemo(() => courseParts(level), [level]);
  const ballParts = useMemo(() => [part('ball-red', 0, 0, 0, BALL_SCALE)], []);
  const moverMeshes = useRef<(Group | null)[]>([]);
  const arrow = useRef<Group>(null);
  const arrowShaft = useRef<Group>(null);
  const arrowHead = useRef<Group>(null);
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

  // Zuschauen: der Schlag eines anderen beginnt bei seinem Takt der Klopfer und läuft in derselben Rechnung.
  const incoming = match?.incoming ?? null;
  const mineNow = match?.mine ?? true;
  useEffect(() => {
    if (!incoming || mineNow || shotFired.current) return;
    shotFired.current = true;
    ball.current.clock = incoming.clock;
    if (shoot(ball.current, incoming.angle, incoming.power)) sound.play('kenney-aufprall-weich');
  }, [incoming, mineNow]);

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
        m.position.set(b.x, FLOOR_Y + GOLF_BALL_RADIUS - sinkT.current * 0.2, b.z);
        if (!sunkSound.current) {
          sunkSound.current = true;
          sound.play('kenney-jingle-ziel');
        }
        if (!done.current && sinkT.current >= 1) {
          done.current = true;
          if (!matchRef.current) onSunk(holeScore(b));
        }
      } else {
        m.position.set(b.x, FLOOR_Y + GOLF_BALL_RADIUS, b.z);
      }
    }
    level.movers.forEach((mv, i) => {
      const mesh = moverMeshes.current[i];
      if (!mesh) return;
      const r = moverRect(mv, b.clock);
      mesh.position.set(r.x + r.w / 2, 0, r.z + r.d / 2);
    });
    const a = arrow.current;
    if (a) {
      const show = b.phase === 'aim' && aim.current !== null;
      a.visible = show;
      if (show && aim.current) {
        a.position.set(b.x, FLOOR_Y + 0.05, b.z);
        a.rotation.y = -aim.current.angle;
        // Nur der Schaft wird länger; die Spitze behält ihre Form und sitzt an seinem Ende.
        const length = 0.4 + aim.current.power * 3;
        arrowShaft.current?.scale.set(length, 1, 1);
        arrowHead.current?.position.set(length + 0.1, 0, 0);
      }
    }
    // Klänge: Aufprall, Wasser, Loch (Kenney-Klänge aus dem Katalog; höchstens alle 70 ms ein Aufprall).
    const now = performance.now();
    if (b.bounces !== lastBounces.current) {
      lastBounces.current = b.bounces;
      if (now - lastSound.current > 70) {
        lastSound.current = now;
        sound.play('kenney-aufprall-holz');
      }
    }
    if (b.splashed && !lastSplash.current) sound.play('kenney-hud-geht-nicht');
    lastSplash.current = b.splashed;
    const mv = matchRef.current;
    if (mv && shotFired.current && !restSent.current && mv.reports && b.phase !== 'rolling' && (b.phase !== 'sunk' || done.current)) {
      restSent.current = true;
      mv.onRest({ x: b.x, z: b.z, strokes: b.strokes, sunk: b.phase === 'sunk', clock: b.clock });
    }
    report(aim.current?.power ?? 0);
  });

  const worldPoint = (e: ThreeEvent<PointerEvent>): { x: number; z: number } | null => {
    const hit = e.ray.intersectPlane(plane, tmp);
    return hit ? { x: hit.x, z: hit.z } : null;
  };

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (ball.current.phase !== 'aim') return;
    if (matchRef.current && (!matchRef.current.mine || shotFired.current)) return;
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
    const mv = matchRef.current;
    if (mv && (!mv.mine || shotFired.current)) return;
    const clockAtShot = ball.current.clock;
    if (a && ball.current.phase === 'aim' && shoot(ball.current, a.angle, a.power)) {
      sound.play('kenney-aufprall-weich');
      if (mv) {
        shotFired.current = true;
        mv.onShot(a.angle, a.power, clockAtShot);
      }
    }
  };

  return (
    <>
      {/* Wiese unter der Bahn, Bahn und Banden aus dem Kenney-Minigolf-Kit */}
      <RectBox r={{ x: -3, z: -3, w: level.w + 6, d: level.d + 6 }} color="#4f9a45" height={0.1} y={-0.1} />
      <KenneyParts placements={parts} castShadow receiveShadow />
      {level.zones.map((z, i) => (
        <RectBox key={i} r={z} color={COLORS[z.surface]} height={0.02} y={FLOOR_Y} />
      ))}
      {level.walls.map((w, i) => (
        <group key={i} position={[w.x + w.w / 2, 0, w.z + w.d / 2]}>
          <Solid w={w.w} d={w.d} colors={WALL_COLORS} />
        </group>
      ))}
      {level.movers.map((mv, i) => (
        <group key={i} ref={(m) => void (moverMeshes.current[i] = m)}>
          <Solid w={mv.w} d={mv.d} colors={MOVER_COLORS} />
        </group>
      ))}
      {/* Loch: dunkle Scheibe auf der Platte */}
      <mesh position={[level.hole.x, FLOOR_Y + 0.025, level.hole.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[GOLF_HOLE_RADIUS, 24]} />
        <meshStandardMaterial color={COLORS.hole} />
      </mesh>
      {/* Abschlag */}
      <mesh position={[level.tee.x, FLOOR_Y + 0.02, level.tee.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.28, 0.36, 24]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {/* Ball (Kenney) */}
      <group ref={ballMesh} position={[level.tee.x, FLOOR_Y + GOLF_BALL_RADIUS, level.tee.z]}>
        <KenneyParts placements={ballParts} castShadow />
      </group>
      {/* Ruhende Bälle der anderen, je mit Ring in der Farbe der Person */}
      {match?.others.map((o) => (
        <group key={o.id} position={[o.x, FLOOR_Y + GOLF_BALL_RADIUS, o.z]}>
          <KenneyParts placements={otherParts} castShadow />
          <mesh position={[0, -GOLF_BALL_RADIUS + 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[GOLF_BALL_RADIUS + 0.04, GOLF_BALL_RADIUS + 0.1, 20]} />
            <meshBasicMaterial color={o.color} />
          </mesh>
        </group>
      ))}
      {match && (
        <mesh position={[ball.current.restX, FLOOR_Y + 0.03, ball.current.restZ]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[GOLF_BALL_RADIUS + 0.04, GOLF_BALL_RADIUS + 0.1, 20]} />
          <meshBasicMaterial color={match.active.color} />
        </mesh>
      )}
      {/* Zielpfeil: zeigt in Schlagrichtung, Länge = Stärke */}
      <group ref={arrow} visible={false}>
        <group ref={arrowShaft}>
          <mesh position={[0.5, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1, 0.14]} />
            <meshBasicMaterial color="#ffb703" />
          </mesh>
        </group>
        <group ref={arrowHead}>
          {/* Dreieck: erste Ecke zeigt nach +x, also in Schlagrichtung; flach auf der Bahn. */}
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.26, 3]} />
            <meshBasicMaterial color="#ffb703" />
          </mesh>
        </group>
      </group>
      {/* Unsichtbare Eingabefläche über der ganzen Szene */}
      <mesh position={[level.w / 2, 0.01, level.d / 2]} rotation={[-Math.PI / 2, 0, 0]} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <planeGeometry args={[level.w + 40, level.d + 40]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </>
  );
}

export function GolfStage({ level, resetNonce, onHud, onSunk, match }: GolfStageProps) {
  useWorldIntentGuard();
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 45, near: 0.1, far: 200 }} style={{ touchAction: 'none' }}>
      <color attach="background" args={['#cfe6f5']} />
      <ambientLight intensity={0.8} />
      <hemisphereLight args={['#fff7e4', '#6d7a55', 0.6]} />
      <directionalLight position={[6, 14, 8]} intensity={1.0} />
      <FitCamera level={level} />
      <Course key={`${level.id}-${resetNonce}-${match?.turnKey ?? ''}`} level={level} onHud={onHud} onSunk={onSunk} match={match} />
    </Canvas>
  );
}

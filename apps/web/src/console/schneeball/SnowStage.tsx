import { useWorldIntentGuard } from '@brett-und-blatt/ui';
/*
 * Lazy-geladene 3D-Bühne für `#/schneeball` (#2107, A2): verschneite Wiese, Schneemänner, wandernde Zielscheiben und ein
 * goldener Schneemann. Eingabe wie eine Schleuder (nach unten ziehen = Stärke, zur Seite ziehen = lenken, Loslassen =
 * Wurf), mit Maus, Finger und Controller-Zeiger gleich. Flugbahn und Treffer rechnet der Baustein `throwable`
 * (`welt3d/light`) in festen Schritten; hier nur Eingabe, Zeichnen und Klänge. Treffer lassen Ziele wackeln, sonst nichts.
 */
import { SNOWBALL, THROW_DT, aimFromPull, launchThrow, simulateThrow, stepThrow, type ThrowBall } from '@brett-und-blatt/welt3d/light';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { sound } from '../../lib/sound';
import { SNOW_ORIGIN, SNOW_TARGETS, snowTargetX, snowTargetsAt, type SnowTargetDef } from './snowCourse';

export interface SnowStageProps {
  ballsLeft: number;
  /** Kennungen schon getroffener Ziele (sie bleiben stehen, zählen aber nicht noch einmal). */
  hit: readonly string[];
  onResult: (hitId: string | null) => void;
  /** Zugstärke 0..1 während des Ziehens (für die Anzeige). */
  onPower?: (power: number) => void;
}

const ARC_DOTS = 18;

function Snowman({ gold, done }: { gold: boolean; done: boolean }) {
  const body = gold ? '#f2c230' : done ? '#cfd8e6' : '#ffffff';
  return (
    <group>
      <mesh position={[0, 0.55, 0]} castShadow>
        <sphereGeometry args={[gold ? 0.6 : 0.55, 20, 14]} />
        <meshStandardMaterial color={body} />
      </mesh>
      <mesh position={[0, gold ? 1.5 : 1.4, 0]} castShadow>
        <sphereGeometry args={[gold ? 0.4 : 0.34, 18, 12]} />
        <meshStandardMaterial color={body} />
      </mesh>
      <mesh position={[0, gold ? 1.5 : 1.4, gold ? 0.4 : 0.34]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.06, 0.28, 10]} />
        <meshStandardMaterial color="#ee7b1a" />
      </mesh>
      <mesh position={[0, gold ? 1.82 : 1.68, 0]}>
        <cylinderGeometry args={[0.2, 0.26, 0.26, 14]} />
        <meshStandardMaterial color="#2c3550" />
      </mesh>
    </group>
  );
}

function Disc({ done }: { done: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.65, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 1.3, 8]} />
        <meshStandardMaterial color="#7a5230" />
      </mesh>
      <group position={[0, 1.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.5, 0.5, 0.08, 28]} />
          <meshStandardMaterial color={done ? '#c9ccd6' : '#ffffff'} />
        </mesh>
        <mesh position={[0, 0.045, 0]}>
          <cylinderGeometry args={[0.34, 0.34, 0.02, 28]} />
          <meshStandardMaterial color={done ? '#9aa3b8' : '#d94035'} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <cylinderGeometry args={[0.15, 0.15, 0.02, 20]} />
          <meshStandardMaterial color={done ? '#c9ccd6' : '#ffffff'} />
        </mesh>
      </group>
    </group>
  );
}

function Tree({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.12, 0.16, 0.8, 8]} />
        <meshStandardMaterial color="#6b4a2c" />
      </mesh>
      <mesh position={[0, 1.5, 0]}>
        <coneGeometry args={[0.8, 1.9, 10]} />
        <meshStandardMaterial color="#2f6a45" />
      </mesh>
      <mesh position={[0, 2.1, 0]}>
        <coneGeometry args={[0.5, 1.1, 10]} />
        <meshStandardMaterial color="#f6fbff" />
      </mesh>
    </group>
  );
}

function Scene({ ballsLeft, hit, onResult, onPower }: SnowStageProps) {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const clock = useRef(0);
  const acc = useRef(0);
  const ball = useRef<ThrowBall | null>(null);
  const ballMesh = useRef<Group>(null);
  const arc = useRef<Group>(null);
  const targetGroups = useRef<(Group | null)[]>([]);
  const wobble = useRef<Record<string, number>>({});
  const pull = useRef<{ x: number; y: number } | null>(null);
  const live = useRef({ ballsLeft, onResult, onPower, size });
  live.current = { ballsLeft, onResult, onPower, size };

  useEffect(() => {
    const el = gl.domElement;
    const reachOf = () => Math.min(live.current.size.width, live.current.size.height) * 0.4;
    const showArc = (dx: number, dy: number) => {
      const a = arc.current;
      if (!a) return;
      const aim = aimFromPull(dx, dy, reachOf());
      live.current.onPower?.(aim?.power ?? 0);
      const sim = aim ? simulateThrow(SNOW_ORIGIN, aim, SNOWBALL, () => [], 4) : null;
      a.visible = Boolean(sim);
      if (!sim) return;
      a.children.forEach((dot, i) => {
        const p = sim.points[Math.min(i, sim.points.length - 1)]!;
        dot.position.set(p[0], p[1], p[2]);
        dot.visible = i < sim.points.length;
      });
    };
    const down = (e: PointerEvent) => {
      if (ball.current || live.current.ballsLeft <= 0) return;
      el.setPointerCapture?.(e.pointerId);
      pull.current = { x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (pull.current) showArc(e.clientX - pull.current.x, e.clientY - pull.current.y);
    };
    const up = (e: PointerEvent) => {
      const start = pull.current;
      pull.current = null;
      if (arc.current) arc.current.visible = false;
      live.current.onPower?.(0);
      if (!start || ball.current || live.current.ballsLeft <= 0) return;
      const aim = aimFromPull(e.clientX - start.x, e.clientY - start.y, reachOf());
      const b = aim ? launchThrow(SNOW_ORIGIN, aim, SNOWBALL) : null;
      if (!b) return;
      ball.current = b;
      sound.play('kenney-aufprall-weich');
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, [gl]);

  useFrame((_, dt) => {
    acc.current += Math.min(dt, 0.1);
    let n = 0;
    while (acc.current >= THROW_DT && n < 24) {
      clock.current += 1;
      const b = ball.current;
      if (b && b.phase === 'flying') {
        stepThrow(b, SNOWBALL, () => snowTargetsAt(clock.current));
        if (b.phase !== 'flying') {
          const id = b.hitId;
          if (id) {
            wobble.current[id] = 1;
            if (!hit.includes(id)) sound.play('kenney-jingle-stern');
          } else sound.play('kenney-aufprall-weich');
          live.current.onResult(id);
          window.setTimeout(() => {
            if (ball.current === b) ball.current = null;
          }, 350);
        }
      }
      acc.current -= THROW_DT;
      n++;
    }
    const seconds = clock.current * THROW_DT;
    SNOW_TARGETS.forEach((def: SnowTargetDef, i) => {
      const g = targetGroups.current[i];
      if (!g) return;
      g.position.set(snowTargetX(def, seconds), 0, def.z);
      const w = wobble.current[def.id] ?? 0;
      g.rotation.z = Math.sin(seconds * 24) * 0.25 * w;
      if (w > 0) wobble.current[def.id] = Math.max(0, w - dt * 1.6);
    });
    const m = ballMesh.current;
    const b = ball.current;
    if (m) {
      m.visible = Boolean(b);
      if (b) m.position.set(b.x, b.y, b.z);
    }
  });

  const dots = useMemo(() => Array.from({ length: ARC_DOTS }, (_, i) => i), []);
  return (
    <>
      <color attach="background" args={['#cfe3f2']} />
      <fog attach="fog" args={['#cfe3f2', 18, 46]} />
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#ffffff', '#9db4cc', 0.6]} />
      <directionalLight position={[5, 12, 6]} intensity={1.0} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -10]}>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial color="#ffffff" emissive="#dfe9f3" />
      </mesh>
      {[-9, -6.5, 6.5, 9].map((x, i) => (
        <Tree key={x} x={x} z={-6 - i * 4.5} s={1 + (i % 2) * 0.3} />
      ))}
      {[-7.5, 7.5, -10, 10].map((x, i) => (
        <Tree key={`h${x}`} x={x} z={-21 - i * 2} s={1.3} />
      ))}
      {SNOW_TARGETS.map((def, i) => (
        <group key={def.id} ref={(g) => void (targetGroups.current[i] = g)} position={[def.x, 0, def.z]}>
          {def.kind === 'scheibe' ? <Disc done={hit.includes(def.id)} /> : <Snowman gold={def.kind === 'gold'} done={hit.includes(def.id)} />}
        </group>
      ))}
      <group ref={ballMesh} visible={false}>
        <mesh castShadow>
          <sphereGeometry args={[SNOWBALL.radius, 14, 10]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
      <group ref={arc} visible={false}>
        {dots.map((i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.05, 8, 6]} />
            <meshBasicMaterial color="#ffb703" />
          </mesh>
        ))}
      </group>
    </>
  );
}

function Camera() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.position.set(0, 1.7, 2.4);
    camera.lookAt(0, 1.2, -10);
    camera.updateProjectionMatrix();
  }, [camera]);
  return null;
}

export function SnowStage(props: SnowStageProps) {
  useWorldIntentGuard();
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 62, near: 0.1, far: 120 }} style={{ touchAction: 'none' }}>
      <Camera />
      <Scene {...props} />
    </Canvas>
  );
}

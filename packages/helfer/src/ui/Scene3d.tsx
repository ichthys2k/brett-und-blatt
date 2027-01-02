/*
 * Der Helfertisch in 3D: Würfel, Sanduhr mit rieselndem Sand und Klemmbrett mit dem Punktestand. Nur Darstellung –
 * Wurf, Uhr und Punkte kommen aus dem Spielstand. Wird erst beim Anzeigen nachgeladen (three.js).
 */
import { poseAt, type DieThrow } from '@brett-und-blatt/dice3d/motion';
import { buildDieShape, restHeight, restingQuaternion, type DieShape } from '@brett-und-blatt/dice3d/shapes';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, DoubleSide, Group, Matrix4, Mesh, PerspectiveCamera, Quaternion, SRGBColorSpace, Vector2, Vector3 } from 'three';
import type { HelperState } from '../index';

export interface HelperSceneProps {
  helpers: HelperState;
  /** Anteil des durchgelaufenen Sands (0 bis 1). */
  progress: number;
  names: readonly string[];
  totals: readonly number[];
  onDice: () => void;
  onGlass: () => void;
}

/*
 * Schwache Geräte: Gezeichnet wird nur, solange sich etwas bewegt (`frameloop="demand"`), und die Auflösung ist gedeckelt.
 * Der `GrafikRegler` der Welten bleibt bewusst draußen: Ein Spiel soll nicht an den 3D-Welten hängen (CI-Umfang).
 */
function maxDpr(): number {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory;
  const weak = !!window.matchMedia?.('(pointer: coarse)').matches && memory !== undefined && memory <= 4;
  return Math.min(window.devicePixelRatio || 1, weak ? 1.25 : 2);
}

const calm = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function canvasTexture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (g) draw(g);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const PIPS: Record<string, [number, number][]> = {
  '1': [[1, 1]],
  '2': [[0, 0], [2, 2]],
  '3': [[0, 0], [1, 1], [2, 2]],
  '4': [[0, 0], [2, 0], [0, 2], [2, 2]],
  '5': [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  '6': [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};

function labelTexture(text: string, pips: boolean) {
  return canvasTexture(128, 128, (g) => {
    g.fillStyle = '#1d1a16';
    if (pips) {
      for (const [x, y] of PIPS[text] ?? []) {
        g.beginPath();
        g.arc(28 + x * 36, 28 + y * 36, 13, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      g.font = '700 60px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text === '6' || text === '9' ? `${text}.` : text, 64, 66);
    }
  });
}

function Die({ shape, value, roll, spot, index, onTap }: { shape: DieShape; value: number; roll: number; spot: Vector3; index: number; onTap: () => void }) {
  const group = useRef<Group>(null);
  const labels = useMemo(
    () =>
      shape.labels.map((l) => {
        const x = new Vector3().crossVectors(l.up, l.normal).normalize();
        return {
          at: l.position.clone().addScaledVector(l.normal, 0.006),
          turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, l.up, l.normal)),
          size: l.size,
          texture: labelTexture(l.text, l.style === 'pips'),
        };
      }),
    [shape],
  );
  useEffect(() => () => labels.forEach((l) => l.texture.dispose()), [labels]);
  const flight = useRef<{ th: DieThrow; ms: number } | null>(null);
  const seen = useRef(roll);
  useLayoutEffect(() => {
    const node = group.current!;
    const q = restingQuaternion(shape, value, ((index % 3) - 1) * 0.18);
    const restY = restHeight(shape, q);
    const to = new Vector3(spot.x, restY, spot.z);
    // Beim ersten Bild liegen die Würfel; geflogen wird nur bei einem neuen Wurf.
    if (roll !== seen.current && !calm()) {
      flight.current = {
        ms: 0,
        th: { from: new Vector3(spot.x + 2.5, 0, spot.z + 2), to, restY, radius: shape.radius, finalQ: q, spinAxis: new Vector3(1, 0.4, -0.6 + index * 0.3).normalize(), spinTurns: 2, delayMs: index * 70, durationMs: 900 },
      };
    } else {
      flight.current = null;
      node.position.copy(to);
      node.quaternion.copy(q);
    }
    seen.current = roll;
  }, [shape, value, roll, spot, index]);
  useFrame(({ invalidate }, dt) => {
    const f = flight.current;
    if (!f || !group.current) return;
    f.ms += Math.min(dt, 0.05) * 1000;
    poseAt(f.th, f.ms, group.current);
    if (f.ms >= f.th.delayMs + f.th.durationMs) flight.current = null;
    else invalidate();
  });
  return (
    <group ref={group} onClick={onTap}>
      <mesh geometry={shape.geometry}>
        <meshStandardMaterial color="#f4ecd8" roughness={0.45} flatShading />
      </mesh>
      {labels.map((l, i) => (
        <mesh key={i} position={l.at} quaternion={l.turn} scale={l.size}>
          <planeGeometry />
          <meshStandardMaterial map={l.texture} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      ))}
    </group>
  );
}

function Dice({ dice, onTap }: { dice: NonNullable<HelperState['dice']>; onTap: () => void }) {
  const shape = useMemo(() => buildDieShape(dice.sides), [dice.sides]);
  const spots = useMemo(() => {
    const cols = dice.count > 3 ? 3 : dice.count;
    const rows = Math.ceil(dice.count / cols);
    return Array.from({ length: dice.count }, (_, i) => {
      const row = Math.floor(i / cols);
      const inRow = row === rows - 1 ? dice.count - row * cols : cols;
      return new Vector3((i - row * cols - (inRow - 1) / 2) * 1.75, 0, (row - (rows - 1) / 2) * 1.75);
    });
  }, [dice.count]);
  return (
    <>
      {spots.map((spot, i) => (
        <Die key={i} shape={shape} value={dice.values?.[i] ?? 1} roll={dice.rolls} spot={spot} index={i} onTap={onTap} />
      ))}
    </>
  );
}

/** Umriss eines Glaskolbens: unten und oben weit, in der Mitte eng. */
const PROFILE = [
  [0.86, -1.5],
  [0.9, -1.1],
  [0.6, -0.55],
  [0.12, -0.08],
  [0.12, 0.08],
  [0.6, 0.55],
  [0.9, 1.1],
  [0.86, 1.5],
].map(([x, y]) => new Vector2(x!, y!));

const SAND = '#e0a845';

function Hourglass({ glass, progress, onTap }: { glass: NonNullable<HelperState['glass']>; progress: number; onTap: () => void }) {
  const turn = useRef<Group>(null);
  const seen = useRef(glass.run);
  const angle = useRef(0);
  const stream = useRef<Mesh>(null);
  useEffect(() => {
    if (glass.run !== seen.current && !calm()) angle.current = Math.PI;
    seen.current = glass.run;
  }, [glass.run]);
  useFrame(({ clock, invalidate }, dt) => {
    if (angle.current > 0) invalidate();
    angle.current = Math.max(0, angle.current - Math.min(dt, 0.05) * 7);
    if (turn.current) turn.current.rotation.z = angle.current;
    if (stream.current) stream.current.scale.x = stream.current.scale.z = 1 + Math.sin(clock.elapsedTime * 23) * 0.25;
  });
  const p = Math.max(0, Math.min(1, progress));
  // Kegelvolumen wächst mit der dritten Potenz der Höhe.
  const top = Math.cbrt(1 - p);
  const bottom = Math.cbrt(p);
  return (
    <group position={[0, 1.66, 0]} onClick={onTap}>
      <group ref={turn}>
        {top > 0.02 && (
          <mesh position={[0, 0.08 + (1.05 * top) / 2, 0]} rotation={[Math.PI, 0, 0]} scale={[top, top, top]}>
            <coneGeometry args={[0.78, 1.05, 24]} />
            <meshStandardMaterial color={SAND} roughness={0.9} />
          </mesh>
        )}
        {bottom > 0.02 && (
          <mesh position={[0, -1.46 + (0.95 * bottom) / 2, 0]} scale={[bottom, bottom, bottom]}>
            <coneGeometry args={[0.84, 0.95, 24]} />
            <meshStandardMaterial color={SAND} roughness={0.9} />
          </mesh>
        )}
        {glass.running && (
          <mesh ref={stream} position={[0, -0.7, 0]}>
            <cylinderGeometry args={[0.035, 0.035, 1.5, 8]} />
            <meshStandardMaterial color={SAND} />
          </mesh>
        )}
        <mesh>
          <latheGeometry args={[PROFILE, 32]} />
          <meshStandardMaterial color="#cfe8f2" transparent opacity={0.24} roughness={0.08} metalness={0.2} side={DoubleSide} depthWrite={false} />
        </mesh>
        {[-1.58, 1.58].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <cylinderGeometry args={[1.08, 1.08, 0.16, 32]} />
            <meshStandardMaterial color="#7a4a24" roughness={0.6} />
          </mesh>
        ))}
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[Math.sin((i * 2 * Math.PI) / 3 + 1) * 0.98, 0, Math.cos((i * 2 * Math.PI) / 3 + 1) * 0.98]}>
            <cylinderGeometry args={[0.06, 0.06, 3.1, 8]} />
            <meshStandardMaterial color="#8d5a2e" roughness={0.6} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Clipboard({ names, totals }: { names: readonly string[]; totals: readonly number[] }) {
  const key = JSON.stringify([names, totals]);
  const texture = useMemo(
    () =>
      canvasTexture(384, 512, (g) => {
        g.fillStyle = '#fbf7ea';
        g.fillRect(0, 0, 384, 512);
        g.fillStyle = '#2b2620';
        g.font = '700 40px system-ui, sans-serif';
        g.fillText('Punkte', 24, 86);
        const row = Math.min(70, 390 / Math.max(1, names.length));
        g.font = `600 ${Math.min(36, row * 0.62)}px system-ui, sans-serif`;
        names.forEach((name, i) => {
          const y = 118 + (i + 0.72) * row;
          g.textAlign = 'left';
          g.fillText(name.length > 12 ? `${name.slice(0, 11)}…` : name, 24, y);
          g.textAlign = 'right';
          g.fillText(String(totals[i] ?? 0), 360, y);
          g.fillRect(20, y + row * 0.22, 344, 2);
        });
      }),
    // `key` steht für Namen und Summen.
    [key],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group rotation={[-1.08, 0, 0]} position={[0, 1.6, 0]}>
      <mesh>
        <boxGeometry args={[3, 3.9, 0.14]} />
        <meshStandardMaterial color="#9a6a3c" roughness={0.7} />
      </mesh>
      <mesh position={[0, -0.08, 0.08]}>
        <planeGeometry args={[2.7, 3.6]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.8, 0.16]}>
        <boxGeometry args={[1.1, 0.34, 0.16]} />
        <meshStandardMaterial color="#b9c0c6" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

/** Rückt die Kamera so weit weg, dass alle gewählten Gegenstände ins Bild passen. */
function Rig({ width }: { width: number }) {
  const { camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    const cam = camera as PerspectiveCamera;
    const half = Math.tan(((cam.fov / 2) * Math.PI) / 180);
    const distance = Math.max(width / 2 / (half * (size.width / Math.max(1, size.height))), 2.9 / half) + 1;
    cam.position.set(0, 1 + distance * 0.62, distance * 0.78);
    cam.lookAt(0, 1, 0);
    cam.updateProjectionMatrix();
    invalidate();
  }, [camera, size, width, invalidate]);
  return null;
}

export default function HelperScene({ helpers, progress, names, totals, onDice, onGlass }: HelperSceneProps) {
  const dpr = useMemo(maxDpr, []);
  const { dice, glass, sheet } = helpers;
  const parts = [
    dice && { id: 'dice', width: Math.max(2.4, Math.min(3, dice.count) * 1.75) },
    glass && { id: 'glass', width: 2.5 },
    sheet && { id: 'sheet', width: 3.4 },
  ].filter((p) => !!p);
  const width = parts.reduce((sum, p) => sum + p.width, 0) + 0.4 * (parts.length - 1);
  let left = -width / 2;
  const at: Record<string, number> = {};
  for (const part of parts) {
    at[part.id] = left + part.width / 2;
    left += part.width + 0.4;
  }
  return (
    <Canvas frameloop="demand" dpr={dpr} camera={{ fov: 32 }} gl={{ powerPreference: 'low-power' }}>
      <Rig width={width + 0.6} />
      <color attach="background" args={['#24352b']} />
      <hemisphereLight args={['#fff6e0', '#3b2c1c', 1.4]} />
      <directionalLight position={[3, 8, 5]} intensity={1.6} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial color="#2f5d3a" roughness={1} />
      </mesh>
      {dice && (
        <group position={[at.dice!, 0, 0.3]}>
          <Dice dice={dice} onTap={onDice} />
        </group>
      )}
      {glass && (
        <group position={[at.glass!, 0, -0.2]}>
          <Hourglass glass={glass} progress={progress} onTap={onGlass} />
        </group>
      )}
      {sheet && (
        <group position={[at.sheet!, -0.9, 0.2]}>
          <Clipboard names={names} totals={totals} />
        </group>
      )}
    </Canvas>
  );
}

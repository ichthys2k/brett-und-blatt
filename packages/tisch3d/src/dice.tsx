/**
 * Würfel und Becher im Tisch-Baukasten (S3c #966, echte Physik #1456):
 * - Würfel tragen auf allen 6 Seiten Augen (gegenüberliegend Summe 7).
 * - Mit `simulateDice` (über `TableHost`) rollen sie physikalisch vorausberechnet und landen exakt auf dem
 *   von Engine/Server festgelegten Wert; gehaltene Würfel bleiben als Hindernisse an ihrer Position liegen.
 * - Ohne `simulateDice` (Fallback, `prefers-reduced-motion`, Physik aus) läuft die leichte Rollanimation.
 * - Bei Mäxle (`peek`) rollen die Würfel im Becher-Collider; „heimlich ansehen“ hebt den Becher nur lokal an.
 */
import type { DiceZone } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, Quaternion, SRGBColorSpace, Vector3, type Group } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ContactShadow } from './boards';
import { FigureModel } from './figures/FigureModel';
import { resolveFigureModel, type TableFigureSetId } from './figures/catalog';
import type { Vec3 } from './layout';

const GOLD = '#e6b450';
export const DIE = 0.05;
const ROLL_MS = 650;
const STEP = 1.6;
const PEEK_MS = 3500;

export type Quat4 = [number, number, number, number];

/** Aufgezeichnete Bahn eines einzelnen Würfels (kompatibel zu `@brett-und-blatt/physik3d/dice`). */
export interface DiceRollTrajectory {
  dt: number;
  delay: number;
  duration: number;
  positions: Float32Array;
  quaternions: Float32Array;
  count: number;
  endPosition: Vec3;
  endQuaternion: Quat4;
  still: boolean;
}

/** Anfrage an die Physik-Vorausrechnung für eine ganze Würfelzone. */
export interface DiceRollRequest {
  values: readonly number[];
  held: readonly boolean[];
  size: number;
  at: readonly [number, number];
  floorY: number;
  cup?: { at: readonly [number, number]; radius: number; height: number };
  arena?: { center: readonly [number, number]; halfX: number; halfZ: number };
  prevPositions?: readonly (Vec3 | undefined)[];
  prevQuaternions?: readonly (Quat4 | undefined)[];
}

export type DiceSimulator = (req: DiceRollRequest) => Promise<{ trajectories: DiceRollTrajectory[] } | null>;

/** Lage von Würfel i (Tischkoordinaten, Mitte der Unterseite). */
export function dieSpot(zone: DiceZone, i: number, floorY = 0): Vec3 {
  const size = zone.size ?? DIE;
  return [zone.at[0] + (i - (zone.values.length - 1) / 2) * size * STEP, floorY, zone.at[1]];
}

/**
 * Standard-Seitenbelegung für BoxGeometry (+X, −X, +Y, −Y, +Z, −Z):
 * 2, 5, 1, 6, 3, 4 (gegenüberliegende Seiten ergeben 7 – passend zu `W6_TARGETS` in `physik3d`).
 */
const W6_SIDES: readonly [number, number, number, number, number, number] = [2, 5, 1, 6, 3, 4];

const UP_Y = new Vector3(0, 1, 0);
const W6_DIR: Record<number, Vec3> = {
  1: [0, 1, 0],
  6: [0, -1, 0],
  2: [1, 0, 0],
  5: [-1, 0, 0],
  3: [0, 0, 1],
  4: [0, 0, -1],
};

function restingW6Quat(value: number | null): Quaternion {
  if (value === null || !W6_DIR[value]) return new Quaternion();
  const d = W6_DIR[value]!;
  return new Quaternion().setFromUnitVectors(new Vector3(d[0], d[1], d[2]), UP_Y);
}

const pipTextures = new Map<string, CanvasTexture>();
const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

/** Eine Würfelseite mit Augen (1–6), sonst mit Zahl bzw. „?“. */
function faceTexture(value: number | null, held: boolean): CanvasTexture {
  const key = `${value}:${held}`;
  const hit = pipTextures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = held ? '#f6e3a8' : '#fbf5e6';
  ctx.fillRect(0, 0, 128, 128);
  // Elfenbein: zum Rand hin etwas wärmer.
  const tone = ctx.createRadialGradient(56, 52, 10, 64, 64, 96);
  tone.addColorStop(0, 'rgba(255,255,255,0.35)');
  tone.addColorStop(1, 'rgba(150,100,40,0.18)');
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1d1510';
  const pips = value === null ? undefined : PIPS[value];
  if (pips)
    for (const [x, y] of pips) {
      // Eingelassene Augen: dunkle Mulde mit hellem Rand unten rechts; die Eins ist rot.
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(x * 128 + 1.5, y * 128 + 2, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = value === 1 ? '#8e1c14' : '#1d1510';
      ctx.beginPath();
      ctx.arc(x * 128, y * 128, value === 1 ? 15 : 11.5, 0, Math.PI * 2);
      ctx.fill();
    }
  else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 70px system-ui, sans-serif';
    ctx.fillText(value === null ? '?' : String(value), 64, 70);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  pipTextures.set(key, texture);
  return texture;
}

const dieGeometries = new Map<number, RoundedBoxGeometry>();

/** Würfel mit abgerundeten Kanten; behält die sechs Materialgruppen der Box. */
function dieGeometry(size: number): RoundedBoxGeometry {
  let geometry = dieGeometries.get(size);
  if (!geometry) dieGeometries.set(size, (geometry = new RoundedBoxGeometry(size, size, size, 4, size * 0.14)));
  return geometry;
}

const TMP_Q1 = new Quaternion();
const TMP_Q2 = new Quaternion();

function applyTrajAt(traj: DiceRollTrajectory, elapsedSec: number, g: Group, heldLift: number): boolean {
  const localT = elapsedSec - traj.delay;
  if (traj.count <= 1 || localT <= 0) {
    g.position.set(traj.positions[0]!, traj.positions[1]! + heldLift, traj.positions[2]!);
    g.quaternion.set(traj.quaternions[0]!, traj.quaternions[1]!, traj.quaternions[2]!, traj.quaternions[3]!);
    return traj.still || traj.count <= 1;
  }
  const f = localT / traj.dt;
  const maxIdx = traj.count - 1;
  if (f >= maxIdx) {
    const pOff = maxIdx * 3;
    const qOff = maxIdx * 4;
    g.position.set(traj.positions[pOff]!, traj.positions[pOff + 1]! + heldLift, traj.positions[pOff + 2]!);
    g.quaternion.set(traj.quaternions[qOff]!, traj.quaternions[qOff + 1]!, traj.quaternions[qOff + 2]!, traj.quaternions[qOff + 3]!);
    return true;
  }
  const i0 = Math.floor(f);
  const i1 = i0 + 1;
  const a = f - i0;
  const p0 = i0 * 3;
  const p1 = i1 * 3;
  g.position.set(
    traj.positions[p0]! + (traj.positions[p1]! - traj.positions[p0]!) * a,
    traj.positions[p0 + 1]! + (traj.positions[p1 + 1]! - traj.positions[p0 + 1]!) * a + heldLift,
    traj.positions[p0 + 2]! + (traj.positions[p1 + 2]! - traj.positions[p0 + 2]!) * a,
  );
  const q0 = i0 * 4;
  const q1 = i1 * 4;
  TMP_Q1.set(traj.quaternions[q0]!, traj.quaternions[q0 + 1]!, traj.quaternions[q0 + 2]!, traj.quaternions[q0 + 3]!);
  TMP_Q2.set(traj.quaternions[q1]!, traj.quaternions[q1 + 1]!, traj.quaternions[q1 + 2]!, traj.quaternions[q1 + 3]!);
  g.quaternion.copy(TMP_Q1).slerp(TMP_Q2, a);
  return false;
}

/** Ein einzelner Würfel; nutzt wahlweise eine vorausberechnete Physik-Bahn oder den leichten Fallback. */
export function DieMesh({
  value,
  position,
  size = DIE,
  held = false,
  lit = false,
  tick,
  trajectory,
  trajStartMs,
  onPress,
  hover,
}: {
  value: number | null;
  position: Vec3;
  size?: number;
  held?: boolean;
  lit?: boolean;
  tick?: string;
  /** Wenn gesetzt, wird diese Physik-Bahn in Weltkoordinaten abgespielt. */
  trajectory?: DiceRollTrajectory | null;
  trajStartMs?: number;
  onPress?: () => void;
  hover?: () => void;
}) {
  const outer = useRef<Group>(null);
  const born = useRef(-1);
  const seen = useRef(tick);
  const [on, setOn] = useState(false);

  const isStandardW6 = value !== null && value >= 1 && value <= 6;
  const restQ = useMemo(() => restingW6Quat(isStandardW6 ? value : null), [isStandardW6, value]);

  useEffect(() => {
    if (tick !== seen.current) {
      seen.current = tick;
      if (!held && value !== null && !trajectory) born.current = performance.now();
    }
  }, [tick, held, value, trajectory]);

  const shadow = useRef<Group>(null);
  useFrame(() => {
    const g = outer.current;
    if (g && shadow.current) shadow.current.position.set(g.position.x, position[1], g.position.z);
    if (!g) return;
    const heldLift = held ? 0.012 : 0;
    if (trajectory) {
      const elapsedSec = Math.max(0, (performance.now() - (trajStartMs ?? 0)) / 1000);
      applyTrajAt(trajectory, elapsedSec, g, heldLift);
      return;
    }
    const k = born.current < 0 ? 0 : Math.max(0, 1 - (performance.now() - born.current) / ROLL_MS);
    if (k === 0) {
      born.current = -1;
      g.position.set(position[0], position[1] + size / 2 + heldLift, position[2]);
      g.quaternion.copy(restQ);
      return;
    }
    g.position.set(
      position[0],
      position[1] + size / 2 + heldLift + Math.abs(Math.sin((1 - k) * Math.PI * 3)) * 0.06 * k,
      position[2],
    );
    g.rotation.set(k * 7, k * 9, k * 5);
  });

  const baseColor = held ? '#f6e3a8' : '#fbf5e6';
  const emColor = lit || on ? GOLD : '#000000';
  const emIntensity = lit ? (on ? 0.45 : 0.25) : 0;

  return (
    <>
    <group ref={shadow} position={position}>
      <ContactShadow radius={size * 0.85} opacity={0.55} />
    </group>
    <group
      ref={outer}
      position={trajectory ? undefined : [position[0], position[1] + size / 2 + (held ? 0.012 : 0), position[2]]}
      onClick={
        onPress
          ? (e) => {
              e.stopPropagation();
              onPress();
            }
          : undefined
      }
      onPointerOver={(e) => {
        if (!onPress) return;
        e.stopPropagation();
        setOn(true);
        hover?.();
      }}
      onPointerOut={() => setOn(false)}
      userData={{ label: value === null ? 'Würfel' : `Würfel ${value}` }}
    >
      {/* Reihenfolge der Seiten bei BoxGeometry: +x (2), −x (5), +y (1), −y (6), +z (3), −z (4) */}
      <mesh geometry={dieGeometry(size)}>
        {isStandardW6 ? (
          W6_SIDES.map((faceVal, idx) => (
            <meshStandardMaterial
              key={idx}
              attach={`material-${idx}`}
              map={faceTexture(faceVal, held)}
              roughness={0.35}
              emissive={emColor}
              emissiveIntensity={emIntensity}
            />
          ))
        ) : (
          <>
            <meshStandardMaterial attach="material-0" color={baseColor} roughness={0.35} emissive={emColor} emissiveIntensity={emIntensity} />
            <meshStandardMaterial attach="material-1" color={baseColor} roughness={0.35} emissive={emColor} emissiveIntensity={emIntensity} />
            <meshStandardMaterial attach="material-2" map={faceTexture(value, held)} roughness={0.35} emissive={lit ? GOLD : '#000000'} emissiveIntensity={lit ? 0.2 : 0} />
            <meshStandardMaterial attach="material-3" color={baseColor} roughness={0.35} />
            <meshStandardMaterial attach="material-4" color={baseColor} roughness={0.35} emissive={emColor} emissiveIntensity={emIntensity} />
            <meshStandardMaterial attach="material-5" color={baseColor} roughness={0.35} emissive={emColor} emissiveIntensity={emIntensity} />
          </>
        )}
      </mesh>
    </group>
    </>
  );
}

/**
 * Eine komplette Würfelzone (`DiceZone`): simuliert alle nicht gehaltenen Würfel bei jedem `tick`-Wechsel
 * gemeinsam über `simulateDice`, behält Endlagen gehaltener Würfel bei und hebt bei Mäxle (`peek`)
 * den Becher lokal an.
 */
export function DiceZoneGroup({
  zone,
  floorY = 0,
  simulateDice,
  figureSet,
  litAt,
  onPressAt,
  hover,
  onRoll,
}: {
  zone: DiceZone;
  floorY?: number;
  simulateDice?: DiceSimulator;
  figureSet?: TableFigureSetId;
  litAt: (i: number) => boolean;
  onPressAt: (i: number) => (() => void) | undefined;
  hover?: () => void;
  /** Ein Wurf beginnt zu rollen (für den Würfelklang). */
  onRoll?: () => void;
}) {
  const size = zone.size ?? DIE;
  const [rollState, setRollState] = useState<{
    trajectories: (DiceRollTrajectory | null)[];
    startMs: number;
  } | null>(null);
  const lastTick = useRef<string | undefined>(undefined);
  const lastEndPos = useRef<(Vec3 | undefined)[]>([]);
  const lastEndQuat = useRef<(Quat4 | undefined)[]>([]);
  const simRef = useRef(simulateDice);
  simRef.current = simulateDice;
  const onRollRef = useRef(onRoll);
  onRollRef.current = onRoll;

  // Bei Mäxle (`peek`): eigener Becher öffnet nach Wurf kurz und lässt sich jederzeit lokal anheben.
  const [peekOpen, setPeekOpen] = useState(true);
  useEffect(() => {
    if (!zone.peek) return;
    setPeekOpen(true);
    const t = setTimeout(() => setPeekOpen(false), PEEK_MS);
    return () => clearTimeout(t);
  }, [zone.peek, zone.tick]);
  useEffect(() => {
    if (!zone.peek || !peekOpen) return;
    const t = setTimeout(() => setPeekOpen(false), PEEK_MS);
    return () => clearTimeout(t);
  }, [zone.peek, peekOpen]);

  const valuesKey = zone.values.join(',');
  const heldKey = (zone.held ?? []).map((h) => (h ? '1' : '0')).join('');

  useEffect(() => {
    if (zone.covered) {
      setRollState(null);
      return;
    }
    const sim = simRef.current;
    const numericAll = zone.values.length > 0 && zone.values.every((v): v is number => v !== null);
    if (!sim || !numericAll) {
      setRollState(null);
      lastTick.current = zone.tick;
      return;
    }
    if (zone.tick !== undefined && zone.tick === lastTick.current) return;
    lastTick.current = zone.tick;

    let cancelled = false;
    const held = zone.values.map((_, i) => Boolean(zone.held?.[i]));
    // Wenn alle Würfel gehalten sind, nichts neu simulieren.
    if (held.every(Boolean)) return;

    const prevPos = zone.values.map((_, i) => {
      if (lastEndPos.current[i]) return lastEndPos.current[i];
      const sp = dieSpot(zone, i, floorY);
      return [sp[0], sp[1] + size / 2, sp[2]] as Vec3;
    });
    const prevQuat = zone.values.map((v, i) => {
      if (lastEndQuat.current[i]) return lastEndQuat.current[i];
      const q = restingW6Quat(v);
      return [q.x, q.y, q.z, q.w] as Quat4;
    });

    const cup = zone.peek ? { at: zone.at, radius: 0.064, height: 0.09 } : undefined;
    // Arena begrenzt den Wurf passend zum Spiel (Ludo eng in der Brettmitte, Kniffel etwas breiter).
    const halfSpan = zone.values.length === 1 ? 0.1 : Math.max(0.18, zone.values.length * size * 0.9);
    const arena = cup ? undefined : { center: zone.at, halfX: halfSpan, halfZ: Math.max(0.1, halfSpan * 0.72) };

    void sim({
      values: zone.values as number[],
      held,
      size,
      at: zone.at,
      floorY,
      cup,
      arena,
      prevPositions: prevPos,
      prevQuaternions: prevQuat,
    })
      .then((res) => {
        if (cancelled || !res) return;
        res.trajectories.forEach((t, i) => {
          lastEndPos.current[i] = t.endPosition;
          lastEndQuat.current[i] = t.endQuaternion;
        });
        setRollState({ trajectories: res.trajectories, startMs: performance.now() });
        onRollRef.current?.();
      })
      .catch(() => {
        if (!cancelled) setRollState(null);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zone.tick, zone.covered, valuesKey, heldKey, floorY, size, Boolean(simulateDice)]);

  // Verdeckt (Mäxle bei den anderen): umgedrehter Becher bleibt unten über den Würfeln.
  if (zone.covered) {
    return <CupMesh position={[zone.at[0], floorY, zone.at[1]]} covering />;
  }

  const diceNodes = zone.values.map((value, i) => (
    <DieMesh
      key={`${zone.id}-${i}`}
      value={value}
      position={dieSpot(zone, i, floorY)}
      size={size}
      held={zone.held?.[i]}
      lit={litAt(i)}
      tick={zone.tick}
      trajectory={rollState?.trajectories[i] ?? null}
      trajStartMs={rollState?.startMs}
      onPress={onPressAt(i)}
      hover={hover}
    />
  ));

  if (zone.peek && zone.values.some((v) => v !== null)) {
    return (
      <group>
        <group
          onClick={(e) => {
            if (!peekOpen) return;
            e.stopPropagation();
            setPeekOpen(false);
          }}
        >
          {diceNodes}
        </group>
        <PeekCup
          position={[zone.at[0], floorY, zone.at[1]]}
          open={peekOpen}
          figureSet={figureSet}
          onToggle={() => setPeekOpen((o) => !o)}
          hover={hover}
        />
      </group>
    );
  }

  return <>{diceNodes}</>;
}

/** Becher über eigenen Mäxle-Würfeln: hebt sich beim „heimlich ansehen“ sanft an und senkt sich wieder ab. */
function PeekCup({ position, open, figureSet, onToggle, hover }: { position: Vec3; open: boolean; figureSet?: TableFigureSetId; onToggle: () => void; hover?: () => void }) {
  const g = useRef<Group>(null);
  const progress = useRef(open ? 1 : 0);
  useFrame((_, delta) => {
    const target = open ? 1 : 0;
    const step = Math.min(1, delta * 7);
    progress.current += (target - progress.current) * step;
    const grp = g.current;
    if (!grp) return;
    const p = progress.current;
    // Beim Anheben schwebt der Becher nach oben und leicht nach hinten/gekippt weg.
    grp.position.set(position[0], position[1] + p * 0.11, position[2] - p * 0.07);
    grp.rotation.set(-p * 0.45, 0, 0);
  });
  return (
    <group ref={g} position={position}>
      <CupMesh position={[0, 0, 0]} covering lit={!open} figureSet={figureSet} onPress={onToggle} hover={hover} />
    </group>
  );
}

/** Würfelbecher; `covering`: steht umgedreht über den Würfeln. Nutzt `dice.becher` aus dem Katalog (#1468). */
export function CupMesh({ position, lit = false, covering = false, figureSet, onPress, hover }: { position: Vec3; lit?: boolean; covering?: boolean; figureSet?: TableFigureSetId; onPress?: () => void; hover?: () => void }) {
  const [on, setOn] = useState(false);
  const h = covering ? 0.095 : 0.105;
  const modelSpec = resolveFigureModel('dice.becher', figureSet ?? 'models');
  const fallback = (
    <mesh position={[0, h / 2, 0]} rotation={covering ? [Math.PI, 0, 0] : [0, 0, 0]}>
      <cylinderGeometry args={[covering ? 0.075 : 0.05, covering ? 0.06 : 0.062, h, 28, 1, !covering]} />
      <meshStandardMaterial color="#5a3b22" roughness={0.6} emissive={lit ? GOLD : '#000000'} emissiveIntensity={lit ? (on ? 0.45 : 0.25) : 0} side={2} />
    </mesh>
  );
  return (
    <group
      position={position}
      onClick={
        onPress
          ? (e) => {
              e.stopPropagation();
              onPress();
            }
          : undefined
      }
      onPointerOver={(e) => {
        if (!onPress) return;
        e.stopPropagation();
        setOn(true);
        hover?.();
      }}
      onPointerOut={() => setOn(false)}
      userData={{ label: covering ? 'Becher anheben' : 'Würfeln' }}
    >
      {modelSpec ? (
        <group position={[0, covering ? h : 0, 0]} rotation={covering ? [Math.PI, 0, 0] : [0, 0, 0]}>
          <FigureModel spec={modelSpec} targetHeight={h} color="#ffffff" glow={lit && on} fallback={fallback} />
        </group>
      ) : (
        fallback
      )}
    </group>
  );
}

/** Glocke (Obstglocke): Messingkuppel auf einem Fuß mit Knopf; läutet beim Antippen. */
export function BellMesh({ position, lit = false, onPress, hover }: { position: Vec3; lit?: boolean; onPress?: () => void; hover?: () => void }) {
  const [on, setOn] = useState(false);
  const glow = lit || on;
  return (
    <group
      position={position}
      scale={on && onPress ? 1.08 : 1}
      onClick={
        onPress
          ? (e) => {
              e.stopPropagation();
              onPress();
            }
          : undefined
      }
      onPointerOver={(e) => {
        if (!onPress) return;
        e.stopPropagation();
        setOn(true);
        hover?.();
      }}
      onPointerOut={() => setOn(false)}
      userData={{ label: 'Glocke läuten' }}
    >
      <mesh position={[0, 0.006, 0]}>
        <cylinderGeometry args={[0.05, 0.055, 0.012, 32]} />
        <meshStandardMaterial color="#5a3b22" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.032, 0]}>
        <sphereGeometry args={[0.042, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={glow ? '#ffd76a' : '#d9a441'} metalness={0.7} roughness={0.28} emissive={glow ? GOLD : '#000000'} emissiveIntensity={glow ? 0.35 : 0} />
      </mesh>
      <mesh position={[0, 0.078, 0]}>
        <sphereGeometry args={[0.008, 14, 10]} />
        <meshStandardMaterial color="#d9a441" metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  );
}

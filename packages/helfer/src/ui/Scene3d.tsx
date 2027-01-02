/*
 * Der Helfertisch in 3D: Würfel, Sanduhr mit rieselndem Sand, Klemmbrett mit dem Punktestand, Münze, Startzeiger,
 * Lebenssäulen, Glücksrad und Reihenfolge. Nur Darstellung –
 * Wurf, Uhr und Punkte kommen aus dem Spielstand. Wird erst beim Anzeigen nachgeladen (three.js).
 */
import { poseAt, type DieThrow } from '@brett-und-blatt/dice3d/motion';
import { buildDieShape, restHeight, restingQuaternion, type DieShape } from '@brett-und-blatt/dice3d/shapes';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, DoubleSide, Group, Matrix4, Mesh, PerspectiveCamera, Quaternion, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { WHEEL_TABLES, type HelperState } from '../index';

export interface HelperSceneProps {
  helpers: HelperState;
  /** Anteil des durchgelaufenen Sands (0 bis 1). */
  progress: number;
  names: readonly string[];
  totals: readonly number[];
  onDice: () => void;
  onGlass: () => void;
  onCoin: () => void;
  onStarter: () => void;
  onWheel: () => void;
  onTurns: () => void;
  /** Platz, der laut Reihenfolge dran ist. */
  turn: number | null;
  active: readonly boolean[];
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

function Hourglass({ glass, progress, onTap }: { glass: NonNullable<HelperState['glass']>; progress: number; onTap?: () => void }) {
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

function Coin({ coin, onTap }: { coin: NonNullable<HelperState['coin']>; onTap: () => void }) {
  const group = useRef<Group>(null);
  const seen = useRef(coin.flips);
  const t = useRef(1);
  const faces = useMemo(
    () =>
      ['Kopf', 'Zahl'].map((text) =>
        canvasTexture(256, 256, (g) => {
          g.fillStyle = '#e7b93c';
          g.fillRect(0, 0, 256, 256);
          g.strokeStyle = g.fillStyle = '#6d4c0c';
          g.lineWidth = 10;
          g.beginPath();
          g.arc(128, 128, 104, 0, Math.PI * 2);
          g.stroke();
          g.font = '800 74px system-ui, sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(text, 128, 132);
        }),
      ),
    [],
  );
  useEffect(() => () => faces.forEach((f) => f.dispose()), [faces]);
  const rest = coin.heads === false ? Math.PI : 0;
  useLayoutEffect(() => {
    if (coin.flips !== seen.current && !calm()) t.current = 0;
    seen.current = coin.flips;
  }, [coin.flips]);
  useFrame(({ invalidate }, dt) => {
    if (!group.current) return;
    if (t.current < 1) invalidate();
    t.current = Math.min(1, t.current + Math.min(dt, 0.05) / 1);
    const u = t.current;
    group.current.position.y = 0.13 + 16 * 0.2 * u * (1 - u);
    group.current.rotation.x = rest + (1 - u) * (1 - u) * Math.PI * 8;
  });
  return (
    <group ref={group} onClick={onTap}>
      <mesh>
        <cylinderGeometry args={[1.05, 1.05, 0.2, 40]} />
        <meshStandardMaterial color="#c9962a" metalness={0.5} roughness={0.35} />
      </mesh>
      {faces.map((map, i) => (
        <mesh key={i} position={[0, i ? -0.105 : 0.105, 0]} rotation={[i ? Math.PI / 2 : -Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.02, 40]} />
          <meshBasicMaterial map={map} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Scheibe mit den Namen und einem Zeiger, der auf den ausgelosten Platz zeigt. */
function Starter({ starter, names, onTap }: { starter: NonNullable<HelperState['starter']>; names: readonly string[]; onTap: () => void }) {
  const needle = useRef<Group>(null);
  const seen = useRef(starter.picks);
  const t = useRef(1);
  const key = JSON.stringify(names);
  const texture = useMemo(
    () =>
      canvasTexture(512, 512, (g) => {
        g.fillStyle = '#fbf7ea';
        g.fillRect(0, 0, 512, 512);
        g.fillStyle = '#2b2620';
        g.font = `700 ${names.length > 5 ? 34 : 44}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        names.forEach((name, i) => {
          const a = (i / names.length) * Math.PI * 2;
          g.fillText(name.length > 9 ? `${name.slice(0, 8)}…` : name, 256 + Math.sin(a) * 175, 256 - Math.cos(a) * 185);
        });
      }),
    // `key` steht für die Namen.
    [key],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  // Platz 0 liegt hinten (−Z), weiter im Uhrzeigersinn.
  const angle = -((starter.seat ?? 0) / names.length) * Math.PI * 2;
  useLayoutEffect(() => {
    if (starter.picks !== seen.current && !calm()) t.current = 0;
    seen.current = starter.picks;
  }, [starter.picks]);
  useFrame(({ invalidate }, dt) => {
    if (!needle.current) return;
    if (t.current < 1) invalidate();
    t.current = Math.min(1, t.current + Math.min(dt, 0.05) / 1.4);
    needle.current.rotation.y = angle + Math.pow(1 - t.current, 3) * Math.PI * 6;
  });
  return (
    <group onClick={onTap}>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[1.9, 1.9, 0.16, 48]} />
        <meshStandardMaterial color="#9a6a3c" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.75, 48]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {starter.seat !== null && (
        <group ref={needle} position={[0, 0.3, 0]}>
          <mesh position={[0, 0, -0.5]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.24, 1.1, 16]} />
            <meshStandardMaterial color="#c0392b" />
          </mesh>
        </group>
      )}
      <mesh position={[0, 0.34, 0]}>
        <sphereGeometry args={[0.2, 16, 12]} />
        <meshStandardMaterial color="#b9c0c6" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

/** Je Platz eine Säule, so hoch wie die Lebenspunkte; bei 0 bleibt ein grauer Stein. */
function Life({ life, names }: { life: NonNullable<HelperState['life']>; names: readonly string[] }) {
  return (
    <>
      {life.points.map((points, seat) => (
        <Tower key={seat} x={(seat - (life.points.length - 1) / 2) * 1.5} points={points} share={Math.min(1.5, points / life.start)} name={names[seat] ?? ''} />
      ))}
    </>
  );
}

function Tower({ x, points, share, name }: { x: number; points: number; share: number; name: string }) {
  const texture = useMemo(
    () =>
      canvasTexture(192, 192, (g) => {
        g.fillStyle = points === 0 ? '#c9c4bc' : '#fbf7ea';
        g.fillRect(0, 0, 192, 192);
        g.fillStyle = points === 0 ? '#8c1d18' : '#2b2620';
        g.textAlign = 'center';
        g.font = '800 92px system-ui, sans-serif';
        g.fillText(String(points), 96, 108);
        g.font = '700 34px system-ui, sans-serif';
        g.fillText(name.length > 9 ? `${name.slice(0, 8)}…` : name, 96, 166);
      }),
    [points, name],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  const height = points === 0 ? 0.14 : 0.25 + share * 1.9;
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, height / 2, -0.3]}>
        <cylinderGeometry args={[0.45, 0.5, height, 24]} />
        <meshStandardMaterial color={points === 0 ? '#77726b' : '#c0392b'} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.46, 0.75]} rotation={[-0.9, 0, 0]}>
        <planeGeometry args={[1.35, 1.35]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

const SEGMENTS = ['#e4574c', '#f29d38', '#f2cf4a', '#6fae5a', '#4e8fc9', '#9a6fc0'];

function Wheel({ wheel, onTap, own, spinOnMount = false }: { wheel: NonNullable<HelperState['wheel']>; onTap?: () => void; own?: readonly string[]; spinOnMount?: boolean }) {
  const disc = useRef<Group>(null);
  const seen = useRef(spinOnMount ? -1 : wheel.spins);
  const t = useRef(1);
  const entries = own ?? WHEEL_TABLES[wheel.table]?.entries ?? [];
  // Eigene Felder (Buchstabenrad): größere Schrift und kürzerer Dreh, es ist klein im Bild.
  const size = own ? 58 : 40;
  const seconds = own ? 1.2 : 1.8;
  const texture = useMemo(
    () =>
      canvasTexture(512, 512, (g) => {
        const step = (Math.PI * 2) / entries.length;
        entries.forEach((entry, i) => {
          g.save();
          g.translate(256, 256);
          g.rotate(i * step);
          g.fillStyle = SEGMENTS[i % SEGMENTS.length]!;
          g.beginPath();
          g.moveTo(0, 0);
          g.arc(0, 0, 256, -Math.PI / 2, -Math.PI / 2 + step);
          g.fill();
          g.rotate(step / 2);
          g.fillStyle = '#1d1a16';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          // Kurze Einträge aufrecht am Rand, lange Wörter entlang der Speiche.
          if (entry.length <= 2) {
            g.font = `800 ${size}px system-ui, sans-serif`;
            g.fillText(entry, 0, -210);
          } else {
            g.font = '700 32px system-ui, sans-serif';
            g.translate(0, -148);
            g.rotate(-Math.PI / 2);
            g.fillText(entry, 0, 0);
          }
          g.restore();
        });
      }),
    [entries.join('|')],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  const angle = wheel.index === null ? 0 : ((wheel.index + 0.5) / entries.length) * Math.PI * 2;
  useLayoutEffect(() => {
    if (wheel.spins !== seen.current && !calm()) t.current = 0;
    seen.current = wheel.spins;
  }, [wheel.spins]);
  useFrame(({ invalidate }, dt) => {
    if (!disc.current) return;
    if (t.current < 1) invalidate();
    t.current = Math.min(1, t.current + Math.min(dt, 0.05) / seconds);
    disc.current.rotation.y = angle - Math.pow(1 - t.current, 3) * Math.PI * 8;
  });
  return (
    <group onClick={onTap}>
      <group ref={disc}>
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[1.9, 1.9, 0.2, 48]} />
          <meshStandardMaterial color="#7a4a24" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.21, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.8, 48]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.3, 0]}>
          <sphereGeometry args={[0.22, 16, 12]} />
          <meshStandardMaterial color="#b9c0c6" metalness={0.6} roughness={0.35} />
        </mesh>
      </group>
      {/* Fester Zeiger am hinteren Rand. */}
      <mesh position={[0, 0.5, -1.85]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.24, 0.7, 16]} />
        <meshStandardMaterial color="#fbf7ea" />
      </mesh>
    </group>
  );
}

/** Spielsteine in Reihenfolge; wer dran ist, steht erhöht auf einem goldenen Sockel. Davor die Runde. */
function Turns({ order, round, turn, names, onTap }: { order: readonly number[]; round: number; turn: number; names: readonly string[]; onTap: () => void }) {
  return (
    <group onClick={onTap}>
      {order.map((seat, i) => {
        const now = seat === turn;
        return (
          <group key={seat} position={[(i - (order.length - 1) / 2) * 1.5, 0, 0]}>
            <mesh position={[0, now ? 0.35 : 0.04, -0.3]}>
              <cylinderGeometry args={[0.55, 0.6, now ? 0.7 : 0.08, 24]} />
              <meshStandardMaterial color={now ? '#e7b93c' : '#7a4a24'} roughness={0.5} />
            </mesh>
            <mesh position={[0, now ? 1.15 : 0.5, -0.3]}>
              <coneGeometry args={[0.38, 0.9, 20]} />
              <meshStandardMaterial color={SEGMENTS[seat % SEGMENTS.length]!} roughness={0.5} />
            </mesh>
            <Tile lines={[names[seat] ?? '']} position={[0, 0.3, 0.7]} />
          </group>
        );
      })}
      <Tile lines={[`Runde ${round}`]} position={[0, 0.3, 1.9]} />
    </group>
  );
}

function Tile({ lines, position }: { lines: readonly string[]; position: [number, number, number] }) {
  const key = JSON.stringify(lines);
  const texture = useMemo(
    () =>
      canvasTexture(192, 96 * lines.length, (g) => {
        g.fillStyle = '#fbf7ea';
        g.fillRect(0, 0, 192, 96 * lines.length);
        g.fillStyle = '#2b2620';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '700 36px system-ui, sans-serif';
        lines.forEach((line, i) => g.fillText(line.length > 9 ? `${line.slice(0, 8)}…` : line, 96, 48 + i * 96));
      }),
    // `key` steht für die Zeilen.
    [key],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={position} rotation={[-0.9, 0, 0]}>
      <planeGeometry args={[1.35, 0.68 * lines.length]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

/** Rückt die Kamera so weit weg, dass alle gewählten Gegenstände ins Bild passen. */
function Rig({ width, rows, min = 1.2 + rows * 1.7, aim = 1 }: { width: number; rows: number; min?: number; aim?: number }) {
  const { camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    const cam = camera as PerspectiveCamera;
    const half = Math.tan(((cam.fov / 2) * Math.PI) / 180);
    const distance = Math.max(width / 2 / (half * (size.width / Math.max(1, size.height))), min / half) + 1;
    cam.position.set(0, aim + distance * 0.62, distance * 0.78);
    cam.lookAt(0, aim, 0);
    cam.updateProjectionMatrix();
    invalidate();
  }, [camera, size, width, min, aim, invalidate]);
  return null;
}

/** Nur zum Ansehen, für Spiele mit eigenem Zufall und eigener Frist: ein Rad mit eigenen Feldern und dazu die Sanduhr. */
export function ShowScene({ entries, index, spins, glass, progress }: { entries: readonly string[]; index: number; spins: number; glass?: NonNullable<HelperState['glass']>; progress: number }) {
  const dpr = useMemo(maxDpr, []);
  return (
    <Canvas frameloop="demand" dpr={dpr} camera={{ fov: 32 }} gl={{ powerPreference: 'low-power' }}>
      <Rig width={glass ? 6.6 : 4} rows={1} min={glass ? 2.4 : 1.6} aim={glass ? 1.25 : 0.2} />
      <color attach="background" args={['#24352b']} />
      <hemisphereLight args={['#fff6e0', '#3b2c1c', 1.4]} />
      <directionalLight position={[3, 8, 5]} intensity={1.6} />
      <group position={[glass ? -1.2 : 0, 0, 0]}>
        <Wheel wheel={{ table: '', index, spins }} own={entries} spinOnMount />
      </group>
      {glass && (
        <group position={[2.05, 0, 0]}>
          <Hourglass glass={glass} progress={progress} />
        </group>
      )}
    </Canvas>
  );
}

export default function HelperScene({ helpers, progress, names, totals, onDice, onGlass, onCoin, onStarter, onWheel, onTurns, turn, active }: HelperSceneProps) {
  const dpr = useMemo(maxDpr, []);
  const { dice, glass, sheet, life, coin, starter, wheel, turns } = helpers;
  const order = turns?.order.filter((seat) => active[seat]) ?? [];
  const parts = [
    dice && { id: 'dice', width: Math.max(2.4, Math.min(3, dice.count) * 1.75) },
    glass && { id: 'glass', width: 2.5 },
    sheet && { id: 'sheet', width: 3.4 },
    coin && { id: 'coin', width: 2.4 },
    starter && { id: 'starter', width: 4 },
    life && { id: 'life', width: life.points.length * 1.5 },
    wheel && { id: 'wheel', width: 4 },
    turns && { id: 'turns', width: Math.max(1.6, order.length * 1.5) },
  ].filter((p) => !!p);
  const total = (list: typeof parts) => list.reduce((sum, p) => sum + p.width, 0) + 0.4 * Math.max(0, list.length - 1);
  // Wird es zu breit, liegen die Sachen in bis zu drei Reihen hintereinander.
  const wanted = Math.min(3, Math.ceil(total(parts) / 11), parts.length);
  const aim = total(parts) / Math.max(1, wanted);
  const rows: (typeof parts)[] = [[]];
  for (const part of parts) {
    const row = rows[rows.length - 1]!;
    if (row.length && rows.length < wanted && total(row) + part.width / 2 > aim) rows.push([part]);
    else row.push(part);
  }
  const at: Record<string, [number, number]> = {};
  rows.forEach((row, r) => {
    let left = -total(row) / 2;
    for (const part of row) {
      at[part.id] = [left + part.width / 2, (r - (rows.length - 1) / 2) * 4.8];
      left += part.width + 0.4;
    }
  });
  const width = Math.max(...rows.map(total));
  const place = (id: string, dy = 0, dz = 0): [number, number, number] => [at[id]![0], dy, at[id]![1] + dz];
  return (
    <Canvas frameloop="demand" dpr={dpr} camera={{ fov: 32 }} gl={{ powerPreference: 'low-power' }}>
      <Rig width={width + 0.6} rows={rows.length} />
      <color attach="background" args={['#24352b']} />
      <hemisphereLight args={['#fff6e0', '#3b2c1c', 1.4]} />
      <directionalLight position={[3, 8, 5]} intensity={1.6} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial color="#2f5d3a" roughness={1} />
      </mesh>
      {dice && (
        <group position={place('dice', 0, 0.3)}>
          <Dice dice={dice} onTap={onDice} />
        </group>
      )}
      {glass && (
        <group position={place('glass', 0, -0.2)}>
          <Hourglass glass={glass} progress={progress} onTap={onGlass} />
        </group>
      )}
      {sheet && (
        <group position={place('sheet', -0.9, 0.2)}>
          <Clipboard names={names} totals={totals} />
        </group>
      )}
      {coin && (
        <group position={place('coin', 0, 0.3)}>
          <Coin coin={coin} onTap={onCoin} />
        </group>
      )}
      {starter && (
        <group position={place('starter')}>
          <Starter starter={starter} names={names} onTap={onStarter} />
        </group>
      )}
      {wheel && (
        <group position={place('wheel')}>
          <Wheel wheel={wheel} onTap={onWheel} />
        </group>
      )}
      {turns && turn !== null && (
        <group position={place('turns', 0, -0.4)}>
          <Turns order={order} round={turns.round} turn={turn} names={names} onTap={onTurns} />
        </group>
      )}
      {life && (
        <group position={place('life')}>
          <Life life={life} names={names} />
        </group>
      )}
    </Canvas>
  );
}

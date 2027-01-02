/**
 * 3D-Modus der Web-App (Tisch-Baukasten S2, #965): zeichnet die Tischbeschreibung eines Spiels mit
 * `packages/tisch3d`. Wird erst beim Einschalten nachgeladen (three.js).
 * - Kamera „Tischblick“ vom eigenen Platz: rechte Maustaste bzw. zwei Finger drehen, Rad bzw. Spreizen
 *   zoomt, Doppelklick stellt zurück.
 * - Spielen: Klick bzw. Tippen auf Ziele, Steine ziehen und ablegen.
 * - Steuerkreuz und Pfeiltasten: Der Fokus springt räumlich zum nächsten Ziel, A bzw. Eingabe tippt an.
 * - Bildschirmleser: unsichtbare Zugliste mit den Zugtexten (`describeMove`).
 */
import { FLUSH_BEFORE_MS, pendingEntries, sameValue, baseGameId, isCard, isQuizHullId, parseFractionEntry, spotKey, withSet, type EntryZone, type FigureSpec, type GameEvent, type QuizView, type TableFocus, type Spot, type TableOf, type TableQuestion, type TableSpec } from '@brett-und-blatt/engine';
import { Knockable, knockStore, stepSpringGrab, type SpringGrabState } from '@brett-und-blatt/physik3d/light';
import { FullscreenIcon, SchlichtContext, TableHostProvider, TableView, signOnly, gameHasFigureModels, useBackdrop, useFullscreen3D, fitView, type BackdropCamera, type DiceRollRequest, type DiceSimulator, type GrabHandle, type GrabOptions, type TableFigureSetId, type TableHost, type TableIntent, type TableIntents, type Vec3, backdropsForKind } from '@brett-und-blatt/tisch3d';
import '../../lib/kulissenBoden';
import { GrafikRegler, grafikStand, schattenVertraeglich, useGrafikDpr } from '@brett-und-blatt/welt3d/grafik';
import { RACK_Z } from '@brett-und-blatt/tisch3d/layout';
import { setBoard3D, math, QuestionBody, QuizDock, setTable3DFigureSet, SpeakButton, useSpokenParts, useCardCosmetics, useInputIntent, useInspect, usePhysics3DActive, useTable3DFigureSet, type CardCosmetics, type InspectContent } from '@brett-und-blatt/ui';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Component, Suspense, createContext, lazy, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CanvasTexture, Plane, Raycaster, SRGBColorSpace, Vector2, Vector3, type Group } from 'three';
import { reportError } from '../../lib/errorReport';
import { playImpact } from '../../lib/impactSound';
import { sound } from '../../lib/sound';
import { loadTable } from './tables';
import { HandBar } from './HandBar';
import './formulaPainter';
import { useTablePointers, type TablePointers } from './pointers';
import { useAutoFraming } from './autoFraming';
import { useSchauplatz } from '../../lib/useSchauplatz';
import { hatEntwurf, ladeEntwurf } from '../../lib/kulisseStore';
import { setzeKulisse, useKulisseWahl } from '../../lib/kulisseWahl';

/** Physik-Welt (Rapier/WASM) erst bei Bedarf im 3D-Modus nachladen (#1455). */
const LazyPhysicsTable = lazy(() => import('@brett-und-blatt/physik3d'));

class PhysicsErrorBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    reportError(error);
    this.props.onError();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

export interface Table3DProps {
  /** Frist, deren Restzeit über dem Tisch steht. */
  deadline?: number | null;
  gameId: string;
  view: unknown;
  legalMoves: readonly unknown[];
  /** Vorschlag des Tipp-Knopfs: Die Stellen seines Wegs bekommen einen goldenen Ring. */
  hint?: unknown;
  /** Platz, dessen Züge gerade gelten (für den eigenen Vorrat); null = nur zuschauen. */
  seat: number | null;
  onMove: (move: unknown) => void;
  labels: readonly string[];
  /** Kulisse ausdrücklich wählen (Schauseite #1498, später Auswahl der Spielerin bzw. des Spielers); sonst Zuordnung. */
  backdropChoice?: string | null;
  /** Meldet etwa einmal je Sekunde Zeichenaufrufe, Dreiecke und Punktlichter der Szene (Schauseite). */
  onStats?: (stats: SceneStats) => void;
  /** „Begleiter am Tisch“ (#1583): Spielfigur je Platz; Spiele mit Besitzer-Steinen zeigen dort das Passtier in 3D. */
  seatFigures?: readonly (FigureSpec | null | undefined)[];
  /** Fassungen „Mit Fragen“ (#2216): wessen Frage über dem Tisch steht (auch außer der Reihe), wer dran ist und die Namen. */
  quiz?: { seat: number | null; activeSeat: number | null; seatNames: readonly string[] };
  /** Ereignisse des letzten Zugs für den Bewegungsplan der Karten. */
  events?: readonly GameEvent[];
  /** Zeiger am Spieltisch (nur online): eigene Stelle senden, die der anderen zeigen. */
  pointers?: TablePointers;
  /** Knopf oben links, der aus dem Spiel führt (zurück in die Stadt, ins Menü, vom Tisch). */
  leave?: { label: string; onLeave: () => void };
  /** Die Mitspieler (Plättchen wie in der flachen Ansicht), im Vollbild oben über dem Tisch. */
  players?: ReactNode;
  /** Eigene Leiste des Spiels (`GameUi.Hud3D`) statt der allgemeinen Handleiste. */
  hud?: ReactNode;
  /** Das Spiel zeichnet seine Handkarten selbst (`GameUi.HandCard3D`). */
  handCard?: (card: string) => ReactNode;
  /** Großansicht einer Figur auf dem Tisch (`GameUi.figureInspect`). */
  figureInspect?: (figure: string, cosmetics: CardCosmetics) => InspectContent | undefined;
}

/** Kennzahlen einer gezeichneten Szene. */
export interface SceneStats {
  drawCalls: number;
  triangles: number;
  pointLights: number;
}

/** Liest die Kennzahlen des Renderers (nur wenn jemand zuhört). */
function SceneStatsProbe({ onStats }: { onStats: (stats: SceneStats) => void }) {
  const { gl, scene } = useThree();
  const last = useRef(0);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (t - last.current < 1) return;
    last.current = t;
    let pointLights = 0;
    scene.traverse((o) => {
      if ((o as { isPointLight?: boolean }).isPointLight && o.visible) pointLights++;
    });
    onStats({ drawCalls: gl.info.render.calls, triangles: gl.info.render.triangles, pointLights });
  });
  return null;
}

// ---------------------------------------------------------------------------
// Gastgeber für die Web-App: Greifen mit Maus/Finger, Knöpfe, Schale, kein Umwerfen.

/** So viele Pixel muss sich der Zeiger ab dem Klickpunkt bewegen, bevor aus Antippen Ziehen wird (#2219). */
const GRAB_START_PX = { mouse: 8, touch: 14 };
const RETURN_MS = 220;

interface GrabSession {
  id: string;
  /** Klickpunkt auf dem Bildschirm; unbekannt gilt der erste gemeldete Punkt. */
  down: { x: number; y: number } | null;
  startX: number;
  startZ: number;
  moved: boolean;
  targetX: number;
  targetZ: number;
  spring: SpringGrabState;
  returning: { fromX: number; fromZ: number; startedAt: number } | null;
}

/**
 * Greifen im Browser-3D (#1458): der gegriffene Stein folgt dem Zeiger über eine gedämpfte Feder,
 * stößt bei aktiver Physik andere Figuren über `knockStore.knockNearby` an, rastet beim Loslassen
 * auf erlaubten Zielen ein und gleitet sonst sanft an seinen Ausgangsplatz zurück.
 */
function useWebGrab(options: GrabOptions): GrabHandle {
  const [held, setHeld] = useState<GrabHandle['held']>(null);
  const opts = useRef(options);
  opts.current = options;
  const session = useRef<GrabSession | null>(null);
  const begin = (id: string, x: number, z: number, event?: { pointerId?: number }) => {
    // Nur die linke Maustaste bzw. ein Finger greift; die rechte dreht den Blick.
    if ((event as { button?: number } | undefined)?.button !== undefined && (event as { button: number }).button !== 0) return;
    const native = (event as { nativeEvent?: PointerEvent } | undefined)?.nativeEvent;
    session.current = {
      id,
      down: native ? { x: native.clientX, y: native.clientY } : null,
      startX: x,
      startZ: z,
      moved: false,
      targetX: x,
      targetZ: z,
      spring: { x, z, vx: 0, vz: 0 },
      returning: null,
    };
    setHeld({ id, x, z });
  };
  const layer = held ? <GrabFollower held={held} setHeld={setHeld} session={session} opts={opts} /> : null;
  return { held: held && (session.current?.moved || session.current?.returning) ? held : null, begin, layer };
}

/** Ziel, auf dem der gegriffene Stein beim Loslassen landet: das nächste erlaubte beim Zeiger. */
function dropTarget(o: GrabOptions, s: GrabSession): string | number | undefined {
  let best: { id: string | number; d: number } | undefined;
  for (const t of o.targets(s.id)) {
    const d = o.plane === 'wall' && o.alongX ? Math.abs(t.x - s.targetX) : Math.hypot(t.x - s.targetX, t.z - s.targetZ);
    if (d <= o.radius * 1.4 && (!best || d < best.d)) best = { id: t.id, d };
  }
  return best?.id;
}

function GrabFollower({
  held,
  setHeld,
  session,
  opts,
}: {
  held: { id: string; x: number; z: number };
  setHeld: (h: GrabHandle['held']) => void;
  session: React.RefObject<GrabSession | null>;
  opts: React.RefObject<GrabOptions>;
}) {
  const { camera, gl } = useThree();
  const physicsOn = useContext(PhysicsEnabledContext);

  useEffect(() => {
    const el = gl.domElement;
    const ray = new Raycaster();
    const wall = opts.current.plane === 'wall';
    const plane = wall ? new Plane(new Vector3(0, 0, 1), -RACK_Z) : new Plane(new Vector3(0, 1, 0), -0.018);
    const hit = new Vector3();
    const point = (e: PointerEvent): [number, number] | null => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      return wall ? [hit.x, hit.y] : [hit.x, hit.z];
    };
    const move = (e: PointerEvent) => {
      const s = session.current;
      if (!s || s.returning) return;
      const p = point(e);
      if (!p) return;
      // Gemessen ab dem Klickpunkt, nicht ab der Mitte des Steins: Der Kopf einer hohen Figur liegt auf der
      // Brettebene schon ein Feld weiter hinten, ein Zittern beim Antippen zöge sonst sofort (#2219).
      s.down ??= { x: e.clientX, y: e.clientY };
      if (!s.moved && Math.hypot(e.clientX - s.down.x, e.clientY - s.down.y) < (e.pointerType === 'touch' ? GRAB_START_PX.touch : GRAB_START_PX.mouse)) return;
      s.moved = true;
      s.targetX = p[0];
      s.targetZ = p[1];
    };
    const up = () => {
      const s = session.current;
      if (!s || s.returning) return;
      if (!s.moved) {
        session.current = null;
        setHeld(null);
        return; // ohne Bewegung zählt der Klick (onClick des Steins)
      }
      const over = dropTarget(opts.current, s);
      if (over !== undefined) {
        session.current = null;
        setHeld(null);
        opts.current.onDrop(held.id, over);
      } else {
        // Kein erlaubtes Ziel: sanft an den Ausgangsplatz zurückgleiten lassen.
        s.returning = { fromX: s.spring.x, fromZ: s.spring.z, startedAt: performance.now() };
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    // Nur beim Beginn eines Griffs neu verbinden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held.id]);

  useFrame((_, dt) => {
    const s = session.current;
    if (!s) return;
    if (s.returning) {
      const k = Math.min(1, (performance.now() - s.returning.startedAt) / RETURN_MS);
      const e = 1 - (1 - k) * (1 - k);
      const x = s.returning.fromX + (s.startX - s.returning.fromX) * e;
      const z = s.returning.fromZ + (s.startZ - s.returning.fromZ) * e;
      setHeld({ id: s.id, x, z });
      if (k >= 1) {
        session.current = null;
        setHeld(null);
      }
      return;
    }
    if (!s.moved) return;
    s.spring = stepSpringGrab(s.spring, s.targetX, s.targetZ, dt);
    if (physicsOn && opts.current.plane !== 'wall') {
      knockStore.knockNearby(s.spring.x, s.spring.z, s.spring.vx, s.spring.vz, Math.max(0.032, opts.current.radius * 0.9));
    }
    setHeld({ id: s.id, x: s.spring.x, z: s.spring.z, over: dropTarget(opts.current, s) });
  });

  return null;
}

function labelTexture(text: string, aspect: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.height = 96;
  canvas.width = Math.max(128, Math.round(96 * aspect));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3f2a18';
  ctx.fillRect(0, 0, canvas.width, 96);
  ctx.strokeStyle = '#e6b450';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, canvas.width - 6, 90);
  ctx.fillStyle = '#f6ead2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Schrift so groß wie möglich, aber ganz lesbar.
  let size = 56;
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  while (ctx.measureText(text).width > canvas.width - 24 && size > 16) {
    size -= 4;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
  }
  ctx.fillText(text, canvas.width / 2, 50);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function WebButton({ label, position, rotation, width = 0.06, height = 0.04, onPress }: { label: string; position: Vec3; rotation?: Vec3; width?: number; height?: number; onPress: () => void }) {
  const map = useMemo(() => labelTexture(label, width / height), [label, width, height]);
  return (
    <mesh
      position={position}
      rotation={rotation}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onPress();
      }}
    >
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  );
}

function WebBowl({ x, z, onGrab, children }: { x: number; z: number; onGrab: (e: { pointerId?: number }) => void; children?: ReactNode }) {
  return (
    <group
      position={[x, 0, z]}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        onGrab(e);
      }}
    >
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.04, 0.03, 0.012, 28]} />
        <meshStandardMaterial color="#a8825a" roughness={0.8} />
      </mesh>
      {children}
    </group>
  );
}

const PhysicsEnabledContext = createContext(false);

function WebKnock({ id, children }: { id: string; children: ReactNode }) {
  const enabled = useContext(PhysicsEnabledContext);
  return (
    <Knockable id={id} enabled={enabled}>
      {children}
    </Knockable>
  );
}

/** Lädt die Rapier-Würfelsimulation erst beim ersten Wurf im 3D-Modus mit aktiver Physik (#1456). */
let diceSimModule: Promise<typeof import('@brett-und-blatt/physik3d/dice')> | null = null;

const webSimulateDice: DiceSimulator = async (req: DiceRollRequest) => {
  diceSimModule ??= import('@brett-und-blatt/physik3d/dice');
  const { simulateDiceThrow } = await diceSimModule;
  return simulateDiceThrow({
    dice: req.values.map((value, i) => ({
      value,
      size: req.size,
      still: req.held[i] ?? false,
      position: req.prevPositions?.[i],
      quaternion: req.prevQuaternions?.[i],
      targetSpot: [req.at[0] + (i - (req.values.length - 1) / 2) * req.size * 1.4, req.floorY, req.at[1]],
      delayMs: i * 35,
    })),
    floorY: req.floorY,
    cup: req.cup,
    arena: req.arena,
    unitSize: 0.05,
  });
};

const webHostStatic: TableHost = { useGrab: useWebGrab, Knock: WebKnock, Button: WebButton, Bowl: WebBowl, screenPointer: true };
const webHostPhysics: TableHost = { ...webHostStatic, simulateDice: webSimulateDice };

// ---------------------------------------------------------------------------
// Kamera „Tischblick“

interface Framing {
  azimuth: number;
  polar: number;
  radius: number;
  /** Höhe, auf die die Kamera schaut. */
  lookY: number;
  /** Punkt, auf den die Kamera schaut, Richtung eigener Platz verschoben (Kartenspiele: Fächer über der Leiste). */
  lookZ?: number;
  /** Aus dem Gezeichneten gemessen (`useAutoFraming`): Seitenverhältnis und Ränder sind schon berücksichtigt. */
  measured?: boolean;
}

/** Bildausschnitt nach dem Inhalt: flache Bretter von schräg oben, ein Gestell eher von vorn. */
export function framingFor(spec: TableSpec, camera?: BackdropCamera): Framing {
  if (cardGrid(spec)) return cardGridFraming(spec);
  const framing = baseFraming(spec, camera);
  // Nur eine Tafel: näher heran, damit die Frage groß und ganz zu lesen ist.
  if (signOnly(spec)) return { azimuth: 0, polar: 1.0, radius: 0.92, lookY: 0.09, lookZ: -0.03 };
  // Brett mit Tafel dahinter: etwas weiter weg und höher, damit die Tafel nicht am oberen Rand abgeschnitten wird.
  if (spec.zones.some((z) => z.kind === 'sign')) return { ...framing, radius: framing.radius * 1.08, lookZ: (framing.lookZ ?? 0) - 0.05 };
  // Legespiele: etwas näher an Bänkchen und Plättchen.
  if (spec.zones.some((z) => z.kind === 'bench')) return { ...framing, radius: framing.radius * 0.9 };
  // Reine Würfeltische: näher heran, damit die Augen zu erkennen sind.
  if (spec.zones.some((z) => z.kind === 'cup' || z.kind === 'dice') && !spec.zones.some((z) => ['grid', 'points', 'hand', 'seat-hand'].includes(z.kind))) return { ...framing, radius: framing.radius * 0.82 };
  // Reine Kartentische: näher heran, damit die Karten auf dem Tisch gut zu lesen sind.
  const cardsOnly = spec.zones.some((z) => z.kind === 'pile' || z.kind === 'stock' || z.kind === 'trick') && !spec.zones.some((z) => ['grid', 'points', 'dice', 'cup', 'bench', 'rack', 'arena'].includes(z.kind));
  if (cardsOnly) return { ...framing, radius: framing.radius * 0.82, lookZ: (framing.lookZ ?? 0) - 0.02 };
  // Wertige Bretter etwas näher heran, damit Maserung und Steine zu sehen sind.
  if (spec.zones.some((z) => (z.kind === 'points' || z.kind === 'grid') && z.finish && !(z.kind === 'points' && z.shape === 'hex')) && !spec.zones.some((z) => z.kind === 'supply' && (z.style === 'bowl' || z.style === 'lid'))) return { ...framing, radius: framing.radius * 0.86, lookZ: (framing.lookZ ?? 0) + 0.02 };
  return framing;
}

/** Memory: Karten fast von oben, damit jedes Motiv ganz und unverzerrt zu sehen ist. */
const cardGrid = (spec: TableSpec) => spec.objects.some((o) => o.kind === 'tile' && o.shape === 'card');

function cardGridFraming(spec: TableSpec): Framing {
  const plate = spec.zones.flatMap((z) => (z.kind === 'grid' ? [z.plate] : []))[0] ?? [0.6, 0.5];
  return { azimuth: 0, polar: 0.34, radius: Math.max(0.62, plate[1] * 1.5, plate[0] * 0.95), lookY: 0.02, lookZ: 0.015 };
}

/** Kampftisch: fester Blick. Nach dem Inhalt gemessen läge der Tisch über der Handleiste am Handy quer nur noch winzig da. */
const arenaTable = (spec: TableSpec) => spec.zones.some((z) => z.kind === 'arena');

function baseFraming(spec: TableSpec, camera?: BackdropCamera): Framing {
  // Kampftisch (Drachenspiel): nah heran, damit die Karten auf dem Feld auch am Handy quer zu erkennen sind, und
  // so weit nach vorn geschaut, dass die eigene Reihe über der Handleiste bleibt.
  if (arenaTable(spec)) return { azimuth: 0, polar: 0.72, radius: 0.97, lookY: 0.03, lookZ: 0.1 };
  // Eigener Blick der Kulisse (#1498), z. B. Tabletop-Perspektive des Marktplatzes (#1482).
  if (camera && !camera.followGame) return { azimuth: 0, polar: camera.polar, radius: camera.radius, lookY: camera.lookY, lookZ: camera.lookZ };
  if (camera) {
    const own = baseFraming(spec);
    return { azimuth: 0, polar: Math.max(own.polar, camera.polar), radius: Math.max(own.radius, camera.radius), lookY: own.lookY, lookZ: own.lookZ ?? camera.lookZ };
  }
  // Kartenspiele: Hände rundum, etwas höher und weiter weg, damit alle Plätze im Bild sind.
  if (spec.zones.some((z) => z.kind === 'hand' || z.kind === 'seat-hand')) return { azimuth: 0, polar: 0.85, radius: 1.15, lookY: 0.02, lookZ: 0.2 };
  const rack = spec.zones.find((z) => z.kind === 'rack');
  if (rack?.kind === 'rack') {
    const h = rack.rows * rack.cell;
    return { azimuth: 0, polar: 1.25, radius: Math.max(0.8, h * 2.6), lookY: 0.03 + h / 2 };
  }
  // Eigenes Raster vorn am Tischrand, die der anderen an ihren Plätzen (Tiefflug, S3f): etwas weiter weg und nach vorn.
  if (spec.zones.some((z) => z.kind === 'grid' && z.at && z.at[1] >= 0.25)) return { azimuth: 0, polar: 0.85, radius: 1.2, lookY: 0.03, lookZ: 0.12 };
  // Plättchenbank vor dem Platz (S3d): Bank und Brett zusammen im Bild.
  if (spec.zones.some((z) => z.kind === 'bench')) return { azimuth: 0, polar: 0.85, radius: 1.0, lookY: 0.03, lookZ: 0.2 };
  // Würfel mit Becher daneben (S3c): etwas weiter weg, damit der Becher nicht am Rand klebt.
  if (spec.zones.some((z) => z.kind === 'cup')) return { azimuth: 0, polar: 0.85, radius: 1.2, lookY: 0.03, lookZ: 0.06 };
  return { azimuth: 0, polar: 0.9, radius: 0.95, lookY: 0.04 };
}

/** Grenzen für Neigen und Zoomen ohne eigene Kamera der Kulisse. */
const FREE_LIMITS = { minPolar: 0.25, maxPolar: 1.35, minRadius: 0.35, maxRadius: 1.6 };

function TableCamera({ resetKey, home, limits = FREE_LIMITS }: { resetKey: number; home: Framing; limits?: Pick<BackdropCamera, 'minPolar' | 'maxPolar' | 'minRadius' | 'maxRadius' | 'maxAzimuth'> }) {
  const { camera, gl, size } = useThree();
  const orbit = useRef({ ...home });
  useEffect(() => {
    orbit.current = { ...home };
  }, [resetKey, home.polar, home.radius, home.lookY, home.lookZ]);
  const homeRef = useRef(home);
  homeRef.current = home;
  const limitsRef = useRef(limits);
  limitsRef.current = limits;
  useEffect(() => {
    const el = gl.domElement;
    let drag: { x: number; y: number } | null = null;
    const touches = new Map<number, { x: number; y: number }>();
    let pinch: { d: number; mx: number; my: number } | null = null;
    const clamp = () => {
      const o = orbit.current;
      const l = limitsRef.current;
      o.polar = Math.min(l.maxPolar, Math.max(l.minPolar, o.polar));
      o.radius = Math.min(l.maxRadius, Math.max(l.minRadius, o.radius));
    };
    const turn = (dx: number, dy: number) => {
      orbit.current.azimuth -= dx * 0.008;
      orbit.current.polar -= dy * 0.006;
      clamp();
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) {
          const [a, b] = [...touches.values()];
          pinch = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), mx: (a!.x + b!.x) / 2, my: (a!.y + b!.y) / 2 };
        }
        return;
      }
      if (e.button === 2) drag = { x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2 && pinch) {
          const [a, b] = [...touches.values()];
          const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
          const mx = (a!.x + b!.x) / 2;
          const my = (a!.y + b!.y) / 2;
          turn(mx - pinch.mx, my - pinch.my);
          orbit.current.radius *= pinch.d / Math.max(1, d);
          clamp();
          pinch = { d, mx, my };
        }
        return;
      }
      if (!drag) return;
      turn(e.clientX - drag.x, e.clientY - drag.y);
      drag = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = null;
      if (e.button === 2) drag = null;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.current.radius *= Math.exp(e.deltaY * 0.001);
      clamp();
    };
    const menu = (e: Event) => e.preventDefault();
    const reset = () => (orbit.current = { ...homeRef.current });
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('contextmenu', menu);
    el.addEventListener('dblclick', reset);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('contextmenu', menu);
      el.removeEventListener('dblclick', reset);
    };
  }, [gl]);
  useFrame(() => {
    const o = orbit.current;
    const lz = o.lookZ ?? 0;
    // Kulissen mit Landschaft erlauben das Drehen nur im Bogen.
    const bogen = limitsRef.current.maxAzimuth;
    if (bogen !== undefined) o.azimuth = Math.min(bogen, Math.max(-bogen, o.azimuth));
    // Im Hochformat auf Mobilgeräten schrumpft der waagerechte Bildwinkel; etwas weiter herauszoomen,
    // damit Brett und seitliche Ablagebretter komplett im Bild bleiben. Ein gemessener Ausschnitt kennt das Seitenverhältnis schon.
    const portraitScale =
      !homeRef.current.measured && size.width > 0 && size.height > 0 && size.width < size.height
        ? Math.min(1.65, 1 / Math.max(0.58, size.width / size.height))
        : 1;
    const r = o.radius * portraitScale;
    camera.position.set(Math.sin(o.azimuth) * Math.sin(o.polar) * r, Math.cos(o.polar) * r + o.lookY, Math.cos(o.azimuth) * Math.sin(o.polar) * r + lz);
    camera.lookAt(0, o.lookY, lz);
  });
  return null;
}

// ---------------------------------------------------------------------------

/** Kleiner Sender für Steuerkreuz und Pfeiltasten an die Ansicht. */
function useIntentHub(): TableIntents & { emit: (i: TableIntent) => boolean } {
  // (Pfeile, Bestätigen, Abbrechen und Antippen aus der 2D-Leiste)
  return useMemo(() => {
    const handlers = new Set<(i: TableIntent) => boolean>();
    const pending: TableIntent[] = [];
    let flushing = false;
    const flushNext = () => {
      const next = pending.shift();
      if (!next || handlers.size === 0) {
        flushing = false;
        return;
      }
      for (const fn of handlers) {
        if (fn(next)) break;
      }
      if (pending.length > 0) setTimeout(flushNext, 0);
      else flushing = false;
    };
    return {
      subscribe(fn) {
        handlers.add(fn);
        if (pending.length > 0 && !flushing) {
          flushing = true;
          setTimeout(flushNext, 0);
        }
        return () => handlers.delete(fn);
      },
      emit(i) {
        if (handlers.size === 0) {
          if (pending.length < 4) pending.push(i);
          return true;
        }
        for (const fn of handlers) if (fn(i)) return true;
        return false;
      },
    };
  }, []);
}

/** Kulisse per Adresse wählen (`?kulisse=wunderland`, auch im Hash); ohne Angabe gilt die Zuordnung. */
function backdropFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('kulisse');
  };
  return pick(window.location.search) ?? pick(window.location.hash);
}

/** Restzeit einer öffentlichen Frist über dem 3D-Tisch (`GameUi.showDeadlineIn3D`). */
function DeadlineBadge({ dueAt }: { dueAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  const s = Math.max(0, Math.ceil((dueAt - now) / 1000));
  return (
    <p className="bub-3d-switch bub-3d-deadline" role="timer">
      ⏳ {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
    </p>
  );
}

export default function Table3D({ gameId, view, legalMoves, seat, onMove, labels, backdropChoice = null, onStats, seatFigures, quiz, events, pointers, hint = null, leave, players, hud, handCard, figureInspect, deadline = null }: Table3DProps) {
  const [table, setTable] = useState<TableOf | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [viewReady, setViewReady] = useState(false);
  const physicsActive = usePhysics3DActive();
  const [physicsFailed, setPhysicsFailed] = useState(false);
  const physicsOn = physicsActive && !physicsFailed;
  const figureSet: TableFigureSetId = useTable3DFigureSet(gameId);
  const hostValue = useMemo<TableHost>(
    () => ({ ...(physicsOn ? webHostPhysics : webHostStatic), figureSet, onImpact: playImpact }),
    [physicsOn, figureSet],
  );
  const knockedCount = useSyncExternalStore(
    (fn) => knockStore.subscribe(fn),
    () => knockStore.knocked.size,
  );
  useEffect(() => {
    setViewReady(false);
    let alive = true;
    void loadTable(gameId).then((t) => alive && setTable(() => t));
    return () => {
      alive = false;
    };
  }, [gameId]);
  useEffect(() => {
    knockStore.clear();
  }, [gameId, view]);
  useEffect(() => {
    if (!physicsOn) knockStore.clear();
  }, [physicsOn]);
  useEffect(() => () => knockStore.clear(), []);

  // Bei „Mit Fragen“ liegen Frage und Antwort als 2D-Fläche über dem Tisch (#2216): Der Tisch selbst bekommt nur die Spielzüge.
  const hull = isQuizHullId(gameId) && Boolean((view as QuizView<unknown> | null)?.quiz?.own);
  const tableMoves = useMemo(() => {
    const kept = legalMoves.flatMap((move, i) => (hull && (move as { type?: string }).type !== 'play' ? [] : [i]));
    return { moves: kept.map((i) => legalMoves[i]), labels: kept.map((i) => labels[i] ?? '') };
  }, [hull, legalMoves, labels]);
  const spec: TableSpec | null = useMemo(() => (table ? table(view, tableMoves.moves, seat) : null), [table, view, tableMoves, seat]);
  const hintMarkers = useMemo(() => {
    const index = hint === null ? -1 : tableMoves.moves.findIndex((move) => sameValue(move, hint));
    const path = index < 0 ? [] : (spec?.actions.find((action) => action.move === index && !action.set)?.path ?? []);
    return path.map((spot) => ({ zone: spot.zone, at: spot.at, seat: seat ?? 0, color: '#f2b705' }));
  }, [hint, spec, tableMoves, seat]);
  // Kulisse (#1498): gewählt über die Zuordnung je Tischart bzw. Spiel.
  // Mit Fragen und ohne teilen sich ein Spiel die Kulisse.
  const kulissenSpiel = baseGameId(gameId);
  const eigeneWahl = useKulisseWahl(kulissenSpiel);
  // Eine gewählte eigene Kulisse muss geladen sein, bevor sie gezeichnet wird.
  useState(() => hatEntwurf() && ladeEntwurf());
  const [kulissenOffen, setKulissenOffen] = useState(false);
  const wunsch = backdropChoice ?? backdropFromUrl() ?? eigeneWahl;
  const zugeordnet = useBackdrop(gameId, spec, { choice: wunsch });
  // Ohne eigene Wahl ersetzt die Miniaturwelt des Orts in Mutschelbach Kulisse und Blick (#2577).
  const ortDesSpiels = useSchauplatz(gameId);
  const ort = wunsch ? null : ortDesSpiels;
  const backdrop = ort && zugeordnet ? { ...zugeordnet, backdrop: { ...zugeordnet.backdrop, id: 'schauplatz', Component: ort.Component, ersatzlicht: undefined }, options: {}, camera: ort.camera } : zugeordnet;
  const root = useRef<HTMLDivElement>(null);
  // Detailstufe wie in den 3D-Welten; Schatten legt der Start fest, ein Wechsel mitten in der Partie würde alles neu übersetzen.
  // Karten und Schrift auf dem Tisch bleiben auch auf einfachen Tablets scharf.
  const dpr = useGrafikDpr(true);
  // Auf PowerVR (Pixel 10) nie: Die Schattenkarte bringt dort den Grafiktreiber zum Absturz.
  const [schatten] = useState(() => grafikStand().stufe >= 2 && schattenVertraeglich());
  const fullscreen = useFullscreen3D(root);
  // Auf der sparsamsten Stufe matte Stoffe ohne Punktlichter (`tisch3d/src/stoff.tsx`), ebenfalls beim Start festgelegt.
  const [schlicht] = useState(() => grafikStand().stufe === 0);
  const hub = useIntentHub();
  const inspect = useInspect();
  const cosmetics = useCardCosmetics();
  const inspectFigure = figureInspect
    ? (id: string) => {
        const content = figureInspect(id, cosmetics);
        if (content) inspect.open(content);
      }
    : undefined;
  const [tableFocus, setTableFocus] = useState<TableFocus | null>(null);
  const [onHand, setOnHand] = useState(false);
  // Die eigene Hand liegt als 2D-Leiste unten: nur „in der Hand“, nie welche Karte.
  const handFocus = onHand && !spec?.secretMoves && spec?.zones.some((z) => z.kind === 'hand');
  const pointer = useTablePointers(pointers, handFocus ? { zone: 'hand', at: null } : tableFocus);
  const [selection, setSelection] = useState<{ path: Spot[]; lit: Spot[]; cursor: Spot | null }>({ path: [], lit: [], cursor: null });
  useInputIntent((intent) => {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    if (!root.current || !active || !root.current.contains(active) || active.closest('.bub-3d-moves, .bub-3d-question, .bub-3d-gamehud')) return false;
    // Auf einem Werkzeugknopf drückt A bzw. Eingabe den Knopf, nicht das Ziel auf dem Tisch.
    if (intent === 'confirm' && active.closest('.bub-3d-tools')) return false;
    if (intent === 'up' || intent === 'down' || intent === 'left' || intent === 'right' || intent === 'confirm' || intent === 'cancel') return hub.emit(intent);
    return false;
  }, 5);
  const content = useRef<Group>(null);
  // Bringt das Spiel seine eigene Leiste mit, ist auch sein Bildausschnitt darauf abgestimmt; das Kartenraster (Memory) rechnet seinen selbst.
  const framing = useAutoFraming(root, content, spec, spec ? framingFor(spec, backdrop?.camera) : null, backdrop?.camera ?? FREE_LIMITS, spec ? framingFor(spec).polar : 0.9, viewReady && !hud && !(spec && (cardGrid(spec) || arenaTable(spec))));
  const tableView = spec ? (
    <TableHostProvider value={hostValue}>
      <TableView onInspectFigure={inspectFigure} spec={spec} events={events} onFocus={pointers ? setTableFocus : undefined} markers={[...pointer.markers, ...hintMarkers]} hideOwnHand labels={spec.secretMoves ? [] : tableMoves.labels} intents={hub} onSelection={setSelection} floatingButtons={false} onReady={() => setViewReady(true)} seatFigures={seatFigures} onMove={(i, set) => tableMoves.moves[i] !== undefined && onMove(set ? withSet(tableMoves.moves[i], set) : tableMoves.moves[i])} />
    </TableHostProvider>
  ) : null;
  return (
    <div ref={root} className="bub-3d-table" data-physics={physicsOn ? 'on' : 'off'} data-ready={viewReady ? '1' : '0'} data-backdrop={backdrop?.backdrop.id} data-fullscreen={fullscreen.active ? '1' : undefined} tabIndex={0} aria-label="Spielfeld in 3D. Pfeiltasten wählen ein Ziel, Eingabe setzt.">
      {spec ? (
        <Canvas className="bub-3d-canvas" camera={{ fov: 40, near: 0.02, far: 20 }} dpr={dpr} shadows={schatten}>
          <GrafikRegler />
          <SchlichtContext value={schlicht}>
            {schlicht && backdrop?.backdrop.ersatzlicht && <hemisphereLight args={[...backdrop.backdrop.ersatzlicht]} />}
            {backdrop && (
              <backdrop.backdrop.Component spec={spec} footprint={backdrop.footprint} options={backdrop.options} onInteract={() => sound.play('stein-setzen')} />
            )}
            {framing && <TableCamera resetKey={resetKey} home={framing.home} limits={cardGrid(spec) ? undefined : framing.limits} />}
            {onStats && <SceneStatsProbe onStats={onStats} />}
            <group ref={content}>
            <PhysicsEnabledContext.Provider value={physicsOn}>
              {physicsOn ? (
                <PhysicsErrorBoundary onError={() => setPhysicsFailed(true)}>
                  <Suspense fallback={null}>
                    <LazyPhysicsTable spec={spec} onImpact={playImpact}>
                      {tableView}
                    </LazyPhysicsTable>
                  </Suspense>
                </PhysicsErrorBoundary>
              ) : (
                tableView
              )}
            </PhysicsEnabledContext.Provider>
            </group>
          </SchlichtContext>
        </Canvas>
      ) : (
        <p className="bub-3d-loading">3D-Tisch wird geladen …</p>
      )}
      {spec && (
        <div className="bub-3d-bars">
          {!spec.question?.typed && <EntryBar spec={spec} deadline={deadline} onEnter={(move, field, value) => tableMoves.moves[move] !== undefined && onMove(withSet(tableMoves.moves[move], { field, value }))} />}
          {!hud && <HandBar renderCard={handCard} spec={spec} selection={selection} onTap={(spot) => hub.emit({ tap: spot })} onBusy={setOnHand} />}
        </div>
      )}
      {spec && hud && <div className="bub-3d-gamehud">{hud}</div>}
      {(spec?.question || (hull && quiz)) && (
        <div className="bub-3d-question">
          {spec?.question && <TableQuestionCard question={spec.question} onTyped={(text) => onMove({ type: spec.question!.typed!.type, text })} />}
          {hull && quiz && <QuizDock view={view as QuizView<unknown>} seat={quiz.seat} activeSeat={quiz.activeSeat} seatNames={quiz.seatNames} onMove={onMove} />}
        </div>
      )}
      {kulissenOffen && backdrop && (
        <div className="bub-3d-kulissen" role="group" aria-label="Kulisse wählen">
          {[{ id: null, name: ortDesSpiels ? 'Ort in Mutschelbach' : 'Wie vorgesehen' }, ...backdropsForKind(backdrop.kind).filter((b) => b.id !== 'eigene' || hatEntwurf())].map((b) => (
            <button
              key={b.id ?? ''}
              type="button"
              className="bub-3d-choice"
              aria-pressed={eigeneWahl === b.id}
              onClick={() => {
                setzeKulisse(kulissenSpiel, b.id);
                setKulissenOffen(false);
              }}
            >
              {b.name}
            </button>
          ))}
        </div>
      )}
      {players && !hud && fullscreen.active && <div className={spec && cardGrid(spec) ? 'bub-3d-players bub-3d-players-side' : 'bub-3d-players'} aria-label="Mitspieler">{players}</div>}
      {/* Das Spielfeld verlassen, oben links: Im Vollbild sind Kopfzeile und Menü verdeckt. */}
      {deadline !== null && <DeadlineBadge dueAt={deadline} />}
      {leave && (
        <button
          type="button"
          className="bub-3d-switch bub-3d-leave"
          aria-label={leave.label}
          title={leave.label}
          onClick={() => {
            // Rückfragen lägen sonst hinter dem Vollbild.
            if (document.fullscreenElement) void document.exitFullscreen();
            leave.onLeave();
          }}
        >
          ‹ {leave.label}
        </button>
      )}
      {/* Zurück zur flachen Ansicht, oben rechts, auch im Vollbild gut zu sehen. */}
      <button type="button" className="bub-3d-switch bub-3d-flat" onClick={() => setBoard3D(gameId, false)} title="Flache Ansicht (2D)" aria-label="Zur flachen Ansicht (2D)">
        2D
      </button>
      <div className="bub-3d-tools">
        {pointers && (
          <button type="button" className="bub-3d-tool bub-3d-pointers" onClick={pointer.toggle} title={pointer.show ? 'Zeiger der anderen zeigen: an' : 'Zeiger der anderen zeigen: aus'} aria-label="Zeiger der anderen zeigen" aria-pressed={pointer.show}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <path d="M6 3l13 8-6 1.500-3 6z" />
              {!pointer.show && <path d="M4 20L20 4" />}
            </svg>
          </button>
        )}
        {!backdropChoice && backdrop && (ortDesSpiels || backdrop.kind !== 'ohne') && (
          <button type="button" className="bub-3d-tool bub-3d-scenery" onClick={() => setKulissenOffen((o) => !o)} title="Kulisse wählen" aria-label="Kulisse wählen" aria-expanded={kulissenOffen}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
              <circle cx="17" cy="6.5" r="2.5" />
              <path d="M2 20 9 8l4.5 7.5L16 12l6 8z" />
            </svg>
          </button>
        )}
        {/* Gedrechselte Steine kennen keinen zweiten Figurensatz. */}
        {gameHasFigureModels(gameId) && !spec?.objects.some((o) => 'turned' in o && o.turned) && (
          <button
            type="button"
            className="bub-3d-tool bub-3d-figures"
            onClick={() => setTable3DFigureSet(gameId, figureSet === 'models' ? 'classic' : 'models')}
            title={figureSet === 'models' ? 'Figurensatz: 3D-Figuren (klicken für Klassisch)' : 'Figurensatz: Klassisch (klicken für 3D-Figuren)'}
            aria-label={figureSet === 'models' ? 'Auf klassische Grundkörper umschalten' : 'Auf 3D-Figuren umschalten'}
            aria-pressed={figureSet === 'models'}
          >
            {figureSet === 'models' ? '♟' : '▲'}
          </button>
        )}
        {physicsOn && knockedCount > 0 && (
          <button type="button" className="bub-3d-tool bub-3d-tidy" onClick={() => knockStore.tidy()} title="Figuren wieder aufräumen" aria-label="Figuren aufräumen">
            🧹
          </button>
        )}
        {physicsOn && (
          <button type="button" className="bub-3d-tool bub-3d-bump" onClick={() => knockStore.bump()} title="Auf den Tisch hauen – Figuren hüpfen lassen" aria-label="Auf den Tisch hauen">
            👊
          </button>
        )}
        <button type="button" className="bub-3d-tool bub-3d-reset" onClick={() => setResetKey((k) => k + 1)} title="Blick zurück auf den eigenen Platz" aria-label="Blick zurücksetzen">
          ⟲
        </button>
        <button
          type="button"
          className="bub-3d-tool bub-3d-fullscreen"
          onClick={fullscreen.toggle}
          title={fullscreen.active ? 'Vollbild beenden' : '3D-Ansicht im Vollbild'}
          aria-label={fullscreen.active ? 'Vollbild beenden' : '3D-Ansicht im Vollbild'}
          aria-pressed={fullscreen.active}
        >
          <FullscreenIcon active={fullscreen.active} />
        </button>
      </div>
      {/* Zugliste für Bildschirmleser */}
      <ul className="bub-3d-moves sr-only" aria-label="Mögliche Züge">
        {tableMoves.moves.map((m, i) => (
          <li key={i}>
            <button type="button" onClick={() => onMove(m)}>
              {spec?.secretMoves ? `Zug ${i + 1}` : tableMoves.labels[i] || `Zug ${i + 1}`}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Die Lernfrage über dem Tisch (#2216): Bild und beim Tippen die gemeinsame Eingabe samt Antwort-Werkzeug. */
function TableQuestionCard({ question, onTyped }: { question: TableQuestion; onTyped: (text: string) => void }) {
  const [open, setOpen] = useState(true);
  useEffect(() => setOpen(true), [question.text, question.image]);
  const { typed } = question;
  const speech = useSpokenParts([question.text], `${question.text}|${question.image ?? ''}`);
  return (
    <section className="bub-3d-question-card bub-game-panel" aria-label="Frage">
      <button type="button" className="bub-game-button bub-3d-question-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span> Frage
      </button>
      <SpeakButton speak={speech.speak} label="Frage vorlesen" />
      {open && (
        <QuestionBody
          question={question.text}
          image={question.image}
          compact
          typed={typed ? { questionKey: `${question.text}|${question.image ?? ''}`, tool: typed.tool, form: typed.form, hint: typed.hint, signs: typed.signs, numeric: typed.numeric, onSubmit: onTyped } : null}
        />
      )}
    </section>
  );
}

/**
 * Freie Antwort (S7, #1024): Zahlenfeld, Textfeld, Reihenfolge, Rechenmauer, Rechnung oder Felder je Kategorie als
 * 2D-Leiste unter dem Tisch; der Wert geht als Feld in den Zug der Handlung (`TableAction.set`, `withSet`).
 */
type EntryValue = number | string | number[] | number[][] | Record<string, unknown>;

function EntryBar({ spec, deadline, onEnter }: { spec: TableSpec; deadline: number | null; onEnter: (move: number, field: string, value: EntryValue) => void }) {
  const zone = spec.zones.find((z): z is EntryZone => z.kind === 'entry');
  const action = zone ? spec.actions.find((a) => a.kind === 'enter' && a.path[0]?.zone === zone.id && a.set) : undefined;
  if (!zone || !action?.set) return null;
  const { field } = action.set;
  const send = (value: EntryValue) => onEnter(action.move, field, value);
  return (
    <form className="bub-3d-entry" aria-label={zone.prompt} onSubmit={(e) => e.preventDefault()} key={`${zone.mode}:${zone.prompt}`}>
      <p className="bub-3d-hint">{zone.prompt}</p>
      {zone.mode === 'order' ? <OrderEntry zone={zone} send={send} /> : zone.mode === 'numbers' ? <NumbersEntry zone={zone} send={send} /> : zone.mode === 'calc' ? <CalcEntry zone={zone} send={send} /> : zone.mode === 'texts' ? <TextsEntry zone={zone} send={send} deadline={deadline} /> : zone.mode === 'fleet' ? <FleetEntry zone={zone} send={send} /> : <LineEntry zone={zone} send={send} />}
    </form>
  );
}

type EntryProps = { zone: EntryZone; send: (value: EntryValue) => void };

/** Ein Feld: Zahl oder kurzer Text. */
function LineEntry({ zone, send }: EntryProps) {
  const [text, setText] = useState('');
  const number = zone.mode === 'number';
  const fraction = zone.mode === 'fraction';
  return (
    <div className="bub-3d-hand-cards">
      <input className="bub-3d-entry-input" type="text" inputMode={number ? 'decimal' : 'text'} value={text} placeholder={number ? `Zahl${zone.unit ? ` in ${zone.unit}` : ''}` : fraction ? 'Bruch, z. B. 5/12' : 'Antwort'} onChange={(e) => setText(e.target.value)} aria-label={zone.prompt} />
      <button
        type="submit"
        className="bub-3d-choice"
        onClick={() => {
          if (fraction) {
            const parsed = parseFractionEntry(text);
            if (parsed) send(parsed);
          } else if (number) {
            const n = Number(text.replace(',', '.'));
            // Außerhalb des erlaubten Bereichs würde das Spiel den Zug ablehnen: auf den Rand setzen.
            if (text.trim() !== '' && Number.isFinite(n)) send(Math.min(zone.max ?? Infinity, Math.max(zone.min ?? -Infinity, n)));
          } else if (text.trim() !== '') send(text.trim());
        }}
      >
        Antworten
      </button>
    </div>
  );
}

/** Reihenfolge: Einträge der Reihe nach antippen. */
function OrderEntry({ zone, send }: EntryProps) {
  const [order, setOrder] = useState<number[]>([]);
  const items = zone.items ?? [];
  return (
    <div className="bub-3d-hand-cards">
      {items.map((label, i) => (
        <button key={i} type="button" className="bub-3d-choice" disabled={order.includes(i)} onClick={() => setOrder((o) => [...o, i])}>
          {order.includes(i) ? `${order.indexOf(i) + 1}. ` : ''}
          {math(label)}
        </button>
      ))}
      <button type="button" className="bub-3d-choice" disabled={order.length === 0} onClick={() => setOrder([])}>
        zurück
      </button>
      <button type="submit" className="bub-3d-choice" disabled={order.length !== items.length || items.length === 0} onClick={() => send(order)}>
        Fertig
      </button>
    </div>
  );
}

/** Rechenmauer: die freien Plätze der Reihe nach ausfüllen; die Mauer steht als Text darüber. */
function NumbersEntry({ zone, send }: EntryProps) {
  const slots = zone.slots ?? [];
  const height = zone.height ?? 3;
  const scale = zone.scale ?? 1;
  const [values, setValues] = useState<(number | null)[]>(slots);
  const [text, setText] = useState('');
  const next = values.findIndex((v) => v === null);
  const show = (v: number | null) => (v === null ? '?' : String(v / scale).replace('.', ','));
  const rows: string[] = [];
  let start = 0;
  for (let r = 0; r < height; r++) {
    rows.unshift(values.slice(start, start + height - r).map(show).join('  '));
    start += height - r;
  }
  let row = 0;
  let col = next;
  while (next >= 0 && col >= height - row) col -= height - row++;
  return (
    <div className="bub-3d-hand-cards">
      <pre className="bub-3d-wall" aria-label="Rechenmauer">
        {rows.join('\n')}
      </pre>
      {next >= 0 ? (
        <>
          <input className="bub-3d-entry-input" type="text" inputMode="decimal" value={text} placeholder={`Reihe ${row + 1} von unten, Platz ${col + 1}`} onChange={(e) => setText(e.target.value)} aria-label={`Reihe ${row + 1} von unten, Platz ${col + 1}`} />
          <button
            type="submit"
            className="bub-3d-choice"
            onClick={() => {
              const n = Number(text.replace(',', '.'));
              if (text.trim() === '' || !Number.isFinite(n)) return;
              setValues((v) => v.map((x, i) => (i === next ? Math.round(n * scale) : x)));
              setText('');
            }}
          >
            Eintragen
          </button>
        </>
      ) : (
        <button type="submit" className="bub-3d-choice" onClick={() => send(values as number[])}>
          Abgeben
        </button>
      )}
      <button type="button" className="bub-3d-choice" onClick={() => setValues(slots)}>
        zurücksetzen
      </button>
    </div>
  );
}

const CALC_OPS: Record<string, string> = { '+': '+', '−': '-', '·': '*', ':': '/' };

/** Zielzahl: Zahl, Rechenzeichen, zweite Zahl antippen – das Ergebnis ersetzt beide; am Ende abgeben. */
function CalcEntry({ zone, send }: EntryProps) {
  const start = (zone.cards ?? []).map((v) => ({ value: v, text: String(v) }));
  const [items, setItems] = useState(start);
  const [steps, setSteps] = useState<{ a: number; op: string; b: number }[]>([]);
  const [a, setA] = useState<number | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const pick = (index: number) => {
    if (a === null || op === null) return setA(index === a ? null : index);
    if (index === a) return;
    const x = items[a]!;
    const y = items[index]!;
    const value = op === '+' ? x.value + y.value : op === '−' ? x.value - y.value : op === '·' ? x.value * y.value : x.value / y.value;
    const rest = items.filter((_, i) => i !== a && i !== index);
    rest.push({ value: Math.round(value * 1000) / 1000, text: `(${x.text} ${op} ${y.text})` });
    setSteps((s) => [...s, { a, op: CALC_OPS[op]!, b: index }]);
    setItems(rest);
    setA(null);
    setOp(null);
  };
  return (
    <div className="bub-3d-hand-cards">
      {items.map((item, i) => (
        <button key={`${steps.length}-${i}`} type="button" className="bub-3d-choice" aria-pressed={i === a} style={i === a ? { background: '#e6b450', color: '#1d1510' } : undefined} onClick={() => pick(i)}>
          {String(item.value).replace('.', ',')}
        </button>
      ))}
      {Object.keys(CALC_OPS).map((k) => (
        <button key={k} type="button" className="bub-3d-choice" disabled={a === null} aria-pressed={k === op} style={k === op ? { background: '#e6b450', color: '#1d1510' } : undefined} onClick={() => setOp(k)}>
          {k}
        </button>
      ))}
      <button
        type="button"
        className="bub-3d-choice"
        onClick={() => {
          setItems(start);
          setSteps([]);
          setA(null);
          setOp(null);
        }}
      >
        neu
      </button>
      <button type="submit" className="bub-3d-choice" onClick={() => send({ steps, finalIndex: a ?? items.length - 1 })}>
        Abgeben
      </button>
    </div>
  );
}

/**
 * Schiffe versenken: die Flotte selbst aufstellen. Das nächste Schiff (längstes zuerst) setzt man mit dem Anfangsfeld,
 * waagerecht oder senkrecht; Überlappung und (mit Berührverbot) Nachbarschaft lehnt die Leiste ab. Am Ende „Fertig“.
 */
function FleetEntry({ zone, send }: EntryProps) {
  const size = zone.size ?? 10;
  const lengths = [...(zone.lengths ?? [])].sort((a, b) => b - a);
  const [ships, setShips] = useState<number[][]>([]);
  const [vertical, setVertical] = useState(false);
  const [note, setNote] = useState('');
  const used = new Set(ships.flat());
  const neighbours = (cell: number): number[] => {
    const r = Math.floor(cell / size);
    const c = cell % size;
    const out: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && r + dr >= 0 && r + dr < size && c + dc >= 0 && c + dc < size) out.push((r + dr) * size + c + dc);
    return out;
  };
  const length = lengths[ships.length];
  const place = (start: number) => {
    if (length === undefined) return;
    const r = Math.floor(start / size);
    const c = start % size;
    if (vertical ? r + length > size : c + length > size) return setNote('Das Schiff ragt übers Meer hinaus.');
    const cells = Array.from({ length }, (_, i) => start + i * (vertical ? size : 1));
    if (cells.some((x) => used.has(x))) return setNote('Schiffe dürfen sich nicht überlappen.');
    if (zone.noTouch && cells.some((x) => neighbours(x).some((n) => used.has(n)))) return setNote('Schiffe dürfen sich nicht berühren.');
    setNote('');
    setShips((s) => [...s, cells]);
  };
  return (
    <div className="bub-3d-hand-cards" style={{ alignItems: 'flex-start' }}>
      <div className="bub-3d-fleet" style={{ gridTemplateColumns: `repeat(${size}, 1.5rem)` }} role="grid" aria-label="Dein Meer">
        {Array.from({ length: size * size }, (_, cell) => (
          <button key={cell} type="button" className="bub-3d-fleet-cell" data-ship={used.has(cell) || undefined} aria-label={`Feld ${String.fromCharCode(65 + (cell % size))}${Math.floor(cell / size) + 1}${used.has(cell) ? ', Schiff' : ''}`} onClick={() => place(cell)} />
        ))}
      </div>
      <div className="bub-3d-hand-cards" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
        <p className="bub-3d-hint">{length === undefined ? 'Alle Schiffe stehen.' : `Schiff ${ships.length + 1} von ${lengths.length}: Länge ${length}`}</p>
        {note && <p className="bub-3d-hint">{note}</p>}
        <button type="button" className="bub-3d-choice" onClick={() => setVertical((v) => !v)}>
          {vertical ? 'senkrecht' : 'waagerecht'}
        </button>
        <button type="button" className="bub-3d-choice" disabled={ships.length === 0} onClick={() => setShips((s) => s.slice(0, -1))}>
          zurück
        </button>
        <button type="submit" className="bub-3d-choice" disabled={ships.length !== lengths.length || lengths.length === 0} onClick={() => send(ships)}>
          Fertig
        </button>
      </div>
    </div>
  );
}

/** Kategorien-Sprint: ein Feld je Kategorie, jedes einzeln abschicken. */
function TextsEntry({ zone, send, deadline }: EntryProps & { deadline: number | null }) {
  const labels = zone.labels ?? [];
  const [texts, setTexts] = useState<string[]>(() => labels.map(() => ''));
  const sent = useRef<string[]>([]);
  const submit = (category: number, text: string) => {
    sent.current[category] = text;
    send({ category, text });
  };
  const flush = useRef(() => {});
  flush.current = () => pendingEntries(texts, sent.current).forEach(({ category, text }) => submit(category, text));
  // Läuft eine Rundenfrist ab, zählt auch, was getippt, aber noch nicht abgeschickt ist.
  useEffect(() => {
    if (deadline === null) return;
    const id = window.setTimeout(() => flush.current(), Math.max(0, deadline - FLUSH_BEFORE_MS - Date.now()));
    return () => window.clearTimeout(id);
  }, [deadline]);
  return (
    <div className="bub-3d-hand-cards">
      {labels.map((label, i) => (
        <span key={label} style={{ display: 'inline-flex', gap: '0.25rem' }}>
          <input
            className="bub-3d-entry-input"
            type="text"
            value={texts[i] ?? ''}
            placeholder={label}
            aria-label={label}
            onChange={(e) => setTexts((t) => t.map((x, k) => (k === i ? e.target.value : x)))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if ((texts[i] ?? '').trim()) submit(i, texts[i]!.trim());
              }
            }}
          />
          <button type="button" className="bub-3d-choice" onClick={() => (texts[i] ?? '').trim() && submit(i, texts[i]!.trim())}>
            ✓
          </button>
        </span>
      ))}
    </div>
  );
}


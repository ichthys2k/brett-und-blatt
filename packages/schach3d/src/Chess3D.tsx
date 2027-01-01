import { ChessFrame, FullscreenIcon, SQUARE_VARIANTS, backdropFor, squareFootprint, squareGeometries, useFullscreen3D, useGloss, useSquareWood, useSurfaceMaps } from '@brett-und-blatt/tisch3d';
import { beiSchauplatz, schauplatzFuer } from '@brett-und-blatt/tisch3d/schauplatzwahl';
import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import { Component, Fragment, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { capturedPieces, hitShape, isSoftwareRenderer, moveSteps, parsePlacement, pendingMoves, shadowsCrash, squareName, stepCursor, traySpot, type HitShape, type PieceType, type PlayedMove } from './choreo';
import { baseOffset, figureSetById, sideColor, sideKey, tintMaterials, type FigureSet } from './figures';
import './schach3d.css';

/**
 * 3D-Schachbrett (#710): Figuren als animierte Modelle. Sie laufen zum Zielfeld, Springer hüpfen, beim Schlagen
 * läuft der Angreifer heran, schlägt zu, das Opfer fliegt in einem Rauchwölkchen auf das Ablagebrett seiner Farbe
 * neben dem Spielfeld (wie bei Dame, Weiß links, Schwarz rechts) und bleibt dort stehen. Die Spiellogik
 * (Auswahl, Zielfelder, Umwandlung, Warnungen) bleibt im Schach-Modul; das Brett zeigt nur und meldet Tipps.
 */
export interface Chess3DProps {
  /** Gezeigte Stellung. */
  fen: string;
  /** Startstellung der Partie (Sandkasten, Stellung aus PGN); ohne gilt die Grundstellung. Zählt die geschlagenen Figuren. */
  startFen?: string;
  /** Alle gespielten Züge der gezeigten Partie; neue am Ende werden als Szene gespielt. */
  moves: readonly PlayedMove[];
  /** Ohne Animation (Rückblick, „Bewegung reduzieren“) springt das Brett auf die neue Stellung. */
  animate: boolean;
  /** Schwarz unten. */
  flipped: boolean;
  selected: number | null;
  targets: ReadonlySet<number>;
  lastMove: { from: number; to: number } | null;
  checkedKing: number;
  /** Nach Partieende jubelt die Siegerseite. */
  winner?: 'w' | 'b' | null;
  onTap: (index: number) => void;
  /** Text für Bildschirmleser zum Feld unter dem Tastatur-Zeiger. */
  squareLabel?: (index: number) => string;
  /**
   * Tastatur-Zeiger von außen (Web-App: Steuerkreuz über die Eingabe der Konsole). Fehlt er, bedient das Brett
   * Pfeiltasten und Eingabe selbst.
   */
  cursor?: number | null;
  /** Meldet, ob gerade eine Szene läuft (dann überspringt „Bestätigen“ sie). */
  onBusyChange?: (busy: boolean) => void;
  /** Hier hinein legt das Brett eine Funktion, die die laufende Szene überspringt. */
  skipRef?: { current: () => void };
  /** 3D geht auf diesem Gerät nicht (kein WebGL o. Ä.). */
  onUnavailable?: () => void;
  figureSet?: FigureSet;
  /** Knopf oben links, der aus der Partie führt; im Vollbild ist er der einzige Ausgang. */
  leave?: { label: string; onLeave: () => void };
  /** Kennung eines Figurensatzes aus `FIGURE_SETS` (z. B. `fabel`), wenn `figureSet` fehlt. */
  figureSetId?: string;
  /**
   * Fenster über dem Brett an einem Feld (Umwandlungsmenü, #2217). Es liegt im selben Element wie die Szene, sonst
   * wäre es im Vollbild nicht zu sehen; die Lage des Felds steht in `--s3d-x` und `--s3d-y` (Pixel).
   */
  overlay?: { square: number; content: ReactNode } | null;
}

const LIGHT = '#ead6ad';
const DARK = '#9b6c45';
const GOLD = '#d8a838';

const ARROWS: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

export default function Chess3D(props: Chess3DProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen3D(wrapRef);
  const [busy, setBusyState] = useState(false);
  const [{ software, noShadows }] = useState(probeWebgl);
  const blick = useSchachOrt()?.blick;
  const [ownCursor, setCursor] = useState<number | null>(null);
  const ownSkip = useRef<() => void>(() => {});
  const skipRef = props.skipRef ?? ownSkip;
  const { flipped, onTap } = props;
  const external = props.cursor !== undefined;
  const cursor = external ? (props.cursor ?? null) : ownCursor;
  const setBusy = (value: boolean) => {
    setBusyState(value);
    props.onBusyChange?.(value);
  };

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (external) return;
    const direction = ARROWS[event.key];
    if (direction) {
      event.preventDefault();
      event.stopPropagation();
      setCursor(stepCursor(cursor, direction, flipped, props.selected));
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (busy) skipRef.current();
      else if (cursor !== null) onTap(cursor);
    } else if (event.key === 'Escape' && busy) {
      skipRef.current();
    }
  };

  return (
    <Boundary onError={props.onUnavailable}>
      <div
        ref={wrapRef}
        className="s3d-wrap"
        data-fullscreen={fullscreen.active ? '1' : undefined}
        tabIndex={0}
        role="application"
        aria-roledescription="3D-Schachbrett"
        aria-label="Schachbrett in 3D. Pfeiltasten wählen ein Feld, Eingabe zieht."
        onKeyDown={onKey}
        onBlur={() => setCursor(null)}
      >
        <Canvas
          shadows={!software && !noShadows}
          dpr={software ? 0.5 : [1, 2]}
          camera={{ position: blick?.position ?? [0, 11.4, 13.8], fov: blick?.fov ?? 38, near: 0.2, far: blick?.far ?? 400 }}
          gl={{ antialias: !software }}
        >
          <Suspense fallback={null}>
            <Scene key={(props.figureSet ?? figureSetById(props.figureSetId)).id} {...props} overlayRef={overlayRef} cursor={cursor} onBusy={setBusy} skipRef={skipRef} />
          </Suspense>
        </Canvas>
        {busy && (
          <button type="button" className="s3d-skip bub-game-button" onClick={() => skipRef.current()}>
            Überspringen
          </button>
        )}
        {props.leave && (
          <button
            type="button"
            className="s3d-tool s3d-leave"
            onClick={() => {
              // Rückfragen lägen sonst hinter dem Vollbild.
              if (document.fullscreenElement) void document.exitFullscreen();
              props.leave!.onLeave();
            }}
          >
            ‹ {props.leave.label}
          </button>
        )}
        <div className="s3d-tools">
          <button
            type="button"
            className="s3d-tool s3d-fullscreen"
            onClick={fullscreen.toggle}
            title={fullscreen.active ? 'Vollbild beenden' : '3D-Ansicht im Vollbild'}
            aria-label={fullscreen.active ? 'Vollbild beenden' : '3D-Ansicht im Vollbild'}
            aria-pressed={fullscreen.active}
          >
            <FullscreenIcon active={fullscreen.active} />
          </button>
        </div>
        {props.overlay && (
          <div ref={overlayRef} className="s3d-overlay">
            {props.overlay.content}
          </div>
        )}
        <span className="s3d-sr" aria-live="polite">
          {cursor !== null ? (props.squareLabel?.(cursor) ?? squareName(cursor)) : ''}
        </span>
      </div>
    </Boundary>
  );
}

/**
 * Lädt die App neu und nimmt dabei eine wartende neue Fassung des Service Workers mit (die Web-App fragt
 * in einer Partie sonst erst auf Knopfdruck). Eine alte Fassung kann auf Modelle verweisen, die es auf dem
 * Server nicht mehr gibt.
 */
async function reloadWithUpdate(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    await registration?.update().catch(() => undefined);
    const waiting = registration?.waiting;
    if (waiting) {
      navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
      waiting.postMessage({ type: 'SKIP_WAITING' });
      window.setTimeout(() => window.location.reload(), 3000);
      return;
    }
  } catch {
    // Ohne Service Worker genügt ein schlichtes Neuladen.
  }
  window.location.reload();
}

interface WebglProbe {
  available: boolean;
  software: boolean;
  noShadows: boolean;
}
/**
 * Kann der Browser WebGL 2? three.js braucht es; ohne gibt es eine klare Meldung statt eines Absturzes.
 * Die Probe gibt ihren Kontext sofort wieder frei: Safari auf dem iPhone erlaubt nur wenige gleichzeitige
 * WebGL-Kontexte und gibt vergessene erst spät zurück, dann scheitert das eigentliche Brett mit
 * „Error creating WebGL context“.
 * Ohne Grafikkarte (Schulrechner ohne Treiber, Testbrowser) zeichnet der Prozessor jedes Bild: dann mit halber
 * Auflösung, ohne Kantenglättung und Schatten, damit die Seite bedienbar bleibt.
 */
let probed: WebglProbe | null = null;
function probeWebgl(): WebglProbe {
  if (probed) return probed;
  try {
    if (typeof document === 'undefined') return { available: true, software: false, noShadows: false };
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return (probed = { available: false, software: false, noShadows: false });
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return (probed = { available: true, software: isSoftwareRenderer(renderer), noShadows: shadowsCrash(renderer) });
  } catch {
    return (probed = { available: false, software: false, noShadows: false });
  }
}
const webgl2Available = () => probeWebgl().available;

/**
 * Fängt Fehler der 3D-Szene ab (Modell lädt nicht, WebGL fehlt …) und zeigt sie mit Grund an, damit sich
 * Fehler auf fremden Geräten nachvollziehen lassen. „Neu laden“ holt die App frisch – hilft, wenn der
 * Offline-Speicher noch eine ältere Fassung mit nicht mehr vorhandenen Modellen hält.
 */
class Boundary extends Component<{ children: ReactNode; onError?: () => void }, { error: string | null; attempt: number; retrying: boolean }> {
  override state = { error: webgl2Available() ? null : 'WebGL 2 ist in diesem Browser nicht verfügbar.', attempt: 0, retrying: false };
  private autoRetried = false;
  private timer: number | undefined;
  override componentDidMount() {
    // Ohne WebGL 2 wirft nichts: Die Oberfläche muss trotzdem zum flachen Brett zurück.
    if (this.state.error !== null) this.props.onError?.();
  }
  static getDerivedStateFromError(error: unknown) {
    const text = error instanceof Error ? error.message : String(error);
    return { error: text.slice(0, 240) || 'Unbekannter Fehler' };
  }
  override componentDidCatch(error: unknown) {
    console.error('3D-Schach:', error);
    if (!this.autoRetried) {
      // Der WebGL-Kontext fehlt manchmal nur kurz (Safari gibt den alten erst spät frei): einmal still neu versuchen.
      this.autoRetried = true;
      this.setState({ retrying: true });
      this.timer = window.setTimeout(() => this.setState((s) => ({ error: null, retrying: false, attempt: s.attempt + 1 })), 700);
      return;
    }
    // Danach gibt die Oberfläche auf und zeigt das flache Brett (`onUnavailable`).
    this.props.onError?.();
  }
  override componentWillUnmount() {
    window.clearTimeout(this.timer);
  }
  override render() {
    if (this.state.retrying) return <div className="s3d-failed" role="status"><p>3D-Ansicht wird gestartet …</p></div>;
    if (this.state.error === null) return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
    return (
      <div className="s3d-failed" role="alert">
        <p>Die 3D-Ansicht konnte nicht starten.</p>
        <p className="s3d-failed-reason">Grund: {this.state.error}</p>
        <div className="s3d-failed-actions">
          <button type="button" className="bub-game-button" onClick={() => this.setState((s) => ({ error: null, attempt: s.attempt + 1 }))}>
            Erneut versuchen
          </button>
          <button type="button" className="bub-game-button" onClick={() => void reloadWithUpdate()}>
            App neu laden
          </button>
        </div>
      </div>
    );
  }
}

// ---------------------------------------------------------------------------------------------------------
// Szene

interface Actor {
  type: PieceType;
  white: boolean;
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  current: THREE.AnimationAction | null;
  /** Eigener Sockel des Modells (`FigureSet.ownBase`) und seine Ruhehöhe. */
  base?: { node: THREE.Object3D; restY: number };
}

const SHADOW_Y = 0.004;

/** Runder, nach außen verlaufender Schatten. */
function shadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const fade = g.createRadialGradient(64, 64, 20, 64, 64, 63);
  fade.addColorStop(0, 'rgba(20,8,0,0.9)');
  fade.addColorStop(1, 'rgba(20,8,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Hebt eine Figur an; ein eigener Sockel bleibt dabei am Boden stehen. */
function liftActor(actor: Actor, y: number) {
  actor.group.position.y = y;
  const shadow = actor.group.getObjectByName('kontaktschatten');
  if (shadow) shadow.position.y = SHADOW_Y - y;
  const base = actor.base;
  if (!base) return;
  const parent = base.node.parent;
  if (!parent) return;
  parent.updateWorldMatrix(true, false);
  const scale = parent.getWorldScale(new THREE.Vector3()).y;
  base.node.position.y = baseOffset(base.restY, y, scale);
}

interface Task {
  elapsed: number;
  duration: number;
  step: (k: number) => void;
  resolve: () => void;
}

interface SceneProps extends Chess3DProps {
  cursor: number | null;
  overlayRef: { current: HTMLDivElement | null };
  onBusy: (busy: boolean) => void;
  skipRef: { current: () => void };
}

/** Knapp verfehlte Figuren (#2218): Abstand zur Mittelachse in Feldbreiten; ihre Treffer liegen hinter allen echten. */
const NEAR_MISS = 0.32;
const BEHIND = 1000;
/** Innerer Teil eines Zielfelds (halbe Breite), der auch hinter der ausgewählten Figur zählt. */
const CENTER = 0.3;
type NearMiss = THREE.Intersection & { near?: number };

/** Mitte eines Felds in Brett-Koordinaten (Weiß vorn bei +z). */
function squarePos(index: number): THREE.Vector3 {
  return new THREE.Vector3((index % 8) - 3.5, 0, Math.floor(index / 8) - 3.5);
}

/** Höhe der Ablagebretter (Kulisse `marktplatz` mit Option `ablagen`, #1498) gegenüber der Brettoberfläche. */
const TRAY_Y = -0.05;
/** Geschlagene Figuren stehen verkleinert auf den Ablagebrettern. */
const TRAY_SCALE = 0.55;
/** Auf der Ablage schauen die Figuren zum Brett. */
const trayAngle = (white: boolean) => (white ? Math.PI / 2 : -Math.PI / 2);
function trayPos(white: boolean, slot: number): THREE.Vector3 {
  const { x, z } = traySpot(white, slot);
  return new THREE.Vector3(x, TRAY_Y, z);
}

/** Blickrichtung der Figuren in Ruhe: Weiß schaut nach hinten (−z), Schwarz nach vorn. Das Modell schaut nach +z. */
const homeAngle = (white: boolean) => (white ? Math.PI : 0);

function Scene(props: SceneProps) {
  const set = props.figureSet ?? figureSetById(props.figureSetId);
  const urls = set.build ? [] : PIECE_TYPES.map((type) => (typeof set.model === 'string' ? set.model : set.model[type]));
  const loaded = useLoader(GLTFLoader, urls) as GLTF[];
  const root = useRef<THREE.Group>(null);
  const actors = useRef(new Map<number, Actor>());
  /** Geschlagene Figuren je Farbe, in der Reihenfolge ihrer Plätze auf dem Ablagebrett. */
  const graves = useRef<{ white: Actor[]; black: Actor[] }>({ white: [], black: [] });
  const extras = useRef(new Set<THREE.Object3D>());
  const tasks = useRef(new Set<Task>());
  const skipping = useRef(false);
  const generation = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const shown = useRef<{ count: number; fen: string | null }>({ count: -1, fen: null });
  const busyRef = useRef(false);
  const latest = useRef(props);
  latest.current = props;

  const stoneMaps = useSurfaceMaps('stein');
  const kit = useMemo(() => buildKit(modelSource(set, loaded), set, stoneMaps), [loaded, set, stoneMaps]);

  // --- Zeitsteuerung: Tweens laufen im Bildtakt; beim Überspringen enden sie sofort.
  const tween = (duration: number, step: (k: number) => void) =>
    new Promise<void>((resolve) => {
      if (skipping.current || duration <= 0) {
        step(1);
        resolve();
        return;
      }
      tasks.current.add({ elapsed: 0, duration, step, resolve });
    });
  const wait = (seconds: number) => tween(seconds, () => {});

  useFrame((_, dt) => {
    const delta = Math.min(dt, 0.1);
    for (const task of [...tasks.current]) {
      task.elapsed += delta;
      const k = skipping.current ? 1 : Math.min(1, task.elapsed / task.duration);
      task.step(k);
      if (k >= 1) {
        tasks.current.delete(task);
        task.resolve();
      }
    }
    for (const actor of actors.current.values()) actor.mixer.update(delta);
    for (const actor of [...graves.current.white, ...graves.current.black]) actor.mixer.update(delta);
    for (const extra of extras.current) (extra.userData.mixer as THREE.AnimationMixer | undefined)?.update(delta);
  });

  const skip = () => {
    if (!busyRef.current) return;
    skipping.current = true;
    for (const task of [...tasks.current]) {
      task.step(1);
      tasks.current.delete(task);
      task.resolve();
    }
  };
  props.skipRef.current = skip;

  const setBusy = (busy: boolean) => {
    busyRef.current = busy;
    props.onBusy(busy);
  };

  /** Ruhe-Blickrichtung: zum Gegner oder (Sticker-Bande) zum Betrachter, auch bei gedrehtem Brett. */
  const home = (white: boolean) => (set.facesViewer ? (latest.current.flipped ? Math.PI : 0) : homeAngle(white));
  useEffect(() => {
    if (!set.facesViewer || busyRef.current) return;
    for (const actor of actors.current.values()) actor.group.rotation.y = home(actor.white);
  }, [props.flipped]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Figuren anlegen und abgleichen
  const addActor = (index: number, type: PieceType, white: boolean) => {
    const actor = kit.makeActor(type, white);
    actor.group.position.copy(squarePos(index));
    actor.group.rotation.y = home(white);
    root.current?.add(actor.group);
    actors.current.set(index, actor);
    const idle = play(actor, set.clips.idle);
    idle?.setEffectiveTimeScale(1);
    if (idle) idle.time = Math.random() * idle.getClip().duration;
    return actor;
  };

  const removeObject = (object: THREE.Object3D) => {
    object.removeFromParent();
    extras.current.delete(object);
  };

  const placeInTray = (actor: Actor, slot: number) => {
    // Der eigene Sockel steht mit der Figur auf der Ablage (nicht auf Brett-Höhe zurückgehalten).
    liftActor(actor, 0);
    actor.group.position.copy(trayPos(actor.white, slot));
    actor.group.rotation.y = trayAngle(actor.white);
    actor.group.scale.setScalar(TRAY_SCALE);
    play(actor, set.clips.idle);
  };

  /** Ablagebretter an die Stellung angleichen: vorhandene Figuren gleicher Art bleiben, fehlende kommen dazu. */
  const reconcileTrays = (fen: string) => {
    for (const white of [true, false]) {
      const key = white ? 'white' : 'black';
      const pool = [...graves.current[key]];
      const next = capturedPieces(fen, white, latest.current.startFen).map((type, slot) => {
        const same = pool[slot]?.type === type ? slot : pool.findIndex((a) => a.type === type);
        const actor = same >= 0 ? pool.splice(same, 1)[0]! : kit.makeActor(type, white);
        if (same < 0) root.current?.add(actor.group);
        placeInTray(actor, slot);
        return actor;
      });
      for (const left of pool) left.group.removeFromParent();
      graves.current[key] = next;
    }
  };

  const reconcile = (fen: string) => {
    for (const extra of [...extras.current]) removeObject(extra);
    reconcileTrays(fen);
    const wanted = parsePlacement(fen);
    for (const [index, actor] of [...actors.current]) {
      const piece = wanted.get(index);
      if (!piece || piece.type !== actor.type || piece.white !== actor.white) {
        actor.group.removeFromParent();
        actors.current.delete(index);
      }
    }
    for (const [index, piece] of wanted) {
      const actor = actors.current.get(index);
      if (!actor) {
        addActor(index, piece.type, piece.white);
        continue;
      }
      actor.group.position.copy(squarePos(index));
      liftActor(actor, 0);
      actor.group.rotation.y = home(actor.white);
      actor.group.scale.setScalar(1);
      play(actor, set.clips.idle);
    }
  };

  // --- Szenen
  const turnTo = (actor: Actor, target: THREE.Vector3, seconds = 0.18) => {
    const dx = target.x - actor.group.position.x;
    const dz = target.z - actor.group.position.z;
    if (Math.abs(dx) + Math.abs(dz) < 0.001) return Promise.resolve();
    return turnToAngle(actor, Math.atan2(dx, dz), seconds);
  };
  const turnToAngle = (actor: Actor, angle: number, seconds = 0.18) => {
    const from = actor.group.rotation.y;
    let diff = (angle - from) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return tween(seconds, (k) => (actor.group.rotation.y = from + diff * ease(k)));
  };

  const travel = async (actor: Actor, target: THREE.Vector3, jump: boolean) => {
    const start = actor.group.position.clone();
    const distance = start.distanceTo(target);
    if (distance < 0.01) return;
    await turnTo(actor, target);
    const seconds = jump ? 0.75 : Math.min(1.5, Math.max(0.4, distance / 2.3));
    play(actor, jump && set.clips.jump ? set.clips.jump : set.clips.walk);
    await tween(seconds, (k) => {
      actor.group.position.lerpVectors(start, target, jump ? ease(k) : k);
      liftActor(actor, jump ? Math.sin(Math.PI * k) * 0.55 : 0);
    });
  };

  const puff = (at: THREE.Vector3) => {
    const cloud = kit.makePuff();
    cloud.position.copy(at);
    root.current?.add(cloud);
    extras.current.add(cloud);
    void tween(0.7, (k) => {
      cloud.children.forEach((ball, i) => {
        const dir = ball.userData.dir as THREE.Vector3;
        ball.position.copy(dir).multiplyScalar(0.15 + k * 0.45);
        ball.position.y += 0.3 + k * 0.25;
        ball.scale.setScalar((0.6 + k * 0.9) * (1 - k * 0.8) * (i % 2 ? 0.8 : 1));
      });
      if (k >= 1) removeObject(cloud);
    });
  };

  const playMove = async (move: PlayedMove) => {
    const steps = moveSteps(move);
    const mover = actors.current.get(steps.mover.from);
    if (!mover) return;
    const to = squarePos(steps.mover.to);
    if (steps.victim !== undefined) {
      const victim = actors.current.get(steps.victim);
      if (victim) {
        const victimPos = squarePos(steps.victim);
        const start = mover.group.position.clone();
        const gap = Math.min(0.62, start.distanceTo(victimPos));
        const strike = victimPos.clone().add(start.clone().sub(victimPos).setLength(gap));
        await travel(mover, strike, steps.jump);
        await Promise.all([turnTo(mover, victimPos), turnTo(victim, mover.group.position)]);
        const attack = play(mover, set.attackFor?.[mover.type] ?? set.clips.attack, true);
        const attackSeconds = attack?.getClip().duration ?? 0.8;
        await wait(attackSeconds * 0.45);
        if (set.clips.hit) {
          play(victim, set.clips.hit, true);
          await wait(0.25);
        }
        const death = play(victim, set.clips.death, true);
        puff(victimPos);
        await wait(Math.max(attackSeconds * 0.55, (death?.getClip().duration ?? 0.9) * 0.85));
        // Das Opfer fliegt im Bogen auf das Ablagebrett seiner Farbe, schrumpft dabei und dreht sich zum Brett.
        actors.current.delete(steps.victim);
        const key = victim.white ? 'white' : 'black';
        const slot = Math.max(0, capturedPieces(move.after, victim.white, latest.current.startFen).lastIndexOf(victim.type));
        const target = trayPos(victim.white, slot);
        const spin = victim.group.rotation.y;
        let turn = (trayAngle(victim.white) - spin) % (Math.PI * 2);
        if (turn > Math.PI) turn -= Math.PI * 2;
        if (turn < -Math.PI) turn += Math.PI * 2;
        liftActor(victim, 0);
        play(victim, set.clips.jump ?? set.clips.idle);
        await tween(0.8, (k) => {
          const e = ease(k);
          victim.group.position.lerpVectors(victimPos, target, e);
          // Ganze Figur samt Sockel hebt ab (anders als `liftActor`, der den Sockel am Boden lässt).
          victim.group.position.y = victimPos.y + (TRAY_Y - victimPos.y) * e + Math.sin(Math.PI * k) * 1.6;
          victim.group.scale.setScalar(1 + (TRAY_SCALE - 1) * e);
          victim.group.rotation.y = spin + turn * e;
        });
        // Wie in der Stellung danach einsortiert: Die Ablage übernimmt die Figur, statt eine neue anzulegen.
        graves.current[key].splice(slot, 0, victim);
        placeInTray(victim, slot);
      }
    }
    const moves: Promise<void>[] = [travel(mover, to, steps.jump)];
    const rook = steps.rook ? actors.current.get(steps.rook.from) : undefined;
    if (steps.rook && rook) moves.push(travel(rook, squarePos(steps.rook.to), false));
    await Promise.all(moves);
    actors.current.delete(steps.mover.from);
    actors.current.set(steps.mover.to, mover);
    if (steps.rook && rook) {
      actors.current.delete(steps.rook.from);
      actors.current.set(steps.rook.to, rook);
    }
    play(mover, set.clips.idle);
    if (rook) play(rook, set.clips.idle);
    await Promise.all([turnToAngle(mover, home(mover.white), 0.25), rook ? turnToAngle(rook, home(rook.white), 0.25) : Promise.resolve()]);
  };

  // --- Neue Stellung: Züge als Szene spielen oder springen
  useEffect(() => {
    const { fen, moves, animate } = props;
    const before = shown.current;
    shown.current = { count: moves.length, fen };
    const pending = before.count < 0 || !animate ? null : pendingMoves(moves, before.count, before.fen);
    generation.current++;
    const mine = generation.current;
    if (!pending) {
      skip();
      queue.current = queue.current.then(() => {
        if (generation.current !== mine) return;
        skipping.current = false;
        reconcile(fen);
        cheer();
      });
      return;
    }
    queue.current = queue.current.then(async () => {
      if (generation.current !== mine) return;
      setBusy(true);
      try {
        for (const move of pending) {
          if (skipping.current || generation.current !== mine) break;
          await playMove(move);
          reconcile(move.after);
        }
      } finally {
        skipping.current = false;
        if (generation.current === mine) {
          reconcile(fen);
          setBusy(false);
          cheer();
        }
      }
    });
  }, [props.fen, props.moves.length, props.animate]); // eslint-disable-line react-hooks/exhaustive-deps

  const cheer = () => {
    const winner = latest.current.winner;
    if (!winner) return;
    for (const actor of actors.current.values()) {
      if (actor.white === (winner === 'w') && set.clips.cheer) play(actor, set.clips.cheer);
      else if (actor.type === 'k' && set.clips.sad) play(actor, set.clips.sad);
    }
  };
  useEffect(() => {
    if (!busyRef.current) cheer();
  }, [props.winner]); // eslint-disable-line react-hooks/exhaustive-deps

  // Beim Verlassen laufende Szenen beenden.
  useEffect(
    () => () => {
      generation.current++;
      skipping.current = true;
    },
    [],
  );

  // --- Brett: lackierte Felder mit Maserung, Nussbaumrahmen mit Koordinaten (#2498)
  const maple = useSquareWood(5, '#eadfca');
  const walnut = useSquareWood(17, '#8c735c');
  const gloss = useGloss();
  const squares = useMemo(() => [squareGeometries(1, 0.1, 1), squareGeometries(1, 0.1, 1, true)], []);
  useEffect(() => () => squares.flat().forEach((geometry) => geometry.dispose()), [squares]);
  const occupied = useMemo(() => parsePlacement(props.fen), [props.fen]);
  const lastSquares = props.lastMove ? [props.lastMove.from, props.lastMove.to] : [];
  /**
   * Feld, das ein Zeiger auf `index` meint: Ein leeres Feld ohne Zug gibt an eine Figur ab, die nur knapp verfehlt wurde.
   * Die ausgewählte Figur gibt an ein Zielfeld ab, dessen Mitte sie verdeckt – sonst höbe der Zug nach vorn die Auswahl auf.
   */
  const resolve = (event: ThreeEvent<MouseEvent>, index: number): number => {
    if (index === props.selected) {
      for (const hit of event.intersections) {
        const behind = hit.eventObject.userData.square as number | undefined;
        if (behind === undefined || !props.targets.has(behind) || !root.current) continue;
        const center = squarePos(behind);
        const at = root.current.worldToLocal(hit.point.clone());
        if (Math.max(Math.abs(at.x - center.x), Math.abs(at.z - center.z)) < CENTER) return behind;
      }
    }
    if (occupied.has(index) || props.targets.has(index)) return index;
    const misses = (event.intersections as (NearMiss & { eventObject: THREE.Object3D })[]).filter((hit) => hit.near !== undefined);
    const best = misses.sort((a, b) => a.near! - b.near!)[0];
    return best ? (best.eventObject.userData.hit as number) : index;
  };
  const tap = (index: number) => (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > ((event.nativeEvent as PointerEvent).pointerType === 'touch' ? 14 : 8)) return; // Brett gedreht, nicht getippt
    if (busyRef.current) {
      skip();
      return;
    }
    props.onTap(resolve(event, index));
  };
  // Das Feld, das ein Klick träfe, leuchtet auf (#2218): mit der Maus beim Überfahren, am Handy beim Aufsetzen des Fingers.
  const [hovered, setHovered] = useState<number | null>(null);
  const pointAt = (index: number) => (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    // Beim Drehen des Bretts nicht mitflackern.
    if (event.type === 'pointermove' && event.nativeEvent.buttons !== 0) return;
    setHovered(resolve(event, index));
  };
  const { gl } = useThree();
  useEffect(() => {
    const clear = (event: PointerEvent) => {
      if (event.type === 'pointerleave' || event.pointerType !== 'mouse') setHovered(null);
    };
    const names = ['pointerleave', 'pointerup', 'pointercancel'] as const;
    for (const name of names) gl.domElement.addEventListener(name, clear);
    return () => {
      for (const name of names) gl.domElement.removeEventListener(name, clear);
    };
  }, [gl]);
  /**
   * Trifft der Zeiger die sichtbare Figur? Erst die Hülle (billig), dann das Modell in seiner Haltung. So gehört jeder
   * Bildpunkt dem, was man dort sieht, und Köpfe verdecken das Feld dahinter nicht mehr als nötig.
   */
  const hitFigure = (index: number) =>
    function (this: THREE.Mesh, raycaster: THREE.Raycaster, hits: THREE.Intersection[]) {
      const rough: THREE.Intersection[] = [];
      THREE.Mesh.prototype.raycast.call(this, raycaster, rough);
      const actor = rough.length > 0 ? actors.current.get(index) : undefined;
      if (!actor) return;
      const exact = raycaster.intersectObject(actor.group, true)[0];
      if (exact) return void hits.push({ ...rough[0]!, distance: exact.distance, point: exact.point });
      // Knapp daneben: hinter allem einreihen, `resolve` greift nur darauf zurück, wenn der Klick sonst ins Leere ginge.
      const foot = this.getWorldPosition(new THREE.Vector3());
      const half = kit.hitSize[actor.type].height / 2;
      const near = Math.sqrt(raycaster.ray.distanceSqToSegment(foot.clone().setY(foot.y - half), foot.clone().setY(foot.y + half)));
      if (near < NEAR_MISS) hits.push({ ...rough[0]!, distance: rough[0]!.distance + BEHIND, near } as NearMiss);
    };
  const pointer = (index: number) => ({ onClick: tap(index), onPointerMove: pointAt(index), onPointerDown: pointAt(index), onPointerOut: () => setHovered(null) });

  return (
    <>
      {/* Kulisse aus der Zuordnung (#1498), mit Ablagebrettern für geschlagene Figuren wie bei Dame */}
      <ChessBackdrop />
      <Controls />
      {props.overlay && <OverlayAnchor square={props.overlay.square} flipped={props.flipped} target={props.overlayRef} />}
      <group ref={root} rotation-y={props.flipped ? Math.PI : 0}>
        <ChessFrame />
        {/* Klassische 3D-Schachuhr hinter dem Brett (Zierde mit laufenden Zeigern und Druckknöpfen, #1460); seitlich liegen die Ablagebretter */}
        <ChessClock3D turn={props.fen.split(' ')[1] === 'b' ? 'b' : 'w'} running={!props.winner} />
        {Array.from({ length: 64 }, (_, index) => {
          const pos = squarePos(index);
          const light = (Math.floor(index / 8) + (index % 8)) % 2 === 0;
          let color = light ? LIGHT : DARK;
          if (lastSquares.includes(index)) color = light ? '#e9d77a' : '#b39a3f';
          if (index === props.selected) color = '#f2c94c';
          if (index === props.checkedKing) color = '#d9534f';
          const piece = occupied.get(index);
          return (
            <group key={index} position={pos}>
              <mesh position={[0, -0.05, 0]} receiveShadow userData={{ square: index }} {...pointer(index)} geometry={squares[light ? 0 : 1]![(index * 5) % SQUARE_VARIANTS]}>
                <meshStandardMaterial map={light ? maple : walnut} color={color} roughness={0.34} envMap={gloss} envMapIntensity={0.14} />
              </mesh>
              {piece && (
                // Grobe Hülle um die Figur; ob der Zeiger sie wirklich trifft, entscheidet ihr Modell (#2218).
                <mesh raycast={hitFigure(index)} position={[0, kit.hitSize[piece.type].height / 2, 0]} userData={{ hit: index }} {...pointer(index)}>
                  <cylinderGeometry args={[kit.hitSize[piece.type].radius, kit.hitSize[piece.type].radius, kit.hitSize[piece.type].height, 16]} />
                  <meshBasicMaterial visible={false} />
                </mesh>
              )}
              {hovered === index && (
                <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
                  <ringGeometry args={[0.6, 0.695, 4]} />
                  <meshBasicMaterial color="#fff3b0" transparent opacity={0.95} toneMapped={false} />
                </mesh>
              )}
              {props.targets.has(index) &&
                (piece ? (
                  <mesh position={[0, 0.012, 0]} rotation-x={-Math.PI / 2}>
                    <ringGeometry args={[0.4, 0.48, 40]} />
                    <meshBasicMaterial color="#3fae5a" transparent opacity={0.9} />
                  </mesh>
                ) : (
                  <mesh position={[0, 0.012, 0]} rotation-x={-Math.PI / 2}>
                    <circleGeometry args={[0.15, 32]} />
                    <meshBasicMaterial color="#3fae5a" transparent opacity={0.8} />
                  </mesh>
                ))}
              {props.cursor === index && (
                <mesh position={[0, 0.014, 0]} rotation-x={-Math.PI / 2}>
                  <ringGeometry args={[0.44, 0.5, 4, 1, Math.PI / 4]} />
                  <meshBasicMaterial color="#2f7bd8" />
                </mesh>
              )}
            </group>
          );
        })}
      </group>
    </>
  );
}

/** Schreibt die Bildschirmlage eines Felds an das Fenster über dem Brett (#2217), auch während sich die Kamera dreht. */
function OverlayAnchor({ square, flipped, target }: { square: number; flipped: boolean; target: { current: HTMLDivElement | null } }) {
  useFrame(({ camera, size }) => {
    const el = target.current;
    if (!el) return;
    const at = squarePos(square);
    if (flipped) at.set(-at.x, at.y, -at.z);
    at.project(camera);
    el.style.setProperty('--s3d-x', `${(((at.x + 1) / 2) * size.width).toFixed(1)}px`);
    el.style.setProperty('--s3d-y', `${(((1 - at.y) / 2) * size.height).toFixed(1)}px`);
  });
  return null;
}

/** Halbe Breite, die immer ins Bild soll: Brett samt Ablagebrettern links und rechts. */
const VIEW_HALF_WIDTH = 7.6;

function Controls() {
  const { camera, gl, size } = useThree();
  const controls = useRef<OrbitControls | null>(null);
  const blick = useSchachOrt()?.blick;
  // Schmales Spielfeld (Hochformat, Seitenleiste): Kamera so weit zurück, dass die Ablagebretter nicht abgeschnitten sind.
  useEffect(() => {
    const perspective = camera as THREE.PerspectiveCamera;
    if (!perspective.isPerspectiveCamera || size.height <= 0) return;
    const halfH = Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2));
    const need = VIEW_HALF_WIDTH / (halfH * (size.width / size.height));
    const target = controls.current?.target ?? new THREE.Vector3(...(blick?.target ?? [0, 0.4, -0.2]));
    const offset = perspective.position.clone().sub(target);
    if (offset.length() < need) perspective.position.copy(target).add(offset.setLength(need));
    if (controls.current) controls.current.maxDistance = Math.max(24, need * 1.25);
  }, [camera, size.width, size.height, blick]);
  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enablePan = false;
    orbit.enableDamping = true;
    orbit.minPolarAngle = 0.32;
    orbit.maxPolarAngle = blick?.maxPolar ?? 1.18;
    orbit.minDistance = 8.5;
    orbit.maxDistance = Math.max(24, orbit.getDistance() * 1.25);
    orbit.target.set(...(blick?.target ?? ([0, 0.4, -0.2] as const)));
    orbit.update();
    controls.current = orbit;
    return () => orbit.dispose();
  }, [camera, gl, blick]);
  useFrame(() => controls.current?.update());
  return null;
}

// ---------------------------------------------------------------------------------------------------------
// Bausatz: Modell klonen, einfärben, Kopfbedeckung aufsetzen

const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

function play(actor: Actor, name: string, once = false): THREE.AnimationAction | undefined {
  const next = actor.actions.get(name);
  if (!next) return undefined;
  if (actor.current === next && !once) return next;
  next.reset();
  next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
  next.clampWhenFinished = once;
  next.enabled = true;
  next.setEffectiveWeight(1);
  if (actor.current && actor.current !== next) next.crossFadeFrom(actor.current, 0.18, false);
  next.play();
  actor.current = next;
  return next;
}

const PIECE_TYPES: PieceType[] = ['k', 'q', 'r', 'b', 'n', 'p'];

/** Modell je Figur und Seite: geladen (je Art eines) oder im Code gebaut (je Art und Seite eines). */
type Model = Pick<GLTF, 'scene' | 'animations'>;
function modelSource(set: FigureSet, loaded: GLTF[]): (type: PieceType, white: boolean) => Model {
  if (!set.build) return (type) => loaded[PIECE_TYPES.indexOf(type)]!;
  const built = new Map<string, Model>();
  return (type, white) => {
    const key = `${type}${white}`;
    let model = built.get(key);
    if (!model) built.set(key, (model = set.build!(type, white)));
    return model;
  };
}

function buildKit(models: (type: PieceType, white: boolean) => Model, set: FigureSet, stoneMaps: ReturnType<typeof useSurfaceMaps>) {
  const measure = new Map<Model, { height: number; bottom: number }>();
  const sizeOf = (gltf: Model) => {
    let size = measure.get(gltf);
    if (!size) {
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      size = { height: Math.max(0.001, box.max.y - box.min.y), bottom: box.min.y };
      measure.set(gltf, size);
    }
    return size;
  };

  const sideMaterials = new Map<string, THREE.Material>();
  const tinted = new Set(tintMaterials(set));
  const materialFor = (original: THREE.Material, white: boolean) => {
    const part = set.baseMaterial && original.name === set.baseMaterial ? 'base' : tinted.has(original.name) ? 'tint' : null;
    if (!part) return original;
    const side = sideKey(white);
    const key = `${side}:${part}:${original.uuid}`;
    let material = sideMaterials.get(key);
    if (!material) {
      const copy = (original as THREE.MeshStandardMaterial).clone();
      copy.color = new THREE.Color(sideColor(set, side, part));
      material = copy;
      sideMaterials.set(key, material);
    }
    return material;
  };

  const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.6, roughness: 0.35 });
  const stone = new THREE.MeshStandardMaterial({ ...stoneMaps, color: '#9c9a94', roughness: 0.8 });
  const sideCloth = {
    white: new THREE.MeshStandardMaterial({ color: sideColor(set, 'white', 'base'), roughness: 0.6 }),
    black: new THREE.MeshStandardMaterial({ color: sideColor(set, 'black', 'base'), roughness: 0.6 }),
  };
  const puffMaterial = new THREE.MeshBasicMaterial({ color: '#f4efe6', transparent: true, opacity: 0.85 });
  const ballGeometry = new THREE.SphereGeometry(0.12, 12, 8);
  const shadowGeometry = new THREE.PlaneGeometry(0.92, 0.92);
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.6 });

  const makeHat = (type: PieceType, white: boolean): THREE.Group => {
    const hat = new THREE.Group();
    const cloth = white ? sideCloth.white : sideCloth.black;
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      hat.add(mesh);
      return mesh;
    };
    const around = (n: number, r: number, fn: (x: number, z: number, i: number) => void) => {
      for (let i = 0; i < n; i++) fn(Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r, i);
    };
    switch (type) {
      case 'k':
        add(new THREE.CylinderGeometry(0.11, 0.1, 0.07, 20, 1, true), gold, 0, 0.035);
        around(5, 0.1, (x, z) => add(new THREE.ConeGeometry(0.025, 0.07, 8), gold, x, 0.1, z));
        add(new THREE.BoxGeometry(0.025, 0.1, 0.025), gold, 0, 0.12);
        add(new THREE.BoxGeometry(0.07, 0.025, 0.025), gold, 0, 0.14);
        break;
      case 'q':
        add(new THREE.TorusGeometry(0.09, 0.018, 8, 24), gold, 0, 0.02).rotation.x = Math.PI / 2;
        around(6, 0.09, (x, z) => add(new THREE.SphereGeometry(0.022, 10, 8), gold, x, 0.055, z));
        add(new THREE.SphereGeometry(0.03, 12, 10), new THREE.MeshStandardMaterial({ color: '#c0304a', roughness: 0.2 }), 0, 0.07);
        break;
      case 'r':
        add(new THREE.CylinderGeometry(0.1, 0.11, 0.1, 16), stone, 0, 0.05);
        around(4, 0.085, (x, z) => add(new THREE.BoxGeometry(0.05, 0.05, 0.05), stone, x, 0.12, z));
        break;
      case 'b':
        add(new THREE.ConeGeometry(0.085, 0.22, 16), cloth, 0, 0.11);
        add(new THREE.CylinderGeometry(0.087, 0.087, 0.03, 16), gold, 0, 0.02);
        break;
      case 'n':
        add(new THREE.ConeGeometry(0.03, 0.14, 8), cloth, -0.06, 0.06).rotation.z = 0.3;
        add(new THREE.ConeGeometry(0.03, 0.14, 8), cloth, 0.06, 0.06).rotation.z = -0.3;
        add(new THREE.BoxGeometry(0.03, 0.06, 0.18), gold, 0, 0.03, -0.02);
        break;
      case 'p':
        add(new THREE.SphereGeometry(0.08, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), cloth);
        break;
    }
    return hat;
  };

  const makeActor = (type: PieceType, white: boolean): Actor => {
    const gltf = models(type, white);
    const { height: baseHeight, bottom: baseY } = sizeOf(gltf);
    const model = cloneSkinned(gltf.scene);
    model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.name !== 'kontur';
      mesh.frustumCulled = false;
      // Trefferprüfung (#2218): Die Hülle der Figur prüft `hitFigure`; three merkte sich hier sonst die Maße der ersten Haltung.
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        const skinned = mesh as THREE.SkinnedMesh;
        skinned.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
        skinned.boundingBox = new THREE.Box3(new THREE.Vector3(-1e4, -1e4, -1e4), new THREE.Vector3(1e4, 1e4, 1e4));
      }
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => materialFor(m, white)) : materialFor(mesh.material, white);
    });
    const height = set.height[type];
    const scale = height / baseHeight;
    model.scale.setScalar(scale);
    model.position.y = -baseY * scale;
    const group = new THREE.Group();
    group.add(model);
    // Weicher Schatten dort, wo die Figur steht; er bleibt beim Springen am Boden (`liftActor`).
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.name = 'kontaktschatten';
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = SHADOW_Y;
    shadow.raycast = () => {};
    group.add(shadow);

    // Sockel in der Farbe der Seite – damit beide Seiten auch von oben klar zu trennen sind. Bringt das Modell
    // einen eigenen, gemalten Sockel mit, trägt der die Farbe und die Scheibe entfällt.
    const ownBase = set.ownBase ? model.getObjectByName(set.ownBase) : undefined;
    if (!ownBase) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.05, 32), white ? sideCloth.white : sideCloth.black);
      base.position.y = 0.025;
      base.receiveShadow = true;
      group.add(base);
    }

    if (set.hats) {
      group.updateMatrixWorld(true);
      const head = findBone(model, 'Head');
      const hat = makeHat(type, white);
      hat.scale.setScalar(height / 0.8);
      hat.position.y = height - 0.04 * (height / 0.8);
      group.add(hat);
      group.updateMatrixWorld(true);
      head?.attach(hat);
    }

    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of gltf.animations) actions.set(clip.name, mixer.clipAction(clip));
    return { type, white, group, mixer, actions, current: null, base: ownBase ? { node: ownBase, restY: ownBase.position.y } : undefined };
  };

  const makePuff = () => {
    const cloud = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const ball = new THREE.Mesh(ballGeometry, puffMaterial);
      const angle = (i / 7) * Math.PI * 2;
      ball.userData.dir = new THREE.Vector3(Math.cos(angle), 0.3 + (i % 3) * 0.25, Math.sin(angle));
      cloud.add(ball);
    }
    return cloud;
  };

  // Trefferflächen (#2218): je Art einmal die Figur in Ruhehaltung ausmessen.
  const hitSize = Object.fromEntries(
    PIECE_TYPES.map((type) => {
      const actor = makeActor(type, true);
      play(actor, set.clips.idle);
      actor.mixer.update(0);
      actor.group.updateMatrixWorld(true);
      const points: { r: number; y: number }[] = [];
      const point = new THREE.Vector3();
      actor.group.traverse((object) => {
        const mesh = object as THREE.Mesh;
        const count = mesh.isMesh && mesh.name !== 'kontaktschatten' ? (mesh.geometry.getAttribute('position')?.count ?? 0) : 0;
        const step = Math.max(1, Math.floor(count / 1500));
        for (let i = 0; i < count; i += step) {
          mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
          points.push({ r: Math.hypot(point.x, point.z), y: point.y });
        }
      });
      actor.mixer.stopAllAction();
      return [type, hitShape(points)];
    }),
  ) as Record<PieceType, HitShape>;

  return { makeActor, makePuff, hitSize };
}

function findBone(root: THREE.Object3D, name: string): THREE.Bone | undefined {
  let found: THREE.Bone | undefined;
  root.traverse((object) => {
    if (!found && (object as THREE.Bone).isBone && object.name === name) found = object as THREE.Bone;
  });
  return found;
}

/** Klassische Holz-Schachuhr hinter dem Brett (#1460): zwei Zifferblätter, wippende Metall-Druckknöpfe. */
function ChessClock3D({ turn, running }: { turn: 'w' | 'b'; running: boolean }) {
  const handW = useRef<THREE.Mesh>(null);
  const handB = useRef<THREE.Mesh>(null);
  const btnW = useRef<THREE.Mesh>(null);
  const btnB = useRef<THREE.Mesh>(null);
  const [pulse, setPulse] = useState(0);
  const elapsed = useRef({ w: 0, b: 0 });

  useFrame((_, dt) => {
    if (running) {
      elapsed.current[turn] += dt;
    }
    if (handW.current) handW.current.rotation.z = -(elapsed.current.w * Math.PI) / 30;
    if (handB.current) handB.current.rotation.z = -(elapsed.current.b * Math.PI) / 30;
    const goalW = turn === 'w' ? 0.52 : 0.42;
    const goalB = turn === 'b' ? 0.52 : 0.42;
    const extra = pulse > 0 ? -0.05 : 0;
    if (btnW.current) btnW.current.position.y += (goalW + (turn === 'w' ? extra : 0) - btnW.current.position.y) * Math.min(1, dt * 14);
    if (btnB.current) btnB.current.position.y += (goalB + (turn === 'b' ? extra : 0) - btnB.current.position.y) * Math.min(1, dt * 14);
  });

  useEffect(() => {
    if (pulse <= 0) return;
    const id = setTimeout(() => setPulse(0), 160);
    return () => clearTimeout(id);
  }, [pulse]);

  return (
    <group
      position={[0, -0.185, -5.35]}
      onClick={(e) => {
        e.stopPropagation();
        setPulse((n) => n + 1);
      }}
    >
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.6, 0.85, 0.55]} />
        <meshStandardMaterial color="#5c361e" roughness={0.55} />
      </mesh>
      <group position={[-0.38, 0.02, 0.285]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.28, 0.28, 0.02, 24]} />
          <meshStandardMaterial color="#f5ebd6" roughness={0.4} />
        </mesh>
        <mesh ref={handW} position={[0, 0, 0.02]}>
          <boxGeometry args={[0.03, 0.22, 0.01]} />
          <meshStandardMaterial color="#23170f" />
        </mesh>
      </group>
      <group position={[0.38, 0.02, 0.285]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.28, 0.28, 0.02, 24]} />
          <meshStandardMaterial color="#f5ebd6" roughness={0.4} />
        </mesh>
        <mesh ref={handB} position={[0, 0, 0.02]}>
          <boxGeometry args={[0.03, 0.22, 0.01]} />
          <meshStandardMaterial color="#23170f" />
        </mesh>
      </group>
      <mesh ref={btnW} position={[-0.38, 0.5, 0]}>
        <cylinderGeometry args={[0.14, 0.14, 0.18, 20]} />
        <meshStandardMaterial color={turn === 'w' ? GOLD : '#a88b5a'} metalness={0.55} roughness={0.3} />
      </mesh>
      <mesh ref={btnB} position={[0.38, 0.44, 0]}>
        <cylinderGeometry args={[0.14, 0.14, 0.18, 20]} />
        <meshStandardMaterial color={turn === 'b' ? GOLD : '#a88b5a'} metalness={0.55} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** Blick in die Miniaturwelt, in den Einheiten des 3D-Schachs (20 je Meter am Tisch). */
const SCHAUPLATZ_BLICK: { position: [number, number, number]; target: [number, number, number]; fov: number; far: number; maxPolar: number } = { position: [0, 11.4, 13.8], target: [0, 0.4, -0.2], fov: 42, far: 600, maxPolar: 1.3 };

/**
 * Kulisse des 3D-Schachs (#1498): über die Zuordnung (Spiel `chess`, Tischart Brett). Das Schachbrett hier
 * rechnet in Einheiten (×20 gegenüber dem Tisch-Baukasten), die Grundfläche entspricht 0,45 m.
 */
const CHESS_FOOTPRINT = squareFootprint(0.45);
function ChessBackdrop() {
  const ort = useSchachOrt();
  const { backdrop, options } = useMemo(() => backdropFor({ gameId: 'chess', kind: 'brett', footprint: CHESS_FOOTPRINT }), []);
  const Kulisse = ort?.Component ?? backdrop.Component;
  return <Kulisse footprint={CHESS_FOOTPRINT} options={options} worldScale={20} yOffset={-0.41} />;
}

/** Ort des Schachs in Mutschelbach (#2577): Miniaturwelt und weiterer Blick; sonst `null`. */
function useSchachOrt() {
  const wahl = useSyncExternalStore(beiSchauplatz, () => schauplatzFuer('chess'), () => null);
  return useMemo(() => (wahl ? { Component: wahl.Component, blick: SCHAUPLATZ_BLICK } : null), [wahl]);
}

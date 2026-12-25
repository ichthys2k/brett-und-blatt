/**
 * Die 3D-Szene: Taverne, Plätze, Brett oder 2D-Fenster. Läuft im Browser mit Maus und in der
 * Brille mit Controllern oder Händen (Zeigen, Antippen, Greifen über @react-three/xr).
 */
import type { ClientMessage, GameMessage, RoomMessage } from '@brett-und-blatt/online';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { XR, XROrigin, useXR, type XRStore } from '@react-three/xr';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Vector3, type Group } from 'three';
import { isBoardGame } from '../catalog';
import type { GuestControls } from './panel-extra';
import type { Signal } from '../net';
import { BaukastenTable } from './BaukastenTable';
import { hasTable, tableFor } from '../tables';
import { Tafel } from './boards5';
import { eggCast } from './egg-cast';
import { EggFigures } from './EggFigures';
import { isQuizHullId } from '@brett-und-blatt/engine';
import { InputDesk } from './input';
import { QuestionFigure } from './QuestionFigure';
import { CAPTURED_GAMES, CapturedTray } from './Captured';
import { hiddenMoveIndexes, inputPlan } from './input-spec';
import { CardTable, isCardGame } from './cards';
import { Panel, ReactionBar, type VoiceControls } from './Panel';
import { Ceremony } from './Ceremony';
import { TurnBanner } from './TurnBanner';
import type { AfterState } from './round-end';
import { StartBoard, type StartControls } from './StartBoard';
import { IntroGate } from './IntroBoard';
import { Seats, seatAngle, type SeatInfo } from './Seats';
import { GameTable, TABLE_CENTER, TavernRoom } from './Tavern';
import { FIRE_POSITION, beforeFireplace } from '../world';
import { PhysicsLoader } from './PhysicsLoader';
import { NoticeBoard, Shelf } from './Aushang';
import { WorldPortalBoard } from './WorldPortal';
import { TournamentScreen } from './TurnierLeinwand';
import { StubeDoor, TrophyShelf } from './Stube';
import type { Showcase } from '../stube';
import { DesktopLocomotion, XRLocomotion } from './Locomotion';
import { FixedSeats, GameSeatTargets } from './Seating';
import { GAME_TABLE as GAME_TABLE_SPOT, chairPosition } from '../world';
import { spectatorView, yawTowards } from '../seating';
import { BOT_FIGURE } from '../figures';
// Sitzende Roboter für Bots (T4): nachgeladen wie alle Figuren.
const SeatedFigure = lazy(() => import('./Avatar').then((m) => ({ default: m.SeatedFigure })));
import { originDirToWorld, originToWorld } from '../xr-origin';
import { PerfStats } from './PerfStats';
import { bindHapticSession, pulse } from '../haptics';
import { bindPressSession } from '../press-tracking';
import { alignOffset, type Offset } from './view-align';
import { SCALE_STEP, TablePlacer, clampScale, placementOrigin, scaleAboutTable, type Placement } from './Placement';
import { handAnchor } from '../hand-fan';
import { ensureControllers } from '../controllers';
import { POSTURE_LIFT, getPosture, holdingHand, onUiStateChange, setHomeSpot } from '../ui-state';
import { WristMenu } from './WristMenu';
import { clampOffset, dragOffset, inEdgeZone, nextGrabMode, pinchScale, tableGrab, tableLocked, type Offset as GrabOffset } from '../table-grab';
import { angleDelta, lineAngle, snapYaw, tableFrame, worldToTable } from '../table-frame';
import { GESTURE_REACTION, GestureTracker, fingerCurls, gesturesEnabled, type Joints, type Vec3 } from '../gestures';
import { presence } from '../presence';
import { hands, knockStore } from '../knock';
import { ControllerThumbs, fingersFromController, isThumbsUp } from '../controller-fingers';
import { SpatialAudio } from './SpatialAudio';
import type { VoiceChat } from '@brett-und-blatt/rtc';
import { Figures, POSE_STALE_MS, PoseSender } from './Meet';
import { OwnArms } from './ArmLimbs';
import type { PeerMesh } from '../peers';

interface SceneProps {
  /** Tür zur eigenen Stube bzw. zurück in die Taverne (#1123). */
  door?: { label: string; onPress: () => void } | null;
  /** Pokalregal in der Stube (#1123): eigenes oder das der Gastgeberin. */
  shelf?: Showcase | null;
  store: XRStore;
  room: RoomMessage | null;
  game: GameMessage | null;
  you: string | null;
  signals: Signal[];
  send: (m: ClientMessage) => void;
  onMove: (index: number) => void;
  /** Ortszeit der letzten game-Nachricht, zum Weiterzählen der Uhren. */
  gameAt: number;
  /** VR-Treffpunkt (#351): Verbindungen zu den anderen Brillen und wer gerade mit Brille da ist. */
  mesh: PeerMesh | null;
  xrMembers: string[];
  /** Öffentliche Taverne (#916): fremde Avatare näher als 60 cm ausblenden. */
  bubble?: boolean;
  /** Sprachchat (#352): Bedienung für das 2D-Fenster und wer gerade spricht. */
  voice: VoiceControls;
  speaking: string[];
  /** Sprachchat-Objekt für räumliche Stimmen (#381). */
  voiceChat?: VoiceChat | null;
  /** Letzte Fehlermeldung des Raums (abgelehnte Eingabe), löst einen Fehlerimpuls aus. */
  error?: string | null;
  /** Öffentliche Taverne: Gäste ausblenden und melden (Fenster über dem Tisch). */
  guests?: GuestControls | null;
  onLeave: () => void;
  /** Tafel am Eingang, solange kein Tisch gewählt ist. */
  start?: StartControls | null;
  /** Hinweis, solange der Tisch noch nicht da ist. */
  note?: string | null;
  /** Abstimmung am Rundenende. */
  after?: AfterState | null;
  /** Ohne Brille und ohne sichtbare Szene nur bei Bedarf zeichnen. */
  idle?: boolean;
}

const VIEW_KEY = 'brett-und-blatt-xr-tisch';
const SCALE_KEY = 'brett-und-blatt-xr-tischgroesse';
const YAW_KEY = 'brett-und-blatt-xr-tischdrehung';

function readYaw(): number {
  try {
    const value = Number(localStorage.getItem(YAW_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function readScale(): number {
  try {
    const value = Number(localStorage.getItem(SCALE_KEY));
    return value > 0 ? clampScale(value) : 1;
  } catch {
    return 1;
  }
}

/** Tischhöhe und Abstand je Gerät (Sitzen oder Stehen); verschiebt den eigenen Standpunkt. */
function useViewOffset() {
  const [offset, setOffset] = useState<GrabOffset>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null') as { x?: number; y?: number; z?: number } | null;
      return clampOffset({ x: raw?.x ?? 0, y: raw?.y ?? 0, z: raw?.z ?? 0 });
    } catch {
      return { x: 0, y: 0, z: 0 };
    }
  });
  const save = (next: GrabOffset) => {
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify(next));
    } catch {
      // ohne Speicher gilt die Einstellung nur bis zum Neuladen
    }
  };
  const change = (dy: number, dz: number) =>
    setOffset((o) => {
      const next = clampOffset({ ...o, y: o.y + dy, z: o.z + dz });
      save(next);
      return next;
    });
  return {
    offset,
    // Während des Greifens (#387) laufend setzen, am Ende einmal speichern.
    live: (next: GrabOffset) => setOffset(next),
    save,
    adjust: {
      up: () => change(0.05, 0),
      down: () => change(-0.05, 0),
      closer: () => change(0, -0.05),
      farther: () => change(0, 0.05),
      reset: () => {
        const zero = { x: 0, y: 0, z: 0 };
        setOffset(zero);
        save(zero);
      },
    },
  };
}

/** Restzeit als m:ss, weitergezählt seit der letzten Nachricht. */
function clockText(game: GameMessage, seat: number, gameAt: number, now: number): string {
  const reading = game.clocks[seat];
  if (!reading || reading.leftMs === null || reading.leftMs === undefined) return '';
  const left = Math.max(0, reading.running ? reading.leftMs - (now - gameAt) : reading.leftMs);
  const s = Math.ceil(left / 1000);
  return `⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Frames, die nach dem Eintreten oder Neuausrichten gewartet werden, bis die Kopfhaltung stimmt. */
const ALIGN_SETTLE_FRAMES = 20;

/**
 * Misst in der Brille einmal die Kopfposition (nach dem Eintreten und nach jedem Neuausrichten)
 * und meldet die Verschiebung, mit der man mittig vor dem Tisch und über der Tischplatte sitzt (#365).
 */
function HeadAlign({ origin, onAlign }: { origin: [number, number, number]; onAlign: (offset: Offset) => void }) {
  const camera = useThree((s) => s.camera);
  const frames = useRef(0);
  const measured = useRef(false);
  const space = useRef<XRReferenceSpace | null>(null);
  const originRef = useRef(origin);
  originRef.current = origin;
  const head = useMemo(() => new Vector3(), []);
  useFrame((state) => {
    if (!state.gl.xr.isPresenting) {
      frames.current = 0;
      measured.current = false;
      space.current = null;
      return;
    }
    // Meta-Taste gedrückt halten: Der Bezugsraum meldet „reset“, dann neu messen.
    const current = state.gl.xr.getReferenceSpace();
    if (current && current !== space.current) {
      space.current = current;
      current.addEventListener('reset', () => {
        frames.current = 0;
        measured.current = false;
      });
    }
    if (measured.current) return;
    frames.current += 1;
    if (frames.current < ALIGN_SETTLE_FRAMES) return;
    camera.getWorldPosition(head);
    const o = originRef.current;
    onAlign(alignOffset({ x: head.x - o[0], y: head.y - o[1], z: head.z - o[2] }));
    measured.current = true;
  });
  return null;
}

/** Schreibt die Lage der linken Hand (Haltehand) und des Kopfes im Tischsystem für den Kartenfächer (#384). */
function HandAnchor() {
  const { camera, gl } = useThree();
  const tmp = useRef(new Vector3());
  useFrame((_, __, frame) => {
    handAnchor.active = false;
    const session = gl.xr.getSession();
    if (!session) return;
    session.inputSources.forEach((source, i) => {
      if (source.handedness !== holdingHand()) return;
      let p: Vector3;
      if (source.hand) {
        // Handtracking (#384): Der Fächer hängt am Handgelenk, nicht am Zeigestrahl der Hand.
        const space = gl.xr.getReferenceSpace();
        const joint = source.hand.get('wrist');
        const pose = joint && space && frame ? frame.getJointPose?.(joint, space) : undefined;
        if (!pose) return;
        p = new Vector3(...originToWorld(pose.transform.position));
      } else {
        const controller = gl.xr.getController(i);
        if (!controller.visible) return;
        p = new Vector3(...originToWorld(controller.position));
      }
      const q = worldToTable([p.x, p.y, p.z]);
      handAnchor.active = true;
      handAnchor.x = q[0];
      handAnchor.y = q[1];
      handAnchor.z = q[2];
    });
    camera.getWorldPosition(tmp.current);
    const h = worldToTable([tmp.current.x, tmp.current.y, tmp.current.z]);
    handAnchor.headX = h[0]!;
    handAnchor.headZ = h[2]!;
  });
  return null;
}

const JOINT_NAMES = {
  wrist: 'wrist',
  thumbTip: 'thumb-tip',
  indexTip: 'index-finger-tip',
  indexKnuckle: 'index-finger-phalanx-proximal',
  middleTip: 'middle-finger-tip',
  middleKnuckle: 'middle-finger-phalanx-proximal',
  ringTip: 'ring-finger-tip',
  ringKnuckle: 'ring-finger-phalanx-proximal',
  littleTip: 'pinky-finger-tip',
  littleKnuckle: 'pinky-finger-phalanx-proximal',
} as const;

function readJoints(frame: XRFrame, hand: XRHand, space: XRReferenceSpace): Joints | null {
  const out: Partial<Record<keyof typeof JOINT_NAMES, Vec3>> = {};
  for (const [key, name] of Object.entries(JOINT_NAMES) as [keyof typeof JOINT_NAMES, XRHandJoint][]) {
    const joint = hand.get(name);
    const pose = joint ? frame.getJointPose?.(joint, space) : undefined;
    if (!pose) return null;
    out[key] = [pose.transform.position.x, pose.transform.position.y, pose.transform.position.z];
  }
  return out as Joints;
}

/** Gesten als Reaktionen (#386): Daumen hoch, Winken, Klatschen aus dem Handtracking. */
function GestureWatcher({ send }: { send: (m: ClientMessage) => void }) {
  const gl = useThree((s) => s.gl);
  const tracker = useRef(new GestureTracker());
  const controllerThumbs = useRef({ left: new ControllerThumbs(), right: new ControllerThumbs() });
  useFrame((_, __, frame) => {
    presence.fingers.left = null;
    presence.fingers.right = null;
    if (!frame) return;
    const session = gl.xr.getSession();
    const space = gl.xr.getReferenceSpace();
    if (!session || !space) return;
    const hands: { left: Joints | null; right: Joints | null } = { left: null, right: null };
    const now = performance.now();
    for (const source of session.inputSources) {
      if (source.handedness !== 'left' && source.handedness !== 'right') continue;
      if (source.hand) {
        hands[source.handedness] = readJoints(frame, source.hand, space);
        continue;
      }
      // Controller (T5, #912): Fingerstellung aus Abzug, Griff und Daumen auf Stick oder Tasten.
      const pad = source.gamepad;
      if (!pad) continue;
      const b = pad.buttons;
      const fingers = fingersFromController({ trigger: b[0]?.value ?? 0, grip: b[1]?.value ?? 0, thumbDown: [3, 4, 5].some((i) => Boolean(b[i]?.touched || b[i]?.pressed)) });
      presence.fingers[source.handedness] = fingers;
      // Daumen hoch kurz halten = 👍 (nicht beim Greifen von Tisch oder Figur).
      const thumbs = gesturesEnabled() && !tableGrab.active && !presence.held && isThumbsUp(fingers);
      if (controllerThumbs.current[source.handedness].feed(now, thumbs)) {
        send({ type: 'react', emoji: '👍' });
        pulse('turn');
      }
    }
    // Fingerhaltung für die Mitspieler (#385), unabhängig davon, ob Gesten an sind.
    if (hands.left) presence.fingers.left = fingerCurls(hands.left);
    if (hands.right) presence.fingers.right = fingerCurls(hands.right);
    if (!gesturesEnabled()) return;
    if (!hands.left && !hands.right) return;
    const gesture = tracker.current.feed(now, hands);
    if (gesture) {
      send({ type: 'react', emoji: GESTURE_REACTION[gesture] });
      pulse('turn');
    }
  });
  return null;
}

/**
 * Hände für das Umwerfen (T7, #914): Lage und Geschwindigkeit jeder Hand in Weltkoordinaten – mit
 * Handtracking die Zeigefingerspitze, sonst der Griff des Controllers. Ohne Brille leer.
 */
function HandProbe() {
  const gl = useThree((s) => s.gl);
  const last = useRef(new Map<string, { at: [number, number, number]; t: number }>());
  useFrame((_, __, frame) => {
    const session = gl.xr.getSession();
    const space = gl.xr.getReferenceSpace();
    const points: { at: [number, number, number]; velocity: [number, number, number] }[] = [];
    const now = performance.now();
    if (session && space && frame) {
      session.inputSources.forEach((source, i) => {
        let local: { x: number; y: number; z: number } | null = null;
        if (source.hand) {
          const joint = source.hand.get('index-finger-tip');
          const pose = joint ? frame.getJointPose?.(joint, space) : undefined;
          if (pose) local = pose.transform.position;
        } else {
          const grip = gl.xr.getControllerGrip(i);
          if (grip.visible) local = grip.position;
        }
        if (!local) return;
        const at = originToWorld(local);
        const key = source.handedness;
        const before = last.current.get(key);
        last.current.set(key, { at, t: now });
        if (!before || now - before.t > 100 || now === before.t) return;
        const dt = (now - before.t) / 1000;
        points.push({ at, velocity: [(at[0] - before.at[0]) / dt, (at[1] - before.at[1]) / dt, (at[2] - before.at[2]) / dt] });
      });
    }
    hands.points = points;
  });
  return null;
}

/** Tisch mit den Händen greifen (#387): Griff-Taste an der Tischkante; eine Hand verschiebt und hebt, zwei skalieren. */
function TableGrab({ origin, mixed, offset, onOffset, onSaveOffset, tableScale, onScale, onSaveScale, yaw, onYaw, onSaveYaw }: { origin: [number, number, number]; mixed: boolean; offset: GrabOffset; onOffset: (o: GrabOffset) => void; onSaveOffset: (o: GrabOffset) => void; tableScale: number; onScale: (k: number) => void; onSaveScale: (k: number) => void; yaw: number; onYaw: (a: number) => void; onSaveYaw: (a: number) => void }) {
  const gl = useThree((s) => s.gl);
  const live = useRef({ origin, offset, tableScale, yaw });
  live.current = { origin, offset, tableScale, yaw };
  const state = useRef<{ mode: 'none' | 'move' | 'scale'; hand0: Vec3; offset0: GrabOffset; dist0: number; scale0: number; last: GrabOffset; lastScale: number; angle0: number; yaw0: number; lastYaw: number }>({ mode: 'none', hand0: [0, 0, 0], offset0: offset, dist0: 0, scale0: 1, last: offset, lastScale: 1, angle0: 0, yaw0: 0, lastYaw: 0 });
  useFrame(() => {
    const s = state.current;
    const session = gl.xr.getSession();
    const grips: { p: Vec3; zone: boolean }[] = [];
    if (session && !tableLocked()) {
      session.inputSources.forEach((source, i) => {
        if (!source.gamepad?.buttons[1]?.pressed) return;
        const controller = gl.xr.getController(i);
        if (!controller.visible) return;
        // Bewegungen in Weltrichtung (Standpunkt gedreht, T2), Lage am Tisch in Weltkoordinaten.
        const p: Vec3 = originDirToWorld(controller.position);
        const inTable: Vec3 = originToWorld(controller.position);
        const zone = inEdgeZone(worldToTable(inTable), TABLE_CENTER);
        grips.push({ p, zone });
      });
    }
    const gripped = grips.filter((g) => g.zone);
    const startScale = () => {
      // Zwei Hände: drehen (immer) und skalieren (nur Mixed Reality).
      Object.assign(s, { mode: 'scale', angle0: lineAngle(gripped[0]!.p, gripped[1]!.p), yaw0: live.current.yaw, lastYaw: live.current.yaw, dist0: Math.hypot(gripped[0]!.p[0] - gripped[1]!.p[0], gripped[0]!.p[1] - gripped[1]!.p[1], gripped[0]!.p[2] - gripped[1]!.p[2]), scale0: live.current.tableScale, lastScale: live.current.tableScale });
    };
    if (s.mode === 'none') {
      const next = nextGrabMode('none', gripped.length);
      if (next === 'scale') {
        startScale();
        tableGrab.active = true;
        pulse('select');
      } else if (next === 'move') {
        Object.assign(s, { mode: 'move', hand0: gripped[0]!.p, offset0: live.current.offset, last: live.current.offset });
        tableGrab.active = true;
        pulse('select');
      }
      return;
    }
    // Zweite Hand greift später zu (#585): Verschieben abschließen und auf Drehen/Skalieren wechseln.
    if (s.mode === 'move' && nextGrabMode('move', gripped.length) === 'scale') {
      onSaveOffset(s.last);
      startScale();
      pulse('select');
      return;
    }
    if (s.mode === 'move') {
      if (gripped.length === 0) {
        onSaveOffset(s.last);
        s.mode = 'none';
        tableGrab.active = false;
        return;
      }
      s.last = dragOffset(s.offset0, s.hand0, gripped[0]!.p);
      onOffset(s.last);
      return;
    }
    // Drehen und Skalieren mit zwei Händen
    if (gripped.length < 2) {
      if (mixed) onSaveScale(s.lastScale);
      s.lastYaw = snapYaw(s.lastYaw);
      onYaw(s.lastYaw);
      onSaveYaw(s.lastYaw);
      s.mode = 'none';
      tableGrab.active = false;
      return;
    }
    const d = Math.hypot(gripped[0]!.p[0] - gripped[1]!.p[0], gripped[0]!.p[1] - gripped[1]!.p[1], gripped[0]!.p[2] - gripped[1]!.p[2]);
    if (mixed) {
      s.lastScale = pinchScale(s.scale0, s.dist0, d);
      onScale(s.lastScale);
    }
    // Die Tischdrehung folgt der Drehung der Linie zwischen den Händen (von oben gesehen).
    s.lastYaw = s.yaw0 - angleDelta(s.angle0, lineAngle(gripped[0]!.p, gripped[1]!.p));
    onYaw(s.lastYaw);
  });
  return null;
}

/** Meldet dem Vibrationshelfer (#380) und dem Greif-Baustein (#382, Ende des Drückens) die laufende Sitzung. */
function HapticsBridge() {
  const gl = useThree((state) => state.gl);
  // Controller-Gruppen vor dem Sitzungsstart anlegen, sonst weist three ihnen beim Start keine Eingabequelle zu (#586).
  ensureControllers(gl.xr);
  useEffect(() => {
    bindHapticSession(() => gl.xr.getSession());
    // Ende jedes Drückens melden (Loslassen beim Greifen auch ohne pointerup, #382).
    let detach: (() => void) | null = null;
    const attach = () => {
      detach?.();
      const session = gl.xr.getSession();
      detach = session ? bindPressSession(session) : null;
    };
    gl.xr.addEventListener('sessionstart', attach);
    gl.xr.addEventListener('sessionend', attach);
    attach();
    return () => {
      gl.xr.removeEventListener('sessionstart', attach);
      gl.xr.removeEventListener('sessionend', attach);
      detach?.();
      bindHapticSession(() => null);
    };
  }, [gl]);
  return null;
}

/** Meldet, ob gerade eine Mixed-Reality-Sitzung läuft (der Zustand ist nur innerhalb von <XR> lesbar). */
function ModeProbe({ onMixed }: { onMixed: (mixed: boolean) => void }) {
  const mixed = useXR((state) => state.mode) === 'immersive-ar';
  useEffect(() => onMixed(mixed), [mixed, onMixed]);
  return null;
}

/** Hintergrund und Nebel der Taverne; in Mixed Reality (#369) keins von beiden, damit das Passthrough-Bild durchscheint. */
function Backdrop() {
  const mixed = useXR((state) => state.mode) === 'immersive-ar';
  if (mixed) return null;
  return (
    <>
      <color attach="background" args={['#1d1510']} />
      <fog attach="fog" args={['#1d1510', 7, 18]} />
    </>
  );
}

/** Ohne Brille: feste Blicke für Bildschirmfotos (`?blick=raum|kamin|tresen|osternest`); sonst Ich-Sicht über `DesktopLocomotion`. */
function DesktopCamera() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    // `?blick=raum` (VR-Taverne T0, #907): Übersicht über den ganzen Schankraum, für Bildschirmfotos und Messungen.
    const view = new URLSearchParams(window.location.search).get('blick');
    if (view === 'raum') {
      camera.position.set(1.2, 2.5, 3.7);
      camera.lookAt(-0.6, 0.6, -1.2);
      return;
    }
    // `?blick=kamin` (T1, #908): nah vor das Feuer.
    if (view === 'kamin') {
      const eye = beforeFireplace(1.0, 0.2);
      camera.position.set(eye[0], 0.85, eye[2]);
      camera.lookAt(FIRE_POSITION[0], 0.35, FIRE_POSITION[2]);
      return;
    }
    // `?blick=tresen` (#1498): Schanktresen mit Vorratsregal und Katze an der linken Wand.
    if (view === 'tresen') {
      camera.position.set(-1.0, 1.75, 0.5);
      camera.lookAt(-3.8, 1.2, -0.9);
      return;
    }
    // `?blick=osternest`: rechts neben dem Kamin, durch den Spalt auf das Versteck.
    if (view === 'osternest') {
      camera.position.set(-1.75, 1.05, -3.72);
      camera.lookAt(-2.6, 0.25, -3.66);
      return;
    }
    // Sonst steuert `DesktopLocomotion` die Ich-Sicht (T2, #909), Start wie bisher am eigenen Platz.
  }, [camera]);
  return null;
}

function seatInfos(room: RoomMessage | null, game: GameMessage | null, you: string | null, gameAt: number, now: number): SeatInfo[] {
  if (game) {
    const count = game.seats.length;
    const winners = game.result?.kind === 'win' ? game.result.winners : [];
    return game.seats.map((seat, index) => {
      const member = room?.members.find((m) => m.id === seat.memberId);
      return {
        index,
        angle: seatAngle(index, game.yourSeat, count),
        mine: index === game.yourSeat,
        avatar: seat.kind === 'bot' ? '🤖' : (member?.avatar ?? seat.avatar ?? '🙂'),
        name: seat.name,
        memberId: seat.memberId,
        bot: seat.kind === 'bot' ? (seat.level ?? null) : null,
        turn: !game.result && game.current.includes(index),
        winner: winners.includes(index),
        clock: game.result ? '' : clockText(game, index, gameAt, now),
      };
    });
  }
  if (!room) return [];
  const seats = room.lobby.seats;
  const mine = seats.findIndex((s) => s.kind === 'human' && s.memberId === you);
  return seats.map((seat, index) => {
    const member = seat.kind === 'human' ? room.members.find((m) => m.id === seat.memberId) : undefined;
    return {
      index,
      angle: seatAngle(index, mine >= 0 ? mine : null, seats.length),
      mine: index === mine,
      avatar: seat.kind === 'bot' ? '🤖' : (member?.avatar ?? '🪑'),
      name: seat.kind === 'bot' ? 'Bot' : (member?.name ?? 'frei'),
      memberId: seat.kind === 'human' ? seat.memberId : null,
      bot: seat.kind === 'bot' ? seat.level : null,
      turn: false,
      winner: false,
    };
  });
}

export function Scene({ store, room, game, you, signals, send, onMove, gameAt, mesh, xrMembers, bubble = false, voice, speaking, voiceChat = null, error = null, door = null, shelf = null, guests = null, onLeave, start = null, note = null, after = null, idle = false }: SceneProps) {
  const [now, setNow] = useState(() => Date.now());
  const ticking = Boolean(game && !game.result && game.clocks.some((c) => c?.running));
  useEffect(() => {
    if (!ticking) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [ticking]);
  // Vibration (#380): „Du bist dran“ beim Wechsel an die Reihe, Fehlerimpuls bei abgelehnter Eingabe.
  const myTurn = Boolean(game && !game.result && game.yourSeat !== null && game.current.includes(game.yourSeat));
  const wasMyTurn = useRef(false);
  useEffect(() => {
    if (myTurn && !wasMyTurn.current) pulse('turn');
    wasMyTurn.current = myTurn;
  }, [myTurn]);
  useEffect(() => {
    if (error) pulse('error');
  }, [error]);
  // Neuer Zug oder neue Runde (T7): Umgeworfenes sofort weg, die Figuren stehen dann ohnehin anders.
  useEffect(() => {
    knockStore.clear();
  }, [game?.version, game?.round, game?.gameId]);
  const { offset, adjust, live, save: saveOffset } = useViewOffset();
  const [, redrawUi] = useState(0);
  useEffect(() => onUiStateChange(() => redrawUi((n) => n + 1)), []);
  const [align, setAlign] = useState<Offset>({ x: 0, y: 0, z: 0 });
  // Mixed Reality (#369, #370): Tisch auf einer echten Fläche (`placed`), verkleinert um `tableScale`.
  const [mixed, setMixed] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState<Placement | null>(null);
  const [tableYaw, setTableYaw] = useState(readYaw);
  const saveYaw = (a: number) => {
    try {
      localStorage.setItem(YAW_KEY, String(a));
    } catch {
      // nur bis zum Neuladen
    }
  };
  const [tableScale, setTableScale] = useState(readScale);
  const saveScale = (k: number) => {
    try {
      localStorage.setItem(SCALE_KEY, String(k));
    } catch {
      // nur bis zum Neuladen
    }
  };
  const base = placed ?? align;
  const origin: [number, number, number] = [base.x + offset.x, base.y - offset.y - POSTURE_LIFT[getPosture()], base.z + offset.z];
  const scale = mixed ? tableScale : 1;
  // Standpunkt der Brille: Grundlage `origin`, dazu Gehen und Drehen (T2, `XRLocomotion`).
  const originRef = useRef<Group>(null);
  // Lage des Tisches für alle Umrechnungen Raum ↔ Tischsystem (#370, #387).
  tableFrame.scale = scale;
  tableFrame.yaw = tableYaw;
  const turn = (deg: number) => {
    const next = snapYaw(tableYaw + (deg * Math.PI) / 180, 15, 8);
    setTableYaw(next);
    saveYaw(next);
  };
  const viewAdjust = {
    ...adjust,
    turnLeft: () => turn(-15),
    turnRight: () => turn(15),
    reset: () => {
      adjust.reset();
      setTableYaw(0);
      saveYaw(0);
    },
  };
  const placement = mixed
    ? {
        placing,
        placed: placed !== null,
        percent: Math.round(tableScale * 100),
        start: () => setPlacing(true),
        cancel: () => setPlacing(false),
        release: () => setPlaced(null),
        bigger: () => setTableScale((k) => (saveScale(clampScale(k + SCALE_STEP)), clampScale(k + SCALE_STEP))),
        smaller: () => setTableScale((k) => (saveScale(clampScale(k - SCALE_STEP)), clampScale(k - SCALE_STEP))),
      }
    : undefined;
  const seats = seatInfos(room, game, you, gameAt, now).map((s) => (s.memberId && speaking.includes(s.memberId) ? { ...s, speaking: true } : s));

  // Zuschauerplatz (#1122): ohne Platz in einer laufenden Partie hinter dem Tisch zwischen zwei Plätzen stehen.
  const spectatorKey = (() => {
    if (!game || game.yourSeat !== null || !you || !room) return null;
    const seated = new Set(game.seats.map((s) => s.memberId).filter(Boolean));
    const watching = room.members.filter((m) => m.connected && !seated.has(m.id)).map((m) => m.id).sort();
    return `${game.seats.length}:${Math.max(0, watching.indexOf(you))}`;
  })();
  useEffect(() => {
    if (!spectatorKey) return setHomeSpot(null);
    const [count, k] = spectatorKey.split(':').map(Number);
    setHomeSpot(spectatorView(count!, k!));
  }, [spectatorKey]);
  useEffect(() => () => setHomeSpot(null), []);

    // Figuren der anderen Brillen: nur mit frischer Pose; einmal je Sekunde neu entschieden.
  const [figures, setFigures] = useState<string[]>([]);
  useEffect(() => {
    if (!mesh) return setFigures([]);
    const pick = () => {
      const fresh = xrMembers.filter((id) => id !== you && Date.now() - (mesh.poses.get(id)?.at ?? 0) < POSE_STALE_MS);
      setFigures((before) => (before.join() === fresh.join() ? before : fresh));
    };
    pick();
    const id = window.setInterval(pick, 1000);
    return () => window.clearInterval(id);
  }, [mesh, xrMembers, you]);
  const seatOf = (memberId: string): number | null => {
    if (game) {
      const i = game.seats.findIndex((s) => s.memberId === memberId);
      return i >= 0 ? i : null;
    }
    const i = room?.lobby.seats.findIndex((s) => s.kind === 'human' && s.memberId === memberId) ?? -1;
    return i >= 0 ? i : null;
  };
  const seatCount = game ? game.seats.length : (room?.lobby.seats.length ?? 0);
  const myBase = you ? (seatOf(you) ?? 0) : 0;
  const boardMoves = useMemo(
    () => {
      if (!game) return new Set<number>();
      // Spiele des Baukastens (Bretter und seit S4c alle Kartenspiele) bieten alle Züge am Tisch an, auch Reizen und Ansagen.
      const table = tableFor(game);
      const handled = table ? new Set(table.actions.map((a) => a.move)) : new Set<number>();
      // Beispielzüge zu Spielen mit eigener Eingabe (#358) stehen nicht im Fenster.
      for (const i of hiddenMoveIndexes(game)) handled.add(i);
      return handled;
    },
    [game],
  );
  const playing = game && !game.result ? game : null;
  const moveByValue = (move: unknown) => {
    if (!game) return;
    const index = game.legalMoves.indexOf(move);
    if (index >= 0) {
      pulse('move');
      onMove(index);
    } else if (playing && tableFor(game)) {
      // Freie Wahl am Tisch (Fix gefunden!, S5b): der Zug weicht vom Eintrag in `legalMoves` ab und geht direkt an den Server.
      pulse('move');
      send({ type: 'move', version: playing.version, move });
    }
  };
  const shown = game ?? null;
  return (
    <Canvas camera={{ fov: 60, near: 0.02, far: 40 }} dpr={[1, 2]} frameloop={idle ? 'demand' : 'always'}>
      <XR store={store}>
        <Backdrop />
        <HapticsBridge />
        <HandAnchor />
        <GestureWatcher send={send} />
        <HandProbe />
        {!mixed && <OwnArms />}
        {room && <WristMenu origin={origin} canResign={Boolean(game?.canResign && !game.result)} send={send} />}
        <TableGrab origin={origin} yaw={tableYaw} onYaw={setTableYaw} onSaveYaw={saveYaw} mixed={mixed} offset={offset} onOffset={live} onSaveOffset={saveOffset} tableScale={tableScale} onScale={setTableScale} onSaveScale={saveScale} />
        <SpatialAudio seats={seats} scale={scale} voice={voiceChat} />
        <ModeProbe onMixed={setMixed} />
        <TablePlacer
          active={placing && mixed}
          origin={origin}
          onPlace={(hit) => {
            setPlaced(placementOrigin(hit));
            setPlacing(false);
          }}
        />
        <XROrigin ref={originRef} />
        <XRLocomotion base={origin} originRef={originRef} />
        <DesktopLocomotion />
        <HeadAlign origin={origin} onAlign={setAlign} />
        <DesktopCamera />
        {/* Welt (VR-Taverne T0, #907): Der Schankraum steht fest, nur der Spieltisch dreht und skaliert. */}
        <TavernRoom />
        <PhysicsLoader mixed={mixed} tableScale={scale} />
        {!mixed && <FixedSeats />}
        {/* Anschlagtafel, Welten-Portal und Regal mit Anleitungen (T10 #917, W9 #1621). */}
        {!mixed && <NoticeBoard ownCode={room?.code ?? null} />}
        {!mixed && <WorldPortalBoard ownCode={room?.code ?? null} />}
        {!mixed && room?.match && <TournamentScreen match={room.match} />}
        {!mixed && door && <StubeDoor label={door.label} onPress={door.onPress} />}
        {!mixed && shelf && !room?.match && <TrophyShelf showcase={shelf} />}
        {!mixed && <Shelf gameId={room?.lobby.gameId ?? null} />}
        <PerfStats />
        <group position={TABLE_CENTER} rotation={[0, tableYaw, 0]} scale={scale}>
        <group position={[-TABLE_CENTER[0], -TABLE_CENTER[1], -TABLE_CENTER[2]]}>
        <GameTable chairs={seats.filter((s) => !s.mine).map((s) => ({ angle: s.angle, mine: false }))} />
        {!mixed &&
          seats
            .filter((s) => s.bot !== null && !s.mine)
            .map((s) => {
              const at = chairPosition(GAME_TABLE_SPOT, s.angle);
              return (
                <Suspense key={`bot-${s.index}`} fallback={null}>
                  <SeatedFigure figure={BOT_FIGURE} at={at} yaw={yawTowards(at, GAME_TABLE_SPOT.center)} cheer={s.winner} />
                </Suspense>
              );
            })}
        {!mixed && (
          <GameSeatTargets
            seats={seats.filter((s) => !s.mine).map((s) => ({ index: s.index, angle: s.angle }))}
            mine={seats.find((s) => s.mine)?.index ?? -1}
            free={(i) => {
              const seat = room?.lobby.seats[i];
              return Boolean(seat && seat.kind === 'human' && !seat.memberId);
            }}
            playing={room?.phase !== 'lobby'}
            send={send}
          />
        )}
        <Seats seats={seats} signals={signals} memberAvatar={(id) => room?.members.find((m) => m.id === id)?.avatar ?? null} figures={figures} />
        {mesh && <PoseSender mesh={mesh} xrMembers={xrMembers} sendRoomPose={(head) => send({ type: 'pose', head })} origin={origin} scale={scale} />}
        {mesh && <Figures mesh={mesh} members={figures} seatOf={seatOf} mySeatBase={myBase} count={seatCount} infos={seats} signals={signals} bubble={bubble} voiceLevel={(id) => voiceChat?.level(id) ?? 0} />}
        {playing && <TurnBanner game={playing} gameAt={gameAt} />}
        {shown?.result?.kind === 'win' && <Ceremony key={shown.round} winners={seats.filter((s) => s.winner && !s.mine).map((s) => s.angle)} />}
        {shown && (CAPTURED_GAMES as readonly string[]).includes(shown.gameId) && <CapturedTray game={shown} />}
        {/* Tisch-Baukasten (S1, #964): Tic-Tac-Toe, Vier in einer Reihe, Mühle */}
        {shown && hasTable(shown.gameId) && <BaukastenTable key={`${shown.gameId}-${shown.round}`} game={shown} onMove={moveByValue} />}
        {shown && !isBoardGame(shown.gameId) && !isCardGame(shown.gameId) && !hasTable(shown.gameId) && !(playing && !isQuizHullId(playing.gameId) && inputPlan(playing)) && <Tafel game={shown} lift={eggCast(shown).length > 0 ? 0.24 : 0} />}
        {/* Weg zum Drachenei: die Figuren stehen vor der angehobenen Tafel */}
        {shown && <EggFigures game={shown} />}
        {playing && <QuestionFigure game={playing} />}
        {playing && <InputDesk game={playing} onMove={(move) => {
          pulse('move');
          send({ type: 'move', version: playing.version, move });
        }} />}
        {shown && isCardGame(shown.gameId) && <CardTable key={`${shown.round}-${shown.version}`} game={shown} onMove={moveByValue} />}
        </group>
        </group>
        <IntroGate>
          {start ? (
            <StartBoard start={start} />
          ) : (
            <Panel key={room?.code ?? 'neu'} room={room} game={game} you={you} send={send} boardMoves={playing ? boardMoves : new Set()} onMove={(index) => {
              pulse('move');
              onMove(index);
            }} adjust={viewAdjust} placement={placement} voice={voice} guests={guests} onLeave={onLeave} note={note} after={after} />
          )}
        </IntroGate>
        {room && <ReactionBar send={send} />}
      </XR>
    </Canvas>
  );
}

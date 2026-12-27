/*
 * Lazy-geladene 3D-Bühne & Spieloberfläche für „Gipfelhüpfer“ (#1611, W6 #1618).
 * Verbindet WorldInputManager, WorldTouchControls, WorldCameraRig (side25d / third / vrDiorama),
 * WorldPhysics (Rapier + schaltbare Brücken), W5-Voxel-Deko, AvatarRig3D (Figur + Bestzeit-Geist)
 * und WorldNet (`MeshHostTransport` für 2–8 Spieler).
 */
import { Sonne } from '@brett-und-blatt/welt3d/sonne';
import {
  DEFAULT_FIGURE,
  FIGURE_COLORS,
  FIGURE_SKIN,
  figureFromSeed,
  mathToPlain,
  parsePlayerFigure,
  type FigureSpec,
  type LearnItem, checkTypedChoice } from '@brett-und-blatt/engine';
import { Himmel, tagesHimmel } from '@brett-und-blatt/welt3d/himmel';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import {
  FIXED_STEP,
  GhostRecorder,
  RunRecorder,
  WorldPhysics,
  createRun,
  decodeGhost,
  decodeReplay,
  encodeGhost,
  formatRunDelta,
  formatRunTime,
  ghostAt,
  ghostStepAtX,
  isDiving,
  isPushImmune,
  isStaggered,
  quantizeRunInput,
  runMs,
  runStepsToMs,
  stepRun,
  type CharacterMotionState,
  type CharacterMoveInput,
  type GhostTrack,
  type PushEvent,
  type PushNeighbor,
  type RunState,
  type StoredRun,
  type WorldPhysicsOptions,
  type WorldSensorEvent,
  type WorldStepInfo,
} from '@brett-und-blatt/physik3d';
import {
  EventFeed,
  HudActionButton,
  HudRoot,
  KeyLegend,
  RadialMenu,
  TouchCluster,
  useEventFeed,
  useHudKeys,
  useHudPad,
  useInputDevice,
  PeopleBand,
  ResultCard,
  RunTrack,
  loadBestBook,
  saveBestTime,
  WorldMenu,
  type HudPlacement,
  type PeopleBandProps,
  type WorldMenuSection,
} from '@brett-und-blatt/hud';
import { hintFor, legendEntries, teamTotal, type ActionDef, type TeamMember } from '@brett-und-blatt/hud/light';
import { classLevelName } from '@brett-und-blatt/engine/raetsel/levels';
import { ClassLevelChooser, MathText, RiddleVoice, QuestionBody, useRiddleStock, type SoundName } from '@brett-und-blatt/ui';
import {
  AvatarRig3D,
  GroundMarker,
  MeshHostTransport,
  ServerClock,
  WORLD_POSE_FLAG_CHEER,
  WORLD_POSE_FLAG_GROUNDED,
  WORLD_POSE_FLAG_PET,
  WORLD_POSE_FLAG_SPRINT,
  WORLD_POSE_FLAG_TELEPORT,
  WORLD_POSE_FLAG_WAVE,
  WorldCameraRig,
  WorldInputManager,
  WorldPushGuard,
  WorldTouchControls,
  type AvatarPoseRefState,
  type WorldCameraMode,
  type WorldCameraTarget,
  type WorldContext,
  type WorldContextMetrics,
  type WorldNetChannelMode,
  type WorldRoomBridge,
  decodePushPayload,
  encodePushPayload,
  isPushPayload,
  prefersReducedMotion,
  WorldVrButton,
  WorldVrReturn,
  useWorldVrWindowGuard,
  WorldVrFollow,
  WorldVrWalkScene,
  type WorldVrWalkState,
  createWorldVrStore,
  useWorldVrPresenting,
  useVrLocomotionSettings,
  useWorldVrWalk,
  type WorldVrStore,
  type WorldVrWalkApi,
  type VrForearm,
  VoiceMarks,
} from '@brett-und-blatt/welt3d';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { FARBKURVE, GrafikRegler, useGrafikDpr, useGrafikMenue } from '@brett-und-blatt/welt3d/grafik';
import { DEFAULT_VR_LOCOMOTION, ownReactionClip, vrArmLook, vrLocomotionToggles, vrMoveWorld, type VrLocomotionSettings, type WorldReaction, type WorldReactionChoice, type WorldRunFinish } from '@brett-und-blatt/welt3d/light';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { XrHudProps } from '@brett-und-blatt/hud/xr';
import { CanvasTexture, Light, SRGBColorSpace, type Group, type Object3D } from 'three';
import {
  GIPFEL_COURSE_ORDER,
  GIPFEL_COURSES,
  buildCourseSensors,
  buildCourseStaticColliders,
  isGipfelCourseId,
  projectGipfelMove,
  type GipfelBarSpec,
  type GipfelCourseId,
  type GipfelCourseSpec,
  type GipfelRiddleGateSpec,
} from '../courses';
import { GIPFEL_HUD } from '../hud';
import { discardLegacyGhost, gipfelLevelId, gipfelRunConfig, loadBestRun, saveBestRun } from '../lauf';
import { BAR_HEIGHT, BAR_WIDTH, gipfelBarAngle, gipfelBarPush } from '../mechanics';
import {
  MechanismLog,
  SwitchTracker,
  mechanismPlatforms,
  switchActiveAt,
  type MechMoverSpec,
  type MechSwitchEvent,
} from '@brett-und-blatt/physik3d/mechanism';
import { DEFAULT_STOMP_CONFIG, enemyPoseAt, firstEnemyContact, type EnemySpec } from '@brett-und-blatt/physik3d/stomp';
import { MitspielerNamen, useNamensschilder } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import { meta } from '../meta';
import {
  GIPFEL_WORLD_BOUNDS,
  applyGipfelEvent,
  createGipfelSharedProgress,
  mayApplyGipfelEvent,
  finishName,
  gipfelTeleportTargets,
  isValidGipfelSnapshot,
  mergeGipfelSnapshot,
  MECH_SNAPSHOT_MAX,
  snapshotFromSharedProgress,
  type GipfelFinishRecord,
  type GipfelNetDiagnostics,
  type GipfelNetEvent,
  type GipfelNetSnapshot,
  type GipfelRemoteDiagnostics,
  type GipfelSharedProgress,
} from '../net';
import { buildRiddlePool, pickRiddle, riddlesFromLearnItems } from '../riddles';
import { buildGipfelContext } from '../world';
import { ballHit } from '../kugeln';
import { courseBookKey, medalsOf, type CourseBest } from '../medaillen';
import { Erlebnis, type SoundSink } from './erlebnis';
import { Kulisse, waterLevel } from './Kulisse';
import { Kurskarte } from './Kurskarte';
import { Fahnen, Feder, FesteStrecke, KachelQuader, Kugeln, ObstacleProxy, Rad, Schaukel, SternBild, Ziel } from './Strecke';
import { EffektSchicht } from '@brett-und-blatt/welt3d/effekte';
import { announce } from '@brett-und-blatt/ui/announcer';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import { fingerGeraet } from '@brett-und-blatt/welt3d/boden';
import { FahnenRinge, SternKranz, ZielFeuer, useGipfelSchick } from './Glanz';
import './gipfelhuepfer.css';

function writeWindowWorldContext(ctx?: WorldContext): void {
  const win = window as unknown as { __worldContext?: WorldContext };
  if (ctx) win.__worldContext = ctx;
  else delete win.__worldContext;
}

function writeWindowWorldNet(diag?: GipfelNetDiagnostics): void {
  const win = window as unknown as { __worldNet?: GipfelNetDiagnostics };
  if (diag) win.__worldNet = diag;
  else delete win.__worldNet;
}

export interface GipfelRoomInfo {
  status: string;
  you: string | null;
  room: RoomMessage | null;
}

export interface GipfelRoomConnection {
  send(message: ClientMessage): void;
  subscribe(listener: () => void): () => void;
  getState(): { room: RoomMessage | null };
  onRtc(listener: (message: { from: string; signal: RtcSignal }) => void): () => void;
  onWorldPose(listener: (message: { from: string; packet: string }) => void): () => void;
  onWorldEvent(listener: (message: { from: string; payload: string }) => void): () => void;
  /** Antwort auf `{type:'ping'}` mit der Serverzeit (Uhr-Abgleich für Drehbalken und Plattformen). */
  onPong?(listener: (serverNow: number) => void): () => void;
  leave?(): void;
}

export interface GipfelHudSnapshot {
  score: number;
  totalStars: number;
  elapsedMs: number;
  clip: string;
  grounded: boolean;
  goalReached: boolean;
  finishedMs: number | null;
  /** Zeitnahme (feste 60-Hz-Schritte): Phase, Fahnen, Rücksprünge, Bestzeit des Geists und Abstand (negativ = vorn). */
  runPhase: RunState['phase'];
  runCheckpoints: number;
  runRespawns: number;
  ghostMs: number | null;
  ghostDeltaMs: number | null;
  goalBlocked: boolean;
  /** Besonderer Bewegungszustand (Hecht, Kante, Leiter, Stolpern) oder leer. */
  mode: string;
  fps: number;
  drawCalls: number;
  triangles: number;
  lights: number;
  warnings: string[];
  physicsReady: boolean;
  isHost?: boolean;
  peerCount?: number;
  netMode?: WorldNetChannelMode;
}

export interface GipfelWorldViewProps {
  playerFigure: FigureSpec;
  code?: string;
  roomState?: GipfelRoomInfo | null;
  connection?: GipfelRoomConnection | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onBack: () => void;
  /** Leuteband oben rechts (G1 #1966); Daten von der Web-App. */
  people?: PeopleBandProps;
  onCreateRoom?: () => void;
  onJoinRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
  onSound?: SoundSink;
  /** Dauerklang mit Lautstärke 0 bis 1 (Rollen der Kugeln). */
  onSoundLoop?: (name: SoundName, volume: number) => void;
  /** Echte eigene Aktionen (`goal`, `star`, `checkpoint`); die Web-App zählt sie für Quests (#1657), die Welt kennt das Quest-Paket nicht. */
  onGameEvent?: (name: string) => void;
  loadLearnItems?: () => Promise<LearnItem[]>;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  /** Reaktionen des eigenen Rads für das Radialmenü (H2 #1805, Taste G, am Controller Y). */
  reactionChoices?: readonly WorldReactionChoice[];
  onReactionPick?: (id: string) => void;
  /** Start und Ende eines Einzellaufs für die Klassen-Bestenliste (#1824); im Raum und bei ungültiger Zeitnahme wird nichts gemeldet. */
  onRunStart?: (level: string) => void;
  onRunFinish?: (run: WorldRunFinish) => void;
}

/** Controller (H2 #1805): RT/LT wie X/B, L3 sprintet; das Steuerkreuz bewegt hier weiter die Figur (`dpad: 'move'`). */
const PAD_LAYOUT = { hud: true, dpad: 'move' as const };

/** VR-HUD (H3 #1806): nur in einer laufenden XR-Sitzung nachgeladen (Leitplanke 10). */
const XrHudLazy = lazy(() => import('@brett-und-blatt/hud/xr').then((m) => ({ default: m.XrHud })));

/** Was die Ansicht dem VR-HUD gibt; den Strahl-Fang ergänzt die Bühne. */
export type GipfelXrHud = Omit<XrHudProps, 'marker' | 'onCapture'>;
const GIPFEL_THUMBS = (GIPFEL_HUD.modes[0]!.touchActions ?? []).map((id) => GIPFEL_HUD.actions.find((a) => a.id === id)).filter((a): a is ActionDef => Boolean(a));

const CAMERA_LABELS: Readonly<Record<WorldCameraMode, string>> = {
  side25d: '2.5D-Seite',
  third: '3D-Verfolger',
  first: 'Ego-Sicht',
  topdown: 'Draufsicht',
  vrDiorama: 'VR-Diorama',
};

const NEUTRAL_CHAR_INPUT: CharacterMoveInput = {
  moveX: 0,
  moveZ: 0,
  jumpHeld: false,
  jumpPressed: false,
  sprintHeld: false,
  actionPressed: false,
  climbAxis: 0,
};

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r <= -Math.PI) r += Math.PI * 2;
  return r;
}

function approachAngle(current: number, target: number, alpha: number): number {
  const diff = wrapAngle(target - current);
  return wrapAngle(current + diff * Math.min(1, Math.max(0, alpha)));
}

function hashMemberSeed(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  }
  return h >>> 0;
}

function resolveRemoteFigureSpec(figureText: string | undefined, name: string, id: string): FigureSpec {
  if (figureText) {
    const parsed = parsePlayerFigure(figureText);
    if (parsed) return parsed;
  }
  return figureFromSeed(name || id) ?? DEFAULT_FIGURE;
}

function netModeLabel(mode: WorldNetChannelMode | undefined): string {
  if (mode === 'webrtc') return 'P2P';
  if (mode === 'fallback') return 'WS-Fallback';
  return 'Wartend';
}

function budgetWarnings(m: WorldContextMetrics): string[] {
  const w: string[] = [];
  if (m.lights > 4) w.push(`Zu viele Lichter: ${m.lights} > 4`);
  if (m.drawCalls > 100) w.push(`Zu viele Draw Calls: ${m.drawCalls} > 100`);
  if (m.triangles > 150_000) w.push(`Zu viele Dreiecke: ${m.triangles} > 150 000`);
  return w;
}

/** Hinweisschild über einer Mechanik (Canvas-Textur, ein Zeichenaufruf je Schild). */
function SignLabel({ text, position }: { text: string; position: [number, number, number] }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(255,250,235,0.92)';
      ctx.fillRect(0, 0, 256, 96);
      ctx.strokeStyle = '#6e4726';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 250, 90);
      ctx.fillStyle = '#3b2a18';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(mathToPlain(text), 128, 50, 236);
    }
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={position} scale={[1.7, 0.64, 1]}>
      <spriteMaterial map={texture} depthWrite={false} />
    </sprite>
  );
}

/** Zeit für Drehbalken und Plattformen: online die geschätzte Serverzeit, allein die Zeit der gerechneten Schritte (wiederholbar). */
type TimeSource = () => number;

interface BarMeshProps {
  bar: GipfelBarSpec;
  clock: RefObject<TimeSource>;
}

/** Drehbalken: stellt sich je Bild nach der gemeinsamen Zeit; Hindernis ohne Schaden. */
function BarMesh({ bar, clock }: BarMeshProps) {
  const groupRef = useRef<Group>(null);
  useFrame(() => {
    const g = groupRef.current;
    if (g) g.rotation.y = -gipfelBarAngle(bar, clock.current());
  });
  return (
    <group position={[bar.pos[0], bar.pos[1], bar.pos[2]]}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.35, 0.45, 0.4, 10]} />
        <meshToonMaterial color="#6d4c2f" />
      </mesh>
      <group ref={groupRef}>
        <mesh position={[0, BAR_HEIGHT / 2, 0]}>
          <boxGeometry args={[bar.half * 2, BAR_HEIGHT, BAR_WIDTH]} />
          <meshToonMaterial color="#d2563b" />
        </mesh>
      </group>
    </group>
  );
}

/** Gegner, die gerade fehlen (platt gesprungen): Kennung → Zeit (in `TimeSource`-Millisekunden), bis zu der sie fehlen. */
type DefeatedMap = Map<string, number>;

const ENEMY_FLAT_MS = 450;

interface EnemyMeshProps {
  enemy: EnemySpec;
  clock: RefObject<TimeSource>;
  defeated: RefObject<DefeatedMap>;
}

/**
 * Eigene Gegnerfiguren aus Grundformen: Moosbrummer (mooskugelig, läuft), Flatterkäfer (schwebt, Flügel schlagen) und
 * Igelbürste (dunkel mit Stacheln). Lage nach der gemeinsamen Zeit; nach dem Draufspringen wird der Gegner kurz platt und fehlt dann.
 */
function EnemyMesh({ enemy, clock, defeated }: EnemyMeshProps) {
  const groupRef = useRef<Group>(null);
  const bodyRef = useRef<Group>(null);
  const wingRef = useRef<Group>(null);
  useFrame(() => {
    const g = groupRef.current;
    const body = bodyRef.current;
    if (!g || !body) return;
    const now = clock.current();
    const until = defeated.current.get(enemy.id);
    const gone = until !== undefined && until > now && until - now <= DEFAULT_STOMP_CONFIG.respawnMs;
    const sinceDefeat = gone ? DEFAULT_STOMP_CONFIG.respawnMs - (until - now) : Infinity;
    if (gone && sinceDefeat > ENEMY_FLAT_MS) {
      g.visible = false;
      return;
    }
    g.visible = true;
    const pose = enemyPoseAt(enemy, now);
    g.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
    g.rotation.y = pose.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    // Platt: schnell in die Breite, dann weg. Sonst ein leichtes Wippen im Schritt.
    const flat = gone ? Math.min(1, sinceDefeat / 120) : 0;
    const bob = gone ? 0 : enemy.kind === 'flyer' ? 0 : Math.abs(Math.sin(now / 160)) * 0.06;
    body.scale.set(1 + flat * 0.5, 1 - flat * 0.8, 1 + flat * 0.5);
    body.position.y = bob;
    if (wingRef.current) wingRef.current.rotation.z = Math.sin(now / 45) * 0.7;
  });
  if (enemy.kind === 'spiky') {
    return (
      <group ref={groupRef}>
        <group ref={bodyRef}>
          <mesh position={[0, 0.38, 0]} scale={[1, 0.75, 1.15]}>
            <sphereGeometry args={[0.42, 12, 10]} />
            <meshToonMaterial color="#4b3f55" />
          </mesh>
          {[-0.3, -0.1, 0.1, 0.3].flatMap((x) =>
            [-0.22, 0.22].map((z) => (
              <mesh key={`${x}-${z}`} position={[x * 0.9, 0.68, z]} rotation={[z * 0.9, 0, -x * 1.1]}>
                <coneGeometry args={[0.07, 0.3, 5]} />
                <meshToonMaterial color="#e6d9a8" />
              </mesh>
            )),
          )}
          <mesh position={[0.4, 0.34, 0.14]}>
            <sphereGeometry args={[0.06, 8, 6]} />
            <meshToonMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.4, 0.34, -0.14]}>
            <sphereGeometry args={[0.06, 8, 6]} />
            <meshToonMaterial color="#ffffff" />
          </mesh>
        </group>
      </group>
    );
  }
  if (enemy.kind === 'flyer') {
    return (
      <group ref={groupRef}>
        <group ref={bodyRef} position={[0, 0.4, 0]}>
          <mesh scale={[1.05, 0.8, 0.9]}>
            <sphereGeometry args={[0.34, 12, 10]} />
            <meshToonMaterial color="#e0a23b" />
          </mesh>
          <mesh position={[0.1, 0.02, 0]} scale={[0.5, 0.78, 0.92]}>
            <sphereGeometry args={[0.35, 10, 8]} />
            <meshToonMaterial color="#3a2f26" />
          </mesh>
          <group ref={wingRef}>
            <mesh position={[-0.05, 0.3, 0.24]} rotation={[0.4, 0, 0]} scale={[1, 0.15, 1]}>
              <sphereGeometry args={[0.3, 8, 6]} />
              <meshToonMaterial color="#cfe9f5" transparent opacity={0.85} />
            </mesh>
            <mesh position={[-0.05, 0.3, -0.24]} rotation={[-0.4, 0, 0]} scale={[1, 0.15, 1]}>
              <sphereGeometry args={[0.3, 8, 6]} />
              <meshToonMaterial color="#cfe9f5" transparent opacity={0.85} />
            </mesh>
          </group>
          <mesh position={[0.32, 0.06, 0.12]}>
            <sphereGeometry args={[0.07, 8, 6]} />
            <meshToonMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.32, 0.06, -0.12]}>
            <sphereGeometry args={[0.07, 8, 6]} />
            <meshToonMaterial color="#ffffff" />
          </mesh>
        </group>
      </group>
    );
  }
  return (
    <group ref={groupRef}>
      <group ref={bodyRef}>
        <mesh position={[0, 0.4, 0]} scale={[1, 0.85, 1]}>
          <sphereGeometry args={[0.46, 12, 10]} />
          <meshToonMaterial color="#6f9a54" />
        </mesh>
        <mesh position={[-0.05, 0.62, 0]} scale={[1, 0.5, 1.05]}>
          <sphereGeometry args={[0.42, 10, 8]} />
          <meshToonMaterial color="#8cbc6a" />
        </mesh>
        <mesh position={[0.4, 0.46, 0.15]}>
          <sphereGeometry args={[0.09, 8, 6]} />
          <meshToonMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.4, 0.46, -0.15]}>
          <sphereGeometry args={[0.09, 8, 6]} />
          <meshToonMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.47, 0.46, 0.15]}>
          <sphereGeometry args={[0.04, 6, 6]} />
          <meshToonMaterial color="#1f2a1a" />
        </mesh>
        <mesh position={[0.47, 0.46, -0.15]}>
          <sphereGeometry args={[0.04, 6, 6]} />
          <meshToonMaterial color="#1f2a1a" />
        </mesh>
        <mesh position={[0.05, 0.06, 0.22]}>
          <boxGeometry args={[0.26, 0.12, 0.16]} />
          <meshToonMaterial color="#5c4a33" />
        </mesh>
        <mesh position={[0.05, 0.06, -0.22]}>
          <boxGeometry args={[0.26, 0.12, 0.16]} />
          <meshToonMaterial color="#5c4a33" />
        </mesh>
      </group>
    </group>
  );
}

/** Zeitnahme und Geist der Bühne (wie im Bewegungslabor): wird von `onStep` (feste Schritte) und vom Bildtakt gelesen. */
export interface RunControl {
  run: RunState;
  ghost: GhostTrack | null;
  /** Schritte vor dem Start der Uhr in der Aufzeichnung des Geists. */
  ghostLead: number;
  ghostMs: number | null;
  ghostOn: boolean;
  /** Letzte waagerechte Lage (x) für den Abstand zum Geist. */
  lastX: number;
  /** Gerechnete feste Schritte seit dem Neustart (Zeit der Drehbalken allein). */
  stepCount: number;
}

/** Abstand zum Geist an der aktuellen Stelle in ms (negativ = vor dem Geist); nur während des Laufs. */
function ghostDelta(ctl: RunControl): number | null {
  if (!ctl.ghost || ctl.run.phase !== 'running' || !ctl.ghostOn) return null;
  const step = ghostStepAtX(ctl.ghost, ctl.lastX);
  if (step === null) return null;
  return runMs(ctl.run) - runStepsToMs(Math.max(0, step - ctl.ghostLead));
}

/** Kurzbezeichnung eines besonderen Bewegungszustands für Anzeige und Agenten-Kontext. */
function motionLabel(s: CharacterMotionState): string {
  if (s.ledge?.mode === 'hang') return 'Kante: hängt';
  if (s.ledge?.mode === 'mantle') return 'Kante: Hochziehen';
  if (s.ladder?.active) return 'Leiter';
  if (isDiving(s)) return 'Hecht';
  if (isStaggered(s)) return 'Stolpern';
  if (isPushImmune(s)) return 'Erholung';
  return '';
}

/** Radius (m), in dem Mitspieler als Nachbarn für Stöße und weiche Kollision gelten. */
const NEIGHBOR_RADIUS = 8;
const TELEPORT_DETECT_METERS = 4;
const TELEPORT_FLAG_SECONDS = 0.5;

/** Laufzeit der Level-Mechanik (#2109) für eine Bühne: Ereignisprotokoll, Spurfolger der eigenen Figur, Schalterflächen, Uhr (Sekunden). */
interface MechRuntime {
  log: MechanismLog;
  tracker: SwitchTracker;
  pads: Map<string, Object3D>;
  clock: () => number;
}

interface ControllerProps {
  course: GipfelCourseSpec;
  manager: WorldInputManager;
  cameraMode: WorldCameraMode;
  hasLocalPet: boolean;
  riddlesEnabled: boolean;
  paused: boolean;
  /** Der Geist der Bestzeit wird gezeigt (nur allein, nicht im Online-Raum). */
  ghostActive: boolean;
  runCtl: RefObject<RunControl>;
  barClock: RefObject<TimeSource>;
  enemyDefeatedRef: RefObject<DefeatedMap>;
  bounceRef: RefObject<number | null>;
  erlebnis: Erlebnis;
  teleportRef: RefObject<[number, number, number] | null>;
  selfId: string;
  neighborsRef: RefObject<readonly PushNeighbor[] | null>;
  incomingPushRef: RefObject<PushEvent[] | null>;
  inputRef: RefObject<CharacterMoveInput>;
  physicsStateRef: RefObject<CharacterMotionState | null>;
  viewPosRef: RefObject<[number, number, number] | null>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  playerClipRef: RefObject<string>;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  ghostPoseRef: RefObject<AvatarPoseRefState>;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  platformRefs: RefObject<Map<string, Object3D>>;
  /** Level-Mechanik (#2109): Protokoll, Spurfolger, Schalterflächen und Uhr; `null` ohne Mechanik im Kurs. */
  mechRef: RefObject<MechRuntime | null>;
  starMeshesRef: RefObject<Map<string, Object3D>>;
  collectedRef: RefObject<Set<string>>;
  unlockedGatesRef: RefObject<Set<string>>;
  activeSwitchesRef: RefObject<Map<string, number>>;
  goalReachedRef: RefObject<boolean>;
  finishesRef: RefObject<GipfelFinishRecord[]>;
  transportRef: RefObject<MeshHostTransport<GipfelNetEvent, GipfelNetSnapshot> | null>;
  getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  onHudUpdate: (hud: GipfelHudSnapshot) => void;
  onNearGateChange: (gate: GipfelRiddleGateSpec | null) => void;
  onOpenGatePrompt: (gate: GipfelRiddleGateSpec) => void;
  onCycleCamera: () => void;
  onCameraChange: (mode: WorldCameraMode) => void;
  onSwitchExpired: (switchId: string) => void;
  /** Laufen in VR (#2063): Ich-Ansicht gewünscht, Einstellungen, gemeinsame Rechnung, Austausch mit `WorldVrFollow`. */
  vrEgo: boolean;
  vrLoco: VrLocomotionSettings;
  vrWalk: WorldVrWalkApi;
  walkRef: RefObject<WorldVrWalkState>;
  comfortVignetteRef: RefObject<number | null>;
}

/** Mindest-Fallgeschwindigkeit (m/s) vor der Landung, ab der der Landeklang spielt (kleine Hüpfer bleiben still). */
const LAND_MIN_FALL_SPEED = 5;

function GipfelController({
  course,
  manager,
  cameraMode,
  hasLocalPet,
  riddlesEnabled,
  paused,
  ghostActive,
  runCtl,
  barClock,
  enemyDefeatedRef,
  bounceRef,
  erlebnis,
  teleportRef,
  selfId,
  neighborsRef,
  incomingPushRef,
  inputRef,
  physicsStateRef,
  viewPosRef,
  playerPoseRef,
  playerClipRef,
  reaction = null,
  ghostPoseRef,
  cameraTargetRef,
  platformRefs,
  mechRef,
  starMeshesRef,
  collectedRef,
  unlockedGatesRef,
  activeSwitchesRef,
  goalReachedRef,
  finishesRef,
  transportRef,
  getRemotePoseRef,
  onHudUpdate,
  onNearGateChange,
  onOpenGatePrompt,
  onCycleCamera,
  onCameraChange,
  onSwitchExpired,
  vrEgo,
  vrLoco,
  vrWalk,
  walkRef,
  comfortVignetteRef,
}: ControllerProps) {
  const { gl, scene } = useThree();
  const reactionRef = useRef(reaction);
  reactionRef.current = reaction;
  const prevPhysicsRef = useRef<CharacterMotionState | null>(null);
  const landingRef = useRef({ grounded: true, fall: 0 });
  const latchedJumpRef = useRef(false);
  const actionUntilRef = useRef<{ action: string; until: number } | null>(null);
  const tickRef = useRef(0);
  const animClockRef = useRef(0);
  const fpsAccRef = useRef({ frames: 0, sec: 0, fps: 60 });
  const lightCountRef = useRef(3);
  const hudTimerRef = useRef(0);
  const nearGateIdRef = useRef<string | null>(null);
  const lastPoseSentRef = useRef(-1);
  const lastClipSentRef = useRef('');
  const lastFlagsSentRef = useRef(-1);
  const latchedActionRef = useRef(false);
  const lastFramePosRef = useRef<[number, number, number]>([...course.spawn]);
  const teleportUntilRef = useRef(0);
  const barPushSeqRef = useRef(0);
  const barCooldownRef = useRef(0);
  const enemyCooldownRef = useRef(0);
  const ballCooldownRef = useRef(0);
  // Kurs um einen Berg: Der Blick dreht mit, wenn die Figur um die Mitte läuft (sonst müsste man ständig nachlenken).
  const orbitRef = useRef<{ yaw: number; angle: number | null }>({ yaw: 0, angle: null });

  useEffect(() => {
    let lights = 0;
    scene.traverse((obj) => {
      if (obj instanceof Light) lights += 1;
    });
    lightCountRef.current = lights;
  }, [scene, course.id]);

  // Läufe werden aufgezeichnet und vom Server nachgerechnet: Teleportieren gäbe es nur außerhalb der Aufzeichnung, darum
  // gilt hier immer Gleiten. Das Gleiten geht über dieselbe Eingabe wie Tastatur und Stick (Auflösung und Grenzen der
  // Aufzeichnung bleiben, `quantizeRunInput`), der Kopf im Raum verschiebt die Figur nie.
  useEffect(() => {
    manager.setConfig({ xrMoveMode: 'smooth', xrTurnMode: vrLoco.turn });
  }, [manager, vrLoco.turn]);

  useFrame((_, rawDt, xrFrame) => {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 1 / 60;
    animClockRef.current += dt;

    // VR-Komfort-Pflichtregel (#1611): aktive XR-Sitzung nutzt immer das stabile Tisch-Diorama.
    if (gl.xr.isPresenting && cameraMode !== 'vrDiorama') {
      onCameraChange('vrDiorama');
    }

    const latestPhys = physicsStateRef.current;
    if (course.spiral && latestPhys) {
      const [cx, , cz] = course.spiral.center;
      const rx = latestPhys.pos[0] - cx;
      const rz = latestPhys.pos[2] - cz;
      const angle = Math.hypot(rx, rz) > 4 ? Math.atan2(rz, rx) : null;
      const last = orbitRef.current.angle;
      if (angle !== null && last !== null && cameraMode === 'third') {
        const turn = wrapAngle(angle - last);
        if (Math.abs(turn) < 0.3) orbitRef.current.yaw = wrapAngle(orbitRef.current.yaw - turn);
      }
      orbitRef.current.angle = angle;
    }
    if (latestPhys !== prevPhysicsRef.current) {
      prevPhysicsRef.current = latestPhys;
      latchedJumpRef.current = false;
      latchedActionRef.current = false;
    }

    const xrSession = gl.xr.isPresenting ? gl.xr.getSession() : null;
    const sample = manager.sample(dt, xrSession as never);
    const lookYaw = sample.input.lookYaw + orbitRef.current.yaw;
    // Ich-Ansicht in VR (#2063): Blickrichtung des Kopfes bestimmt „vorwärts“; der Rig folgt der Figur nach dem Physikschritt.
    const walk = vrWalk.begin({
      active: vrEgo,
      session: xrSession !== null,
      xrFrame: xrFrame as XRFrame | undefined,
      settings: { move: 'smooth', turn: vrLoco.turn, vignette: vrLoco.vignette },
      dt,
      sample: { lookYaw: sample.input.lookYaw, lookDeltaX: sample.input.lookDelta[0], comfortVignette: sample.comfortVignette, teleportAiming: false },
      feet: physicsStateRef.current?.pos ?? course.spawn,
      canTeleport: false,
      reducedMotion: prefersReducedMotion(),
    });
    comfortVignetteRef.current = walk.comfort ?? 0;
    walkRef.current = { want: vrEgo, rigYaw: walk.rigYaw };
    if (sample.input.secondaryPressed && !paused) {
      onCycleCamera();
    }

    if (paused) {
      inputRef.current = { ...NEUTRAL_CHAR_INPUT };
    } else {
      if (sample.input.jumpPressed) latchedJumpRef.current = true;
      // Der Aktionsknopf ist der Hecht (X/C, Gamepad X, Touch „Hecht“). Das Rätseltor hängt an „Aktion“ (F, Linksklick, Gamepad RT);
      // fällt beides zusammen, gewinnt am Tor das Tor.
      if (sample.input.actionPressed && !(sample.input.primaryPressed && nearGateIdRef.current)) latchedActionRef.current = true;
      const worldMove = walk.inEgo ? vrMoveWorld(sample.input.move, walk.viewYaw) : projectGipfelMove(sample.input.move, cameraMode, lookYaw);
      // Auf die Auflösung der Aufzeichnung gerundet: so rechnet die Physik genau mit dem, was gespeichert wird (Geist, Bestzeit).
      inputRef.current = {
        ...quantizeRunInput({
          moveX: worldMove.x,
          moveZ: worldMove.z,
          jumpHeld: sample.input.jumpHeld,
          jumpPressed: latchedJumpRef.current,
          sprintHeld: sample.input.sprintHeld,
          actionPressed: latchedActionRef.current,
          // Stick vor/zurück steigt und sinkt auf der Leiter, unabhängig von der Kamera.
          climbAxis: sample.input.move[1],
        }),
      } as CharacterMoveInput;
    }

    const mechView = mechRef.current;
    if (mechView && course.mechanism) {
      const t = mechView.clock();
      for (const sw of course.mechanism.switches) {
        const pad = mechView.pads.get(sw.id);
        if (pad) pad.position.y = sw.pos[1] + (switchActiveAt(sw, mechView.log.forSwitch(sw.id), t) ? 0.03 : 0.14);
      }
    }

    const phys = physicsStateRef.current;
    const pose = playerPoseRef.current;
    let activeNearGate: GipfelRiddleGateSpec | null = null;

    if (phys) {
      if (!paused) {
        tickRef.current += 1;

        // Level-Mechanik: eigenes Betreten und Verlassen der Schalter ins Protokoll und an die Mitspieler.
        const mech = mechRef.current;
        if (mech) {
          for (const ev of mech.tracker.update(phys.pos, mech.clock())) {
            if (mech.log.add(ev)) transportRef.current?.sendEvent({ type: 'mech', courseId: course.id, ...ev });
          }
        }

        // Koop-Schalter-Haltezeit lokal herunterzählen
        const nowSec = performance.now() / 1000;
        for (const [swId, until] of activeSwitchesRef.current.entries()) {
          if (nowSec >= until) {
            activeSwitchesRef.current.delete(swId);
            onSwitchExpired(swId);
          }
        }
      }

      const feet = viewPosRef.current ?? phys.pos;
      pose.pos = [feet[0], feet[1], feet[2]];
      pose.vel = paused ? [0, 0, 0] : [phys.vel[0], phys.vel[1], phys.vel[2]];
      pose.grounded = phys.grounded;
      // Landeklang nur beim Übergang Luft → Boden nach spürbarem Fall (nicht bei jedem Bodenkontakt).
      const landing = landingRef.current;
      if (!phys.grounded) landing.fall = Math.max(landing.fall, -phys.vel[1]);
      else {
        if (!landing.grounded && landing.fall > LAND_MIN_FALL_SPEED && !paused) erlebnis.land(pose.pos, landing.fall);
        landing.fall = 0;
      }
      landing.grounded = phys.grounded;
      pose.motion = phys;
      pose.clip = ownReactionClip(reactionRef.current, Date.now(), {
        speedXZ: Math.hypot(pose.vel[0], pose.vel[2]),
        grounded: pose.grounded,
      });

      const speedXZ = Math.hypot(pose.vel[0], pose.vel[2]);
      if (phys.grounded && speedXZ > 5.2 && !paused) erlebnis.run(pose.pos, speedXZ, dt);
      if (speedXZ > 0.2) {
        pose.yaw = approachAngle(pose.yaw, Math.atan2(pose.vel[0], pose.vel[2]), dt * 12);
      }

      // Rätseltor-Nähe prüfen
      if (riddlesEnabled && !paused) {
        for (const gate of course.riddleGates) {
          if (unlockedGatesRef.current.has(gate.id)) continue;
          const dx = Math.abs(pose.pos[0] - gate.gatePos[0]);
          const dy = Math.abs(pose.pos[1] + 0.6 - gate.gatePos[1]);
          const dz = Math.abs(pose.pos[2] - gate.gatePos[2]);
          if (dx <= gate.gateHalf[0] + 0.6 && dy <= gate.gateHalf[1] + 0.8 && dz <= gate.gateHalf[2] + 0.6) {
            activeNearGate = gate;
            break;
          }
        }
      }

      if (activeNearGate?.id !== nearGateIdRef.current) {
        nearGateIdRef.current = activeNearGate?.id ?? null;
        onNearGateChange(activeNearGate);
      }

      if (sample.input.primaryPressed && !paused) {
        if (activeNearGate) {
          onOpenGatePrompt(activeNearGate);
        } else {
          actionUntilRef.current = { action: 'winken', until: animClockRef.current + 1.0 };
        }
      } else if (goalReachedRef.current) {
        actionUntilRef.current = { action: 'jubeln', until: animClockRef.current + 1.0 };
      }

      if (actionUntilRef.current && animClockRef.current < actionUntilRef.current.until) {
        pose.action = actionUntilRef.current.action;
      } else {
        actionUntilRef.current = null;
        pose.action = null;
      }
    }

    // Drehbalken: berührt die Figur einen, bekommt sie einen Stoß (kurzes Stolpern, kein Schaden).
    if (phys && !paused && (course.bars?.length ?? 0) > 0) {
      barCooldownRef.current = Math.max(0, barCooldownRef.current - dt);
      if (barCooldownRef.current === 0) {
        const hit = gipfelBarPush(course.bars ?? [], phys.pos, barClock.current());
        if (hit && !isStaggered(phys) && !isPushImmune(phys)) {
          barPushSeqRef.current += 1;
          barCooldownRef.current = 1;
          erlebnis.hit([phys.pos[0], phys.pos[1] + 0.6, phys.pos[2]], 'balken');
          incomingPushRef.current?.push({ fromId: `bar:${hit.source}`, toId: selfId, dir: hit.dir, strength: hit.strength, seq: barPushSeqRef.current });
        }
      }
    }

    // Gegner: Draufspringen platt sie und federt die Figur ab; ein Seitentreffer (oder eine Igelbürste) stößt sanft weg.
    if (phys && !paused && (course.enemies?.length ?? 0) > 0) {
      enemyCooldownRef.current = Math.max(0, enemyCooldownRef.current - dt);
      const now = barClock.current();
      const missing = new Set<string>();
      for (const [id, until] of enemyDefeatedRef.current) {
        if (until > now && until - now <= DEFAULT_STOMP_CONFIG.respawnMs) missing.add(id);
        else enemyDefeatedRef.current.delete(id);
      }
      const hit = firstEnemyContact(course.enemies ?? [], missing, now, phys.pos, phys.vel, inputRef.current.jumpHeld);
      if (hit?.kind === 'stomp') {
        enemyDefeatedRef.current.set(hit.enemyId, now + DEFAULT_STOMP_CONFIG.respawnMs);
        bounceRef.current = hit.bounce;
        erlebnis.stomp(phys.pos);
      } else if (hit?.kind === 'bump' && enemyCooldownRef.current === 0 && !isStaggered(phys) && !isPushImmune(phys)) {
        barPushSeqRef.current += 1;
        enemyCooldownRef.current = 1;
        incomingPushRef.current?.push({ fromId: `enemy:${hit.enemyId}`, toId: selfId, dir: hit.dir, strength: hit.strength, seq: barPushSeqRef.current });
      }
    }

    // Rollende Kugeln: Stoß in Rollrichtung und ein Hüpfer, danach kurz Ruhe.
    if (phys && !paused && course.balls) {
      ballCooldownRef.current = Math.max(0, ballCooldownRef.current - dt);
      if (ballCooldownRef.current === 0 && !isStaggered(phys) && !isPushImmune(phys)) {
        for (const track of course.balls) {
          const hit = ballHit(track, barClock.current(), phys.pos);
          if (!hit) continue;
          barPushSeqRef.current += 1;
          ballCooldownRef.current = 1;
          incomingPushRef.current?.push({ fromId: `ball:${track.id}`, toId: selfId, dir: hit.dir, strength: hit.strength, seq: barPushSeqRef.current });
          bounceRef.current = hit.lift;
          erlebnis.hit([(hit.at[0] + phys.pos[0]) / 2, phys.pos[1] + 0.6, (hit.at[2] + phys.pos[2]) / 2], track.look);
          break;
        }
      }
    }

    // Vom Bergweg gerutscht: sanft zurück an die letzte Fahne.
    if (phys && !paused && course.fallBelow !== undefined && !teleportRef.current) {
      const home = course.checkpoints[runCtl.current.run.reached]?.pos ?? course.spawn;
      if (phys.pos[1] < home[1] - course.fallBelow) {
        erlebnis.fall(pose.pos, false);
        teleportRef.current = [home[0], home[1] + 0.05, home[2]];
      }
    }

    // Sprung der eigenen Figur (Checkpoint, Neustart, Rücksprung) markieren: Raum und Empfänger prüfen dafür kein Höchsttempo.
    if (phys) {
      const last = lastFramePosRef.current;
      if (Math.hypot(pose.pos[0] - last[0], pose.pos[1] - last[1], pose.pos[2] - last[2]) > TELEPORT_DETECT_METERS) {
        teleportUntilRef.current = animClockRef.current + TELEPORT_FLAG_SECONDS;
      }
      last[0] = pose.pos[0];
      last[1] = pose.pos[1];
      last[2] = pose.pos[2];
    }

    // Geist der Bestzeit: dieselbe Spur wie im Bewegungslabor (10 Hz, im festen Schritt der Uhr).
    const ctl = runCtl.current;
    if (ghostActive && ctl.ghostOn && ctl.ghost) {
      const step = ctl.ghostLead + ctl.run.steps;
      const g = ghostAt(ctl.ghost, step);
      const before = ghostAt(ctl.ghost, Math.max(0, step - 6));
      if (g) {
        const vx = before ? (g.pos[0] - before.pos[0]) / 0.1 : 0;
        const vy = before ? (g.pos[1] - before.pos[1]) / 0.1 : 0;
        const vz = before ? (g.pos[2] - before.pos[2]) / 0.1 : 0;
        const speed = Math.hypot(vx, vz);
        const airborne = Math.abs(vy) > 1.2;
        ghostPoseRef.current = {
          pos: g.pos,
          vel: [vx, vy, vz],
          yaw: g.yaw,
          grounded: !airborne,
          clip: airborne ? (vy > 0 ? 'springen' : 'fallen') : speed > 3 ? 'laufen' : speed > 0.3 ? 'gehen' : 'stehen',
          action: null,
        };
      }
    }

    cameraTargetRef.current = {
      pos: pose.pos,
      vel: pose.vel,
      yaw: lookYaw,
      pitch: Math.max(-0.9, Math.min(0.85, sample.lookPitch)),
    };

    // Sammelsterne drehen & eingesammelte ausblenden
    for (const star of course.stars) {
      const mesh = starMeshesRef.current.get(star.id);
      if (!mesh) continue;
      const done = collectedRef.current.has(star.id);
      mesh.visible = !done;
      if (!done) {
        mesh.rotation.y = animClockRef.current * 2.2;
        mesh.position.y = star.pos[1] + Math.sin(animClockRef.current * 3.0 + star.pos[0]) * 0.12;
      }
    }

    // WorldNet-Pose & Nachzügler-Diagnostik
    const transport = transportRef.current;
    const remotePlayersForContext: { id: string; pos: readonly [number, number, number] }[] = [];
    if (transport) {
      const clipNow = playerClipRef.current || 'stehen';
      let flags = pose.grounded ? WORLD_POSE_FLAG_GROUNDED : 0;
      if (sample.input.sprintHeld) flags |= WORLD_POSE_FLAG_SPRINT;
      if (pose.action === 'winken') flags |= WORLD_POSE_FLAG_WAVE;
      else if (pose.action === 'jubeln') flags |= WORLD_POSE_FLAG_CHEER;
      if (hasLocalPet) flags |= WORLD_POSE_FLAG_PET;
      if (animClockRef.current < teleportUntilRef.current) flags |= WORLD_POSE_FLAG_TELEPORT;

      const moving = Math.hypot(pose.vel[0], pose.vel[1], pose.vel[2]) > 0.05;
      const changed = clipNow !== lastClipSentRef.current || flags !== lastFlagsSentRef.current;
      const heartbeatDue = animClockRef.current - lastPoseSentRef.current >= 0.25;
      if (phys && (moving || changed || heartbeatDue)) {
        lastPoseSentRef.current = animClockRef.current;
        lastClipSentRef.current = clipNow;
        lastFlagsSentRef.current = flags;
        transport.sendPose({
          seat: 0,
          pos: pose.pos,
          vel: pose.vel,
          yaw: pose.yaw,
          clip: clipNow,
          flags,
          seq: 0,
        });
      }

      const sampled = transport.sampleRemotePoses(Date.now());
      const statusMap = new Map(transport.getPeerStatuses().map((s) => [s.memberId, s.mode]));
      const remoteDiag: Record<string, GipfelRemoteDiagnostics> = {};
      const neighbors: PushNeighbor[] = [];
      for (const [id, remote] of sampled) {
        const ref = getRemotePoseRef(id);
        ref.current = {
          pos: remote.pos,
          vel: remote.vel,
          yaw: remote.yaw,
          grounded: remote.grounded,
          action: remote.action,
          clip: remote.clip,
        };
        remotePlayersForContext.push({ id, pos: remote.pos });
        if (Math.hypot(remote.pos[0] - pose.pos[0], remote.pos[2] - pose.pos[2]) <= NEIGHBOR_RADIUS) {
          neighbors.push({ id, pos: [remote.pos[0], remote.pos[1], remote.pos[2]], vel: [remote.vel[0], remote.vel[1], remote.vel[2]] });
        }
        remoteDiag[id] = {
          pos: [remote.pos[0], remote.pos[1], remote.pos[2]],
          clip: remote.clip,
          action: remote.action,
          grounded: remote.grounded,
          hasPet: remote.hasPet,
          mode: statusMap.get(id) ?? 'offline',
        };
      }

      neighborsRef.current = neighbors;

      writeWindowWorldNet({
        localMemberId: transport.localMemberId,
        hostMemberId: transport.hostMemberId,
        isHost: transport.isHost,
        peers: [...transport.peers],
        mode: transport.getPrimaryMode(),
        fallbackForced: transport.isFallbackForced,
        relayOnly: transport.isRelayOnly,
        courseId: course.id,
        collectedStars: [...collectedRef.current].sort(),
        unlockedGates: [...unlockedGatesRef.current].sort(),
        activeSwitches: [...activeSwitchesRef.current.keys()].sort(),
        finishes: [...finishesRef.current],
        remotePlayers: remoteDiag,
      });
    }

    // Leistungsdaten & Agenten-Kontext
    fpsAccRef.current.frames += 1;
    fpsAccRef.current.sec += rawDt;
    if (fpsAccRef.current.sec >= 0.4) {
      fpsAccRef.current.fps = Math.round(fpsAccRef.current.frames / fpsAccRef.current.sec);
      fpsAccRef.current.frames = 0;
      fpsAccRef.current.sec = 0;
    }

    const metrics: WorldContextMetrics = {
      fps: fpsAccRef.current.fps,
      drawCalls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      lights: lightCountRef.current,
    };

    if (phys) {
      const platMap = new Map<string, readonly [number, number, number]>();
      for (const plat of course.platforms) {
        const obj = platformRefs.current.get(plat.id);
        if (obj) platMap.set(plat.id, [obj.position.x, obj.position.y, obj.position.z]);
      }
      writeWindowWorldContext(
        buildGipfelContext({
          course,
          camera: cameraMode,
          tick: tickRef.current,
          playerPos: pose.pos,
          playerVel: pose.vel,
          grounded: pose.grounded,
          clip: playerClipRef.current || 'stehen',
          score: collectedRef.current.size,
          collectedIds: collectedRef.current,
          unlockedGates: unlockedGatesRef.current,
          activeSwitches: new Set(activeSwitchesRef.current.keys()),
          platformPositions: platMap,
          ...(ghostActive && !transport && ctl.ghost ? { ghostPos: ghostPoseRef.current.pos } : {}),
          ...(remotePlayersForContext.length > 0 ? { remotePlayers: remotePlayersForContext } : {}),
          metrics,
        }),
      );
    }

    hudTimerRef.current += rawDt;
    if (hudTimerRef.current >= 0.25) {
      hudTimerRef.current = 0;
      onHudUpdate({
        score: collectedRef.current.size,
        totalStars: course.stars.length,
        elapsedMs: runMs(ctl.run),
        clip: playerClipRef.current || 'stehen',
        grounded: pose.grounded,
        goalReached: goalReachedRef.current,
        finishedMs: ctl.run.phase === 'finished' ? runMs(ctl.run) : null,
        runPhase: ctl.run.phase,
        runCheckpoints: ctl.run.reached + 1,
        runRespawns: ctl.run.respawns,
        ghostMs: ctl.ghost ? ctl.ghostMs : null,
        ghostDeltaMs: ghostDelta(ctl),
        goalBlocked: ctl.run.goalBlocked,
        mode: phys ? motionLabel(phys) : '',
        fps: metrics.fps,
        drawCalls: metrics.drawCalls,
        triangles: metrics.triangles,
        lights: metrics.lights,
        warnings: budgetWarnings(metrics),
        physicsReady: Boolean(phys),
        ...(transport
          ? {
              isHost: transport.isHost,
              peerCount: transport.peers.length,
              netMode: transport.getPrimaryMode(),
            }
          : {}),
      });
    }
    // Nach der Physik (-2), vor Figur und Kamera (0): sonst zeigen diese den Stand des vorigen Bildes.
  }, -1);

  return null;
}

/** Kamerastoß nach der Kamerasteuerung aufschlagen (nie in VR). */
function Wackeln({ erlebnis }: { erlebnis: Erlebnis }) {
  useFrame(({ camera, clock }) => {
    const [x, y] = erlebnis.vorrat.kameraVersatz(clock.elapsedTime);
    if (x === 0 && y === 0) return;
    camera.position.x += x;
    camera.position.y += y;
  });
  return null;
}

/** Ergebnis eines Laufs bis ins Ziel. */
export interface GipfelRunResult {
  level: string;
  ms: number;
  respawns: number;
  /** Aufzeichnung der Eingaben und Geisterspur (nur gültig, wenn die Zeitnahme komplett war). */
  replay: string;
  ghost: string;
  valid: boolean;
  stars: number;
}

export interface GipfelStageProps {
  course: GipfelCourseSpec;
  playerFigure: FigureSpec;
  cameraMode: WorldCameraMode;
  quality: Figure3dQuality;
  riddlesEnabled: boolean;
  forceTouch: boolean;
  resetNonce: number;
  paused: boolean;
  /** Beste eigene Aufzeichnung dieses Kurses (Geist) und ob der Geist gezeigt wird. */
  bestRun: StoredRun | null;
  ghostOn: boolean;
  /** Bodenkreis unter der Figur als Tiefenhilfe (vor allem in der Seitenansicht). */
  groundMarker: boolean;
  unlockedGateIds: readonly string[];
  activeSwitchIds: readonly string[];
  connection?: GipfelRoomConnection | null;
  roomState?: GipfelRoomInfo | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onCameraChange: (mode: WorldCameraMode) => void;
  onCycleCamera: () => void;
  onReset: () => void;
  onHudUpdate: (hud: GipfelHudSnapshot) => void;
  onNearGateChange: (gate: GipfelRiddleGateSpec | null) => void;
  onOpenGatePrompt: (gate: GipfelRiddleGateSpec) => void;
  onUnlockStateChange: (unlockedGates: string[], activeSwitches: string[], finishes: GipfelFinishRecord[]) => void;
  /** Der Lauf wurde im Ziel beendet; `ms` zählt feste Schritte, `valid` heißt: alle Fahnen erreicht, Zeitnahme gültig. */
  onFinishRun: (result: GipfelRunResult) => void;
  /** Die Uhr eines Laufs beginnt (nur für die Klassen-Bestenliste, #1824). */
  onRunStart?: (level: string) => void;
  onHostCourseSwitch: (courseId: GipfelCourseId) => void;
  onSound?: SoundSink;
  onSoundLoop?: (name: SoundName, volume: number) => void;
  /** Echte eigene Aktionen (`goal`, `star`, `checkpoint`); die Web-App zählt sie für Quests (#1657), die Welt kennt das Quest-Paket nicht. */
  onGameEvent?: (name: string) => void;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  /** Aufstellung des HUD (H2 #1805): Zonen für Sticks und Daumengruppe. */
  touchPlacement?: HudPlacement | null;
  /** Ein Fenster der Welt ist offen (Radialmenü): Laufen und Springen ruhen. */
  inputSuspended?: boolean;
  /** VR-Sitzung (H3 #1806): Renderer-Brücke für den Knopf „In VR betreten“ und das HUD in VR. */
  vrStore?: WorldVrStore;
  xrHud?: GipfelXrHud | null;
  /** Laufen in VR (#2063): gemeinsame Einstellungen aller Welten; ohne Angabe gilt der Standard. */
  vrLoco?: VrLocomotionSettings;
}

export function GipfelStage({
  course,
  playerFigure,
  cameraMode,
  quality,
  riddlesEnabled,
  forceTouch,
  resetNonce,
  paused,
  bestRun,
  ghostOn,
  groundMarker,
  unlockedGateIds,
  activeSwitchIds,
  connection = null,
  roomState = null,
  iceServerUrl = null,
  forceFallback = false,
  onCameraChange,
  onCycleCamera,
  onReset,
  onHudUpdate,
  onNearGateChange,
  onOpenGatePrompt,
  onUnlockStateChange,
  onFinishRun,
  onRunStart,
  onHostCourseSwitch,
  onSound,
  onSoundLoop,
  onGameEvent,
  reaction = null,
  touchPlacement = null,
  inputSuspended = false,
  vrStore,
  xrHud = null,
  vrLoco = DEFAULT_VR_LOCOMOTION,
}: GipfelStageProps) {
  const ownVrStore = useMemo(() => createWorldVrStore(), []);
  const vr = vrStore ?? ownVrStore;
  const vrPresenting = useWorldVrPresenting(vr);
  // Laufen in VR (#2063): in der Sitzung als Figur durch den Kurs (Ich-Ansicht), sonst das Tischmodell.
  const vrEgo = vrLoco.view === 'ego';
  const inVr = vrPresenting || cameraMode === 'vrDiorama';
  const vrWalk = useWorldVrWalk(vr);
  const vrWalkRef = useRef<WorldVrWalkState>({ want: false, rigYaw: 0 });
  const comfortVignetteRef = useRef<number | null>(0);
  // Kurs, dessen Kenney-Teile fertig geladen sind.
  const [readyCourse, setReadyCourse] = useState<GipfelCourseId | null>(null);
  const handleCourseReady = useCallback(() => setReadyCourse(course.id), [course.id]);
  const stageHostRef = useRef<HTMLDivElement>(null);
  const dioramaGroupRef = useRef<Group>(null);
  const terrainGroupRef = useRef<Group>(null);
  const obstaclesRef = useRef<readonly Object3D[] | null>(null);

  const inputRef = useRef<CharacterMoveInput>({ ...NEUTRAL_CHAR_INPUT });
  const physicsStateRef = useRef<CharacterMotionState | null>(null);
  // Lage fürs Bild (zwischen den festen Physikschritten gemittelt).
  const viewPosRef = useRef<[number, number, number] | null>(null);
  const playerPoseRef = useRef<AvatarPoseRefState>({
    pos: [...course.spawn],
    vel: [0, 0, 0],
    yaw: Math.PI * 0.5,
    grounded: false,
    action: null,
  });
  const playerClipRef = useRef('stehen');
  const ghostPoseRef = useRef<AvatarPoseRefState>({
    pos: [...course.spawn],
    vel: [0, 0, 0],
    yaw: Math.PI * 0.5,
    grounded: true,
    clip: 'stehen',
    action: null,
  });
  const cameraTargetRef = useRef<WorldCameraTarget>({
    pos: [...course.spawn],
    vel: [0, 0, 0],
    yaw: 0,
    pitch: 0,
  });

  const platformRefs = useRef(new Map<string, Object3D>());
  const starMeshesRef = useRef(new Map<string, Object3D>());
  const collectedRef = useRef(new Set<string>());
  const unlockedGatesRef = useRef(new Set<string>(unlockedGateIds));
  const activeSwitchesRef = useRef(new Map<string, number>());
  const activatedCheckpointsRef = useRef(new Set<string>());
  const [activatedCheckpoints, setActivatedCheckpoints] = useState<readonly string[]>([]);
  const goalReachedRef = useRef(false);
  const level = gipfelLevelId(course.id);
  const runConfig = useMemo(() => gipfelRunConfig(course), [course]);
  const runCtl = useRef<RunControl>({
    run: createRun(course.spawn),
    ghost: null,
    ghostLead: 0,
    ghostMs: null,
    ghostOn,
    lastX: course.spawn[0],
    stepCount: 0,
  });
  runCtl.current.ghostOn = ghostOn;
  const recorder = useMemo(() => new RunRecorder(), []);
  const ghostRecorder = useMemo(() => new GhostRecorder(), []);
  const neighborsRef = useRef<readonly PushNeighbor[] | null>(null);
  const incomingPushRef = useRef<PushEvent[] | null>([]);
  const teleportRef = useRef<[number, number, number] | null>(null);
  const bounceRef = useRef<number | null>(null);
  const enemyDefeatedRef = useRef<DefeatedMap>(new Map());
  useEffect(() => {
    enemyDefeatedRef.current.clear();
    bounceRef.current = null;
  }, [course.id, resetNonce]);
  // Level-Mechanik (#2109): Protokoll je Kurs, Uhr wie die der Plattformen (Serverzeit, sonst Gerätezeit).
  const mechLog = useMemo(() => new MechanismLog(), [course.id]);
  // Die Verbindung überlebt Kurswechsel und liest deshalb immer das Protokoll des aktuellen Kurses.
  const mechLogRef = useRef(mechLog);
  mechLogRef.current = mechLog;
  const mechRef = useRef<MechRuntime | null>(null);
  const mechPads = useRef(new Map<string, Object3D>());
  const erlebnis = useMemo(() => new Erlebnis(prefersReducedMotion()), []);
  erlebnis.sound = onSound;
  const loopRef = useRef(onSoundLoop);
  loopRef.current = onSoundLoop;
  useEffect(() => () => loopRef.current?.('sg-schlitten-fahrt', 0), [course.id]);
  // Je näher die nächste Kugel, desto lauter rollt es.
  const handleBallNear = useCallback((distance: number) => loopRef.current?.('sg-schlitten-fahrt', distance < 14 ? (1 - distance / 14) * 0.6 : 0), []);
  const serverClockRef = useRef(new ServerClock());
  const hasMechanismRef = useRef(false);
  hasMechanismRef.current = Boolean(course.mechanism);
  const platformClockRef = useRef<(() => number | undefined) | null>(() => {
    const clock = serverClockRef.current;
    if (clock.synced) return clock.serverTimeMs(Date.now()) / 1000;
    return hasMechanismRef.current ? performance.now() / 1000 : undefined;
  });
  // Drehbalken laufen online nach der Serverzeit, allein nach der Zeit der gerechneten Schritte.
  const barClock = useRef<TimeSource>(() => {
    const clock = serverClockRef.current;
    return clock.synced && transportRef.current ? clock.serverTimeMs(Date.now()) : runCtl.current.stepCount * FIXED_STEP * 1000;
  });
  const onFinishRunRef = useRef(onFinishRun);
  onFinishRunRef.current = onFinishRun;
  const onRunStartRef = useRef(onRunStart);
  onRunStartRef.current = onRunStart;
  const snapshotRevRef = useRef(0);
  const finishesRef = useRef<GipfelFinishRecord[]>([]);

  const transportRef = useRef<MeshHostTransport<GipfelNetEvent, GipfelNetSnapshot> | null>(null);
  const remotePoseRefs = useRef(new Map<string, RefObject<AvatarPoseRefState>>());

  useEffect(() => {
    unlockedGatesRef.current = new Set(unlockedGateIds);
  }, [unlockedGateIds]);

  const getRemotePoseRef = useCallback(
    (id: string): RefObject<AvatarPoseRefState> => {
      let ref = remotePoseRefs.current.get(id);
      if (!ref) {
        ref = {
          current: {
            pos: [...course.spawn],
            vel: [0, 0, 0],
            yaw: Math.PI * 0.5,
            grounded: true,
            action: null,
            clip: 'stehen',
          },
        };
        remotePoseRefs.current.set(id, ref);
      }
      return ref;
    },
    [course.spawn],
  );

  interface RemoteMemberAvatar {
    id: string;
    name: string;
    spec: FigureSpec;
  }

  const [remoteMembers, setRemoteMembers] = useState<readonly RemoteMemberAvatar[]>([]);
  const lastRemoteSigRef = useRef('');
  const latestRoomRef = useRef<RoomMessage | null>(null);
  latestRoomRef.current = roomState?.room ?? null;

  const syncRemoteAvatars = useCallback((room: RoomMessage | null, youId: string | null) => {
    if (!room || !youId) {
      if (lastRemoteSigRef.current !== '') {
        lastRemoteSigRef.current = '';
        setRemoteMembers([]);
      }
      return;
    }
    const nowMs = Date.now();
    const visiblePeers = room.members.filter(
      (m) =>
        m.id !== youId &&
        m.connected &&
        Boolean(m.world) &&
        !(typeof m.hiddenUntil === 'number' && m.hiddenUntil > nowMs),
    );
    const sig = visiblePeers.map((m) => `${m.id}:${m.name}:${m.figure ?? ''}`).join('|');
    if (sig === lastRemoteSigRef.current) return;
    lastRemoteSigRef.current = sig;
    const activeIds = new Set(visiblePeers.map((m) => m.id));
    for (const key of [...remotePoseRefs.current.keys()]) {
      if (!activeIds.has(key)) remotePoseRefs.current.delete(key);
    }
    setRemoteMembers(
      visiblePeers.map((m) => ({
        id: m.id,
        name: m.name,
        spec: resolveRemoteFigureSpec(m.figure, m.name, m.id),
      })),
    );
  }, []);

  const pushStateUp = useCallback(() => {
    onUnlockStateChange(
      [...unlockedGatesRef.current].sort(),
      [...activeSwitchesRef.current.keys()].sort(),
      [...finishesRef.current],
    );
  }, [onUnlockStateChange]);

  /** Kurs, für den der Stand zuletzt zurückgesetzt wurde. */
  const progressCourseRef = useRef<GipfelCourseId | null>(null);
  const resetProgress = useCallback(() => {
    // „Nochmal laufen“ am Online-Tisch betrifft nur den eigenen Lauf: Die Zieleinläufe der anderen bleiben in der Teamsumme.
    const me = transportRef.current?.localMemberId;
    finishesRef.current = me && progressCourseRef.current === course.id ? finishesRef.current.filter((f) => f.by !== me) : [];
    progressCourseRef.current = course.id;
    collectedRef.current.clear();
    unlockedGatesRef.current.clear();
    activeSwitchesRef.current.clear();
    activatedCheckpointsRef.current.clear();
    setActivatedCheckpoints([]);
    goalReachedRef.current = false;
    snapshotRevRef.current += 1;
    runCtl.current.run = createRun(course.spawn);
    runCtl.current.lastX = course.spawn[0];
    runCtl.current.stepCount = 0;
    recorder.reset();
    ghostRecorder.start(course.spawn);
    neighborsRef.current = null;
    incomingPushRef.current = [];
    physicsStateRef.current = null;
    playerPoseRef.current = {
      pos: [...course.spawn],
      vel: [0, 0, 0],
      yaw: Math.PI * 0.5,
      grounded: false,
      action: null,
    };
    playerClipRef.current = 'stehen';
    ghostPoseRef.current = {
      pos: [...course.spawn],
      vel: [0, 0, 0],
      yaw: Math.PI * 0.5,
      grounded: true,
      clip: 'stehen',
      action: null,
    };
    pushStateUp();
  }, [course.id, course.spawn, pushStateUp, recorder, ghostRecorder]);

  const applyNetEvent = useCallback(
    (ev: GipfelNetEvent) => {
      const progress: GipfelSharedProgress = createGipfelSharedProgress(course.id);
      progress.collectedStars = new Set(collectedRef.current);
      progress.unlockedGates = new Set(unlockedGatesRef.current);
      progress.activeSwitches = new Set(activeSwitchesRef.current.keys());
      progress.finishes = [...finishesRef.current];

      if (ev.type === 'course' && ev.courseId !== course.id) {
        onHostCourseSwitch(ev.courseId);
        return;
      }
      if (ev.type === 'reset') {
        progressCourseRef.current = null;
        resetProgress();
        return;
      }
      if (ev.type === 'mech') {
        if (ev.courseId === course.id && ev.by !== (roomState?.you ?? 'ich')) mechLog.add({ switchId: ev.switchId, t: ev.t, press: ev.press, by: ev.by });
        return;
      }

      const changed = applyGipfelEvent(progress, ev);
      if (!changed) return;

      collectedRef.current = progress.collectedStars;
      unlockedGatesRef.current = progress.unlockedGates;
      const nowSec = performance.now() / 1000;
      for (const swId of progress.activeSwitches) {
        if (!activeSwitchesRef.current.has(swId)) {
          activeSwitchesRef.current.set(swId, nowSec + 12);
        }
      }
      for (const existing of [...activeSwitchesRef.current.keys()]) {
        if (!progress.activeSwitches.has(existing)) activeSwitchesRef.current.delete(existing);
      }
      finishesRef.current = progress.finishes;
      snapshotRevRef.current += 1;
      pushStateUp();
    },
    [course.id, mechLog, onHostCourseSwitch, pushStateUp, resetProgress, roomState?.you],
  );

  const courseIdRef = useRef<GipfelCourseId>(course.id);
  courseIdRef.current = course.id;
  const remoteCourseTargetRef = useRef<GipfelCourseId | null>(null);
  const applyNetEventRef = useRef(applyNetEvent);
  applyNetEventRef.current = applyNetEvent;
  const onHostCourseSwitchRef = useRef(onHostCourseSwitch);
  onHostCourseSwitchRef.current = onHostCourseSwitch;
  const you = roomState?.you ?? null;

  /** Stand der Tischleitung übernehmen (Sterne, Tore, Schalter, Zieleinläufe des aktuellen Kurses). */
  const applySnapshot = useCallback(
    (snap: GipfelNetSnapshot) => {
      for (const e of snap.mech ?? []) mechLogRef.current.add(e);
      const p = createGipfelSharedProgress(courseIdRef.current);
      p.collectedStars = new Set(collectedRef.current);
      p.unlockedGates = new Set(unlockedGatesRef.current);
      p.activeSwitches = new Set(activeSwitchesRef.current.keys());
      p.finishes = [...finishesRef.current];
      if (!mergeGipfelSnapshot(p, snap)) return;
      collectedRef.current = p.collectedStars;
      unlockedGatesRef.current = p.unlockedGates;
      const nowSec = performance.now() / 1000;
      activeSwitchesRef.current = new Map([...p.activeSwitches].map((id) => [id, nowSec + 12]));
      finishesRef.current = p.finishes;
      snapshotRevRef.current = Math.max(snapshotRevRef.current, snap.rev);
      pushStateUp();
    },
    [pushStateUp],
  );
  /** Stand für einen anderen Kurs: gilt erst, wenn der Kurs gewechselt und zurückgesetzt ist. */
  const pendingSnapshotRef = useRef<GipfelNetSnapshot | null>(null);

  // WorldNet aufbauen, sobald ein Online-Raum offen ist (bleibt über Kurswechsel hinweg stabil).
  useEffect(() => {
    if (!connection || !you) {
      transportRef.current = null;
      writeWindowWorldNet(undefined);
      lastRemoteSigRef.current = '';
      setRemoteMembers([]);
      return;
    }

    let cancelled = false;
    let cleanup: (() => void) | null = null;

    // `<StrictMode>` mountet beim Erstaufruf doppelt: 0-ms-Macrotask schützt den ersten WebRTC-Aufbau.
    const startTimer = window.setTimeout(() => {
      if (cancelled) return;

      const bridge: WorldRoomBridge = {
        send: (msg) => connection.send(msg),
        onRtc: (handler) => connection.onRtc((m) => handler({ from: m.from, signal: m.signal })),
        onWorldPose: (handler) => connection.onWorldPose((m) => handler({ from: m.from, packet: m.packet })),
        onWorldEvent: (handler) => connection.onWorldEvent((m) => handler({ from: m.from, payload: m.payload })),
      };

      const transport = new MeshHostTransport<GipfelNetEvent, GipfelNetSnapshot>({
        bridge,
        localMemberId: you,
        serverUrl: iceServerUrl,
        forceFallback: Boolean(forceFallback),
        plausibility: { bounds: GIPFEL_WORLD_BOUNDS },
        // Stöße prüft der Transport selbst (Wächter, Abstand zur eigenen Lage); hier nur durchlassen.
        pushGuard: new WorldPushGuard(),
        localPositionProvider: () => playerPoseRef.current.pos,
        eventFilter: (from, event, hostId) => isPushPayload(event) || mayApplyGipfelEvent(from, event, hostId),
        snapshotProvider: () => {
          const p: GipfelSharedProgress = {
            courseId: courseIdRef.current,
            collectedStars: new Set(collectedRef.current),
            unlockedGates: new Set(unlockedGatesRef.current),
            activeSwitches: new Set(activeSwitchesRef.current.keys()),
            finishes: [...finishesRef.current],
          };
          return { ...snapshotFromSharedProgress(p, snapshotRevRef.current), mech: mechLogRef.current.snapshot().slice(-MECH_SNAPSHOT_MAX) };
        },
      });
      transportRef.current = transport;

      const offEvent = transport.onEvent((from, ev) => {
        if (isPushPayload(ev)) {
          // Der Absender kommt vom Transport (nicht fälschbar); das Opfer wendet den Stoß selbst an.
          const push = decodePushPayload(ev);
          if (push && push.toId === transport.localMemberId) {
            const queue = incomingPushRef.current;
            if (queue && queue.length < 8) queue.push({ fromId: from, toId: push.toId, dir: push.dir, strength: push.strength, seq: push.seq });
          }
          return;
        }
        if (!mayApplyGipfelEvent(from, ev, transport.hostMemberId)) return;
        if (ev.type === 'course') remoteCourseTargetRef.current = ev.courseId;
        applyNetEventRef.current(ev);
      });

      const offSnapshot = transport.onSnapshot((_from, snap) => {
        if (!isValidGipfelSnapshot(snap)) return;
        if (snap.courseId !== courseIdRef.current) {
          remoteCourseTargetRef.current = snap.courseId;
          pendingSnapshotRef.current = snap;
          onHostCourseSwitchRef.current(snap.courseId);
          return;
        }
        applySnapshot(snap);
      });

      // Der Raum meldet eine unplausible eigene Pose: auf die letzte gültige Lage zurück (kein Strafsystem).
      const offCorrection = transport.onCorrection((restore) => {
        teleportRef.current = [restore[0], restore[1], restore[2]];
      });

      // Uhr-Abgleich: Ping/Pong zum Raum, geglättet in `ServerClock` (Plattformen und Drehbalken laufen nach der Serverzeit).
      const clock = serverClockRef.current;
      clock.reset();
      const pingsSent: number[] = [];
      const offPong =
        connection.onPong?.((serverNow) => {
          const sentAt = pingsSent.shift();
          if (sentAt !== undefined) clock.addSample(sentAt, serverNow, Date.now());
        }) ?? (() => {});
      const ping = () => {
        if (pingsSent.length > 4) pingsSent.length = 0;
        pingsSent.push(Date.now());
        connection.send({ type: 'ping' });
      };
      let pingCount = 0;
      let slowTimer: number | undefined;
      ping();
      const pingTimer = window.setInterval(() => {
        pingCount += 1;
        ping();
        // Anfangs dichter (schnell genaue Schätzung), danach alle 5 s.
        if (pingCount === 8) {
          window.clearInterval(pingTimer);
          slowTimer = window.setInterval(ping, 5000);
        }
      }, 600);

      let lastSyncedRoom: RoomMessage | null = null;
      const syncNow = (room: RoomMessage | null) => {
        if (!room || room === lastSyncedRoom) return;
        lastSyncedRoom = room;
        transport.syncRoom(room);
      };

      const initialRoom = connection.getState().room ?? latestRoomRef.current;
      syncNow(initialRoom);
      if (initialRoom) syncRemoteAvatars(initialRoom, you);

      const offConn = connection.subscribe(() => {
        syncNow(connection.getState().room);
      });

      cleanup = () => {
        window.clearInterval(pingTimer);
        window.clearInterval(slowTimer);
        offPong();
        offCorrection();
        offConn();
        offEvent();
        offSnapshot();
        transport.dispose();
        if (transportRef.current === transport) transportRef.current = null;
        writeWindowWorldNet(undefined);
        lastRemoteSigRef.current = '';
        setRemoteMembers([]);
      };
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      cleanup?.();
      cleanup = null;
    };
  }, [connection, you, forceFallback, iceServerUrl, applySnapshot, syncRemoteAvatars]);

  useEffect(() => {
    const room = roomState?.room ?? null;
    if (!room || !you) return;
    syncRemoteAvatars(room, you);
  }, [roomState?.room, you, syncRemoteAvatars]);

  const prevCourseSentRef = useRef<GipfelCourseId>(course.id);
  useEffect(() => {
    if (prevCourseSentRef.current === course.id) return;
    prevCourseSentRef.current = course.id;
    if (remoteCourseTargetRef.current === course.id) {
      remoteCourseTargetRef.current = null;
      return;
    }
    const t = transportRef.current;
    if (t?.isHost) {
      t.sendEvent({ type: 'course', courseId: course.id, by: t.localMemberId });
    }
  }, [course.id]);

  // Sprungziele für die Raumprüfung (#1940): Die Leitung meldet Start und Checkpoints der Strecke, damit der Server Teleports nur dorthin zulässt.
  useEffect(() => {
    const send = () => {
      const t = transportRef.current;
      if (!t?.isHost) return;
      t.sendEvent({ type: 'checkpoints', courseId: course.id, list: gipfelTeleportTargets(course), by: t.localMemberId });
    };
    send();
    const id = window.setInterval(send, 10_000);
    return () => window.clearInterval(id);
  }, [course]);

  const manager = useMemo(
    () =>
      new WorldInputManager({
        padLayout: PAD_LAYOUT,
        onResetView: () => onReset(),
      }),
    [onReset],
  );

  useEffect(() => {
    manager.setSuspended(inputSuspended);
  }, [manager, inputSuspended]);
  const pressThumb = useCallback(
    (action: ActionDef, down: boolean) => {
      if (action.worldInput) manager.setTouchButton(action.worldInput, down);
    },
    [manager],
  );

  useEffect(() => {
    const el = stageHostRef.current;
    if (!el) return;
    const detach = manager.attach(el);
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.code === 'KeyV') onCycleCamera();
      else if (ev.code === 'Digit1' && !paused) onCameraChange('side25d');
      else if (ev.code === 'Digit2' && !paused) onCameraChange('third');
      else if (ev.code === 'Digit3' && !paused) onCameraChange('vrDiorama');
      // `R` wechselt über `WorldInputManager` die Kamera (sekundär); Neustart nur über den Knopf (H1 #1804: keine Doppelbelegung).
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      detach();
    };
  }, [manager, paused, onCameraChange, onCycleCamera, onReset]);

  useEffect(() => {
    if (terrainGroupRef.current) obstaclesRef.current = [terrainGroupRef.current];
  }, [course.id]);

  // Bei Kurswechsel oder Reset alles sauber zurücksetzen
  useEffect(() => {
    resetProgress();
    manager.setLookAngles(course.startYaw ?? 0, 0);
  }, [course.id, course.startYaw, resetNonce, manager, resetProgress]);

  useEffect(
    () => () => {
      writeWindowWorldContext(undefined);
      writeWindowWorldNet(undefined);
    },
    [],
  );

  // Eigene Kennung für Stöße: im Raum die Mitglieds-Kennung, allein „ich“.
  const selfId = you ?? 'ich';

  useEffect(() => {
    const mechanism = course.mechanism;
    if (!mechanism) {
      mechRef.current = null;
      return;
    }
    mechLog.clear();
    mechRef.current = {
      log: mechLog,
      tracker: new SwitchTracker(mechanism, selfId),
      pads: mechPads.current,
      clock: () => platformClockRef.current?.() ?? performance.now() / 1000,
    };
    return () => {
      mechRef.current = null;
    };
  }, [course.mechanism, mechLog, selfId, resetNonce]);

  // Nachzügler: Der Kurs der Tischleitung steht jetzt, nach dem Zurücksetzen oben gilt der mitgeschickte Stand.
  useEffect(() => {
    const snap = pendingSnapshotRef.current;
    pendingSnapshotRef.current = null;
    if (snap?.courseId === course.id) applySnapshot(snap);
  }, [course.id, applySnapshot]);

  const physicsOptions = useMemo<WorldPhysicsOptions>(
    () => ({
      spawn: [course.spawn[0], course.spawn[1], course.spawn[2]],
      colliders: buildCourseStaticColliders(course),
      platforms: course.mechanism ? [...course.platforms, ...mechanismPlatforms(course.mechanism, mechLog)] : course.platforms,
      sensors: buildCourseSensors(course, { riddlesEnabled }),
      // Das Spielgefühl ist ausdrücklich das Profil „präzise“ (Coyote, Sprungpuffer, Sprint, Hecht, Kante, Leiter, Wände).
      profile: 'precise',
      selfId,
    }),
    [course, riddlesEnabled, selfId, mechLog],
  );

  // Geist: die beste eigene Aufzeichnung dieses Kurses (nur zwischen den Läufen gewechselt).
  useEffect(() => {
    const ctl = runCtl.current;
    const track = bestRun ? decodeGhost(bestRun.ghost) : null;
    const decoded = bestRun ? decodeReplay(bestRun.replay) : null;
    ctl.ghost = track && decoded ? track : null;
    ctl.ghostLead = decoded?.lead ?? 0;
    ctl.ghostMs = bestRun?.ms ?? null;
  }, [bestRun, resetNonce, course.id]);

  // Eigener Stoß: nur an das Opfer schicken (gerichtetes Ereignis); Prüfung und Wirkung übernehmen Raum und Opfer.
  const handleOwnPush = useCallback((push: PushEvent) => {
    transportRef.current?.sendEventTo(push.toId, encodePushPayload(push) as unknown as GipfelNetEvent);
  }, []);

  // Ziel erreicht (einmal je Lauf): Zieleinlauf melden, Ton, Quest-Ereignis. `ms` zählt feste Schritte.
  const completeGoal = useCallback(
    (durationMs: number) => {
      if (goalReachedRef.current) return;
      goalReachedRef.current = true;
      const transport = transportRef.current;
      const actor = transport?.localMemberId ?? 'local';
      const stars = collectedRef.current.size;
      // Den Zielklang spielt die Ergebniskarte (`ResultCard`: Ziel- bzw. Bestzeit-Jingle über die HUD-Klangsenke).
      onGameEvent?.('goal');
      erlebnis.goal(course.goalPos);
      const geist = runCtl.current.ghostOn ? runCtl.current.ghostMs : null;
      announce(geist !== null && durationMs < geist ? 'geist' : 'imZiel');
      finishesRef.current = [
        ...finishesRef.current.filter((f) => f.by !== actor),
        { by: actor, timeMs: durationMs, stars },
      ].sort((a, b) => a.timeMs - b.timeMs || b.stars - a.stars);
      snapshotRevRef.current += 1;
      transport?.sendEvent({ type: 'finish', courseId: course.id, timeMs: durationMs, stars, by: actor });
      pushStateUp();
    },
    [course.id, course.goalPos, erlebnis, onGameEvent, pushStateUp],
  );

  // Zeitnahme: nach jedem festen Schritt aufzeichnen und auswerten (wie im Bewegungslabor).
  const handleStep = useCallback(
    (info: WorldStepInfo) => {
      const ctl = runCtl.current;
      ctl.stepCount += 1;
      ctl.lastX = info.state.pos[0];
      if (ctl.run.phase === 'finished') return;
      recorder.push(info.input);
      ghostRecorder.push(info.state.pos);
      const wasReady = ctl.run.phase === 'ready';
      ctl.run = stepRun(ctl.run, runConfig, { input: info.input, pos: info.state.pos, events: info.events });
      if (wasReady && ctl.run.phase !== 'ready') onRunStartRef.current?.(level);
      const touchedGoal = info.events.some((e) => e.kind === 'goal');
      if (touchedGoal && ctl.run.phase !== 'finished' && !goalReachedRef.current) {
        // Ziel berührt, aber Fahnen fehlen: der Kurs gilt als geschafft, die Zeit zählt nicht für die Bestzeit.
        completeGoal(Math.max(100, runStepsToMs(ctl.stepCount)));
        onFinishRunRef.current({ level, ms: Math.max(100, runStepsToMs(ctl.stepCount)), respawns: ctl.run.respawns, replay: '', ghost: '', valid: false, stars: collectedRef.current.size });
      }
      if (ctl.run.phase === 'finished') {
        completeGoal(Math.max(100, runMs(ctl.run)));
        onFinishRunRef.current({
          level,
          ms: runMs(ctl.run),
          respawns: ctl.run.respawns,
          replay: recorder.encode({ level, profile: 'precise', lead: ctl.run.lead }),
          ghost: encodeGhost(ghostRecorder.track()),
          valid: true,
          stars: collectedRef.current.size,
        });
      }
    },
    [recorder, ghostRecorder, runConfig, level, completeGoal],
  );

  const disabledColliderIds = useMemo(() => {
    const openKeys = new Set([...unlockedGateIds, ...activeSwitchIds]);
    return course.bridges.filter((b) => !openKeys.has(b.unlockKey)).map((b) => b.id);
  }, [course.bridges, unlockedGateIds, activeSwitchIds]);

  const unlockedSet = useMemo(() => new Set(unlockedGateIds), [unlockedGateIds]);
  const activeSwitchSet = useMemo(() => new Set(activeSwitchIds), [activeSwitchIds]);

  const handleSwitchExpired = useCallback(
    (switchId: string) => {
      const transport = transportRef.current;
      const actor = transport?.localMemberId ?? 'local';
      transport?.sendEvent({ type: 'switch', courseId: course.id, switchId, active: false, by: actor });
      pushStateUp();
    },
    [course.id, pushStateUp],
  );

  const handleSensorEvent = useCallback(
    (ev: WorldSensorEvent) => {
      const transport = transportRef.current;
      const actor = transport?.localMemberId ?? 'local';

      if (ev.kind === 'checkpoint') {
        if (!activatedCheckpointsRef.current.has(ev.sensorId)) {
          activatedCheckpointsRef.current.add(ev.sensorId);
          setActivatedCheckpoints([...activatedCheckpointsRef.current]);
          const flag = course.checkpoints.find((c) => c.id === ev.sensorId);
          erlebnis.checkpoint(flag?.pos ?? playerPoseRef.current.pos);
          onGameEvent?.('checkpoint');
        }
      } else if (ev.kind === 'spring') {
        erlebnis.spring(ev.sensorId, playerPoseRef.current.pos);
      } else if (ev.kind === 'hazard') {
        const [x, y, z] = playerPoseRef.current.pos;
        const water = (course.surround ?? 'see') === 'see';
        erlebnis.fall([x, water ? waterLevel(course) : y, z], water);
      } else if (ev.kind === 'collectible') {
        if (!collectedRef.current.has(ev.sensorId)) {
          collectedRef.current.add(ev.sensorId);
          snapshotRevRef.current += 1;
          erlebnis.star(course.stars.find((st) => st.id === ev.sensorId)?.pos ?? playerPoseRef.current.pos);
          onGameEvent?.('star');
          transport?.sendEvent({ type: 'star', courseId: course.id, starId: ev.sensorId, by: actor });
        }
      } else if (ev.kind === 'trigger') {
        const sw = course.coopSwitches.find((s) => s.id === ev.sensorId);
        if (sw) {
          const isMulti = (transport?.peers.length ?? 0) > 0;
          const holdSec = isMulti ? sw.holdSecondsMulti : sw.holdSecondsSolo;
          const wasActive = activeSwitchesRef.current.has(sw.id);
          activeSwitchesRef.current.set(sw.id, performance.now() / 1000 + holdSec);
          if (!wasActive) {
            onSound?.('stein-heraus');
            snapshotRevRef.current += 1;
            transport?.sendEvent({ type: 'switch', courseId: course.id, switchId: sw.id, active: true, by: actor });
            pushStateUp();
          }
        }
      }
    },
    [course, erlebnis, onGameEvent, onSound, pushStateUp],
  );

  // Wenn im übergeordneten Komponenten-State ein Tor entsperrt wurde, an Transport melden
  const prevUnlockedCountRef = useRef(0);
  useEffect(() => {
    const transport = transportRef.current;
    if (unlockedGateIds.length > prevUnlockedCountRef.current && transport) {
      for (const gateId of unlockedGateIds) {
        transport.sendEvent({
          type: 'gate',
          courseId: course.id,
          gateId,
          by: transport.localMemberId,
        });
      }
    }
    prevUnlockedCountRef.current = unlockedGateIds.length;
  }, [unlockedGateIds, course.id]);

  const hasLocalPet = playerFigure.pet.kind !== 'keins';
  const showGhost = Boolean(bestRun) && ghostOn && remoteMembers.length === 0 && !connection;

  const dpr = useGrafikDpr();
  const schick = useGipfelSchick(vrPresenting);
  return (
    <div
      ref={stageHostRef}
      className="gpf-stage"
      data-world-stage={meta.id}
      data-course={course.id}
      tabIndex={0}
      aria-label={`3D-Welt ${meta.name}: ${course.name}`}
    >
      <Canvas
        dpr={dpr}
        camera={{ position: [course.spawn[0], course.spawn[1] + 3.2, course.spawn[2] + 9.2], fov: 54, near: 0.1, far: 280 }}
        gl={{ ...FARBKURVE, antialias: quality === 'schoen', powerPreference: 'high-performance' }}
      >
        <GrafikRegler />
        <Leuchten />
        <color attach="background" args={[course.skyColor]} />
        <fog attach="fog" args={[course.fogColor, 48, 165]} />
        {course.id !== 'fluchtraum' && <Himmel lies={tagesHimmel(course.fogColor)} />}

        {/* Genau 3 Lichter (PERF_BUDGET <= 4). */}
        <ambientLight intensity={0.68} />
        <hemisphereLight args={['#fff7e4', '#6d7a55', 0.65]} />
        <Sonne richtung={[12, 20, 12]} intensity={1.05} />

        <GipfelController
          key={`${course.id}-${resetNonce}`}
          course={course}
          manager={manager}
          cameraMode={cameraMode}
          hasLocalPet={hasLocalPet}
          riddlesEnabled={riddlesEnabled}
          paused={paused}
          ghostActive={showGhost}
          runCtl={runCtl}
          barClock={barClock}
          enemyDefeatedRef={enemyDefeatedRef}
          bounceRef={bounceRef}
          erlebnis={erlebnis}
          teleportRef={teleportRef}
          selfId={selfId}
          neighborsRef={neighborsRef}
          incomingPushRef={incomingPushRef}
          inputRef={inputRef}
          physicsStateRef={physicsStateRef}
          viewPosRef={viewPosRef}
          playerPoseRef={playerPoseRef}
          playerClipRef={playerClipRef}
          reaction={reaction}
          ghostPoseRef={ghostPoseRef}
          cameraTargetRef={cameraTargetRef}
          platformRefs={platformRefs}
          mechRef={mechRef}
          starMeshesRef={starMeshesRef}
          collectedRef={collectedRef}
          unlockedGatesRef={unlockedGatesRef}
          activeSwitchesRef={activeSwitchesRef}
          goalReachedRef={goalReachedRef}
          finishesRef={finishesRef}
          transportRef={transportRef}
          getRemotePoseRef={getRemotePoseRef}
          onHudUpdate={onHudUpdate}
          onNearGateChange={onNearGateChange}
          onOpenGatePrompt={onOpenGatePrompt}
          onCycleCamera={onCycleCamera}
          onCameraChange={onCameraChange}
          onSwitchExpired={handleSwitchExpired}
          vrEgo={vrEgo}
          vrLoco={vrLoco}
          vrWalk={vrWalk}
          walkRef={vrWalkRef}
          comfortVignetteRef={comfortVignetteRef}
        />

        <WorldPhysics
          key={`${course.id}-${resetNonce}-${riddlesEnabled ? 'r1' : 'r0'}`}
          options={physicsOptions}
          inputRef={inputRef}
          stateRef={physicsStateRef}
          viewRef={viewPosRef}
          platformRefs={platformRefs}
          onSensorEvent={handleSensorEvent}
          disabledColliderIds={disabledColliderIds}
          paused={paused}
          neighborsRef={neighborsRef}
          incomingPushRef={incomingPushRef}
          onPush={handleOwnPush}
          platformClockRef={platformClockRef}
          teleportRef={teleportRef}
          bounceRef={bounceRef}
          onStep={handleStep}
        />
        <WorldVrFollow api={vrWalk} walkRef={vrWalkRef} stateRef={physicsStateRef} />

        <WorldCameraRig
          mode={vrPresenting && vrEgo ? 'first' : cameraMode}
          comfortVignetteRef={comfortVignetteRef}
          targetRef={cameraTargetRef}
          obstaclesRef={obstaclesRef}
          dioramaGroupRef={dioramaGroupRef}
          dioramaBounds={{
            center: course.dioramaCenter,
            span: 32,
            tableCenter: [0, 0.85, 0],
            tableWidth: 2.3,
          }}
          config={{
            sideDistance: 12.5,
            sideElevation: 2.4,
            sideHeightOffset: 1.5,
            dioramaCenter: course.dioramaCenter,
            dioramaDistance: course.dioramaDistance,
          }}
        />

        {!inVr && <Wackeln erlebnis={erlebnis} />}

        <group ref={dioramaGroupRef}>
          <group ref={terrainGroupRef} name={`gpf-terrain-${course.id}`}>
            <ObstacleProxy course={course} loading={readyCourse !== course.id} />
          </group>

          <FesteStrecke key={`strecke-${course.id}`} course={course} detail={!vrPresenting && (quality === 'schoen' || (schick && !fingerGeraet()))} onReady={handleCourseReady} />
          {!inVr && course.surround !== 'keine' && <Kulisse key={`kulisse-${course.id}`} course={course} />}
          {(course.wheels ?? []).map((w) => (
            <Rad key={w.id} wheel={w} platformRefs={platformRefs} foot={course.fallY - 1.5} />
          ))}
          {(course.pendulums ?? []).map((p) => (
            <Schaukel key={p.id} pendulum={p} platformRefs={platformRefs} foot={course.fallY - 1.5} />
          ))}
          {course.balls && <Kugeln key={course.id} tracks={course.balls} clock={barClock} focusRef={playerPoseRef} onNear={handleBallNear} />}

          {/* Bewegte Plattformen */}
          {course.platforms.map((plat) => (
            <group
              key={plat.id}
              ref={(obj) => {
                if (obj) platformRefs.current.set(plat.id, obj);
                else platformRefs.current.delete(plat.id);
              }}
              position={[plat.start[0], plat.start[1], plat.start[2]]}
            >
              <KachelQuader size={plat.size} look="plattform" />
            </group>
          ))}

          {/* Level-Mechanik (#2109): Türen und Aufzüge fahren als Plattformen, Schalterflächen liegen im Boden */}
          {(course.mechanism?.movers ?? []).map((m: MechMoverSpec) => (
            <group
              key={m.id}
              ref={(obj) => {
                if (obj) platformRefs.current.set(m.id, obj);
                else platformRefs.current.delete(m.id);
              }}
              position={[m.closed[0], m.closed[1], m.closed[2]]}
            >
              <KachelQuader size={m.size} look={m.kind === 'door' ? 'tuer' : 'aufzug'} />
            </group>
          ))}
          {(course.mechanism?.switches ?? []).map((sw) => (
            <group key={sw.id} position={[sw.pos[0], 0, sw.pos[2]]}>
              <mesh position={[0, sw.pos[1] + 0.02, 0]}>
                <boxGeometry args={[sw.half[0] * 2 + 0.3, 0.06, sw.half[2] * 2 + 0.3]} />
                <meshToonMaterial color="#575d66" />
              </mesh>
              <mesh
                ref={(obj) => {
                  if (obj) mechPads.current.set(sw.id, obj);
                  else mechPads.current.delete(sw.id);
                }}
                position={[0, sw.pos[1] + 0.14, 0]}
              >
                <boxGeometry args={[sw.half[0] * 2, 0.12, sw.half[2] * 2]} />
                <meshToonMaterial color={sw.mode === 'toggle' ? '#d96b3b' : sw.mode === 'timer' ? '#e0b43a' : '#3fae6a'} />
              </mesh>
            </group>
          ))}

          {/* Schaltbare Brücken (Rätseltor & Koop-Schalter) */}
          {course.bridges.map((br) => {
            const isOpen = unlockedSet.has(br.unlockKey) || activeSwitchSet.has(br.unlockKey);
            return isOpen ? (
              <group key={br.id} position={br.center}>
                <KachelQuader size={br.size} look="bruecke" />
              </group>
            ) : (
              <mesh key={br.id} position={br.center}>
                <boxGeometry args={br.size} />
                <meshBasicMaterial color="#ffe9a8" transparent opacity={0.3} depthWrite={false} />
              </mesh>
            );
          })}

          {/* Windzonen (Aufwind und Rückenwind): leicht durchscheinende Quader */}
          {(course.windZones ?? []).map((w) => (
            <mesh key={w.id} name={w.id} position={w.pos}>
              <boxGeometry args={[w.half[0] * 2, w.half[1] * 2, w.half[2] * 2]} />
              <meshBasicMaterial color={w.wind[1] > 0 ? '#9fe0ff' : '#bfe9c8'} transparent opacity={0.16} depthWrite={false} />
            </mesh>
          ))}

          {/* Leitern: Holme und Sprossen an der Leiterwand */}
          {(course.ladders ?? []).map((l) => {
            const rungs = Math.max(2, Math.round(l.half[1] * 2 / 0.4));
            return (
              <group key={l.id} position={[l.pos[0] - l.normal[0] * l.half[0] + l.normal[0] * 0.06, l.pos[1], l.pos[2]]}>
                <mesh position={[0, 0, -0.5]}>
                  <boxGeometry args={[0.1, l.half[1] * 2, 0.1]} />
                  <meshToonMaterial color="#8a5a2b" />
                </mesh>
                <mesh position={[0, 0, 0.5]}>
                  <boxGeometry args={[0.1, l.half[1] * 2, 0.1]} />
                  <meshToonMaterial color="#8a5a2b" />
                </mesh>
                {Array.from({ length: rungs }, (_, i) => (
                  <mesh key={i} position={[0, -l.half[1] + (i + 0.5) * ((l.half[1] * 2) / rungs), 0]}>
                    <boxGeometry args={[0.08, 0.07, 1.1]} />
                    <meshToonMaterial color="#b98445" />
                  </mesh>
                ))}
              </group>
            );
          })}

          {/* Drehbalken (Lage nach Serverzeit) */}
          {(course.bars ?? []).map((b) => (
            <BarMesh key={b.id} bar={b} clock={barClock} />
          ))}

          {/* Gegner (Lage nach gemeinsamer Zeit) */}
          {(course.enemies ?? []).map((e) => (
            <EnemyMesh key={e.id} enemy={e} clock={barClock} defeated={enemyDefeatedRef} />
          ))}

          {/* Hinweisschilder */}
          {(course.signs ?? []).map((sg) => (
            <SignLabel key={sg.id} text={sg.text} position={[sg.pos[0], sg.pos[1], sg.pos[2]]} />
          ))}

          {/* Sprungfedern */}
          {course.springs.map((sp) => (
            <Feder key={sp.id} id={sp.id} pos={sp.pos} erlebnis={erlebnis} />
          ))}

          {/* Fahnen der Checkpoints */}
          <Fahnen key={`fahnen-${course.id}`} course={course} active={activatedCheckpoints} />
          {schick && <FahnenRinge key={`ringe-${course.id}`} course={course} active={activatedCheckpoints} />}

          {/* Rätseltore (nur wenn aktiviert) */}
          {riddlesEnabled &&
            course.riddleGates.map((gate) => {
              const open = unlockedSet.has(gate.id);
              return (
                <group key={gate.id} position={gate.gatePos}>
                  <mesh position={[-0.78, 0, 0]}>
                    <boxGeometry args={[0.24, 1.8, 0.24]} />
                    <meshToonMaterial color="#6d4c2f" />
                  </mesh>
                  <mesh position={[0.78, 0, 0]}>
                    <boxGeometry args={[0.24, 1.8, 0.24]} />
                    <meshToonMaterial color="#6d4c2f" />
                  </mesh>
                  <mesh position={[0, 0.96, 0]}>
                    <boxGeometry args={[1.9, 0.28, 0.3]} />
                    <meshToonMaterial color={open ? '#5ca84f' : '#d29335'} />
                  </mesh>
                  {!open && (
                    <mesh position={[0, -0.02, 0]}>
                      <boxGeometry args={[1.28, 1.5, 0.08]} />
                      <meshBasicMaterial color="#ffd76a" transparent opacity={0.45} />
                    </mesh>
                  )}
                </group>
              );
            })}

          {/* Koop-Schalter */}
          {course.coopSwitches.map((sw) => {
            const active = activeSwitchSet.has(sw.id);
            return (
              <group key={sw.id} position={sw.pos}>
                <mesh position={[0, 0.06, 0]}>
                  <cylinderGeometry args={[0.68, 0.78, 0.12, 10]} />
                  <meshToonMaterial color="#575d66" />
                </mesh>
                <mesh position={[0, active ? 0.13 : 0.18, 0]}>
                  <cylinderGeometry args={[0.54, 0.58, 0.1, 10]} />
                  <meshToonMaterial color={active ? '#45b7e5' : '#3276a8'} />
                </mesh>
              </group>
            );
          })}

          <Ziel pos={course.goalPos} />
          {schick && (
            <group position={course.goalPos}>
              <ZielFeuer />
            </group>
          )}

          {/* Sammelsterne */}
          {course.stars.map((star) => (
            <group
              key={star.id}
              ref={(obj) => {
                if (obj) starMeshesRef.current.set(star.id, obj);
                else starMeshesRef.current.delete(star.id);
              }}
              position={star.pos}
            >
              <SternBild />
              {schick && <SternKranz />}
            </group>
          ))}
          <EffektSchicht vorrat={erlebnis.vorrat} />

          {/* Eigene Figur + nachlaufendes Passtier */}
          <AvatarRig3D
            spec={playerFigure}
            poseRef={playerPoseRef}
            clipRef={playerClipRef}
            hidePerson={vrPresenting && vrEgo}
            quality={quality}
            showPet={true}
            outline={false}
          />

          {/* Durchscheinende Solo-Bestzeit-Geist-Figur */}
          {showGhost && (
            <AvatarRig3D
              spec={playerFigure}
              poseRef={ghostPoseRef}
              quality="einfach"
              showPet={false}
              outline={false}
              opacity={0.42}
              tintColor="#8bd4ff"
              seed={0x47485354}
            />
          )}

          <GroundMarker poseRef={playerPoseRef} obstaclesRef={obstaclesRef} enabled={groundMarker} plumb={false} />

          {/* Online-Mitspieler */}
          {remoteMembers.map((member) => (
            <AvatarRig3D
              key={member.id}
              spec={member.spec}
              poseRef={getRemotePoseRef(member.id)}
              quality="einfach"
              showPet={member.spec.pet.kind !== 'keins'}
              outline={false}
              seed={hashMemberSeed(member.id)}
            />
          ))}
          <VoiceMarks selfPoseRef={playerPoseRef} memberIds={remoteMembers.map((m) => m.id)} getPoseRef={getRemotePoseRef} />
          <MitspielerNamen members={remoteMembers} getPoseRef={getRemotePoseRef} selfPoseRef={playerPoseRef} />
        </group>
        <WorldVrWalkScene
          store={vr}
          api={vrWalk}
          showArms={vrPresenting && vrEgo && vrLoco.arms && Boolean(xrHud?.forearms)}
          arms={
            xrHud?.forearms
              ? {
                  look: vrArmLook(FIGURE_SKIN[playerFigure.skin] ?? FIGURE_SKIN[1], playerFigure.top.form, FIGURE_COLORS[playerFigure.top.color] ?? FIGURE_COLORS[5]),
                  build: playerFigure.build,
                  forearmsRef: xrHud.forearms,
                }
              : null
          }
        />
        {vrPresenting && xrHud && (
          <Suspense fallback={null}>
            <XrHudLazy {...xrHud} onCapture={(hand, captured) => manager.setXrCapture(hand, captured)} />
          </Suspense>
        )}
      </Canvas>

      <WorldTouchControls
        manager={manager}
        showLookStick={cameraMode === 'third'}
        actions={[
          { id: 'jump', label: 'Sprung' },
          { id: 'action', label: 'Hecht' },
          { id: 'primary', label: 'Aktion' },
        ]}
        {...(forceTouch ? { forceShow: true } : {})}
        {...(touchPlacement
          ? {
              // Zonen aus der HUD-Aufstellung (H2 #1805); Blick-Stick nur in der Verfolger-Kamera, sonst wischen.
              zones: {
                ...(touchPlacement.rects.touchMove ? { move: touchPlacement.rects.touchMove } : {}),
                ...(touchPlacement.rects.touchLook && cameraMode === 'third' ? { look: touchPlacement.rects.touchLook } : {}),
                ...(touchPlacement.rects.touchActions ? { actions: touchPlacement.rects.touchActions } : {}),
              },
              mirrored: touchPlacement.mirrored,
              swipeLook: cameraMode === 'third',
              cluster: <TouchCluster actions={GIPFEL_THUMBS} onPress={pressThumb} mirrored={touchPlacement.mirrored} factor={touchPlacement.factor} />,
            }
          : {})}
      />
    </div>
  );
}

const INITIAL_HUD: GipfelHudSnapshot = {
  runPhase: 'ready',
  runCheckpoints: 0,
  runRespawns: 0,
  ghostMs: null,
  ghostDeltaMs: null,
  goalBlocked: false,
  mode: '',
  score: 0,
  totalStars: GIPFEL_COURSES.wiesenpfad.stars.length,
  elapsedMs: 0,
  clip: 'stehen',
  grounded: true,
  goalReached: false,
  finishedMs: null,
  fps: 0,
  drawCalls: 0,
  triangles: 0,
  lights: 3,
  warnings: [],
  physicsReady: false,
};

export function GipfelWorldView({
  playerFigure,
  code,
  roomState = null,
  connection = null,
  iceServerUrl = null,
  forceFallback = false,
  onBack,
  people,
  onCreateRoom,
  onJoinRoom,
  onCopyRoom,
  onLeaveRoom,
  roomBusy = false,
  copied = false,
  onSound,
  onSoundLoop,
  onGameEvent,
  loadLearnItems,
  reaction = null,
  reactionChoices = [],
  onReactionPick,
  onRunStart,
  onRunFinish,
}: GipfelWorldViewProps) {
  const [courseId, setCourseId] = useState<GipfelCourseId>('wiesenpfad');
  const course = GIPFEL_COURSES[courseId];

  const [cameraMode, setCameraMode] = useState<WorldCameraMode>(course.defaultCamera);
  const [quality, setQuality] = useState<Figure3dQuality>('einfach');
  const [riddlesChoice, setRiddlesEnabled] = useState(true);
  const riddlesEnabled = riddlesChoice || Boolean(course.riddlesRequired);
  /** Rätsel tippen statt wählen (#2216). */
  const [typedRiddles, setTypedRiddles] = useState(false);
  const [forceTouch, setForceTouch] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [hud, setHud] = useState<GipfelHudSnapshot>({
    ...INITIAL_HUD,
    totalStars: course.stars.length,
  });

  // Bestzeit und Geist je Kurs (lokal, Aufzeichnung der Eingaben); eine Geisterspur des alten Formats wird verworfen.
  const [bestRun, setBestRun] = useState<StoredRun | null>(() => {
    discardLegacyGhost(courseId);
    return loadBestRun(gipfelLevelId(courseId));
  });
  const [ghostOn, setGhostOn] = useState(true);
  // Bodenkreis als Tiefenhilfe: Standard an (besonders in der Seitenansicht), abschaltbar.
  const [groundMarker, setGroundMarker] = useState(true);
  const [lastRunValid, setLastRunValid] = useState(true);
  const [unlockedGates, setUnlockedGates] = useState<string[]>([]);
  const [activeSwitches, setActiveSwitches] = useState<string[]>([]);
  const [finishes, setFinishes] = useState<GipfelFinishRecord[]>([]);

  const [nearGate, setNearGate] = useState<GipfelRiddleGateSpec | null>(null);
  const [activeGate, setActiveGate] = useState<GipfelRiddleGateSpec | null>(null);
  const [riddleAttempt, setRiddleAttempt] = useState(0);
  const [riddleFeedback, setRiddleFeedback] = useState<string | null>(null);
  const [ownItems, setOwnItems] = useState<LearnItem[]>([]);
  const stock = useRiddleStock(ownItems);
  const riddlePool = useMemo(() => (stock.items.length > 0 ? riddlesFromLearnItems(stock.items, 'gipfel') : buildRiddlePool([], 'gipfel')), [stock.items]);
  /** Im Rätselfenster „Klasse ändern“ angetippt. */
  const [changingLevel, setChangingLevel] = useState(false);
  const askLevel = stock.needsLevel || (stock.byClass && changingLevel);
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [lastFinishMs, setLastFinishMs] = useState<number | null>(null);

  // Lernstoff einmalig nachladen für optionale Rätseltore
  useEffect(() => {
    if (!riddlesEnabled || !loadLearnItems) return;
    let cancelled = false;
    void loadLearnItems()
      .then((items) => {
        if (!cancelled) setOwnItems(items);
      })
      .catch(() => {
        // Fallback auf eingebaute Rätsel
      });
    return () => {
      cancelled = true;
    };
  }, [riddlesEnabled, loadLearnItems]);

  const currentRiddle = useMemo(
    () => (activeGate ? pickRiddle(riddlePool, activeGate.id, riddleAttempt, course.id) : null),
    [activeGate, riddlePool, riddleAttempt, course.id],
  );

  const selectCourse = useCallback(
    (nextId: GipfelCourseId, broadcast = true) => {
      const next = GIPFEL_COURSES[nextId];
      setCourseId(nextId);
      setCameraMode(next.defaultCamera);
      discardLegacyGhost(nextId);
      setBestRun(loadBestRun(gipfelLevelId(nextId)));
      setUnlockedGates([]);
      setActiveSwitches([]);
      setFinishes([]);
      setNearGate(null);
      setActiveGate(null);
      setShowFinishModal(false);
      setIsNewRecord(false);
      setLastFinishMs(null);
      setHud({ ...INITIAL_HUD, totalStars: next.stars.length });

      if (broadcast && connection && roomState?.status === 'open') {
        // Host-Kurswechsel über Room-Reset; wird im Stage an WorldNet gesendet.
        setResetNonce((n) => n + 1);
      }
    },
    [connection, roomState?.status],
  );

  const handleReset = useCallback(() => {
    setResetNonce((n) => n + 1);
    setUnlockedGates([]);
    setActiveSwitches([]);
    setFinishes([]);
    setNearGate(null);
    setActiveGate(null);
    setShowFinishModal(false);
    setIsNewRecord(false);
    setLastFinishMs(null);
    setHud({ ...INITIAL_HUD, totalStars: course.stars.length });
  }, [course.stars.length]);

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const idx = meta.cameras.indexOf(prev);
      return meta.cameras[(idx + 1) % meta.cameras.length] ?? 'side25d';
    });
  }, []);

  const handleUnlockStateChange = useCallback(
    (gates: string[], switches: string[], nextFinishes: GipfelFinishRecord[]) => {
      setUnlockedGates(gates);
      setActiveSwitches(switches);
      setFinishes(nextFinishes);
    },
    [],
  );

  const handleFinishRun = useCallback(
    (run: GipfelRunResult) => {
      setLastFinishMs(run.ms);
      setLastRunValid(run.valid);
      // Bestzeit und Geist nur allein (online hängen Drehbalken und Plattformen an der Serverzeit) und nur bei gültiger Zeitnahme.
      const better = run.valid && !connection && (!bestRun || run.ms < bestRun.ms);
      if (better) {
        const stored: StoredRun = { v: 1, ms: run.ms, at: Date.now(), replay: run.replay, ghost: run.ghost, respawns: run.respawns };
        saveBestRun(run.level, stored);
        setBestRun(stored);
        setIsNewRecord(true);
      } else {
        setIsNewRecord(false);
      }
      // Sterne und Zeit fürs Bestzeitenbuch (Medaillen der Kurskarte); die Aufzeichnung mit Geist bleibt davon unberührt.
      if (run.valid && !connection) saveBestTime(courseBookKey(course), run.ms, run.stars);
      setShowFinishModal(true);
      if (run.valid && !connection) {
        onRunFinish?.({ level: run.level, ms: run.ms, respawns: run.respawns, replay: run.replay, checkpoints: gipfelRunConfig(course).checkpoints });
      }
    },
    [bestRun, connection, course, onRunFinish],
  );

  const handleOpenGatePrompt = useCallback((gate: GipfelRiddleGateSpec) => {
    setRiddleAttempt((a) => a + 1);
    setRiddleFeedback(null);
    setChangingLevel(false);
    setActiveGate(gate);
  }, []);

  const handleAnswerRiddle = useCallback(
    (index: number) => {
      if (!activeGate || !currentRiddle || askLevel || stock.loading) return;
      if (index === currentRiddle.correctIndex) {
        onSound?.('stapel-fertig');
        setUnlockedGates((prev) => (prev.includes(activeGate.id) ? prev : [...prev, activeGate.id]));
        setActiveGate(null);
        setNearGate(null);
        setRiddleFeedback(null);
      } else {
        onSound?.('kein-paar');
        setRiddleFeedback('Fast! Versuch es gleich mit einer neuen Frage oder nimm den Umweg.');
        setRiddleAttempt((a) => a + 1);
      }
    },
    [activeGate, askLevel, currentRiddle, onSound, stock.loading],
  );

  const handleTypedRiddle = useCallback(
    (text: string) => {
      if (!currentRiddle) return;
      const { options, correctIndex, strict, typing, aliases } = currentRiddle;
      handleAnswerRiddle(checkTypedChoice(text, { options: [...options], correct: correctIndex, strict, typing, aliases }) ? correctIndex : -1);
    },
    [currentRiddle, handleAnswerRiddle],
  );

  // Tasten 1–4 im Rätseltor-Fenster
  useEffect(() => {
    if (!activeGate) return;
    const onKey = (ev: KeyboardEvent) => {
      // `key`: B am Controller schickt ein Escape ohne Tastencode.
      if (ev.key === 'Escape') {
        setActiveGate(null);
        return;
      }
      const match = /^Digit([1-4])$/.exec(ev.code);
      if (match && (!typedRiddles || currentRiddle?.choose)) {
        ev.preventDefault();
        handleAnswerRiddle(Number(match[1]) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeGate, handleAnswerRiddle, typedRiddles, currentRiddle]);

  // Stand aller Kurse für Kurskarte und Menü; neu gelesen, sobald die Karte aufgeht oder ein Lauf endet.
  const courseBest = useMemo(() => {
    const book = loadBestBook();
    return Object.fromEntries(
      GIPFEL_COURSE_ORDER.map((id): [GipfelCourseId, CourseBest] => {
        const entry = book[courseBookKey(GIPFEL_COURSES[id])];
        const times = [entry?.ms, loadBestRun(gipfelLevelId(id))?.ms].filter((ms): ms is number => ms !== undefined);
        return [id, { ms: times.length > 0 ? Math.min(...times) : null, stars: entry?.stars ?? 0 }];
      }),
    ) as Record<GipfelCourseId, CourseBest>;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapOpen, showFinishModal, courseId]);
  const closeMap = useCallback(() => setMapOpen(false), []);
  const medals = medalsOf(course, courseBest[courseId]);

  /** Am Online-Tisch wählt nur die Tischleitung den Kurs. */
  const courseLocked = Boolean(connection) && !hud.isHost;
  const nextCourseId = useMemo(() => {
    const idx = GIPFEL_COURSE_ORDER.indexOf(courseId);
    return GIPFEL_COURSE_ORDER[(idx + 1) % GIPFEL_COURSE_ORDER.length]!;
  }, [courseId]);

  // --- HUD (H1 #1804): Zielanzeige, Sterne und Ereignisband aus `@brett-und-blatt/hud`; Rätselfenster bleibt Sache der Welt ---
  const device = useInputDevice();
  const feed = useEventFeed();
  const { pin, push } = feed;
  const touchShown = forceTouch || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  // H2 (#1805): Radialmenü der Reaktionen, Tastenleiste und Lage der Touch-Steuerung aus dem HUD.
  const [radialOpen, setRadialOpen] = useState(false);
  const [placement, setPlacement] = useState<HudPlacement | null>(null);
  const hasReactions = reactionChoices.length > 0 && Boolean(onReactionPick);
  const onHudAction = useCallback(
    (id: string) => {
      if (id === 'radial' && hasReactions) setRadialOpen((open) => !open);
    },
    [hasReactions],
  );
  useHudKeys({ spec: GIPFEL_HUD, mode: 'laufen', onAction: onHudAction, enabled: !radialOpen && !activeGate && !mapOpen });
  useHudPad({ spec: GIPFEL_HUD, mode: 'laufen', onAction: onHudAction, enabled: !radialOpen && !activeGate && !mapOpen });
  const legend = useMemo(() => legendEntries(GIPFEL_HUD, 'laufen', device), [device]);
  // VR (H3 #1806): Anzeige-Tafel an der Tischkante (Ziel, Sterne, Ereignisband mit Knöpfen) und Reaktionen als Fenster-Tafel.
  const vrStore = useMemo(() => createWorldVrStore(), []);
  const [menuOpen, setMenuOpen] = useState(false);
  // Laufen in VR (#2063): gemeinsame Einstellungen aller Welten; Unterarme der eigenen Arme tragen die Palette.
  const [vrLoco, setVrLoco] = useVrLocomotionSettings();
  const vrForearmsRef = useRef<{ left?: VrForearm | null; right?: VrForearm | null }>({});
  const lastScoreRef = useRef(hud.score);
  useEffect(() => {
    if (hud.score > lastScoreRef.current) push(`Stern gefunden: ${hud.score} von ${hud.totalStars}`, 'success');
    lastScoreRef.current = hud.score;
  }, [hud.score, hud.totalStars, push]);
  useEffect(() => {
    if (!nearGate || activeGate) {
      pin('tor', null);
      return;
    }
    const hint = hintFor(GIPFEL_HUD, 'use', device);
    pin('tor', {
      text: `${nearGate.label}: Abkürzung öffnen? ${hint}`,
      actions: [{ label: 'Rätsel lösen', onPress: () => handleOpenGatePrompt(nearGate), data: { 'gipfel-tor': nearGate.id } }],
    });
  }, [activeGate, device, handleOpenGatePrompt, nearGate, pin]);
  useEffect(() => {
    pin('physik', hud.physicsReady ? null : { text: 'Physik lädt …' });
  }, [hud.physicsReady, pin]);
  const showBest = Boolean(bestRun) && !code;
  const deltaNote = hud.ghostDeltaMs !== null && ghostOn && showBest ? ` · Geist ${formatRunDelta(hud.ghostDeltaMs)} s` : '';
  const timeNote = `Zeit ${hud.runPhase === 'ready' ? 'startet beim Loslaufen' : formatRunTime(hud.finishedMs ?? hud.elapsedMs)}${showBest && bestRun ? ` · Bestzeit ${formatRunTime(bestRun.ms)}` : ''}${deltaNote}${hud.mode ? ` · ${hud.mode}` : ''}`;
  // G3 #1968: Fahnen der Strecke und – im Raum – die Teamsumme (Namen nach Name, nie nach Zeit; keine Rangliste).
  const runTotal = Math.max(1, gipfelRunConfig(course).checkpoints.length);
  const team = useMemo<{ total: ReturnType<typeof teamTotal>; members: TeamMember[] } | null>(() => {
    if (!code || finishes.length === 0) return null;
    const members: TeamMember[] = finishes
      .map((f) => ({ name: finishName(f.by, roomState?.room?.members), timeMs: f.timeMs, stars: f.stars }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return { total: teamTotal(members), members };
  }, [code, finishes, roomState?.room?.members]);
  // Hinweis, wenn das Ziel berührt wurde, aber Fahnen auf dem Weg fehlen (Zeitnahme gilt dann nicht).
  useEffect(() => {
    pin('fahnen', hud.goalBlocked && hud.runPhase !== 'finished' ? { text: 'Im Ziel! Für die Zeit fehlen noch Fahnen auf dem Weg.' } : null);
  }, [hud.goalBlocked, hud.runPhase, pin]);

  // Weltmenü (G1 #1966): Kurse, Kamera, Optionen und Raum aus der früheren Kopfzeile, gleiche Funktionen.
  const shellRef = useRef<HTMLDivElement>(null);
  const vm = useVollbildMaus(shellRef, { fangErlaubt: cameraMode === 'third' });
  const { menuItem: namenItem } = useNamensschilder();
  const bildschirm = immersionMenuItems(vm, 'Blick mit der Maus');
  // In der Brille sieht man keine Fenster (auch das Rätseltor): beim Öffnen endet die Sitzung, vor dem Start schließt alles.
  const vrWindowOpen = menuOpen || mapOpen || activeGate !== null;
  useWorldVrWindowGuard(vrStore, vrWindowOpen);
  const enterVr = () => {
    setMenuOpen(false);
    setMapOpen(false);
    setCameraMode('vrDiorama');
  };

  const grafikMenue = useGrafikMenue();
  const menuSections: WorldMenuSection[] = [
    ...(bildschirm.length > 0 ? [{ id: 'bildschirm', items: bildschirm }] : []),
    {
      id: 'view',
      items: [...grafikMenue, 
        namenItem,
        ...meta.cameras.map((mode) => ({ id: `cam-${mode}`, label: CAMERA_LABELS[mode], pressed: cameraMode === mode, onSelect: () => setCameraMode(mode), attrs: { 'data-camera': mode } })),
        { id: 'vr-brille', label: 'VR-Brille', content: <WorldVrButton store={vrStore} className="gpf-btn" onEnter={enterVr} onError={(m) => push(m, 'warning')} /> },
        // Ohne Teleport: Läufe mit Zeitnahme werden aufgezeichnet und nachgerechnet.
        ...vrLocomotionToggles(vrLoco, setVrLoco, { noTeleport: true }),
      ],
    },
    { id: 'figure', items: [{ id: 'figur', label: 'Figur rund', hint: 'Weiche Kanten statt Klötzchen', checked: quality === 'schoen', onToggle: (on) => setQuality(on ? 'schoen' : 'einfach') }] },
    { id: 'touch', items: [{ id: 'touch', label: 'Touch-Steuerung zeigen', hint: 'Sticks und Knöpfe auch mit Maus', checked: forceTouch, onToggle: setForceTouch }] },
    {
      id: 'room',
      items: !code
        ? [
            ...(onCreateRoom ? [{ id: 'create-room', label: roomBusy ? 'Erstelle...' : 'Online-Tisch', disabled: roomBusy, onSelect: onCreateRoom, attrs: { 'data-action': 'create-room' } }] : []),
            ...(onJoinRoom ? [{ id: 'join-room', label: 'Beitreten', onSelect: onJoinRoom, attrs: { 'data-action': 'join-room' } }] : []),
          ]
        : [
            { id: 'room-code', label: 'Tischcode', value: code },
            {
              id: 'netz',
              label:
                roomState?.status === 'open'
                  ? `${hud.isHost ? 'Host' : 'Mitspieler'} · Spieler: ${(hud.peerCount ?? 0) + 1} · ${netModeLabel(hud.netMode)}`
                  : roomState?.status === 'gone'
                    ? 'Tisch nicht gefunden'
                    : 'Verbinde …',
            },
            ...(onCopyRoom ? [{ id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', onSelect: onCopyRoom, stay: true, attrs: { 'data-action': 'copy-room' } }] : []),
            ...(onLeaveRoom ? [{ id: 'leave-room', label: 'Tisch verlassen', onSelect: onLeaveRoom, attrs: { 'data-action': 'leave-room' } }] : []),
          ],
    },
    { id: 'restart', items: [{ id: 'reset', label: 'Neu starten', hint: 'Zurück an den Start dieses Kurses', onSelect: handleReset, attrs: { 'data-action': 'reset' } }] },
    {
      id: 'world',
      title: 'Kurs und Hilfen',
      items: [
        { id: 'kurskarte', label: 'Kurskarte', hint: 'Alle Kurse mit Sternen, Bestzeit und Medaillen', onSelect: () => setMapOpen(true), attrs: { 'data-action': 'kurskarte' } },
        ...GIPFEL_COURSE_ORDER.map((id) => ({ id: `kurs-${id}`, label: GIPFEL_COURSES[id].name, pressed: courseId === id, disabled: courseLocked && courseId !== id, onSelect: () => selectCourse(id), attrs: { 'data-course-btn': id } })),
        { id: 'raetsel', label: 'Rätseltore', hint: course.riddlesRequired ? 'In diesem Kurs Pflicht' : undefined, checked: riddlesEnabled, disabled: Boolean(course.riddlesRequired), onToggle: setRiddlesEnabled },
        { id: 'tippen', label: 'Rätsel tippen', hint: 'Antwort eingeben statt aus vier wählen', checked: typedRiddles, onToggle: setTypedRiddles, attrs: { 'data-option': 'tippen' } },
        { id: 'geist', label: 'Geist', hint: bestRun ? 'Läuft deine Bestzeit mit' : 'Erst nach einem Lauf mit Zeit', checked: ghostOn, disabled: !bestRun, onToggle: setGhostOn, attrs: { 'data-option': 'geist' } },
        { id: 'bodenkreis', label: 'Bodenkreis', hint: 'Zeigt, wo die Figur landet', checked: groundMarker, onToggle: setGroundMarker, attrs: { 'data-option': 'bodenkreis' } },
      ],
    },
  ];

  return (
    <div ref={shellRef} className="gpf-shell">
      <WorldVrReturn store={vrStore} blocked={vrWindowOpen} onEnter={enterVr} onError={(m) => push(m, 'warning')} />

      <div className="gpf-viewport">
        <GipfelStage
          course={course}
          playerFigure={playerFigure}
          cameraMode={cameraMode}
          quality={quality}
          riddlesEnabled={riddlesEnabled}
          forceTouch={forceTouch}
          resetNonce={resetNonce}
          paused={Boolean(activeGate) || (mapOpen && !connection)}
          bestRun={bestRun}
          ghostOn={ghostOn}
          groundMarker={groundMarker}
          unlockedGateIds={unlockedGates}
          activeSwitchIds={activeSwitches}
          connection={connection}
          roomState={roomState}
          iceServerUrl={iceServerUrl}
          forceFallback={forceFallback}
          onCameraChange={setCameraMode}
          onCycleCamera={handleCycleCamera}
          onReset={handleReset}
          onHudUpdate={setHud}
          onNearGateChange={setNearGate}
          onOpenGatePrompt={handleOpenGatePrompt}
          onUnlockStateChange={handleUnlockStateChange}
          onFinishRun={handleFinishRun}
          {...(onRunStart && !connection ? { onRunStart } : {})}
          onHostCourseSwitch={(id) => {
            if (isGipfelCourseId(id)) selectCourse(id, false);
          }}
          onSound={onSound}
          onSoundLoop={onSoundLoop}
          {...(onGameEvent ? { onGameEvent } : {})}
          reaction={reaction}
          touchPlacement={placement}
          inputSuspended={radialOpen || mapOpen}
          vrStore={vrStore}
          vrLoco={vrLoco}
          xrHud={{
            spec: GIPFEL_HUD,
            mode: 'laufen',
            view: vrLoco.view === 'ego' ? 'ego' : 'diorama',
            forearms: vrLoco.view === 'ego' && vrLoco.arms ? vrForearmsRef : null,
            info: {
              goal: { title: `Ziel: Gipfel ${course.name}`, ...(timeNote ? { note: timeNote } : {}) },
              bars: [{ id: 'sterne', label: 'Sterne', value: hud.score, max: hud.totalStars, tone: 'good' }],
              feed: feed.lines,
            },
            reactions: hasReactions
              ? {
                  tiles: reactionChoices.map((c) => ({ id: c.id, label: c.label, disabled: Boolean(c.locked) })),
                  onPick: (id) => {
                    onReactionPick?.(id);
                    setRadialOpen(false);
                  },
                }
              : null,
            open: radialOpen ? 'radial' : null,
            onOpen: (next) => setRadialOpen(next === 'radial'),
            onAction: onHudAction,
            onFeedback: (kind) => {
              if (kind === 'select') onSound?.('stein-setzen');
            },
          }}
        />

        <HudRoot
          spec={GIPFEL_HUD}
          mode="laufen"
          touch={touchShown}
          onPlaced={setPlacement}
          widgets={{
            menuButton: <WorldMenu title={meta.name} subtitle={course.name} onBack={onBack} sections={menuSections} open={menuOpen} onOpenChange={setMenuOpen} />,
            people: <PeopleBand {...(people ?? { people: [] })} />,
            run: (
              <RunTrack
                phase={hud.runPhase === 'finished' ? 'finished' : hud.runPhase === 'ready' ? 'ready' : 'running'}
                timeMs={hud.runPhase === 'ready' ? null : (hud.finishedMs ?? hud.elapsedMs)}
                label={`Gipfel ${course.name}`}
                progress={{ done: Math.min(hud.runCheckpoints, runTotal), total: runTotal, noun: 'Fahnen' }}
                bestMs={showBest && bestRun ? bestRun.ms : null}
                stars={{ have: hud.score, total: hud.totalStars }}
                deltaMs={ghostOn && showBest ? hud.ghostDeltaMs : null}
                note={hud.mode || null}
              />
            ),
            result: showFinishModal && !mapOpen ? (
              <ResultCard
                title={`Gipfel erreicht: ${course.name}`}
                timeMs={lastFinishMs}
                bestMs={bestRun?.ms ?? null}
                newBest={isNewRecord}
                stars={{ have: hud.score, total: hud.totalStars }}
                note={lastRunValid ? (connection ? null : `Medaillen: ${medals.goal ? 'im Ziel' : ''}${medals.stars ? ', alle Sterne' : ''}${medals.time ? ', Richtzeit' : ` · Richtzeit ${formatRunTime(course.parMs)}`}`) : 'Für eine Bestzeit fehlen noch Fahnen auf dem Weg.'}
                team={team}
                againLabel="Nochmal laufen"
                backLabel="Weiter umschauen"
                extra={[...(courseLocked ? [] : [{ id: 'next', label: 'Nächster Kurs', primary: true, onPress: () => selectCourse(nextCourseId) }]), { id: 'karte', label: 'Kurskarte', onPress: () => setMapOpen(true), screenOnly: true }]}
                onAgain={handleReset}
                onBack={() => setShowFinishModal(false)}
              />
            ) : null,
            feed: <EventFeed lines={feed.lines} />,
            radialButton: hasReactions ? (
              <HudActionButton spec={GIPFEL_HUD} mode="laufen" action={GIPFEL_HUD.actions.find((a) => a.id === 'radial')} pressed={radialOpen} onPress={() => setRadialOpen((open) => !open)} />
            ) : null,
            keyLegend: <KeyLegend entries={legend} />,
          }}
        >
          {radialOpen && hasReactions && (
            <RadialMenu
              title="Reaktionen"
              items={reactionChoices.map((c) => ({ id: c.id, label: c.label, disabled: c.locked, ...(c.note ? { note: c.note } : {}) }))}
              onPick={(id) => {
                onReactionPick?.(id);
                setRadialOpen(false);
              }}
              onClose={() => setRadialOpen(false)}
            />
          )}
        </HudRoot>

        {mapOpen && (
          <Kurskarte
            current={courseId}
            best={courseBest}
            locked={courseLocked}
            onPick={(id) => {
              setMapOpen(false);
              if (id === courseId) handleReset();
              else selectCourse(id);
            }}
            onClose={closeMap}
          />
        )}

        {activeGate && currentRiddle && (
          <div className="gpf-overlay" role="dialog" aria-modal="true" aria-label={activeGate.label}>
            <div className="bub-game-panel gpf-modal">
              <div className="gpf-modal-head">
                <h2 className="gpf-modal-title">{activeGate.label}</h2>
                {!askLevel && currentRiddle.sourceLabel && <span className="gpf-modal-badge">{currentRiddle.sourceLabel}</span>}
              </div>
              {askLevel ? (
                <ClassLevelChooser onPick={() => setChangingLevel(false)} />
              ) : stock.loading ? (
                <p className="gpf-modal-question" role="status">Rätsel werden geladen …</p>
              ) : (
                <>
                <div className="gpf-modal-question">
                  <QuestionBody
                    question={currentRiddle.question}
                    image={currentRiddle.image}
                    compact
                    enlarge={false}
                    typed={typedRiddles && !currentRiddle.choose ? { questionKey: `${currentRiddle.id}:${riddleAttempt}`, tool: currentRiddle.tool, form: currentRiddle.form, hint: currentRiddle.hint, onSubmit: handleTypedRiddle } : null}
                  />
                </div>
                <div className="gpf-riddle-grid" style={typedRiddles && !currentRiddle.choose ? { display: 'none' } : undefined}>
                  {currentRiddle.options.map((opt, idx) => (
                    <button
                      key={`${currentRiddle.id}-${idx}`}
                      type="button"
                      className="bub-game-button gpf-riddle-opt"
                      aria-label={`Antwort ${idx + 1}: ${mathToPlain(opt)}`}
                      onClick={() => handleAnswerRiddle(idx)}
                    >
                      <span>
                        <strong>{idx + 1}.</strong> <MathText text={opt} />
                      </span>
                    </button>
                  ))}
                </div>
                {riddleFeedback && <p className="gpf-feedback">{riddleFeedback}</p>}
                  <RiddleVoice question={currentRiddle.question} options={currentRiddle.options} auto={stock.byClass && stock.level === 0} />
                  {stock.byClass && stock.level !== null && (
                    <button type="button" className="bub-game-button" data-class-change onClick={() => setChangingLevel(true)}>
                      {classLevelName(stock.level)} · ändern
                    </button>
                  )}
                </>
              )}
              <div className="gpf-modal-actions">
                <button
                  type="button"
                  className="bub-game-button"
                  onClick={() => {
                    setActiveGate(null);
                    setRiddleFeedback(null);
                  }}
                >
                  Umweg nehmen
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

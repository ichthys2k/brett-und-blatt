/*
 * Lazy-geladene 3D-Bühne für `#/rumpelpfad[/<code>]`: Hindernisrennen für bis zu 64 Läufer.
 * Aufbau wie die Spielwiese (Eingabe -> `WorldPhysics` im festen 60-Hz-Schritt -> Avatar, `WorldNet` für Mitspieler,
 * Fernfiguren mit Detailstufen), dazu Rundenphasen und Hindernisse als Funktionen der Serverzeit. Treffer durch
 * Drehbalken und Klopfer prüft jeder Läufer bei sich selbst und wendet sie als Stoß an (kein Schaden).
 */
import type { FigureSpec } from '@brett-und-blatt/engine';
import { FIGURE_COLORS, FIGURE_SKIN, figureFromSeed } from '@brett-und-blatt/engine';
import { DEFAULT_VR_LOCOMOTION, vrArmLook, vrMoveWorld, type VrLocomotionSettings } from '@brett-und-blatt/welt3d/light';
import type { XrHudProps } from '@brett-und-blatt/hud/xr';
import { TouchCluster, type HudPlacement } from '@brett-und-blatt/hud';
import { RUMPEL_HUD } from './hud';
import type { ActionDef } from '@brett-und-blatt/hud/light';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import type { RoomMessage } from '@brett-und-blatt/online';
import {
  WorldPhysics,
  type CharacterMotionState,
  type CharacterMoveInput,
  type PushEvent,
  type PushNeighbor,
  type WorldPhysicsOptions,
  type WorldSensorEvent,
} from '@brett-und-blatt/physik3d';
import {
  AvatarRig3D,
  MeshHostTransport,
  ServerClock,
  WORLD_POSE_FLAG_GROUNDED,
  WORLD_POSE_FLAG_SPRINT,
  WORLD_POSE_FLAG_TELEPORT,
  WorldCameraRig,
  WorldInputManager,
  WorldPushGuard,
  WorldTouchControls,
  buildVoxelBoxes,
  decodePushPayload,
  encodePushPayload,
  isPushPayload,
  prefersReducedMotion,
  type AvatarPoseRefState,
  type BuiltVoxelObject,
  type WorldCameraMode,
  type WorldCameraTarget,
  type WorldNetChannelMode,
  type WorldRoomBridge,
  VoiceMarks,
  WorldVrFollow,
  WorldVrWalkScene,
  createWorldVrStore,
  useWorldVrPresenting,
  useWorldVrWalk,
  type VrForearm,
  type WorldVrStore,
  type WorldVrWalkApi,
  type WorldVrWalkState,
} from '@brett-und-blatt/welt3d';
import { MitspielerNamen } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Group,
  InstancedMesh,
  Light,
  Matrix4,
  Mesh,
  MeshToonMaterial,
  SRGBColorSpace,
  Sprite,
  Vector3,
  type Object3D,
} from 'three';
import type { RoomConnection, RoomState } from '../../lib/online';
import { storage } from '../../lib/storage';
import { projectMoveToWorld } from '../spielwiese/playgroundCourse';
import {
  RemoteFigures,
  approachAngle,
  resolveRemoteFigureSpec,
  type RemoteMemberAvatar,
} from '../spielwiese/PlaygroundStage';
import {
  RACE_MS,
  RUMPEL_BLOCKS,
  RUMPEL_BOUNDS,
  RUMPEL_END_X,
  RUMPEL_GOAL_X,
  RUMPEL_HALF_WIDTH,
  RUMPEL_PISTONS,
  RUMPEL_PLATFORMS,
  RUMPEL_RAMPS,
  RUMPEL_SENSORS,
  RUMPEL_SWEEPERS,
  RUMPEL_TILES,
  RUMPEL_MAX_PLAYERS,
  addFinish,
  applyRumpelEvent,
  buildRumpelRampTrimesh,
  buildRumpelStaticColliders,
  createBoard,
  crowdPose,
  goneTileIds,
  isValidRumpelEvent,
  isValidRumpelSnapshot,
  mergeRumpelSnapshot,
  pistonHit,
  pistonZ,
  placeOf,
  roundAt,
  slotIndexFor,
  startSlot,
  sweeperAngle,
  sweeperHit,
  tileState,
  type ObstacleHit,
  type RoundInfo,
  type RoundPhase,
  type RumpelBoard,
  type RumpelEvent,
  type RumpelFinish,
  type RumpelSnapshot,
} from './rumpelCourse';

export interface RumpelHud {
  physicsReady: boolean;
  phase: RoundPhase;
  round: number;
  remainingMs: number;
  raceMs: number;
  /** Platz-Nummer aus der Runde (nur intern, wird nicht angezeigt) und eigene Zeit, sobald im Ziel. */
  place: number | null;
  myMs: number | null;
  /** Alle Zielzeiten dieser Runde (für die Teamsumme; nie als Rangfolge gezeigt) und wie viele schon im Ziel sind. */
  top: RumpelFinish[];
  finished: number;
  /** Läufer insgesamt (ich, Mitspieler, Testgeister). */
  runners: number;
  grounded: boolean;
  mode: string;
  /** Strecke bis zum Ziel in Metern. */
  toGoal: number;
  fps: number;
  drawCalls: number;
  triangles: number;
  lights: number;
  isHost?: boolean;
  peerCount?: number;
  netMode?: WorldNetChannelMode;
}

export interface RumpelStageProps {
  playerFigure: FigureSpec;
  cameraMode: WorldCameraMode;
  quality: Figure3dQuality;
  forceTouch: boolean;
  resetNonce: number;
  /** Einzelspiel: Zählt „Nochmal laufen“ weiter, beginnt die Runde sofort neu (Vorlauf, Gatter, Zeit). */
  restartNonce?: number;
  /** Zahl der Testgeister (0 bis 63), die den Weg ablaufen, um 64 Läufer nachzustellen. */
  ghosts: number;
  connection?: RoomConnection | null;
  roomState?: RoomState | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onCameraChange: (mode: WorldCameraMode) => void;
  onReset: () => void;
  onHudUpdate: (hud: RumpelHud) => void;
  /** Lage der Touch-Steuerung aus der HUD-Aufstellung (G3 #1968). */
  touchPlacement?: HudPlacement | null;
  /** VR-Sitzung (#2063): Renderer-Brücke für den Knopf „In VR betreten“ und das HUD in VR. */
  vrStore?: WorldVrStore;
  xrHud?: RumpelXrHud | null;
  /** Laufen in VR: gemeinsame Einstellungen aller Welten. */
  vrLoco?: VrLocomotionSettings;
}

const XrHudLazy = lazy(() => import('@brett-und-blatt/hud/xr').then((m) => ({ default: m.XrHud })));

export type RumpelXrHud = Omit<XrHudProps, 'marker' | 'onCapture'>;

const RUMPEL_THUMBS = (RUMPEL_HUD.modes[0]!.touchActions ?? []).map((id) => RUMPEL_HUD.actions.find((a) => a.id === id)).filter((a): a is ActionDef => Boolean(a));
const NEUTRAL_INPUT: CharacterMoveInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, sprintHeld: false };
const CAMERA_ORDER: readonly WorldCameraMode[] = ['third', 'side25d', 'topdown', 'first'];
const SELF_ID = 'ich';
const NEIGHBOR_RADIUS = 8;
const TELEPORT_DETECT_METERS = 4;
const TELEPORT_FLAG_SECONDS = 0.5;
/** Mindestabstand (s) zwischen zwei Treffern durch Hindernisse. */
const HIT_COOLDOWN_SECONDS = 0.45;
/** Gemessen: eine volle Fernfigur mit Passtier kostet gut 40 Zeichenaufrufe, deshalb nur die nächsten zwei voll (Rest als gebündelte Kapseln). */
const MAX_FULL_FIGURES = 2;
/** Blickwinkel, bei dem „vorwärts“ die Laufrichtung +X ist (Vorwärts = (−sin, −cos) in der XZ-Ebene). */
const COURSE_LOOK_YAW = -Math.PI / 2;

function modeLabel(s: CharacterMotionState): string {
  if (s.stagger && (s.stagger.staggerMs > 0 || s.stagger.recoverMs > 0)) return s.stagger.staggerMs > 0 ? 'Stolpern' : 'Erholung';
  return '';
}

/** Gemeinsamer Zeitgeber: geschätzte Serverzeit online, sonst die eigene Uhr. */
interface Clock {
  nowMs(): number;
  origin(): number;
}

/* ---- Darstellung ---- */

function TerrainMesh() {
  const built = useMemo<BuiltVoxelObject>(
    () =>
      buildVoxelBoxes(
        'rmp-terrain',
        RUMPEL_BLOCKS.filter((b) => !b.dynamic).map((b) => ({ at: b.center, size: b.size, color: b.color, outline: false })),
        { mode: 'merged', outline: false },
      ),
    [],
  );
  useEffect(() => () => built.dispose(), [built]);
  return <primitive object={built.group} />;
}

function RampMesh({ index }: { index: number }) {
  const ramp = RUMPEL_RAMPS[index]!;
  const geometry = useMemo(() => {
    const data = buildRumpelRampTrimesh(ramp);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(data.vertices, 3));
    geo.setIndex(new BufferAttribute(data.indices, 1));
    geo.computeVertexNormals();
    return geo;
  }, [ramp]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} name={ramp.id}>
      <meshToonMaterial color={ramp.color} />
    </mesh>
  );
}

/** Abstand (m), in dem ein Abschnittsschild zu sehen ist. */
const LABEL_NEAR = 10;
const LABEL_FAR = 46;

/** Abschnittsschild als flaches Schild (Canvas-Textur, ein Draw-Call je Schild). */
function Label({ text, position }: { text: string; position: [number, number, number] }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 112;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(255,250,235,0.94)';
      ctx.fillRect(0, 0, 384, 112);
      ctx.strokeStyle = '#6e4726';
      ctx.lineWidth = 7;
      ctx.strokeRect(4, 4, 376, 104);
      ctx.fillStyle = '#3b2a18';
      ctx.font = 'bold 56px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 192, 58);
    }
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  // Lesbar aus der Ferne, nie groß im Weg: Das Schild wächst mit dem Abstand; ganz nah läge es hinter den Menüknöpfen,
  // ganz fern stapelten sich die Schilder mehrerer Abschnitte, dort bleibt es jeweils weg.
  const ref = useRef<Sprite>(null);
  const at = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    const sprite = ref.current;
    if (!sprite) return;
    const distance = camera.position.distanceTo(sprite.getWorldPosition(at));
    const size = Math.max(0.8, Math.min(3.2, distance / 12));
    sprite.scale.set(3.6 * size, 1.05 * size, 1);
    sprite.visible = distance > LABEL_NEAR && distance < LABEL_FAR;
  });
  return (
    <sprite ref={ref} position={position} scale={[3.6, 1.05, 1]}>
      <spriteMaterial map={texture} depthWrite={false} />
    </sprite>
  );
}

const TILE_MATERIALS = {
  solid: new MeshToonMaterial({ color: '#d9a05b' }),
  warn: new MeshToonMaterial({ color: '#e8503a' }),
};

const TILE_GEOMETRY = new BoxGeometry(RUMPEL_TILES[0]!.size[0], RUMPEL_TILES[0]!.size[1], RUMPEL_TILES[0]!.size[2]);

/** Alle Hindernisse, die sich mit der Zeit bewegen: Drehbalken, Klopfer, Bröckelplatten, Gatter. */
function Obstacles({ clock, gateRef }: { clock: Clock; gateRef: RefObject<Mesh | null> }) {
  const barRefs = useRef<(Group | null)[]>([]);
  const pistonRefs = useRef<(Mesh | null)[]>([]);
  const solidRef = useRef<InstancedMesh | null>(null);
  const warnRef = useRef<InstancedMesh | null>(null);
  const matrix = useMemo(() => new Matrix4(), []);

  useFrame(() => {
    const now = clock.nowMs();
    RUMPEL_SWEEPERS.forEach((sw, i) => {
      const g = barRefs.current[i];
      if (g) g.rotation.y = -sweeperAngle(sw, now);
    });
    RUMPEL_PISTONS.forEach((p, i) => {
      const m = pistonRefs.current[i];
      if (m) m.position.z = pistonZ(p, now);
    });
    // Platten gebündelt: eine Instanzgruppe für feste, eine für warnende (statt je Platte ein Zeichenaufruf).
    let solid = 0;
    let warn = 0;
    for (const t of RUMPEL_TILES) {
      const st = tileState(t, now);
      if (st === 'gone') continue;
      matrix.makeTranslation(t.center[0], t.center[1], t.center[2]);
      if (st === 'warn') warnRef.current?.setMatrixAt(warn++, matrix);
      else solidRef.current?.setMatrixAt(solid++, matrix);
    }
    for (const [mesh, n] of [[solidRef.current, solid], [warnRef.current, warn]] as const) {
      if (!mesh) continue;
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
    const gate = gateRef.current;
    if (gate) gate.visible = roundAt(now, clock.origin()).phase === 'countdown';
  });

  return (
    <>
      {RUMPEL_SWEEPERS.map((sw, i) => (
        <group
          key={sw.id}
          ref={(g) => {
            barRefs.current[i] = g;
          }}
          position={[sw.x, sw.bottom + sw.height / 2, sw.z]}
        >
          <mesh>
            <boxGeometry args={[sw.length, sw.height, sw.thickness]} />
            <meshToonMaterial color={sw.color} />
          </mesh>
        </group>
      ))}
      {RUMPEL_PISTONS.map((p, i) => (
        <mesh
          key={p.id}
          ref={(m) => {
            pistonRefs.current[i] = m;
          }}
          position={[p.x, p.y, p.z0]}
        >
          <boxGeometry args={[p.half[0] * 2, p.half[1] * 2, p.half[2] * 2]} />
          <meshToonMaterial color={p.color} />
        </mesh>
      ))}
      <instancedMesh ref={solidRef} args={[TILE_GEOMETRY, TILE_MATERIALS.solid, RUMPEL_TILES.length]} frustumCulled={false} />
      <instancedMesh ref={warnRef} args={[TILE_GEOMETRY, TILE_MATERIALS.warn, RUMPEL_TILES.length]} frustumCulled={false} />
      {RUMPEL_BLOCKS.filter((b) => b.dynamic).map((b) => (
        <mesh key={b.id} ref={gateRef} position={[b.center[0], b.center[1], b.center[2]]}>
          <boxGeometry args={[b.size[0], b.size[1], b.size[2]]} />
          <meshToonMaterial color={b.color} />
        </mesh>
      ))}
    </>
  );
}

function FinishArch() {
  const z = RUMPEL_HALF_WIDTH - 0.3;
  return (
    <group position={[RUMPEL_GOAL_X, 0, 0]}>
      {[-z, z].map((pz) => (
        <mesh key={pz} position={[0, 2.2, pz]}>
          <boxGeometry args={[0.6, 4.4, 0.6]} />
          <meshToonMaterial color="#d9694a" />
        </mesh>
      ))}
      <mesh position={[0, 4.6, 0]}>
        <boxGeometry args={[0.8, 0.6, z * 2 + 0.6]} />
        <meshToonMaterial color="#f5c23b" />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.2, z * 2]} />
        <meshToonMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

/** Wandelt Plattformen in sichtbare Quader, die `WorldPhysics` fortbewegt. */
function Platforms({ platformRefs }: { platformRefs: RefObject<Map<string, Object3D>> }) {
  return (
    <>
      {RUMPEL_PLATFORMS.map((plat) => (
        <group
          key={plat.id}
          ref={(obj) => {
            if (obj) platformRefs.current.set(plat.id, obj);
            else platformRefs.current.delete(plat.id);
          }}
          position={[plat.start[0], plat.start[1], plat.start[2]]}
        >
          <mesh name={plat.id}>
            <boxGeometry args={[plat.size[0], plat.size[1], plat.size[2]]} />
            <meshToonMaterial color="#c97d3b" />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** Physik mit Platten und Gatter: schaltet deren Collider nach der Serverzeit um (nur dieses kleine Teil rendert neu). */
function RumpelPhysics({
  clock,
  options,
  physicsKey,
  inputRef,
  stateRef,
  viewRef,
  platformRefs,
  onSensorEvent,
  neighborsRef,
  incomingPushRef,
  onPush,
  platformClockRef,
  teleportRef,
}: {
  clock: Clock;
  options: WorldPhysicsOptions;
  physicsKey: string;
  inputRef: RefObject<CharacterMoveInput>;
  stateRef: RefObject<CharacterMotionState | null>;
  viewRef: RefObject<[number, number, number] | null>;
  platformRefs: RefObject<Map<string, Object3D>>;
  onSensorEvent: (ev: WorldSensorEvent) => void;
  neighborsRef: RefObject<readonly PushNeighbor[] | null>;
  incomingPushRef: RefObject<PushEvent[] | null>;
  onPush: (push: PushEvent) => void;
  platformClockRef: RefObject<(() => number | undefined) | null>;
  teleportRef: RefObject<[number, number, number] | null>;
}) {
  const [disabled, setDisabled] = useState<readonly string[]>([]);
  const sigRef = useRef('');
  useFrame(() => {
    const now = clock.nowMs();
    const ids = goneTileIds(now);
    if (roundAt(now, clock.origin()).phase !== 'countdown') ids.push('gate-start');
    const sig = ids.join('|');
    if (sig !== sigRef.current) {
      sigRef.current = sig;
      setDisabled(ids);
    }
  });
  return (
    <WorldPhysics
      key={physicsKey}
      options={options}
      inputRef={inputRef}
      stateRef={stateRef}
      viewRef={viewRef}
      platformRefs={platformRefs}
      onSensorEvent={onSensorEvent}
      neighborsRef={neighborsRef}
      incomingPushRef={incomingPushRef}
      onPush={onPush}
      platformClockRef={platformClockRef}
      teleportRef={teleportRef}
      disabledColliderIds={disabled}
    />
  );
}

/* ---- Steuerung, Netz, Runde ---- */

interface ControllerProps {
  manager: WorldInputManager;
  cameraMode: WorldCameraMode;
  clock: Clock;
  ghosts: number;
  inputRef: RefObject<CharacterMoveInput>;
  physicsStateRef: RefObject<CharacterMotionState | null>;
  viewPosRef: RefObject<[number, number, number] | null>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  playerClipRef: RefObject<string>;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  boardRef: RefObject<RumpelBoard>;
  finishedMsRef: RefObject<number | null>;
  transportRef: RefObject<MeshHostTransport<RumpelEvent, RumpelSnapshot> | null>;
  getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  neighborsRef: RefObject<readonly PushNeighbor[] | null>;
  incomingPushRef: RefObject<PushEvent[] | null>;
  teleportRef: RefObject<[number, number, number] | null>;
  runnersRef: RefObject<number>;
  onRound: (round: number) => void;
  onHudUpdate: (hud: RumpelHud) => void;
  /** Laufen in VR (#2063). */
  vrEgo: boolean;
  vrLoco: VrLocomotionSettings;
  vrWalk: WorldVrWalkApi;
  walkRef: RefObject<WorldVrWalkState>;
  comfortVignetteRef: RefObject<number | null>;
}

function RumpelController({
  manager,
  cameraMode,
  clock,
  ghosts,
  inputRef,
  physicsStateRef,
  viewPosRef,
  playerPoseRef,
  playerClipRef,
  cameraTargetRef,
  boardRef,
  finishedMsRef,
  transportRef,
  getRemotePoseRef,
  neighborsRef,
  incomingPushRef,
  teleportRef,
  runnersRef,
  onRound,
  onHudUpdate,
  vrEgo,
  vrLoco,
  vrWalk,
  walkRef,
  comfortVignetteRef,
}: ControllerProps) {
  const { gl, scene } = useThree();
  const prevPhysicsRef = useRef<CharacterMotionState | null>(null);
  const latchedJumpRef = useRef(false);
  const latchedActionRef = useRef(false);
  const timeRef = useRef(0);
  const fpsAccRef = useRef({ frames: 0, sec: 0, fps: 60 });
  const lightCountRef = useRef(3);
  const hudTimerRef = useRef(0);
  const lastPoseSentRef = useRef(-1);
  const lastFlagsRef = useRef(-1);
  const lastFramePosRef = useRef<[number, number, number]>([0, 0, 0]);
  const teleportUntilRef = useRef(-1);
  const hitCooldownRef = useRef(0);
  const hitSeqRef = useRef(0);
  const lastRoundRef = useRef<number | null>(null);
  const clipSentRef = useRef('');

  useEffect(() => {
    let lights = 0;
    scene.traverse((obj) => {
      if (obj instanceof Light) lights += 1;
    });
    lightCountRef.current = lights;
  }, [scene]);

  // Das Rennen zählt Zeiten: kein Teleport, nur Gleiten (die Strecke ließe sich sonst überspringen).
  useEffect(() => {
    manager.setConfig({ xrMoveMode: 'smooth', xrTurnMode: vrLoco.turn });
  }, [manager, vrLoco.turn]);

  useFrame((_, rawDt, xrFrame) => {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 1 / 60;
    timeRef.current += dt;
    const nowMs = clock.nowMs();
    const info: RoundInfo = roundAt(nowMs, clock.origin());
    if (lastRoundRef.current !== info.round) {
      lastRoundRef.current = info.round;
      boardRef.current = createBoard(info.round);
      finishedMsRef.current = null;
      onRound(info.round);
    }

    // 1. Eingabe
    const latest = physicsStateRef.current;
    if (latest !== prevPhysicsRef.current) {
      prevPhysicsRef.current = latest;
      latchedJumpRef.current = false;
      latchedActionRef.current = false;
    }
    const xrSession = gl.xr.isPresenting ? gl.xr.getSession() : null;
    const sample = manager.sample(dt, xrSession as never);
    // Ich-Ansicht in VR (#2063): „vorwärts“ ist die Blickrichtung des Kopfes; der Rig folgt der Figur nach dem Physikschritt.
    const walk = vrWalk.begin({
      active: vrEgo,
      session: xrSession !== null,
      xrFrame: xrFrame as XRFrame | undefined,
      settings: { move: 'smooth', turn: vrLoco.turn, vignette: vrLoco.vignette },
      dt,
      sample: { lookYaw: sample.input.lookYaw, lookDeltaX: sample.input.lookDelta[0], comfortVignette: sample.comfortVignette, teleportAiming: false },
      feet: physicsStateRef.current?.pos ?? [0, 0, 0],
      canTeleport: false,
      reducedMotion: prefersReducedMotion(),
    });
    comfortVignetteRef.current = walk.comfort ?? 0;
    walkRef.current = { want: vrEgo, rigYaw: walk.rigYaw };
    if (sample.input.jumpPressed) latchedJumpRef.current = true;
    if (sample.input.actionPressed) latchedActionRef.current = true;
    const move = walk.inEgo ? vrMoveWorld(sample.input.move, walk.viewYaw) : projectMoveToWorld(sample.input.move, cameraMode, sample.input.lookYaw);
    inputRef.current = {
      moveX: move.x,
      moveZ: move.z,
      jumpHeld: sample.input.jumpHeld,
      jumpPressed: latchedJumpRef.current,
      sprintHeld: sample.input.sprintHeld,
      crouchHeld: sample.input.crouchHeld === true,
      actionPressed: latchedActionRef.current,
    };

    // 2. Physikstand -> Pose
    const phys = physicsStateRef.current;
    const pose = playerPoseRef.current;
    if (phys) {
      const feet = viewPosRef.current ?? phys.pos;
      pose.pos = [feet[0], feet[1], feet[2]];
      pose.vel = [phys.vel[0], phys.vel[1], phys.vel[2]];
      pose.grounded = phys.grounded;
      const speedXZ = Math.hypot(phys.vel[0], phys.vel[2]);
      if (walk.inEgo) pose.yaw = walk.viewYaw + Math.PI;
      else if (cameraMode === 'first') pose.yaw = sample.input.lookYaw + Math.PI;
      else if (speedXZ > 0.2) pose.yaw = approachAngle(pose.yaw, Math.atan2(phys.vel[0], phys.vel[2]), dt * 12);
    }
    cameraTargetRef.current = {
      pos: pose.pos,
      vel: pose.vel,
      yaw: sample.input.lookYaw,
      pitch: Math.max(-1.05, Math.min(0.85, sample.lookPitch)),
    };

    // 3. Treffer durch Drehbalken und Klopfer (nur bei sich selbst; wirkt als Stoß, kein Schaden)
    hitCooldownRef.current = Math.max(0, hitCooldownRef.current - dt);
    if (phys && hitCooldownRef.current <= 0 && !phys.stagger?.staggerMs && !phys.stagger?.recoverMs) {
      let hit: ObstacleHit | null = null;
      for (const sw of RUMPEL_SWEEPERS) {
        if (Math.abs(phys.pos[0] - sw.x) > sw.length / 2 + 1) continue;
        hit = sweeperHit(sw, nowMs, phys.pos);
        if (hit) break;
      }
      if (!hit) {
        for (const p of RUMPEL_PISTONS) {
          if (Math.abs(phys.pos[0] - p.x) > p.half[0] + 1) continue;
          hit = pistonHit(p, nowMs, phys.pos);
          if (hit) break;
        }
      }
      const queue = incomingPushRef.current;
      if (hit && queue && queue.length < 4) {
        hitSeqRef.current += 1;
        queue.push({ fromId: hit.by, toId: transportRef.current?.localMemberId ?? SELF_ID, dir: hit.dir, strength: hit.strength, seq: hitSeqRef.current });
        hitCooldownRef.current = HIT_COOLDOWN_SECONDS;
      }
    }

    // Sprung der eigenen Figur (Startplatz, Rücksprung) markieren: Raum und Empfänger prüfen dafür kein Höchsttempo.
    if (phys) {
      const last = lastFramePosRef.current;
      if (Math.hypot(pose.pos[0] - last[0], pose.pos[1] - last[1], pose.pos[2] - last[2]) > TELEPORT_DETECT_METERS) {
        teleportUntilRef.current = timeRef.current + TELEPORT_FLAG_SECONDS;
      }
      last[0] = pose.pos[0];
      last[1] = pose.pos[1];
      last[2] = pose.pos[2];
    }

    // 4. Netz: eigene Pose senden, Mitspieler lesen
    const transport = transportRef.current;
    let remoteCount = 0;
    if (transport) {
      const clipNow = playerClipRef.current || 'stehen';
      let flags = pose.grounded ? WORLD_POSE_FLAG_GROUNDED : 0;
      if (sample.input.sprintHeld) flags |= WORLD_POSE_FLAG_SPRINT;
      if (timeRef.current < teleportUntilRef.current) flags |= WORLD_POSE_FLAG_TELEPORT;
      const moving = Math.hypot(pose.vel[0], pose.vel[1], pose.vel[2]) > 0.05;
      const changed = clipNow !== clipSentRef.current || flags !== lastFlagsRef.current;
      const heartbeatDue = timeRef.current - lastPoseSentRef.current >= 0.25;
      if (phys && (moving || changed || heartbeatDue)) {
        lastPoseSentRef.current = timeRef.current;
        clipSentRef.current = clipNow;
        lastFlagsRef.current = flags;
        transport.sendPose({ seat: 0, pos: pose.pos, vel: pose.vel, yaw: pose.yaw, clip: clipNow, flags, seq: 0 });
      }
      const sampled = transport.sampleRemotePoses(Date.now());
      const neighbors: PushNeighbor[] = [];
      for (const [id, remote] of sampled) {
        remoteCount += 1;
        getRemotePoseRef(id).current = {
          pos: remote.pos,
          vel: remote.vel,
          yaw: remote.yaw,
          grounded: remote.grounded,
          action: remote.action,
          clip: remote.clip,
        };
        if (Math.hypot(remote.pos[0] - pose.pos[0], remote.pos[2] - pose.pos[2]) <= NEIGHBOR_RADIUS) {
          neighbors.push({ id, pos: [remote.pos[0], remote.pos[1], remote.pos[2]], vel: [remote.vel[0], remote.vel[1], remote.vel[2]] });
        }
      }
      neighborsRef.current = neighbors;
    }

    // 5. Testgeister laufen den Weg ab (Nachbau von bis zu 63 weiteren Läufern)
    for (let i = 0; i < ghosts; i += 1) {
      const gp = crowdPose(i, info.phase === 'race' ? info.raceMs : info.phase === 'results' ? RACE_MS : 0);
      const ref = getRemotePoseRef(`geist-${i}`);
      ref.current = { pos: gp.pos, vel: gp.vel, yaw: gp.yaw, grounded: gp.grounded, action: null, clip: gp.vel[0] > 0.1 ? 'laufen' : 'stehen' };
    }
    runnersRef.current = 1 + remoteCount + ghosts;

    // 6. Leistungsdaten
    fpsAccRef.current.frames += 1;
    fpsAccRef.current.sec += rawDt;
    if (fpsAccRef.current.sec >= 0.4) {
      fpsAccRef.current.fps = Math.round(fpsAccRef.current.frames / fpsAccRef.current.sec);
      fpsAccRef.current.frames = 0;
      fpsAccRef.current.sec = 0;
    }

    hudTimerRef.current += rawDt;
    if (hudTimerRef.current >= 0.2) {
      hudTimerRef.current = 0;
      const board = boardRef.current;
      const myId = transport?.localMemberId ?? SELF_ID;
      onHudUpdate({
        physicsReady: Boolean(phys),
        phase: info.phase,
        round: info.round,
        remainingMs: info.remainingMs,
        raceMs: info.raceMs,
        place: placeOf(board, myId),
        myMs: finishedMsRef.current,
        top: board.finishes.slice(0, RUMPEL_MAX_PLAYERS),
        finished: board.finishes.length,
        runners: runnersRef.current,
        grounded: pose.grounded,
        mode: phys ? modeLabel(phys) : '',
        toGoal: Math.max(0, Math.round(RUMPEL_GOAL_X - pose.pos[0])),
        fps: fpsAccRef.current.fps,
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        lights: lightCountRef.current,
        ...(transport ? { isHost: transport.isHost, peerCount: transport.peers.length, netMode: transport.getPrimaryMode() } : {}),
      });
    }
    // Nach der Physik (-2), vor Figur und Kamera (0): sonst zeigen diese den Stand des vorigen Bildes.
  }, -1);

  return null;
}

/* ---- Bühne ---- */

export function RumpelStage({
  playerFigure,
  cameraMode,
  quality,
  forceTouch,
  resetNonce,
  restartNonce = 0,
  ghosts,
  connection = null,
  roomState = null,
  iceServerUrl = null,
  forceFallback = false,
  onCameraChange,
  onReset,
  onHudUpdate,
  touchPlacement = null,
  vrStore,
  xrHud = null,
  vrLoco = DEFAULT_VR_LOCOMOTION,
}: RumpelStageProps) {
  const ownVrStore = useMemo(() => createWorldVrStore(), []);
  const vr = vrStore ?? ownVrStore;
  const vrPresenting = useWorldVrPresenting(vr);
  // Laufen in VR (#2063): in der Sitzung als Läufer über die Strecke (Ich-Ansicht), sonst das Tischmodell.
  const vrEgo = vrLoco.view === 'ego';
  const vrWalk = useWorldVrWalk(vr);
  const vrWalkRef = useRef<WorldVrWalkState>({ want: false, rigYaw: 0 });
  const comfortVignetteRef = useRef<number | null>(0);
  const viewMode: WorldCameraMode = vrPresenting ? (vrEgo ? 'first' : 'vrDiorama') : cameraMode;
  const stageHostRef = useRef<HTMLDivElement>(null);
  const dioramaGroupRef = useRef<Group>(null);
  const terrainGroupRef = useRef<Group>(null);
  const gateRef = useRef<Mesh | null>(null);
  const obstaclesRef = useRef<readonly Object3D[] | null>(null);

  const inputRef = useRef<CharacterMoveInput>({ ...NEUTRAL_INPUT });
  const physicsStateRef = useRef<CharacterMotionState | null>(null);
  // Lage fürs Bild (zwischen den festen Physikschritten gemittelt).
  const viewPosRef = useRef<[number, number, number] | null>(null);
  const you = roomState?.you ?? null;
  const online = Boolean(connection && you);

  const [round, setRound] = useState(0);
  const slotRef = useRef(3);
  const spawn = useMemo(() => startSlot(slotRef.current), [round, you, resetNonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const playerPoseRef = useRef<AvatarPoseRefState>({ pos: [...startSlot(3)], vel: [0, 0, 0], yaw: Math.PI / 2, grounded: false, action: null });
  const playerClipRef = useRef('stehen');
  const cameraTargetRef = useRef<WorldCameraTarget>({ pos: [...startSlot(3)], vel: [0, 0, 0], yaw: 0, pitch: 0 });
  const platformRefs = useRef(new Map<string, Object3D>());
  const boardRef = useRef<RumpelBoard>(createBoard(0));
  const finishedMsRef = useRef<number | null>(null);
  const snapshotRevRef = useRef(1);
  const runnersRef = useRef(1);

  const transportRef = useRef<MeshHostTransport<RumpelEvent, RumpelSnapshot> | null>(null);
  const neighborsRef = useRef<readonly PushNeighbor[] | null>(null);
  const incomingPushRef = useRef<PushEvent[] | null>([]);
  const teleportRef = useRef<[number, number, number] | null>(null);
  const serverClockRef = useRef(new ServerClock());
  const soloOriginRef = useRef(Date.now());
  const onlineRef = useRef(online);
  onlineRef.current = online;

  const clock = useMemo<Clock>(
    () => ({
      nowMs: () => {
        const c = serverClockRef.current;
        return onlineRef.current && c.synced ? c.serverTimeMs(Date.now()) : Date.now();
      },
      origin: () => (onlineRef.current ? 0 : soloOriginRef.current),
    }),
    [],
  );
  const platformClockRef = useRef<(() => number | undefined) | null>(() => clock.nowMs() / 1000);

  const remotePoseRefs = useRef(new Map<string, RefObject<AvatarPoseRefState>>());
  const [remoteMembers, setRemoteMembers] = useState<readonly RemoteMemberAvatar[]>([]);
  const lastRemoteSigRef = useRef('');
  const latestRoomRef = useRef<RoomMessage | null>(null);
  latestRoomRef.current = roomState?.room ?? null;

  const getRemotePoseRef = useCallback((id: string): RefObject<AvatarPoseRefState> => {
    let ref = remotePoseRefs.current.get(id);
    if (!ref) {
      ref = { current: { pos: [...startSlot(0)], vel: [0, 0, 0], yaw: Math.PI / 2, grounded: true, action: null, clip: 'stehen' } };
      remotePoseRefs.current.set(id, ref);
    }
    return ref;
  }, []);

  const ghostMembers = useMemo<RemoteMemberAvatar[]>(
    () =>
      Array.from({ length: Math.max(0, Math.min(ghosts, RUMPEL_MAX_PLAYERS - 1)) }, (_, i) => ({
        id: `geist-${i}`,
        name: `Geist ${i + 1}`,
        spec: figureFromSeed(`geist-${i}`),
      })),
    [ghosts],
  );

  const syncRemoteAvatars = useCallback((room: RoomMessage | null, me: string | null) => {
    if (!room || !me) {
      if (lastRemoteSigRef.current !== '') {
        lastRemoteSigRef.current = '';
        setRemoteMembers([]);
      }
      return;
    }
    const nowMs = Date.now();
    const peers = room.members.filter(
      (m) => m.id !== me && m.connected && Boolean(m.world) && !(typeof m.hiddenUntil === 'number' && m.hiddenUntil > nowMs),
    );
    slotRef.current = slotIndexFor(
      room.members.filter((m) => m.connected && Boolean(m.world)).map((m) => m.id),
      me,
    );
    const sig = peers.map((m) => `${m.id}:${m.name}:${m.figure ?? ''}`).join('|');
    if (sig === lastRemoteSigRef.current) return;
    lastRemoteSigRef.current = sig;
    const active = new Set(peers.map((m) => m.id));
    for (const key of [...remotePoseRefs.current.keys()]) {
      if (!active.has(key) && !key.startsWith('geist-')) remotePoseRefs.current.delete(key);
    }
    setRemoteMembers(peers.map((m) => ({ id: m.id, name: m.name, spec: resolveRemoteFigureSpec(m.figure, m.name, m.id) })));
  }, []);

  // WorldNet-Transport aufsetzen, sobald eine offene Raumverbindung besteht.
  useEffect(() => {
    if (!connection || !you) {
      transportRef.current = null;
      lastRemoteSigRef.current = '';
      setRemoteMembers([]);
      return;
    }
    let cancelled = false;
    let cleanup: (() => void) | null = null;

    const startTimer = window.setTimeout(() => {
      if (cancelled) return;
      const bridge: WorldRoomBridge = {
        send: (msg) => connection.send(msg),
        onRtc: (handler) => connection.onRtc((m) => handler({ from: m.from, signal: m.signal })),
        onWorldPose: (handler) => connection.onWorldPose((m) => handler({ from: m.from, packet: m.packet })),
        onWorldEvent: (handler) => connection.onWorldEvent((m) => handler({ from: m.from, payload: m.payload })),
      };
      const transport = new MeshHostTransport<RumpelEvent, RumpelSnapshot>({
        bridge,
        localMemberId: you,
        serverUrl: iceServerUrl,
        iceProof: iceServerUrl ? { room: connection.code, token: storage.deviceToken() } : undefined,
        forceFallback: Boolean(forceFallback) || latestRoomRef.current?.world === true,
        plausibility: { bounds: RUMPEL_BOUNDS },
        pushGuard: new WorldPushGuard(),
        localPositionProvider: () => playerPoseRef.current.pos,
        eventFilter: (_from, event) => isPushPayload(event) || isValidRumpelEvent(event),
        snapshotProvider: () => ({ round: boardRef.current.round, finishes: boardRef.current.finishes, rev: snapshotRevRef.current }),
      });
      transportRef.current = transport;

      const offEvent = transport.onEvent((from, event) => {
        if (isPushPayload(event)) {
          const push = decodePushPayload(event);
          if (push && push.toId === transport.localMemberId) {
            const queue = incomingPushRef.current;
            if (queue && queue.length < 8) queue.push({ fromId: from, toId: push.toId, dir: push.dir, strength: push.strength, seq: push.seq });
          }
          return;
        }
        if (!isValidRumpelEvent(event)) return;
        if (applyRumpelEvent(boardRef.current, event)) snapshotRevRef.current += 1;
      });
      const offSnapshot = transport.onSnapshot((_from, snapshot) => {
        if (!isValidRumpelSnapshot(snapshot)) return;
        if (mergeRumpelSnapshot(boardRef.current, snapshot)) snapshotRevRef.current += 1;
        snapshotRevRef.current = Math.max(snapshotRevRef.current, snapshot.rev);
      });
      const offCorrection = transport.onCorrection((restore) => {
        teleportRef.current = [restore[0], restore[1], restore[2]];
      });

      // Uhr-Abgleich: Hindernisse und Runden laufen auf der Serverzeit.
      const sc = serverClockRef.current;
      sc.reset();
      const pingsSent: number[] = [];
      const offPong = connection.onPong((serverNow) => {
        const sentAt = pingsSent.shift();
        if (sentAt !== undefined) sc.addSample(sentAt, serverNow, Date.now());
      });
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
        if (pingCount === 8) {
          window.clearInterval(pingTimer);
          slowTimer = window.setInterval(ping, 5000);
        }
      }, 600);

      let lastSynced: RoomMessage | null = null;
      const syncNow = (room: RoomMessage | null) => {
        if (!room || room === lastSynced) return;
        lastSynced = room;
        transport.syncRoom(room);
      };
      const initialRoom = connection.getState().room ?? latestRoomRef.current;
      syncNow(initialRoom);
      if (initialRoom) syncRemoteAvatars(initialRoom, you);
      const offConn = connection.subscribe(() => syncNow(connection.getState().room));

      cleanup = () => {
        window.clearInterval(pingTimer);
        window.clearInterval(slowTimer);
        offPong();
        offCorrection();
        offConn();
        offEvent();
        offSnapshot();
        transport.dispose();
        transportRef.current = null;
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
  }, [connection, you, iceServerUrl, forceFallback, syncRemoteAvatars]);

  useEffect(() => {
    const room = roomState?.room ?? null;
    if (!room || !you) return;
    syncRemoteAvatars(room, you);
  }, [roomState?.room, you, syncRemoteAvatars]);

  const manager = useMemo(() => {
    const m = new WorldInputManager({ padLayout: { hud: true, dpad: 'move' }, reducedMotion: prefersReducedMotion(), onResetView: () => onReset() });
    m.setLookAngles(COURSE_LOOK_YAW, 0);
    return m;
  }, [onReset]);

  const pressThumb = useCallback(
    (action: ActionDef, down: boolean) => {
      if (action.worldInput) manager.setTouchButton(action.worldInput, down);
    },
    [manager],
  );

  const physicsOptions = useMemo<WorldPhysicsOptions>(
    () => ({
      spawn: [spawn[0], spawn[1], spawn[2]],
      colliders: buildRumpelStaticColliders(),
      platforms: RUMPEL_PLATFORMS,
      sensors: RUMPEL_SENSORS,
      ...(you ? { selfId: you } : {}),
    }),
    [spawn, you],
  );

  const handleOwnPush = useCallback((push: PushEvent) => {
    transportRef.current?.sendEventTo(push.toId, encodePushPayload(push) as unknown as RumpelEvent);
  }, []);

  const handleRound = useCallback((next: number) => {
    // Neue Runde: alle zurück an den Start (Physik wird mit neuem Schlüssel neu aufgebaut).
    physicsStateRef.current = null;
    playerPoseRef.current = { pos: [...startSlot(slotRef.current)], vel: [0, 0, 0], yaw: Math.PI / 2, grounded: false, action: null };
    manager.setLookAngles(COURSE_LOOK_YAW, 0);
    setRound(next);
  }, [manager]);

  // Eingabemanager und Kurztasten (V Kamera, R zurück zum Start)
  useEffect(() => {
    const el = stageHostRef.current;
    if (!el) return;
    const detach = manager.attach(el);
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.code === 'KeyV') {
        const idx = CAMERA_ORDER.indexOf(cameraMode);
        onCameraChange(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]!);
      } else if (ev.code === 'KeyR') onReset();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      detach();
    };
  }, [manager, cameraMode, onCameraChange, onReset]);

  useEffect(() => {
    if (terrainGroupRef.current) obstaclesRef.current = [terrainGroupRef.current];
  }, []);

  useEffect(() => {
    if (resetNonce === 0) return;
    physicsStateRef.current = null;
    playerPoseRef.current = { pos: [...startSlot(slotRef.current)], vel: [0, 0, 0], yaw: Math.PI / 2, grounded: false, action: null };
    manager.setLookAngles(COURSE_LOOK_YAW, 0);
  }, [resetNonce, manager]);

  useEffect(() => {
    if (restartNonce === 0 || onlineRef.current) return;
    soloOriginRef.current = Date.now();
    finishedMsRef.current = null;
    boardRef.current = createBoard(0);
  }, [restartNonce]);

  const handleSensorEvent = useCallback(
    (ev: WorldSensorEvent) => {
      if (ev.kind !== 'goal' || finishedMsRef.current !== null) return;
      const info = roundAt(clock.nowMs(), clock.origin());
      if (info.phase !== 'race') return;
      const transport = transportRef.current;
      const by = transport?.localMemberId ?? SELF_ID;
      finishedMsRef.current = info.raceMs;
      if (addFinish(boardRef.current, { by, ms: info.raceMs })) snapshotRevRef.current += 1;
      transport?.sendEvent({ type: 'round-report', report: { by, ms: Math.round(info.raceMs), points: 0, round: info.round, stage: 'lauf' } });
    },
    [clock],
  );

  const allRemote = useMemo(() => [...remoteMembers, ...ghostMembers], [remoteMembers, ghostMembers]);

  return (
    <div ref={stageHostRef} className="rmp-stage" tabIndex={0} aria-label="3D-Rumpelpfad">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 3.2, 6.2], fov: 55, near: 0.1, far: 220 }}
        gl={{ antialias: quality === 'schoen', powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#cfe6f5']} />
        <fog attach="fog" args={['#cfe6f5', 48, 130]} />

        <ambientLight intensity={0.65} />
        <hemisphereLight args={['#fff7e4', '#6d7a55', 0.65]} />
        <directionalLight position={[12, 18, 10]} intensity={1.05} />

        <RumpelController
          manager={manager}
          cameraMode={viewMode}
          clock={clock}
          ghosts={ghostMembers.length}
          inputRef={inputRef}
          physicsStateRef={physicsStateRef}
          viewPosRef={viewPosRef}
          playerPoseRef={playerPoseRef}
          playerClipRef={playerClipRef}
          cameraTargetRef={cameraTargetRef}
          boardRef={boardRef}
          finishedMsRef={finishedMsRef}
          transportRef={transportRef}
          getRemotePoseRef={getRemotePoseRef}
          neighborsRef={neighborsRef}
          incomingPushRef={incomingPushRef}
          teleportRef={teleportRef}
          runnersRef={runnersRef}
          onRound={handleRound}
          onHudUpdate={onHudUpdate}
          vrEgo={vrEgo}
          vrLoco={vrLoco}
          vrWalk={vrWalk}
          walkRef={vrWalkRef}
          comfortVignetteRef={comfortVignetteRef}
        />

        <RumpelPhysics
          clock={clock}
          options={physicsOptions}
          physicsKey={`${round}:${resetNonce}`}
          inputRef={inputRef}
          stateRef={physicsStateRef}
          viewRef={viewPosRef}
          platformRefs={platformRefs}
          onSensorEvent={handleSensorEvent}
          neighborsRef={neighborsRef}
          incomingPushRef={incomingPushRef}
          onPush={handleOwnPush}
          platformClockRef={platformClockRef}
          teleportRef={teleportRef}
        />
        <WorldVrFollow api={vrWalk} walkRef={vrWalkRef} stateRef={physicsStateRef} />

        <WorldCameraRig
          mode={viewMode}
          comfortVignetteRef={comfortVignetteRef}
          targetRef={cameraTargetRef}
          obstaclesRef={obstaclesRef}
          dioramaGroupRef={dioramaGroupRef}
          dioramaBounds={{ center: [RUMPEL_END_X / 2, 1.2, 0], span: RUMPEL_END_X, tableCenter: [0, 0.85, 0], tableWidth: 2.2 }}
          config={{ dioramaCenter: [RUMPEL_END_X / 2, 1.2, 0], dioramaDistance: RUMPEL_END_X * 0.7 }}
        />

        <group ref={dioramaGroupRef}>
          <group ref={terrainGroupRef} name="rmp-terrain">
            <TerrainMesh />
            {RUMPEL_RAMPS.map((_, i) => (
              <RampMesh key={i} index={i} />
            ))}
          </group>
          <Obstacles clock={clock} gateRef={gateRef} />
          <Platforms platformRefs={platformRefs} />
          <FinishArch />
          {RUMPEL_BLOCKS.filter((b) => b.label).map((b) => (
            <Label
              key={b.id}
              text={b.label!}
              position={b.labelAt ? [b.labelAt[0], b.labelAt[1], b.labelAt[2]] : [b.center[0] - b.size[0] / 2 + 3, b.center[1] + b.size[1] / 2 + 3.2, -RUMPEL_HALF_WIDTH / 2]}
            />
          ))}
          {/* Tiefe: eine weite Fläche weit unten, damit die Leere nicht leer wirkt */}
          <mesh position={[RUMPEL_END_X / 2, -9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[RUMPEL_END_X + 120, 160]} />
            <meshToonMaterial color="#8fb8d8" />
          </mesh>

          <AvatarRig3D spec={playerFigure} poseRef={playerPoseRef} clipRef={playerClipRef} hidePerson={viewMode === 'first'} quality={quality} showPet outline={false} />
          <RemoteFigures members={allRemote} getRemotePoseRef={getRemotePoseRef} playerPoseRef={playerPoseRef} quality="einfach" maxFull={MAX_FULL_FIGURES} instanced hidePets />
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
                  forearmsRef: xrHud.forearms as { current: { left?: VrForearm | null; right?: VrForearm | null } },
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
        showLookStick={cameraMode === 'third' || cameraMode === 'first'}
        actions={[
          { id: 'jump', label: 'Sprung' },
          { id: 'action', label: 'Hecht' },
        ]}
        {...(forceTouch ? { forceShow: true } : {})}
        {...(touchPlacement
          ? {
              // Zonen aus der HUD-Aufstellung (G3 #1968); Blick-Stick nur in der Verfolger-Kamera, sonst wischen.
              zones: {
                ...(touchPlacement.rects.touchMove ? { move: touchPlacement.rects.touchMove } : {}),
                ...(touchPlacement.rects.touchLook && cameraMode === 'third' ? { look: touchPlacement.rects.touchLook } : {}),
                ...(touchPlacement.rects.touchActions ? { actions: touchPlacement.rects.touchActions } : {}),
              },
              mirrored: touchPlacement.mirrored,
              swipeLook: cameraMode === 'first' || (cameraMode === 'third' && !touchPlacement.rects.touchLook),
              cluster: <TouchCluster actions={RUMPEL_THUMBS} onPress={pressThumb} mirrored={touchPlacement.mirrored} factor={touchPlacement.factor} />,
            }
          : {})}
      />
    </div>
  );
}

/*
 * Lazy-geladene 3D-Bühne für `#/spielwiese[/<code>]` (#1611, W3 #1615, W4 #1616).
 * Kombiniert WorldInputManager, WorldTouchControls, WorldCameraRig (5 Modi),
 * WorldPhysics (Rapier CharacterController), BoxBuilder-Voxel, AvatarRig3D und `WorldNet` (`MeshHostTransport`).
 */
import { DEFAULT_FIGURE, FIGURE_COLORS, FIGURE_SKIN, figureFromSeed, parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import type { RoomMessage } from '@brett-und-blatt/online';
import {
  WorldPhysics,
  type CharacterMotionState,
  type PushEvent,
  type PushNeighbor,
  type CharacterMoveInput,
  type WorldPhysicsOptions,
  type WorldSensorEvent,
} from '@brett-und-blatt/physik3d';
import {
  AvatarRig3D,
  MeshHostTransport,
  WORLD_POSE_FLAG_CHEER,
  WORLD_POSE_FLAG_GROUNDED,
  WORLD_POSE_FLAG_PET,
  WORLD_POSE_FLAG_SPRINT,
  WORLD_POSE_FLAG_TELEPORT,
  WORLD_POSE_FLAG_WAVE,
  ServerClock,
  WorldCameraRig,
  WorldInputManager,
  WorldPushGuard,
  WorldTouchControls,
  decodePushPayload,
  encodePushPayload,
  isPushPayload,
  lodAssign,
  type FigureDetail,
  buildVoxelBlueprint,
  buildVoxelBoxes,
  prefersReducedMotion,
  type AvatarPoseRefState,
  type BuiltVoxelObject,
  type WorldCameraMode,
  type WorldCameraTarget,
  type WorldContext,
  type WorldContextMetrics,
  type WorldNetChannelMode,
  type WorldRoomBridge,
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
import { DEFAULT_VR_LOCOMOTION, vrArmLook, vrMoveWorld, type VrLocomotionSettings } from '@brett-und-blatt/welt3d/light';
import { MitspielerNamen } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, CapsuleGeometry, Group, InstancedMesh, Light, Matrix4, Mesh, MeshToonMaterial, type Object3D } from 'three';
import type { RoomConnection, RoomState } from '../../lib/online';
import { storage } from '../../lib/storage';
import {
  PLAYGROUND_CAMERA_MODES,
  PLAYGROUND_NPC,
  PLAYGROUND_PLATFORMS,
  PLAYGROUND_RAMP,
  PLAYGROUND_SENSORS,
  PLAYGROUND_SPAWN,
  PLAYGROUND_STARS,
  PLAYGROUND_VOXEL_PROPS,
  buildPlaygroundContext,
  buildPlaygroundStaticColliders,
  buildPlaygroundTerrainBoxes,
  buildRampTrimesh,
  playgroundBudgetWarnings,
  projectMoveToWorld,
  type PlaygroundVoxelProp,
} from './playgroundCourse';
import {
  PLAYGROUND_WORLD_BOUNDS,
  applyPlaygroundEvent,
  isValidPlaygroundEvent,
  isValidPlaygroundSnapshot,
  mergePlaygroundSnapshot,
  type PlaygroundNetDiagnostics,
  type PlaygroundRemoteDiagnostics,
  type PlaygroundSharedProgress,
  type PlaygroundWorldEvent,
  type PlaygroundWorldSnapshot,
} from './playgroundNet';

declare global {
  interface Window {
    __worldContext?: WorldContext;
    __worldNet?: PlaygroundNetDiagnostics;
  }
}

export interface PlaygroundHudSnapshot {
  score: number;
  totalStars: number;
  clip: string;
  grounded: boolean;
  goalReached: boolean;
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

export interface PlaygroundStageProps {
  playerFigure: FigureSpec;
  cameraMode: WorldCameraMode;
  quality: Figure3dQuality;
  forceTouch: boolean;
  resetNonce: number;
  connection?: RoomConnection | null;
  roomState?: RoomState | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onCameraChange: (mode: WorldCameraMode) => void;
  onReset: () => void;
  onHudUpdate: (hud: PlaygroundHudSnapshot) => void;
  /** VR-Sitzung (#2063): Renderer-Brücke für den Knopf „In VR betreten“. */
  vrStore?: WorldVrStore;
  /** Laufen in VR: gemeinsame Einstellungen aller Welten. */
  vrLoco?: VrLocomotionSettings;
}

export interface RemoteMemberAvatar {
  id: string;
  name: string;
  spec: FigureSpec;
}

const NEUTRAL_CHARACTER_INPUT: CharacterMoveInput = {
  moveX: 0,
  moveZ: 0,
  jumpHeld: false,
  jumpPressed: false,
  sprintHeld: false,
};

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r <= -Math.PI) r += Math.PI * 2;
  return r;
}

export function approachAngle(current: number, target: number, alpha: number): number {
  const diff = wrapAngle(target - current);
  return wrapAngle(current + diff * Math.min(1, Math.max(0, alpha)));
}

/** Gemeinsame Geometrie und wenige Stoffe für alle Fernfiguren (#1764): je Figur ein Zeichenaufruf, keine Animation. */
const FAR_FIGURE_GEOMETRY = new CapsuleGeometry(0.28, 0.84, 2, 6);
const FAR_FIGURE_COLORS = ['#d9694a', '#4a8fd9', '#58b368', '#d9b34a', '#9a6ad9', '#d96aa8'] as const;
const FAR_FIGURE_MATERIALS = FAR_FIGURE_COLORS.map((color) => new MeshToonMaterial({ color }));
const FAR_FIGURE_CENTER_Y = 0.7;
/** So oft (s) werden die Detailstufen neu verteilt; die Stufe ändert sich nur in diesen Takten (kein Flackern). */
const LOD_UPDATE_SECONDS = 0.5;

function FarFigure({ id, poseRef }: { id: string; poseRef: RefObject<AvatarPoseRefState> }) {
  const groupRef = useRef<Group>(null);
  const material = FAR_FIGURE_MATERIALS[hashMemberSeed(id) % FAR_FIGURE_MATERIALS.length]!;
  useFrame(() => {
    const p = poseRef.current.pos;
    groupRef.current?.position.set(p[0], p[1] + FAR_FIGURE_CENTER_Y, p[2]);
  });
  return (
    <group ref={groupRef}>
      <mesh geometry={FAR_FIGURE_GEOMETRY} material={material} />
    </group>
  );
}

/**
 * Alle einfachen Fernfiguren gebündelt: je Farbe ein `InstancedMesh` (höchstens 6 Zeichenaufrufe statt einer je Figur).
 * Die Lage liest jede Instanz je Bild aus der Pose der Figur.
 */
function FarCrowd({ ids, getRemotePoseRef }: { ids: readonly string[]; getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState> }) {
  const meshRefs = useRef<(InstancedMesh | null)[]>([]);
  const matrix = useMemo(() => new Matrix4(), []);
  const capacity = 64;
  useFrame(() => {
    const counts = FAR_FIGURE_MATERIALS.map(() => 0);
    for (const id of ids) {
      const bucket = hashMemberSeed(id) % FAR_FIGURE_MATERIALS.length;
      const mesh = meshRefs.current[bucket];
      const n = counts[bucket]!;
      if (!mesh || n >= capacity) continue;
      const p = getRemotePoseRef(id).current.pos;
      matrix.makeTranslation(p[0], p[1] + FAR_FIGURE_CENTER_Y, p[2]);
      mesh.setMatrixAt(n, matrix);
      counts[bucket] = n + 1;
    }
    FAR_FIGURE_MATERIALS.forEach((_, i) => {
      const mesh = meshRefs.current[i];
      if (!mesh) return;
      mesh.count = counts[i]!;
      mesh.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <>
      {FAR_FIGURE_MATERIALS.map((material, i) => (
        <instancedMesh
          key={i}
          ref={(m) => {
            meshRefs.current[i] = m;
          }}
          args={[FAR_FIGURE_GEOMETRY, material, capacity]}
          frustumCulled={false}
        />
      ))}
    </>
  );
}

/**
 * Mitspieler mit Detailstufe nach Abstand (`lodAssign`, #1764, M5): bis 25 m volle Figur (höchstens so viele, wie das
 * Zeichenbudget zulässt), bis 80 m einfache Kapsel, darüber unsichtbar. Die Stufen aktualisieren sich alle 0,5 s.
 */
export function RemoteFigures({
  members,
  getRemotePoseRef,
  playerPoseRef,
  quality,
  maxFull,
  instanced = false,
  hidePets = false,
}: {
  members: readonly RemoteMemberAvatar[];
  getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  quality: Figure3dQuality;
  /** Obergrenze für volle Figuren (die nächsten); alle weiteren erscheinen vereinfacht. Ohne Angabe gilt nur das Budget der Detailstufen. */
  maxFull?: number;
  /** Einfache Fernfiguren gebündelt zeichnen (`FarCrowd`); aus, damit die Spielwiese unverändert bleibt. */
  instanced?: boolean;
  /** Passtiere der Fernfiguren weglassen (spart Zeichenaufrufe). */
  hidePets?: boolean;
}) {
  const [details, setDetails] = useState<ReadonlyMap<string, FigureDetail>>(new Map());
  const sigRef = useRef('');
  const accRef = useRef(LOD_UPDATE_SECONDS);

  useFrame((_, dt) => {
    accRef.current += dt;
    if (accRef.current < LOD_UPDATE_SECONDS) return;
    accRef.current = 0;
    const me = playerPoseRef.current.pos;
    const figures = members.map((m) => {
      const p = getRemotePoseRef(m.id).current.pos;
      return { id: m.id, distance: Math.hypot(p[0] - me[0], p[1] - me[1], p[2] - me[2]) };
    });
    const next = new Map(lodAssign(figures));
    if (maxFull !== undefined) {
      const nearestFull = figures.filter((f) => next.get(f.id) === 'full').sort((a, b) => a.distance - b.distance);
      for (const f of nearestFull.slice(Math.max(0, maxFull))) next.set(f.id, 'simple');
    }
    const sig = members.map((m) => `${m.id}:${next.get(m.id)}`).join('|');
    if (sig === sigRef.current) return;
    sigRef.current = sig;
    setDetails(next);
  });

  const simpleIds: string[] = [];
  if (instanced) {
    for (const member of members) {
      const d = details.get(member.id) ?? (members.length <= 8 ? 'full' : 'simple');
      if (d === 'simple') simpleIds.push(member.id);
    }
  }

  return (
    <>
      {instanced && <FarCrowd ids={simpleIds} getRemotePoseRef={getRemotePoseRef} />}
      {members.map((member) => {
        // Vor der ersten Verteilung gilt „voll“ (wenige Spieler), damit nichts aufpoppt.
        const detail = details.get(member.id) ?? (members.length <= 8 ? 'full' : 'simple');
        if (detail === 'hidden') return null;
        if (detail === 'simple') return instanced ? null : <FarFigure key={member.id} id={member.id} poseRef={getRemotePoseRef(member.id)} />;
        return (
          <AvatarRig3D
            key={member.id}
            spec={member.spec}
            poseRef={getRemotePoseRef(member.id)}
            quality={quality}
            showPet={!hidePets && member.spec.pet.kind !== 'keins'}
            outline={false}
            seed={hashMemberSeed(member.id)}
          />
        );
      })}
    </>
  );
}

export function hashMemberSeed(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  }
  return h >>> 0;
}

export function resolveRemoteFigureSpec(figureText: string | undefined, name: string, id: string): FigureSpec {
  if (figureText) {
    const parsed = parsePlayerFigure(figureText);
    if (parsed) return parsed;
  }
  return figureFromSeed(name || id) ?? DEFAULT_FIGURE;
}

function RampMesh() {
  const geometry = useMemo(() => {
    const data = buildRampTrimesh(PLAYGROUND_RAMP);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(data.vertices, 3));
    geo.setIndex(new BufferAttribute(data.indices, 1));
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} name={PLAYGROUND_RAMP.id}>
      <meshToonMaterial color={PLAYGROUND_RAMP.color} />
    </mesh>
  );
}

function StaticTerrainMesh() {
  const built = useMemo<BuiltVoxelObject>(
    () => buildVoxelBoxes('spw-static-terrain', buildPlaygroundTerrainBoxes(), { mode: 'merged', outline: false }),
    [],
  );

  useEffect(() => () => built.dispose(), [built]);

  return <primitive object={built.group} />;
}

function VoxelPropMesh({ prop }: { prop: PlaygroundVoxelProp }) {
  const built = useMemo<BuiltVoxelObject>(
    () => buildVoxelBlueprint(prop.blueprint, { mode: 'merged', outline: false }),
    [prop.blueprint],
  );

  useEffect(() => () => built.dispose(), [built]);

  return (
    <primitive
      object={built.group}
      position={prop.position}
      rotation={[0, prop.yaw ?? 0, 0]}
    />
  );
}

interface ControllerProps {
  manager: WorldInputManager;
  cameraMode: WorldCameraMode;
  hasLocalPet: boolean;
  inputRef: RefObject<CharacterMoveInput>;
  physicsStateRef: RefObject<CharacterMotionState | null>;
  viewPosRef: RefObject<[number, number, number] | null>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  playerClipRef: RefObject<string>;
  npcPoseRef: RefObject<AvatarPoseRefState>;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  platformRefs: RefObject<Map<string, Object3D>>;
  starMeshesRef: RefObject<Map<string, Mesh>>;
  collectedRef: RefObject<Set<string>>;
  goalReachedRef: RefObject<boolean>;
  transportRef: RefObject<MeshHostTransport<PlaygroundWorldEvent, PlaygroundWorldSnapshot> | null>;
  getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  /** Posen der Nahen für Stoßerkennung und weiche Kollision (#1764, M5). */
  neighborsRef: RefObject<readonly PushNeighbor[] | null>;
  onHudUpdate: (hud: PlaygroundHudSnapshot) => void;
  /** Laufen in VR (#2063). */
  vrEgo: boolean;
  vrLoco: VrLocomotionSettings;
  vrWalk: WorldVrWalkApi;
  walkRef: RefObject<WorldVrWalkState>;
  comfortVignetteRef: RefObject<number | null>;
}

/** Posen von Figuren innerhalb dieser Entfernung (m) gehen als Nachbarn in die Physik (Hecht 1,1 m, Kontakt 0,7 m). */
const NEIGHBOR_RADIUS = 8;
/** Springt die eigene Figur in einem Bild weiter als so viel (m), war es ein Checkpoint, Neustart oder Absturz-Rücksprung. */
const TELEPORT_DETECT_METERS = 4;
/** So lange (s) bleibt das Sprung-Flag in den Posen gesetzt, damit mindestens ein Paket den Raum erreicht. */
const TELEPORT_FLAG_SECONDS = 0.5;

function PlaygroundController({
  manager,
  cameraMode,
  hasLocalPet,
  inputRef,
  physicsStateRef,
  viewPosRef,
  playerPoseRef,
  playerClipRef,
  npcPoseRef,
  cameraTargetRef,
  platformRefs,
  starMeshesRef,
  collectedRef,
  goalReachedRef,
  transportRef,
  getRemotePoseRef,
  neighborsRef,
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
  const playerActionUntilRef = useRef<{ action: string; until: number } | null>(null);
  const tickRef = useRef(0);
  const timeRef = useRef(0);
  const fpsAccRef = useRef({ frames: 0, sec: 0, fps: 60 });
  const lightCountRef = useRef(3);
  const hudTimerRef = useRef(0);
  const lastPoseSentTimeRef = useRef(-1);
  const lastSentClipRef = useRef('');
  const lastSentFlagsRef = useRef(-1);
  const lastFramePosRef = useRef<[number, number, number]>([...PLAYGROUND_SPAWN]);
  const teleportUntilRef = useRef(-1);

  useEffect(() => {
    let lights = 0;
    scene.traverse((obj) => {
      if (obj instanceof Light) lights += 1;
    });
    lightCountRef.current = lights;
  }, [scene]);

  // Teleport gibt es nur in den Block-Welten (der Zielbogen braucht ein Raster); die Spielwiese gleitet.
  useEffect(() => {
    manager.setConfig({ xrMoveMode: 'smooth', xrTurnMode: vrLoco.turn });
  }, [manager, vrLoco.turn]);

  useFrame((_, rawDt, xrFrame) => {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 1 / 60;
    timeRef.current += dt;

    // 1. Eingabe einsammeln; Sprungflanke erst löschen, wenn WorldPhysics tatsächlich einen Schritt gerechnet hat.
    const latestPhys = physicsStateRef.current;
    if (latestPhys !== prevPhysicsRef.current) {
      prevPhysicsRef.current = latestPhys;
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
      feet: physicsStateRef.current?.pos ?? PLAYGROUND_SPAWN,
      canTeleport: false,
      reducedMotion: prefersReducedMotion(),
    });
    comfortVignetteRef.current = walk.comfort ?? 0;
    walkRef.current = { want: vrEgo, rigYaw: walk.rigYaw };
    if (sample.input.jumpPressed) latchedJumpRef.current = true;
    if (sample.input.actionPressed) latchedActionRef.current = true;
    if (sample.input.primaryPressed) {
      playerActionUntilRef.current = { action: 'winken', until: timeRef.current + 1.1 };
    } else if (sample.input.secondaryPressed) {
      playerActionUntilRef.current = { action: 'jubeln', until: timeRef.current + 1.2 };
    }

    const worldMove = walk.inEgo ? vrMoveWorld(sample.input.move, walk.viewYaw) : projectMoveToWorld(sample.input.move, cameraMode, sample.input.lookYaw);
    inputRef.current = {
      moveX: worldMove.x,
      moveZ: worldMove.z,
      jumpHeld: sample.input.jumpHeld,
      jumpPressed: latchedJumpRef.current,
      sprintHeld: sample.input.sprintHeld,
      crouchHeld: sample.input.crouchHeld === true,
      actionPressed: latchedActionRef.current,
    };

    // 2. Physikstand übernehmen (sobald Rapier WASM bereit ist).
    const phys = physicsStateRef.current;
    const pose = playerPoseRef.current;
    if (phys) {
      tickRef.current += 1;
      const feet = viewPosRef.current ?? phys.pos;
      pose.pos = [feet[0], feet[1], feet[2]];
      pose.vel = [phys.vel[0], phys.vel[1], phys.vel[2]];
      pose.grounded = phys.grounded;
      // Zustand des Bewegungskerns: Hecht, Kante, Leiter, Wand, Stolpern spielen ihre Clips (#1819).
      pose.motion = phys;

      const speedXZ = Math.hypot(phys.vel[0], phys.vel[2]);
      if (walk.inEgo) {
        pose.yaw = walk.viewYaw + Math.PI;
      } else if (cameraMode === 'first') {
        pose.yaw = sample.input.lookYaw + Math.PI;
      } else if (speedXZ > 0.2) {
        const targetYaw = Math.atan2(phys.vel[0], phys.vel[2]);
        pose.yaw = approachAngle(pose.yaw, targetYaw, dt * 12);
      }

      if (playerActionUntilRef.current && timeRef.current < playerActionUntilRef.current.until) {
        pose.action = playerActionUntilRef.current.action;
      } else {
        playerActionUntilRef.current = null;
        pose.action = null;
      }
    }

    cameraTargetRef.current = {
      pos: pose.pos,
      vel: pose.vel,
      yaw: sample.input.lookYaw,
      pitch: Math.max(-1.05, Math.min(0.85, sample.lookPitch)),
    };

    // 3. Sterne drehen & gesammelte Sterne ausblenden; NPC winkt bei Annäherung.
    for (const star of PLAYGROUND_STARS) {
      const mesh = starMeshesRef.current.get(star.id);
      if (!mesh) continue;
      const done = collectedRef.current.has(star.id);
      mesh.visible = !done;
      if (!done) {
        mesh.rotation.y = timeRef.current * 2.1;
        mesh.position.y = star.position[1] + Math.sin(timeRef.current * 3.0 + star.position[0]) * 0.12;
      }
    }

    const npcDist = Math.hypot(
      pose.pos[0] - PLAYGROUND_NPC.pos[0],
      pose.pos[1] - PLAYGROUND_NPC.pos[1],
      pose.pos[2] - PLAYGROUND_NPC.pos[2],
    );
    const npcFacing = Math.atan2(pose.pos[0] - PLAYGROUND_NPC.pos[0], pose.pos[2] - PLAYGROUND_NPC.pos[2]);
    npcPoseRef.current.yaw = npcDist < PLAYGROUND_NPC.greetDistance ? approachAngle(npcPoseRef.current.yaw, npcFacing, dt * 5) : PLAYGROUND_NPC.yaw;
    npcPoseRef.current.action = npcDist < PLAYGROUND_NPC.greetDistance ? 'winken' : null;

    // Sprung der eigenen Figur (Checkpoint, Neustart, Rücksprung) markieren: Raum und Empfänger prüfen dafür kein Höchsttempo.
    if (phys) {
      const last = lastFramePosRef.current;
      if (Math.hypot(pose.pos[0] - last[0], pose.pos[1] - last[1], pose.pos[2] - last[2]) > TELEPORT_DETECT_METERS) {
        teleportUntilRef.current = timeRef.current + TELEPORT_FLAG_SECONDS;
      }
      last[0] = pose.pos[0];
      last[1] = pose.pos[1];
      last[2] = pose.pos[2];
    }

    // 4. WorldNet: eigene Pose senden (20 Hz aktiv / 4 Hz Stillstand) und Remote-Avatare interpolieren.
    const transport = transportRef.current;
    const remotePlayersForContext: { id: string; pos: readonly [number, number, number] }[] = [];
    if (transport) {
      const clipNow = playerClipRef.current || 'stehen';
      let flags = pose.grounded ? WORLD_POSE_FLAG_GROUNDED : 0;
      if (sample.input.sprintHeld) flags |= WORLD_POSE_FLAG_SPRINT;
      if (pose.action === 'winken') flags |= WORLD_POSE_FLAG_WAVE;
      else if (pose.action === 'jubeln') flags |= WORLD_POSE_FLAG_CHEER;
      if (hasLocalPet) flags |= WORLD_POSE_FLAG_PET;
      if (timeRef.current < teleportUntilRef.current) flags |= WORLD_POSE_FLAG_TELEPORT;

      const moving = Math.hypot(pose.vel[0], pose.vel[1], pose.vel[2]) > 0.05;
      const changed = clipNow !== lastSentClipRef.current || flags !== lastSentFlagsRef.current;
      const heartbeatDue = timeRef.current - lastPoseSentTimeRef.current >= 0.25;
      if (phys && (moving || changed || heartbeatDue)) {
        lastPoseSentTimeRef.current = timeRef.current;
        lastSentClipRef.current = clipNow;
        lastSentFlagsRef.current = flags;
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

      const nowMs = Date.now();
      const sampled = transport.sampleRemotePoses(nowMs);
      const statusMap = new Map(transport.getPeerStatuses().map((s) => [s.memberId, s.mode]));
      const remoteDiag: Record<string, PlaygroundRemoteDiagnostics> = {};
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

      window.__worldNet = {
        localMemberId: transport.localMemberId,
        hostMemberId: transport.hostMemberId,
        isHost: transport.isHost,
        peers: [...transport.peers],
        mode: transport.getPrimaryMode(),
        fallbackForced: transport.isFallbackForced,
        relayOnly: transport.isRelayOnly,
        collectedStars: [...collectedRef.current].sort(),
        goalReached: goalReachedRef.current,
        remotePlayers: remoteDiag,
      };
    }

    // 5. Leistungsdaten messen (`PERF_BUDGET`).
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

    // 6. Maschinenlesbarer Agenten-Kontext auf `window.__worldContext`.
    if (phys) {
      const platformPosMap = new Map<string, readonly [number, number, number]>();
      for (const plat of PLAYGROUND_PLATFORMS) {
        const obj = platformRefs.current.get(plat.id);
        if (obj) platformPosMap.set(plat.id, [obj.position.x, obj.position.y, obj.position.z]);
      }
      window.__worldContext = buildPlaygroundContext({
        camera: cameraMode,
        tick: tickRef.current,
        playerPos: pose.pos,
        playerVel: pose.vel,
        grounded: pose.grounded,
        clip: playerClipRef.current || 'stehen',
        score: collectedRef.current.size,
        collectedIds: collectedRef.current,
        platformPositions: platformPosMap,
        ...(remotePlayersForContext.length > 0 ? { remotePlayers: remotePlayersForContext } : {}),
        metrics,
      });
    }

    hudTimerRef.current += rawDt;
    if (hudTimerRef.current >= 0.25) {
      hudTimerRef.current = 0;
      onHudUpdate({
        score: collectedRef.current.size,
        totalStars: PLAYGROUND_STARS.length,
        clip: playerClipRef.current || 'stehen',
        grounded: pose.grounded,
        goalReached: goalReachedRef.current,
        fps: metrics.fps,
        drawCalls: metrics.drawCalls,
        triangles: metrics.triangles,
        lights: metrics.lights,
        warnings: playgroundBudgetWarnings(metrics),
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

export function PlaygroundStage({
  playerFigure,
  cameraMode,
  quality,
  forceTouch,
  resetNonce,
  connection = null,
  roomState = null,
  iceServerUrl = null,
  forceFallback = false,
  onCameraChange,
  onReset,
  onHudUpdate,
  vrStore,
  vrLoco = DEFAULT_VR_LOCOMOTION,
}: PlaygroundStageProps) {
  const ownVrStore = useMemo(() => createWorldVrStore(), []);
  const vr = vrStore ?? ownVrStore;
  const vrPresenting = useWorldVrPresenting(vr);
  // Laufen in VR (#2063): in der Sitzung als Figur über die Spielwiese (Ich-Ansicht), sonst das Tischmodell.
  const vrEgo = vrLoco.view === 'ego';
  const vrWalk = useWorldVrWalk(vr);
  const vrWalkRef = useRef<WorldVrWalkState>({ want: false, rigYaw: 0 });
  const vrForearmsRef = useRef<{ left?: VrForearm | null; right?: VrForearm | null }>({});
  const comfortVignetteRef = useRef<number | null>(0);
  const viewMode: WorldCameraMode = vrPresenting ? (vrEgo ? 'first' : 'vrDiorama') : cameraMode;
  const stageHostRef = useRef<HTMLDivElement>(null);
  const dioramaGroupRef = useRef<Group>(null);
  const terrainGroupRef = useRef<Group>(null);
  const obstaclesRef = useRef<readonly Object3D[] | null>(null);

  const inputRef = useRef<CharacterMoveInput>({ ...NEUTRAL_CHARACTER_INPUT });
  const physicsStateRef = useRef<CharacterMotionState | null>(null);
  // Lage fürs Bild (zwischen den festen Physikschritten gemittelt).
  const viewPosRef = useRef<[number, number, number] | null>(null);
  const playerPoseRef = useRef<AvatarPoseRefState>({
    pos: [...PLAYGROUND_SPAWN],
    vel: [0, 0, 0],
    yaw: 0,
    grounded: false,
    action: null,
  });
  const playerClipRef = useRef('stehen');
  const cameraTargetRef = useRef<WorldCameraTarget>({
    pos: [...PLAYGROUND_SPAWN],
    vel: [0, 0, 0],
    yaw: 0,
    pitch: 0,
  });
  const npcPoseRef = useRef<AvatarPoseRefState>({
    pos: [...PLAYGROUND_NPC.pos],
    vel: [0, 0, 0],
    yaw: PLAYGROUND_NPC.yaw,
    grounded: true,
    action: null,
  });

  const platformRefs = useRef(new Map<string, Object3D>());
  const starMeshesRef = useRef(new Map<string, Mesh>());
  const collectedRef = useRef(new Set<string>());
  const goalReachedRef = useRef(false);
  const goalByRef = useRef<string | null>(null);
  const snapshotRevRef = useRef(1);

  const transportRef = useRef<MeshHostTransport<PlaygroundWorldEvent, PlaygroundWorldSnapshot> | null>(null);
  // Stöße und Serverzeit (#1764, M5)
  const neighborsRef = useRef<readonly PushNeighbor[] | null>(null);
  const incomingPushRef = useRef<PushEvent[] | null>([]);
  const teleportRef = useRef<[number, number, number] | null>(null);
  const serverClockRef = useRef(new ServerClock());
  const platformClockRef = useRef<(() => number | undefined) | null>(() => {
    const clock = serverClockRef.current;
    return clock.synced ? clock.serverTimeMs(Date.now()) / 1000 : undefined;
  });
  const remotePoseRefs = useRef(new Map<string, RefObject<AvatarPoseRefState>>());
  const [remoteMembers, setRemoteMembers] = useState<readonly RemoteMemberAvatar[]>([]);
  const lastRemoteSigRef = useRef('');
  const latestRoomRef = useRef<RoomMessage | null>(null);
  latestRoomRef.current = roomState?.room ?? null;

  const getRemotePoseRef = useCallback((id: string): RefObject<AvatarPoseRefState> => {
    let ref = remotePoseRefs.current.get(id);
    if (!ref) {
      ref = {
        current: {
          pos: [PLAYGROUND_SPAWN[0], PLAYGROUND_SPAWN[1], PLAYGROUND_SPAWN[2]],
          vel: [0, 0, 0],
          yaw: 0,
          grounded: true,
          action: null,
          clip: 'stehen',
        },
      };
      remotePoseRefs.current.set(id, ref);
    }
    return ref;
  }, []);

  const syncRemoteAvatars = useCallback((room: RoomMessage | null, you: string | null) => {
    if (!room || !you) {
      if (lastRemoteSigRef.current !== '') {
        lastRemoteSigRef.current = '';
        setRemoteMembers([]);
      }
      return;
    }
    const nowMs = Date.now();
    const visiblePeers = room.members.filter(
      (m) =>
        m.id !== you &&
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

  const you = roomState?.you ?? null;

  // WorldNet-Transport aufsetzen, sobald eine offene Raumverbindung besteht.
  useEffect(() => {
    if (!connection || !you) {
      transportRef.current = null;
      delete window.__worldNet;
      lastRemoteSigRef.current = '';
      setRemoteMembers([]);
      return;
    }

    let cancelled = false;
    let cleanup: (() => void) | null = null;

    // React `<StrictMode>` mountet beim Erstaufruf synchron doppelt; ein 0-ms-Macrotask
    // verhindert die sofortige Folge `world:true -> bye -> world:true` vor WebRTC-Start.
    const startTimer = window.setTimeout(() => {
      if (cancelled) return;

      const bridge: WorldRoomBridge = {
        send: (msg) => connection.send(msg),
        onRtc: (handler) => connection.onRtc((m) => handler({ from: m.from, signal: m.signal })),
        onWorldPose: (handler) => connection.onWorldPose((m) => handler({ from: m.from, packet: m.packet })),
        onWorldEvent: (handler) => connection.onWorldEvent((m) => handler({ from: m.from, payload: m.payload })),
      };

      const transport = new MeshHostTransport<PlaygroundWorldEvent, PlaygroundWorldSnapshot>({
        bridge,
        localMemberId: you,
        serverUrl: iceServerUrl,
        iceProof: iceServerUrl ? { room: connection.code, token: storage.deviceToken() } : undefined,
        forceFallback: Boolean(forceFallback),
        plausibility: { bounds: PLAYGROUND_WORLD_BOUNDS },
        // Stöße (#1763) prüft der Transport selbst (Wächter, Abstand zur eigenen Lage); hier nur durchlassen.
        pushGuard: new WorldPushGuard(),
        localPositionProvider: () => playerPoseRef.current.pos,
        eventFilter: (_from, event) => isPushPayload(event) || isValidPlaygroundEvent(event),
        snapshotProvider: () => ({
          collected: [...collectedRef.current].sort(),
          goalBy: goalByRef.current,
          rev: snapshotRevRef.current,
        }),
      });
      transportRef.current = transport;

      const progress = (): PlaygroundSharedProgress => ({
        collected: collectedRef.current,
        goalBy: goalByRef.current,
      });

      const offEvent = transport.onEvent((from, event) => {
        if (isPushPayload(event)) {
          // Der Absender kommt vom Transport (nicht fälschbar); das Opfer wendet den Stoß selbst an.
          const push = decodePushPayload(event);
          if (push && push.toId === transport.localMemberId) {
            const queue = incomingPushRef.current;
            if (queue && queue.length < 8) queue.push({ fromId: from, toId: push.toId, dir: push.dir, strength: push.strength, seq: push.seq });
          }
          return;
        }
        if (!isValidPlaygroundEvent(event)) return;
        const state = progress();
        if (applyPlaygroundEvent(state, event)) {
          snapshotRevRef.current += 1;
          goalByRef.current = state.goalBy;
          goalReachedRef.current = state.goalBy !== null;
        }
      });

      const offSnapshot = transport.onSnapshot((_from, snapshot) => {
        if (!isValidPlaygroundSnapshot(snapshot)) return;
        const state = progress();
        if (mergePlaygroundSnapshot(state, snapshot)) {
          goalByRef.current = state.goalBy;
          goalReachedRef.current = state.goalBy !== null;
        }
        snapshotRevRef.current = Math.max(snapshotRevRef.current, snapshot.rev);
      });

      // Der Raum meldet eine unplausible eigene Pose: auf die letzte gültige Lage zurück (kein Strafsystem).
      const offCorrection = transport.onCorrection((restore) => {
        teleportRef.current = [restore[0], restore[1], restore[2]];
      });

      // Uhr-Abgleich: Ping/Pong zum Raum, geglättet in `ServerClock` (Hindernisse laufen auf der Serverzeit).
      const clock = serverClockRef.current;
      clock.reset();
      const pingsSent: number[] = [];
      const offPong = connection.onPong((serverNow) => {
        const sentAt = pingsSent.shift();
        if (sentAt !== undefined) clock.addSample(sentAt, serverNow, Date.now());
      });
      const ping = () => {
        if (pingsSent.length > 4) pingsSent.length = 0;
        pingsSent.push(Date.now());
        connection.send({ type: 'ping' });
      };
      let pingCount = 0;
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
      let slowTimer: number | undefined;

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
        transportRef.current = null;
        delete window.__worldNet;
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

  // Raum-Updates (`room.members`, `room.hostId`, `tavern`) an Remote-Avatare weitergeben.
  useEffect(() => {
    const room = roomState?.room ?? null;
    if (!room || !you) return;
    syncRemoteAvatars(room, you);
  }, [roomState?.room, you, syncRemoteAvatars]);

  const manager = useMemo(
    () =>
      new WorldInputManager({
        reducedMotion: prefersReducedMotion(),
        onResetView: () => onReset(),
      }),
    [onReset],
  );

  const npcFigure = useMemo(
    () => parsePlayerFigure(PLAYGROUND_NPC.specText) ?? figureFromSeed(PLAYGROUND_NPC.name) ?? DEFAULT_FIGURE,
    [],
  );

  const physicsOptions = useMemo<WorldPhysicsOptions>(
    () => ({
      spawn: [PLAYGROUND_SPAWN[0], PLAYGROUND_SPAWN[1], PLAYGROUND_SPAWN[2]],
      colliders: buildPlaygroundStaticColliders(),
      platforms: PLAYGROUND_PLATFORMS,
      sensors: PLAYGROUND_SENSORS,
      ...(you ? { selfId: you } : {}),
    }),
    [you],
  );

  // Eigener Stoß: nur an das Opfer schicken (gerichtetes Ereignis); Prüfung und Wirkung übernehmen Raum und Opfer.
  const handleOwnPush = useCallback((push: PushEvent) => {
    transportRef.current?.sendEventTo(push.toId, encodePushPayload(push) as unknown as PlaygroundWorldEvent);
  }, []);

  // Eingabemanager an die Spielfläche und Kurztasten (V, 1–5, R) binden.
  useEffect(() => {
    const el = stageHostRef.current;
    if (!el) return;
    const detach = manager.attach(el);

    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.code === 'KeyV') {
        const idx = PLAYGROUND_CAMERA_MODES.indexOf(cameraMode);
        onCameraChange(PLAYGROUND_CAMERA_MODES[(idx + 1) % PLAYGROUND_CAMERA_MODES.length]!);
      } else if (ev.code === 'Digit1') onCameraChange('third');
      else if (ev.code === 'Digit2') onCameraChange('first');
      else if (ev.code === 'Digit3') onCameraChange('side25d');
      else if (ev.code === 'Digit4') onCameraChange('topdown');
      else if (ev.code === 'Digit5') onCameraChange('vrDiorama');
      else if (ev.code === 'KeyR') onReset();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      detach();
    };
  }, [manager, cameraMode, onCameraChange, onReset]);

  useEffect(() => {
    if (terrainGroupRef.current) {
      obstaclesRef.current = [terrainGroupRef.current];
    }
  }, []);

  // Zurücksetzen über den Neu-Starten-Knopf / Taste R.
  useEffect(() => {
    if (resetNonce === 0) return;
    collectedRef.current.clear();
    goalReachedRef.current = false;
    goalByRef.current = null;
    snapshotRevRef.current += 1;
    physicsStateRef.current = null;
    playerPoseRef.current = {
      pos: [...PLAYGROUND_SPAWN],
      vel: [0, 0, 0],
      yaw: 0,
      grounded: false,
      action: null,
    };
    playerClipRef.current = 'stehen';
    manager.setLookAngles(0, 0);

    const transport = transportRef.current;
    if (transport?.isHost) {
      transport.sendEvent({ type: 'reset', by: transport.localMemberId });
    }
  }, [resetNonce, manager]);

  useEffect(
    () => () => {
      delete window.__worldContext;
      delete window.__worldNet;
    },
    [],
  );

  const handleSensorEvent = useCallback((ev: WorldSensorEvent) => {
    const transport = transportRef.current;
    const actor = transport?.localMemberId ?? 'local';
    if (ev.kind === 'collectible') {
      if (!collectedRef.current.has(ev.sensorId)) {
        collectedRef.current.add(ev.sensorId);
        snapshotRevRef.current += 1;
        transport?.sendEvent({ type: 'star', starId: ev.sensorId, by: actor });
      }
    } else if (ev.kind === 'goal') {
      if (!goalReachedRef.current) {
        goalReachedRef.current = true;
        goalByRef.current = actor;
        snapshotRevRef.current += 1;
        transport?.sendEvent({ type: 'goal', by: actor });
      }
    }
  }, []);

  const hasLocalPet = playerFigure.pet.kind !== 'keins';

  return (
    <div ref={stageHostRef} className="spw-stage" tabIndex={0} aria-label="3D-Spielwiese">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 3.2, 6.2], fov: 55, near: 0.1, far: 160 }}
        gl={{ antialias: quality === 'schoen', powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#cfe6f5']} />
        <fog attach="fog" args={['#cfe6f5', 34, 96]} />

        {/* Genau 3 Lichter (Budget <= 4 in PERF_BUDGET). */}
        <ambientLight intensity={0.65} />
        <hemisphereLight args={['#fff7e4', '#6d7a55', 0.65]} />
        <directionalLight position={[12, 18, 10]} intensity={1.05} />

        <PlaygroundController
          vrEgo={vrEgo}
          vrLoco={vrLoco}
          vrWalk={vrWalk}
          walkRef={vrWalkRef}
          comfortVignetteRef={comfortVignetteRef}
          manager={manager}
          cameraMode={viewMode}
          hasLocalPet={hasLocalPet}
          inputRef={inputRef}
          physicsStateRef={physicsStateRef}
          viewPosRef={viewPosRef}
          playerPoseRef={playerPoseRef}
          playerClipRef={playerClipRef}
          npcPoseRef={npcPoseRef}
          cameraTargetRef={cameraTargetRef}
          platformRefs={platformRefs}
          starMeshesRef={starMeshesRef}
          collectedRef={collectedRef}
          goalReachedRef={goalReachedRef}
          transportRef={transportRef}
          getRemotePoseRef={getRemotePoseRef}
          neighborsRef={neighborsRef}
          onHudUpdate={onHudUpdate}
        />

        <WorldPhysics
          key={resetNonce}
          options={physicsOptions}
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
          dioramaBounds={{
            center: [1.5, 1.2, -1.2],
            span: 24,
            tableCenter: [0, 0.85, 0],
            tableWidth: 2.2,
          }}
          config={{
            dioramaCenter: [1.5, 1.2, -1.2],
            dioramaDistance: 16,
          }}
        />

        <group ref={dioramaGroupRef}>
          <group ref={terrainGroupRef} name="spw-terrain">
            <StaticTerrainMesh />
            <RampMesh />
          </group>

          {PLAYGROUND_PLATFORMS.map((plat) => (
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

          {/* Sprungfeder-Kissen auf dem Ost-Podest */}
          <group position={[12.0, 0.78, -0.3]}>
            <mesh>
              <cylinderGeometry args={[0.72, 0.82, 0.16, 12]} />
              <meshToonMaterial color="#7a5430" />
            </mesh>
            <mesh position={[0, 0.11, 0]}>
              <cylinderGeometry args={[0.6, 0.65, 0.12, 12]} />
              <meshToonMaterial color="#e05b38" />
            </mesh>
          </group>

          {/* Checkpoint-Sockel auf dem West-Plateau */}
          <group position={[-8.8, 1.0, 1.6]}>
            <mesh>
              <cylinderGeometry args={[0.55, 0.65, 0.1, 12]} />
              <meshToonMaterial color="#4e8a77" />
            </mesh>
          </group>

          {/* Voxel-Requisiten über BoxBuilder */}
          {PLAYGROUND_VOXEL_PROPS.map((prop) => (
            <VoxelPropMesh key={prop.blueprint.id} prop={prop} />
          ))}

          {/* Sammelsterne */}
          {PLAYGROUND_STARS.map((star) => (
            <mesh
              key={star.id}
              ref={(mesh) => {
                if (mesh) starMeshesRef.current.set(star.id, mesh);
                else starMeshesRef.current.delete(star.id);
              }}
              position={star.position}
              rotation={[0.4, 0, 0.78]}
            >
              <octahedronGeometry args={[0.34, 0]} />
              <meshToonMaterial color="#f5c23b" emissive="#d8961c" emissiveIntensity={0.35} />
            </mesh>
          ))}

          {/* Eigene Pass-Figur + nachlaufendes Passtier (ohne doppelten Hüllen-Draw-Call unter PERF_BUDGET <= 100) */}
          <AvatarRig3D
            spec={playerFigure}
            poseRef={playerPoseRef}
            clipRef={playerClipRef}
            hidePerson={viewMode === 'first'}
            quality={quality}
            showPet={true}
            outline={false}
          />

          {/* Mitspieler aus WorldNet (#1616) mit synchronisiertem Clip & Passtier; Fernfiguren vereinfacht (#1764) */}
          <RemoteFigures
            members={remoteMembers}
            getRemotePoseRef={getRemotePoseRef}
            playerPoseRef={playerPoseRef}
            quality="einfach"
          />
          <MitspielerNamen members={remoteMembers} getPoseRef={getRemotePoseRef} selfPoseRef={playerPoseRef} />

          {/* Begrüßender Wirt-NPC */}
          <AvatarRig3D
            spec={npcFigure}
            poseRef={npcPoseRef}
            quality={quality}
            showPet={false}
            outline={false}
            seed={0x77697274}
          />
        </group>
        <WorldVrWalkScene
          store={vr}
          api={vrWalk}
          showArms={vrPresenting && vrEgo && vrLoco.arms}
          arms={{
            look: vrArmLook(FIGURE_SKIN[playerFigure.skin] ?? FIGURE_SKIN[1], playerFigure.top.form, FIGURE_COLORS[playerFigure.top.color] ?? FIGURE_COLORS[5]),
            build: playerFigure.build,
            forearmsRef: vrForearmsRef,
          }}
        />
      </Canvas>

      <WorldTouchControls
        manager={manager}
        showLookStick={cameraMode === 'third' || cameraMode === 'first'}
        actions={[
          { id: 'jump', label: 'Sprung' },
          { id: 'primary', label: 'Winken' },
          { id: 'action', label: 'Hecht' },
        ]}
        {...(forceTouch ? { forceShow: true } : {})}
      />
    </div>
  );
}

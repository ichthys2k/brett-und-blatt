/*
 * Lazy-geladene 3D-Bühne & Spieloberfläche für „Gipfelhüpfer“ (#1611, W6 #1618).
 * Verbindet WorldInputManager, WorldTouchControls, WorldCameraRig (side25d / third / vrDiorama),
 * WorldPhysics (Rapier + schaltbare Brücken), W5-Voxel-Deko, AvatarRig3D (Figur + Bestzeit-Geist)
 * und WorldNet (`MeshHostTransport` für 2–8 Spieler).
 */
import {
  DEFAULT_FIGURE,
  figureFromSeed,
  mathToPlain,
  parsePlayerFigure,
  type FigureSpec,
  type LearnItem,
} from '@brett-und-blatt/engine';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import {
  WorldPhysics,
  type CharacterMotionState,
  type CharacterMoveInput,
  type WorldPhysicsOptions,
  type WorldSensorEvent,
} from '@brett-und-blatt/physik3d';
import {
  EventFeed,
  GoalChip,
  HudActionButton,
  HudRoot,
  KeyLegend,
  RadialMenu,
  StatusBars,
  TouchCluster,
  useEventFeed,
  useHudKeys,
  useHudPad,
  useInputDevice,
  type HudPlacement,
} from '@brett-und-blatt/hud';
import { hintFor, legendEntries, type ActionDef } from '@brett-und-blatt/hud/light';
import { MathText, type SoundName } from '@brett-und-blatt/ui';
import {
  AvatarRig3D,
  MeshHostTransport,
  WORLD_POSE_FLAG_CHEER,
  WORLD_POSE_FLAG_GROUNDED,
  WORLD_POSE_FLAG_PET,
  WORLD_POSE_FLAG_SPRINT,
  WORLD_POSE_FLAG_WAVE,
  WorldCameraRig,
  WorldInputManager,
  WorldTouchControls,
  buildVoxelBoxes,
  type AvatarPoseRefState,
  type BuiltVoxelObject,
  type WorldCameraMode,
  type WorldCameraTarget,
  type WorldContext,
  type WorldContextMetrics,
  type WorldNetChannelMode,
  type WorldRoomBridge,
} from '@brett-und-blatt/welt3d';
import { ownReactionClip, type WorldReaction, type WorldReactionChoice } from '@brett-und-blatt/welt3d/light';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Light, Mesh, type Group, type Object3D } from 'three';
import {
  GIPFEL_COURSE_ORDER,
  GIPFEL_COURSES,
  buildCourseDecoBoxes,
  buildCourseSensors,
  buildCourseStaticColliders,
  buildCourseTerrainBoxes,
  isGipfelCourseId,
  projectGipfelMove,
  type GipfelCourseId,
  type GipfelCourseSpec,
  type GipfelRiddleGateSpec,
} from '../courses';
import {
  appendGhostSample,
  finishGhostRun,
  ghostStorageKey,
  isBetterGhostRun,
  parseGhostRun,
  sampleGhostPose,
  serializeGhostRun,
  type GhostRun,
  type GhostSampleTuple,
} from '../ghost';
import { GIPFEL_HUD } from '../hud';
import { meta } from '../meta';
import {
  GIPFEL_WORLD_BOUNDS,
  applyGipfelEvent,
  createGipfelSharedProgress,
  isValidGipfelEvent,
  isValidGipfelSnapshot,
  mergeGipfelSnapshot,
  snapshotFromSharedProgress,
  type GipfelFinishRecord,
  type GipfelNetDiagnostics,
  type GipfelNetEvent,
  type GipfelNetSnapshot,
  type GipfelRemoteDiagnostics,
  type GipfelSharedProgress,
} from '../net';
import { buildRiddlePool, pickRiddle, type GipfelRiddle } from '../riddles';
import { buildGipfelContext } from '../world';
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
  onCreateRoom?: () => void;
  onJoinRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
  onSound?: (name: SoundName) => void;
  /** Echte eigene Aktionen (`goal`, `star`, `checkpoint`); die Web-App zählt sie für Quests (#1657), die Welt kennt das Quest-Paket nicht. */
  onGameEvent?: (name: string) => void;
  loadLearnItems?: () => Promise<LearnItem[]>;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  /** Reaktionen des eigenen Rads für das Radialmenü (H2 #1805, Taste G, am Controller Y). */
  reactionChoices?: readonly WorldReactionChoice[];
  onReactionPick?: (id: string) => void;
}

/** Controller (H2 #1805): RT/LT wie X/B, L3 sprintet; das Steuerkreuz bewegt hier weiter die Figur (`dpad: 'move'`). */
const PAD_LAYOUT = { hud: true, dpad: 'move' as const };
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
};

const BRIDGE_COLORS: Record<string, string> = {
  wiese: '#7ea65b',
  stein: '#9c968d',
  holz: '#c98644',
  schnee: '#eef4f8',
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

function formatDurationMs(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '0,0 s';
  const totalSec = ms / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(1).replace('.', ',')} s`;
  const mins = Math.floor(totalSec / 60);
  const rem = (totalSec % 60).toFixed(1).padStart(4, '0').replace('.', ',');
  return `${mins}:${rem}`;
}

function loadStoredGhost(courseId: GipfelCourseId): GhostRun | null {
  try {
    return parseGhostRun(localStorage.getItem(ghostStorageKey(courseId)));
  } catch {
    return null;
  }
}

function saveStoredGhost(courseId: GipfelCourseId, run: GhostRun): void {
  try {
    localStorage.setItem(ghostStorageKey(courseId), serializeGhostRun(run));
  } catch {
    // Speicher evtl. voll oder privat blockiert.
  }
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

function CourseTerrainMesh({ course }: { course: GipfelCourseSpec }) {
  const built = useMemo<BuiltVoxelObject>(
    () => buildVoxelBoxes(`gpf-terrain-${course.id}`, buildCourseTerrainBoxes(course), { mode: 'merged', outline: false }),
    [course],
  );
  useEffect(() => () => built.dispose(), [built]);
  return <primitive object={built.group} />;
}

function CourseDecoMesh({ course }: { course: GipfelCourseSpec }) {
  const built = useMemo<BuiltVoxelObject | null>(() => {
    const boxes = buildCourseDecoBoxes(course);
    if (boxes.length === 0) return null;
    return buildVoxelBoxes(`gpf-deco-${course.id}`, boxes, { mode: 'merged', outline: false });
  }, [course]);
  useEffect(() => () => built?.dispose(), [built]);
  return built ? <primitive object={built.group} /> : null;
}

interface ControllerProps {
  course: GipfelCourseSpec;
  manager: WorldInputManager;
  cameraMode: WorldCameraMode;
  hasLocalPet: boolean;
  riddlesEnabled: boolean;
  paused: boolean;
  bestGhost: GhostRun | null;
  inputRef: RefObject<CharacterMoveInput>;
  physicsStateRef: RefObject<CharacterMotionState | null>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  playerClipRef: RefObject<string>;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  ghostPoseRef: RefObject<AvatarPoseRefState>;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  platformRefs: RefObject<Map<string, Object3D>>;
  starMeshesRef: RefObject<Map<string, Mesh>>;
  collectedRef: RefObject<Set<string>>;
  unlockedGatesRef: RefObject<Set<string>>;
  activeSwitchesRef: RefObject<Map<string, number>>;
  goalReachedRef: RefObject<boolean>;
  ghostSamplesRef: RefObject<GhostSampleTuple[]>;
  simTimeMsRef: RefObject<number>;
  finishesRef: RefObject<GipfelFinishRecord[]>;
  transportRef: RefObject<MeshHostTransport<GipfelNetEvent, GipfelNetSnapshot> | null>;
  getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  onHudUpdate: (hud: GipfelHudSnapshot) => void;
  onNearGateChange: (gate: GipfelRiddleGateSpec | null) => void;
  onOpenGatePrompt: (gate: GipfelRiddleGateSpec) => void;
  onCycleCamera: () => void;
  onCameraChange: (mode: WorldCameraMode) => void;
  onSwitchExpired: (switchId: string) => void;
}

function GipfelController({
  course,
  manager,
  cameraMode,
  hasLocalPet,
  riddlesEnabled,
  paused,
  bestGhost,
  inputRef,
  physicsStateRef,
  playerPoseRef,
  playerClipRef,
  reaction = null,
  ghostPoseRef,
  cameraTargetRef,
  platformRefs,
  starMeshesRef,
  collectedRef,
  unlockedGatesRef,
  activeSwitchesRef,
  goalReachedRef,
  ghostSamplesRef,
  simTimeMsRef,
  finishesRef,
  transportRef,
  getRemotePoseRef,
  onHudUpdate,
  onNearGateChange,
  onOpenGatePrompt,
  onCycleCamera,
  onCameraChange,
  onSwitchExpired,
}: ControllerProps) {
  const { gl, scene } = useThree();
  const reactionRef = useRef(reaction);
  reactionRef.current = reaction;
  const prevPhysicsRef = useRef<CharacterMotionState | null>(null);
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
  const finishedMsRef = useRef<number | null>(null);

  useEffect(() => {
    let lights = 0;
    scene.traverse((obj) => {
      if (obj instanceof Light) lights += 1;
    });
    lightCountRef.current = lights;
  }, [scene, course.id]);

  useFrame((_, rawDt) => {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 1 / 60;
    animClockRef.current += dt;

    // VR-Komfort-Pflichtregel (#1611): aktive XR-Sitzung nutzt immer das stabile Tisch-Diorama.
    if (gl.xr.isPresenting && cameraMode !== 'vrDiorama') {
      onCameraChange('vrDiorama');
    }

    const latestPhys = physicsStateRef.current;
    if (latestPhys !== prevPhysicsRef.current) {
      prevPhysicsRef.current = latestPhys;
      latchedJumpRef.current = false;
    }

    const sample = manager.sample(dt);
    if (sample.input.secondaryPressed && !paused) {
      onCycleCamera();
    }

    if (paused) {
      inputRef.current = { ...NEUTRAL_CHAR_INPUT };
    } else {
      if (sample.input.jumpPressed) latchedJumpRef.current = true;
      const worldMove = projectGipfelMove(sample.input.move, cameraMode, sample.input.lookYaw);
      inputRef.current = {
        moveX: worldMove.x,
        moveZ: worldMove.z,
        jumpHeld: sample.input.jumpHeld,
        jumpPressed: latchedJumpRef.current,
        sprintHeld: sample.input.sprintHeld,
      };
    }

    const phys = physicsStateRef.current;
    const pose = playerPoseRef.current;
    let activeNearGate: GipfelRiddleGateSpec | null = null;

    if (phys) {
      if (!paused) {
        tickRef.current += 1;
        if (!goalReachedRef.current) {
          simTimeMsRef.current += dt * 1000;
        } else if (finishedMsRef.current === null) {
          finishedMsRef.current = Math.round(simTimeMsRef.current);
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

      pose.pos = [phys.pos[0], phys.pos[1], phys.pos[2]];
      pose.vel = paused ? [0, 0, 0] : [phys.vel[0], phys.vel[1], phys.vel[2]];
      pose.grounded = phys.grounded;
      pose.clip = ownReactionClip(reactionRef.current, Date.now(), {
        speedXZ: Math.hypot(pose.vel[0], pose.vel[2]),
        grounded: pose.grounded,
      });

      const speedXZ = Math.hypot(pose.vel[0], pose.vel[2]);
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

      if (!paused && !goalReachedRef.current) {
        appendGhostSample(
          ghostSamplesRef.current,
          simTimeMsRef.current,
          pose.pos,
          pose.yaw,
          playerClipRef.current || 'stehen',
        );
      }
    }

    // Bestzeit-Geist im Solo-Modus animieren
    if (bestGhost) {
      const sampledGhost = sampleGhostPose(bestGhost, simTimeMsRef.current);
      if (sampledGhost) {
        ghostPoseRef.current = {
          pos: sampledGhost.pos,
          vel: [0, 0, 0],
          yaw: sampledGhost.yaw,
          grounded: sampledGhost.clip !== 'springen' && sampledGhost.clip !== 'fallen',
          clip: sampledGhost.clip,
          action: null,
        };
      }
    }

    cameraTargetRef.current = {
      pos: pose.pos,
      vel: pose.vel,
      yaw: sample.input.lookYaw,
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
        remoteDiag[id] = {
          pos: [remote.pos[0], remote.pos[1], remote.pos[2]],
          clip: remote.clip,
          action: remote.action,
          grounded: remote.grounded,
          hasPet: remote.hasPet,
          mode: statusMap.get(id) ?? 'offline',
        };
      }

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
          ...(bestGhost && !transport ? { ghostPos: ghostPoseRef.current.pos } : {}),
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
        elapsedMs: Math.round(simTimeMsRef.current),
        clip: playerClipRef.current || 'stehen',
        grounded: pose.grounded,
        goalReached: goalReachedRef.current,
        finishedMs: finishedMsRef.current,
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
  });

  return null;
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
  bestGhost: GhostRun | null;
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
  onFinishRun: (ghostRun: GhostRun) => void;
  onHostCourseSwitch: (courseId: GipfelCourseId) => void;
  onSound?: (name: SoundName) => void;
  /** Echte eigene Aktionen (`goal`, `star`, `checkpoint`); die Web-App zählt sie für Quests (#1657), die Welt kennt das Quest-Paket nicht. */
  onGameEvent?: (name: string) => void;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  /** Aufstellung des HUD (H2 #1805): Zonen für Sticks und Daumengruppe. */
  touchPlacement?: HudPlacement | null;
  /** Ein Fenster der Welt ist offen (Radialmenü): Laufen und Springen ruhen. */
  inputSuspended?: boolean;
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
  bestGhost,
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
  onHostCourseSwitch,
  onSound,
  onGameEvent,
  reaction = null,
  touchPlacement = null,
  inputSuspended = false,
}: GipfelStageProps) {
  const stageHostRef = useRef<HTMLDivElement>(null);
  const dioramaGroupRef = useRef<Group>(null);
  const terrainGroupRef = useRef<Group>(null);
  const obstaclesRef = useRef<readonly Object3D[] | null>(null);

  const inputRef = useRef<CharacterMoveInput>({ ...NEUTRAL_CHAR_INPUT });
  const physicsStateRef = useRef<CharacterMotionState | null>(null);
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
  const starMeshesRef = useRef(new Map<string, Mesh>());
  const collectedRef = useRef(new Set<string>());
  const unlockedGatesRef = useRef(new Set<string>(unlockedGateIds));
  const activeSwitchesRef = useRef(new Map<string, number>());
  const activatedCheckpointsRef = useRef(new Set<string>());
  const [activatedCheckpoints, setActivatedCheckpoints] = useState<readonly string[]>([]);
  const goalReachedRef = useRef(false);
  const ghostSamplesRef = useRef<GhostSampleTuple[]>([
    [0, course.spawn[0], course.spawn[1], course.spawn[2], Math.PI * 0.5, 0],
  ]);
  const simTimeMsRef = useRef(0);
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

  const resetProgress = useCallback(() => {
    collectedRef.current.clear();
    unlockedGatesRef.current.clear();
    activeSwitchesRef.current.clear();
    activatedCheckpointsRef.current.clear();
    setActivatedCheckpoints([]);
    goalReachedRef.current = false;
    finishesRef.current = [];
    snapshotRevRef.current += 1;
    simTimeMsRef.current = 0;
    ghostSamplesRef.current = [[0, course.spawn[0], course.spawn[1], course.spawn[2], Math.PI * 0.5, 0]];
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
  }, [course.spawn, pushStateUp]);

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
        resetProgress();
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
    [course.id, onHostCourseSwitch, pushStateUp, resetProgress],
  );

  const courseIdRef = useRef<GipfelCourseId>(course.id);
  courseIdRef.current = course.id;
  const remoteCourseTargetRef = useRef<GipfelCourseId | null>(null);
  const applyNetEventRef = useRef(applyNetEvent);
  applyNetEventRef.current = applyNetEvent;
  const onHostCourseSwitchRef = useRef(onHostCourseSwitch);
  onHostCourseSwitchRef.current = onHostCourseSwitch;
  const you = roomState?.you ?? null;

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
        eventFilter: (_from, event) => isValidGipfelEvent(event),
        snapshotProvider: () => {
          const p: GipfelSharedProgress = {
            courseId: courseIdRef.current,
            collectedStars: new Set(collectedRef.current),
            unlockedGates: new Set(unlockedGatesRef.current),
            activeSwitches: new Set(activeSwitchesRef.current.keys()),
            finishes: [...finishesRef.current],
          };
          return snapshotFromSharedProgress(p, snapshotRevRef.current);
        },
      });
      transportRef.current = transport;

      const offEvent = transport.onEvent((_from, ev) => {
        if (!isValidGipfelEvent(ev)) return;
        if (ev.type === 'course') remoteCourseTargetRef.current = ev.courseId;
        applyNetEventRef.current(ev);
      });

      const offSnapshot = transport.onSnapshot((_from, snap) => {
        if (!isValidGipfelSnapshot(snap)) return;
        if (snap.courseId !== courseIdRef.current) {
          remoteCourseTargetRef.current = snap.courseId;
          onHostCourseSwitchRef.current(snap.courseId);
          return;
        }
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
      });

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
  }, [connection, you, forceFallback, iceServerUrl, pushStateUp, syncRemoteAvatars]);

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
    manager.setLookAngles(0, 0);
  }, [course.id, resetNonce, manager, resetProgress]);

  useEffect(
    () => () => {
      writeWindowWorldContext(undefined);
      writeWindowWorldNet(undefined);
    },
    [],
  );

  const physicsOptions = useMemo<WorldPhysicsOptions>(
    () => ({
      spawn: [course.spawn[0], course.spawn[1], course.spawn[2]],
      colliders: buildCourseStaticColliders(course),
      platforms: course.platforms,
      sensors: buildCourseSensors(course, { riddlesEnabled }),
    }),
    [course, riddlesEnabled],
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
          onSound?.('stein-heraus');
          onGameEvent?.('checkpoint');
        }
      } else if (ev.kind === 'spring') {
        onSound?.('muehle');
      } else if (ev.kind === 'hazard') {
        onSound?.('leben-weg');
      } else if (ev.kind === 'collectible') {
        if (!collectedRef.current.has(ev.sensorId)) {
          collectedRef.current.add(ev.sensorId);
          snapshotRevRef.current += 1;
          onSound?.('paar');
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
      } else if (ev.kind === 'goal') {
        if (!goalReachedRef.current) {
          goalReachedRef.current = true;
          const durationMs = Math.max(100, Math.round(simTimeMsRef.current));
          const stars = collectedRef.current.size;
          const pose = playerPoseRef.current;
          const run = finishGhostRun(course.id, ghostSamplesRef.current, durationMs, stars, pose.pos, pose.yaw);
          onSound?.('sieg');
          onGameEvent?.('goal');
          onFinishRun(run);

          const myName =
            roomState?.room?.members.find((m) => m.id === actor)?.name ?? 'Hüpfer';
          finishesRef.current = [
            ...finishesRef.current.filter((f) => f.by !== actor),
            { by: actor, name: myName, timeMs: durationMs, stars },
          ].sort((a, b) => a.timeMs - b.timeMs || b.stars - a.stars);
          snapshotRevRef.current += 1;
          transport?.sendEvent({
            type: 'finish',
            courseId: course.id,
            timeMs: durationMs,
            stars,
            name: myName,
            by: actor,
          });
          pushStateUp();
        }
      }
    },
    [course, onFinishRun, onGameEvent, onSound, pushStateUp, roomState?.room?.members],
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
  const showGhost = Boolean(bestGhost) && remoteMembers.length === 0;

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
        dpr={[1, 2]}
        camera={{ position: [course.spawn[0], course.spawn[1] + 3.2, course.spawn[2] + 9.2], fov: 54, near: 0.1, far: 180 }}
        gl={{ antialias: quality === 'schoen', powerPreference: 'high-performance' }}
      >
        <color attach="background" args={[course.skyColor]} />
        <fog attach="fog" args={[course.fogColor, 36, 105]} />

        {/* Genau 3 Lichter (PERF_BUDGET <= 4). */}
        <ambientLight intensity={0.68} />
        <hemisphereLight args={['#fff7e4', '#6d7a55', 0.65]} />
        <directionalLight position={[12, 20, 12]} intensity={1.05} />

        <GipfelController
          key={`${course.id}-${resetNonce}`}
          course={course}
          manager={manager}
          cameraMode={cameraMode}
          hasLocalPet={hasLocalPet}
          riddlesEnabled={riddlesEnabled}
          paused={paused}
          bestGhost={showGhost ? bestGhost : null}
          inputRef={inputRef}
          physicsStateRef={physicsStateRef}
          playerPoseRef={playerPoseRef}
          playerClipRef={playerClipRef}
          reaction={reaction}
          ghostPoseRef={ghostPoseRef}
          cameraTargetRef={cameraTargetRef}
          platformRefs={platformRefs}
          starMeshesRef={starMeshesRef}
          collectedRef={collectedRef}
          unlockedGatesRef={unlockedGatesRef}
          activeSwitchesRef={activeSwitchesRef}
          goalReachedRef={goalReachedRef}
          ghostSamplesRef={ghostSamplesRef}
          simTimeMsRef={simTimeMsRef}
          finishesRef={finishesRef}
          transportRef={transportRef}
          getRemotePoseRef={getRemotePoseRef}
          onHudUpdate={onHudUpdate}
          onNearGateChange={onNearGateChange}
          onOpenGatePrompt={onOpenGatePrompt}
          onCycleCamera={onCycleCamera}
          onCameraChange={onCameraChange}
          onSwitchExpired={handleSwitchExpired}
        />

        <WorldPhysics
          key={`${course.id}-${resetNonce}-${riddlesEnabled ? 'r1' : 'r0'}`}
          options={physicsOptions}
          inputRef={inputRef}
          stateRef={physicsStateRef}
          platformRefs={platformRefs}
          onSensorEvent={handleSensorEvent}
          disabledColliderIds={disabledColliderIds}
          paused={paused}
        />

        <WorldCameraRig
          mode={cameraMode}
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

        <group ref={dioramaGroupRef}>
          <group ref={terrainGroupRef} name={`gpf-terrain-${course.id}`}>
            <CourseTerrainMesh course={course} />
            <CourseDecoMesh course={course} />
          </group>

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
              <mesh name={plat.id}>
                <boxGeometry args={[plat.size[0], plat.size[1], plat.size[2]]} />
                <meshToonMaterial color="#c97d3b" />
              </mesh>
            </group>
          ))}

          {/* Schaltbare Brücken (Rätseltor & Koop-Schalter) */}
          {course.bridges.map((br) => {
            const isOpen = unlockedSet.has(br.unlockKey) || activeSwitchSet.has(br.unlockKey);
            return (
              <mesh key={br.id} position={br.center}>
                <boxGeometry args={br.size} />
                <meshToonMaterial
                  color={BRIDGE_COLORS[br.theme] ?? '#c98644'}
                  transparent={!isOpen}
                  opacity={isOpen ? 1 : 0.22}
                />
              </mesh>
            );
          })}

          {/* Sprungfedern */}
          {course.springs.map((sp) => (
            <group key={sp.id} position={sp.pos}>
              <mesh position={[0, 0.08, 0]}>
                <cylinderGeometry args={[0.7, 0.8, 0.16, 10]} />
                <meshToonMaterial color="#7a5430" />
              </mesh>
              <mesh position={[0, 0.2, 0]}>
                <cylinderGeometry args={[0.58, 0.64, 0.12, 10]} />
                <meshToonMaterial color="#e05b38" />
              </mesh>
            </group>
          ))}

          {/* Checkpoints (Fahne wechselt bei Aktivierung auf Grün) */}
          {course.checkpoints.map((cp) => {
            const active = activatedCheckpoints.includes(cp.id);
            return (
              <group key={cp.id} position={cp.pos}>
                <mesh position={[0, 0.72, 0]}>
                  <cylinderGeometry args={[0.05, 0.06, 1.44, 6]} />
                  <meshToonMaterial color="#7b5732" />
                </mesh>
                <mesh position={[0.26, 1.24, 0]}>
                  <boxGeometry args={[0.52, 0.34, 0.06]} />
                  <meshToonMaterial color={active ? '#50a64b' : '#c7a467'} />
                </mesh>
              </group>
            );
          })}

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

          {/* Ziel-Bogen */}
          <group position={course.goalPos}>
            <mesh position={[-0.95, 1.1, 0]}>
              <boxGeometry args={[0.26, 2.2, 0.26]} />
              <meshToonMaterial color="#d29335" />
            </mesh>
            <mesh position={[0.95, 1.1, 0]}>
              <boxGeometry args={[0.26, 2.2, 0.26]} />
              <meshToonMaterial color="#d29335" />
            </mesh>
            <mesh position={[0, 2.26, 0]}>
              <boxGeometry args={[2.3, 0.36, 0.34]} />
              <meshToonMaterial color="#f5c23b" />
            </mesh>
          </group>

          {/* Sammelsterne */}
          {course.stars.map((star) => (
            <mesh
              key={star.id}
              ref={(mesh) => {
                if (mesh) starMeshesRef.current.set(star.id, mesh);
                else starMeshesRef.current.delete(star.id);
              }}
              position={star.pos}
              rotation={[0.4, 0, 0.78]}
            >
              <octahedronGeometry args={[0.34, 0]} />
              <meshToonMaterial color="#f5c23b" emissive="#d8961c" emissiveIntensity={0.35} />
            </mesh>
          ))}

          {/* Eigene Figur + nachlaufendes Passtier */}
          <AvatarRig3D
            spec={playerFigure}
            poseRef={playerPoseRef}
            clipRef={playerClipRef}
            hidePerson={false}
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
        </group>
      </Canvas>

      <WorldTouchControls
        manager={manager}
        showLookStick={cameraMode === 'third'}
        actions={[
          { id: 'jump', label: 'Sprung' },
          { id: 'primary', label: 'Aktion' },
          { id: 'secondary', label: 'Kamera' },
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
              swipeLook: cameraMode === 'third' && !touchPlacement.rects.touchLook,
              cluster: <TouchCluster actions={GIPFEL_THUMBS} onPress={pressThumb} mirrored={touchPlacement.mirrored} factor={touchPlacement.factor} />,
            }
          : {})}
      />
    </div>
  );
}

const INITIAL_HUD: GipfelHudSnapshot = {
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
  onCreateRoom,
  onJoinRoom,
  onCopyRoom,
  onLeaveRoom,
  roomBusy = false,
  copied = false,
  onSound,
  onGameEvent,
  loadLearnItems,
  reaction = null,
  reactionChoices = [],
  onReactionPick,
}: GipfelWorldViewProps) {
  const [courseId, setCourseId] = useState<GipfelCourseId>('wiesenpfad');
  const course = GIPFEL_COURSES[courseId];

  const [cameraMode, setCameraMode] = useState<WorldCameraMode>(course.defaultCamera);
  const [quality, setQuality] = useState<Figure3dQuality>('einfach');
  const [riddlesEnabled, setRiddlesEnabled] = useState(true);
  const [forceTouch, setForceTouch] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [hud, setHud] = useState<GipfelHudSnapshot>({
    ...INITIAL_HUD,
    totalStars: course.stars.length,
  });

  const [bestGhost, setBestGhost] = useState<GhostRun | null>(() => loadStoredGhost(courseId));
  const [unlockedGates, setUnlockedGates] = useState<string[]>([]);
  const [activeSwitches, setActiveSwitches] = useState<string[]>([]);
  const [finishes, setFinishes] = useState<GipfelFinishRecord[]>([]);

  const [nearGate, setNearGate] = useState<GipfelRiddleGateSpec | null>(null);
  const [activeGate, setActiveGate] = useState<GipfelRiddleGateSpec | null>(null);
  const [riddleAttempt, setRiddleAttempt] = useState(0);
  const [riddleFeedback, setRiddleFeedback] = useState<string | null>(null);
  const [riddlePool, setRiddlePool] = useState<GipfelRiddle[]>(() => buildRiddlePool([], 'gipfel'));
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [lastFinishMs, setLastFinishMs] = useState<number | null>(null);

  // Lernstoff einmalig nachladen für optionale Rätseltore
  useEffect(() => {
    if (!riddlesEnabled || !loadLearnItems) return;
    let cancelled = false;
    void loadLearnItems()
      .then((items) => {
        if (!cancelled && items.length > 0) {
          setRiddlePool(buildRiddlePool(items, 'gipfel'));
        }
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
      setBestGhost(loadStoredGhost(nextId));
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
    (run: GhostRun) => {
      setLastFinishMs(run.durationMs);
      const better = isBetterGhostRun(run, bestGhost);
      if (better) {
        saveStoredGhost(course.id, run);
        setBestGhost(run);
        setIsNewRecord(true);
      } else {
        setIsNewRecord(false);
      }
      setShowFinishModal(true);
    },
    [bestGhost, course.id],
  );

  const handleOpenGatePrompt = useCallback((gate: GipfelRiddleGateSpec) => {
    setRiddleAttempt((a) => a + 1);
    setRiddleFeedback(null);
    setActiveGate(gate);
  }, []);

  const handleAnswerRiddle = useCallback(
    (index: number) => {
      if (!activeGate || !currentRiddle) return;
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
    [activeGate, currentRiddle, onSound],
  );

  // Tasten 1–4 im Rätseltor-Fenster
  useEffect(() => {
    if (!activeGate) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.code === 'Escape') {
        setActiveGate(null);
        return;
      }
      const match = /^Digit([1-4])$/.exec(ev.code);
      if (match) {
        ev.preventDefault();
        handleAnswerRiddle(Number(match[1]) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeGate, handleAnswerRiddle]);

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
  useHudKeys({ spec: GIPFEL_HUD, mode: 'laufen', onAction: onHudAction, enabled: !radialOpen && !activeGate });
  useHudPad({ spec: GIPFEL_HUD, mode: 'laufen', onAction: onHudAction, enabled: !radialOpen && !activeGate });
  const legend = useMemo(() => legendEntries(GIPFEL_HUD, 'laufen', device), [device]);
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
  const timeNote = `Zeit ${formatDurationMs(hud.finishedMs ?? hud.elapsedMs)}${bestGhost && !code ? ` · Bestzeit ${formatDurationMs(bestGhost.durationMs)}` : ''}`;

  return (
    <div className="gpf-shell">
      <header className="gpf-kopf" aria-label="Gipfelhüpfer-Steuerung">
        <div className="gpf-kopf-zeile">
          <button type="button" className="gpf-btn" onClick={onBack}>
            Zurück
          </button>
          <h1 className="gpf-title">{meta.name}</h1>

          <div className="gpf-group" role="group" aria-label="Kurse">
            {GIPFEL_COURSE_ORDER.map((id) => {
              const c = GIPFEL_COURSES[id];
              return (
                <button
                  key={id}
                  type="button"
                  className="gpf-btn"
                  data-course-btn={id}
                  aria-pressed={courseId === id}
                  onClick={() => selectCourse(id)}
                >
                  {c.name}
                </button>
              );
            })}
          </div>

          <div className="gpf-group" role="group" aria-label="Kameramodus">
            {meta.cameras.map((mode) => (
              <button
                key={mode}
                type="button"
                className="gpf-btn"
                data-camera={mode}
                aria-pressed={cameraMode === mode}
                onClick={() => setCameraMode(mode)}
              >
                {CAMERA_LABELS[mode]}
              </button>
            ))}
          </div>

          <div className="gpf-group" role="group" aria-label="Optionen">
            <button
              type="button"
              className="gpf-btn"
              aria-pressed={riddlesEnabled}
              onClick={() => setRiddlesEnabled((v) => !v)}
            >
              Rätseltore
            </button>
            <button
              type="button"
              className="gpf-btn"
              aria-pressed={quality === 'schoen'}
              onClick={() => setQuality((q) => (q === 'einfach' ? 'schoen' : 'einfach'))}
            >
              {quality === 'schoen' ? 'Figur: Rund' : 'Figur: Hart'}
            </button>
            <button
              type="button"
              className="gpf-btn"
              aria-pressed={forceTouch}
              onClick={() => setForceTouch((v) => !v)}
            >
              Touch
            </button>
            <button type="button" className="gpf-btn gpf-btn-accent" onClick={handleReset}>
              Neu starten
            </button>
          </div>

          {(onCreateRoom || code) && (
            <div className="gpf-group" role="group" aria-label="Mehrspieler">
              {!code ? (
                <>
                  {onCreateRoom && (
                    <button
                      type="button"
                      className="gpf-btn"
                      data-action="create-room"
                      disabled={roomBusy}
                      onClick={onCreateRoom}
                    >
                      {roomBusy ? 'Erstelle...' : 'Online-Raum'}
                    </button>
                  )}
                  {onJoinRoom && (
                    <button type="button" className="gpf-btn" data-action="join-room" onClick={onJoinRoom}>
                      Beitreten
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span className="gpf-room-code" aria-label="Raumcode">
                    {code}
                  </span>
                  <span className="gpf-netz" role="status">
                    {roomState?.status === 'open'
                      ? `${hud.isHost ? 'Host' : 'Mitspieler'} · Spieler: ${(hud.peerCount ?? 0) + 1} · ${netModeLabel(hud.netMode)}`
                      : roomState?.status === 'gone'
                        ? 'Raum nicht gefunden'
                        : 'Verbinde …'}
                  </span>
                  {onCopyRoom && (
                    <button type="button" className="gpf-btn" data-action="copy-room" onClick={onCopyRoom}>
                      {copied ? 'Kopiert!' : 'Link kopieren'}
                    </button>
                  )}
                  {onLeaveRoom && (
                    <button type="button" className="gpf-btn" data-action="leave-room" onClick={onLeaveRoom}>
                      Raum verlassen
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

      </header>

      <div className="gpf-viewport">
        <GipfelStage
          course={course}
          playerFigure={playerFigure}
          cameraMode={cameraMode}
          quality={quality}
          riddlesEnabled={riddlesEnabled}
          forceTouch={forceTouch}
          resetNonce={resetNonce}
          paused={Boolean(activeGate)}
          bestGhost={bestGhost}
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
          onHostCourseSwitch={(id) => {
            if (isGipfelCourseId(id)) selectCourse(id, false);
          }}
          onSound={onSound}
          {...(onGameEvent ? { onGameEvent } : {})}
          reaction={reaction}
          touchPlacement={placement}
          inputSuspended={radialOpen}
        />

        <HudRoot
          spec={GIPFEL_HUD}
          mode="laufen"
          touch={touchShown}
          onPlaced={setPlacement}
          widgets={{
            goal: <GoalChip title={`Ziel: Gipfel ${course.name}`} note={timeNote} />,
            status: <StatusBars bars={[{ id: 'sterne', label: 'Sterne', value: hud.score, max: hud.totalStars, tone: 'good' }]} />,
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

        {activeGate && currentRiddle && (
          <div className="gpf-overlay" role="dialog" aria-modal="true" aria-label={activeGate.label}>
            <div className="bub-game-panel gpf-modal">
              <div className="gpf-modal-head">
                <h2 className="gpf-modal-title">{activeGate.label}</h2>
                {currentRiddle.sourceLabel && <span className="gpf-modal-badge">{currentRiddle.sourceLabel}</span>}
              </div>
              <div className="gpf-modal-question">
                <MathText text={currentRiddle.question} />
              </div>
              <div className="gpf-riddle-grid">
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

        {showFinishModal && (
          <div className="gpf-overlay" role="dialog" aria-modal="true" aria-label="Gipfel erreicht">
            <div className="bub-game-panel gpf-modal">
              <div className="gpf-modal-head">
                <h2 className="gpf-modal-title">Gipfel erreicht: {course.name}</h2>
                {isNewRecord && <span className="gpf-modal-badge">Neue Bestzeit!</span>}
              </div>
              <div>
                <p>
                  Laufzeit: <strong>{formatDurationMs(lastFinishMs)}</strong> · Sterne:{' '}
                  <strong>
                    {hud.score} / {hud.totalStars}
                  </strong>
                </p>
                {bestGhost && !code && (
                  <p>Gespeicherte Bestzeit für diesen Kurs: {formatDurationMs(bestGhost.durationMs)} (Geist folgt beim nächsten Lauf).</p>
                )}
              </div>
              {finishes.length > 0 && (
                <div>
                  <strong>Zieleinlauf:</strong>
                  <ol className="gpf-rank-list">
                    {finishes.map((rec) => (
                      <li key={rec.by}>
                        {rec.name ?? rec.by}: {formatDurationMs(rec.timeMs)} ({rec.stars} Sterne)
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <div className="gpf-modal-actions">
                <button type="button" className="bub-game-button" onClick={() => setShowFinishModal(false)}>
                  Weiter umschauen
                </button>
                <button type="button" className="bub-game-button" onClick={handleReset}>
                  Nochmal laufen
                </button>
                <button
                  type="button"
                  className="bub-game-button bub-game-button-primary"
                  onClick={() => selectCourse(nextCourseId)}
                >
                  Nächster Kurs: {GIPFEL_COURSES[nextCourseId].name}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/*
 * Lazy-geladene 3D-Bühne & Spieloberfläche für „Sammelfieber“ (#1690, Vorhaben #1611).
 * Die Simulation (`worldModule`) ist rein und läuft hier im Festzeitschritt; die Bühne verbindet
 * WorldInputManager, WorldTouchControls, WorldCameraRig, AvatarRig3D, W5-Voxel-Gelände und
 * WorldNet (`MeshHostTransport`, 2–8 Spieler). Kein Rapier nötig: Bewegung und Hüpfen sind reine Logik.
 */
import {
  DEFAULT_FIGURE,
  figureFromSeed,
  parsePlayerFigure,
  type FigureSpec,
} from '@brett-und-blatt/engine';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import type { SoundName } from '@brett-und-blatt/ui';
import {
  AvatarRig3D,
  MeshHostTransport,
  WORLD_POSE_FLAG_GROUNDED,
  WORLD_POSE_FLAG_SPRINT,
  WORLD_POSE_FLAG_WAVE,
  WorldCameraRig,
  WorldPushGuard,
  WorldInputManager,
  WorldTouchControls,
  advanceFixedLoop,
  buildVoxelBoxes,
  createFixedLoop,
  decodePushPayload,
  emptyWorldInput,
  encodePushPayload,
  isPushPayload,
  type AvatarPoseRefState,
  type BuiltVoxelObject,
  type FixedLoopState,
  type WorldCameraMode,
  type WorldCameraTarget,
  type WorldContext,
  type WorldContextMetrics,
  type WorldInput,
  type WorldNetChannelMode,
  type WorldRoomBridge,
  VoiceMarks,
} from '@brett-und-blatt/welt3d';
import { ownReactionClip, type WorldReaction } from '@brett-und-blatt/welt3d/light';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Light, Object3D as ThreeObject3D, type Group, type InstancedMesh, type Object3D } from 'three';
import {
  ARENA_HALF,
  BASE_RADIUS,
  CARRY_CAP,
  ROUND_DURATION_MS,
  STAR_THRESHOLDS,
  buildDecorBoxes,
  buildField,
  buildGroundBoxes,
  buildMechanicBoxes,
  buildObstacleBoxes,
  type Field,
} from '../field';
import { meta } from '../meta';
import {
  BOT_SEND_INTERVAL_MS,
  SAMMEL_WORLD_BOUNDS,
  applyBotWire,
  botsToWire,
  ghostsToSeeds,
  isAcceptableSammelEvent,
  isValidSammelEvent,
  stepBotGhost,
  type BotGhost,
  isValidSammelSnapshot,
  mergeSammelSnapshot,
  snapshotFromState,
  type SammelNetSnapshot,
  type SammelWireEvent,
} from '../net';
import {
  adoptBots,
  applyIncomingShove,
  applySammelEvent,
  carriedValue,
  dropBots,
  isBotId,
  createSammelState,
  itemSpot,
  resetRound,
  worldModule,
  type SammelEvent,
  type SammelState,
} from '../world';
import { SammelMechanics } from './Mechanics';
import './sammelfieber.css';

function writeWindowWorldContext(ctx?: WorldContext): void {
  const win = window as unknown as { __worldContext?: WorldContext };
  if (ctx) win.__worldContext = ctx;
  else delete win.__worldContext;
}

interface SammelNetDiagnostics {
  localMemberId: string;
  hostMemberId: string | null;
  isHost: boolean;
  peers: readonly string[];
  mode: WorldNetChannelMode;
  teamScore: number;
  elapsedMs: number;
  remotePlayers: Readonly<Record<string, { pos: readonly [number, number, number]; clip: string }>>;
  /** Sichtbare Bots (Host: simuliert, Gast: nach Meldung des Hosts) mit Anzeige-Stelle. */
  bots: Readonly<Record<string, { x: number; z: number }>>;
  botsSimulated: number;
}

function writeWindowWorldNet(diag?: SammelNetDiagnostics): void {
  const win = window as unknown as { __worldNet?: SammelNetDiagnostics };
  if (diag) win.__worldNet = diag;
  else delete win.__worldNet;
}

export interface SammelRoomInfo {
  status: string;
  you: string | null;
  room: RoomMessage | null;
}

export interface SammelRoomConnection {
  send(message: ClientMessage): void;
  subscribe(listener: () => void): () => void;
  getState(): { room: RoomMessage | null };
  onRtc(listener: (message: { from: string; signal: RtcSignal }) => void): () => void;
  onWorldPose(listener: (message: { from: string; packet: string }) => void): () => void;
  onWorldEvent(listener: (message: { from: string; payload: string }) => void): () => void;
  leave?(): void;
}

export interface SammelHudSnapshot {
  teamScore: number;
  stars: number;
  elapsedMs: number;
  carryCount: number;
  carryValue: number;
  phase: 'play' | 'done';
  fps: number;
  drawCalls: number;
  triangles: number;
  lights: number;
  warnings: string[];
  isHost?: boolean;
  peerCount?: number;
  netMode?: WorldNetChannelMode;
  /** Bots, die gerade zu sehen sind (Solo, als Host oder nach Meldung des Hosts). */
  botCount: number;
}

const INITIAL_HUD: SammelHudSnapshot = {
  teamScore: 0,
  stars: 0,
  elapsedMs: 0,
  carryCount: 0,
  carryValue: 0,
  phase: 'play',
  fps: 0,
  drawCalls: 0,
  triangles: 0,
  lights: 3,
  warnings: [],
  botCount: 0,
};

const CAMERA_LABELS: Readonly<Record<WorldCameraMode, string>> = {
  side25d: '2.5D-Seite',
  third: '3D-Verfolger',
  first: 'Ego-Sicht',
  topdown: 'Draufsicht',
  vrDiorama: 'VR-Diorama',
};

function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function netModeLabel(mode: WorldNetChannelMode | undefined): string {
  if (mode === 'webrtc') return 'direkt (WebRTC)';
  if (mode === 'fallback') return 'Relais (10 Hz)';
  return 'wartet';
}

function budgetWarnings(m: WorldContextMetrics): string[] {
  const out: string[] = [];
  if (m.lights > 4) out.push(`Zu viele Lichter (${m.lights})`);
  if (m.drawCalls > 100) out.push(`Zu viele Zeichenaufrufe (${m.drawCalls})`);
  if (m.triangles > 150_000) out.push(`Zu viele Dreiecke (${m.triangles})`);
  return out;
}

function hashMemberSeed(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function resolveRemoteFigureSpec(figureText: string | undefined, name: string, id: string): FigureSpec {
  return parsePlayerFigure(figureText) ?? figureFromSeed(`${name}/${id}`) ?? DEFAULT_FIGURE;
}

function neutralPose(x: number, z: number): AvatarPoseRefState {
  return { pos: [x, 0, z], vel: [0, 0, 0], yaw: 0, grounded: true, action: null, clip: 'stehen' };
}

function VoxelGroup({ id, boxes }: { id: string; boxes: ReturnType<typeof buildGroundBoxes> }) {
  const built = useMemo<BuiltVoxelObject>(() => buildVoxelBoxes(id, boxes, { mode: 'merged', outline: false }), [id, boxes]);
  useEffect(() => () => built.dispose(), [built]);
  return <primitive object={built.group} />;
}

interface ControllerProps {
  manager: WorldInputManager;
  cameraMode: WorldCameraMode;
  stateRef: RefObject<SammelState>;
  loopRef: RefObject<FixedLoopState>;
  localPoseRef: RefObject<AvatarPoseRefState>;
  getBotPoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  ghostsRef: RefObject<Map<string, BotGhost>>;
  onBotIds: (ids: readonly string[]) => void;
  getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  brezelInstRef: RefObject<InstancedMesh | null>;
  goldInstRef: RefObject<InstancedMesh | null>;
  transportRef: RefObject<MeshHostTransport<SammelWireEvent, SammelNetSnapshot> | null>;
  snapshotRevRef: RefObject<number>;
  field: Field;
  onHudUpdate: (hud: SammelHudSnapshot) => void;
  onCycleCamera: () => void;
  onCameraChange: (mode: WorldCameraMode) => void;
  onSound?: ((name: SoundName) => void) | undefined;
  onGameEvent?: ((name: string) => void) | undefined;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
}

function SammelController({
  manager,
  cameraMode,
  stateRef,
  loopRef,
  localPoseRef,
  reaction = null,
  getBotPoseRef,
  ghostsRef,
  onBotIds,
  getRemotePoseRef,
  cameraTargetRef,
  brezelInstRef,
  goldInstRef,
  transportRef,
  snapshotRevRef,
  field,
  onHudUpdate,
  onCycleCamera,
  onCameraChange,
  onSound,
  onGameEvent,
}: ControllerProps) {
  const { gl, scene } = useThree();
  const reactionRef = useRef(reaction);
  reactionRef.current = reaction;
  const latchJumpRef = useRef(false);
  const latchPrimaryRef = useRef(false);
  const latchActionRef = useRef(false);
  const clockRef = useRef(0);
  const hudTimerRef = useRef(0);
  const fpsRef = useRef({ frames: 0, sec: 0, fps: 60 });
  const lightCountRef = useRef(3);
  const lastPoseSentRef = useRef(-1);
  const lastClipSentRef = useRef('');
  const lastBotSendRef = useRef(-1);
  const botSigRef = useRef('');
  const dummyRef = useRef(new ThreeObject3D());

  useEffect(() => {
    let lights = 0;
    scene.traverse((obj) => {
      if (obj instanceof Light) lights += 1;
    });
    lightCountRef.current = lights;
  }, [scene]);

  useFrame((_, rawDt) => {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 1 / 60;
    clockRef.current += dt;
    if (gl.xr.isPresenting && cameraMode !== 'vrDiorama') onCameraChange('vrDiorama');

    const sample = manager.sample(dt);
    if (sample.input.secondaryPressed) onCycleCamera();
    if (sample.input.jumpPressed) latchJumpRef.current = true;
    if (sample.input.primaryPressed) latchPrimaryRef.current = true;
    if (sample.input.actionPressed) latchActionRef.current = true;

    const transport = transportRef.current;
    const actor = transport?.localMemberId ?? 'p0';
    let state = stateRef.current;
    if (state.camera !== cameraMode) state = { ...state, camera: cameraMode };

    // Figuren anderer Geräte: für weiche Kollision und Stöße (Hecht, Anrennen) zählen ihre interpolierten Posen.
    const remoteSamples = transport ? transport.sampleRemotePoses(Date.now()) : null;
    if (remoteSamples) {
      state = {
        ...state,
        neighbors: [...remoteSamples].map(([id, r]) => ({ id, pos: [r.pos[0], r.pos[1], r.pos[2]], vel: [r.vel[0], r.vel[1], r.vel[2]] })),
      };
    }

    const result = advanceFixedLoop(loopRef.current, dt, (fixedDt) => {
      const input: WorldInput = {
        ...emptyWorldInput(),
        ...sample.input,
        jumpPressed: latchJumpRef.current,
        primaryPressed: latchPrimaryRef.current,
        secondaryPressed: false,
        actionPressed: latchActionRef.current,
      };
      latchJumpRef.current = false;
      latchPrimaryRef.current = false;
      latchActionRef.current = false;
      const step = worldModule.step(state, new Map([['p0', input]]), fixedDt);
      state = step.state;
      for (const ev of step.events) {
        if (ev.type === 'pickup' || ev.type === 'deliver') {
          const mine = ev.by === 'p0';
          const hostedBot = Boolean(transport?.isHost) && isBotId(ev.by);
          if (mine) {
            onSound?.(ev.type === 'pickup' ? 'punkte-sammeln' : 'stapel-fertig');
            if (ev.type === 'deliver') onGameEvent?.('delivered');
          }
          if (mine && transport) {
            snapshotRevRef.current += 1;
            transport.sendEvent({ ...ev, by: actor });
          } else if (hostedBot && transport) {
            snapshotRevRef.current += 1;
            transport.sendEvent(ev);
          }
        } else if (ev.type === 'drop') {
          // Gestolpert: das Stück liegt wieder auf dem Feld; alle anderen erfahren, wo.
          const hostedBot = Boolean(transport?.isHost) && isBotId(ev.by);
          if (transport && (ev.by === 'p0' || hostedBot)) {
            snapshotRevRef.current += 1;
            transport.sendEvent(ev.by === 'p0' ? { ...ev, by: actor } : ev);
          }
        } else if (ev.type === 'shove') {
          // Eine Figur eines anderen Geräts getroffen: das Opfer rechnet den Stoß selbst (Raum und Transport prüfen ihn).
          transport?.sendEventTo(ev.to, encodePushPayload({ toId: ev.to, dir: ev.dir, strength: ev.strength, seq: ev.seq }));
        } else if (ev.type === 'finish') {
          onSound?.('sieg');
          if (transport?.isHost) transport.sendEvent({ ...ev, by: actor });
        }
      }
    });
    loopRef.current = result.loop;
    stateRef.current = state;

    // Posen für Figuren und Kamera
    const local = state.players.find((p) => p.id === 'p0');
    if (local) {
      const lp = localPoseRef.current;
      lp.pos = [local.pos[0], local.pos[1], local.pos[2]];
      lp.vel = [local.vel[0], local.vel[1], local.vel[2]];
      lp.yaw = local.yaw;
      lp.grounded = local.grounded;
      lp.motion = { ...local.motion, vel: local.vel, grounded: local.grounded };
      lp.action = local.anim.overClip;
      // Eigene Reaktion (#1585): ersetzt den Clip der Figur; der Clip wird unten mitgesendet.
      lp.clip = ownReactionClip(reactionRef.current, Date.now(), {
        speedXZ: Math.hypot(local.vel[0], local.vel[2]),
        grounded: local.grounded,
      });
      cameraTargetRef.current = {
        pos: lp.pos,
        vel: lp.vel,
        yaw: sample.input.lookYaw,
        pitch: Math.max(-0.9, Math.min(0.85, sample.lookPitch)),
      };
    }
    const nowMs = Date.now();
    const shownBots: Record<string, { x: number; z: number }> = {};
    const botIds: string[] = [];
    let botsSimulated = 0;
    for (const p of state.players) {
      if (!p.bot) continue;
      botsSimulated += 1;
      botIds.push(p.id);
      shownBots[p.id] = { x: p.pos[0], z: p.pos[2] };
      getBotPoseRef(p.id).current = {
        pos: [p.pos[0], p.pos[1], p.pos[2]],
        vel: [p.vel[0], p.vel[1], p.vel[2]],
        yaw: p.yaw,
        grounded: p.grounded,
        action: null,
      };
    }
    if (transport && botsSimulated === 0) {
      // Gast: Bots kommen als Meldung des Hosts und werden fortgeschrieben.
      for (const g of [...ghostsRef.current.values()].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        const at = stepBotGhost(g, nowMs, dt);
        botIds.push(g.id);
        shownBots[g.id] = at;
        getBotPoseRef(g.id).current = {
          pos: [at.x, 0, at.z],
          vel: [g.vx, 0, g.vz],
          yaw: g.yaw,
          grounded: true,
          action: null,
        };
      }
    }
    if (transport) {
      const sig = botIds.join(',');
      if (sig !== botSigRef.current) {
        botSigRef.current = sig;
        onBotIds(botIds);
      }
      if (transport.isHost && botsSimulated > 0 && clockRef.current - lastBotSendRef.current >= BOT_SEND_INTERVAL_MS / 1000) {
        lastBotSendRef.current = clockRef.current;
        transport.sendEvent({ type: 'bots', by: actor, list: botsToWire(state) });
      }
    }

    // Sammelstücke (je Art ein InstancedMesh): drehen, eingesammelte auf Größe 0 setzen
    const dummy = dummyRef.current;
    let bi = 0;
    let gi = 0;
    for (const it of field.items) {
      const st = state.items.find((s) => s.id === it.id);
      const alive = st?.alive ?? false;
      const spot = (st && itemSpot(field, st)) ?? { x: it.x, z: it.z, y: it.y ?? 0 };
      dummy.position.set(spot.x, spot.y + 0.55 + Math.sin(clockRef.current * 3 + it.x) * 0.1, spot.z);
      dummy.rotation.set(it.kind === 'brezel' ? Math.PI / 2 : 0, clockRef.current * 2.1, 0);
      dummy.scale.setScalar(alive ? 1 : 0);
      dummy.updateMatrix();
      if (it.kind === 'gold') goldInstRef.current?.setMatrixAt(gi++, dummy.matrix);
      else brezelInstRef.current?.setMatrixAt(bi++, dummy.matrix);
    }
    if (brezelInstRef.current) brezelInstRef.current.instanceMatrix.needsUpdate = true;
    if (goldInstRef.current) goldInstRef.current.instanceMatrix.needsUpdate = true;

    // WorldNet: eigene Pose senden, fremde Posen übernehmen
    const remotes: { id: string; pos: readonly [number, number, number]; clip: string }[] = [];
    if (transport && local) {
      const clipNow = localPoseRef.current.clip || local.anim.clip;
      let flags = local.grounded ? WORLD_POSE_FLAG_GROUNDED : 0;
      if (sample.input.sprintHeld) flags |= WORLD_POSE_FLAG_SPRINT;
      if (local.anim.overClip === 'winken') flags |= WORLD_POSE_FLAG_WAVE;
      const moving = Math.hypot(local.vel[0], local.vel[1], local.vel[2]) > 0.05;
      if (moving || clipNow !== lastClipSentRef.current || clockRef.current - lastPoseSentRef.current >= 0.25) {
        lastPoseSentRef.current = clockRef.current;
        lastClipSentRef.current = clipNow;
        transport.sendPose({ seat: 0, pos: local.pos, vel: local.vel, yaw: local.yaw, clip: clipNow, flags, seq: 0 });
      }
      for (const [id, remote] of remoteSamples ?? []) {
        const ref = getRemotePoseRef(id);
        ref.current = { pos: remote.pos, vel: remote.vel, yaw: remote.yaw, grounded: remote.grounded, action: remote.action, clip: remote.clip };
        remotes.push({ id, pos: remote.pos, clip: remote.clip });
      }
      writeWindowWorldNet({
        localMemberId: transport.localMemberId,
        hostMemberId: transport.hostMemberId,
        isHost: transport.isHost,
        peers: [...transport.peers],
        mode: transport.getPrimaryMode(),
        teamScore: state.teamScore,
        elapsedMs: Math.round(state.elapsedMs),
        remotePlayers: Object.fromEntries(remotes.map((r) => [r.id, { pos: r.pos, clip: r.clip }])),
        bots: shownBots,
        botsSimulated,
      });
    }

    // Leistungsdaten & Agenten-Kontext
    fpsRef.current.frames += 1;
    fpsRef.current.sec += rawDt;
    if (fpsRef.current.sec >= 0.4) {
      fpsRef.current.fps = Math.round(fpsRef.current.frames / fpsRef.current.sec);
      fpsRef.current.frames = 0;
      fpsRef.current.sec = 0;
    }
    const metrics: WorldContextMetrics = {
      fps: fpsRef.current.fps,
      drawCalls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      lights: lightCountRef.current,
    };
    const ctx = worldModule.contextOf(state, 'p0');
    writeWindowWorldContext({
      ...ctx,
      nearbyObjects: [
        ...ctx.nearbyObjects,
        ...remotes.map((r) => ({
          id: `player:${r.id}`,
          kind: 'player' as const,
          pos: r.pos,
          dist: local ? Math.hypot(local.pos[0] - r.pos[0], local.pos[1] - r.pos[1], local.pos[2] - r.pos[2]) : 0,
        })),
      ],
      metrics,
    });

    hudTimerRef.current += rawDt;
    if (hudTimerRef.current >= 0.25) {
      hudTimerRef.current = 0;
      onHudUpdate({
        teamScore: state.teamScore,
        stars: state.stars,
        elapsedMs: Math.round(state.elapsedMs),
        carryCount: local?.carry.length ?? 0,
        carryValue: local ? carriedValue(field, local) : 0,
        phase: state.phase,
        fps: metrics.fps,
        drawCalls: metrics.drawCalls,
        triangles: metrics.triangles,
        lights: metrics.lights,
        warnings: budgetWarnings(metrics),
        botCount: botIds.length,
        ...(transport ? { isHost: transport.isHost, peerCount: transport.peers.length, netMode: transport.getPrimaryMode() } : {}),
      });
    }
  });

  return null;
}

export interface SammelStageProps {
  seed: string;
  bots: number;
  playerFigure: FigureSpec;
  cameraMode: WorldCameraMode;
  quality: Figure3dQuality;
  forceTouch: boolean;
  resetNonce: number;
  connection?: SammelRoomConnection | null;
  roomState?: SammelRoomInfo | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onCameraChange: (mode: WorldCameraMode) => void;
  onCycleCamera: () => void;
  onRestart: () => void;
  onHudUpdate: (hud: SammelHudSnapshot) => void;
  onSound?: (name: SoundName) => void;
  onGameEvent?: (name: string) => void;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
}

interface RemoteMemberAvatar {
  id: string;
  name: string;
  spec: FigureSpec;
}

export function SammelStage({
  seed,
  bots,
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
  onCycleCamera,
  onRestart,
  onHudUpdate,
  onSound,
  onGameEvent,
  reaction = null,
}: SammelStageProps) {
  const stageHostRef = useRef<HTMLDivElement>(null);
  const dioramaGroupRef = useRef<Group>(null);
  const terrainGroupRef = useRef<Group>(null);
  const obstaclesRef = useRef<readonly Object3D[] | null>(null);
  const field = useMemo(() => buildField(seed), [seed]);

  const online = Boolean(connection);
  const transportRef = useRef<MeshHostTransport<SammelWireEvent, SammelNetSnapshot> | null>(null);
  // Online ändert eine neue Bot-Zahl nur über „Neue Runde“ (resetNonce), damit eine Host-Übernahme nichts zurücksetzt.
  const stateKey = `${seed}|${online ? 'online' : bots}|${resetNonce}`;
  const stateKeyRef = useRef('');
  /** Bots, die dieses Gerät simuliert: Solo alle, online nur als Host. */
  const simulatedBots = (): number => (!online ? bots : transportRef.current?.isHost ? bots : 0);
  const stateRef = useRef<SammelState>(createSammelState(1, { bots: simulatedBots(), camera: cameraMode }, seed));
  const loopRef = useRef<FixedLoopState>(createFixedLoop());
  const ghostsRef = useRef(new Map<string, BotGhost>());
  const botsRef = useRef(bots);
  botsRef.current = bots;
  if (stateKeyRef.current !== stateKey) {
    stateKeyRef.current = stateKey;
    stateRef.current = createSammelState(1, { bots: simulatedBots(), camera: cameraMode }, seed);
    loopRef.current = createFixedLoop();
    ghostsRef.current.clear();
  }
  const snapshotRevRef = useRef(0);

  const localPoseRef = useRef<AvatarPoseRefState>(neutralPose(0, 0));
  const botPoseRefs = useRef(new Map<string, RefObject<AvatarPoseRefState>>());
  const getBotPoseRef = useCallback((id: string): RefObject<AvatarPoseRefState> => {
    let ref = botPoseRefs.current.get(id);
    if (!ref) {
      ref = { current: neutralPose(0, 0) };
      botPoseRefs.current.set(id, ref);
    }
    return ref;
  }, []);
  const soloBotIds = useMemo(() => Array.from({ length: online ? 0 : bots }, (_, i) => `b${i}`), [bots, online]);
  const [netBotIds, setNetBotIds] = useState<readonly string[]>([]);
  const botIds = online ? netBotIds : soloBotIds;
  const botSpecs = useMemo(
    () => botIds.map((id) => ({ id, spec: figureFromSeed(`${seed}/${id}`) })),
    [botIds, seed],
  );
  const cameraTargetRef = useRef<WorldCameraTarget>({ pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0 });
  const brezelInstRef = useRef<InstancedMesh | null>(null);
  const goldInstRef = useRef<InstancedMesh | null>(null);
  const brezelCount = field.items.filter((i) => i.kind === 'brezel').length;
  const goldCount = field.items.length - brezelCount;

  const remotePoseRefs = useRef(new Map<string, RefObject<AvatarPoseRefState>>());
  const [remoteMembers, setRemoteMembers] = useState<readonly RemoteMemberAvatar[]>([]);
  const lastRemoteSigRef = useRef('');
  const latestRoomRef = useRef<RoomMessage | null>(null);
  latestRoomRef.current = roomState?.room ?? null;
  const you = roomState?.you ?? null;

  const getRemotePoseRef = useCallback((id: string): RefObject<AvatarPoseRefState> => {
    let ref = remotePoseRefs.current.get(id);
    if (!ref) {
      ref = { current: neutralPose(0, 0) };
      remotePoseRefs.current.set(id, ref);
    }
    return ref;
  }, []);

  const syncRemoteAvatars = useCallback((room: RoomMessage | null, youId: string | null) => {
    if (!room || !youId) {
      if (lastRemoteSigRef.current !== '') {
        lastRemoteSigRef.current = '';
        setRemoteMembers([]);
      }
      return;
    }
    const nowMs = Date.now();
    const visible = room.members.filter(
      (m) => m.id !== youId && m.connected && Boolean(m.world) && !(typeof m.hiddenUntil === 'number' && m.hiddenUntil > nowMs),
    );
    const sig = visible.map((m) => `${m.id}:${m.name}:${m.figure ?? ''}`).join('|');
    if (sig === lastRemoteSigRef.current) return;
    lastRemoteSigRef.current = sig;
    const activeIds = new Set(visible.map((m) => m.id));
    for (const key of [...remotePoseRefs.current.keys()]) if (!activeIds.has(key)) remotePoseRefs.current.delete(key);
    setRemoteMembers(visible.map((m) => ({ id: m.id, name: m.name, spec: resolveRemoteFigureSpec(m.figure, m.name, m.id) })));
  }, []);

  const onRestartRef = useRef(onRestart);
  onRestartRef.current = onRestart;

  // WorldNet aufbauen, sobald ein Online-Raum offen ist.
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
    // `<StrictMode>` mountet doppelt: 0-ms-Macrotask schützt den ersten WebRTC-Aufbau.
    const startTimer = window.setTimeout(() => {
      if (cancelled) return;
      const bridge: WorldRoomBridge = {
        send: (msg) => connection.send(msg),
        onRtc: (handler) => connection.onRtc((m) => handler({ from: m.from, signal: m.signal })),
        onWorldPose: (handler) => connection.onWorldPose((m) => handler({ from: m.from, packet: m.packet })),
        onWorldEvent: (handler) => connection.onWorldEvent((m) => handler({ from: m.from, payload: m.payload })),
      };
      const transport = new MeshHostTransport<SammelWireEvent, SammelNetSnapshot>({
        bridge,
        localMemberId: you,
        serverUrl: iceServerUrl,
        forceFallback: Boolean(forceFallback),
        plausibility: { bounds: SAMMEL_WORLD_BOUNDS },
        eventFilter: (from, event, hostId) => isAcceptableSammelEvent(from, event, hostId),
        // Stöße: der Wächter prüft Form, Entfernung, Stärke und Takt, bevor sie das Opfer erreichen.
        pushGuard: new WorldPushGuard(),
        localPositionProvider: () => stateRef.current.players.find((p) => p.id === 'p0')?.pos ?? null,
        snapshotProvider: () => snapshotFromState(stateRef.current, snapshotRevRef.current),
      });
      transportRef.current = transport;

      const offEvent = transport.onEvent((from, ev) => {
        if (isPushPayload(ev)) {
          // Ein anderer Spieler hat mich geschubst: ich rechne den Stoß selbst (Stolpern, ggf. ein Stück fallen lassen).
          const push = decodePushPayload(ev);
          if (!push || push.toId !== transport.localMemberId) return;
          const hit = applyIncomingShove(stateRef.current, 'p0', { fromId: from, dir: push.dir, strength: push.strength });
          if (!hit.applied) return;
          stateRef.current = hit.state;
          for (const out of hit.events) {
            if (out.type === 'drop') {
              snapshotRevRef.current += 1;
              transport.sendEvent({ ...out, by: transport.localMemberId });
            }
          }
          return;
        }
        if (!isValidSammelEvent(ev)) return;
        if (ev.type === 'reset') {
          ghostsRef.current.clear();
          onRestartRef.current();
          return;
        }
        if (ev.type === 'bots') {
          // Nur Gäste zeigen Geister; der Host simuliert seine Bots selbst.
          if (!transport.isHost) applyBotWire(ghostsRef.current, ev.list, Date.now());
          return;
        }
        stateRef.current = applySammelEvent(stateRef.current, ev, transport.localMemberId);
        snapshotRevRef.current += 1;
      });
      const offSnapshot = transport.onSnapshot((_from, snap) => {
        if (!isValidSammelSnapshot(snap)) return;
        stateRef.current = mergeSammelSnapshot(stateRef.current, snap);
        snapshotRevRef.current = Math.max(snapshotRevRef.current, snap.rev);
      });

      // Host-Wechsel (#1713): Der neue Host übernimmt die Bots an der zuletzt gesehenen Stelle,
      // ein abgelöster Host gibt sie ab und zeigt sie wieder als Geister.
      let prevHost: string | null = null;
      const offHost = transport.onHostChange((hostId, isHost) => {
        const takeover = prevHost !== null && prevHost !== you;
        prevHost = hostId;
        if (isHost) {
          if (stateRef.current.players.some((p) => p.bot)) return;
          const seeds =
            takeover && ghostsRef.current.size > 0
              ? ghostsToSeeds(ghostsRef.current)
              : Array.from({ length: botsRef.current }, (_, i) => ({ id: `b${i}` }));
          stateRef.current = adoptBots(stateRef.current, seeds);
          ghostsRef.current.clear();
        } else if (stateRef.current.players.some((p) => p.bot)) {
          stateRef.current = dropBots(stateRef.current);
        }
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
      const offConn = connection.subscribe(() => syncNow(connection.getState().room));

      cleanup = () => {
        offConn();
        offEvent();
        offSnapshot();
        offHost();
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
  }, [connection, you, forceFallback, iceServerUrl, syncRemoteAvatars]);

  useEffect(() => {
    const room = roomState?.room ?? null;
    if (!room || !you) return;
    syncRemoteAvatars(room, you);
  }, [roomState?.room, you, syncRemoteAvatars]);

  // Neue Runde: der Host verteilt den Neustart an alle (Nachzügler holen den Stand per Snapshot).
  const firstNonceRef = useRef(resetNonce);
  useEffect(() => {
    if (firstNonceRef.current === resetNonce) return;
    firstNonceRef.current = resetNonce;
    const t = transportRef.current;
    if (t?.isHost) t.sendEvent({ type: 'reset', by: t.localMemberId });
  }, [resetNonce]);

  const manager = useMemo(() => new WorldInputManager({ onResetView: () => onRestartRef.current() }), []);

  useEffect(() => {
    const el = stageHostRef.current;
    if (!el) return;
    const detach = manager.attach(el);
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.code === 'KeyV') onCycleCamera();
      else if (ev.code === 'Digit1') onCameraChange('topdown');
      else if (ev.code === 'Digit2') onCameraChange('third');
      else if (ev.code === 'Digit3') onCameraChange('vrDiorama');
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      detach();
    };
  }, [manager, onCameraChange, onCycleCamera]);

  useEffect(() => {
    if (terrainGroupRef.current) obstaclesRef.current = [terrainGroupRef.current];
  }, [seed]);

  useEffect(() => {
    manager.setLookAngles(0, 0);
  }, [manager, stateKey]);

  useEffect(
    () => () => {
      writeWindowWorldContext(undefined);
      writeWindowWorldNet(undefined);
    },
    [],
  );

  const terrainBoxes = useMemo(
    () => [...buildGroundBoxes(), ...buildObstacleBoxes(field), ...buildMechanicBoxes(field), ...buildDecorBoxes(field)],
    [field],
  );

  return (
    <div
      ref={stageHostRef}
      className="sfv-stage"
      data-world-stage={meta.id}
      data-seed={seed}
      tabIndex={0}
      aria-label={`3D-Welt ${meta.name}`}
    >
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 16, 12], fov: 50, near: 0.1, far: 160 }}
        gl={{ antialias: quality === 'schoen', powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#bfe3f5']} />
        <fog attach="fog" args={['#cfe9f5', 40, 110]} />

        {/* Genau 3 Lichter (PERF_BUDGET <= 4). */}
        <ambientLight intensity={0.7} />
        <hemisphereLight args={['#fff7e4', '#6d7a55', 0.65]} />
        <directionalLight position={[10, 18, 8]} intensity={1.0} />

        <SammelController
          key={stateKey}
          manager={manager}
          cameraMode={cameraMode}
          stateRef={stateRef}
          loopRef={loopRef}
          localPoseRef={localPoseRef}
          getBotPoseRef={getBotPoseRef}
          ghostsRef={ghostsRef}
          onBotIds={setNetBotIds}
          getRemotePoseRef={getRemotePoseRef}
          cameraTargetRef={cameraTargetRef}
          brezelInstRef={brezelInstRef}
          goldInstRef={goldInstRef}
          transportRef={transportRef}
          snapshotRevRef={snapshotRevRef}
          field={field}
          onHudUpdate={onHudUpdate}
          onCycleCamera={onCycleCamera}
          onCameraChange={onCameraChange}
          onSound={onSound}
          onGameEvent={onGameEvent}
          reaction={reaction}
        />

        <WorldCameraRig
          mode={cameraMode}
          targetRef={cameraTargetRef}
          obstaclesRef={obstaclesRef}
          dioramaGroupRef={dioramaGroupRef}
          dioramaBounds={{ center: [0, 0.5, 0], span: ARENA_HALF * 2 + 4, tableCenter: [0, 0.85, 0], tableWidth: 2.3 }}
          config={{
            topdownDistance: 22,
            topdownPitch: -1.0,
            thirdDistance: 6,
            dioramaCenter: [0, 0.5, 0],
            dioramaDistance: 30,
          }}
        />

        <group ref={dioramaGroupRef}>
          <group ref={terrainGroupRef} name="sfv-terrain">
            <VoxelGroup id="sfv-gelaende" boxes={terrainBoxes} />
          </group>

          {/* Bewegte Teile: Drehbalken, Schiebetor, Bandpfeile, Aufwind */}
          <SammelMechanics field={field} stateRef={stateRef} />

          {/* Korb in der Mitte */}
          <group name="sfv-korb">
            <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[BASE_RADIUS - 0.2, 24]} />
              <meshToonMaterial color="#f3d9a0" />
            </mesh>
            <mesh position={[0, 0.4, 0]}>
              <cylinderGeometry args={[0.7, 0.55, 0.8, 10]} />
              <meshToonMaterial color="#a4682f" />
            </mesh>
            <mesh position={[0, 1.1, 0]}>
              <boxGeometry args={[0.08, 1.4, 0.08]} />
              <meshToonMaterial color="#6d4c2f" />
            </mesh>
            <mesh position={[0.28, 1.5, 0]}>
              <boxGeometry args={[0.5, 0.32, 0.05]} />
              <meshToonMaterial color="#d2562f" />
            </mesh>
          </group>

          {/* Sammelstücke: zwei Instanz-Gruppen halten die Zeichenaufrufe niedrig */}
          <instancedMesh
            key={`brezeln-${seed}`}
            ref={brezelInstRef}
            args={[undefined, undefined, brezelCount]}
            frustumCulled={false}
          >
            <torusGeometry args={[0.3, 0.12, 6, 10]} />
            <meshToonMaterial color="#c98644" emissive="#5a3410" emissiveIntensity={0.2} />
          </instancedMesh>
          <instancedMesh
            key={`gold-${seed}`}
            ref={goldInstRef}
            args={[undefined, undefined, goldCount]}
            frustumCulled={false}
          >
            <octahedronGeometry args={[0.42, 0]} />
            <meshToonMaterial color="#f5c23b" emissive="#d8961c" emissiveIntensity={0.4} />
          </instancedMesh>

          <AvatarRig3D spec={playerFigure} poseRef={localPoseRef} quality={quality} showPet outline={false} />
          {botSpecs.map(({ id, spec }) => (
            <AvatarRig3D
              key={id}
              spec={spec}
              poseRef={getBotPoseRef(id)}
              quality="einfach"
              showPet={false}
              bot
              outline={false}
              seed={hashMemberSeed(id)}
            />
          ))}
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
          <VoiceMarks selfPoseRef={localPoseRef} memberIds={remoteMembers.map((m) => m.id)} getPoseRef={getRemotePoseRef} />
        </group>
      </Canvas>

      <WorldTouchControls
        manager={manager}
        showLookStick={cameraMode === 'third'}
        actions={[
          { id: 'jump', label: 'Sprung' },
          { id: 'action', label: 'Hecht' },
          { id: 'secondary', label: 'Kamera' },
        ]}
        {...(forceTouch ? { forceShow: true } : {})}
      />
    </div>
  );
}

export interface SammelWorldViewProps {
  playerFigure: FigureSpec;
  code?: string;
  roomState?: SammelRoomInfo | null;
  connection?: SammelRoomConnection | null;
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
  onGameEvent?: (name: string) => void;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
}

const BOT_CHOICES = [0, 1, 2, 3, 5, 7] as const;

export function SammelWorldView({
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
  reaction = null,
}: SammelWorldViewProps) {
  const [cameraMode, setCameraMode] = useState<WorldCameraMode>('topdown');
  const [quality, setQuality] = useState<Figure3dQuality>('einfach');
  const [forceTouch, setForceTouch] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [botCount, setBotCount] = useState(1);
  const [hud, setHud] = useState<SammelHudSnapshot>(INITIAL_HUD);
  const [dismissedResult, setDismissedResult] = useState(false);

  const online = Boolean(code);
  const bots = botCount;
  const seedRef = useRef(`solo-${Math.floor(Math.random() * 1e6)}`);
  const seed = online ? `raum-${code}` : `${seedRef.current}-${resetNonce}`;

  // Nach einer Host-Übernahme zeigt die Auswahl die Bots, die der neue Host weiterführt.
  const wasHostRef = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (hud.isHost === undefined) return;
    if (hud.isHost && wasHostRef.current === false) setBotCount(Math.min(7, hud.botCount));
    wasHostRef.current = hud.isHost;
  }, [hud.isHost, hud.botCount]);

  const handleRestart = useCallback(() => {
    setResetNonce((n) => n + 1);
    setHud(INITIAL_HUD);
    setDismissedResult(false);
  }, []);

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) => meta.cameras[(meta.cameras.indexOf(prev) + 1) % meta.cameras.length] ?? 'topdown');
  }, []);

  const remainingMs = Math.max(0, ROUND_DURATION_MS - hud.elapsedMs);
  const done = hud.phase === 'done';
  const canRestart = !online || hud.isHost !== false;

  return (
    <div className="sfv-shell">
      <header className="sfv-hud" aria-label="Sammelfieber-Steuerung">
        <div className="sfv-hud-row">
          <button type="button" className="sfv-btn" onClick={onBack}>
            Zurück
          </button>
          <h1 className="sfv-title">{meta.name}</h1>

          <div className="sfv-group" role="group" aria-label="Kameramodus">
            {meta.cameras.map((mode) => (
              <button
                key={mode}
                type="button"
                className="sfv-btn"
                data-camera={mode}
                aria-pressed={cameraMode === mode}
                onClick={() => setCameraMode(mode)}
              >
                {CAMERA_LABELS[mode]}
              </button>
            ))}
          </div>

          <div className="sfv-group" role="group" aria-label="Optionen">
            {(!online || hud.isHost === true) && (
              <label className="sfv-btn sfv-select-label">
                Bots{' '}
                <select
                  className="sfv-select"
                  data-option="bots"
                  value={botCount}
                  onChange={(e) => {
                    setBotCount(Number(e.target.value));
                    handleRestart();
                  }}
                >
                  {BOT_CHOICES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              className="sfv-btn"
              aria-pressed={quality === 'schoen'}
              onClick={() => setQuality((q) => (q === 'einfach' ? 'schoen' : 'einfach'))}
            >
              {quality === 'schoen' ? 'Figur: Rund' : 'Figur: Hart'}
            </button>
            <button type="button" className="sfv-btn" aria-pressed={forceTouch} onClick={() => setForceTouch((v) => !v)}>
              Touch
            </button>
            {canRestart && (
              <button type="button" className="sfv-btn sfv-btn-accent" data-action="restart" onClick={handleRestart}>
                Neue Runde
              </button>
            )}
          </div>

          {(onCreateRoom || code) && (
            <div className="sfv-group" role="group" aria-label="Mehrspieler">
              {!code ? (
                <>
                  {onCreateRoom && (
                    <button type="button" className="sfv-btn" data-action="create-room" disabled={roomBusy} onClick={onCreateRoom}>
                      {roomBusy ? 'Erstelle...' : 'Online-Raum'}
                    </button>
                  )}
                  {onJoinRoom && (
                    <button type="button" className="sfv-btn" data-action="join-room" onClick={onJoinRoom}>
                      Beitreten
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span className="sfv-room-code" aria-label="Raumcode">
                    {code}
                  </span>
                  {onCopyRoom && (
                    <button type="button" className="sfv-btn" data-action="copy-room" onClick={onCopyRoom}>
                      {copied ? 'Kopiert!' : 'Link kopieren'}
                    </button>
                  )}
                  {onLeaveRoom && (
                    <button type="button" className="sfv-btn" data-action="leave-room" onClick={onLeaveRoom}>
                      Raum verlassen
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="sfv-stats" aria-live="polite">
          <span className="sfv-stat sfv-stat-strong">Vorrat: {hud.teamScore}</span>
          <span className="sfv-stat">
            Sterne: {hud.stars} / {STAR_THRESHOLDS.length}
          </span>
          <span className="sfv-stat">Zeit: {formatClock(remainingMs)}</span>
          <span className="sfv-stat">
            Korb: {hud.carryCount} / {CARRY_CAP}
            {hud.carryValue > hud.carryCount ? ` (Wert ${hud.carryValue})` : ''}
          </span>
          {online && hud.botCount > 0 && <span className="sfv-stat">Bots: {hud.botCount}</span>}
          {code && (
            <span className="sfv-stat sfv-stat-strong">
              {roomState?.status === 'open'
                ? `${hud.isHost ? 'Host' : 'Mitspieler'} · Spieler: ${(hud.peerCount ?? 0) + 1} · ${netModeLabel(hud.netMode)}`
                : roomState?.status === 'gone'
                  ? 'Raum nicht gefunden'
                  : 'Verbinde...'}
            </span>
          )}
          <span className="sfv-stat">FPS: {hud.fps}</span>
          <span className="sfv-stat">Aufrufe: {hud.drawCalls}</span>
          <span className="sfv-stat">Dreiecke: {hud.triangles}</span>
          <span className="sfv-stat">Lichter: {hud.lights}</span>
          {hud.warnings.length > 0 && <span className="sfv-stat sfv-stat-warn">{hud.warnings[0]}</span>}
        </div>
      </header>

      <div className="sfv-viewport">
        <SammelStage
          seed={seed}
          bots={bots}
          playerFigure={playerFigure}
          cameraMode={cameraMode}
          quality={quality}
          forceTouch={forceTouch}
          resetNonce={resetNonce}
          connection={connection}
          roomState={roomState}
          iceServerUrl={iceServerUrl}
          forceFallback={forceFallback}
          onCameraChange={setCameraMode}
          onCycleCamera={handleCycleCamera}
          onRestart={handleRestart}
          onHudUpdate={setHud}
          {...(onSound ? { onSound } : {})}
          {...(onGameEvent ? { onGameEvent } : {})}
          reaction={reaction}
        />

        {done && !dismissedResult && (
          <div className="sfv-overlay" role="dialog" aria-modal="true" aria-label="Runde zu Ende">
            <div className="bub-game-panel sfv-modal">
              <div className="sfv-modal-head">
                <h2 className="sfv-modal-title">Runde geschafft!</h2>
                <span className="sfv-modal-badge">
                  {hud.stars} von {STAR_THRESHOLDS.length} Sternen
                </span>
              </div>
              <p>
                Euer gemeinsamer Vorrat: <strong>{hud.teamScore}</strong> Punkte. Für einen Stern braucht ihr {STAR_THRESHOLDS[0]}, für zwei{' '}
                {STAR_THRESHOLDS[1]} und für drei {STAR_THRESHOLDS[2]}.
              </p>
              <div className="sfv-modal-actions">
                <button type="button" className="bub-game-button" onClick={() => setDismissedResult(true)}>
                  Weiter umschauen
                </button>
                {canRestart && (
                  <button type="button" className="bub-game-button bub-game-button-primary" onClick={handleRestart}>
                    Nochmal spielen
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

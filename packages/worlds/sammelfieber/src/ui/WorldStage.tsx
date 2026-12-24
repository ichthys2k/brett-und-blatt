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
import { Himmel, tagesHimmel } from '@brett-und-blatt/welt3d/himmel';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import {
  CommandDeck,
  EventFeed,
  HudActionButton,
  HudRoot,
  KeyLegend,
  MapLayers,
  Minimap,
  QuickRing,
  MinimapWindow,
  RadialMenu,
  SelectionLayer,
  SelectionPanel,
  StatusBars,
  TargetTag,
  TouchCluster,
  useEventFeed,
  useHudKeys,
  useHudPad,
  useInputDevice,
  PeopleBand,
  ResultCard,
  RunTrack,
  WorldMenu,
  technikOn,
  useBestTime,
  type HudPlacement,
  type PeopleBandProps,
  type SelectionUnitView,
  type StatusBar,
  type WorldMenuSection,
} from '@brett-und-blatt/hud';
import {
  createSelection,
  cycleSelection,
  legendEntries,
  pressGroup,
  pruneSelection,
  selectIds,
  selectionSpeech,
  unitAt,
  unitsInCircle,
  unitsInLasso,
  unitsInRect,
  type ActionDef,
  type MinimapBounds,
  type MinimapPoint,
  type DeckSpec,
  type LayerState,
  initialLayers,
  symbolIcon,
  toggleLayer,
  type ScreenPoint,
  type SelectableUnit,
  type SelectionState,
} from '@brett-und-blatt/hud/light';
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
  WorldVrBridge,
  WorldVrButton,
  createWorldVrStore,
  useWorldVrPresenting,
  type WorldVrStore,
} from '@brett-und-blatt/welt3d';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { ownReactionClip, type WorldReaction, type WorldReactionChoice } from '@brett-und-blatt/welt3d/light';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { XrHudProps } from '@brett-und-blatt/hud/xr';
import { MitspielerNamen, useNamensschilder } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  Light,
  Object3D as ThreeObject3D,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  type Camera,
  type Group,
  type InstancedMesh,
  type Mesh,
  type Object3D,
} from 'three';
import { SAMMEL_CIRCLE, SAMMEL_COMMANDS, SAMMEL_DECK, SAMMEL_GROUPS, SAMMEL_HUD } from '../hud';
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
  applyBotOrders,
  applyIncomingShove,
  applySammelEvent,
  carriedValue,
  dropBots,
  isBotId,
  createSammelState,
  itemSpot,
  orderCode,
  resetRound,
  worldModule,
  type SammelEvent,
  type SammelState,
  starScore,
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
  botScore: number;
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
  botScore: 0,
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
  /** Im Befehlen gehört B (am Controller zugleich Sekundär) dem Befehl „Zum Korb“: kein Kamerawechsel über Sekundär. */
  secondaryCamera?: boolean;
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
  secondaryCamera = true,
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
    if (sample.input.secondaryPressed && secondaryCamera) onCycleCamera();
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
        botScore: state.botScore,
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

/** Ein Helfer (Bot) für Auswahl, Karte und Befehle (H5 #1808). */
export interface SammelHelper {
  id: string;
  name: string;
  x: number;
  z: number;
  carry: number;
  /** 0 frei, 1 sammeln am Punkt, 2 zum Korb. */
  order: number;
}

/** Was die Oberfläche (Auswahl, Karte, Befehle) von der Bühne braucht; die Bühne füllt es (H5 #1808). */
export interface SammelStageApi {
  helpers(): SammelHelper[];
  self(): { x: number; z: number } | null;
  /** Bildschirmpunkt (px relativ zur Bühne) eines Weltpunkts, `null` hinter der Kamera. */
  toScreen(x: number, z: number): ScreenPoint | null;
  /** Bodenpunkt unter einem Bildschirmpunkt. */
  groundAt(sx: number, sy: number): [number, number] | null;
  mapPoints(): MinimapPoint[];
  /** Auftrag an Helfer: allein und als Host sofort, als Gast an den Host. */
  command(ids: readonly string[], order: 'auto' | 'sammeln' | 'korb', at?: readonly [number, number]): void;
}

/** Befehlsziel am Boden (Kreuz und Ring), sichtbar bis `until` (ms, `Date.now()`). */
export interface SammelMarker {
  x: number;
  z: number;
  until: number;
}

/** Name eines Helfers: „Helfer 1“ für `b0`. */
export const helperName = (id: string): string => `Helfer ${Number(id.slice(1)) + 1}`;

const ORDER_NOTES = ['sammelt frei', 'sammelt am Punkt', 'bringt zum Korb'] as const;
/** Kurzer Zustand eines Helfers für Auswahlfeld und Zielschild. */
export function helperNote(h: Pick<SammelHelper, 'carry' | 'order'>): string {
  return `${ORDER_NOTES[h.order] ?? ORDER_NOTES[0]}, trägt ${h.carry}`;
}

/** Hält Kamera und Größe der Leinwand für die Umrechnung Welt ↔ Bildschirm bereit. */
function SammelProjector({ projRef }: { projRef: RefObject<{ camera: Camera; width: number; height: number } | null> }) {
  const { camera, size } = useThree();
  useFrame(() => {
    projRef.current = { camera, width: size.width, height: size.height };
  });
  return null;
}

const RING_SLOTS = 7;

/**
 * Ringe unter den ausgewählten Helfern (eine Instanz-Gruppe) und das Befehlsziel am Boden, nur im Befehlen: zusammen höchstens
 * zwei Zeichenaufrufe, damit das Budget (100) auch in der VR-Ansicht hält.
 */
function SelectionMarks({
  active,
  selectedRef,
  markerRef,
  getBotPoseRef,
}: {
  active: boolean;
  selectedRef: RefObject<readonly string[]>;
  markerRef: RefObject<SammelMarker | null>;
  getBotPoseRef: (id: string) => RefObject<AvatarPoseRefState>;
}) {
  const rings = useRef<InstancedMesh>(null);
  const marker = useRef<Mesh>(null);
  const dummy = useMemo(() => new ThreeObject3D(), []);
  useFrame(({ clock }) => {
    const ids = active ? (selectedRef.current ?? []) : [];
    const inst = rings.current;
    if (inst) {
      for (let i = 0; i < RING_SLOTS; i += 1) {
        const id = ids[i];
        if (id) {
          const pose = getBotPoseRef(id).current;
          dummy.position.set(pose.pos[0], pose.pos[1] + 0.06, pose.pos[2]);
          dummy.scale.setScalar(1);
        } else {
          dummy.position.set(0, -10, 0);
          dummy.scale.setScalar(0);
        }
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.visible = ids.length > 0;
    }
    const m = markerRef.current;
    const g = marker.current;
    if (g) {
      g.visible = active && Boolean(m && m.until > Date.now());
      if (m && g.visible) {
        g.position.set(m.x, 0.08, m.z);
        g.scale.setScalar(1 + Math.sin(clock.elapsedTime * 6) * 0.08);
      }
    }
  });
  return (
    <group name="sfv-auswahl">
      <instancedMesh ref={rings} args={[undefined, undefined, RING_SLOTS]} frustumCulled={false} visible={false}>
        <ringGeometry args={[0.55, 0.75, 20]} />
        <meshBasicMaterial color="#d2562f" />
      </instancedMesh>
      <mesh ref={marker} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.7, 1.15, 24]} />
        <meshBasicMaterial color="#2f6c3d" />
      </mesh>
    </group>
  );
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

/** VR-HUD (H3 #1806, G6 #1971): nur in einer laufenden XR-Sitzung nachgeladen (Leitplanke 10). */
const XrHudLazy = lazy(() => import('@brett-und-blatt/hud/xr').then((m) => ({ default: m.XrHud })));

/** Was die Ansicht dem VR-HUD gibt; den Strahl-Fang ergänzt die Bühne. */
export type SammelXrHud = Omit<XrHudProps, 'marker' | 'onCapture'>;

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
  /** HUD (H5 #1808): Modus, Lage der Touch-Steuerung, offenes Fenster, Brücke zur Oberfläche. */
  hudMode?: 'laufen' | 'befehlen';
  touchPlacement?: HudPlacement | null;
  inputSuspended?: boolean;
  apiRef?: RefObject<SammelStageApi | null>;
  selectedRef?: RefObject<readonly string[]>;
  markerRef?: RefObject<SammelMarker | null>;
  /** Auswahl-Ebene und Zielschild über der Welt (nur im Befehlen). */
  overlay?: ReactNode;
  /** VR-Sitzung der Ansicht (Knopf im Weltmenü) und Tafeln dazu (G6 #1971). */
  vrStore?: WorldVrStore;
  xrHud?: SammelXrHud | null;
}

/**
 * Korbplatz (Achteck aus drei flachen Platten, leicht gestaffelt gegen Flimmern), Korb, Pfahl und Fähnchen als Teil des
 * zusammengefassten Geländes (kein eigener Zeichenaufruf statt vier): Eine Figur kostet rund 40 Zeichenaufrufe, mit eigener
 * Figur und einem Bot lag die Bühne je nach Zufallsfeld knapp über dem Budget von 100 (#1808).
 */
const KORB_R = BASE_RADIUS - 0.2;
const KORB_BOXES = [
  { at: [0, 0.015, 0] as [number, number, number], size: [KORB_R * 2, 0.03, KORB_R * 0.82] as [number, number, number], color: '#f3d9a0', outline: false },
  { at: [0, 0.02, 0] as [number, number, number], size: [KORB_R * 0.82, 0.04, KORB_R * 2] as [number, number, number], color: '#f3d9a0', outline: false },
  { at: [0, 0.025, 0] as [number, number, number], size: [KORB_R * 1.42, 0.05, KORB_R * 1.42] as [number, number, number], color: '#f3d9a0', outline: false },
  { at: [0, 0.4, 0] as [number, number, number], size: [1.2, 0.8, 1.2] as [number, number, number], color: '#a4682f', outline: false },
  { at: [0, 1.1, 0] as [number, number, number], size: [0.08, 1.4, 0.08] as [number, number, number], color: '#6d4c2f', outline: false },
  { at: [0.28, 1.5, 0] as [number, number, number], size: [0.5, 0.32, 0.05] as [number, number, number], color: '#d2562f', outline: false },
];

const PAD_LAYOUT_LAUFEN = { hud: true, dpad: 'move' as const };
const PAD_LAYOUT_BEFEHLEN = { hud: true, dpad: 'hud' as const };
const thumbsFor = (mode: string): ActionDef[] =>
  (SAMMEL_HUD.modes.find((m) => m.id === mode)?.touchActions ?? [])
    .map((id) => SAMMEL_HUD.actions.find((a) => a.id === id))
    .filter((a): a is ActionDef => Boolean(a));
/** Karten-Ebenen: je Farbe eine Bedeutung. */
const SAMMEL_LAYERS = [
  { id: 'helfer', label: 'Helfer', color: '#7a4fb3', icon: symbolIcon('gruppe') },
  { id: 'fund', label: 'Mutscheln', color: '#c98644', icon: symbolIcon('sammeln') },
  { id: 'ziele', label: 'Korb und Ziele', color: '#d2562f', icon: symbolIcon('lager') },
] as const;
const LAYER_OF_KIND: Readonly<Record<MinimapPoint['kind'], string>> = { self: 'helfer', player: 'helfer', unit: 'helfer', selected: 'helfer', item: 'fund', goal: 'ziele', target: 'ziele', friend: 'helfer' };
const MAP_BOUNDS: MinimapBounds = { minX: -ARENA_HALF, maxX: ARENA_HALF, minZ: -ARENA_HALF, maxZ: ARENA_HALF };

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
  hudMode = 'laufen',
  touchPlacement = null,
  inputSuspended = false,
  apiRef,
  selectedRef,
  markerRef,
  overlay = null,
  vrStore,
  xrHud = null,
}: SammelStageProps) {
  const ownVrStore = useMemo(() => createWorldVrStore(), []);
  const vr = vrStore ?? ownVrStore;
  const vrPresenting = useWorldVrPresenting(vr);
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

  // Controller mit HUD (H5 #1808): RT/LT benutzen und Kamera, X Hecht, LB Modus; im Befehlen gehört das Steuerkreuz den
  // Befehlen. `C` wechselt den Modus, der Hecht liegt deshalb auf der Tastatur nur auf `X`.
  const manager = useMemo(
    () => new WorldInputManager({ padLayout: PAD_LAYOUT_LAUFEN, hechtKeys: ['KeyX'], onResetView: () => onRestartRef.current() }),
    [],
  );
  useEffect(() => {
    manager.setConfig({ padLayout: hudMode === 'befehlen' ? PAD_LAYOUT_BEFEHLEN : PAD_LAYOUT_LAUFEN, gridKeys: hudMode === 'befehlen' });
  }, [manager, hudMode]);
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
    // Kamera wechseln liegt zusätzlich auf `V` (Rechtsklick und `R` meldet `WorldInputManager` als Sekundär).
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || manager.isSuspended()) return;
      if (ev.code === 'KeyV') onCycleCamera();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      detach();
    };
  }, [manager, onCycleCamera]);

  // Brücke zur Oberfläche (H5 #1808): Helfer, Karte, Umrechnung Welt ↔ Bildschirm und Befehle.
  const projRef = useRef<{ camera: Camera; width: number; height: number } | null>(null);
  useEffect(() => {
    if (!apiRef) return undefined;
    const v = new Vector3();
    const ray = new Raycaster();
    const ground = new Plane(new Vector3(0, 1, 0), 0);
    const ndc = new Vector2();
    const hit = new Vector3();
    const helpers = (): SammelHelper[] => {
      const state = stateRef.current;
      const simulated = state.players.filter((p) => p.bot);
      if (simulated.length > 0 || !transportRef.current) {
        return simulated.map((p) => ({ id: p.id, name: helperName(p.id), x: p.pos[0], z: p.pos[2], carry: p.carry.length, order: orderCode(p.order) }));
      }
      return [...ghostsRef.current.values()]
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .map((g) => ({ id: g.id, name: helperName(g.id), x: g.shownX, z: g.shownZ, carry: g.carry, order: g.order }));
    };
    const self = () => {
      const me = stateRef.current.players.find((p) => p.id === 'p0');
      return me ? { x: me.pos[0], z: me.pos[2] } : null;
    };
    apiRef.current = {
      helpers,
      self,
      toScreen(x, z) {
        const proj = projRef.current;
        if (!proj) return null;
        v.set(x, 0.6, z).project(proj.camera);
        if (v.z > 1 || v.z < -1) return null;
        return { x: ((v.x + 1) / 2) * proj.width, y: ((1 - v.y) / 2) * proj.height };
      },
      groundAt(sx, sy) {
        const proj = projRef.current;
        if (!proj || proj.width <= 0 || proj.height <= 0) return null;
        ndc.set((sx / proj.width) * 2 - 1, -(sy / proj.height) * 2 + 1);
        ray.setFromCamera(ndc, proj.camera);
        if (!ray.ray.intersectPlane(ground, hit)) return null;
        const lim = ARENA_HALF - 0.5;
        return [r2(Math.max(-lim, Math.min(lim, hit.x))), r2(Math.max(-lim, Math.min(lim, hit.z)))];
      },
      mapPoints() {
        const state = stateRef.current;
        const sel = new Set(selectedRef?.current ?? []);
        const points: MinimapPoint[] = [{ id: 'korb', kind: 'goal', x: 0, z: 0 }];
        for (const st of state.items) {
          if (!st.alive) continue;
          const spot = itemSpot(field, st);
          if (spot) points.push({ id: st.id, kind: 'item', x: spot.x, z: spot.z });
        }
        for (const h of helpers()) points.push({ id: h.id, kind: sel.has(h.id) ? 'selected' : 'unit', x: h.x, z: h.z });
        for (const [id, ref] of remotePoseRefs.current) points.push({ id, kind: 'player', x: ref.current.pos[0], z: ref.current.pos[2] });
        const m = markerRef?.current;
        if (m && m.until > Date.now()) points.push({ id: 'ziel', kind: 'target', x: m.x, z: m.z });
        const me = self();
        if (me) points.push({ id: 'p0', kind: 'self', x: me.x, z: me.z });
        return points;
      },
      command(ids, order, at) {
        if (ids.length === 0) return;
        const state = stateRef.current;
        if (state.players.some((p) => p.bot)) {
          stateRef.current = applyBotOrders(state, ids, order, at);
          return;
        }
        const t = transportRef.current;
        if (!t) return;
        t.sendEvent({ type: 'command', by: t.localMemberId, bots: [...ids], order, ...(at ? { at: [r2(at[0]), r2(at[1])] as [number, number] } : {}) });
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, field, markerRef, selectedRef]);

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
    () => [...buildGroundBoxes(), ...buildObstacleBoxes(field), ...buildMechanicBoxes(field), ...buildDecorBoxes(field), ...KORB_BOXES],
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
        <Himmel lies={tagesHimmel('#cfe9f5')} />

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
          secondaryCamera={hudMode === 'laufen'}
        />

        <SammelProjector projRef={projRef} />
        {selectedRef && markerRef && <SelectionMarks active={hudMode === 'befehlen'} selectedRef={selectedRef} markerRef={markerRef} getBotPoseRef={getBotPoseRef} />}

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
          <MitspielerNamen members={remoteMembers} getPoseRef={getRemotePoseRef} selfPoseRef={localPoseRef} />
        </group>
        <WorldVrBridge store={vr} />
        {vrPresenting && xrHud && (
          <Suspense fallback={null}>
            <XrHudLazy {...xrHud} onCapture={(hand, captured) => manager.setXrCapture(hand, captured)} />
          </Suspense>
        )}
      </Canvas>

      {overlay}

      <WorldTouchControls
        manager={manager}
        showLookStick={cameraMode === 'third' && !touchPlacement}
        actions={[
          { id: 'jump', label: 'Sprung' },
          { id: 'action', label: 'Hecht' },
          { id: 'secondary', label: 'Kamera' },
        ]}
        {...(forceTouch ? { forceShow: true } : {})}
        {...(touchPlacement
          ? {
              // Zonen aus der HUD-Aufstellung (H5 #1808); Blick-Stick gibt es nicht, in der Verfolger-Kamera wird gewischt.
              zones: {
                ...(touchPlacement.rects.touchMove ? { move: touchPlacement.rects.touchMove } : {}),
                ...(touchPlacement.rects.touchActions ? { actions: touchPlacement.rects.touchActions } : {}),
              },
              mirrored: touchPlacement.mirrored,
              swipeLook: cameraMode === 'third' && hudMode === 'laufen',
              cluster: <TouchCluster actions={thumbsFor(hudMode)} onPress={pressThumb} mirrored={touchPlacement.mirrored} factor={touchPlacement.factor} />,
            }
          : {})}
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
  /** Leuteband oben rechts (G1 #1966); Daten von der Web-App. */
  people?: PeopleBandProps;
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
  /** Reaktionen des eigenen Rads für das Radialmenü (H5 #1808, Taste G, am Controller Y im Laufen). */
  reactionChoices?: readonly WorldReactionChoice[];
  onReactionPick?: (id: string) => void;
}

const BOT_CHOICES = [0, 1, 2, 3, 5, 7] as const;
type SammelMode = 'laufen' | 'befehlen';
type Order = 'auto' | 'sammeln' | 'korb';

const MODE_ACTION = SAMMEL_HUD.actions.find((a) => a.id === 'mode');
const RADIAL_ACTION = SAMMEL_HUD.actions.find((a) => a.id === 'radial');
const NEEDS_SELECTION: ReadonlySet<string> = new Set([SAMMEL_COMMANDS.auto, SAMMEL_COMMANDS.korb, SAMMEL_COMMANDS.hierher]);
const MAP_NAMES = { unit: 'Helfer', selected: 'ausgewählte Helfer', item: 'Mutscheln', goal: 'Korb', player: 'Mitspieler', target: 'Sammelpunkt' } as const;

export function SammelWorldView({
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
  onGameEvent,
  reaction = null,
  reactionChoices = [],
  onReactionPick,
}: SammelWorldViewProps) {
  const [cameraMode, setCameraMode] = useState<WorldCameraMode>('topdown');
  const vrStore = useMemo(() => createWorldVrStore(), []);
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

  // Nach einer Host-Übernahme zeigt die Anzeige die Bots, die der neue Host weiterführt.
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

  const stepBots = (delta: -1 | 1) => {
    const index = BOT_CHOICES.indexOf(botCount as (typeof BOT_CHOICES)[number]);
    const next = BOT_CHOICES[Math.max(0, Math.min(BOT_CHOICES.length - 1, (index < 0 ? 1 : index) + delta))]!;
    if (next === botCount) return;
    setBotCount(next);
    handleRestart();
  };

  const remainingMs = Math.max(0, ROUND_DURATION_MS - hud.elapsedMs);
  const done = hud.phase === 'done';
  const canRestart = !online || hud.isHost !== false;

  // --- HUD (H5 #1808): Statusleisten, Ereignisband, Minikarte, Auswahl, Befehlskarte, Modus und Reaktionen ---
  const device = useInputDevice();
  const feed = useEventFeed();
  const { pin, push } = feed;
  const touchShown = forceTouch || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  const [mode, setMode] = useState<SammelMode>('laufen');
  const [radialOpen, setRadialOpen] = useState(false);
  const [layers, setLayers] = useState<LayerState>(() => initialLayers(SAMMEL_LAYERS));
  const [ringCenter, setRingCenter] = useState<{ x: number; y: number } | null>(null);
  const pointerPos = useRef({ x: 400, y: 300 });
  useEffect(() => {
    const f = (e: PointerEvent) => void (pointerPos.current = { x: e.clientX, y: e.clientY });
    window.addEventListener('pointermove', f, { passive: true });
    return () => window.removeEventListener('pointermove', f);
  }, []);
  const [mapOpen, setMapOpen] = useState(false);
  const [placement, setPlacement] = useState<HudPlacement | null>(null);
  const [selection, setSelection] = useState<SelectionState>(() => createSelection(SAMMEL_GROUPS));
  const [storing, setStoring] = useState(false);
  const [helpers, setHelpers] = useState<readonly SammelHelper[]>([]);
  const [mapPoints, setMapPoints] = useState<readonly MinimapPoint[]>([]);
  const [hoverTag, setHoverTag] = useState<{ x: number; y: number; label: string } | null>(null);
  const [targetTag, setTargetTag] = useState<{ x: number; y: number; label: string; until: number } | null>(null);
  const apiRef = useRef<SammelStageApi | null>(null);
  const selectedRef = useRef<readonly string[]>([]);
  selectedRef.current = selection.selected;
  const markerRef = useRef<SammelMarker | null>(null);
  const cameraBeforeRef = useRef<WorldCameraMode | null>(null);
  const lastGroupRef = useRef(-1);
  const hasReactions = reactionChoices.length > 0 && Boolean(onReactionPick);
  const windowOpen = radialOpen || mapOpen;

  // Helfer und Karte viermal je Sekunde aus der Bühne (die Auswahl verliert Helfer, die es nicht mehr gibt).
  useEffect(() => {
    const read = () => {
      const api = apiRef.current;
      if (!api) return;
      const list = api.helpers();
      // Für Proben und Agenten (wie `__worldContext`): Helfer mit Lage, Last und Auftrag.
      (window as unknown as { __sammelHelpers?: readonly SammelHelper[] }).__sammelHelpers = list;
      setHelpers((prev) => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
      setMapPoints(api.mapPoints());
      setSelection((sel) => pruneSelection(sel, list.map((h) => h.id)));
    };
    read();
    const timer = window.setInterval(read, 250);
    return () => {
      window.clearInterval(timer);
      delete (window as unknown as { __sammelHelpers?: unknown }).__sammelHelpers;
    };
  }, []);
  useEffect(() => {
    setSelection(createSelection(SAMMEL_GROUPS));
  }, [seed, resetNonce]);

  const switchMode = useCallback(
    (next?: SammelMode) => {
      setMode((prev) => {
        const target = next ?? (prev === 'laufen' ? 'befehlen' : 'laufen');
        if (target === prev) return prev;
        // Befehlen in der Draufsicht; zurück im Laufen die Kamera von vorher.
        setCameraMode((cam) => {
          if (target === 'befehlen') {
            cameraBeforeRef.current = cam;
            return 'topdown';
          }
          const before = cameraBeforeRef.current;
          cameraBeforeRef.current = null;
          return before ?? cam;
        });
        setStoring(false);
        setHoverTag(null);
        return target;
      });
    },
    [],
  );
  useEffect(() => {
    push(mode === 'befehlen' ? 'Befehlen: Helfer auswählen und losschicken.' : 'Laufen', 'info');
  }, [mode, push]);

  const names = useCallback((ids: readonly string[]) => ids.map((id) => helperName(id)), []);
  const say = useCallback((ids: readonly string[], text: string) => push(`${selectionSpeech(names(ids), 'Helfer')}: ${text}`, 'info'), [names, push]);

  const select = useCallback(
    (ids: readonly string[], how: 'replace' | 'add' | 'toggle' = 'replace') => {
      setSelection((sel) => {
        const next = selectIds(sel, ids, how);
        if (next.selected.join() !== sel.selected.join()) push(selectionSpeech(names(next.selected), 'Helfer'), 'info');
        return next;
      });
    },
    [names, push],
  );

  const sendOrder = useCallback(
    (order: Order, at?: readonly [number, number], label?: string) => {
      const api = apiRef.current;
      const ids = selectedRef.current;
      if (!api) return;
      if (ids.length === 0) {
        push('Erst Helfer auswählen: Rahmen ziehen, antippen oder „Alle“.', 'warning');
        return;
      }
      api.command(ids, order, at);
      onSound?.('stein-setzen');
      if (at) {
        markerRef.current = { x: at[0], z: at[1], until: Date.now() + 2500 };
        const screen = api.toScreen(at[0], at[1]);
        if (screen) setTargetTag({ ...screen, label: label ?? 'Sammelpunkt', until: Date.now() + 2000 });
      }
      say(ids, order === 'korb' ? 'bringen zum Korb' : order === 'auto' ? 'sammeln frei' : `sammeln am ${label ?? 'Sammelpunkt'}`);
    },
    [onSound, push, say],
  );
  useEffect(() => {
    if (!targetTag) return undefined;
    const t = window.setTimeout(() => setTargetTag(null), Math.max(0, targetTag.until - Date.now()));
    return () => window.clearTimeout(t);
  }, [targetTag]);

  const pressGroupAt = useCallback(
    (index: number, store: boolean) => {
      setSelection((sel) => {
        const res = pressGroup(sel, index, store || storing);
        if (res.stored) push(`Gruppe ${index + 1} gemerkt: ${selectionSpeech(names(res.state.groups[index] ?? []), 'Helfer')}`, 'success');
        else if ((sel.groups[index] ?? []).length > 0) push(`Gruppe ${index + 1}: ${selectionSpeech(names(res.state.selected), 'Helfer')}`, 'info');
        else push(`Gruppe ${index + 1} ist leer.`, 'info');
        lastGroupRef.current = index;
        return res.state;
      });
      setStoring(false);
    },
    [names, push, storing],
  );

  const onHudAction = useCallback(
    (id: string) => {
      const api = apiRef.current;
      if (id === 'mode') switchMode();
      else if (id === 'radial') {
        if (hasReactions) setRadialOpen((open) => !open);
      } else if (id === 'map') setMapOpen((open) => !open);
      else if (mode !== 'befehlen') return;
      else if (id === SAMMEL_COMMANDS.auto) sendOrder('auto');
      else if (id === SAMMEL_COMMANDS.korb) sendOrder('korb');
      else if (id === SAMMEL_COMMANDS.hierher) {
        const me = api?.self();
        if (me) sendOrder('sammeln', [r2(me.x), r2(me.z)], 'deinem Platz');
      } else if (id === SAMMEL_COMMANDS.alle) {
        const all = helpers.map((h) => h.id);
        select(selectedRef.current.length === all.length && all.length > 0 ? [] : all);
      } else if (id === SAMMEL_COMMANDS.kreis) {
        const me = api?.self();
        if (!me) return;
        const near = unitsInCircle(helpers.map((h) => ({ id: h.id, name: h.name, x: h.x, y: h.z })), me.x, me.z, SAMMEL_CIRCLE);
        if (near.length === 0) push(`Kein Helfer in ${SAMMEL_CIRCLE} m Nähe.`, 'info');
        select(near);
      } else if (id === SAMMEL_COMMANDS.gruppe) {
        // Nächste belegte Gruppe; ohne Gruppen der Reihe nach je ein Helfer.
        const n = selection.groups.length;
        for (let step = 1; step <= n; step += 1) {
          const index = (lastGroupRef.current + step + n) % n;
          if ((selection.groups[index] ?? []).length > 0) {
            pressGroupAt(index, false);
            return;
          }
        }
        setSelection((sel) => {
          const next = cycleSelection(sel, helpers.map((h) => h.id), 1);
          push(selectionSpeech(names(next.selected), 'Helfer'), 'info');
          return next;
        });
      }
    },
    [hasReactions, helpers, mode, names, pressGroupAt, push, select, selection.groups, sendOrder, switchMode],
  );
  const keysOn = !windowOpen && !(done && !dismissedResult);
  useHudKeys({
    spec: SAMMEL_HUD,
    mode,
    onAction: onHudAction,
    enabled: keysOn,
    ...(mode === 'befehlen' ? { onSlot: (i: number) => i < SAMMEL_GROUPS && pressGroupAt(i, false), onStoreSlot: (i: number) => i < SAMMEL_GROUPS && pressGroupAt(i, true) } : {}),
  });
  useHudPad({ spec: SAMMEL_HUD, mode, onAction: onHudAction, enabled: keysOn });
  // Schnellring auf Tab (F winkt, die Maus bleibt für Auswahl und Befehle frei): öffnet an der Maus, Esc oder ein Befehl schließt.
  useEffect(() => {
    if (mode !== 'befehlen' || !keysOn) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Tab' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      setRingCenter({ ...pointerPos.current });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, keysOn]);
  const legend = useMemo(() => legendEntries(SAMMEL_HUD, mode, device), [mode, device]);

  // Auswahl in der Welt: Rahmen (Maus), Lasso (Finger), Antippen; Rechtsklick bzw. Antippen auf freiem Boden schickt.
  const screenUnits = useCallback((): SelectableUnit[] => {
    const api = apiRef.current;
    if (!api) return [];
    return api.helpers().map((h) => {
      const at = api.toScreen(h.x, h.z);
      return { id: h.id, name: h.name, x: at?.x ?? null, y: at?.y ?? null };
    });
  }, []);
  const sendTo = useCallback(
    (x: number, y: number) => {
      const at = apiRef.current?.groundAt(x, y);
      if (at) sendOrder('sammeln', at, 'Sammelpunkt');
    },
    [sendOrder],
  );
  const overlay =
    mode === 'befehlen' ? (
      <>
        <SelectionLayer
          label="Befehlsfeld: Helfer mit Rahmen oder Lasso wählen, auf den Boden tippen oder rechtsklicken schickt sie dorthin"
          onRect={(rect, add) => select(unitsInRect(screenUnits(), rect), add ? 'add' : 'replace')}
          onLasso={(points, add) => select(unitsInLasso(screenUnits(), points), add ? 'add' : 'replace')}
          onTap={(x, y, add, pointer) => {
            const id = unitAt(screenUnits(), x, y);
            if (id) select([id], add ? 'toggle' : 'replace');
            else if (pointer === 'touch' && selectedRef.current.length > 0) sendTo(x, y);
            else if (!add) select([]);
          }}
          onTarget={sendTo}
          onHover={(point) => {
            if (!point) {
              setHoverTag(null);
              return;
            }
            const id = unitAt(screenUnits(), point.x, point.y);
            const h = id ? helpers.find((u) => u.id === id) : null;
            setHoverTag(h ? { x: point.x, y: point.y - 28, label: `${h.name}: ${helperNote(h)}` } : null);
          }}
        />
        {hoverTag && <TargetTag x={hoverTag.x} y={hoverTag.y} label={hoverTag.label} tone="selected" />}
        {targetTag && <TargetTag x={targetTag.x} y={targetTag.y} label={targetTag.label} tone="command" />}
      </>
    ) : null;

  // Meldungen: Abliefern, Sterne, Zeit, keine Helfer.
  const lastScoreRef = useRef(hud.teamScore);
  const lastStarsRef = useRef(hud.stars);
  useEffect(() => {
    if (hud.teamScore > lastScoreRef.current) push(`Abgeliefert: +${hud.teamScore - lastScoreRef.current}, Vorrat ${hud.teamScore}`, 'success');
    if (hud.stars > lastStarsRef.current) push(`Stern geschafft: ${hud.stars} von ${STAR_THRESHOLDS.length}`, 'success');
    lastScoreRef.current = hud.teamScore;
    lastStarsRef.current = hud.stars;
  }, [hud.teamScore, hud.stars, push]);
  useEffect(() => {
    pin('helfer', mode === 'befehlen' && helpers.length === 0 ? { text: online ? 'Keine Helfer am Tisch: Der Host stellt Bots ein.' : 'Keine Helfer: Oben bei „Bots“ welche dazunehmen.' } : null);
  }, [helpers.length, mode, online, pin]);
  useEffect(() => {
    pin('leistung', technikOn() && hud.warnings.length > 0 ? { text: hud.warnings[0]!, tone: 'warning' } : null);
  }, [hud.warnings, pin]);

  // Beste Runde auf diesem Gerät (G3 #1968): nur eigene Sterne, nie eine Liste.
  const { best: bestRound, record: recordRound } = useBestTime('sammelfieber-runde');
  const [roundIsBest, setRoundIsBest] = useState(false);
  useEffect(() => {
    if (!done) {
      setRoundIsBest(false);
      return;
    }
    const before = bestRound?.stars ?? 0;
    if (hud.stars > 0) recordRound(Math.max(1, Math.round(hud.elapsedMs)), hud.stars);
    setRoundIsBest(hud.stars > before);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);
  const starPoints = starScore(hud.teamScore, hud.botScore);
  const nextStar = STAR_THRESHOLDS.find((t) => t > starPoints) ?? STAR_THRESHOLDS[STAR_THRESHOLDS.length - 1]!;
  const bars: StatusBar[] = [
    { id: 'korb', label: hud.carryValue > hud.carryCount ? `Korb, Wert ${hud.carryValue}` : 'Korb', value: hud.carryCount, max: CARRY_CAP, tone: 'neutral' },
  ];
  const selectedViews: SelectionUnitView[] = selection.selected.map((id) => {
    const h = helpers.find((u) => u.id === id);
    return { id, name: helperName(id), ...(h ? { note: helperNote(h) } : {}) };
  });
  // Fußleiste: dieselben Befehle wie im Spec, gesperrt mit Grund, solange keine Helfer gewählt sind.
  const deck = useMemo<DeckSpec>(
    () => ({
      modes: SAMMEL_DECK.modes.map((m) => ({
        ...m,
        grid: m.grid.map((c) => {
          if (!c) return c;
          const blocked = NEEDS_SELECTION.has(c.id) && selection.selected.length === 0;
          return {
            ...c,
            ...(blocked ? { disabled: true, reason: 'Erst Helfer wählen' } : {}),
            ...(c.id === SAMMEL_COMMANDS.alle ? { pressed: helpers.length > 0 && selection.selected.length === helpers.length } : {}),
          };
        }),
      })),
    }),
    [helpers.length, selection.selected.length],
  );

  // Weltmenü (G1 #1966): Kamera, Bots, Optionen und Raum aus der früheren Kopfzeile, gleiche Funktionen.
  const shellRef = useRef<HTMLDivElement>(null);
  const vm = useVollbildMaus(shellRef, { fangErlaubt: cameraMode === 'third' });
  const { menuItem: namenItem } = useNamensschilder();
  const bildschirm = immersionMenuItems(vm, 'Blick mit der Maus');
  const menuSections: WorldMenuSection[] = [
    ...(bildschirm.length > 0 ? [{ id: 'bildschirm', items: bildschirm }] : []),
    { id: 'view', items: [...meta.cameras.map((cam) => ({ id: `cam-${cam}`, label: CAMERA_LABELS[cam], pressed: cameraMode === cam, onSelect: () => setCameraMode(cam), attrs: { 'data-camera': cam } })), namenItem] },
    { id: 'vr', items: [{ id: 'vr-brille', label: 'VR-Brille', content: <WorldVrButton store={vrStore} className="sfv-btn" onEnter={() => setCameraMode('vrDiorama')} onError={(m) => push(m, 'warning')} /> }] },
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
                    : 'Verbinde...',
            },
            ...(onCopyRoom ? [{ id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', onSelect: onCopyRoom, stay: true, attrs: { 'data-action': 'copy-room' } }] : []),
            ...(onLeaveRoom ? [{ id: 'leave-room', label: 'Tisch verlassen', onSelect: onLeaveRoom, attrs: { 'data-action': 'leave-room' } }] : []),
          ],
    },
    { id: 'restart', items: canRestart ? [{ id: 'restart', label: 'Neue Runde', onSelect: handleRestart, attrs: { 'data-action': 'restart' } }] : [] },
    {
      id: 'world',
      title: 'Helfer',
      items:
        !online || hud.isHost === true
          ? [
              { id: 'bots', label: 'Bots', value: String(botCount), attrs: { 'data-option': 'bots', 'data-value': String(botCount) } },
              { id: 'bots-minus', label: 'Weniger Bots', disabled: botCount <= BOT_CHOICES[0], stay: true, onSelect: () => stepBots(-1), attrs: { 'data-option': 'bots-minus' } },
              { id: 'bots-plus', label: 'Mehr Bots', disabled: botCount >= BOT_CHOICES[BOT_CHOICES.length - 1]!, stay: true, onSelect: () => stepBots(1), attrs: { 'data-option': 'bots-plus' } },
            ]
          : [],
    },
  ];

  return (
    <div ref={shellRef} className="sfv-shell">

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
          hudMode={mode}
          touchPlacement={placement}
          inputSuspended={windowOpen}
          apiRef={apiRef}
          selectedRef={selectedRef}
          markerRef={markerRef}
          overlay={overlay}
          vrStore={vrStore}
          xrHud={{
            spec: SAMMEL_HUD,
            mode,
            view: 'diorama',
            info: {
              goal: { title: done ? `Runde zu Ende · ${hud.stars} von ${STAR_THRESHOLDS.length} Sternen` : `Zeit ${formatClock(remainingMs)}` },
              bars,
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
          spec={SAMMEL_HUD}
          mode={mode}
          touch={touchShown}
          onPlaced={setPlacement}
          widgets={{
            menuButton: <WorldMenu title={meta.name} onBack={onBack} sections={menuSections} />,
            people: <PeopleBand {...(people ?? { people: [] })} />,
            run:
              placement?.form === 'phone-landscape' && mode === 'befehlen' ? null : (
              <RunTrack
                phase={done ? 'finished' : 'running'}
                timeMs={Math.min(hud.elapsedMs, ROUND_DURATION_MS)}
                label="Sammelrunde"
                progress={{ done: starPoints, total: Math.max(nextStar, starPoints), noun: hud.botScore > 0 ? 'Sternpunkte' : 'Vorrat' }}
                stars={{ have: hud.stars, total: STAR_THRESHOLDS.length }}
                bestText={bestRound ? `Beste Runde: ${bestRound.stars} von ${STAR_THRESHOLDS.length} Sternen` : 'Beste Runde: noch keine'}
                note={done ? null : `Rest ${formatClock(remainingMs)}`}
              />
              ),
            result:
              done && !dismissedResult ? (
                <ResultCard
                  title="Runde geschafft!"
                  timeMs={null}
                  rows={[{ label: 'Vorrat', value: `${hud.teamScore} Punkte` }, ...(hud.botScore > 0 ? [{ label: 'Für Sterne', value: `${starPoints} Punkte` }] : [])]}
                  stars={{ have: hud.stars, total: STAR_THRESHOLDS.length }}
                  bestText={bestRound ? `${bestRound.stars} von ${STAR_THRESHOLDS.length} Sternen` : null}
                  newBest={roundIsBest}
                  note={`Sterne ab ${STAR_THRESHOLDS.join(', ')} Punkten${hud.botScore > 0 ? '; Bots zählen höchstens wie ihr' : ''}`}
                  team={null}
                  againLabel="Nochmal spielen"
                  backLabel="Weiter umschauen"
                  onAgain={canRestart ? handleRestart : () => setDismissedResult(true)}
                  onBack={() => setDismissedResult(true)}
                />
              ) : null,
            status: <StatusBars bars={bars} />,
            feed: <EventFeed lines={feed.lines} />,
            // Im Befehlen sitzt die Karte unten links in der Fußleiste, im Laufen steht sie in ihrer Zone.
            minimap: mode === 'befehlen' ? null : <Minimap points={mapPoints} bounds={MAP_BOUNDS} names={MAP_NAMES} onExpand={() => setMapOpen(true)} />,
            ...(mode === 'befehlen'
              ? {
                  selection: (
                    <SelectionPanel
                      label="Helfer"
                      unit="Helfer"
                      selected={selectedViews}
                      groups={selection.groups.map((g) => g.length)}
                      storing={storing}
                      onGroup={pressGroupAt}
                      onStoreToggle={() => setStoring((v) => !v)}
                    />
                  ),
                  commandCard: (
                    <CommandDeck
                      spec={deck}
                      mode="befehlen"
                      onCommand={(_m, c) => onHudAction(c.id)}
                      keysActive={keysOn}
                      map={
                        <div className="sfv-karte" style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
                          <Minimap points={mapPoints.filter((p) => layers[LAYER_OF_KIND[p.kind]])} bounds={MAP_BOUNDS} names={MAP_NAMES} size={112} onExpand={() => setMapOpen(true)} />
                          <MapLayers defs={SAMMEL_LAYERS} state={layers} onToggle={(id) => setLayers((s) => toggleLayer(s, id))} />
                        </div>
                      }
                    />
                  ),
                }
              : {}),
            modeButton: (
              <HudActionButton spec={SAMMEL_HUD} mode={mode} action={MODE_ACTION} pressed={mode === 'befehlen'} label={mode === 'befehlen' ? 'Laufen' : 'Befehlen'} onPress={() => switchMode()} />
            ),
            radialButton: hasReactions ? (
              <HudActionButton spec={SAMMEL_HUD} mode={mode} action={RADIAL_ACTION} pressed={radialOpen} onPress={() => setRadialOpen((open) => !open)} />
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
          {mapOpen && (
            <MinimapWindow
              title="Karte der Insel"
              hint={selection.selected.length > 0 ? 'Tippe auf die Karte: Die ausgewählten Helfer sammeln dort.' : 'Im Befehlen ausgewählte Helfer kannst du hier losschicken.'}
              points={mapPoints}
              bounds={MAP_BOUNDS}
              names={MAP_NAMES}
              onPick={(x, z) => {
                if (selection.selected.length === 0) return;
                sendOrder('sammeln', [r2(x), r2(z)], 'Sammelpunkt');
                setMapOpen(false);
              }}
              onClose={() => setMapOpen(false)}
            />
          )}
        </HudRoot>
        {mode === 'befehlen' && (
          <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 50 }}>
            <QuickRing
              title="Schnellring"
              center={ringCenter}
              items={deck.modes[0]!.grid.slice(0, 6).filter((c): c is NonNullable<typeof c> => !!c).map((c) => ({ id: c.id, label: c.label, icon: c.icon, ...(c.disabled ? { disabled: true, reason: c.reason } : {}) }))}
              onPick={onHudAction}
              onClose={() => setRingCenter(null)}
            />
          </div>
        )}

      </div>
    </div>
  );
}

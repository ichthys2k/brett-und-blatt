/*
 * Lazy-geladene 3D-Bühne für `#/bewegungslabor` (#1759 M0): schlanke Verwandte der Spielwiese-Bühne
 * ohne Mehrspieler und NPC. Eingabe -> `WorldPhysics` (fester 60-Hz-Schritt, wählbares Profil) ->
 * Avatar mit Bodenkreis; dazu Messwerte (Tempo, letzter Sprung) und beschriftete Messlatten.
 */
import { FIGURE_COLORS, FIGURE_SKIN, type FigureSpec } from '@brett-und-blatt/engine';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import {
  WorldPhysics,
  advanceFixedSteps,
  applyPush,
  characterConfigFor,
  createCharacterMotionState,
  isDiving,
  isDucking,
  isRolling,
  isShimmying,
  isPushImmune,
  isStaggered,
  separationOffset,
  GhostRecorder,
  RunRecorder,
  createRun,
  decodeGhost,
  decodeReplay,
  encodeGhost,
  ghostAt,
  ghostStepAtX,
  quantizeRunInput,
  runMs,
  runStepsToMs,
  stepRun,
  type GhostTrack,
  type RunState,
  type StoredRun,
  stepOnFlatGround,
  FIXED_STEP,
  type CharacterMotionState,
  type PushEvent,
  type PushNeighbor,
  type CharacterMoveInput,
  type CharacterProfileId,
  type WorldPhysicsOptions,
  type WorldSensorEvent,
  type WorldStepInfo,
} from '@brett-und-blatt/physik3d';
import {
  AvatarRig3D,
  GroundMarker,
  WorldCameraRig,
  WorldInputManager,
  WorldTouchControls,
  buildVoxelBoxes,
  prefersReducedMotion,
  type AvatarPoseRefState,
  type BuiltVoxelObject,
  type WorldCameraMode,
  type WorldCameraTarget,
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
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, CanvasTexture, Group, SRGBColorSpace, type Object3D } from 'three';
import { projectMoveToWorld } from '../spielwiese/playgroundCourse';
import {
  JumpMeter,
  LABOR_BLOCKS,
  LABOR_END_X,
  LABOR_AIR_ZONES,
  LABOR_LADDER_ZONES,
  LABOR_PLATFORMS,
  LABOR_RAMPS,
  LABOR_SENSORS,
  LABOR_SPAWN,
  LABOR_WATER_ZONES,
  LABOR_WIND_ZONES,
  buildLaborRampTrimesh,
  buildLaborStaticColliders,
  type JumpReading,
  type LaborRamp,
} from './laborCourse';
import { LABOR_RUN_CONFIG, laborLevelId, type LaborRunResult } from './lauf';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

export interface LaborHudSnapshot {
  physicsReady: boolean;
  grounded: boolean;
  /** Waagerechtes Tempo in m/s. */
  speed: number;
  /** Fußpunkt der Figur. */
  x: number;
  y: number;
  lastJump: JumpReading | null;
  goalReached: boolean;
  /** Besonderer Bewegungszustand (Hecht, Kante, Hochziehen, Leiter, Stolpern) oder leer. */
  mode: string;
  /** Zustand des Übungs-Dummys (#1763): „steht“, „stolpert“ oder „erholt sich“. */
  dummy: string;
  /** Zeitnahme (#1765): Phase, Zeit in ms, erreichte Checkpoints, Rücksprünge. */
  runPhase: RunState['phase'];
  runMs: number;
  runCheckpoints: number;
  runRespawns: number;
  /** Bestzeit des Geists in ms (null ohne Geist) und Abstand an dieser Stelle (negativ = vorn). */
  ghostMs: number | null;
  ghostDeltaMs: number | null;
  /** Das Ziel wurde berührt, aber Checkpoints fehlten. */
  goalBlocked: boolean;
}

export interface LaborStageProps {
  playerFigure: FigureSpec;
  cameraMode: WorldCameraMode;
  quality: Figure3dQuality;
  forceTouch: boolean;
  resetNonce: number;
  profile: CharacterProfileId;
  /** Doppelsprung als Fähigkeit (#1831, Standard aus); an: keine Zeitnahme, denn die Aufzeichnung kennt ihn nicht. */
  doubleJump: boolean;
  groundMarker: boolean;
  plumb: boolean;
  /** Zähler für die Test-Schaltfläche „Stoß auslösen“ (Stoß auf die eigene Figur) und „Dummy zurück“. */
  pushNonce: number;
  dummyNonce: number;
  /** Beste eigene Aufzeichnung dieser Strecke (Geist) und ob der Geist gezeigt wird. */
  bestRun: StoredRun | null;
  ghostOn: boolean;
  onRunStart: (level: string) => void;
  onRunFinish: (result: LaborRunResult) => void;
  onCameraChange: (mode: WorldCameraMode) => void;
  onReset: () => void;
  onHudUpdate: (hud: LaborHudSnapshot) => void;
  /** VR-Sitzung (#2063): Renderer-Brücke für den Knopf „In VR betreten“. */
  vrStore?: WorldVrStore;
  /** Laufen in VR: gemeinsame Einstellungen aller Welten (hier gibt es nur die Ich-Ansicht). */
  vrLoco?: VrLocomotionSettings;
}

/** Kennungen und Ort des Übungs-Dummys (#1763): steht auf dem ebenen Startboden und lässt sich schubsen. */
export const LABOR_SELF_ID = 'ich';
export const LABOR_DUMMY_ID = 'dummy';
export const LABOR_DUMMY_HOME: readonly [number, number, number] = [3, 0, 0];
const DUMMY_LIMITS = { minX: -3.4, maxX: 7, maxAbsZ: 3.4 } as const;

function dummyLabel(s: CharacterMotionState): string {
  if (isStaggered(s)) return 'stolpert';
  if (isPushImmune(s)) return 'erholt sich';
  return 'steht';
}

const NEUTRAL_INPUT: CharacterMoveInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, sprintHeld: false, actionPressed: false, climbAxis: 0 };

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r <= -Math.PI) r += Math.PI * 2;
  return r;
}

/** Kurzbezeichnung eines besonderen Bewegungszustands für die Messleiste. */
function motionLabel(s: CharacterMotionState): string {
  if (s.ledge?.mode === 'hang') return isShimmying(s) ? 'Kante: hangelt' : 'Kante: hängt';
  if (s.ledge?.mode === 'mantle') return 'Kante: Hochziehen';
  if (s.ladder?.active) return 'Leiter';
  if (s.swim?.mode === 'dive') return 'Tauchen';
  if (s.swim?.mode === 'swim') return 'Schwimmen';
  if (s.glide?.mode === 'fly') return 'Fliegen';
  if (s.glide?.mode === 'glide') return 'Gleiten';
  if (isRolling(s)) return 'Rolle';
  if (isDucking(s)) return Math.hypot(s.vel[0], s.vel[2]) > 0.15 ? 'Kriechen' : 'Ducken';
  if (s.doubleJump && !s.grounded && s.doubleJump.ms > 0) return 'Doppelsprung';
  if (isDiving(s)) return 'Hecht';
  if (isStaggered(s)) return 'Stolpern';
  if (isPushImmune(s)) return 'Erholung';
  return '';
}

/** Abstand zum Geist an der aktuellen Stelle in ms (negativ = vor dem Geist); nur während des Laufs. */
function ghostDelta(ctl: RunControl): number | null {
  if (!ctl.ghost || ctl.run.phase !== 'running' || !ctl.ghostOn) return null;
  const x = ctl.lastX;
  const step = ghostStepAtX(ctl.ghost, x);
  if (step === null) return null;
  return runMs(ctl.run) - runStepsToMs(Math.max(0, step - ctl.ghostLead));
}

function createDummy(): CharacterMotionState {
  return { ...createCharacterMotionState([...LABOR_DUMMY_HOME]), grounded: true };
}

function RampMesh({ ramp }: { ramp: LaborRamp }) {
  const geometry = useMemo(() => {
    const data = buildLaborRampTrimesh(ramp);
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

function TerrainMesh() {
  const built = useMemo<BuiltVoxelObject>(
    () =>
      buildVoxelBoxes(
        'bwl-terrain',
        LABOR_BLOCKS.map((b) => ({ at: b.center, size: b.size, color: b.color, outline: false })),
        { mode: 'merged', outline: false },
      ),
    [],
  );
  useEffect(() => () => built.dispose(), [built]);
  return <primitive object={built.group} />;
}

/** Beschriftung einer Messlatte als flaches Schild (Canvas-Textur, ein Draw-Call je Schild). */
function Label({ text, position }: { text: string; position: [number, number, number] }) {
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
      ctx.font = 'bold 52px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 50);
    }
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={position} scale={[1.5, 0.56, 1]}>
      <spriteMaterial map={texture} depthWrite={false} />
    </sprite>
  );
}

interface ControllerProps {
  manager: WorldInputManager;
  cameraMode: WorldCameraMode;
  inputRef: RefObject<CharacterMoveInput>;
  physicsStateRef: RefObject<CharacterMotionState | null>;
  viewPosRef: RefObject<[number, number, number] | null>;
  frictionRef: RefObject<number | null>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  goalReachedRef: RefObject<boolean>;
  jumpMeter: JumpMeter;
  neighborsRef: RefObject<readonly PushNeighbor[] | null>;
  dummyStateRef: RefObject<CharacterMotionState>;
  dummyMeshRef: RefObject<Group | null>;
  ghostMeshRef: RefObject<Group | null>;
  runCtl: RefObject<RunControl>;
  onHudUpdate: (hud: LaborHudSnapshot) => void;
  /** Laufen in VR (#2063). */
  vrLoco: VrLocomotionSettings;
  vrWalk: WorldVrWalkApi;
  walkRef: RefObject<WorldVrWalkState>;
  comfortVignetteRef: RefObject<number | null>;
}

/** Zeitnahme und Geist der Bühne (#1765); wird von `onStep` (feste Schritte) und vom Bildtakt gelesen. */
interface RunControl {
  run: RunState;
  ghost: GhostTrack | null;
  /** Schritte vor dem Start der Uhr in der Aufzeichnung des Geists. */
  ghostLead: number;
  ghostMs: number | null;
  ghostOn: boolean;
  /** Letzte waagerechte Lage (x) für den Abstand zum Geist. */
  lastX: number;
}

function LaborController({
  manager,
  cameraMode,
  inputRef,
  physicsStateRef,
  viewPosRef,
  frictionRef,
  playerPoseRef,
  cameraTargetRef,
  goalReachedRef,
  jumpMeter,
  neighborsRef,
  dummyStateRef,
  dummyMeshRef,
  ghostMeshRef,
  runCtl,
  onHudUpdate,
  vrLoco,
  vrWalk,
  walkRef,
  comfortVignetteRef,
}: ControllerProps) {
  const gl = useThree((st) => st.gl);
  const dummyAccRef = useRef(0);
  const dummyConfig = useMemo(() => characterConfigFor('precise'), []);
  const prevPhysicsRef = useRef<CharacterMotionState | null>(null);
  const latchedJumpRef = useRef(false);
  const latchedActionRef = useRef(false);
  const hudTimerRef = useRef(0);

  // Läufe werden aufgezeichnet (Geist, Bestzeit): nur Gleiten, damit nichts außerhalb der Aufzeichnung geschieht.
  useEffect(() => {
    manager.setConfig({ xrMoveMode: 'smooth', xrTurnMode: vrLoco.turn });
  }, [manager, vrLoco.turn]);

  useFrame((_, rawDt, xrFrame) => {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 1 / 60;

    // Sprungflanke halten, bis WorldPhysics einen festen Schritt gerechnet hat.
    const latest = physicsStateRef.current;
    if (latest !== prevPhysicsRef.current) {
      prevPhysicsRef.current = latest;
      latchedJumpRef.current = false;
      latchedActionRef.current = false;
      if (latest) jumpMeter.update(latest.grounded, latest.pos);
    }
    const xrSession = gl.xr.isPresenting ? gl.xr.getSession() : null;
    const sample = manager.sample(dt, xrSession as never);
    // Ich-Ansicht in VR (#2063): „vorwärts“ ist die Blickrichtung des Kopfes; der Rig folgt der Figur nach dem Physikschritt.
    const walk = vrWalk.begin({
      active: true,
      session: xrSession !== null,
      xrFrame: xrFrame as XRFrame | undefined,
      settings: { move: 'smooth', turn: vrLoco.turn, vignette: vrLoco.vignette },
      dt,
      sample: { lookYaw: sample.input.lookYaw, lookDeltaX: sample.input.lookDelta[0], comfortVignette: sample.comfortVignette, teleportAiming: false },
      feet: physicsStateRef.current?.pos ?? LABOR_SPAWN,
      canTeleport: false,
      reducedMotion: prefersReducedMotion(),
    });
    comfortVignetteRef.current = walk.comfort ?? 0;
    walkRef.current = { want: true, rigYaw: walk.rigYaw };
    if (sample.input.jumpPressed) latchedJumpRef.current = true;
    if (sample.input.actionPressed) latchedActionRef.current = true;
    const move = walk.inEgo ? vrMoveWorld(sample.input.move, walk.viewYaw) : projectMoveToWorld(sample.input.move, cameraMode, sample.input.lookYaw);
    // Auf die Auflösung der Aufzeichnung gerundet (#1765): so rechnet die Physik genau mit dem, was gespeichert wird.
    inputRef.current = {
      ...quantizeRunInput({
        moveX: move.x,
        moveZ: move.z,
        jumpHeld: sample.input.jumpHeld,
        jumpPressed: latchedJumpRef.current,
        sprintHeld: sample.input.sprintHeld,
        actionPressed: latchedActionRef.current,
        // Stick vor/zurück steuert auf der Leiter auf/ab, unabhängig von der Kamera.
        climbAxis: sample.input.move[1],
      }),
      // Ducken (#1831): nicht Teil der Aufzeichnung, deshalb gilt die Duck-Taste nicht während der Zeitnahme.
      crouchHeld: sample.input.crouchHeld === true && runCtl.current.run.phase !== 'running',
    } as CharacterMoveInput;

    const phys = physicsStateRef.current;
    const pose = playerPoseRef.current;

    // Übungs-Dummy: derselbe Bewegungskern im festen Schritt, ohne Steuerung; schiebt sich sanft von der Figur weg.
    const advance = advanceFixedSteps(dummyAccRef.current, dt);
    dummyAccRef.current = advance.accumulator;
    for (let i = 0; i < advance.steps; i += 1) {
      let d = stepOnFlatGround(dummyStateRef.current, { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false }, dummyConfig, 0);
      if (phys) {
        const nudge = separationOffset(LABOR_DUMMY_ID, d.pos, [{ id: LABOR_SELF_ID, pos: phys.pos }], FIXED_STEP);
        d = { ...d, pos: [d.pos[0] + nudge[0], d.pos[1], d.pos[2] + nudge[1]] };
      }
      const x = Math.max(DUMMY_LIMITS.minX, Math.min(DUMMY_LIMITS.maxX, d.pos[0]));
      const z = Math.max(-DUMMY_LIMITS.maxAbsZ, Math.min(DUMMY_LIMITS.maxAbsZ, d.pos[2]));
      dummyStateRef.current = { ...d, pos: [x, d.pos[1], z] };
    }
    const dummy = dummyStateRef.current;
    // Während der Zeitnahme gibt es den Dummy nicht: sonst wäre ein Lauf aus den Eingaben allein nicht wiederholbar (#1765).
    const running = runCtl.current.run.phase === 'running';
    neighborsRef.current = running ? null : [{ id: LABOR_DUMMY_ID, pos: dummy.pos, vel: dummy.vel }];
    const mesh = dummyMeshRef.current;
    if (mesh) {
      mesh.visible = !running;
      mesh.position.set(dummy.pos[0], dummy.pos[1] + 0.7, dummy.pos[2]);
      // Stolpern: leicht nach hinten gekippt, in der Erholung wieder aufrecht.
      mesh.rotation.z = isStaggered(dummy) ? -0.35 : 0;
    }

    const ctl = runCtl.current;
    const ghostMesh = ghostMeshRef.current;
    if (ghostMesh) {
      const g = ctl.ghostOn && ctl.ghost ? ghostAt(ctl.ghost, ctl.ghostLead + ctl.run.steps) : null;
      ghostMesh.visible = g !== null;
      if (g) ghostMesh.position.set(g.pos[0], g.pos[1] + 0.7, g.pos[2]);
    }

    if (phys) {
      const feet = viewPosRef.current ?? phys.pos;
      pose.pos = [feet[0], feet[1], feet[2]];
      pose.vel = [phys.vel[0], phys.vel[1], phys.vel[2]];
      pose.grounded = phys.grounded;
      // Der Zustand des Bewegungskerns wählt Hecht, Kante, Leiter, Wand, Eis-Auslauf und Stolpern (#1819).
      pose.motion = phys;
      pose.motionInput = { surfaceFriction: frictionRef.current, steering: Math.hypot(move.x, move.z) > 0.1 };
      if (cameraMode === 'first') {
        pose.yaw = sample.input.lookYaw + Math.PI;
      } else if (Math.hypot(phys.vel[0], phys.vel[2]) > 0.2) {
        const target = Math.atan2(phys.vel[0], phys.vel[2]);
        pose.yaw = wrapAngle(pose.yaw + wrapAngle(target - pose.yaw) * Math.min(1, dt * 12));
      }
    }
    cameraTargetRef.current = {
      pos: pose.pos,
      vel: pose.vel,
      yaw: sample.input.lookYaw,
      pitch: Math.max(-1.05, Math.min(0.85, sample.lookPitch)),
    };

    hudTimerRef.current += rawDt;
    if (hudTimerRef.current >= 0.1) {
      hudTimerRef.current = 0;
      onHudUpdate({
        physicsReady: Boolean(phys),
        grounded: pose.grounded,
        speed: Math.hypot(pose.vel[0], pose.vel[2]),
        x: pose.pos[0],
        y: pose.pos[1],
        lastJump: jumpMeter.last,
        goalReached: goalReachedRef.current,
        mode: phys ? motionLabel(phys) : '',
        dummy: dummyLabel(dummy),
        runPhase: ctl.run.phase,
        runMs: runMs(ctl.run),
        runCheckpoints: ctl.run.reached + 1,
        runRespawns: ctl.run.respawns,
        ghostMs: ctl.ghost ? ctl.ghostMs : null,
        ghostDeltaMs: ghostDelta(ctl),
        goalBlocked: ctl.run.goalBlocked,
      });
    }
    // Nach der Physik (-2), vor Figur und Kamera (0): sonst zeigen diese den Stand des vorigen Bildes.
  }, -1);

  return null;
}

export function LaborStage({
  playerFigure,
  cameraMode,
  quality,
  forceTouch,
  resetNonce,
  profile,
  doubleJump,
  groundMarker,
  plumb,
  pushNonce,
  dummyNonce,
  bestRun,
  ghostOn,
  onRunStart,
  onRunFinish,
  onCameraChange,
  onReset,
  onHudUpdate,
  vrStore,
  vrLoco = DEFAULT_VR_LOCOMOTION,
}: LaborStageProps) {
  const ownVrStore = useMemo(() => createWorldVrStore(), []);
  const vr = vrStore ?? ownVrStore;
  const vrPresenting = useWorldVrPresenting(vr);
  // Laufen in VR (#2063): das Labor hat kein Tischmodell, in der Sitzung gilt immer die Ich-Ansicht.
  const vrWalk = useWorldVrWalk(vr);
  const vrWalkRef = useRef<WorldVrWalkState>({ want: false, rigYaw: 0 });
  const vrForearmsRef = useRef<{ left?: VrForearm | null; right?: VrForearm | null }>({});
  const comfortVignetteRef = useRef<number | null>(0);
  const viewMode: WorldCameraMode = vrPresenting ? 'first' : cameraMode;
  const level = laborLevelId(profile);
  const runCtl = useRef<RunControl>({ run: createRun(LABOR_SPAWN), ghost: null, ghostLead: 0, ghostMs: null, ghostOn, lastX: LABOR_SPAWN[0] });
  const recorder = useMemo(() => new RunRecorder(), []);
  const ghostRecorder = useMemo(() => new GhostRecorder(), []);
  const ghostMeshRef = useRef<Group | null>(null);
  const onRunStartRef = useRef(onRunStart);
  onRunStartRef.current = onRunStart;
  const onRunFinishRef = useRef(onRunFinish);
  onRunFinishRef.current = onRunFinish;
  runCtl.current.ghostOn = ghostOn;
  const neighborsRef = useRef<readonly PushNeighbor[] | null>(null);
  const incomingPushRef = useRef<PushEvent[]>([]);
  const dummyStateRef = useRef<CharacterMotionState>(createDummy());
  const dummyMeshRef = useRef<Group | null>(null);
  const stageHostRef = useRef<HTMLDivElement>(null);
  const terrainGroupRef = useRef<Group>(null);
  const obstaclesRef = useRef<readonly Object3D[] | null>(null);
  const inputRef = useRef<CharacterMoveInput>({ ...NEUTRAL_INPUT });
  const physicsStateRef = useRef<CharacterMotionState | null>(null);
  // Lage fürs Bild (zwischen den festen Physikschritten gemittelt).
  const viewPosRef = useRef<[number, number, number] | null>(null);
  const frictionRef = useRef<number | null>(null);
  const goalReachedRef = useRef(false);
  const platformRefs = useRef(new Map<string, Object3D>());
  const playerClipRef = useRef('stehen');
  const jumpMeter = useMemo(() => new JumpMeter(), []);
  const playerPoseRef = useRef<AvatarPoseRefState>({ pos: [...LABOR_SPAWN], vel: [0, 0, 0], yaw: Math.PI / 2, grounded: false, action: null });
  const cameraTargetRef = useRef<WorldCameraTarget>({ pos: [...LABOR_SPAWN], vel: [0, 0, 0], yaw: 0, pitch: 0 });

  const manager = useMemo(
    () => new WorldInputManager({ reducedMotion: prefersReducedMotion(), onResetView: () => onReset() }),
    [onReset],
  );

  const physicsOptions = useMemo<WorldPhysicsOptions>(
    () => ({
      spawn: [LABOR_SPAWN[0], LABOR_SPAWN[1], LABOR_SPAWN[2]],
      selfId: LABOR_SELF_ID,
      colliders: buildLaborStaticColliders(),
      platforms: LABOR_PLATFORMS,
      sensors: LABOR_SENSORS,
      profile,
      ...(doubleJump ? { doubleJump: true } : {}),
    }),
    [profile, doubleJump],
  );

  useEffect(() => {
    const el = stageHostRef.current;
    if (!el) return;
    const detach = manager.attach(el);
    const modes: readonly WorldCameraMode[] = ['third', 'first', 'side25d', 'topdown', 'vrDiorama'];
    const onKey = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.code === 'KeyV') onCameraChange(modes[(modes.indexOf(cameraMode) + 1) % modes.length]!);
      else if (ev.code === 'KeyR') onReset();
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

  // Neu starten (Knopf, Taste R) und Profilwechsel: Figur zurück an den Start.
  useEffect(() => {
    goalReachedRef.current = false;
    physicsStateRef.current = null;
    runCtl.current.run = createRun(LABOR_SPAWN);
    runCtl.current.lastX = LABOR_SPAWN[0];
    recorder.reset();
    ghostRecorder.start(LABOR_SPAWN);
    jumpMeter.reset();
    playerPoseRef.current = { pos: [...LABOR_SPAWN], vel: [0, 0, 0], yaw: Math.PI / 2, grounded: false, action: null };
    manager.setLookAngles(0, 0);
  }, [resetNonce, profile, doubleJump, manager, jumpMeter, recorder, ghostRecorder]);

  // Geist: die beste eigene Aufzeichnung dieser Strecke (nur zwischen den Läufen gewechselt, nicht mitten im Lauf).
  useEffect(() => {
    const ctl = runCtl.current;
    const track = bestRun ? decodeGhost(bestRun.ghost) : null;
    const decoded = bestRun ? decodeReplay(bestRun.replay) : null;
    ctl.ghost = track && decoded ? track : null;
    ctl.ghostLead = decoded?.lead ?? 0;
    ctl.ghostMs = bestRun?.ms ?? null;
  }, [bestRun, resetNonce]);

  // Zeitnahme: nach jedem festen Schritt aufzeichnen und auswerten (#1765).
  const handleStep = useCallback(
    (info: WorldStepInfo) => {
      frictionRef.current = info.surface?.friction ?? null;
      const ctl = runCtl.current;
      // Mit Doppelsprung gibt es keine Zeitnahme: die Aufzeichnung kennt ihn nicht (Läufe müssen wiederholbar bleiben).
      if (doubleJump) return;
      if (ctl.run.phase === 'finished') return;
      recorder.push(info.input);
      ghostRecorder.push(info.state.pos);
      ctl.lastX = info.state.pos[0];
      const before = ctl.run.phase;
      ctl.run = stepRun(ctl.run, LABOR_RUN_CONFIG, { input: info.input, pos: info.state.pos, events: info.events });
      if (before === 'ready' && ctl.run.phase === 'running') onRunStartRef.current(level);
      if (ctl.run.phase === 'finished') {
        onRunFinishRef.current({
          level,
          ms: runMs(ctl.run),
          respawns: ctl.run.respawns,
          replay: recorder.encode({ level, profile, lead: ctl.run.lead }),
          ghost: encodeGhost(ghostRecorder.track()),
          checkpoints: LABOR_RUN_CONFIG.checkpoints,
        });
      }
    },
    [recorder, ghostRecorder, level, profile, doubleJump],
  );

  // Test-Schaltfläche „Stoß auslösen“: ein Stoß des Dummys auf die eigene Figur (vorwärts, mittlere Stärke).
  useEffect(() => {
    if (pushNonce > 0 && runCtl.current.run.phase !== 'running') incomingPushRef.current.push({ fromId: LABOR_DUMMY_ID, toId: LABOR_SELF_ID, dir: [1, 0], strength: 6, seq: pushNonce });
  }, [pushNonce]);

  useEffect(() => {
    dummyStateRef.current = createDummy();
  }, [dummyNonce, resetNonce]);

  // Treffer der eigenen Figur auf den Dummy: das Opfer (hier der Dummy) wendet den Impuls selbst an.
  const handlePush = useCallback((push: PushEvent) => {
    if (push.toId === LABOR_DUMMY_ID) dummyStateRef.current = applyPush(dummyStateRef.current, push).state;
  }, []);

  const handleSensorEvent = useCallback((ev: WorldSensorEvent) => {
    if (ev.kind === 'goal') goalReachedRef.current = true;
  }, []);

  return (
    <div ref={stageHostRef} className="spw-stage" tabIndex={0} aria-label="3D-Bewegungslabor">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 3.2, 6.2], fov: 55, near: 0.1, far: 200 }}
        gl={{ antialias: quality === 'schoen', powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#cfe6f5']} />
        <fog attach="fog" args={['#cfe6f5', 40, 120]} />
        <ambientLight intensity={0.65} />
        <hemisphereLight args={['#fff7e4', '#6d7a55', 0.65]} />
        <directionalLight position={[12, 18, 10]} intensity={1.05} />

        <LaborController
          manager={manager}
          cameraMode={viewMode}
          vrLoco={vrLoco}
          vrWalk={vrWalk}
          walkRef={vrWalkRef}
          comfortVignetteRef={comfortVignetteRef}
          inputRef={inputRef}
          physicsStateRef={physicsStateRef}
          viewPosRef={viewPosRef}
          frictionRef={frictionRef}
          playerPoseRef={playerPoseRef}
          cameraTargetRef={cameraTargetRef}
          goalReachedRef={goalReachedRef}
          jumpMeter={jumpMeter}
          neighborsRef={neighborsRef}
          dummyStateRef={dummyStateRef}
          dummyMeshRef={dummyMeshRef}
          ghostMeshRef={ghostMeshRef}
          runCtl={runCtl}
          onHudUpdate={onHudUpdate}
        />

        <WorldPhysics
          key={`${resetNonce}-${profile}-${doubleJump ? 'dj' : 'ein'}`}
          options={physicsOptions}
          inputRef={inputRef}
          stateRef={physicsStateRef}
          viewRef={viewPosRef}
          platformRefs={platformRefs}
          onSensorEvent={handleSensorEvent}
          neighborsRef={neighborsRef}
          incomingPushRef={incomingPushRef}
          onPush={handlePush}
          onStep={handleStep}
        />
        <WorldVrFollow api={vrWalk} walkRef={vrWalkRef} stateRef={physicsStateRef} />

        <WorldCameraRig
          mode={viewMode}
          comfortVignetteRef={comfortVignetteRef}
          targetRef={cameraTargetRef}
          obstaclesRef={obstaclesRef}
          dioramaBounds={{ center: [LABOR_END_X / 2, 1.2, 0], span: LABOR_END_X + 20, tableCenter: [0, 0.85, 0], tableWidth: 2.2 }}
          config={{ dioramaCenter: [LABOR_END_X / 2, 1.2, 0], dioramaDistance: 90 }}
        />

        <group ref={terrainGroupRef} name="bwl-terrain-group">
          <TerrainMesh />
          {LABOR_RAMPS.map((r) => (
            <RampMesh key={r.id} ramp={r} />
          ))}
        </group>

        {LABOR_BLOCKS.filter((b) => b.label).map((b) => (
          <Label key={b.id} text={b.label!} position={b.labelAt ? [b.labelAt[0], b.labelAt[1], b.labelAt[2]] : [b.center[0], b.center[1] + b.size[1] / 2 + 0.6, 0]} />
        ))}
        {LABOR_RAMPS.filter((r) => r.label).map((r) => (
          <Label key={r.id} text={r.label} position={[(r.x0 + r.x1) / 2, Math.max(r.y0, r.y1) + 0.9, 0]} />
        ))}

        {LABOR_WIND_ZONES.map((z) => (
          <mesh key={z.id} name={z.id} position={z.position}>
            <boxGeometry args={[z.half[0] * 2, z.half[1] * 2, z.half[2] * 2]} />
            <meshBasicMaterial color="#9fd8ff" transparent opacity={0.18} depthWrite={false} />
          </mesh>
        ))}

        {LABOR_LADDER_ZONES.map((z) => (
          <mesh key={z.id} name={z.id} position={z.position}>
            <boxGeometry args={[z.half[0] * 2, z.half[1] * 2, z.half[2] * 2]} />
            <meshBasicMaterial color="#c99a5b" transparent opacity={0.28} depthWrite={false} />
          </mesh>
        ))}

        {LABOR_WATER_ZONES.map((z) => (
          <mesh key={z.id} name={z.id} position={z.position}>
            <boxGeometry args={[z.half[0] * 2, z.half[1] * 2, z.half[2] * 2]} />
            <meshBasicMaterial color="#4aa8d8" transparent opacity={0.35} depthWrite={false} />
          </mesh>
        ))}

        {LABOR_AIR_ZONES.map((z) => (
          <mesh key={z.id} name={z.id} position={z.position}>
            <boxGeometry args={[z.half[0] * 2, z.half[1] * 2, z.half[2] * 2]} />
            <meshBasicMaterial color={z.kind === 'fly' ? '#ffffff' : '#ffe9a8'} transparent opacity={0.16} depthWrite={false} />
          </mesh>
        ))}

        {LABOR_PLATFORMS.map((plat) => (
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

        <group ref={dummyMeshRef} name="bwl-dummy" position={[LABOR_DUMMY_HOME[0], 0.7, LABOR_DUMMY_HOME[2]]}>
          <mesh>
            <capsuleGeometry args={[0.28, 0.84, 4, 12]} />
            <meshToonMaterial ref={(m) => void (m && ruesteSaum(m))} color="#e2745b" />
          </mesh>
        </group>

        <group ref={ghostMeshRef} name="bwl-geist" visible={false}>
          <mesh>
            <capsuleGeometry args={[0.28, 0.84, 4, 12]} />
            <meshBasicMaterial color="#6fb7ff" transparent opacity={0.35} depthWrite={false} />
          </mesh>
        </group>

        <AvatarRig3D
          spec={playerFigure}
          poseRef={playerPoseRef}
          clipRef={playerClipRef}
          hidePerson={viewMode === 'first'}
          quality={quality}
          showPet={false}
          outline={false}
        />
        <GroundMarker poseRef={playerPoseRef} obstaclesRef={obstaclesRef} enabled={groundMarker} plumb={plumb} />
        <WorldVrWalkScene
          store={vr}
          api={vrWalk}
          showArms={vrPresenting && vrLoco.arms}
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
          { id: 'action', label: 'Hecht' },
          { id: 'crouch', label: 'Ducken' },
        ]}
        {...(forceTouch ? { forceShow: true } : {})}
      />
    </div>
  );
}

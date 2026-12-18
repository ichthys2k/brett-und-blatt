/*
 * Lazy-geladene 3D-Bühne für `#/bewegungslabor` (#1759 M0): schlanke Verwandte der Spielwiese-Bühne
 * ohne Mehrspieler und NPC. Eingabe -> `WorldPhysics` (fester 60-Hz-Schritt, wählbares Profil) ->
 * Avatar mit Bodenkreis; dazu Messwerte (Tempo, letzter Sprung) und beschriftete Messlatten.
 */
import type { FigureSpec } from '@brett-und-blatt/engine';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import {
  WorldPhysics,
  isDiving,
  type CharacterMotionState,
  type CharacterMoveInput,
  type CharacterProfileId,
  type WorldPhysicsOptions,
  type WorldSensorEvent,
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
} from '@brett-und-blatt/welt3d';
import { Canvas, useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, CanvasTexture, Group, SRGBColorSpace, type Object3D } from 'three';
import { projectMoveToWorld } from '../spielwiese/playgroundCourse';
import {
  JumpMeter,
  LABOR_BLOCKS,
  LABOR_END_X,
  LABOR_LADDER_ZONES,
  LABOR_PLATFORMS,
  LABOR_RAMPS,
  LABOR_SENSORS,
  LABOR_SPAWN,
  LABOR_WIND_ZONES,
  buildLaborRampTrimesh,
  buildLaborStaticColliders,
  type JumpReading,
  type LaborRamp,
} from './laborCourse';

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
  /** Besonderer Bewegungszustand (Hecht, Kante, Hochziehen, Leiter) oder leer. */
  mode: string;
}

export interface LaborStageProps {
  playerFigure: FigureSpec;
  cameraMode: WorldCameraMode;
  quality: Figure3dQuality;
  forceTouch: boolean;
  resetNonce: number;
  profile: CharacterProfileId;
  groundMarker: boolean;
  plumb: boolean;
  onCameraChange: (mode: WorldCameraMode) => void;
  onReset: () => void;
  onHudUpdate: (hud: LaborHudSnapshot) => void;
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
  if (s.ledge?.mode === 'hang') return 'Kante: hängt';
  if (s.ledge?.mode === 'mantle') return 'Kante: Hochziehen';
  if (s.ladder?.active) return 'Leiter';
  if (isDiving(s)) return 'Hecht';
  return '';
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
  playerPoseRef: RefObject<AvatarPoseRefState>;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  goalReachedRef: RefObject<boolean>;
  jumpMeter: JumpMeter;
  onHudUpdate: (hud: LaborHudSnapshot) => void;
}

function LaborController({
  manager,
  cameraMode,
  inputRef,
  physicsStateRef,
  playerPoseRef,
  cameraTargetRef,
  goalReachedRef,
  jumpMeter,
  onHudUpdate,
}: ControllerProps) {
  const prevPhysicsRef = useRef<CharacterMotionState | null>(null);
  const latchedJumpRef = useRef(false);
  const latchedActionRef = useRef(false);
  const hudTimerRef = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 1 / 60;

    // Sprungflanke halten, bis WorldPhysics einen festen Schritt gerechnet hat.
    const latest = physicsStateRef.current;
    if (latest !== prevPhysicsRef.current) {
      prevPhysicsRef.current = latest;
      latchedJumpRef.current = false;
      latchedActionRef.current = false;
      if (latest) jumpMeter.update(latest.grounded, latest.pos);
    }
    const sample = manager.sample(dt);
    if (sample.input.jumpPressed) latchedJumpRef.current = true;
    if (sample.input.actionPressed) latchedActionRef.current = true;
    const move = projectMoveToWorld(sample.input.move, cameraMode, sample.input.lookYaw);
    inputRef.current = {
      moveX: move.x,
      moveZ: move.z,
      jumpHeld: sample.input.jumpHeld,
      jumpPressed: latchedJumpRef.current,
      sprintHeld: sample.input.sprintHeld,
      actionPressed: latchedActionRef.current,
      // Stick vor/zurück steuert auf der Leiter auf/ab, unabhängig von der Kamera.
      climbAxis: sample.input.move[1],
    };

    const phys = physicsStateRef.current;
    const pose = playerPoseRef.current;
    if (phys) {
      pose.pos = [phys.pos[0], phys.pos[1], phys.pos[2]];
      pose.vel = [phys.vel[0], phys.vel[1], phys.vel[2]];
      pose.grounded = phys.grounded;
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
      });
    }
  });

  return null;
}

export function LaborStage({
  playerFigure,
  cameraMode,
  quality,
  forceTouch,
  resetNonce,
  profile,
  groundMarker,
  plumb,
  onCameraChange,
  onReset,
  onHudUpdate,
}: LaborStageProps) {
  const stageHostRef = useRef<HTMLDivElement>(null);
  const terrainGroupRef = useRef<Group>(null);
  const obstaclesRef = useRef<readonly Object3D[] | null>(null);
  const inputRef = useRef<CharacterMoveInput>({ ...NEUTRAL_INPUT });
  const physicsStateRef = useRef<CharacterMotionState | null>(null);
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
      colliders: buildLaborStaticColliders(),
      platforms: LABOR_PLATFORMS,
      sensors: LABOR_SENSORS,
      profile,
    }),
    [profile],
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
    jumpMeter.reset();
    playerPoseRef.current = { pos: [...LABOR_SPAWN], vel: [0, 0, 0], yaw: Math.PI / 2, grounded: false, action: null };
    manager.setLookAngles(0, 0);
  }, [resetNonce, profile, manager, jumpMeter]);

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
          cameraMode={cameraMode}
          inputRef={inputRef}
          physicsStateRef={physicsStateRef}
          playerPoseRef={playerPoseRef}
          cameraTargetRef={cameraTargetRef}
          goalReachedRef={goalReachedRef}
          jumpMeter={jumpMeter}
          onHudUpdate={onHudUpdate}
        />

        <WorldPhysics
          key={`${resetNonce}-${profile}`}
          options={physicsOptions}
          inputRef={inputRef}
          stateRef={physicsStateRef}
          platformRefs={platformRefs}
          onSensorEvent={handleSensorEvent}
        />

        <WorldCameraRig
          mode={cameraMode}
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

        <AvatarRig3D
          spec={playerFigure}
          poseRef={playerPoseRef}
          clipRef={playerClipRef}
          hidePerson={cameraMode === 'first'}
          quality={quality}
          showPet={false}
          outline={false}
        />
        <GroundMarker poseRef={playerPoseRef} obstaclesRef={obstaclesRef} enabled={groundMarker} plumb={plumb} />
      </Canvas>

      <WorldTouchControls
        manager={manager}
        showLookStick={cameraMode === 'third' || cameraMode === 'first'}
        actions={[
          { id: 'jump', label: 'Sprung' },
          { id: 'action', label: 'Hecht' },
        ]}
        {...(forceTouch ? { forceShow: true } : {})}
      />
    </div>
  );
}

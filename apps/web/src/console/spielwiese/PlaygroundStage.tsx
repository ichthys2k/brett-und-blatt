/*
 * Lazy-geladene 3D-Bühne für `#/spielwiese` (#1611, W3 #1615).
 * Kombiniert WorldInputManager, WorldTouchControls, WorldCameraRig (5 Modi),
 * WorldPhysics (Rapier CharacterController), BoxBuilder-Voxel und AvatarRig3D.
 */
import { DEFAULT_FIGURE, figureFromSeed, parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import {
  WorldPhysics,
  type CharacterMotionState,
  type CharacterMoveInput,
  type WorldPhysicsOptions,
  type WorldSensorEvent,
} from '@brett-und-blatt/physik3d';
import {
  AvatarRig3D,
  WorldCameraRig,
  WorldInputManager,
  WorldTouchControls,
  buildVoxelBlueprint,
  buildVoxelBoxes,
  prefersReducedMotion,
  type AvatarPoseRefState,
  type BuiltVoxelObject,
  type VoxelBox,
  type WorldCameraMode,
  type WorldCameraTarget,
  type WorldContext,
  type WorldContextMetrics,
} from '@brett-und-blatt/welt3d';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, Group, Light, Mesh, type Object3D } from 'three';
import {
  PLAYGROUND_CAMERA_MODES,
  PLAYGROUND_NPC,
  PLAYGROUND_PLATFORMS,
  PLAYGROUND_RAMP,
  PLAYGROUND_SENSORS,
  PLAYGROUND_SPAWN,
  PLAYGROUND_STARS,
  PLAYGROUND_STATIC_BLOCKS,
  PLAYGROUND_VOXEL_PROPS,
  buildPlaygroundContext,
  buildPlaygroundStaticColliders,
  buildRampTrimesh,
  playgroundBudgetWarnings,
  type PlaygroundVoxelProp,
} from './playgroundCourse';
import { projectMoveToWorld } from './playgroundCourse';

declare global {
  interface Window {
    __worldContext?: WorldContext;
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
}

export interface PlaygroundStageProps {
  playerFigure: FigureSpec;
  cameraMode: WorldCameraMode;
  quality: Figure3dQuality;
  forceTouch: boolean;
  resetNonce: number;
  onCameraChange: (mode: WorldCameraMode) => void;
  onReset: () => void;
  onHudUpdate: (hud: PlaygroundHudSnapshot) => void;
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

function approachAngle(current: number, target: number, alpha: number): number {
  const diff = wrapAngle(target - current);
  return wrapAngle(current + diff * Math.min(1, Math.max(0, alpha)));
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
  const built = useMemo<BuiltVoxelObject>(() => {
    const boxes: VoxelBox[] = [];
    for (const block of PLAYGROUND_STATIC_BLOCKS) {
      boxes.push({
        at: block.position,
        size: block.size,
        color: block.color,
      });
      if (block.trimColor) {
        boxes.push({
          at: [block.position[0], block.position[1] + block.size[1] / 2 - 0.06, block.position[2]],
          size: [block.size[0] + 0.04, 0.12, block.size[2] + 0.04],
          color: block.trimColor,
          outline: false,
        });
      }
    }
    return buildVoxelBoxes('spw-static-terrain', boxes, { mode: 'merged', outline: true });
  }, []);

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
  inputRef: RefObject<CharacterMoveInput>;
  physicsStateRef: RefObject<CharacterMotionState | null>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  playerClipRef: RefObject<string>;
  npcPoseRef: RefObject<AvatarPoseRefState>;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  platformRefs: RefObject<Map<string, Object3D>>;
  starMeshesRef: RefObject<Map<string, Mesh>>;
  collectedRef: RefObject<Set<string>>;
  goalReachedRef: RefObject<boolean>;
  onHudUpdate: (hud: PlaygroundHudSnapshot) => void;
}

function PlaygroundController({
  manager,
  cameraMode,
  inputRef,
  physicsStateRef,
  playerPoseRef,
  playerClipRef,
  npcPoseRef,
  cameraTargetRef,
  platformRefs,
  starMeshesRef,
  collectedRef,
  goalReachedRef,
  onHudUpdate,
}: ControllerProps) {
  const { gl, scene } = useThree();
  const prevPhysicsRef = useRef<CharacterMotionState | null>(null);
  const latchedJumpRef = useRef(false);
  const playerActionUntilRef = useRef<{ action: string; until: number } | null>(null);
  const tickRef = useRef(0);
  const timeRef = useRef(0);
  const fpsAccRef = useRef({ frames: 0, sec: 0, fps: 60 });
  const lightCountRef = useRef(3);
  const hudTimerRef = useRef(0);

  useEffect(() => {
    let lights = 0;
    scene.traverse((obj) => {
      if (obj instanceof Light) lights += 1;
    });
    lightCountRef.current = lights;
  }, [scene]);

  useFrame((_, rawDt) => {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 1 / 60;
    timeRef.current += dt;

    // 1. Eingabe einsammeln; Sprungflanke erst löschen, wenn WorldPhysics tatsächlich einen Schritt gerechnet hat.
    const latestPhys = physicsStateRef.current;
    if (latestPhys !== prevPhysicsRef.current) {
      prevPhysicsRef.current = latestPhys;
      latchedJumpRef.current = false;
    }

    const sample = manager.sample(dt);
    if (sample.input.jumpPressed) latchedJumpRef.current = true;
    if (sample.input.primaryPressed) {
      playerActionUntilRef.current = { action: 'winken', until: timeRef.current + 1.1 };
    } else if (sample.input.secondaryPressed) {
      playerActionUntilRef.current = { action: 'jubeln', until: timeRef.current + 1.2 };
    }

    const worldMove = projectMoveToWorld(sample.input.move, cameraMode, sample.input.lookYaw);
    inputRef.current = {
      moveX: worldMove.x,
      moveZ: worldMove.z,
      jumpHeld: sample.input.jumpHeld,
      jumpPressed: latchedJumpRef.current,
      sprintHeld: sample.input.sprintHeld,
    };

    // 2. Physikstand übernehmen (sobald Rapier WASM bereit ist).
    const phys = physicsStateRef.current;
    const pose = playerPoseRef.current;
    if (phys) {
      tickRef.current += 1;
      pose.pos = [phys.pos[0], phys.pos[1], phys.pos[2]];
      pose.vel = [phys.vel[0], phys.vel[1], phys.vel[2]];
      pose.grounded = phys.grounded;

      const speedXZ = Math.hypot(phys.vel[0], phys.vel[2]);
      if (cameraMode === 'first') {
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

    // 4. Leistungsdaten messen (`PERF_BUDGET`).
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

    // 5. Maschinenlesbarer Agenten-Kontext auf `window.__worldContext`.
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
      });
    }
  });

  return null;
}

export function PlaygroundStage({
  playerFigure,
  cameraMode,
  quality,
  forceTouch,
  resetNonce,
  onCameraChange,
  onReset,
  onHudUpdate,
}: PlaygroundStageProps) {
  const stageHostRef = useRef<HTMLDivElement>(null);
  const dioramaGroupRef = useRef<Group>(null);
  const terrainGroupRef = useRef<Group>(null);
  const obstaclesRef = useRef<readonly Object3D[] | null>(null);

  const inputRef = useRef<CharacterMoveInput>({ ...NEUTRAL_CHARACTER_INPUT });
  const physicsStateRef = useRef<CharacterMotionState | null>(null);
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
    }),
    [],
  );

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
  }, [resetNonce, manager]);

  useEffect(
    () => () => {
      delete window.__worldContext;
    },
    [],
  );

  const handleSensorEvent = useCallback((ev: WorldSensorEvent) => {
    if (ev.kind === 'collectible') {
      collectedRef.current.add(ev.sensorId);
    } else if (ev.kind === 'goal') {
      goalReachedRef.current = true;
    }
  }, []);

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
          manager={manager}
          cameraMode={cameraMode}
          inputRef={inputRef}
          physicsStateRef={physicsStateRef}
          playerPoseRef={playerPoseRef}
          playerClipRef={playerClipRef}
          npcPoseRef={npcPoseRef}
          cameraTargetRef={cameraTargetRef}
          platformRefs={platformRefs}
          starMeshesRef={starMeshesRef}
          collectedRef={collectedRef}
          goalReachedRef={goalReachedRef}
          onHudUpdate={onHudUpdate}
        />

        <WorldPhysics
          key={resetNonce}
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
            hidePerson={cameraMode === 'first'}
            quality={quality}
            showPet={true}
            outline={false}
          />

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
      </Canvas>

      <WorldTouchControls
        manager={manager}
        showLookStick={cameraMode === 'third' || cameraMode === 'first'}
        actions={[
          { id: 'jump', label: 'Sprung' },
          { id: 'primary', label: 'Winken' },
        ]}
        {...(forceTouch ? { forceShow: true } : {})}
      />
    </div>
  );
}

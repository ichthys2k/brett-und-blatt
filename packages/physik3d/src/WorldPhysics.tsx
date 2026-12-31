/**
 * Echtzeit-Weltphysik mit Rapier `KinematicCharacterController`, bewegten Plattformen und Sensoren
 * (#1611, W2 #1614). Lässt `PhysicsTable` für Brettspiele vollständig unangetastet.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import type { Object3D } from 'three';
import type { ColliderSpec, Vec3 } from './colliders';
import { ensureRapier } from './rapierStart';
import {
  FIXED_STEP,
  advanceFixedSteps,
  blendStep,
  applyBounce,
  applySensorOutcome,
  characterConfigFor,
  createCharacterMotionState,
  createLadderMotion,
  createLedgeMotion,
  isOnLedge,
  finishCharacterMotion,
  sampleMovingPlatform,
  sanitizeSurface,
  stepCharacterVelocity,
  wallContactFromNormal,
  type CharacterEnvironment,
  type CharacterMotionState,
  type LadderContact,
  type LedgeContact,
  type WaterContact,
  type CharacterMoveInput,
  type CharacterPhysicsConfig,
  type CharacterProfileId,
  type SurfaceProps,
  type WallContact,
  type WallTags,
  type WorldPlatformSpec,
  type WorldSensorEvent,
  type WorldSensorSpec,
  type WorldStaticColliderSpec,
} from './characterLight';
import {
  applyPush,
  createPushSender,
  detectPushHits,
  separationOffset,
  tickPushSender,
  type PushEvent,
  type PushNeighbor,
  type PushSenderState,
} from './pushLight';
import { heightfieldY, planSections, type WorldColliderSections } from './sectionsLight';

export type { WorldColliderSections } from './sectionsLight';

/** Größter Plattform-Versatz (m) je Schritt, der noch als Fahrt gilt; mehr ist ein Zeitsprung. */
const PLATFORM_MAX_STEP = 1;

export interface WorldPhysicsOptions {
  spawn?: Vec3;
  colliders?: readonly (ColliderSpec | WorldStaticColliderSpec)[];
  platforms?: readonly WorldPlatformSpec[];
  /** Zusätzliche feste Körper, die nur abschnittsweise rund um die Figur geladen werden (#2250). */
  sections?: WorldColliderSections;
  sensors?: readonly WorldSensorSpec[];
  /** Wasser, dessen Spiegel sich ändert: Höhe (Welt-y) bei `(x, z)` oder `null`; wird in jedem Schritt gefragt. */
  waterAt?: (x: number, z: number) => number | null;
  /** Bewegungsprofil des Levels (Standard `precise`); `character` überschreibt einzelne Werte. */
  profile?: CharacterProfileId;
  character?: Partial<CharacterPhysicsConfig>;
  /** Kennung der eigenen Figur für Stöße (#1763, M4); ohne sie erkennt die Simulation keine Treffer. */
  selfId?: string;
  /** Gleiter immer erlaubt (Fähigkeit statt Gleitzone, #1823): mit gehaltener Sprungtaste fallend gleiten. */
  glider?: boolean;
  /** Gleitschirm: Wer beim Fallen die Sprungtaste hält und hoch genug ist, öffnet ihn (siehe `paragliderMinHeight`). */
  paraglider?: boolean;
  /** Doppelsprung als Fähigkeit (#1831, Standard aus): ein zweiter Sprung in der Luft je Luftphase. */
  doubleJump?: boolean;
}

export interface WorldPhysicsStepResult {
  state: CharacterMotionState;
  events: WorldSensorEvent[];
  /** Stöße, die die eigene Figur in diesem Schritt ausgelöst hat (an die Opfer zu senden). */
  pushes: PushEvent[];
  platformPositions: ReadonlyMap<string, Vec3>;
}

interface PlatformRuntime {
  spec: WorldPlatformSpec;
  body: RAPIER.RigidBody;
  colliderHandle: number;
  pos: Vec3;
}

/** Bewegt sich eine Plattform näher (m) an der Figur, rechnet die Welt sie vor der Bewegung nach. */
const PLATFORM_NEAR = 10;

/** So tief (m) darf die Figur im alten Boden stehen und wird trotzdem angehoben, wenn er unter ihr wächst. */
const LIFT_TOLERANCE = 0.3;

const IDENTITY_ROT = { x: 0, y: 0, z: 0, w: 1 };

function buildStaticColliderDesc(c: ColliderSpec | WorldStaticColliderSpec): RAPIER.ColliderDesc | null {
  if (c.kind === 'cuboid') {
    const desc = RAPIER.ColliderDesc.cuboid(Math.max(1e-4, c.half[0]), Math.max(1e-4, c.half[1]), Math.max(1e-4, c.half[2]));
    desc.setTranslation(c.position[0], c.position[1], c.position[2]);
    if (c.yaw) {
      desc.setRotation({ x: 0, y: Math.sin(c.yaw / 2), z: 0, w: Math.cos(c.yaw / 2) });
    }
    return desc;
  }
  if (c.kind === 'cylinder') {
    const desc = RAPIER.ColliderDesc.cylinder(Math.max(1e-4, c.halfHeight), Math.max(1e-4, c.radius));
    desc.setTranslation(c.position[0], c.position[1], c.position[2]);
    return desc;
  }
  if (c.kind === 'trimesh') {
    if (c.vertices.length < 9 || c.indices.length < 3) return null;
    const desc = RAPIER.ColliderDesc.trimesh(c.vertices, c.indices);
    if (c.position) desc.setTranslation(c.position[0], c.position[1], c.position[2]);
    return desc;
  }
  if (c.kind === 'heightfield') {
    const { nx, nz, step } = c;
    if (nx < 1 || nz < 1 || c.heights.length !== (nx + 1) * (nz + 1)) return null;
    // Rapier liest die Höhen spaltenweise (Spalte = x-Richtung, Zeile = z-Richtung) und zentriert das Feld im Ursprung.
    const h = new Float32Array((nx + 1) * (nz + 1));
    for (let ix = 0; ix <= nx; ix += 1) for (let iz = 0; iz <= nz; iz += 1) h[ix * (nz + 1) + iz] = c.heights[ix + iz * (nx + 1)]!;
    const desc = RAPIER.ColliderDesc.heightfield(nz, nx, h, { x: nx * step, y: 1, z: nz * step });
    desc.setTranslation(c.x0 + (nx * step) / 2, 0, c.z0 + (nz * step) / 2);
    return desc;
  }
  return null;
}

/**
 * Deterministische Rapier-Simulation für Jump'n'Run, Abenteuer und Aufbau-Spaziergang.
 * Läuft identisch in Vitest (Node/WASM) und in der Web-/VR-App.
 */
/** Beim Hängen liegt die Wand 6 cm entfernt (zu weit für die Wandprobe): ihre Richtung ist die des Griffs. */
function hangWall(normal: Vec3): WallContact | null {
  return wallContactFromNormal(normal);
}

export class WorldPhysicsSimulation {
  readonly config: CharacterPhysicsConfig;
  private readonly world: RAPIER.World;
  /** Seit dem letzten Schritt kamen Körper dazu, fielen weg oder wurden umgeschaltet: Abfragen sehen das erst nach einem Schritt. */
  private stale = false;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly charBody: RAPIER.RigidBody;
  private readonly charCollider: RAPIER.Collider;
  private charShape: RAPIER.Capsule;
  /** Höhe der Kapselmitte über dem Fußpunkt; ändert sich beim Ducken (#1831). */
  private centerOffsetY: number;
  /** Die Kapsel ist niedrig (Ducken, Kriechen, Rolle). */
  private ducked = false;
  /** Über der geduckten Figur ist kein Platz zum Aufstehen (am Ende des letzten Schritts geprüft). */
  private lowCeiling = false;
  private readonly standCheckShape: RAPIER.Capsule;
  private readonly platforms = new Map<string, PlatformRuntime>();
  private readonly platformByHandle = new Map<number, string>();
  private readonly sensorByHandle = new Map<number, WorldSensorSpec>();
  private readonly staticColliderById = new Map<string, RAPIER.Collider>();
  private readonly disabledIds = new Set<string>();
  private fixedBody: RAPIER.RigidBody | null = null;
  /** Nachladen (#2250): geladene Abschnitte mit ihren Collider-Kennungen, je Kennung die Zahl der Abschnitte. */
  private readonly sections: WorldColliderSections | null;
  private readonly loadedSections = new Map<string, string[]>();
  /** Veränderlicher Boden je geladenem Abschnitt (`WorldColliderSections.live`). */
  private readonly liveSections = new Map<string, { revision: number; parts: Map<string, { spec: WorldStaticColliderSpec; collider: RAPIER.Collider }> }>();
  private readonly sectionColliders = new Map<string, { collider: RAPIER.Collider; users: number }>();
  /** Oberflächen (Eis, Band, Trampolin, Rutsche) je Collider-Handle (#1760 M1). */
  private readonly surfaceByHandle = new Map<number, SurfaceProps>();
  /** Wand-Tags (Wandlauf, kein Wandsprung) je Collider-Handle (#1761 M2). */
  private readonly wallTagsByHandle = new Map<number, WallTags>();
  private snapOff = false;
  private wall: WallContact | null = null;
  private ledge: LedgeContact | null = null;
  private ladder: LadderContact | null = null;
  private readonly ladderById = new Map<string, LadderContact>();
  /** Wasser-, Gleit- und Auftriebszonen (#1823): Spiegelhöhe je Wasserzone bzw. Zonenart je Kennung. */
  private water: WaterContact | null = null;
  private readonly waterAt: WorldPhysicsOptions['waterAt'];
  private readonly waterById = new Map<string, WaterContact>();
  private readonly zoneKindById = new Map<string, 'glide' | 'fly'>();
  private glide = false;
  private fly = false;
  private surface: SurfaceProps | null = null;
  /** Oberfläche unter der Figur nach dem letzten Schritt (`null` in der Luft); für Animation wie Ausrutschen auf Eis (#1819). */
  get groundSurface(): SurfaceProps | null {
    return this.surface;
  }
  private groundNormal: Vec3 | null = null;
  private wind: Vec3 | null = null;
  private readonly windById = new Map<string, Vec3>();
  private activeSensors = new Set<string>();
  private state: CharacterMotionState;
  private readonly selfId: string | null;
  private pushSender: PushSenderState = createPushSender();
  private pendingPushes: PushEvent[] = [];
  private elapsedSec = 0;
  private disposed = false;
  private readonly glider: boolean;
  private readonly paraglider: boolean;
  private readonly doubleJump: boolean;

  private constructor(options: WorldPhysicsOptions) {
    this.glider = !!options.glider;
    this.paraglider = !!options.paraglider;
    this.waterAt = options.waterAt;
    this.doubleJump = !!options.doubleJump;
    this.config = { ...characterConfigFor(options.profile), ...options.character };
    this.centerOffsetY = this.config.halfHeight + this.config.radius;
    const spawn: Vec3 = options.spawn ? [...options.spawn] : [0, 0, 0];
    this.state = createCharacterMotionState(spawn);
    this.selfId = options.selfId ?? null;

    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.world.timestep = 1 / 60;

    // Statische Level-Collider: die festen und, um den Start, die der Abschnitte.
    for (const spec of options.colliders ?? []) this.addCollider(spec);
    this.sections = options.sections ?? null;
    this.streamSections(spawn[0], spawn[2], true);

    // Bewegte Plattformen: feste Körper, die jeder Schritt versetzt. Auf einem kinematischen Körper löst der Charakter-Kontroller
    // die Gehbewegung fast zu null auf – mitfahren ging, auf der Plattform laufen nicht.
    for (const p of options.platforms ?? []) {
      const startPos = sampleMovingPlatform(p, 0);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(startPos[0], startPos[1], startPos[2]),
      );
      const col = this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(Math.max(1e-4, p.size[0] / 2), Math.max(1e-4, p.size[1] / 2), Math.max(1e-4, p.size[2] / 2)),
        body,
      );
      this.platforms.set(p.id, { spec: p, body, colliderHandle: col.handle, pos: startPos });
      this.platformByHandle.set(col.handle, p.id);
      const surface = sanitizeSurface(p.surface);
      if (surface) this.surfaceByHandle.set(col.handle, surface);
    }

    // Trigger-/Sensor-Zonen.
    const sensorBody = options.sensors?.length ? this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()) : null;
    if (sensorBody && options.sensors) {
      for (const s of options.sensors) {
        const desc = RAPIER.ColliderDesc.cuboid(Math.max(1e-4, s.half[0]), Math.max(1e-4, s.half[1]), Math.max(1e-4, s.half[2]))
          .setTranslation(s.position[0], s.position[1], s.position[2])
          .setSensor(true);
        if (s.yaw) {
          desc.setRotation({ x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) });
        }
        const col = this.world.createCollider(desc, sensorBody);
        this.sensorByHandle.set(col.handle, s);
        if (s.kind === 'wind' && s.wind && s.wind.every((n) => Number.isFinite(n))) this.windById.set(s.id, s.wind);
        if (s.kind === 'water') this.waterById.set(s.id, { surfaceY: s.position[1] + s.half[1] });
        if (s.kind === 'glide' || s.kind === 'fly') this.zoneKindById.set(s.id, s.kind);
        if (s.kind === 'ladder') this.ladderById.set(s.id, { ...(s.normal && s.normal.every((n) => Number.isFinite(n)) ? { normal: s.normal } : {}) });
      }
    }

    // Spieler-Kapsel (Kapselmitte liegt `halfHeight + radius` über Fußpunkt `spawn`).
    this.charBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn[0], spawn[1] + this.centerOffsetY, spawn[2]),
    );
    this.charCollider = this.world.createCollider(RAPIER.ColliderDesc.capsule(this.config.halfHeight, this.config.radius), this.charBody);
    this.charShape = new RAPIER.Capsule(this.config.halfHeight, this.config.radius);
    // Aufsteh-Probe: etwas schmaler als die Kapsel, damit Wände neben der geduckten Figur nicht zählen.
    this.standCheckShape = new RAPIER.Capsule(this.config.halfHeight, Math.max(0.05, this.config.radius - 0.02));

    this.controller = this.world.createCharacterController(this.config.controllerOffset);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setSlideEnabled(true);
    this.controller.enableAutostep(this.config.autostepMaxHeight, this.config.autostepMinWidth, false);
    this.controller.setMaxSlopeClimbAngle(this.config.maxSlopeClimbAngle);
    this.controller.setMinSlopeSlideAngle(this.config.minSlopeSlideAngle);
    this.controller.enableSnapToGround(this.config.snapToGroundDistance);

    // Einmaliger Schritt synchronisiert die Query-Pipeline für das erste Bild.
    this.world.step();
  }

  static async create(options: WorldPhysicsOptions): Promise<WorldPhysicsSimulation> {
    await ensureRapier();
    return new WorldPhysicsSimulation(options);
  }

  private addCollider(spec: ColliderSpec | WorldStaticColliderSpec): RAPIER.Collider | null {
    const desc = buildStaticColliderDesc(spec);
    if (!desc) return null;
    this.fixedBody ??= this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const col = this.world.createCollider(desc, this.fixedBody);
    this.stale = true;
    if (spec.id) {
      this.staticColliderById.set(spec.id, col);
      if (this.disabledIds.has(spec.id)) col.setEnabled(false);
    }
    const surface = sanitizeSurface('surface' in spec ? spec.surface : undefined);
    if (surface) this.surfaceByHandle.set(col.handle, surface);
    const wall = 'wall' in spec ? spec.wall : undefined;
    if (wall && (wall.run || wall.noJump || wall.noLedge)) this.wallTagsByHandle.set(col.handle, wall);
    return col;
  }

  /** Lädt und entlädt Abschnitte rund um `(x, z)`; Abfragen sehen neue Körper nach dem nächsten `world.step()`. */
  private streamSections(x: number, z: number, all = false): void {
    if (!this.sections) return;
    const plan = planSections(this.sections, x, z, this.loadedSections, all);
    for (const { key, ix, iz } of plan.load) {
      const ids: string[] = [];
      for (const spec of this.sections.at(ix, iz)) {
        const known = this.sectionColliders.get(spec.id!);
        if (known) known.users += 1;
        else {
          const collider = this.addCollider(spec);
          if (!collider) continue;
          this.sectionColliders.set(spec.id!, { collider, users: 1 });
        }
        ids.push(spec.id!);
      }
      this.loadedSections.set(key, ids);
      this.refreshLive(key, ix, iz);
    }
    for (const key of plan.unload) {
      for (const id of this.loadedSections.get(key)!) {
        const entry = this.sectionColliders.get(id)!;
        entry.users -= 1;
        if (entry.users > 0) continue;
        this.surfaceByHandle.delete(entry.collider.handle);
        this.wallTagsByHandle.delete(entry.collider.handle);
        this.staticColliderById.delete(id);
        this.sectionColliders.delete(id);
        this.world.removeCollider(entry.collider, false);
        this.stale = true;
      }
      this.loadedSections.delete(key);
      for (const id of this.liveSections.get(key)?.parts.keys() ?? []) this.removeLive(key, id);
      this.liveSections.delete(key);
    }
    if (!this.sections.live) return;
    // Geänderter Boden gilt sofort, sonst fiele die Figur einen Schritt lang durch.
    let changed = false;
    for (const key of this.loadedSections.keys()) {
      const [ix, iz] = key.split(',').map(Number) as [number, number];
      if (this.liveSections.get(key)?.revision !== this.sections.live.revision(ix, iz)) changed = this.refreshLive(key, ix, iz) || changed;
    }
    if (changed && !all) this.world.step();
  }

  /** Gleicht den veränderlichen Boden eines Abschnitts ab; steigt er über die Füße der Figur, hebt er sie an. */
  private refreshLive(key: string, ix: number, iz: number): boolean {
    const live = this.sections?.live;
    if (!live) return false;
    let section = this.liveSections.get(key);
    if (!section) {
      section = { revision: 0, parts: new Map() };
      this.liveSections.set(key, section);
    }
    section.revision = live.revision(ix, iz);
    const [x, y, z] = this.state.pos;
    const groundAt = () => Math.max(-Infinity, ...[...section.parts.values()].map((p) => heightfieldY(p.spec, x, z) ?? -Infinity));
    const before = groundAt();
    const next = live.at(ix, iz);
    const ids = new Set(next.map((s) => s.id!));
    let changed = false;
    for (const [id, part] of section.parts) {
      if (ids.has(id) && next.includes(part.spec)) continue;
      this.removeLive(key, id);
      changed = true;
    }
    for (const spec of next) {
      if (section.parts.has(spec.id!)) continue;
      const collider = this.addCollider(spec);
      if (collider) section.parts.set(spec.id!, { spec, collider });
      changed = true;
    }
    const after = groundAt();
    // Nur wer auf oder über dem alten Boden war; wer unter einer Decke steht, bleibt.
    if (after > y && y >= before - LIFT_TOLERANCE && before > -Infinity) {
      this.state = { ...this.state, pos: [x, after, z], vel: [this.state.vel[0], Math.max(0, this.state.vel[1]), this.state.vel[2]] };
      this.charBody.setTranslation({ x, y: after + this.centerOffsetY, z }, true);
    }
    return changed;
  }

  private removeLive(key: string, id: string): void {
    const parts = this.liveSections.get(key)?.parts;
    const part = parts?.get(id);
    if (!parts || !part) return;
    parts.delete(id);
    this.surfaceByHandle.delete(part.collider.handle);
    this.wallTagsByHandle.delete(part.collider.handle);
    this.staticColliderById.delete(id);
    this.world.removeCollider(part.collider, false);
    this.stale = true;
  }

  /** Zahl der geladenen Abschnitte und ihrer Collider (für Tests und Messungen). */
  getStreamStats(): { sections: number; colliders: number } {
    return { sections: this.loadedSections.size, colliders: this.sectionColliders.size };
  }

  /**
   * Abfedern nach dem Draufspringen auf einen Gegner: setzt die Aufwärtsgeschwindigkeit (nur nach oben, höchstens 16 m/s) und
   * löst die Figur vom Boden, ohne den Sprung-Abbruch beim Loslassen anzuwenden.
   */
  bounce(speed: number): void {
    if (this.disposed || !Number.isFinite(speed) || speed <= 0) return;
    const vy = Math.min(16, speed);
    this.state = {
      ...this.state,
      vel: [this.state.vel[0], Math.max(this.state.vel[1], vy), this.state.vel[2]],
      grounded: false,
      coyoteMs: 0,
      jumpBufferMs: 0,
      jumpCutApplied: true,
      standingPlatformId: null,
    };
  }

  /** Merkt einen Stoß auf die eigene Figur vor; er wirkt zu Beginn des nächsten Schritts (`applyPush`). */
  queuePush(push: PushEvent): void {
    if (this.disposed || this.pendingPushes.length >= 8) return;
    this.pendingPushes.push(push);
  }

  /**
   * @param platformTimeSec optional: gemeinsame Zeit (Sekunden, z. B. geschätzte Serverzeit) für bewegte Plattformen
   *   (#1764, M5); ohne sie zählt die Simulation selbst von 0.
   */
  step(input: CharacterMoveInput, dt: number, neighbors: readonly PushNeighbor[] = [], platformTimeSec?: number): WorldPhysicsStepResult {
    if (this.disposed) {
      return { state: this.state, events: [], pushes: [], platformPositions: this.getPlatformPositions() };
    }
    // Stöße anderer Spieler: Das Opfer wendet den Impuls selbst an.
    if (this.pendingPushes.length > 0) {
      for (const push of this.pendingPushes) this.state = applyPush(this.state, push).state;
      this.pendingPushes = [];
    }
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60;
    this.elapsedSec += safeDt;
    this.world.timestep = safeDt;
    this.streamSections(this.state.pos[0], this.state.pos[2]);

    // 1. Plattformen weiterfahren und Delta für Mitnahme merken.
    let platformNear = false;
    const platformDeltas = new Map<string, Vec3>();
    for (const [id, rt] of this.platforms) {
      const shared = platformTimeSec !== undefined && Number.isFinite(platformTimeSec);
      const next = sampleMovingPlatform(rt.spec, shared ? platformTimeSec : this.elapsedSec);
      let delta: Vec3 = [next[0] - rt.pos[0], next[1] - rt.pos[1], next[2] - rt.pos[2]];
      // Sprung der gemeinsamen Zeit (erster Schritt, Uhr-Korrektur): die Figur wird nicht mitgerissen.
      if (shared && Math.hypot(delta[0], delta[1], delta[2]) > PLATFORM_MAX_STEP) delta = [0, 0, 0];
      platformDeltas.set(id, delta);
      rt.pos = next;
      rt.body.setTranslation({ x: next[0], y: next[1], z: next[2] }, true);
      const { size } = rt.spec;
      if (next.every((v, i) => Math.abs(v - this.state.pos[i]!) - size[i]! / 2 < PLATFORM_NEAR)) platformNear = true;
    }
    // Ferne Plattformen dürfen in den Abfragen nachhinken: Kommt die Figur heran, rechnet dieser Schritt alles nach.
    if (platformNear) {
      this.world.step();
      this.stale = false;
    }

    // Veränderliches Wasser (`waterAt`): Der höhere Spiegel gewinnt gegen die festen Wasserzonen.
    const spiegel = this.waterAt?.(this.state.pos[0], this.state.pos[2]) ?? null;
    const water = spiegel !== null && spiegel > (this.water?.surfaceY ?? -Infinity) ? { surfaceY: spiegel } : this.water;

    // 2. Sprung-/Lauf-Mathe inkl. Plattform-Mitnahme aufaddieren.
    const env: CharacterEnvironment = {
      surface: this.surface,
      groundNormal: this.groundNormal,
      wind: this.wind,
      wall: this.wall,
      ledge: this.ledge,
      ladder: this.ladder,
      water,
      glide: this.glide || this.glider,
      paraglider: this.paraglider && input.jumpHeld && !this.state.grounded ? this.heightAboveGround() : null,
      fly: this.fly,
      doubleJump: this.doubleJump,
      lowCeiling: this.lowCeiling,
    };
    const velStep = stepCharacterVelocity(this.state, input, safeDt, this.config, env);
    // Sprung und Hecht lösen die Figur vom Boden.
    const launched = velStep.jumped || velStep.dived;
    // Beim Hängen und Hochziehen darf die Bodenhaftung die Figur nicht nach unten ziehen.
    const hanging = isOnLedge(velStep.state);
    if (hanging !== this.snapOff) {
      if (hanging) this.controller.disableSnapToGround();
      else this.controller.enableSnapToGround(this.config.snapToGroundDistance);
      this.snapOff = hanging;
    }
    const activePlatformId = this.state.grounded && !launched ? this.state.standingPlatformId : null;
    const platformRide: Vec3 = activePlatformId ? (platformDeltas.get(activePlatformId) ?? [0, 0, 0]) : [0, 0, 0];
    // Plattform- und Förderbandmitnahme wirken gleich: Bewegung, die nicht aus der Steuerung stammt.
    const rideDelta: Vec3 = [
      platformRide[0] + velStep.rideDelta[0],
      platformRide[1] + velStep.rideDelta[1],
      platformRide[2] + velStep.rideDelta[2],
    ];
    // Die Plattform nimmt die Figur fest mit: Der Körper wird um ihren Weg verschoben, bevor die Steuerung aufgelöst wird.
    // Lief die Mitnahme durch den Charakter-Kontroller, blieb die Figur auf der bewegten Fläche in manchen Schritten stehen
    // (der Kontroller löste die Bewegung auf der gerade verschobenen Fläche zu null auf) und rutschte nach hinten.
    if (platformRide[0] !== 0 || platformRide[1] !== 0 || platformRide[2] !== 0) {
      const t0 = this.charBody.translation();
      this.charBody.setTranslation({ x: t0.x + platformRide[0], y: t0.y + platformRide[1], z: t0.z + platformRide[2] }, true);
    }

    // Weiche Spielerkollision: sanftes Auseinanderschieben (kein Rapier-Körper), nicht Teil der Geschwindigkeit.
    const nudge = this.selfId && neighbors.length > 0 ? separationOffset(this.selfId, this.state.pos, neighbors, safeDt) : ([0, 0] as const);
    const desiredX = velStep.desiredDelta[0] + velStep.rideDelta[0] + nudge[0];
    const desiredY = velStep.desiredDelta[1] + velStep.rideDelta[1];
    const desiredZ = velStep.desiredDelta[2] + velStep.rideDelta[2] + nudge[1];

    // 3. Rapier CharacterController-Auflösung (Sensoren blockieren nie physisch).
    this.controller.computeColliderMovement(
      this.charCollider,
      { x: desiredX, y: desiredY, z: desiredZ },
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    );

    const moved = this.controller.computedMovement();
    const prevTranslation = this.charBody.translation();
    const nextCenterX = prevTranslation.x + moved.x;
    const nextCenterY = prevTranslation.y + moved.y;
    const nextCenterZ = prevTranslation.z + moved.z;

    this.charBody.setTranslation({ x: nextCenterX, y: nextCenterY, z: nextCenterZ }, true);
    this.settle();

    // 4. Steht die Figur auf einer bewegten Plattform?
    const grounded = this.controller.computedGrounded();
    let standingPlatformId: string | null = null;
    let nextSurface: SurfaceProps | null = null;
    let nextNormal: Vec3 | null = null;
    if (grounded && !launched) {
      const count = this.controller.numComputedCollisions();
      for (let i = 0; i < count; i += 1) {
        const collision = this.controller.computedCollision(i);
        if (!collision?.collider) continue;
        if (collision.normal1.y > 0.5) {
          const handle = collision.collider.handle;
          nextSurface = this.surfaceByHandle.get(handle) ?? null;
          nextNormal = [collision.normal1.x, collision.normal1.y, collision.normal1.z];
          const pid = this.platformByHandle.get(handle);
          if (pid) standingPlatformId = pid;
          break;
        }
      }
    }

    const actualFootPos: Vec3 = [nextCenterX, nextCenterY - this.centerOffsetY, nextCenterZ];
    let nextState = finishCharacterMotion(
      velStep.state,
      actualFootPos,
      [moved.x + platformRide[0], moved.y + platformRide[1], moved.z + platformRide[2]],
      grounded,
      launched,
      safeDt,
      standingPlatformId,
      this.config.coyoteTimeMs,
      rideDelta,
    );
    // Trampolin: nur bei einer Landung aus der Luft (Fallgeschwindigkeit vor dem Auftreffen).
    if (nextSurface?.bounce && !this.state.grounded && nextState.grounded) {
      nextState = applyBounce(nextState, nextSurface, -velStep.state.vel[1], input.jumpHeld, this.config).state;
    }
    this.surface = nextState.grounded ? nextSurface : null;
    this.groundNormal = nextState.grounded ? nextNormal : null;
    this.wall = nextState.grounded ? null : this.detectWall(nextCenterX, nextCenterY, nextCenterZ);
    // Kante: nur fallend in der Luft, nicht schon hängend und nicht in der Greifsperre.
    // Hängend wird weiter geprüft: Hangeln (#1831) geht nur, solange die Kante seitlich weitergeht.
    const ledgeFree = (!isOnLedge(nextState) || nextState.ledge?.mode === 'hang') && (nextState.ledge?.cooldownMs ?? 0) <= 0 && !nextState.ladder?.active;
    this.ledge =
      !nextState.grounded && ledgeFree && nextState.vel[1] <= this.config.ledgeMaxRiseSpeed
        ? this.detectLedge(nextCenterX, nextCenterY, nextCenterZ, nextState.ledge?.mode === 'hang' ? hangWall(nextState.ledge.normal) : this.wall)
        : null;

    // 5. Sensor-Überlappungen auswerten (`enter`-Flanke).
    const events: WorldSensorEvent[] = [];
    const hitNow = new Set<string>();
    const overlapping: WorldSensorSpec[] = [];

    if (this.sensorByHandle.size > 0) {
      this.world.intersectionsWithShape(
        { x: nextCenterX, y: nextCenterY, z: nextCenterZ },
        IDENTITY_ROT,
        this.charShape,
        (collider) => {
          const spec = this.sensorByHandle.get(collider.handle);
          if (spec) {
            hitNow.add(spec.id);
            if (!this.activeSensors.has(spec.id)) overlapping.push(spec);
          }
          return true;
        },
        RAPIER.QueryFilterFlags.EXCLUDE_SOLIDS,
      );

      // Windzonen: Beschleunigung gilt im nächsten Schritt, solange die Figur im Volumen steht.
      let wx = 0;
      let wy = 0;
      let wz = 0;
      let inWind = false;
      for (const id of hitNow) {
        const w = this.windById.get(id);
        if (w) {
          wx += w[0];
          wy += w[1];
          wz += w[2];
          inWind = true;
        }
      }
      this.wind = inWind ? [wx, wy, wz] : null;

      // Leiter-Zonen: gelten im nächsten Schritt, solange die Figur im Volumen steht.
      let ladder: LadderContact | null = null;
      for (const id of hitNow) {
        const l = this.ladderById.get(id);
        if (l) {
          ladder = l;
          break;
        }
      }
      this.ladder = ladder;

      // Wasser (höchster Spiegel gewinnt), Gleit- und Auftriebszonen (#1823): gelten im nächsten Schritt.
      let water: WaterContact | null = null;
      let glide = false;
      let fly = false;
      for (const id of hitNow) {
        const w = this.waterById.get(id);
        if (w && (!water || w.surfaceY > water.surfaceY)) water = w;
        const z = this.zoneKindById.get(id);
        if (z === 'glide') glide = true;
        else if (z === 'fly') fly = true;
      }
      this.water = water;
      this.glide = glide;
      this.fly = fly;

      for (const spec of overlapping) {
        if (spec.kind === 'wind' || spec.kind === 'ladder' || spec.kind === 'water' || spec.kind === 'glide' || spec.kind === 'fly') continue;
        const applied = applySensorOutcome(nextState, spec, this.config);
        nextState = applied.state;
        events.push(applied.event);
        if (applied.event.action === 'respawn') {
          this.charBody.setTranslation(
            {
              x: nextState.pos[0],
              y: nextState.pos[1] + this.centerOffsetY,
              z: nextState.pos[2],
            },
            true,
          );
          this.streamSections(nextState.pos[0], nextState.pos[2], true);
          this.world.step();
          hitNow.clear();
          this.wind = null;
          this.surface = null;
          this.groundNormal = null;
          this.wall = null;
          this.ledge = null;
          this.ladder = null;
          this.water = null;
          this.glide = false;
          this.fly = false;
          break;
        }
      }
    }

    // Ducken (#1831): Kapsel niedriger oder wieder normal; geprüft wird, ob über der geduckten Figur Platz zum Aufstehen ist.
    this.setDucked(nextState.crouch?.ducking === true);
    this.lowCeiling = this.ducked && !this.hasRoomToStand();

    this.activeSensors = hitNow;
    this.state = nextState;

    // Stöße an Nahen erkennen (Hecht oder Kontakt); Abklingzeit des Absenders läuft im festen Schritt.
    let pushes: PushEvent[] = [];
    this.pushSender = tickPushSender(this.pushSender, safeDt * 1000);
    if (this.selfId && neighbors.length > 0) {
      const hit = detectPushHits(this.selfId, nextState, neighbors, this.pushSender);
      this.pushSender = hit.sender;
      pushes = hit.events;
    }

    return {
      state: this.state,
      pushes,
      events,
      platformPositions: this.getPlatformPositions(),
    };
  }

  /** Macht die Kapsel niedriger (Ducken) oder wieder normal, der Fußpunkt bleibt dabei an Ort und Stelle. */
  private setDucked(duck: boolean): void {
    if (duck === this.ducked) return;
    const cfg = this.config;
    const t = this.charBody.translation();
    const feetY = t.y - this.centerOffsetY;
    const halfHeight = duck ? cfg.crouchHalfHeight : cfg.halfHeight;
    this.charCollider.setHalfHeight(halfHeight);
    this.charShape = new RAPIER.Capsule(halfHeight, cfg.radius);
    this.centerOffsetY = halfHeight + cfg.radius;
    this.charBody.setTranslation({ x: t.x, y: feetY + this.centerOffsetY, z: t.z }, true);
    this.ducked = duck;
    this.world.step();
  }

  /** Ist über der geduckten Figur Platz für die stehende Kapsel? (Probe knapp über dem Fußpunkt, etwas schmaler.) */
  private hasRoomToStand(): boolean {
    const t = this.charBody.translation();
    const feetY = t.y - this.centerOffsetY;
    const hit = this.world.intersectionWithShape(
      { x: t.x, y: feetY + 0.03 + this.config.halfHeight + this.config.radius, z: t.z },
      IDENTITY_ROT,
      this.standCheckShape,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      this.charCollider,
    );
    return hit === null;
  }

  /**
   * Wandkontakt der Kapsel: Kontaktnormalen der letzten Bewegung (|y| < 0,3 = Wand); fehlt dort ein Treffer
   * (Bewegung null, Steuerung weg von der Wand), prüfen vier kurze seitliche Shape-Casts.
   */
  private detectWall(cx: number, cy: number, cz: number): WallContact | null {
    const count = this.controller.numComputedCollisions();
    for (let i = 0; i < count; i += 1) {
      const collision = this.controller.computedCollision(i);
      if (!collision?.collider) continue;
      const tags = this.wallTagsByHandle.get(collision.collider.handle);
      const wall = wallContactFromNormal([collision.normal1.x, collision.normal1.y, collision.normal1.z], tags);
      if (wall) return wall;
    }
    const probe = this.config.controllerOffset * 2.5;
    const dirs: Vec3[] = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    for (const d of dirs) {
      const hit = this.world.castShape(
        { x: cx, y: cy, z: cz },
        IDENTITY_ROT,
        { x: d[0], y: d[1], z: d[2] },
        this.charShape,
        0,
        probe,
        true,
        RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        this.charCollider,
      );
      if (!hit) continue;
      const wall = wallContactFromNormal([-d[0], 0, -d[2]], this.wallTagsByHandle.get(hit.collider.handle));
      if (wall) return wall;
    }
    return null;
  }

  /**
   * Kante vor der Figur (nur in der Luft und fallend): Aus der Wandnormale `wall` werden drei Strahlen gebildet.
   * 1. waagerecht auf Hüfthöhe zur Wand (Abstand, Normale, Tag `noLedge`), 2. senkrecht von oben knapp hinter der
   * Wandfläche auf die Oberseite (Höhe im Greiffenster, begehbar, Tag `noLedge`), 3. senkrecht nach oben über der
   * Oberseite (genug Platz zum Hochziehen).
   */
  private detectLedge(cx: number, cy: number, cz: number, wall: WallContact | null): LedgeContact | null {
    if (!wall || wall.noLedge) return null;
    const cfg = this.config;
    const feetY = cy - this.centerOffsetY;
    const dx = -wall.normal[0];
    const dz = -wall.normal[2];
    const flags = RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
    const hip = this.world.castRayAndGetNormal(
      new RAPIER.Ray({ x: cx, y: feetY + 0.6, z: cz }, { x: dx, y: 0, z: dz }),
      cfg.radius + 0.3,
      true,
      flags,
      undefined,
      this.charCollider,
    );
    if (!hip || hip.timeOfImpact < 1e-4) return null;
    if (hip.normal.x * dx + hip.normal.z * dz > -0.7) return null;
    if (this.wallTagsByHandle.get(hip.collider.handle)?.noLedge) return null;
    const dist = hip.timeOfImpact;
    const px = cx + dx * (dist + 0.2);
    const pz = cz + dz * (dist + 0.2);
    const startY = feetY + cfg.ledgeMaxReach + 0.05;
    const down = this.world.castRayAndGetNormal(
      new RAPIER.Ray({ x: px, y: startY, z: pz }, { x: 0, y: -1, z: 0 }),
      cfg.ledgeMaxReach + 0.05 - cfg.ledgeMinReach,
      true,
      flags,
      undefined,
      this.charCollider,
    );
    // Trifft der Strahl schon am Start (Wand höher als die Reichweite) oder eine Schräge, gibt es keine Kante.
    if (!down || down.timeOfImpact < 1e-4 || down.normal.y < 0.7) return null;
    if (this.wallTagsByHandle.get(down.collider.handle)?.noLedge) return null;
    const top = startY - down.timeOfImpact;
    const up = this.world.castRayAndGetNormal(
      new RAPIER.Ray({ x: cx + dx * (dist + 0.35), y: top + 0.02, z: cz + dz * (dist + 0.35) }, { x: 0, y: 1, z: 0 }),
      cfg.halfHeight * 2 + cfg.radius * 2 - 0.1,
      true,
      flags,
      undefined,
      this.charCollider,
    );
    if (up) return null;
    return { normal: [wall.normal[0], 0, wall.normal[2]], top, dist };
  }

  /** Höhe der Füße über dem nächsten festen Körper darunter; über der Öffnungshöhe wird nicht weiter gesucht. */
  private heightAboveGround(): number {
    const at = this.charBody.translation();
    const reach = this.config.paragliderMinHeight;
    const hit = this.world.castRay(
      new RAPIER.Ray({ x: at.x, y: at.y - this.centerOffsetY, z: at.z }, { x: 0, y: -1, z: 0 }),
      reach,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      this.charCollider,
    );
    return hit ? hit.timeOfImpact : Infinity;
  }

  teleport(pos: Vec3): void {
    if (this.disposed) return;
    this.state = {
      ...this.state,
      pos: [pos[0], pos[1], pos[2]],
      vel: [0, 0, 0],
      grounded: false,
      standingPlatformId: null,
      ledge: createLedgeMotion(),
      ladder: createLadderMotion(),
    };
    delete this.state.swim;
    delete this.state.glide;
    delete this.state.crouch;
    delete this.state.doubleJump;
    this.lowCeiling = false;
    this.ledge = null;
    this.ladder = null;
    this.water = null;
    this.glide = false;
    this.fly = false;
    this.surface = null;
    this.groundNormal = null;
    this.wind = null;
    this.wall = null;
    this.charBody.setTranslation({ x: pos[0], y: pos[1] + this.centerOffsetY, z: pos[2] }, true);
    this.streamSections(pos[0], pos[2], true);
    this.world.step();
    this.setDucked(false);
  }

  getState(): CharacterMotionState {
    return this.state;
  }

  getPlatformPositions(): ReadonlyMap<string, Vec3> {
    const out = new Map<string, Vec3>();
    for (const [id, rt] of this.platforms) out.set(id, rt.pos);
    return out;
  }

  /**
   * Nach der Bewegung: Es wird nichts simuliert, ein ganzer Schritt ist nur nötig, wenn die Abfragen neue oder
   * entfernte Körper sehen müssen. Sonst reicht es, die Kapsel nachzuziehen; nahe Plattformen rechnet schon der
   * Schritt vor der Bewegung nach.
   */
  private settle(): void {
    if (!this.stale) {
      this.world.propagateModifiedBodyPositionsToColliders();
      return;
    }
    this.world.step();
    this.stale = false;
  }

  setColliderEnabled(id: string, enabled: boolean): void {
    this.setColliders(enabled ? [id] : [], enabled ? [] : [id]);
  }

  /** Schaltet mehrere Körper auf einmal um und rechnet die Welt dafür nur einmal nach: Ein Schritt je Körper wäre teuer. */
  setColliders(enable: Iterable<string>, disable: Iterable<string>): void {
    if (this.disposed) return;
    let changed = false;
    for (const [ids, enabled] of [[enable, true], [disable, false]] as const) {
      for (const id of ids) {
        if (enabled) this.disabledIds.delete(id);
        else this.disabledIds.add(id);
        const col = this.staticColliderById.get(id);
        if (!col || col.isEnabled() === enabled) continue;
        col.setEnabled(enabled);
        changed = true;
      }
    }
    if (changed) this.world.step();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.controller.free();
    this.world.free();
    this.platforms.clear();
    this.platformByHandle.clear();
    this.sensorByHandle.clear();
    this.surfaceByHandle.clear();
    this.wallTagsByHandle.clear();
    this.windById.clear();
    this.ladderById.clear();
    this.waterById.clear();
    this.zoneKindById.clear();
    this.staticColliderById.clear();
    this.loadedSections.clear();
    this.liveSections.clear();
    this.sectionColliders.clear();
    this.activeSensors.clear();
  }
}

/** Was `WorldPhysicsProps.onStep` nach jedem festen Schritt bekommt. */
export interface WorldStepInfo {
  input: CharacterMoveInput;
  state: CharacterMotionState;
  events: readonly WorldSensorEvent[];
  /** Oberfläche unter der Figur (Eis, Band …), `null` in der Luft oder ohne Besonderheit. */
  surface?: SurfaceProps | null;
}

export interface WorldPhysicsProps {
  options: WorldPhysicsOptions;
  inputRef: RefObject<CharacterMoveInput | null>;
  stateRef?: RefObject<CharacterMotionState | null>;
  /**
   * Fußpunkt fürs Bild, zwischen den letzten beiden festen Schritten gemittelt (`blendStep`). Figur und Kamera nehmen diese
   * Lage, Spielregeln weiter `stateRef`. Plattformen in `platformRefs` werden ebenso gemittelt.
   */
  viewRef?: RefObject<Vec3 | null>;
  platformRefs?: RefObject<ReadonlyMap<string, Object3D> | null>;
  onSensorEvent?: (event: WorldSensorEvent) => void;
  /** Optionale IDs statischer Collider, die aktuell deaktiviert bleiben (z. B. geschlossene Brücken/Abkürzungen). */
  disabledColliderIds?: readonly string[];
  /** Wie `disabledColliderIds`, für oft wechselnde Körper: je Bild gelesen (neue Liste = Änderung), ohne Neuzeichnen. */
  disabledIdsRef?: RefObject<readonly string[]>;
  paused?: boolean;
  /** Nahe Figuren (Posen aus dem Weltstand) für Stoßerkennung und weiche Kollision (#1763); Kennung in `options.selfId`. */
  neighborsRef?: RefObject<readonly PushNeighbor[] | null>;
  /** Eingehende Stöße (Opfer-Seite): Einträge werden im nächsten Schritt angewendet und aus der Liste genommen. */
  incomingPushRef?: RefObject<PushEvent[] | null>;
  /** Stöße, die die eigene Figur ausgelöst hat (an die Opfer senden). */
  onPush?: (push: PushEvent) => void;
  /** Gemeinsame Zeit in Sekunden (geschätzte Serverzeit) für bewegte Plattformen; `null` heißt eigene Zeit (#1764, M5). */
  platformClockRef?: RefObject<(() => number | undefined) | null>;
  /** Zielpunkt zum Zurücksetzen (Korrektur des Raums); wird im nächsten Schritt angewendet und geleert. */
  teleportRef?: RefObject<Vec3 | null>;
  /** Abfedern nach dem Draufspringen auf einen Gegner (m/s nach oben); wird im nächsten Schritt angewendet und geleert. */
  bounceRef?: RefObject<number | null>;
  /** Wird nach jedem festen Schritt gerufen (Zeitnahme und Aufzeichnung, #1765): die tatsächlich verwendete Eingabe, der neue Zustand und die Ereignisse. */
  onStep?: (info: WorldStepInfo) => void;
}

const NEUTRAL_MOVE_INPUT: CharacterMoveInput = {
  moveX: 0,
  moveZ: 0,
  jumpHeld: false,
  jumpPressed: false,
  sprintHeld: false,
};

/** R3F-Brücke zu `WorldPhysicsSimulation`: läuft rein imperativ in `useFrame` ohne `setState`. */
export function WorldPhysics({
  options,
  inputRef,
  stateRef,
  viewRef,
  platformRefs,
  onSensorEvent,
  disabledColliderIds,
  disabledIdsRef,
  paused = false,
  neighborsRef,
  incomingPushRef,
  onPush,
  platformClockRef,
  teleportRef,
  bounceRef,
  onStep,
}: WorldPhysicsProps) {
  const simRef = useRef<WorldPhysicsSimulation | null>(null);
  const accRef = useRef(0);
  // Stand vor und nach dem letzten festen Schritt, für die gemittelte Lage im Bild.
  const lastStepRef = useRef<{ from: Vec3; to: Vec3; platformsFrom: ReadonlyMap<string, Vec3>; platformsTo: ReadonlyMap<string, Vec3> } | null>(null);
  const onSensorRef = useRef(onSensorEvent);
  onSensorRef.current = onSensorEvent;
  const onPushRef = useRef(onPush);
  onPushRef.current = onPush;
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  const disabledRef = useRef(disabledColliderIds);
  disabledRef.current = disabledColliderIds;
  const prevDisabledRef = useRef<Set<string>>(new Set());
  const appliedIdsRef = useRef<readonly string[] | null>(null);

  const optionsKey = JSON.stringify({
    spawn: options.spawn,
    profile: options.profile,
    selfId: options.selfId,
    character: options.character,
    platforms: options.platforms,
    sensors: options.sensors,
    waterAt: options.waterAt,
    colliders: options.colliders?.map((c) =>
      c.kind === 'trimesh'
        ? { id: c.id, v: c.vertices.length, i: c.indices.length, p: c.position }
        : c.kind === 'heightfield'
          ? { id: c.id, nx: c.nx, nz: c.nz, s: c.step, x: c.x0, z: c.z0, n: c.heights.length }
          : c,
    ),
  });

  useEffect(() => {
    let cancelled = false;
    accRef.current = 0;
    lastStepRef.current = null;
    if (viewRef) viewRef.current = null;
    void WorldPhysicsSimulation.create(options).then((sim) => {
      if (cancelled) {
        sim.dispose();
        return;
      }
      appliedIdsRef.current = disabledIdsRef?.current ?? null;
      const nextDisabled = new Set(appliedIdsRef.current ?? disabledRef.current ?? []);
      sim.setColliders([], nextDisabled);
      prevDisabledRef.current = nextDisabled;
      simRef.current = sim;
      if (stateRef) stateRef.current = sim.getState();
    });
    return () => {
      cancelled = true;
      simRef.current?.dispose();
      simRef.current = null;
    };
    // `optionsKey` fasst die statischen Level-Daten kompakt zusammen; `sections` zählt als Objekt (bei Umbauten neu).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionsKey, options.sections]);

  useEffect(() => {
    // Mit `disabledIdsRef` führt das Bild die Liste, nicht diese Eigenschaft.
    if (disabledIdsRef) return;
    const sim = simRef.current;
    const nextDisabled = new Set(disabledColliderIds ?? []);
    if (sim) {
      sim.setColliders([...prevDisabledRef.current].filter((id) => !nextDisabled.has(id)), nextDisabled);
    }
    prevDisabledRef.current = nextDisabled;
  }, [disabledColliderIds, disabledIdsRef]);

  useFrame((_, dt) => {
    const sim = simRef.current;
    if (!sim || paused) return;
    const ids = disabledIdsRef?.current;
    if (ids && ids !== appliedIdsRef.current) {
      appliedIdsRef.current = ids;
      const next = new Set(ids);
      sim.setColliders([...prevDisabledRef.current].filter((id) => !next.has(id)), next);
      prevDisabledRef.current = next;
    }
    // Fester 60-Hz-Schritt (#1759 M0): gleiche Eingaben ergeben unabhängig von der Bildrate denselben Lauf.
    const advance = advanceFixedSteps(accRef.current, dt);
    accRef.current = advance.accumulator;

    for (let i = 0; i < advance.steps; i += 1) {
      const raw = inputRef.current ?? NEUTRAL_MOVE_INPUT;
      // Sprungflanke nur im ersten Schritt eines Bildes, sonst würde sie mehrfach gezählt.
      const inp = i === 0 || !(raw.jumpPressed || raw.actionPressed) ? raw : { ...raw, jumpPressed: false, actionPressed: false };
      const incoming = incomingPushRef?.current;
      if (incoming && incoming.length > 0) {
        for (const push of incoming.splice(0)) sim.queuePush(push);
      }
      if (bounceRef?.current) {
        sim.bounce(bounceRef.current);
        bounceRef.current = null;
      }
      if (teleportRef?.current) {
        sim.teleport(teleportRef.current);
        teleportRef.current = null;
      }
      const clock = platformClockRef?.current;
      const from = sim.getState().pos;
      const platformsFrom = sim.getPlatformPositions();
      const res = sim.step(inp, FIXED_STEP, neighborsRef?.current ?? undefined, clock?.());
      if (res.pushes.length > 0 && onPushRef.current) {
        for (const push of res.pushes) onPushRef.current(push);
      }
      if (stateRef) stateRef.current = res.state;
      lastStepRef.current = { from, to: res.state.pos, platformsFrom, platformsTo: res.platformPositions };
      if (res.events.length > 0 && onSensorRef.current) {
        for (const ev of res.events) onSensorRef.current(ev);
      }
      onStepRef.current?.({ input: inp, state: res.state, events: res.events, surface: sim.groundSurface });
    }

    const last = lastStepRef.current;
    if (!last) return;
    if (viewRef) viewRef.current = blendStep(last.from, last.to, accRef.current);
    if (platformRefs?.current) {
      for (const [id, to] of last.platformsTo) {
        const obj = platformRefs.current.get(id);
        if (!obj) continue;
        const p = blendStep(last.platformsFrom.get(id) ?? to, to, accRef.current);
        obj.position.set(p[0], p[1], p[2]);
      }
    }
  }, -2);


  return null;
}

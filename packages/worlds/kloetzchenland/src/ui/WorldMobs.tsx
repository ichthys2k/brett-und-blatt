import type { DungeonPlan, VoxelWorldGrid, Vec3 } from '@brett-und-blatt/welt3d/light';
import { hashVoxelSeed } from '@brett-und-blatt/welt3d/light';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { BackSide, BoxGeometry, MeshBasicMaterial, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { DAME_LICHT, bossPose, feldAn, feldMitte } from '../bosse';
import { MOBS, BOSS_PARTS_MAX, MOB_CRUMBLE, MOB_LIMIT_DESKTOP, MOB_PARTS_MAX, MobWorld, crumblePose, dicePose, glowOf, hidePose, isDasher, mobPartPose, type Mob, type MobNight, type MobPartPose } from '../mobs';
import { dungeonOrt } from '../dungeon';
import { ARROW_MAX, type Arrow } from '../pfeile';
import { BALL_MAX, type Ball } from '../wuerfe';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

/*
 * Zeichnet alle Klötzchen-Wesen (#2230) in einem einzigen instanzierten Netz aus Einheitswürfeln: ein Zeichenaufruf und
 * keine Lichter, gleich wie viele da sind. Wo sie sind und wie sie sich bewegen, steht in `mobs.ts`. Im Überlebensmodus
 * liegen auch die eigenen Pfeile, Schneebälle und Schlammspritzer in diesem Netz.
 */

const MAX_PARTS = MOB_LIMIT_DESKTOP * MOB_PARTS_MAX + ARROW_MAX * 3 + BALL_MAX + BOSS_PARTS_MAX + 8;
/** Breite der Tuschekontur in Blöcken, rundum zusammen. */
const KONTUR_BREITE = 0.045;
const FLASH = new Color('#ffffff');
/** Pfeil aus drei Quadern entlang der Flugrichtung: Schaft, Spitze, Federn. */
const ARROW_PARTS = [
  { z: 0, s: [0.05, 0.05, 0.6], color: new Color('#c9b38a') },
  { z: 0.34, s: [0.1, 0.1, 0.12], color: new Color('#8e949b') },
  { z: -0.27, s: [0.14, 0.14, 0.12], color: new Color('#f3f0e6') },
] as const;
const BALL_COLORS = { schneeball: new Color('#ffffff'), schlamm: new Color('#6d5a34'), wuerfel: new Color('#cf4b4b') } as const;
/** Weg der Schattendame auf beleuchteten Feldern. */
const WEG = new Color('#b89cff').multiplyScalar(1.8);
const COLORS = MOBS.map((m) => m.parts.map((p, i) => new Color(p.color).multiplyScalar(glowOf(m, i) ? 2.6 : m.boss ? 1.4 : 1)));
const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);
const SIDE = new Vector3(1, 0, 0);

/** Verbindung zwischen Zeichnen (jedes Bild) und Netz (viermal je Sekunde), außerhalb von React. */
export interface MobLink {
  world: MobWorld | null;
  /** Rechnet dieses Gerät? Allein immer, im Raum nur die Führung der Welt. */
  authority: () => boolean;
  /** Lagen der anderen in der Welt. */
  others: () => readonly Vec3[];
  /** Übergabe der vorigen Führung, bis die Wesen-Welt steht. */
  handover: unknown;
  /** Ein Boss hat sich aufgelöst (nur auf dem führenden Gerät, Etappe 6). */
  onSieg: ((plan: DungeonPlan) => void) | null;
  /** Überlebensmodus: Helligkeit und eigene Pfeile; `null` = alle friedlich. */
  night: (MobNight & { tick: (dt: number) => void; arrows: readonly Arrow[]; balls: readonly Ball[] }) | null;
}
export const createMobLink = (): MobLink => ({ world: null, authority: () => true, others: () => [], handover: null, onSieg: null, night: null });

/** Bossraum an dieser Stelle; gemerkt, solange es derselbe bleibt. */
let arenaKnown: { seed: string; region: string; area: DungeonPlan['arena'] | null } | null = null;
function arenaAt(grid: VoxelWorldGrid, pos: Vec3): DungeonPlan['arena'] | null {
  const region = `${Math.floor(pos[0] / 32)},${Math.floor(pos[2] / 16)}`;
  if (arenaKnown?.seed !== grid.seed || arenaKnown.region !== region) arenaKnown = { seed: grid.seed, region, area: dungeonOrt(grid.gen, pos, hashVoxelSeed(grid.seed))?.plan.arena ?? null };
  return arenaKnown.area;
}

export function WorldMobs({
  gridRef,
  playerPoseRef,
  link,
  limit,
  home,
  tusche = false,
}: {
  gridRef: RefObject<VoxelWorldGrid>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  link: MobLink;
  limit: number;
  home: readonly [number, number];
  /** Sticker-Stil: Kontur in Tusche (ein zweites Netz mit etwas größeren Würfeln, nur die Rückseiten). */
  tusche?: boolean;
}) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial(), MAX_PARTS);
    m.name = 'kzl-wesen';
    ruesteSaum(m.material as MeshLambertMaterial);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.setColorAt(0, COLORS[0]![0]!);
    m.instanceColor!.setUsage(DynamicDrawUsage);
    // Die Hülle wandert jedes Bild; geprüft wird stattdessen je Wesen gegen den Nebel.
    m.frustumCulled = false;
    m.count = 0;
    m.visible = false;
    return m;
  }, []);
  const hull = useMemo(() => {
    const h = new InstancedMesh(mesh.geometry, new MeshBasicMaterial({ color: '#2b2233', side: BackSide }), MAX_PARTS);
    h.name = 'kzl-wesen-umriss';
    h.instanceMatrix.setUsage(DynamicDrawUsage);
    h.frustumCulled = false;
    h.count = 0;
    h.visible = false;
    return h;
  }, [mesh]);
  useEffect(
    () => () => {
      (hull.material as MeshBasicMaterial).dispose();
      hull.dispose();
    },
    [hull],
  );
  const calm = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const tmp = useMemo(() => ({ m: new Matrix4(), pos: new Vector3(), scale: new Vector3(), q: new Quaternion(), tilt: new Quaternion(), color: new Color(), dir: new Vector3(), part: { x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0 } as MobPartPose }), []);

  useEffect(
    () => () => {
      link.world = null;
      mesh.geometry.dispose();
      (mesh.material as MeshLambertMaterial).dispose();
      mesh.dispose();
      delete (window as unknown as { __kloetzchenWesen?: number }).__kloetzchenWesen;
      delete (window as unknown as { __kloetzchenGitter?: unknown }).__kloetzchenGitter;
      delete (window as unknown as { __kloetzchenNacht?: unknown }).__kloetzchenNacht;
    },
    [link, mesh],
  );

  useFrame(({ scene }, dt) => {
    const grid = gridRef.current;
    if (!grid) return;
    if (!link.world || link.world.grid !== grid) {
      // Gleiche Welt, nur neu aufgebaut (Schnappschuss): die Wesen ziehen mit.
      const old = link.world?.grid.seed === grid.seed ? link.world.pack() : null;
      link.world = new MobWorld(grid, { limit, home, onSieg: (plan) => link.onSieg?.(plan) });
      if (old) link.world.adopt(old);
    }
    if (link.handover) {
      link.world.adopt(link.handover);
      link.handover = null;
    }
    const own = playerPoseRef.current.pos;
    link.night?.tick(dt);
    link.world.step(dt, [own, ...link.others()], link.authority(), link.night);
    const far = scene.fog && 'far' in scene.fog ? (scene.fog.far as number) + 2 : Infinity;
    let n = 0;
    // Die Führung hat vielleicht ein stärkeres Gerät: gezeichnet werden nur so viele, wie dieses hier darf, die nächsten zuerst.
    let shown: Iterable<Mob> = link.world.mobs.values();
    if (link.world.mobs.size > limit) {
      const d = (m: Mob) => (m.def.boss ? -100 : 0) + Math.hypot(m.agent.pos[0] - own[0], m.agent.pos[2] - own[2]);
      shown = link.world.list().sort((a, b) => d(a) - d(b)).slice(0, limit);
    }
    for (const mob of shown) {
      const def = MOBS[mob.kind]!;
      const [x, y, z] = mob.agent.pos;
      if (Math.hypot(x - own[0], z - own[2]) > far || n + def.parts.length > MAX_PARTS) continue;
      const { yaw } = mob.agent;
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      tmp.q.setFromAxisAngle(UP, yaw);
      // Der Kaktusigel rollt als Ganzes um seine Mitte; bei reduzierter Bewegung gleitet er nur.
      const rolling = (def.trick === 'rollen' || def.trick === 'wuerfel' || (def.trick === 'sechs' && (mob.extra & 7) === 2)) && mob.bump > 0 && mob.gone <= 0;
      // Die Flatterkarte stürzt im Bogen herab und steigt wieder auf.
      const swoop = def.trick === 'stuerzen' && mob.bump > 0 && mob.gone <= 0 ? Math.sin(Math.min(1, mob.bump / 0.9) * Math.PI) * 0.75 : 0;
      const turn = rolling && !calm ? mob.t * 13 : 0;
      const [ts, tc, mid] = [Math.sin(turn), Math.cos(turn), def.height * 0.45];
      if (turn !== 0) tmp.q.multiply(tmp.tilt.setFromAxisAngle(SIDE, turn));
      for (let i = 0; i < def.parts.length; i += 1) {
        const o = mobPartPose(def, def.parts[i]!, i, mob.t, mob.moving, calm, tmp.part);
        hidePose(def, def.parts[i]!, mob.awake, o);
        dicePose(def, i, mob.courage, o);
        if (def.dungeon) bossPose(def, i, mob, calm, o);
        o.y -= swoop;
        if (mob.gone > 0) crumblePose(i, 1 - mob.gone / MOB_CRUMBLE, calm, o);
        else if (mob.wind > 0) {
          // Ausholen ist deutlich zu sehen: zusammengeduckt und etwas zurück.
          const duck = def.boss ? 0.88 : 0.72;
          o.y *= duck;
          o.sy *= duck;
          o.z -= 0.12;
        } else if (rolling) {
          const [py, pz] = [o.y - mid, o.z];
          o.y = mid + py * tc - pz * ts;
          o.z = py * ts + pz * tc;
        } else if (mob.bump > 0 && !isDasher(def) && !def.boss) o.z += 0.22;
        tmp.pos.set(x + o.x * cos + o.z * sin, y + o.y, z - o.x * sin + o.z * cos);
        tmp.scale.set(o.sx, o.sy, o.sz);
        mesh.setMatrixAt(n, tmp.m.compose(tmp.pos, tmp.q, tmp.scale));
        const color = COLORS[mob.kind]![i]!;
        mesh.setColorAt(n, mob.flash > 0 ? tmp.color.copy(color).lerp(FLASH, Math.min(0.6, mob.flash * 2)) : color);
        n += 1;
      }
    }
    // Schattendame: Auf hellen Feldern sieht man, wohin sie gleich zieht.
    for (const mob of shown) {
      if (mob.def.trick !== 'dame' || mob.gone > 0 || (mob.wind <= 0 && mob.bump <= 0 && !mob.moving)) continue;
      const area = arenaAt(grid, mob.agent.pos);
      if (!area) continue;
      const from = feldAn(area, mob.agent.pos[0], mob.agent.pos[2]);
      const to = mob.extra & 63;
      const [dx, dz] = [(to % 8) - (from % 8), Math.floor(to / 8) - Math.floor(from / 8)];
      const steps = Math.max(Math.abs(dx), Math.abs(dz));
      const y = Math.round(mob.agent.pos[1]);
      tmp.q.identity();
      for (let k = 1; k <= steps && n < MAX_PARTS; k += 1) {
        const [fx, fz] = feldMitte(area, from + Math.round((dx / steps) * k) + Math.round((dz / steps) * k) * 8);
        if (link.night && (link.night.lamp ?? link.night.light)(Math.floor(fx), y, Math.floor(fz)) < DAME_LICHT) continue;
        mesh.setMatrixAt(n, tmp.m.compose(tmp.pos.set(fx, y + 0.03, fz), tmp.q, tmp.scale.set(1.7, 0.05, 1.7)));
        mesh.setColorAt(n, WEG);
        n += 1;
      }
    }
    for (const a of link.night?.arrows ?? []) {
      if (n + ARROW_PARTS.length > MAX_PARTS) break;
      tmp.dir.set(a.vel[0], a.vel[1], a.vel[2]).normalize();
      tmp.q.setFromUnitVectors(FORWARD, tmp.dir);
      for (const p of ARROW_PARTS) {
        tmp.pos.set(a.pos[0] + tmp.dir.x * p.z, a.pos[1] + tmp.dir.y * p.z, a.pos[2] + tmp.dir.z * p.z);
        tmp.scale.set(p.s[0], p.s[1], p.s[2]);
        mesh.setMatrixAt(n, tmp.m.compose(tmp.pos, tmp.q, tmp.scale));
        mesh.setColorAt(n, p.color);
        n += 1;
      }
    }
    tmp.q.identity();
    for (const b of link.night?.balls ?? []) {
      if (n >= MAX_PARTS) break;
      tmp.pos.set(b.pos[0], b.pos[1], b.pos[2]);
      mesh.setMatrixAt(n, tmp.m.compose(tmp.pos, tmp.q, tmp.scale.setScalar(0.22)));
      mesh.setColorAt(n, BALL_COLORS[b.kind]);
      n += 1;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, n * attr.itemSize);
      attr.needsUpdate = n > 0;
    }
    hull.count = tusche ? n : 0;
    hull.visible = tusche && n > 0;
    if (hull.visible) {
      for (let i = 0; i < n; i += 1) {
        mesh.getMatrixAt(i, tmp.m);
        tmp.m.decompose(tmp.pos, tmp.tilt, tmp.scale);
        hull.setMatrixAt(i, tmp.m.compose(tmp.pos, tmp.tilt, tmp.scale.addScalar(KONTUR_BREITE)));
      }
      hull.instanceMatrix.clearUpdateRanges();
      hull.instanceMatrix.addUpdateRange(0, n * hull.instanceMatrix.itemSize);
      hull.instanceMatrix.needsUpdate = true;
    }
    (window as unknown as { __kloetzchenWesen?: number }).__kloetzchenWesen = link.world.mobs.size;
    // Für Browserproben: die Blöcke, um Bauten vor und nach einem Moduswechsel zu vergleichen.
    (window as unknown as { __kloetzchenGitter?: unknown }).__kloetzchenGitter = link.world.grid;
    // Für Browserproben: nur im Überlebensmodus, wie die übrigen Messwerte dieser Welt.
    if (link.night) (window as unknown as { __kloetzchenNacht?: unknown }).__kloetzchenNacht = { welt: link.world, licht: link.night.light, pfeile: link.night.arrows, wuerfe: link.night.balls };
  });

  return (
    <>
      <primitive object={mesh} />
      <primitive object={hull} />
    </>
  );
}

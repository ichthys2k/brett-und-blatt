/*
 * Reine Level-Namenskonventionen & Leistungsbudgets für Blender-GLBs (#1611, W2 #1614).
 * Frei von three.js, React, Rapier und DOM-APIs.
 *
 * Oberflächen und Wind (#1760, M1):
 * - `surface_<art>[_params]` ist selbst ein Collider (Quader aus der Hüllbox; mit userData `collider: 'mesh'`
 *   ein Dreiecksnetz, z. B. für Rutschen). Arten:
 *     `surface_ice`                       Eis (Reibung 0,15)
 *     `surface_slide`                     Rutsche (Reibung 0,15 plus Hangabtrieb)
 *     `surface_conveyor_<vx>_<vz>`        Förderband, Zielgeschwindigkeit in m/s (Blender: `.` als Komma, `-` als Minus)
 *     `surface_bounce[_<tempo>]`          Trampolin, Absprunggeschwindigkeit in m/s (Standard 14)
 * - Statt des Namens genügt am Collider (`col_box_…`, `col_mesh_…`, `surface_…`) die userData (Blender: eigene
 *   Eigenschaften): `friction` (Zahl), `conveyor` ([vx, vz]), `bounce` (Zahl), `slide` (Zahl); userData gewinnt vor dem Namen.
 * - `trigger_wind_<name>` ist eine Windzone (Sensor); userData `wind` = [ax, ay, az] in m/s².
 *   Am Boden hält die Bodenbremse (32 m/s²) dagegen: Richtwert dort 40, in der Luft 5–15; `ay` > 24 hebt gegen die Schwerkraft.
 *
 * Wand-Mechaniken (#1761, M2): Wandrutschen und Wandsprung gelten an jeder senkrechten Fläche (Normale mit |y| < 0,3),
 * außer sie ist als `noWallJump` markiert; Wandlauf nur an Wänden mit Tag `wallRun`.
 * - `wall_run_<name>` ist ein Quader-Collider mit Tag `wallRun` (mit userData `collider: 'mesh'` ein Dreiecksnetz).
 * - `wall_nojump_<name>` ist ein Quader-Collider mit Tag `noWallJump` (kein Rutschen, Wandsprung oder Wandlauf).
 * - `wall_<name>` ohne Zusatz ist eine gewöhnliche Wand.
 * - Statt des Namens genügt am Collider (`col_box_…`, `col_mesh_…`, `surface_…`, `wall_…`) die userData (Blender: eigene
 *   Eigenschaften) `wallRun` (true) und `noWallJump` (true); userData ergänzt den Namen, `noWallJump` gewinnt vor `wallRun`.
 *
 * Kante und Leiter (#1762, M3): Fallend greift die Figur an jeder Wand mit begehbarer Oberseite eine Kante, die 0,4 bis
 * 1,3 m über ihren Füßen liegt (Hüfte bis Hand über dem Kopf; die Oberseite muss waagerecht sein und 1,0 m Platz darüber
 * haben), hängt, und zieht sich auf Sprung (oder nach 0,5 s von selbst) in 0,4 s hoch.
 * - `wall_noledge_<name>` ist ein Quader-Collider mit Tag `noLedge` (an ihm und seiner Oberseite wird keine Kante gegriffen).
 *   Statt des Namens genügt am Collider userData `noLedge` (true); das Tag gilt zusätzlich zu `wallRun`/`noWallJump`.
 * - `trigger_ladder_<name>` ist eine Leiter-Zone (Sensor, Aliase `leiter`, `ranke`): in der Zone steigt die Figur mit
 *   Stick vor/zurück (3 m/s) ohne Schwerkraft, Sprung löst sie ab (Satz von der Leiter weg), die Aktionstaste lässt los.
 *   userData `ladderOut` = [nx, nz] gibt die waagerechte Richtung von der Leiterwand weg an (Absprung, Hüpfer oben);
 *   fehlt sie, gilt die Blickrichtung des Objekts (+Z gedreht um die Gierung), ohne Gierung keine Richtung (Ranke).
 *   Die Zone sollte 0,3 bis 0,5 m über die Kante der Leiter ragen: oben hüpft die Figur beim Verlassen auf die Kante.
 *
 * Schwimmen, Gleiten, Fliegen (#1823):
 * - `trigger_water_<name>` (Aliase `schwimmen`, `becken`; nicht `wasser`, das bleibt eine Gefahr-Zone) ist ein Wasserbecken
 *   (Sensor): Der Wasserspiegel liegt an der Oberkante des Quaders. Ab 0,45 m Wassertiefe schwimmt die Figur (Schwerkraft
 *   aus); Stick bewegt, Sprung hüpft heraus, Stick zurück taucht, Sprung oder Stick vor taucht auf. Am Beckenrand greift
 *   die Figur die Kante (Hochziehen) wie sonst auch. Die Zone sollte bis zum Spiegel reichen und nicht darüber.
 * - `trigger_glide_<name>` (Aliase `gleiten`, `gleiter`) ist eine Gleitzone (Sensor): in der Luft gleitet die Figur
 *   fallend, solange die Sprungtaste gehalten wird (langsames Sinken, Vorwärtstempo).
 * - `trigger_fly_<name>` (Aliase `flug`, `auftrieb`) ist eine Auftriebszone (Sensor): in der Luft schwebt die Figur (keine
 *   Schwerkraft), Sprungtaste steigt, Stick zurück sinkt schneller.
 *
 * Schalter, Türen, Aufzüge (#2109, A2): Zustand folgt den Schalter-Ereignissen (`@brett-und-blatt/physik3d/mechanism`).
 * - `trigger_switch_<art>_<name>` (Aliase `schalter`, `hebel`, `knopf`) ist eine Schalterfläche (Sensor); `<art>` ist `hold`
 *   (aktiv, solange jemand draufsteht, plus Nachlauf), `timer` (Druck aktiviert für eine Dauer) oder `toggle` (jeder Druck wechselt),
 *   siehe `parseSwitchTag`. userData `holdSec` (Nachlauf bzw. Dauer in Sekunden).
 * - `plat_door_<name>` und `plat_lift_<name>` sind Fahrer (Tür, Aufzug): userData `open` = [x, y, z] (Mittelpunkt, offen),
 *   `moveSec` (Fahrzeit), `switches` (Namen der Schalterflächen, Komma getrennt), `logic` (`any` oder `all`); die Ruhelage ist
 *   die Lage im Modell.
 */
import type { Vec3 } from './types';

/** Zerlegt das Namensende einer Schalterfläche (`<art>_<name>`, Art: hold, timer, toggle; ohne Art gilt `hold`). */
export function parseSwitchTag(tag: string): { mode: 'hold' | 'timer' | 'toggle'; name: string } {
  const [first = '', ...rest] = tag.split('_').filter(Boolean);
  const mode = first.toLowerCase();
  if (mode === 'hold' || mode === 'timer' || mode === 'toggle') return { mode, name: rest.join('_') || tag };
  return { mode: 'hold', name: tag };
}

export const LEVEL_LIGHT_BUDGET = 4;
export const LEVEL_TRIANGLE_BUDGET = 150_000;
export const LEVEL_DRAWCALL_BUDGET = 100;

export type LevelNodeRole = 'col_box' | 'col_mesh' | 'surface' | 'wall' | 'spawn' | 'goal' | 'trigger' | 'platform' | 'deco' | 'light' | 'visual';

export type LevelTriggerKind = 'goal' | 'checkpoint' | 'spring' | 'hazard' | 'gate' | 'collectible' | 'trigger' | 'wind' | 'ladder' | 'water' | 'glide' | 'fly' | 'switch';

/** Oberfläche eines Colliders (entspricht `SurfaceProps` der Physik, bleibt hier ohne Abhängigkeit). */
export interface LevelSurface {
  friction?: number;
  conveyor?: [number, number];
  bounce?: number;
  slide?: number;
}

/** Wand-Tags eines Colliders (entspricht `WallTags` der Physik). */
export interface LevelWall {
  /** Tag `wallRun`: Wandlauf erlaubt. */
  run?: boolean;
  /** Tag `noWallJump`: kein Rutschen, Wandsprung oder Wandlauf. */
  noJump?: boolean;
  /** Tag `noLedge`: an dieser Wand wird keine Kante gegriffen. */
  noLedge?: boolean;
}

/** Eis: Reibungsfaktor; entspricht `ICE_FRICTION` der Physik. */
export const LEVEL_ICE_FRICTION = 0.15;
/** Trampolin ohne Tempoangabe im Namen (m/s). */
export const LEVEL_DEFAULT_BOUNCE = 14;

export type ParsedLevelNodeName =
  | { role: 'col_box'; tag: string }
  | { role: 'col_mesh'; tag: string }
  | { role: 'surface'; surfaceKind: string; tag: string; surface: LevelSurface | null }
  | { role: 'wall'; tag: string; wall: LevelWall | null }
  | { role: 'spawn'; tag: string }
  | { role: 'goal'; tag: string }
  | { role: 'trigger'; triggerKind: LevelTriggerKind; rawType: string; tag: string }
  | { role: 'platform'; pathKind: string; tag: string }
  | { role: 'deco'; tag: string }
  | { role: 'light'; tag: string }
  | { role: 'visual'; tag: string };

const TRIGGER_KIND_ALIASES: Readonly<Record<string, LevelTriggerKind>> = {
  goal: 'goal',
  ziel: 'goal',
  checkpoint: 'checkpoint',
  sicherung: 'checkpoint',
  spring: 'spring',
  sprungfeder: 'spring',
  feder: 'spring',
  hazard: 'hazard',
  gefahr: 'hazard',
  wasser: 'hazard',
  grube: 'hazard',
  collectible: 'collectible',
  sammel: 'collectible',
  stern: 'collectible',
  muenze: 'collectible',
  gate: 'gate',
  wind: 'wind',
  ladder: 'ladder',
  leiter: 'ladder',
  ranke: 'ladder',
  water: 'water',
  schwimmen: 'water',
  becken: 'water',
  switch: 'switch',
  schalter: 'switch',
  hebel: 'switch',
  knopf: 'switch',
  glide: 'glide',
  gleiten: 'glide',
  gleiter: 'glide',
  fly: 'fly',
  flug: 'fly',
  auftrieb: 'fly',
  lerntor: 'gate',
  raetseltor: 'gate',
  tor: 'gate',
};

/** Liest eine Zahl aus einem Namensteil (`-` Minus, `.` Komma); sonst `undefined`. */
function nameNumber(part: string | undefined): number | undefined {
  if (part === undefined || !/^-?\d+(\.\d+)?$/.test(part)) return undefined;
  const n = Number(part);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Liest die Oberfläche aus dem Namen `surface_<art>[_params]` (siehe Kopfkommentar).
 * Unbekannte Arten ergeben `null`; fehlende Zahlen ergeben sinnvolle Standardwerte.
 */
export function parseSurfaceName(rawName: string): { surfaceKind: string; tag: string; surface: LevelSurface | null } | null {
  const clean = rawName.trim().replace(/\.\d{3,}$/, '');
  if (!/^surface(_|$)/i.test(clean)) return null;
  const parts = clean.split('_').slice(1).filter(Boolean);
  const kind = (parts[0] ?? '').toLowerCase();
  const rest = parts.slice(1);
  switch (kind) {
    case 'ice':
    case 'eis':
      return { surfaceKind: 'ice', tag: rest.join('_') || clean, surface: { friction: LEVEL_ICE_FRICTION } };
    case 'slide':
    case 'rutsche':
      return { surfaceKind: 'slide', tag: rest.join('_') || clean, surface: { friction: LEVEL_ICE_FRICTION, slide: 1 } };
    case 'conveyor':
    case 'band': {
      const vx = nameNumber(rest[0]);
      const vz = nameNumber(rest[1]);
      const named = vx !== undefined;
      return {
        surfaceKind: 'conveyor',
        tag: rest.slice(named ? (vz !== undefined ? 2 : 1) : 0).join('_') || clean,
        surface: { conveyor: [vx ?? 0, vz ?? 0] },
      };
    }
    case 'bounce':
    case 'trampolin': {
      const v = nameNumber(rest[0]);
      return {
        surfaceKind: 'bounce',
        tag: rest.slice(v !== undefined ? 1 : 0).join('_') || clean,
        surface: { bounce: v !== undefined && v > 0 ? v : LEVEL_DEFAULT_BOUNCE },
      };
    }
    default:
      return { surfaceKind: kind || 'unbekannt', tag: clean, surface: null };
  }
}

/** Liest Oberflächen-Eigenschaften aus den Zusatzdaten eines Objekts (`friction`, `conveyor`, `bounce`, `slide`). */
export function parseSurfaceUserData(userData: unknown): LevelSurface | null {
  if (!userData || typeof userData !== 'object') return null;
  const d = userData as Record<string, unknown>;
  const out: LevelSurface = {};
  const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const friction = num(d.friction);
  if (friction !== undefined && friction >= 0) out.friction = friction;
  if (Array.isArray(d.conveyor) && d.conveyor.length >= 2) {
    const vx = num(d.conveyor[0]);
    const vz = num(d.conveyor[1]);
    if (vx !== undefined && vz !== undefined) out.conveyor = [vx, vz];
  }
  const bounce = num(d.bounce);
  if (bounce !== undefined && bounce > 0) out.bounce = bounce;
  const slide = num(d.slide);
  if (slide !== undefined && slide > 0) out.slide = slide;
  return Object.keys(out).length > 0 ? out : null;
}

/** Oberfläche eines Colliders: Namenswerte, darüber die userData (userData gewinnt je Feld). */
export function resolveSurface(rawName: string, userData: unknown): LevelSurface | null {
  const merged = { ...(parseSurfaceName(rawName)?.surface ?? {}), ...(parseSurfaceUserData(userData) ?? {}) };
  return Object.keys(merged).length > 0 ? merged : null;
}

/** Windbeschleunigung `[ax, ay, az]` (m/s²) aus der userData einer `trigger_wind_*`-Zone; sonst `null`. */
export function parseWindUserData(userData: unknown): [number, number, number] | null {
  if (!userData || typeof userData !== 'object') return null;
  const w = (userData as Record<string, unknown>).wind;
  if (!Array.isArray(w) || w.length < 3) return null;
  const [x, y, z] = w;
  return [x, y, z].every((n) => typeof n === 'number' && Number.isFinite(n)) ? [x as number, y as number, z as number] : null;
}

/** Liest die Wand-Tags aus dem Namen `wall_run_<name>` bzw. `wall_nojump_<name>`; `null`, wenn der Name keine Wand ist. */
export function parseWallName(rawName: string): { tag: string; wall: LevelWall | null } | null {
  const clean = rawName.trim().replace(/\.\d{3,}$/, '');
  if (!/^wall(_|$)/i.test(clean)) return null;
  const parts = clean.split('_').slice(1).filter(Boolean);
  const kind = (parts[0] ?? '').toLowerCase();
  if (kind === 'run' || kind === 'lauf') return { tag: parts.slice(1).join('_') || clean, wall: { run: true } };
  if (kind === 'nojump' || kind === 'keinsprung') return { tag: parts.slice(1).join('_') || clean, wall: { noJump: true } };
  if (kind === 'noledge' || kind === 'keinekante') return { tag: parts.slice(1).join('_') || clean, wall: { noLedge: true } };
  return { tag: parts.join('_') || clean, wall: null };
}

/** Liest Wand-Tags aus den Zusatzdaten eines Objekts (`wallRun`, `noWallJump`, `noLedge`). */
export function parseWallUserData(userData: unknown): LevelWall | null {
  if (!userData || typeof userData !== 'object') return null;
  const d = userData as Record<string, unknown>;
  const out: LevelWall = {};
  if (d.wallRun === true) out.run = true;
  if (d.noWallJump === true) out.noJump = true;
  if (d.noLedge === true) out.noLedge = true;
  return Object.keys(out).length > 0 ? out : null;
}

/** Wand-Tags eines Colliders: Namenswerte, darüber die userData; `noWallJump` hebt `wallRun` auf. */
export function resolveWall(rawName: string, userData: unknown): LevelWall | null {
  const merged: LevelWall = { ...(parseWallName(rawName)?.wall ?? {}), ...(parseWallUserData(userData) ?? {}) };
  if (merged.noJump) delete merged.run;
  return Object.keys(merged).length > 0 ? merged : null;
}

/** Richtung von der Leiterwand weg `[nx, 0, nz]` aus userData `ladderOut` (`[nx, nz]`) oder der Gierung (+Z gedreht); sonst `null`. */
export function parseLadderNormal(userData: unknown, yaw: number): Vec3 | null {
  const d = userData && typeof userData === 'object' ? (userData as Record<string, unknown>).ladderOut : undefined;
  let x: number | undefined;
  let z: number | undefined;
  if (Array.isArray(d) && d.length >= 2 && typeof d[0] === 'number' && typeof d[1] === 'number') {
    x = d[0];
    z = d[1];
  } else if (Number.isFinite(yaw) && Math.abs(yaw) > 1e-6) {
    x = Math.sin(yaw);
    z = Math.cos(yaw);
  }
  if (x === undefined || z === undefined || !Number.isFinite(x) || !Number.isFinite(z)) return null;
  const len = Math.hypot(x, z);
  return len > 1e-6 ? [x / len, 0, z / len] : null;
}

/** Wertet Objektnamen aus Blender-GLBs (inkl. `.001`-Suffix) nach festen Konventionen aus. */
export function parseLevelNodeName(rawName: string): ParsedLevelNodeName {
  const clean = rawName.trim().replace(/\.\d{3,}$/, '');
  const lower = clean.toLowerCase();

  if (lower === 'col_box' || lower.startsWith('col_box_')) {
    return { role: 'col_box', tag: clean.slice(8) || clean };
  }
  if (lower === 'col_mesh' || lower.startsWith('col_mesh_')) {
    return { role: 'col_mesh', tag: clean.slice(9) || clean };
  }
  if (lower === 'surface' || lower.startsWith('surface_')) {
    const parsed = parseSurfaceName(clean)!;
    return { role: 'surface', ...parsed };
  }
  if (lower === 'wall' || lower.startsWith('wall_')) {
    const parsed = parseWallName(clean)!;
    return { role: 'wall', ...parsed };
  }
  if (lower === 'spawn' || lower.startsWith('spawn_')) {
    return { role: 'spawn', tag: clean.slice(6) || 'haupt' };
  }
  if (lower === 'goal' || lower.startsWith('goal_')) {
    return { role: 'goal', tag: clean.slice(5) || 'ziel' };
  }
  if (lower === 'trigger' || lower.startsWith('trigger_')) {
    const rest = clean.slice(8);
    const parts = rest.split('_').filter(Boolean);
    const rawType = (parts[0] ?? 'trigger').toLowerCase();
    const triggerKind = TRIGGER_KIND_ALIASES[rawType] ?? 'trigger';
    const tag = parts.slice(1).join('_') || clean;
    return { role: 'trigger', triggerKind, rawType, tag };
  }
  if (lower === 'plat' || lower.startsWith('plat_')) {
    const rest = clean.slice(5);
    const parts = rest.split('_').filter(Boolean);
    const pathKind = (parts[0] ?? 'pingpong').toLowerCase();
    const tag = parts.slice(1).join('_') || clean;
    return { role: 'platform', pathKind, tag };
  }
  if (lower === 'deco' || lower.startsWith('deco_')) {
    return { role: 'deco', tag: clean.slice(5) || clean };
  }
  if (lower === 'light' || lower.startsWith('light_')) {
    return { role: 'light', tag: clean.slice(6) || clean };
  }
  return { role: 'visual', tag: clean };
}

export interface LevelBoxCollider {
  id: string;
  tag: string;
  position: Vec3;
  half: Vec3;
  yaw: number;
  surface?: LevelSurface;
  wall?: LevelWall;
}

export interface LevelMeshCollider {
  id: string;
  tag: string;
  surface?: LevelSurface;
  wall?: LevelWall;
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface LevelSpawn {
  id: string;
  tag: string;
  position: Vec3;
  yaw: number;
}

export interface LevelTrigger {
  id: string;
  kind: LevelTriggerKind;
  tag: string;
  position: Vec3;
  half: Vec3;
  yaw: number;
  /** Nur `kind: 'wind'`: Beschleunigung in m/s² (userData `wind`). */
  wind?: Vec3;
  /** Nur `kind: 'ladder'`: waagerechte Richtung von der Leiterwand weg (userData `ladderOut` oder Gierung). */
  normal?: Vec3;
}

export interface LevelPlatform {
  id: string;
  pathKind: string;
  tag: string;
  position: Vec3;
  size: Vec3;
}

export interface LevelLight {
  id: string;
  tag: string;
  position: Vec3;
  active: boolean;
}

/** Bewegungsprofil eines Levels (#1759 M0); entspricht `CharacterProfileId` der Physik, bleibt hier ohne Abhängigkeit. */
export type LevelCharacterProfile = 'precise' | 'soft';

/**
 * Liest das Bewegungsprofil aus den Zusatzdaten der Szene (Blender: eigene Eigenschaft `characterProfile`
 * bzw. `profil` an der Szene). Fehlt sie oder ist sie unbekannt, gilt das Standardprofil `precise`.
 */
export function parseLevelCharacterProfile(userData: unknown): LevelCharacterProfile {
  if (userData && typeof userData === 'object') {
    const d = userData as Record<string, unknown>;
    const v = d.characterProfile ?? d.profil;
    if (v === 'soft' || v === 'precise') return v;
  }
  return 'precise';
}

export interface ParsedLevelMeta {
  /** Bewegungsprofil des Levels; Standard `precise` (optional im Level). */
  characterProfile?: LevelCharacterProfile;
  boxColliders: LevelBoxCollider[];
  meshColliders: LevelMeshCollider[];
  spawns: LevelSpawn[];
  triggers: LevelTrigger[];
  platforms: LevelPlatform[];
  decoIds: string[];
  lights: LevelLight[];
  activeLightCount: number;
  droppedLightCount: number;
  triangles: number;
  drawCalls: number;
  warnings: string[];
}

export interface LevelBudgetLimits {
  lights?: number;
  triangles?: number;
  drawCalls?: number;
}

/** Prüft das eingelesene Level gegen die Richtwerte (`PERF_BUDGET`). */
export function checkLevelBudget(
  meta: Pick<ParsedLevelMeta, 'triangles' | 'drawCalls' | 'lights' | 'activeLightCount'>,
  limits: LevelBudgetLimits = {},
): string[] {
  const maxLights = limits.lights ?? LEVEL_LIGHT_BUDGET;
  const maxTriangles = limits.triangles ?? LEVEL_TRIANGLE_BUDGET;
  const maxCalls = limits.drawCalls ?? LEVEL_DRAWCALL_BUDGET;
  const warnings: string[] = [];

  if (meta.lights.length > maxLights) {
    warnings.push(`${meta.lights.length} Lichter im Level überschreiten Budget von ${maxLights} (nur ${meta.activeLightCount} aktiv)`);
  }
  if (meta.triangles > maxTriangles) {
    warnings.push(`${meta.triangles} Dreiecke überschreiten Budget von ${maxTriangles}`);
  }
  if (meta.drawCalls > maxCalls) {
    warnings.push(`${meta.drawCalls} Zeichenaufrufe überschreiten Budget von ${maxCalls}`);
  }
  return warnings;
}

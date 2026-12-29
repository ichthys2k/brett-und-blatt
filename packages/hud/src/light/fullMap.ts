/*
 * Große Geländekarte (Vollbild), reine Logik ohne React und DOM: Wegpunkte je Welt (nur feste Namen, Symbole und Farben,
 * kein Freitext), Ausschnitt mit Zoom und Verschieben, sichtbare Regionen, Treffertest und die Symbole als SVG-Pfade.
 */
import { TERRAIN_TILE } from './terrainMap';

/* Wegpunkte */

export const WAYPOINT_NAMES = [
  { id: 'merker', label: 'Merker' },
  { id: 'zuhause', label: 'Zuhause' },
  { id: 'lager', label: 'Lager' },
  { id: 'baustelle', label: 'Baustelle' },
  { id: 'mine', label: 'Mine' },
  { id: 'hoehle', label: 'Höhle' },
  { id: 'aussicht', label: 'Aussicht' },
  { id: 'wasser', label: 'Wasser' },
  { id: 'wald', label: 'Wald' },
  { id: 'garten', label: 'Garten' },
  { id: 'treffpunkt', label: 'Treffpunkt' },
  { id: 'schatz', label: 'Schatz' },
] as const;

export const WAYPOINT_COLORS = [
  { id: 'rot', label: 'Rot', hex: '#d0362b' },
  { id: 'orange', label: 'Orange', hex: '#e8841c' },
  { id: 'gelb', label: 'Gelb', hex: '#f2c813' },
  { id: 'gruen', label: 'Grün', hex: '#2e9e4f' },
  { id: 'tuerkis', label: 'Türkis', hex: '#14a3a8' },
  { id: 'blau', label: 'Blau', hex: '#2b6fd0' },
  { id: 'violett', label: 'Violett', hex: '#8b4bc8' },
  { id: 'weiss', label: 'Weiß', hex: '#ffffff' },
] as const;

/** Zeichen der Karte als Pfade in einem 24×24-Feld (Canvas und SVG nutzen dieselben). */
export const MAP_ICON_PATHS = {
  kreis: 'M12 4a8 8 0 1 0 0.01 0Z',
  stern: 'M12 2.5l2.8 6.2 6.7.7-5 4.5 1.4 6.6L12 17l-5.9 3.5 1.4-6.6-5-4.5 6.7-.7Z',
  haus: 'M12 3l9 8h-3v9h-4v-6h-4v6H6v-9H3Z',
  berg: 'M2 20L9 6l4 7 2.5-4L22 20Z',
  baum: 'M12 2l7 9h-3.5l5 7H14v4h-4v-4H3.5l5-7H5Z',
  tropfen: 'M12 2.5C12 2.5 5 11 5 15a7 7 0 0 0 14 0c0-4-7-12.5-7-12.5Z',
  flagge: 'M5 2h2.5v1H20l-3.5 4.5L20 12H7.5v10H5Z',
  herz: 'M12 21C5 16 2.5 12.5 2.5 8.8A5 5 0 0 1 12 6.7a5 5 0 0 1 9.5 2.1C21.5 12.5 19 16 12 21Z',
  ort: 'M5 5h14v14H5Z',
  tisch: 'M12 3l9 9-9 9-9-9Z',
  portal: 'M5 22V10a7 7 0 0 1 14 0v12h-4V10a3 3 0 0 0-6 0v12Z',
  hoehle: 'M2 20C2 10 6 4 12 4s10 6 10 16h-6c0-5-1.5-8-4-8s-4 3-4 8Z',
  dungeon: 'M3 21V3h3.5v3h3V3h5v3h3V3H21v18h-6.5v-5a2.5 2.5 0 0 0-5 0v5Z',
  lager: 'M2 17l2-7 6-6 8 2 4 8-3 6H5Z',
  fund: 'M3 10c0-3 2-5 4-5h10c2 0 4 2 4 5H3Zm0 2h7v3h4v-3h7v8H3Z',
  tier: 'M12 11c3 0 6 4 6 7s-3 3-6 2c-3 1-6 1-6-2s3-7 6-7ZM5 8a2 2.5 0 1 0 .01 0ZM9.5 3.5a2 2.5 0 1 0 .01 0ZM14.5 3.5a2 2.5 0 1 0 .01 0ZM19 8a2 2.5 0 1 0 .01 0Z',
  spieler: 'M12 3a4.5 4.5 0 1 0 .01 0ZM4 21c0-5 3.5-8 8-8s8 3 8 8Z',
} as const;
export type MapIconId = keyof typeof MAP_ICON_PATHS;

export const WAYPOINT_SYMBOLS = [
  { id: 'flagge', label: 'Fahne' },
  { id: 'kreis', label: 'Punkt' },
  { id: 'stern', label: 'Stern' },
  { id: 'haus', label: 'Haus' },
  { id: 'berg', label: 'Berg' },
  { id: 'baum', label: 'Baum' },
  { id: 'tropfen', label: 'Tropfen' },
  { id: 'herz', label: 'Herz' },
] as const;

export type WaypointName = (typeof WAYPOINT_NAMES)[number]['id'];
export type WaypointSymbol = (typeof WAYPOINT_SYMBOLS)[number]['id'];
export type WaypointColor = (typeof WAYPOINT_COLORS)[number]['id'];

export interface Waypoint {
  id: string;
  x: number;
  z: number;
  name: WaypointName;
  symbol: WaypointSymbol;
  color: WaypointColor;
  /** Fußhöhe; alte Wegpunkte haben keine. */
  y?: number;
}

export interface WaypointSet {
  points: readonly Waypoint[];
  /** Der aktive Wegpunkt (Ereignisband und Minikarte). */
  active: string | null;
}

export const EMPTY_WAYPOINTS: WaypointSet = { points: [], active: null };
/** Höchstens so viele Wegpunkte je Welt und so viele Welten im Speicher. */
export const WAYPOINT_MAX = 40;
export const WAYPOINT_WORLDS_MAX = 24;
export const WAYPOINTS_KEY = 'brett-und-blatt:karte-punkte';

export const waypointColorHex = (color: WaypointColor): string => WAYPOINT_COLORS.find((c) => c.id === color)!.hex;

/** Anzeigename; gleiche Namen werden durchgezählt („Mine 2“). */
export function waypointLabel(points: readonly Waypoint[], point: Waypoint): string {
  const same = points.filter((p) => p.name === point.name);
  const base = WAYPOINT_NAMES.find((n) => n.id === point.name)!.label;
  return same.length > 1 ? `${base} ${same.findIndex((p) => p.id === point.id) + 1}` : base;
}

/** Neuer, gleich aktiver Wegpunkt; `null`, wenn die Liste voll ist. Farbe wechselt der Reihe nach. */
export function addWaypoint(set: WaypointSet, x: number, z: number, id: string, y?: number): { set: WaypointSet; point: Waypoint } | null {
  if (set.points.length >= WAYPOINT_MAX) return null;
  const used = set.points.map((p) => p.color);
  const color = WAYPOINT_COLORS.map((c) => c.id).find((c) => !used.includes(c)) ?? WAYPOINT_COLORS[set.points.length % WAYPOINT_COLORS.length]!.id;
  const point: Waypoint = { id, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, name: 'merker', symbol: 'flagge', color, ...(y === undefined ? {} : { y: Math.round(y) }) };
  return { set: { points: [...set.points, point], active: id }, point };
}

export const updateWaypoint = (set: WaypointSet, id: string, patch: Partial<Pick<Waypoint, 'name' | 'symbol' | 'color'>>): WaypointSet => ({
  ...set,
  points: set.points.map((p) => (p.id === id ? { ...p, ...patch } : p)),
});

export const removeWaypoint = (set: WaypointSet, id: string): WaypointSet => ({
  points: set.points.filter((p) => p.id !== id),
  active: set.active === id ? null : set.active,
});

export const activateWaypoint = (set: WaypointSet, id: string | null): WaypointSet => ({
  ...set,
  active: id !== null && set.points.some((p) => p.id === id) ? id : null,
});

function parseSet(raw: unknown): WaypointSet {
  const v = raw as { points?: unknown; active?: unknown } | null;
  if (!v || !Array.isArray(v.points)) return EMPTY_WAYPOINTS;
  const points: Waypoint[] = [];
  for (const p of v.points as Partial<Waypoint>[]) {
    if (!p || typeof p.id !== 'string' || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    if (!WAYPOINT_NAMES.some((n) => n.id === p.name) || !WAYPOINT_SYMBOLS.some((s) => s.id === p.symbol) || !WAYPOINT_COLORS.some((c) => c.id === p.color)) continue;
    points.push({ id: p.id, x: p.x!, z: p.z!, name: p.name!, symbol: p.symbol!, color: p.color!, ...(Number.isFinite(p.y) ? { y: p.y! } : {}) });
  }
  const list = points.slice(0, WAYPOINT_MAX);
  return { points: list, active: typeof v.active === 'string' && list.some((p) => p.id === v.active) ? v.active : null };
}

/** Speicherform: alle Welten eines Passes, die zuletzt geänderte hinten. */
export function parseWaypointBook(raw: string | null): Record<string, WaypointSet> {
  try {
    const v = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const out: Record<string, WaypointSet> = {};
    for (const [key, set] of Object.entries(v ?? {})) out[key] = parseSet(set);
    return out;
  } catch {
    return {};
  }
}

export function withWaypointWorld(book: Record<string, WaypointSet>, world: string, set: WaypointSet): Record<string, WaypointSet> {
  const { [world]: _old, ...rest } = book;
  const keys = Object.keys(rest);
  for (const key of keys.slice(0, Math.max(0, keys.length - WAYPOINT_WORLDS_MAX + 1))) delete rest[key];
  return set.points.length > 0 ? { ...rest, [world]: set } : rest;
}

/* Ausschnitt */

/** Mitte in Blöcken und Bildschirmpunkte je Block; Norden ist oben. */
export interface FullView {
  x: number;
  z: number;
  scale: number;
}

export const FULL_SCALE_MIN = 0.5;
export const FULL_SCALE_MAX = 20;
export const clampFullScale = (scale: number): number => Math.max(FULL_SCALE_MIN, Math.min(FULL_SCALE_MAX, scale));

export const fullInitialScale = (width: number, height: number): number => clampFullScale(Math.max(1.5, Math.min(6, Math.min(width, height) / 180)));

export const fullToScreen = (v: FullView, width: number, height: number, x: number, z: number): { x: number; y: number } => ({
  x: width / 2 + (x - v.x) * v.scale,
  y: height / 2 + (z - v.z) * v.scale,
});

export const fullToWorld = (v: FullView, width: number, height: number, px: number, py: number): { x: number; z: number } => ({
  x: v.x + (px - width / 2) / v.scale,
  z: v.z + (py - height / 2) / v.scale,
});

/** Verschiebt um Bildschirmpunkte: Der Inhalt folgt dem Finger. */
export const fullPan = (v: FullView, dx: number, dy: number): FullView => ({ ...v, x: v.x - dx / v.scale, z: v.z - dy / v.scale });

/** Zoomt um den Faktor und hält den Weltpunkt unter `(px, py)` fest. */
export function fullZoomAt(v: FullView, width: number, height: number, px: number, py: number, factor: number): FullView {
  const at = fullToWorld(v, width, height, px, py);
  const scale = clampFullScale(v.scale * factor);
  return { scale, x: at.x - (px - width / 2) / scale, z: at.z - (py - height / 2) / scale };
}

/** Eine Region sind 16×16 Kacheln (256×256 Blöcke): so wird geladen und gezeichnet. */
export const FULL_REGION_TILES = 16;
export const FULL_REGION_BLOCKS = FULL_REGION_TILES * TERRAIN_TILE;

/** Sichtbare Regionen, die der Mitte nächsten zuerst. */
export function fullVisibleRegions(v: FullView, width: number, height: number): [number, number][] {
  const a = fullToWorld(v, width, height, 0, 0);
  const b = fullToWorld(v, width, height, width, height);
  const out: [number, number][] = [];
  for (let rz = Math.floor(a.z / FULL_REGION_BLOCKS); rz <= Math.floor(b.z / FULL_REGION_BLOCKS); rz += 1) {
    for (let rx = Math.floor(a.x / FULL_REGION_BLOCKS); rx <= Math.floor(b.x / FULL_REGION_BLOCKS); rx += 1) out.push([rx, rz]);
  }
  const dist = ([rx, rz]: [number, number]) => Math.hypot((rx + 0.5) * FULL_REGION_BLOCKS - v.x, (rz + 0.5) * FULL_REGION_BLOCKS - v.z);
  return out.sort((p, q) => dist(p) - dist(q));
}

/* Zeichen und Filter */

export const FULL_FILTERS = [
  { id: 'wegpunkte', label: 'Wegpunkte' },
  { id: 'orte', label: 'Orte' },
  { id: 'funde', label: 'Höhlen und Dungeons' },
  { id: 'spieler', label: 'Spieler' },
  { id: 'tiere', label: 'Tiere in der Nähe' },
] as const;
export type FullFilterId = (typeof FULL_FILTERS)[number]['id'];
export const FULL_FILTER_KEY = 'brett-und-blatt:karte-filter';

/** Gespeichert werden nur die ausgeblendeten Gruppen. */
export function parseFullFilter(raw: string | null): FullFilterId[] {
  try {
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? FULL_FILTERS.map((f) => f.id).filter((id) => list.includes(id)) : [];
  } catch {
    return [];
  }
}

export interface FullMapMarker {
  id: string;
  group: FullFilterId;
  icon: MapIconId;
  color: string;
  x: number;
  z: number;
  /** Höhe der Füße, falls bekannt (▲/▼). */
  y?: number;
  label: string;
}

/** Das nächste Zeichen innerhalb von `radius` Bildschirmpunkten; spätere liegen oben und gewinnen bei Gleichstand. */
export function fullHit<T extends { x: number; z: number }>(markers: readonly T[], v: FullView, x: number, z: number, radius: number): T | null {
  let best: T | null = null;
  let bestD = radius / v.scale;
  for (const m of markers) {
    const d = Math.hypot(m.x - x, m.z - z);
    if (d <= bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}

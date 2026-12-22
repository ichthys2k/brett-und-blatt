/*
 * Karten für den Lernstoff (Erdkunde und andere Fächer, #2006) aus Natural Earth:
 *  - `karte(europa; FR; DE)`: ein Ausschnitt mit hervorgehobenen Gebieten, Flüssen, Gebirgen, Meeren oder Städten für Bildfelder;
 *  - Bildzonen-Tafeln wie `karteeuropa(3)` für die Lernart „Bild-Hotspot“ (`MAP_BOARDS`, gleiche Aufrufe wie in `math/zoneBoards.ts`).
 * Die Karte hat feste Farben mit eigenem Grund (Meer blau, Land hell) und sieht darum in hellem und dunklem Aussehen gleich aus. Sie enthält
 * keine Schrift. Kennungen und Tafeln stehen in `docs/spiele/werkzeuge-karten.md`, Daten erzeugt `scripts/karten/erzeugen.mjs`.
 */
import { MathError } from '../math/rational';
import { MAP_BOARDS, MAP_VIEWS } from './catalog';
import { geoBoards, geoData, loadGeo, mapBoardInfo, mapView } from './store';
import type { GeoData, MapBoardInfo, MapTheme, MapViewInfo } from './types';

/** Breite jeder Karte in Zeicheneinheiten. */
export const MAP_WIDTH = 340;
/** So viele Kennungen darf `karte(…)` höchstens hervorheben. */
export const MAP_MAX_MARKS = 20;

const SEA = '#b9d7e8';
const PLAIN = '#eef1f2';
const LAND = '#f4eedd';
const GROUND = '#e3ddcd';
const BORDER = '#6b6558';
const RIVER = '#2f78ad';
const RANGE = '#a9835a';
const DARK = '#1f2328';
const ACCENT = '#e8590c';

const VIEW_NAMES = Object.keys(MAP_VIEWS);
const idCache = new Map<string, string[]>();
/** Kennungen eines Ausschnitts; leer bei unbekanntem Namen. */
export function mapIds(view: string): readonly string[] {
  const info = mapView(view);
  if (!info) return [];
  let ids = idCache.get(view);
  if (!ids) idCache.set(view, (ids = info.ids.split(' ')));
  return ids;
}

/** Name einer Kennung („FR“ → „Frankreich“), sobald die Karte geladen ist. */
export const mapName = (view: string, id: string): string | undefined => {
  const info = mapView(view);
  return info && mapIds(view).includes(id) ? geoData(info.base)?.names[id] : undefined;
};

// ------------------------------------------------------------- Zeichnen

const n2 = (x: number): string => String(Math.round(x * 100) / 100);

/** Größe eines Pfads (Rastereinheiten) mit der Mitte seines größten Teils; für den Ring um kleine Gebiete. */
function measure(path: string): { size: number; at: [number, number] } {
  let best = { size: 0, at: [0, 0] as [number, number] };
  for (const part of path.split('M').slice(1)) {
    const nums = part.match(/-?\d+/g)!.map(Number);
    let [x, y] = [nums[0]!, nums[1]!];
    let [x0, y0, x1, y1] = [x, y, x, y];
    for (let i = 2; i + 1 < nums.length; i += 2) {
      x += nums[i]!;
      y += nums[i + 1]!;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    const size = Math.max(x1 - x0, y1 - y0);
    if (size > best.size) best = { size, at: [(x0 + x1) / 2, (y0 + y1) / 2] };
  }
  return best;
}

type Layer = 'land' | 'groups' | 'seas' | 'ranges' | 'rivers' | 'cities' | 'dots';
const LAYERS: readonly Layer[] = ['land', 'dots', 'groups', 'seas', 'ranges', 'rivers', 'cities'];
const layerOf = (data: GeoData, id: string): Layer | undefined => LAYERS.find((l) => data[l] && Object.prototype.hasOwnProperty.call(data[l], id));

interface Drawing {
  marks: readonly string[];
  /** Was die Karte außer Land und Meer zeigt (Flüsse, Gebirge, Städte als Kontext). */
  theme?: MapTheme;
  /** Städte, die als Punkte erscheinen (Tafel „Städte“). */
  cities?: readonly string[];
  /** Flüsse bzw. Gebirge im Hintergrund; ohne Angabe alle des Ausschnitts. */
  context?: readonly string[];
}

function drawMap(view: MapViewInfo, data: GeoData, { marks, theme, cities, context }: Drawing): string {
  const s = MAP_WIDTH / view.w;
  const u = (units: number): string => n2(units / s); // Strichstärke in Zeicheneinheiten → Raster
  const marked = new Map(marks.map((id) => [id, layerOf(data, id)]));
  const of = (layer: Layer) => marks.filter((id) => marked.get(id) === layer);
  const path = (d: string, extra: string) => (d ? `<path d="${d}" ${extra}/>` : '');
  const spot = ([x, y]: readonly number[], r: number, extra: string) => `<circle cx="${x}" cy="${y}" r="${u(r)}" ${extra}/>`;
  const world = data.outline !== undefined;

  let out = world ? path(data.outline!, `fill="${SEA}" stroke="${BORDER}" stroke-width="${u(0.8)}"`) : `<rect x="${view.x}" y="${view.y}" width="${view.w}" height="${n2(view.h / s)}" fill="${data.insets ? PLAIN : SEA}"/>`;
  for (const [x, y, w, h] of data.insets ?? []) out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${u(4)}" fill="#ffffff" stroke="${BORDER}" stroke-width="${u(0.8)}"/>`;
  // Meere liegen unter dem Land, darum darf ihr Umriss grob sein.
  for (const id of of('seas')) out += path(data.seas![id]!, `fill="${ACCENT}" fill-opacity="0.75"`);
  const edge = `stroke="${BORDER}" stroke-width="${u(theme === 'staaten' && !world ? 0.8 : 0.45)}" stroke-linejoin="round"`;
  out += path(data.ground, `fill="${GROUND}" ${edge}`);
  if (theme === 'erdteile') for (const id of Object.keys(data.groups ?? {})) out += path(data.groups![id]!, `fill="${LAND}" ${edge}`);
  else for (const id of Object.keys(data.land)) out += path(data.land[id]!, `fill="${LAND}" ${edge}`);

  const hot = `fill="${ACCENT}" stroke="${DARK}" stroke-width="${u(1.6)}" stroke-linejoin="round"`;
  for (const id of of('groups')) out += path(data.groups![id]!, hot);
  for (const id of of('land')) out += path(data.land[id]!, hot);
  out += path(data.lakes, `fill="${SEA}" stroke="${RIVER}" stroke-width="${u(0.4)}"`);

  if (theme === 'gebirge' || of('ranges').length) {
    for (const id of context ?? Object.keys(data.ranges ?? {})) if (!marked.has(id)) out += path(data.ranges?.[id] ?? '', `fill="${RANGE}" fill-opacity="0.5"`);
    for (const id of of('ranges')) out += path(data.ranges![id]!, `fill="${ACCENT}" fill-opacity="0.85" stroke="${DARK}" stroke-width="${u(1.4)}" stroke-linejoin="round"`);
  }
  if (theme === 'fluesse' || of('rivers').length) {
    const round = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';
    for (const id of context ?? Object.keys(data.rivers ?? {})) if (!marked.has(id)) out += path(data.rivers?.[id] ?? '', `${round} stroke="${RIVER}" stroke-width="${u(1.8)}"`);
    for (const id of of('rivers')) out += path(data.rivers![id]!, `${round} stroke="${DARK}" stroke-width="${u(6)}"`) + path(data.rivers![id]!, `${round} stroke="${ACCENT}" stroke-width="${u(3.6)}"`);
  }
  for (const id of cities ?? []) if (!marked.has(id)) out += spot(data.cities![id]!, 3.2, `fill="#ffffff" stroke="${DARK}" stroke-width="${u(1.4)}"`);
  // Kleine Gebiete bekommen einen Ring, damit man sie überhaupt sieht.
  const ring = (at: readonly number[], r: number) => spot(at, r, `fill="none" stroke="${DARK}" stroke-width="${u(4.4)}"`) + spot(at, r, `fill="none" stroke="${ACCENT}" stroke-width="${u(2.4)}"`);
  for (const id of of('land')) {
    const { size, at } = measure(data.land[id]!);
    if (size * s < 14) out += ring(at, 10);
  }
  for (const id of of('dots')) out += spot(data.dots[id]!, 2.4, `fill="${ACCENT}" stroke="${DARK}" stroke-width="${u(0.8)}"`) + ring(data.dots[id]!, 10);
  for (const id of of('cities')) out += spot(data.cities![id]!, 5.5, `fill="${ACCENT}" stroke="${DARK}" stroke-width="${u(2)}"`) + ring(data.cities![id]!, 11);
  return `<g transform="scale(${Math.round(s * 1e5) / 1e5}) translate(${-view.x} ${-view.y})">${out}</g>`;
}

const badge = (n: number, x: number, y: number): string =>
  `<circle cx="${n2(x)}" cy="${n2(y)}" r="11" fill="#ffffff" stroke="${ACCENT}" stroke-width="2.5"/>` +
  `<text x="${n2(x)}" y="${n2(y + 4.5)}" font-size="13" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" fill="${DARK}">${n}</text>`;

// ------------------------------------------------------------- Bildzonen-Tafeln

export interface MapBoard {
  label: string;
  w: number;
  h: number;
  body: string;
  occlusion: string;
  anchors: Record<number, [number, number]>;
  /** Zielpunkt der Linie für Nummern neben ihrer Zone. */
  targets?: Record<number, [number, number]>;
  /** Kennung je Zone in der Reihenfolge der Nummern. */
  zones: readonly string[];
}

const boardCache = new Map<string, MapBoard>();
const boardDrawing = (theme: MapTheme, zones: readonly string[]): Omit<Drawing, 'marks'> => ({ theme, ...(theme === 'staedte' ? { cities: zones } : {}), ...(theme === 'fluesse' || theme === 'gebirge' ? { context: zones } : {}) });

/** Eine Karten-Tafel mit Zeichnung und Zonen; undefined, wenn es sie nicht gibt oder ihre Daten noch fehlen (`loadFigureData`). */
export function mapBoard(name: string): MapBoard | undefined {
  const known = boardCache.get(name);
  if (known) return known;
  const info = mapBoardInfo(name);
  if (!info) return undefined;
  const view = mapView(info.view)!;
  const data = geoData(view.base);
  const zones = geoBoards(view.base)?.[name];
  if (!data || !zones) return undefined;
  const board: MapBoard = {
    label: info.label,
    w: MAP_WIDTH,
    h: view.h,
    body: drawMap(view, data, { marks: [], ...boardDrawing(info.theme, zones.zones) }),
    occlusion: zones.occlusion,
    anchors: Object.fromEntries(zones.anchors.map(([x, y], i) => [i + 1, [x!, y!]])),
    ...(zones.targets ? { targets: Object.fromEntries(Object.entries(zones.targets).map(([k, [x, y]]) => [Number(k), [x!, y!] as [number, number]])) } : {}),
    zones: zones.zones,
  };
  boardCache.set(name, board);
  return board;
}

/** Zahl der Zonen (ohne die Daten zu laden); 0 bei unbekannter Tafel. */
export const mapZoneCount = (name: string): number => mapBoardInfo(name)?.count ?? 0;

interface MapFigureDef {
  label: string;
  usage: string;
  min: number;
  max: number;
  check: (a: number[]) => void;
  draw: (a: number[]) => { w: number; h: number; body: string };
  alt: (a: number[]) => string;
  /** Lädt fehlende Daten; null, wenn schon alles da ist. */
  prepare: (a: number[]) => Promise<void> | null;
  /** Kennungen statt Zahlen: übersetzt die Angaben in Nummern und zurück. */
  words?: { read: (parts: readonly string[]) => number[]; write: (a: readonly number[]) => string[] };
}

const need = (base: string, zones: boolean): Promise<void> | null => (geoData(base) && (!zones || geoBoards(base)) ? null : loadGeo(base, zones));

function boardFigure(name: string, info: MapBoardInfo): MapFigureDef {
  const view = mapView(info.view)!;
  return {
    label: info.label,
    usage: `${name}() – nur die Karte; ${name}(0) – alle Zonen mit Nummer; ${name}(n) – Zone n (1 bis ${info.count}) markiert`,
    min: 0,
    max: 1,
    check: ([n]) => {
      if (n !== undefined && (!Number.isInteger(n) || n < 0 || n > info.count)) throw new MathError(`Teil muss eine ganze Zahl von 0 bis ${info.count} sein, nicht ${String(n).replace('.', ',')}`);
    },
    prepare: () => need(view.base, true),
    draw: ([n]) => {
      const board = mapBoard(name)!;
      let body = board.body;
      if (n === 0) {
        for (const [key, [tx, ty]] of Object.entries(board.targets ?? {})) {
          const [ax, ay] = board.anchors[Number(key)]!;
          const ends = `x1="${n2(ax * board.w)}" y1="${n2(ay * board.h)}" x2="${n2(tx * board.w)}" y2="${n2(ty * board.h)}"`;
          body += `<line ${ends} stroke="#ffffff" stroke-width="3.6" stroke-linecap="round"/><line ${ends} stroke="${DARK}" stroke-width="1.6" stroke-linecap="round"/><circle cx="${n2(tx * board.w)}" cy="${n2(ty * board.h)}" r="2.8" fill="${DARK}"/>`;
        }
        for (let i = 1; i <= info.count; i++) body += badge(i, board.anchors[i]![0] * board.w, board.anchors[i]![1] * board.h);
      } else if (n !== undefined) body = drawMap(view, geoData(view.base)!, { marks: [board.zones[n - 1]!], ...boardDrawing(info.theme, board.zones) });
      return { w: board.w, h: board.h, body };
    },
    // Verrät nie, was markiert ist.
    alt: ([n]) => (n === undefined ? info.label : n === 0 ? `${info.label} mit Teilen 1 bis ${info.count}` : `${info.label}, Teil ${n} markiert`),
  };
}

const viewIndex = (word: string): number => VIEW_NAMES.indexOf(word.trim().toLowerCase());

const karte: MapFigureDef = {
  label: 'Karte',
  usage: `karte(ausschnitt; kennung; …) – Karte mit bis zu ${MAP_MAX_MARKS} hervorgehobenen Kennungen, z. B. karte(europa; FR; DE) oder karte(deutschland; rhein); Ausschnitte: ${VIEW_NAMES.join(', ')}`,
  min: 1,
  max: 1 + MAP_MAX_MARKS,
  check: ([v, ...ids]) => {
    const view = VIEW_NAMES[v!];
    if (!view) throw new MathError(`Unbekannter Kartenausschnitt (bekannt: ${VIEW_NAMES.join(', ')})`);
    if (!ids.every((i) => mapIds(view)[i] !== undefined)) throw new MathError(`Unbekannte Kennung auf der Karte „${view}“`);
    if (new Set(ids).size !== ids.length) throw new MathError('Eine Kennung steht doppelt');
  },
  words: {
    read: ([view = '', ...ids]) => {
      const v = viewIndex(view);
      if (v < 0) throw new MathError(`Unbekannter Kartenausschnitt „${view}“ (bekannt: ${VIEW_NAMES.join(', ')})`);
      const known = mapIds(VIEW_NAMES[v]!).map((id) => id.toLowerCase());
      return [
        v,
        ...ids.map((id) => {
          const i = known.indexOf(id.trim().toLowerCase());
          if (i < 0) throw new MathError(`Unbekannte Kennung „${id}“ auf der Karte „${view}“`);
          return i;
        }),
      ];
    },
    write: ([v, ...ids]) => [VIEW_NAMES[v!]!, ...ids.map((i) => mapIds(VIEW_NAMES[v!]!)[i]!)],
  },
  prepare: ([v]) => need(MAP_VIEWS[VIEW_NAMES[v!]!]!.base, false),
  draw: ([v, ...ids]) => {
    const name = VIEW_NAMES[v!]!;
    const view = MAP_VIEWS[name]!;
    const marks = ids.map((i) => mapIds(name)[i]!);
    const data = geoData(view.base)!;
    const groups = marks.some((id) => layerOf(data, id) === 'groups');
    return { w: MAP_WIDTH, h: view.h, body: drawMap(view, data, { marks, theme: groups ? 'erdteile' : 'staaten' }) };
  },
  // Nennt nur die Zahl, nie die Namen: Sie sind meist die Lösung.
  alt: ([v, ...ids]) => {
    const title = MAP_VIEWS[VIEW_NAMES[v!]!]!.title;
    return ids.length === 0 ? `Karte ${title}` : `Karte ${title}, ${ids.length === 1 ? 'eine Stelle' : `${ids.length} Stellen`} hervorgehoben`;
  },
};

/** `karte(…)` und alle Karten-Tafeln für den Katalog von `math/figures.ts`. */
export const MAP_FIGURES: Record<string, MapFigureDef> = {
  karte,
  ...Object.fromEntries(Object.entries(MAP_BOARDS).map(([name, info]) => [name, boardFigure(name, info)])),
};

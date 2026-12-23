import type { MemberInfo, RoomMessage } from '@brett-und-blatt/online';
import { TerrainFullMap, TerrainMap, TerrainTileBook, useTerrainPrefs, useWaypoints, type TerrainMarker, type Waypoints, type WorldMenuItem } from '@brett-und-blatt/hud';
import {
  TERRAIN_ZOOM_BLOCKS,
  TERRAIN_ZOOM_NAMES,
  clampTerrainZoom,
  readTerrainBook,
  waypointLabel,
  type FullMapMarker,
  type MinimapKind,
  type MinimapPoint,
  type TerrainView,
} from '@brett-und-blatt/hud/light';
import { NAMEN_REICHWEITE_OEFFENTLICH, istOeffentlicherRaum, namenAuswahl, namenLage } from '@brett-und-blatt/welt3d/sozial/namen';
import { CHUNK_SIZE, columnChunks, mapBlockColor, scanColumnTile, type ChunkData, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { dungeonEntdeckt, kartenFunde, loadDungeons, saveDungeons } from '../kartenZeichen';
import { loadFunde } from '../landschaften';
import { isHiddenFor } from '../personen';
import type { KloetzchenVariant } from '../variante';
import type { KartenOrt } from '../wegpunkt';
import { animalKindName } from '../zaehmen';

/*
 * Geländekarte der Voxel-Bühne: liest erkundete Spalten aus den geladenen Blöcken in das Kartenbuch des Passes (nur auf
 * diesem Gerät) und liefert Minikarte, Vollbildkarte, Wegpunkte und Menüpunkte. Feste Karten (Dorf) bleiben bei der alten
 * Minikarte mit einem flüchtigen Wegpunkt.
 */

export interface KartenQuelle {
  grid: VoxelWorldGrid;
  /** Gezeichnete Sichtweite in Chunks: nur sie gilt als erkundet. */
  radius: number;
  pos: readonly [number, number, number];
  yaw: number;
  /** Tiere in der geladenen Nähe. */
  animals?: readonly { id: string; kind: string; x: number; y: number; z: number }[];
}

/** So oft wird nach geänderten Spalten gesehen, und so viele höchstens auf einmal neu gelesen. */
const SCAN_MS = 250;
const SCAN_BUDGET = 12;

/** Was bestimmt, welche Welt gemeint ist (Kartenbuch und Wegpunkte). */
export interface KartenWelt {
  variant: KloetzchenVariant;
  seed: string;
  gen: number;
  code: string | null;
  /** Stand des Raumbeitritts: welcher Raum entschieden ist und ob dort die eigene Welt liegt. */
  entry: { code: string | null; carried: boolean };
}

export interface KarteOptions extends KartenWelt {
  actionsRef: RefObject<{ mapSource: () => KartenQuelle } | null>;
  points: readonly MinimapPoint[];
  others: readonly { id: string; x: number; y: number; z: number }[] | undefined;
  pos: readonly [number, number, number];
  room: RoomMessage | null;
  members: readonly MemberInfo[] | undefined;
  hidden: ReadonlySet<string>;
  place: string | null;
  names: Partial<Record<MinimapKind, string>>;
  /** Tische, Orte und Portale. */
  orte: readonly KartenOrt[];
  wege: Wegpunkte;
}

export interface Wegpunkt {
  x: number;
  z: number;
  name: string | null;
}

export interface Wegpunkte {
  /** Der aktive Wegpunkt für Ereignisband und Minikarte. */
  waypoint: Wegpunkt | null;
  /** `null` schaltet ihn aus (gespeicherte bleiben erhalten); ein neuer Wert gilt nur auf festen Karten. */
  setWaypoint: (next: Wegpunkt | null) => void;
  saved: Waypoints;
}

const hatGelaende = (variant: KloetzchenVariant): boolean => !variant.mapBounds && Boolean(variant.mapRadius);

/** Wegpunkte: mit Geländekarte je Pass und Welt gespeichert, auf festen Karten (Dorf) nur bis zum Verlassen. */
export function useWegpunkte(welt: KartenWelt): Wegpunkte {
  const karte = hatGelaende(welt.variant);
  const saved = useWaypoints(karte ? worldKey(welt) : null);
  const [fluechtig, setFluechtig] = useState<Wegpunkt | null>(null);
  const point = saved.points.find((p) => p.id === saved.active);
  const label = point ? waypointLabel(saved.points, point) : null;
  const gespeichert = useMemo(() => (point ? { x: point.x, z: point.z, name: label } : null), [point, label]);
  const activate = saved.activate;
  const setWaypoint = useCallback(
    (next: Wegpunkt | null) => {
      if (!karte) setFluechtig(next);
      else if (!next) activate(null);
    },
    [karte, activate],
  );
  return { waypoint: karte ? gespeichert : fluechtig, setWaypoint, saved };
}

function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Schlüssel der Welt im Kartenbuch: Pass, Speicherplatz bzw. fremder Raum, Startwert und Version. */
function worldKey({ variant, seed, gen, code, entry }: KartenWelt): string | null {
  // Solange der Raum noch nicht entschieden hat, welche Welt gilt, wird nichts aufgeschrieben.
  if (entry.code !== code) return null;
  const book = readTerrainBook(window.localStorage, randomId);
  const world = code && !entry.carried ? `raum:${code}` : `${variant.storageKey}|${book.stamps[variant.storageKey] ?? ''}`;
  return `${book.id}|${world}|${seed}|${gen}`;
}

function useScan(book: TerrainTileBook | null, seed: string, gen: number, actionsRef: KarteOptions['actionsRef']): void {
  useEffect(() => {
    if (!book) return;
    const seen = new Map<string, { chunks: ChunkData[]; revisions: number[] }>();
    const scan = () => {
      const source = actionsRef.current?.mapSource();
      // Während eines Weltwechsels kann noch das alte Gelände geladen sein.
      if (!source || source.grid.seed !== seed || source.grid.gen !== gen) return;
      const { grid, radius, pos } = source;
      const { minCy, maxCy } = grid.bounds;
      const cx0 = Math.floor(pos[0] / CHUNK_SIZE);
      const cz0 = Math.floor(pos[2] / CHUNK_SIZE);
      let budget = SCAN_BUDGET;
      // Ringweise von innen nach außen, damit die nächste Umgebung zuerst erscheint.
      for (let r = 0; r <= radius && budget > 0; r += 1) {
        for (let dz = -r; dz <= r && budget > 0; dz += 1) {
          for (let dx = -r; dx <= r && budget > 0; dx += 1) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const cx = cx0 + dx;
            const cz = cz0 + dz;
            const chunks = columnChunks((c) => grid.getChunk(c), cx, cz, minCy, maxCy);
            if (!chunks) continue;
            const key = `${cx},${cz}`;
            const have = seen.get(key);
            if (have && chunks.every((c, i) => have.chunks[i] === c && have.revisions[i] === c.revision)) continue;
            seen.set(key, { chunks, revisions: chunks.map((c) => c.revision) });
            book.put(cx, cz, scanColumnTile(chunks, { minCy, maxCy }));
            budget -= 1;
          }
        }
      }
      // Verworfene Chunks nicht festhalten.
      for (const key of seen.keys()) {
        const [cx, cz] = key.split(',').map(Number) as [number, number];
        if (Math.abs(cx - cx0) > radius + 1 || Math.abs(cz - cz0) > radius + 1) seen.delete(key);
      }
    };
    const timer = window.setInterval(scan, SCAN_MS);
    const flush = () => void book.flush();
    window.addEventListener('pagehide', flush);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [book, seed, gen, actionsRef]);
}

export function useKarte(options: KarteOptions) {
  const { variant, seed, gen, actionsRef, points, others, pos, room, members, hidden, code, place, names, orte, wege } = options;
  const active = hatGelaende(variant);
  const key = active ? worldKey(options) : null;
  const book = useMemo(() => (active ? new TerrainTileBook(key ?? 'ohne') : null), [active, key]);
  useScan(key ? book : null, seed, gen, actionsRef);
  const [prefs, setPrefs] = useTerrainPrefs();
  const zoom = useCallback((step: number) => setPrefs((p) => ({ zoom: clampTerrainZoom(p.zoom + step) })), [setPrefs]);

  // Tasten + und − (Strg bleibt beim Zoom des Browsers).
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === '+' || e.key === '=') zoom(-1);
      else if (e.key === '-') zoom(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, zoom]);

  // Mitspieler: in öffentlichen Räumen nur ganz in der Nähe (wie die Namensschilder), nie mit Namen, Ausgeblendete nie.
  const markers = useMemo<readonly TerrainMarker[]>(() => {
    if (!active) return [];
    const now = Date.now();
    let shown = (others ?? []).filter((o) => {
      const m = members?.find((mm) => mm.id === o.id);
      return !namenLage().versteckt.has(o.id) && !isHiddenFor(hidden, { id: o.id, hiddenUntil: m?.hiddenUntil ?? null }, now);
    });
    if (code && istOeffentlicherRaum(room)) {
      const near = new Set(namenAuswahl(pos, shown.map((o) => ({ id: o.id, pos: [o.x, o.y, o.z] })), NAMEN_REICHWEITE_OEFFENTLICH, shown.length));
      shown = shown.filter((o) => near.has(o.id));
    }
    return [...points.filter((p) => p.kind !== 'self' && p.kind !== 'player'), ...shown.map((o) => ({ id: `mit-${o.id}`, kind: 'player' as const, x: o.x, y: o.y, z: o.z }))];
  }, [active, points, others, pos, room, members, hidden, code]);

  const posRef = useRef(pos);
  posRef.current = pos;
  const getView = useCallback((): TerrainView => {
    const source = actionsRef.current?.mapSource();
    const [x, y, z] = source?.pos ?? posRef.current;
    return { x, y, z, yaw: source?.yaw ?? 0 };
  }, [actionsRef]);

  const menuItems: WorldMenuItem[] = active
    ? [
        { id: 'karte-zoom', label: 'Kartenzoom', hint: 'Auch mit den Tasten + und −', value: TERRAIN_ZOOM_NAMES[prefs.zoom]!, onSelect: () => setPrefs((p) => ({ zoom: (p.zoom + 1) % TERRAIN_ZOOM_NAMES.length })), stay: true, attrs: { 'data-action': 'karte-zoom' } },
        { id: 'karte-drehen', label: 'Karte dreht mit', hint: 'Aus: Norden ist oben', checked: prefs.rotate, onToggle: (rotate) => setPrefs(() => ({ rotate })), attrs: { 'data-action': 'karte-drehen' } },
        { id: 'karte-rund', label: 'Runde Karte', checked: prefs.round, onToggle: (round) => setPrefs(() => ({ round })), attrs: { 'data-action': 'karte-rund' } },
      ]
    : [];

  // Entdeckte Dungeons merkt sich dieses Gerät (Höhlenfunde führt schon die Bühne).
  const [dungeons, setDungeons] = useState<{ world: string; list: string[] }>({ world: '', list: [] });
  useEffect(() => {
    if (!key) return;
    const found = dungeonEntdeckt(gen, seed, pos);
    const list = loadDungeons(key);
    if (!found || list.includes(found)) return;
    saveDungeons(key, [...list, found]);
    setDungeons({ world: key, list: [...list, found] });
  }, [key, gen, seed, pos]);

  const reset = useCallback(() => {
    void book?.clear();
    if (key) saveDungeons(key, []);
  }, [book, key]);

  const minimap = (onExpand: () => void): ReactNode =>
    book && (
      <TerrainMap book={book} blockColor={mapBlockColor} getView={getView} markers={markers} names={names} blocks={TERRAIN_ZOOM_BLOCKS[prefs.zoom]!} rotate={prefs.rotate} round={prefs.round} caption={{ place }} onExpand={onExpand} />
    );
  const bigWindow = (props: { title: string; onClose: () => void }): ReactNode =>
    book && key && (
      <Vollbildkarte {...props} book={book} world={key} seed={seed} gen={gen} getView={getView} actionsRef={actionsRef} markers={markers} orte={orte} entdeckt={dungeons} waypoints={wege.saved} />
    );

  return { active, menuItems, reset, minimap, window: bigWindow };
}

/** So oft holt die offene Karte Funde und Tiere nach. */
const REFRESH_MS = 1000;

function Vollbildkarte({
  title,
  onClose,
  book,
  world,
  seed,
  gen,
  getView,
  actionsRef,
  markers,
  orte,
  entdeckt,
  waypoints,
}: {
  title: string;
  onClose: () => void;
  book: TerrainTileBook;
  world: string;
  seed: string;
  gen: number;
  getView: () => TerrainView;
  actionsRef: KarteOptions['actionsRef'];
  markers: readonly TerrainMarker[];
  orte: readonly KartenOrt[];
  entdeckt: { world: string; list: string[] };
  waypoints: Waypoints;
}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((t) => t + 1), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Funde: neu gelesen, wenn Kacheln nachgeladen sind (nur erkundete Stellen zählen).
  const funde = useMemo(
    () => kartenFunde({ gen, seed, funde: loadFunde(), dungeons: entdeckt.world === world ? entdeckt.list : loadDungeons(world), tile: book.tile }),
    [gen, seed, world, entdeckt, book, tick],
  );

  const all = useMemo<readonly FullMapMarker[]>(() => {
    const places = orte.map((o): FullMapMarker => {
      const icon = o.id.startsWith('portal-') ? 'portal' : o.kind === 'item' ? 'tisch' : 'ort';
      return { id: o.id, group: 'orte', icon, color: o.kind === 'item' ? '#c98a12' : '#2b6fd0', x: o.x, z: o.z, label: o.name };
    });
    const players = markers
      .filter((m) => m.kind === 'player')
      .map((m): FullMapMarker => ({ id: m.id, group: 'spieler', icon: 'spieler', color: '#14a3a8', x: m.x, z: m.z, ...(m.y === undefined ? {} : { y: m.y }), label: 'Mitspieler' }));
    const animals = (actionsRef.current?.mapSource().animals ?? []).map((a): FullMapMarker => ({ id: `tier-${a.id}`, group: 'tiere', icon: 'tier', color: '#2e9e4f', x: a.x, y: a.y, z: a.z, label: animalKindName(a.kind) }));
    return [...funde, ...places, ...animals, ...players];
  }, [orte, markers, funde, actionsRef, tick]);

  return <TerrainFullMap title={title} book={book} blockColor={mapBlockColor} getView={getView} markers={all} waypoints={waypoints} onClose={onClose} />;
}

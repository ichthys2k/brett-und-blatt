import type { MemberInfo, RoomMessage } from '@brett-und-blatt/online';
import { TerrainMap, TerrainMapWindow, TerrainTileBook, useTerrainPrefs, type TerrainMarker, type WorldMenuItem } from '@brett-und-blatt/hud';
import {
  TERRAIN_ZOOM_BLOCKS,
  TERRAIN_ZOOM_NAMES,
  clampTerrainZoom,
  readTerrainBook,
  type MinimapKind,
  type MinimapPoint,
  type TerrainView,
} from '@brett-und-blatt/hud/light';
import { NAMEN_REICHWEITE_OEFFENTLICH, istOeffentlicherRaum, namenAuswahl, namenLage } from '@brett-und-blatt/welt3d/sozial/namen';
import { CHUNK_SIZE, columnChunks, mapBlockColor, scanColumnTile, type ChunkData, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { useCallback, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { isHiddenFor } from '../personen';
import type { KloetzchenVariant } from '../variante';

/*
 * Geländekarte der Voxel-Bühne: liest erkundete Spalten aus den geladenen Blöcken in das Kartenbuch des Passes (nur auf
 * diesem Gerät) und liefert Minikarte, großes Fenster und Menüpunkte. Feste Karten (Dorf) bleiben bei der alten Minikarte.
 */

export interface KartenQuelle {
  grid: VoxelWorldGrid;
  /** Gezeichnete Sichtweite in Chunks: nur sie gilt als erkundet. */
  radius: number;
  pos: readonly [number, number, number];
  yaw: number;
}

/** So oft wird nach geänderten Spalten gesehen, und so viele höchstens auf einmal neu gelesen. */
const SCAN_MS = 250;
const SCAN_BUDGET = 12;

export interface KarteOptions {
  variant: KloetzchenVariant;
  seed: string;
  gen: number;
  code: string | null;
  /** Stand des Raumbeitritts: welcher Raum entschieden ist und ob dort die eigene Welt liegt. */
  entry: { code: string | null; carried: boolean };
  actionsRef: RefObject<{ mapSource: () => KartenQuelle } | null>;
  points: readonly MinimapPoint[];
  others: readonly { id: string; x: number; y: number; z: number }[] | undefined;
  pos: readonly [number, number, number];
  room: RoomMessage | null;
  members: readonly MemberInfo[] | undefined;
  hidden: ReadonlySet<string>;
  place: string | null;
  names: Partial<Record<MinimapKind, string>>;
}

function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Schlüssel der Welt im Kartenbuch: Pass, Speicherplatz bzw. fremder Raum, Startwert und Version. */
function worldKey({ variant, seed, gen, code, entry }: KarteOptions): string | null {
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
  const { variant, seed, gen, actionsRef, points, others, pos, room, members, hidden, code, place, names } = options;
  const active = !variant.mapBounds && Boolean(variant.mapRadius);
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

  const reset = useCallback(() => void book?.clear(), [book]);

  const minimap = (onExpand: () => void): ReactNode =>
    book && (
      <TerrainMap book={book} blockColor={mapBlockColor} getView={getView} markers={markers} names={names} blocks={TERRAIN_ZOOM_BLOCKS[prefs.zoom]!} rotate={prefs.rotate} round={prefs.round} caption={{ place }} onExpand={onExpand} />
    );
  const bigWindow = (props: { title: string; hint: string; onPick: (x: number, z: number) => void; onClose: () => void }): ReactNode =>
    book && <TerrainMapWindow {...props} book={book} blockColor={mapBlockColor} getView={getView} markers={markers} names={names} zoom={prefs.zoom} onZoom={zoom} />;

  return { active, menuItems, reset, minimap, window: bigWindow };
}

import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { useHud } from './HudRoot';
import { MAP_MARKER_ORDER, drawMapMarker } from './Minimap';
import {
  TERRAIN_CAPTION_HEIGHT,
  TERRAIN_PARCHMENT,
  TERRAIN_TILE,
  TERRAIN_ZOOM_BLOCKS_BIG,
  TERRAIN_ZOOM_NAMES,
  minimapSpeech,
  terrainClampToEdge,
  terrainFrame,
  terrainHeightMark,
  terrainProject,
  terrainRgb,
  terrainSurfaceAt,
  terrainTilePixels,
  terrainUnproject,
  type MinimapKind,
  type MinimapPoint,
  type TerrainTile,
  type TerrainView,
} from './light';
import type { TerrainTileBook } from './terrainStore';

/*
 * Geländekarte als Canvas: erkundete Kacheln (ein Punkt je Block, vergrößert ohne Glättung), Unbekanntes als Pergament,
 * darüber Zeichen und der eigene Pfeil. Kacheln werden nur neu berechnet, wenn sie (oder ihr Nordnachbar) sich ändern;
 * die Karte zeichnet nur, wenn sich Lage, Blick, Kacheln oder Zeichen geändert haben (höchstens etwa 15-mal je Sekunde).
 */

/** Zeichen der Karte; `y` (Höhe der Füße) für ▲/▼, beim Wegpunkt ohne Angabe die Geländehöhe der Stelle. */
export type TerrainMarker = MinimapPoint & { y?: number };

export interface TerrainMapProps {
  book: TerrainTileBook;
  /** Farbe je Blockart als `#rrggbb`. */
  blockColor: (block: number) => string;
  /** Aktueller Standort und Blick; wird je Bild gelesen. */
  getView: () => TerrainView;
  markers: readonly TerrainMarker[];
  /** Blöcke über die Breite der Karte (Zoom). */
  blocks: number;
  rotate?: boolean;
  round?: boolean;
  names?: Partial<Record<MinimapKind, string>>;
  /** Kantenlänge in px; fehlt sie, füllt die Karte die Zone `minimap`. */
  size?: number;
  /** Zeile unter der Karte: Koordinaten und Höhe, dazu `place` (Landschaft). `false` = keine Zeile. */
  caption?: false | { place?: string | null };
  onExpand?: () => void;
  onPick?: (x: number, z: number) => void;
}

const FRAME_MS = 66;

interface Cached {
  tile: TerrainTile;
  north: TerrainTile | null;
  canvas: HTMLCanvasElement;
}

interface Paint {
  book: TerrainTileBook;
  cache: Map<string, Cached>;
  color: (block: number) => readonly [number, number, number];
}

function tileCanvas(paint: Paint, cx: number, cz: number): HTMLCanvasElement | null {
  const tile = paint.book.tile(cx, cz);
  if (!tile) return null;
  const north = paint.book.tile(cx, cz - 1) ?? null;
  const key = `${cx},${cz}`;
  const have = paint.cache.get(key);
  if (have && have.tile === tile && have.north === north) return have.canvas;
  const canvas = have?.canvas ?? document.createElement('canvas');
  canvas.width = TERRAIN_TILE;
  canvas.height = TERRAIN_TILE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(new ImageData(terrainTilePixels(tile, north, paint.color), TERRAIN_TILE, TERRAIN_TILE), 0, 0);
  paint.cache.set(key, { tile, north, canvas });
  return canvas;
}

function draw(canvas: HTMLCanvasElement, paint: Paint, view: TerrainView, size: number, props: TerrainMapProps): void {
  const { markers, blocks, rotate = false, round = false } = props;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const px = Math.max(1, Math.round(size * dpr));
  if (canvas.width !== px) canvas.width = px;
  if (canvas.height !== px) canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const f = terrainFrame(view, size, blocks, rotate);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  if (round) ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  else ctx.roundRect(0, 0, size, size, 6);
  ctx.clip();
  ctx.fillStyle = TERRAIN_PARCHMENT;
  ctx.fillRect(0, 0, size, size);

  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(f.turn);
  // Gedreht reicht die Ecke weiter als die Kante.
  const reach = (blocks / 2) * (rotate ? Math.SQRT2 : 1);
  const edge = TERRAIN_TILE * f.scale;
  for (let cz = Math.floor((view.z - reach) / TERRAIN_TILE); cz * TERRAIN_TILE <= view.z + reach; cz += 1) {
    for (let cx = Math.floor((view.x - reach) / TERRAIN_TILE); cx * TERRAIN_TILE <= view.x + reach; cx += 1) {
      const image = tileCanvas(paint, cx, cz);
      // Ein halber Punkt Überlappung schließt Fugen beim Vergrößern.
      if (image) ctx.drawImage(image, (cx * TERRAIN_TILE - view.x) * f.scale, (cz * TERRAIN_TILE - view.z) * f.scale, edge + 0.5, edge + 0.5);
    }
  }
  ctx.restore();

  const k = Math.max(0.85, Math.min(1.4, size / 140));
  const margin = 6 * k;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(10 * k)}px system-ui, sans-serif`;
  const label = (text: string, x: number, y: number) => {
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff8e6';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#1f2a33';
    ctx.fillText(text, x, y);
  };
  for (const kind of MAP_MARKER_ORDER) {
    if (kind === 'self') continue;
    for (const m of markers) {
      if (m.kind !== kind) continue;
      const raw = terrainProject(f, m.x, m.z);
      const at = terrainClampToEdge(raw.x, raw.y, size, round, margin);
      drawMapMarker(ctx, kind, at.x, at.y, k * (at.outside ? 0.8 : 1));
      // Ohne eigene Höhe zählt nur beim Wegpunkt das Gelände; bei Orten läge sonst oft ein Dach darüber.
      const y = m.y ?? (m.kind === 'target' ? terrainSurfaceAt(paint.book.tile, m.x, m.z) : null);
      const mark = y === null ? null : terrainHeightMark(y - view.y);
      // Das Höhenzeichen steht zur Kartenmitte hin, damit es nicht am Rand abgeschnitten wird.
      if (mark) label(mark, at.x + (at.x > size / 2 ? -9 : 9) * k, at.y + (at.y > size / 2 ? -5 : 5) * k);
    }
  }
  // Norden (bei gedrehter Karte wandert das N am Rand mit).
  const north = terrainClampToEdge(size / 2 + Math.sin(f.turn) * size, size / 2 - Math.cos(f.turn) * size, size, round, 8 * k);
  label('N', north.x, north.y);
  // Eigener Pfeil: zeigt die Blickrichtung (bei gedrehter Karte immer nach oben).
  ctx.translate(size / 2, size / 2);
  ctx.rotate(f.turn - view.yaw);
  ctx.beginPath();
  ctx.moveTo(0, -8 * k);
  ctx.lineTo(6 * k, 6 * k);
  ctx.lineTo(0, 3 * k);
  ctx.lineTo(-6 * k, 6 * k);
  ctx.closePath();
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = '#c62f1c';
  ctx.fill();
  ctx.restore();
}

export function TerrainMap(props: TerrainMapProps) {
  const { book, blockColor, markers, names, size, caption, onExpand, onPick, round = false } = props;
  const hud = useHud();
  const zone = hud.rects.minimap;
  // Auf dem Handy behält die Karte ihre ganze Zone; die Zeile (nur Anzeige) steht darunter im freien Rand.
  const captionHeight = caption && !hud.form.startsWith('phone') ? TERRAIN_CAPTION_HEIGHT : 0;
  const edge = Math.max(44, Math.round(size ?? Math.min(zone?.width ?? 160, (zone?.height ?? 160 + captionHeight) - captionHeight)));
  const ref = useRef<HTMLCanvasElement>(null);
  const [coords, setCoords] = useState('');
  const latest = useRef(props);
  latest.current = props;
  const paint = useMemo<Paint>(() => {
    const colors = new Map<number, readonly [number, number, number]>();
    return {
      book,
      cache: new Map(),
      color: (block) => {
        let c = colors.get(block);
        if (!c) colors.set(block, (c = terrainRgb(blockColor(block))));
        return c;
      },
    };
  }, [book, blockColor]);

  useEffect(() => {
    let frame = 0;
    let at = -Infinity;
    let drawn = '';
    let drawnMarkers: readonly TerrainMarker[] | null = null;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const canvas = ref.current;
      if (!canvas || now - at < FRAME_MS) return;
      at = now;
      const p = latest.current;
      const view = p.getView();
      const key = [view.x.toFixed(1), view.y.toFixed(1), view.z.toFixed(1), view.yaw.toFixed(2), paint.book.version, p.blocks, p.rotate, p.round, edge].join('|');
      if (key === drawn && p.markers === drawnMarkers) return;
      drawn = key;
      drawnMarkers = p.markers;
      draw(canvas, paint, view, edge, p);
      if (p.caption) setCoords(`X ${Math.floor(view.x)} Z ${Math.floor(view.z)}|H ${Math.floor(view.y + 0.01)}`);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [paint, edge]);

  const [where, height] = coords.split('|');
  const place = caption ? caption.place : null;
  const speech = minimapSpeech(markers, names);
  const pick = (event: ReactMouseEvent<HTMLElement>) => {
    if (!onPick) return;
    const r = event.currentTarget.getBoundingClientRect();
    const p = latest.current;
    const f = terrainFrame(p.getView(), edge, p.blocks, p.rotate === true);
    const world = terrainUnproject(f, ((event.clientX - r.left) / Math.max(1, r.width)) * edge, ((event.clientY - r.top) / Math.max(1, r.height)) * edge);
    onPick(world.x, world.z);
  };
  const canvas = <canvas ref={ref} className="hud-minimap-canvas" style={{ width: edge, height: edge }} aria-hidden="true" />;
  const shape = `hud-minimap hud-terrain${round ? ' hud-terrain-round' : ''}`;
  const map = onExpand ? (
    <button type="button" className={`${shape} bub-game-button`} data-hud-minimap="" data-hud-terrain="" aria-label={`${speech}. Große Karte öffnen`} onClick={onExpand} style={{ width: edge, height: edge }}>
      {canvas}
    </button>
  ) : (
    <div className={shape} role="img" aria-label={speech} data-hud-minimap="" data-hud-terrain="" style={{ width: edge, height: edge }} onClick={pick}>
      {canvas}
    </div>
  );
  if (!caption) return map;
  return (
    <div className="hud-terrain-box">
      {map}
      <div className="hud-terrain-caption" data-hud-terrain-caption="">
        <span>{where}</span>
        <span>{[height, place].filter(Boolean).join(' · ')}</span>
      </div>
    </div>
  );
}

export interface TerrainMapWindowProps extends Omit<TerrainMapProps, 'onExpand' | 'size' | 'caption' | 'blocks' | 'rotate' | 'round'> {
  title: string;
  hint?: string;
  zoom: number;
  onZoom: (step: number) => void;
  onClose: () => void;
}

/** Große Geländekarte als Fenster (Norden oben): Antippen meldet den Weltpunkt, zwei Knöpfe für den Zoom. */
export function TerrainMapWindow({ title, hint, zoom, onZoom, onClose, ...map }: TerrainMapWindowProps) {
  const edge = typeof window !== 'undefined' ? Math.max(160, Math.min(520, window.innerWidth - 80, window.innerHeight - 320)) : 320;
  return (
    <KnsDialog title={title} onClose={onClose} size="m" className="hud-window hud-map-window" data-hud-map-window="">
      <div className="hud-map-body">
        <TerrainMap {...map} blocks={TERRAIN_ZOOM_BLOCKS_BIG[zoom]!} size={edge} />
        <div className="hud-terrain-zoom">
          <KnsButton size="m" disabled={zoom >= TERRAIN_ZOOM_NAMES.length - 1} onClick={() => onZoom(1)} aria-label="Karte verkleinern">
            −
          </KnsButton>
          <span>{TERRAIN_ZOOM_NAMES[zoom]}</span>
          <KnsButton size="m" disabled={zoom <= 0} onClick={() => onZoom(-1)} aria-label="Karte vergrößern">
            +
          </KnsButton>
        </div>
        {hint && <p className="hud-map-hint">{hint}</p>}
      </div>
    </KnsDialog>
  );
}

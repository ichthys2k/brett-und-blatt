/*
 * Geländekarte als VR-Tafel (Baustein `minimap` aus `DEFAULT_PANELS`, mitlaufend links, nie kopffest): dasselbe Bild wie
 * die Minikarte am Bildschirm, dazu alle Wegpunkte mit Zeichen und Farbe und darunter eine Zeile mit der Lage. Eine
 * Tafel, ein Zeichenaufruf; neu gezeichnet höchstens zweimal je Sekunde und nur bei Änderung.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { drawMapIcon } from '../FullMap';
import type { HudPanel3D as HudPanel3DSpec } from '../light/layout';
import { terrainClampToEdge, terrainFrame, terrainProject, waypointColorHex, type MapIconId, type TerrainView, type Waypoint } from '../light';
import { surfaceSheet, type MapSheet } from '../mapSheet';
import { drawTerrainMap, mapColors, type TerrainMarker, type TerrainPainter } from '../TerrainMap';
import type { TerrainTileBook } from '../terrainStore';
import { HudPanel3D } from './HudPanel3D';
import { XR_COLORS, fitText, font, roundRect } from './surface';

export interface XrMapData {
  book: TerrainTileBook;
  /** Farbe je Blockart als `#rrggbb`. */
  blockColor: (block: number) => string;
  /** Kartenblatt einer Höhenebene samt Schnitthöhe; `null` = Oberfläche. */
  sheet?: MapSheet | null;
  layer?: number | null;
  getView: () => TerrainView;
  markers: readonly TerrainMarker[];
  waypoints: readonly Waypoint[];
  /** Blöcke über die Breite (Zoom). */
  blocks: number;
  rotate?: boolean;
  /** Landschaft für die Zeile darunter. */
  place?: string | null;
}

/** Kantenlänge der Karte in Metern und in gezeichneten Punkten. */
const SIZE_M = 0.44;
const SIZE_PX = 200;
const REFRESH_MS = 500;

export function MapPanel3D({ panel, map }: { panel: HudPanel3DSpec; map: XrMapData }) {
  const surface = useMemo(() => surfaceSheet(map.book, mapColors(map.blockColor)), [map.book, map.blockColor]);
  const paint = useMemo<TerrainPainter>(() => ({ book: map.book, sheet: map.sheet ?? surface, cache: new Map() }), [map.book, map.sheet, surface]);
  const image = useMemo(() => document.createElement('canvas'), []);
  const latest = useRef(map);
  latest.current = map;
  const [stamp, setStamp] = useState('');
  useEffect(() => {
    let markers: readonly TerrainMarker[] | null = null;
    let points: readonly Waypoint[] | null = null;
    let count = 0;
    const read = () => {
      const m = latest.current;
      if (m.markers !== markers || m.waypoints !== points) count += 1;
      markers = m.markers;
      points = m.waypoints;
      const v = m.getView();
      setStamp([Math.round(v.x), Math.round(v.y), Math.round(v.z), v.yaw.toFixed(1), paint.sheet.version, m.layer, m.blocks, m.rotate, m.place, count].join('|'));
    };
    read();
    const timer = window.setInterval(read, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [paint]);
  const caption = SIZE_M * 0.12;
  return (
    <HudPanel3D
      panel={panel}
      width={SIZE_M}
      height={SIZE_M + caption}
      version={`${stamp}|${paint.sheet === surface ? 0 : 1}`}
      draw={(ctx, w, h) => {
        const m = latest.current;
        const view = m.getView();
        const edge = w;
        drawTerrainMap(image, paint, view, SIZE_PX, { markers: m.markers, blocks: m.blocks, rotate: m.rotate, layer: m.layer ?? null }, edge / SIZE_PX);
        ctx.fillStyle = XR_COLORS.panel;
        roundRect(ctx, 0, 0, w, h, w * 0.04);
        ctx.fill();
        ctx.drawImage(image, 0, 0, edge, edge);
        const f = terrainFrame(view, edge, m.blocks, m.rotate === true);
        const icon = edge * 0.09;
        const paths = new Map<MapIconId, Path2D>();
        for (const p of m.waypoints) {
          const raw = terrainProject(f, p.x, p.z);
          const at = terrainClampToEdge(raw.x, raw.y, edge, false, icon / 2);
          drawMapIcon(ctx, paths, p.symbol, waypointColorHex(p.color), at.x, at.y, at.outside ? icon * 0.75 : icon);
        }
        const row = h - edge;
        ctx.font = font(row * 0.6, true);
        ctx.fillStyle = XR_COLORS.text;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        const where = [`X ${Math.floor(view.x)} Z ${Math.floor(view.z)}`, `H ${Math.floor(view.y + 0.01)}`, m.place].filter(Boolean).join(' · ');
        ctx.fillText(fitText(ctx, where, w * 0.95), w / 2, edge + row / 2);
        ctx.textAlign = 'left';
        return [];
      }}
    />
  );
}

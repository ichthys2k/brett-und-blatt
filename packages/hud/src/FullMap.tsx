import { KnsButton, KnsDialog, useInputIntent, padPointerActive } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { LayerControl, LayerPanel, layerName, type LayerState } from './LayerControl';
import { surfaceSheet, type MapSheet } from './mapSheet';
import { drawSelfArrow, mapColors } from './TerrainMap';
import {
  FULL_FILTERS,
  FULL_FILTER_KEY,
  FULL_REGION_BLOCKS,
  FULL_REGION_TILES,
  MAP_ICON_PATHS,
  TERRAIN_TILE,
  WAYPOINT_COLORS,
  WAYPOINT_MAX,
  WAYPOINT_NAMES,
  WAYPOINT_SYMBOLS,
  fullHit,
  fullInitialScale,
  fullPan,
  fullToScreen,
  fullToWorld,
  fullVisibleRegions,
  fullZoomAt,
  parseFullFilter,
  terrainHeightMark,
  terrainSurfaceAt,
  waypointColorHex,
  waypointLabel,
  type FullFilterId,
  type FullMapMarker,
  type FullView,
  type MapIconId,
  type TerrainView,
} from './light';
import type { TerrainTileBook } from './terrainStore';
import type { Waypoints } from './waypointStore';

/*
 * Große Geländekarte im Vollbild: stufenlos zoomen und verschieben, Wegpunkte, Filter. Maus: ziehen, Rad, Klick setzt
 * einen Wegpunkt. Finger: ziehen, zwei Finger, lang drücken. Tastatur: Pfeile/WASD, +/−, Enter (Mitte), M/Esc.
 * Controller: Stick/Steuerkreuz verschieben, LT/RT zoomen, A Wegpunkt am Fadenkreuz, X zu mir, Y Filter, B/Select zu.
 */

export interface TerrainFullMapProps {
  title: string;
  book: TerrainTileBook;
  /** Farbe je Blockart als `#rrggbb`. */
  blockColor: (block: number) => string;
  getView: () => TerrainView;
  /** Alles außer den Wegpunkten und dem eigenen Pfeil. */
  markers: readonly FullMapMarker[];
  waypoints: Waypoints;
  onClose: () => void;
  /** Höhenebenen: Schieber am rechten Rand, Schnellwahl, Bild auf/ab und LB/RB. */
  layers?: LayerState;
  /** Kartenblatt der gezeigten Ebene; `null` = Oberfläche. */
  sheet?: MapSheet | null;
  /** Höhe der Füße auf dem gewachsenen Boden, für neue Wegpunkte an der Oberfläche. */
  heightAt?: (x: number, z: number) => number;
  /** Zusätzlich rechts neben der Karte. */
  edge?: ReactNode;
}

const KEY_STEP = 80;
/** Bildschirmpunkte je Sekunde bei voll ausgelenktem Stick. */
const PAD_SPEED = 600;
const PAD_ZOOM = 2.6;
const LONG_PRESS_MS = 500;
const DRAG_PX = 6;
const HIT_PX = 22;
/** Höchstens so viele Regionen je Bild neu berechnen; gemerkt bleiben höchstens `CACHE_MAX`. */
const PAINT_BUDGET = 6;
const CACHE_MAX = 200;

export function MapIcon({ icon, color, size = 24 }: { icon: MapIconId; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={MAP_ICON_PATHS[icon]} fill={color} stroke="#1f2a33" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

interface Region {
  version: number;
  sheet: MapSheet;
  canvas: HTMLCanvasElement;
}

function paintRegion(sheet: MapSheet, rx: number, rz: number, canvas: HTMLCanvasElement): void {
  canvas.width = FULL_REGION_BLOCKS;
  canvas.height = FULL_REGION_BLOCKS;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  for (let tz = 0; tz < FULL_REGION_TILES; tz += 1) {
    for (let tx = 0; tx < FULL_REGION_TILES; tx += 1) {
      const pixels = sheet.pixels(rx * FULL_REGION_TILES + tx, rz * FULL_REGION_TILES + tz);
      if (pixels) ctx.putImageData(new ImageData(pixels, TERRAIN_TILE, TERRAIN_TILE), tx * TERRAIN_TILE, tz * TERRAIN_TILE);
    }
  }
}

export function drawMapIcon(ctx: CanvasRenderingContext2D, paths: Map<MapIconId, Path2D>, icon: MapIconId, color: string, x: number, y: number, size: number): void {
  let path = paths.get(icon);
  if (!path) paths.set(icon, (path = new Path2D(MAP_ICON_PATHS[icon])));
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke(path);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#1f2a33';
  ctx.stroke(path);
  ctx.fillStyle = color;
  ctx.fill(path);
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff8e6';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#1f2a33';
  ctx.fillText(text, x, y);
}

function useFilter(): [readonly FullFilterId[], (id: FullFilterId) => void] {
  const [hidden, setHidden] = useState<readonly FullFilterId[]>(() => {
    try {
      return parseFullFilter(window.localStorage.getItem(FULL_FILTER_KEY));
    } catch {
      return [];
    }
  });
  const toggle = useCallback((id: FullFilterId) => {
    setHidden((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(FULL_FILTER_KEY, JSON.stringify(next));
      } catch {
        // gilt bis zum Schließen
      }
      return next;
    });
  }, []);
  return [hidden, toggle];
}

type Panel = { kind: 'menu' } | { kind: 'point'; id: string } | null;

export function TerrainFullMap({ title, book, blockColor, getView, markers, waypoints, onClose, layers, sheet = null, heightAt, edge }: TerrainFullMapProps) {
  const surfaceMap = useMemo(() => surfaceSheet(book, mapColors(blockColor)), [book, blockColor]);
  const level = layers?.level ?? null;
  const [hidden, toggleFilter] = useFilter();
  const [panel, setPanel] = useState<Panel>(null);
  const [status, setStatus] = useState('');
  const [notice, setNotice] = useState('');
  // Öffnet ein Finger das Fenster, darf sein Loslassen darin nichts drücken.
  const [shield, setShield] = useState(false);
  const shieldTimer = useRef(0);
  const surface = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const view = useRef<FullView | null>(null);
  const size = useRef({ width: 0, height: 0 });

  const shown = useMemo<readonly FullMapMarker[]>(() => {
    const own = waypoints.points.map(
      (p): FullMapMarker => ({ id: p.id, group: 'wegpunkte', icon: p.symbol, color: waypointColorHex(p.color), x: p.x, z: p.z, ...(p.y === undefined ? {} : { y: p.y }), label: waypointLabel(waypoints.points, p) }),
    );
    return [...markers, ...own].filter((m) => !hidden.includes(m.group));
  }, [markers, waypoints.points, hidden]);

  const now = { shown, waypoints, panel, getView, onClose, book, layers, level, sheet: sheet ?? surfaceMap, heightAt };
  const latest = useRef(now);
  latest.current = now;

  const toMe = useCallback(() => {
    const me = latest.current.getView();
    const { width, height } = size.current;
    view.current = { x: me.x, z: me.z, scale: view.current?.scale ?? fullInitialScale(width, height) };
  }, []);

  const move = useCallback((dx: number, dy: number) => {
    if (view.current) view.current = fullPan(view.current, dx, dy);
  }, []);

  const zoom = useCallback((factor: number, px?: number, py?: number) => {
    const { width, height } = size.current;
    if (view.current) view.current = fullZoomAt(view.current, width, height, px ?? width / 2, py ?? height / 2, factor);
  }, []);

  /** Antippen oder Bestätigen an einem Bildschirmpunkt: Wegpunkt auswählen oder setzen. */
  const pick = useCallback((px: number, py: number, create: boolean) => {
    const v = view.current;
    if (!v) return;
    const { width, height } = size.current;
    const at = fullToWorld(v, width, height, px, py);
    const l = latest.current;
    const hit = fullHit(l.shown, v, at.x, at.z, HIT_PX);
    setNotice('');
    if (hit?.group === 'wegpunkte') {
      l.waypoints.activate(hit.id);
      setPanel({ kind: 'point', id: hit.id });
      return;
    }
    if (!create) {
      if (hit) setNotice(hit.label);
      setPanel(null);
      return;
    }
    // Höhe: die des getroffenen Zeichens, sonst die gezeigte Ebene, neben mir meine eigene, sonst der gewachsene Boden.
    const [wx, wz] = [hit?.x ?? at.x, hit?.z ?? at.z];
    const me = l.getView();
    const y = hit?.y ?? l.level ?? (Math.hypot(wx - me.x, wz - me.z) <= 3 ? me.y : l.heightAt?.(wx, wz));
    const made = l.waypoints.add(wx, wz, y);
    if (made) setPanel({ kind: 'point', id: made.id });
    else setNotice(`Mehr als ${WAYPOINT_MAX} Wegpunkte gehen nicht. Lösche zuerst einen.`);
  }, []);

  const pickCenter = useCallback(() => pick(size.current.width / 2, size.current.height / 2, true), [pick]);

  /* Zeichnen: nur bei Änderungen. */
  useEffect(() => {
    const cache = new Map<string, Region>();
    const paths = new Map<MapIconId, Path2D>();
    let frame = 0;
    let drawn = '';
    let drawnShown: readonly FullMapMarker[] | null = null;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const canvas = canvasRef.current;
      const host = surface.current;
      if (!canvas || !host) return;
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width < 2 || height < 2) return;
      size.current = { width, height };
      const l = latest.current;
      const me = l.getView();
      view.current ??= { x: me.x, z: me.z, scale: fullInitialScale(width, height) };
      const v = view.current;
      const key = [v.x.toFixed(2), v.z.toFixed(2), v.scale.toFixed(3), width, height, me.x.toFixed(1), me.y.toFixed(1), me.z.toFixed(1), me.yaw.toFixed(2), l.book.version, l.sheet.version, l.level, l.waypoints.active].join('|');
      if (key === drawn && l.shown === drawnShown) return;
      drawn = key;
      drawnShown = l.shown;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr);
      if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = l.sheet.background;
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = v.scale < 1;
      let budget = PAINT_BUDGET;
      for (const [rx, rz] of fullVisibleRegions(v, width, height)) {
        const id = `${rx},${rz}`;
        const version = l.sheet.regionVersion(rx, rz);
        let region = cache.get(id);
        if (region?.version !== version || region.sheet !== l.sheet) {
          if (version === 0) {
            // Ein anderes Blatt darf nicht das alte Bild stehen lassen.
            if (region && region.sheet !== l.sheet) cache.delete(id);
            region = region?.sheet === l.sheet ? region : undefined;
          } else if (budget > 0) {
            budget -= 1;
            region ??= { version, sheet: l.sheet, canvas: document.createElement('canvas') };
            region.version = version;
            region.sheet = l.sheet;
            paintRegion(l.sheet, rx, rz, region.canvas);
          } else {
            drawn = '';
          }
        }
        if (!region) continue;
        // Zuletzt Gesehenes nach hinten, damit die ältesten herausfallen.
        cache.delete(id);
        cache.set(id, region);
        const at = fullToScreen(v, width, height, rx * FULL_REGION_BLOCKS, rz * FULL_REGION_BLOCKS);
        const edgeLength = FULL_REGION_BLOCKS * v.scale;
        ctx.drawImage(region.canvas, at.x, at.y, edgeLength + 0.5, edgeLength + 0.5);
      }
      while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 13px system-ui, sans-serif';
      const center = fullHit(l.shown, v, v.x, v.z, HIT_PX);
      // Namen, die sich überdecken würden, entfallen; der aktive und der unter dem Fadenkreuz gehen vor.
      const taken: { x: number; y: number; half: number }[] = [];
      const names: { text: string; x: number; y: number; first: boolean }[] = [];
      for (const m of l.shown) {
        const at = fullToScreen(v, width, height, m.x, m.z);
        if (at.x < -20 || at.y < -20 || at.x > width + 20 || at.y > height + 20) continue;
        const active = m.id === l.waypoints.active;
        if (active) {
          ctx.beginPath();
          ctx.arc(at.x, at.y, 19, 0, Math.PI * 2);
          ctx.lineWidth = 5;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#c62f1c';
          ctx.stroke();
        }
        drawMapIcon(ctx, paths, m.icon, m.color, at.x, at.y, m.group === 'wegpunkte' ? 24 : 20);
        const y = m.y ?? (m.group === 'wegpunkte' || l.level !== null ? terrainSurfaceAt(l.book.tile, m.x, m.z) : null);
        const mark = y === null ? null : terrainHeightMark(y - (l.level ?? me.y));
        if (mark) label(ctx, mark, at.x + 15, at.y - 6);
        const first = active || m === center;
        if (first || (v.scale >= 3 && (m.group === 'wegpunkte' || m.group === 'orte' || m.group === 'funde'))) names.push({ text: m.label, x: at.x, y: at.y + 22, first });
      }
      for (const n of names.sort((a, b) => Number(b.first) - Number(a.first))) {
        const half = ctx.measureText(n.text).width / 2 + 3;
        if (taken.some((t) => Math.abs(t.x - n.x) < t.half + half && Math.abs(t.y - n.y) < 15)) continue;
        taken.push({ x: n.x, y: n.y, half });
        label(ctx, n.text, n.x, n.y);
      }
      const self = fullToScreen(v, width, height, me.x, me.z);
      drawSelfArrow(ctx, self.x, self.y, -me.yaw, 1.4);
      label(ctx, 'N', width / 2, 14);
      // Fadenkreuz in der Mitte.
      for (const [stroke, w] of [['#ffffff', 4], ['#1f2a33', 1.5]] as const) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = w;
        ctx.beginPath();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          ctx.moveTo(width / 2 + dx * 5, height / 2 + dy * 5);
          ctx.lineTo(width / 2 + dx * 13, height / 2 + dy * 13);
        }
        ctx.stroke();
      }
      const ground = l.level === null ? terrainSurfaceAt(l.book.tile, v.x, v.z) : null;
      const heightText = l.level !== null ? layerName(l.level) : ground === null ? 'unerkundet' : `Höhe ${ground}`;
      setStatus(
        [`X ${Math.floor(v.x)} Z ${Math.floor(v.z)}`, heightText, center?.label, `${Math.round(Math.hypot(v.x - me.x, v.z - me.z))} m entfernt`]
          .filter(Boolean)
          .join(' · '),
      );
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  /* Maus und Finger. */
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ startX: 0, startY: 0, moved: false, pinched: false, long: 0 as number });
  const local = (e: { clientX: number; clientY: number }) => {
    const r = surface.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const stopLong = () => window.clearTimeout(gesture.current.long);
  useEffect(() => stopLong, []);
  const raiseShield = () => {
    window.clearTimeout(shieldTimer.current);
    setShield(true);
  };
  const lowerShield = () => {
    window.clearTimeout(shieldTimer.current);
    shieldTimer.current = window.setTimeout(() => setShield(false), 350);
  };
  useEffect(() => () => window.clearTimeout(shieldTimer.current), []);
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    const at = local(e);
    pointers.current.set(e.pointerId, at);
    const g = gesture.current;
    stopLong();
    if (pointers.current.size > 1) {
      g.pinched = true;
      return;
    }
    Object.assign(g, { startX: at.x, startY: at.y, moved: false, pinched: false });
    if (e.pointerType !== 'mouse') {
      g.long = window.setTimeout(() => {
        g.moved = true;
        raiseShield();
        pick(at.x, at.y, true);
      }, LONG_PRESS_MS);
    }
  };
  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const before = pointers.current.get(e.pointerId);
    if (!before) return;
    const at = local(e);
    const g = gesture.current;
    if (!g.moved && Math.hypot(at.x - g.startX, at.y - g.startY) > DRAG_PX) {
      g.moved = true;
      stopLong();
    }
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, at);
    if (other) {
      // Zwei Finger: Abstand zoomt, die Mitte verschiebt.
      const d0 = Math.hypot(before.x - other.x, before.y - other.y);
      const d1 = Math.hypot(at.x - other.x, at.y - other.y);
      move((at.x - before.x) / 2, (at.y - before.y) / 2);
      if (d0 > 10) zoom(d1 / d0, (at.x + other.x) / 2, (at.y + other.y) / 2);
    } else if (g.moved) {
      move(at.x - before.x, at.y - before.y);
    }
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    stopLong();
    if (e.pointerType !== 'mouse') {
      raiseShield();
      lowerShield();
    }
    const g = gesture.current;
    if (e.type === 'pointercancel' || g.moved || g.pinched || pointers.current.size > 0) return;
    const at = local(e);
    // Maus: Klick setzt; Finger: Antippen wählt nur aus (gesetzt wird mit langem Drücken).
    pick(at.x, at.y, e.pointerType === 'mouse');
  };
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      const at = local(e);
      zoom(Math.exp(-Math.max(-300, Math.min(300, delta)) * (e.ctrlKey ? 0.01 : 0.0022)), at.x, at.y);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoom]);

  /* Tastatur: in der Erfassungsphase, damit nichts hinter der Karte reagiert. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') return;
      const open = latest.current.panel;
      const close = e.code === 'KeyM' || (e.key === 'Escape' && !open);
      if (close || e.key === 'Escape') {
        // `preventDefault` hält bei gesperrter Esc-Taste auch das Vollbild.
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        if (close) latest.current.onClose();
        else setPanel(null);
        return;
      }
      // Bild auf/ab wechselt die Höhenebene, auch bei offenem Fenster.
      if (e.key === 'PageUp' || e.key === 'PageDown') {
        e.preventDefault();
        e.stopPropagation();
        latest.current.layers?.onStep(e.key === 'PageUp' ? 1 : -1);
        return;
      }
      // In einem Fenster der Karte bedienen die Tasten dessen Knöpfe.
      if (open) return;
      // Der Schieber nimmt seine Pfeiltasten selbst.
      if (e.key.startsWith('Arrow') && e.target instanceof Element && e.target.closest('[data-layer-slider]')) return;
      e.stopPropagation();
      // Ein fokussierter Knopf bekommt Enter und Leertaste selbst.
      if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLButtonElement) return;
      const step = e.shiftKey ? KEY_STEP * 3 : KEY_STEP;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') move(step, 0);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') move(-step, 0);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') move(0, step);
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') move(0, -step);
      else if (e.key === '+' || e.key === '=') zoom(1.4);
      else if (e.key === '-') zoom(1 / 1.4);
      else if (e.key === 'Enter') {
        if (!e.repeat) pickCenter();
      } else if (e.code === 'Home') toMe();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [move, zoom, pickCenter, toMe]);

  /* Controller: Tasten über die Absichten der Plattform, Stick, Steuerkreuz, LT/RT und Select direkt. */
  useInputIntent((intent, source) => {
    if (source !== 'gamepad' || intent === 'menu' || intent === 'toggleCursor') return false;
    // LB tiefer, RB höher.
    if (intent === 'zonePrev' || intent === 'zoneNext') {
      latest.current.layers?.onStep(intent === 'zoneNext' ? 1 : -1);
      return true;
    }
    const open = latest.current.panel;
    if (open) {
      if (intent === 'cancel' || (intent === 'secondary' && open.kind === 'menu')) {
        setPanel(null);
        return true;
      }
      return false;
    }
    if (intent === 'cancel') latest.current.onClose();
    else if (intent === 'confirm') {
      // Ein fokussierter Knopf der Karte wird gedrückt, sonst zählt das Fadenkreuz.
      if (document.activeElement instanceof HTMLButtonElement) return false;
      pickCenter();
    } else if (intent === 'inspect') toMe();
    else if (intent === 'secondary') setPanel({ kind: 'menu' });
    return true;
  }, 30);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const held = () => [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected) ?? null;
    // Die Taste, die die Karte geöffnet hat, zählt erst nach dem Loslassen wieder.
    let select = Boolean(held()?.buttons[8]?.pressed);
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const pad = held();
      if (!pad || padPointerActive()) return;
      const pressed = Boolean(pad.buttons[8]?.pressed);
      if (pressed && !select) latest.current.onClose();
      select = pressed;
      if (latest.current.panel) return;
      const axis = (i: number) => (Math.abs(pad.axes[i] ?? 0) > 0.2 ? pad.axes[i]! : 0);
      const key = (i: number) => (pad.buttons[i]?.pressed ? 1 : 0);
      const dx = axis(0) + key(15) - key(14);
      const dy = axis(1) + key(13) - key(12);
      if (dx || dy) move(-dx * PAD_SPEED * dt, -dy * PAD_SPEED * dt);
      const z = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
      if (Math.abs(z) > 0.1) zoom(Math.exp(z * Math.log(PAD_ZOOM) * dt));
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [move, zoom]);

  // Fokus: beim Öffnen und Schließen eines Fensters auf der Karte bzw. im Fenster.
  const panelKey = panel ? (panel.kind === 'point' ? panel.id : panel.kind) : '';
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const target = panelKey ? panelRef.current?.querySelector<HTMLElement>('[data-bub-autofocus]') : surface.current;
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [panelKey]);

  const point = panel?.kind === 'point' ? waypoints.points.find((p) => p.id === panel.id) : undefined;
  const goTo = (x: number, z: number) => {
    if (view.current) view.current = { ...view.current, x, z };
  };

  return (
    <KnsDialog title={title} onClose={onClose} size="l" layerClassName="hud-fullmap-layer" className="hud-window hud-fullmap" data-hud-map-window="" data-hud-fullmap="">
      <div className="hud-fullmap-bar">
        <KnsButton onClick={toMe} data-fullmap="me">
          Zu mir
        </KnsButton>
        <KnsButton onClick={() => zoom(1 / 1.6)} aria-label="Karte verkleinern" data-fullmap="out">
          −
        </KnsButton>
        <KnsButton onClick={() => zoom(1.6)} aria-label="Karte vergrößern" data-fullmap="in">
          +
        </KnsButton>
        <KnsButton aria-pressed={panel?.kind === 'menu'} onClick={() => setPanel(panel?.kind === 'menu' ? null : { kind: 'menu' })} data-fullmap="menu">
          {layers ? 'Filter, Ebenen, Wegpunkte' : 'Filter und Wegpunkte'}
        </KnsButton>
      </div>
      <div className="hud-fullmap-main">
        <div
          ref={surface}
          className="hud-fullmap-surface"
          role="application"
          aria-label={`Karte, Norden oben. ${waypoints.points.length} Wegpunkte. Pfeiltasten verschieben, Plus und Minus zoomen, Enter setzt in der Mitte einen Wegpunkt.`}
          tabIndex={panel ? -1 : 0}
          data-bub-autofocus=""
          data-fullmap="surface"
          onPointerDown={down}
          onPointerMove={drag}
          onPointerUp={up}
          onPointerCancel={up}
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas ref={canvasRef} aria-hidden="true" />
        </div>
        {(layers || edge) && (
          <div className="hud-fullmap-edge">
            {layers && <LayerControl layer={layers} />}
            {edge}
          </div>
        )}
        {panel && (
          <div ref={panelRef} className="hud-fullmap-panel" data-scroll-container data-fullmap="panel" style={shield ? { pointerEvents: 'none' } : undefined}>
            {panel.kind === 'menu' && (
              <>
                {layers && <LayerPanel layer={layers} />}
                <h3>Anzeigen</h3>
                <div className="hud-fullmap-choices">
                  {FULL_FILTERS.map((f, i) => (
                    <KnsButton key={f.id} aria-pressed={!hidden.includes(f.id)} onClick={() => toggleFilter(f.id)} data-fullmap-filter={f.id} {...(i === 0 && !layers ? { 'data-bub-autofocus': '' } : {})}>
                      {hidden.includes(f.id) ? '○' : '✓'} {f.label}
                    </KnsButton>
                  ))}
                </div>
                <h3>Wegpunkte</h3>
                {waypoints.points.length === 0 && <p>Noch keiner. Klicke auf die Karte, drücke lange oder nimm Enter bzw. A.</p>}
                <ul className="hud-fullmap-list">
                  {waypoints.points.map((p) => (
                    <li key={p.id}>
                      <KnsButton
                        data-fullmap-point={p.id}
                        onClick={() => {
                          goTo(p.x, p.z);
                          waypoints.activate(p.id);
                          setPanel({ kind: 'point', id: p.id });
                        }}
                      >
                        <MapIcon icon={p.symbol} color={waypointColorHex(p.color)} /> {waypointLabel(waypoints.points, p)}
                        <small>
                          X {Math.floor(p.x)} Z {Math.floor(p.z)}
                          {p.id === waypoints.active ? ' · aktiv' : ''}
                        </small>
                      </KnsButton>
                    </li>
                  ))}
                </ul>
                <KnsButton onClick={() => setPanel(null)}>Zurück zur Karte</KnsButton>
              </>
            )}
            {panel.kind === 'point' && point && (
              <>
                <h3>
                  <MapIcon icon={point.symbol} color={waypointColorHex(point.color)} /> {waypointLabel(waypoints.points, point)}
                </h3>
                <p>
                  X {Math.floor(point.x)} Z {Math.floor(point.z)}
                  {point.id === waypoints.active ? ' · aktiv' : ''}
                </p>
                <div className="hud-fullmap-actions">
                  <KnsButton variant="primary" data-bub-autofocus="" data-fullmap="done" onClick={() => setPanel(null)}>
                    Fertig
                  </KnsButton>
                  <KnsButton data-fullmap="activate" onClick={() => waypoints.activate(point.id === waypoints.active ? null : point.id)}>
                    {point.id === waypoints.active ? 'Ausschalten' : 'Ansteuern'}
                  </KnsButton>
                  <KnsButton
                    variant="danger"
                    data-fullmap="delete"
                    onClick={() => {
                      waypoints.remove(point.id);
                      setPanel(null);
                    }}
                  >
                    Löschen
                  </KnsButton>
                </div>
                <h4>Name</h4>
                <div className="hud-fullmap-choices">
                  {WAYPOINT_NAMES.map((n) => (
                    <KnsButton key={n.id} aria-pressed={point.name === n.id} onClick={() => waypoints.change(point.id, { name: n.id })} data-fullmap-name={n.id}>
                      {n.label}
                    </KnsButton>
                  ))}
                </div>
                <h4>Zeichen</h4>
                <div className="hud-fullmap-choices">
                  {WAYPOINT_SYMBOLS.map((s) => (
                    <KnsButton key={s.id} aria-pressed={point.symbol === s.id} aria-label={s.label} title={s.label} onClick={() => waypoints.change(point.id, { symbol: s.id })}>
                      <MapIcon icon={s.id} color={waypointColorHex(point.color)} />
                    </KnsButton>
                  ))}
                </div>
                <h4>Farbe</h4>
                <div className="hud-fullmap-choices">
                  {WAYPOINT_COLORS.map((c) => (
                    <KnsButton key={c.id} aria-pressed={point.color === c.id} aria-label={c.label} title={c.label} onClick={() => waypoints.change(point.id, { color: c.id })}>
                      <span className="hud-fullmap-swatch" style={{ '--hud-swatch': c.hex } as CSSProperties} />
                    </KnsButton>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
      <p className="hud-fullmap-status" data-fullmap="status">
        {notice || status}
      </p>
    </KnsDialog>
  );
}

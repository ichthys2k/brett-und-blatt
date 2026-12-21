import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { gridPixels, hexRgba, minimapProject, minimapUnproject, type MinimapBounds, type Rgba, type StrategyMapPing, type StrategyMapPoint, type StrategyShape } from './light';

/*
 * Karte der Strategie-Spiele als Canvas: Gelände, Farbe und Nebel als grobes Raster (ein Bildpunkt je Feld, ohne
 * Glättung vergrößert und nur bei neuer `version` neu berechnet), darüber Zeichen (jede Art eine Form), Zurufe und der
 * Kamerarahmen. Links ziehen: hinsehen; Rechtsklick oder langes Drücken: Befehl; Alt-Klick: Zuruf.
 */
export interface StrategyMapGrid {
  grid: Uint8Array;
  cells: number;
}

export interface StrategyMapProps {
  size: number;
  bounds: MinimapBounds;
  /** 1 und 2 = Teamfarbe, sonst frei. */
  paint?: StrategyMapGrid;
  /** 0 unbekannt, 1 gesehen, 2 sichtbar. */
  fog?: StrategyMapGrid;
  /** Farbe je Wert als `#rgb` oder `#rrggbb`. */
  terrain?: StrategyMapGrid & { colors: readonly string[] };
  /** Wächst, wenn sich ein Raster geändert hat. */
  version: number;
  points: readonly StrategyMapPoint[];
  /** Kamerarahmen als Vieleck in Weltkoordinaten (x, z). */
  frame?: readonly (readonly [number, number])[];
  pings?: readonly StrategyMapPing[];
  teamColors: readonly [string, string];
  onLook: (x: number, z: number) => void;
  onCommand?: (x: number, z: number) => void;
  commandMode?: boolean;
  onPing?: (x: number, z: number) => void;
  pingMode?: boolean;
  label: string;
}

const LONG_PRESS_MS = 450;
const DRAG_PX = 6;
const FOG: readonly (Rgba | null)[] = [[56, 69, 86, 232], [40, 51, 68, 120], null];

function layer(source: StrategyMapGrid, colors: readonly (Rgba | null | undefined)[]): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = source.cells;
  c.height = source.cells;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(new ImageData(gridPixels(source.grid, source.cells, colors), source.cells, source.cells), 0, 0);
  return c;
}

function shapePath(ctx: CanvasRenderingContext2D, shape: StrategyShape, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (shape === 'square') ctx.rect(x - r, y - r, 2 * r, 2 * r);
  else if (shape === 'diamond') {
    ctx.moveTo(x, y - r * 1.35);
    ctx.lineTo(x + r * 1.35, y);
    ctx.lineTo(x, y + r * 1.35);
    ctx.lineTo(x - r * 1.35, y);
    ctx.closePath();
  } else if (shape === 'star') {
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const d = i % 2 === 0 ? r * 1.7 : r * 0.75;
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath();
  } else if (shape === 'flag') {
    ctx.moveTo(x - r, y + r * 1.4);
    ctx.lineTo(x - r, y - r * 1.6);
    ctx.lineTo(x + r * 1.6, y - r * 0.8);
    ctx.lineTo(x - r * 0.3, y);
    ctx.lineTo(x - r * 0.3, y + r * 1.4);
    ctx.closePath();
  } else ctx.arc(x, y, r, 0, Math.PI * 2);
}

function pingMark(ctx: CanvasRenderingContext2D, ping: StrategyMapPing, x: number, y: number, k: number): void {
  const age = Math.max(0, Math.min(1, ping.age));
  ctx.save();
  ctx.globalAlpha = 1 - age * 0.7;
  ctx.lineWidth = 2 * k;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, (6 + 10 * ((age * 3) % 1)) * k, 0, Math.PI * 2);
  ctx.stroke();
  const r = 6 * k;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = '#ffd33d';
  ctx.fill();
  ctx.strokeStyle = '#1f2328';
  ctx.lineWidth = 1.2 * k;
  ctx.stroke();
  // Zeichen je Art: Pfeil (hierhin), Ausrufezeichen (Achtung), Kreuz (Hilfe), Häkchen (Danke).
  ctx.beginPath();
  if (ping.kind === 'achtung') {
    ctx.moveTo(x, y - 3 * k);
    ctx.lineTo(x, y + k);
    ctx.moveTo(x, y + 2.8 * k);
    ctx.lineTo(x, y + 3 * k);
  } else if (ping.kind === 'hilfe') {
    ctx.moveTo(x - 3 * k, y);
    ctx.lineTo(x + 3 * k, y);
    ctx.moveTo(x, y - 3 * k);
    ctx.lineTo(x, y + 3 * k);
  } else if (ping.kind === 'danke') {
    ctx.moveTo(x - 3 * k, y);
    ctx.lineTo(x - k, y + 2 * k);
    ctx.lineTo(x + 3 * k, y - 2 * k);
  } else if (ping.kind === 'hierhin') {
    ctx.moveTo(x, y - 3 * k);
    ctx.lineTo(x, y + 3 * k);
    ctx.moveTo(x - 2.5 * k, y + 0.5 * k);
    ctx.lineTo(x, y + 3 * k);
    ctx.lineTo(x + 2.5 * k, y + 0.5 * k);
  }
  ctx.stroke();
  ctx.restore();
}

export function StrategyMap({ size, bounds, paint, fog, terrain, version, points, frame, pings, teamColors, onLook, onCommand, commandMode = false, onPing, pingMode = false, label }: StrategyMapProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cache = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const press = useRef<{ pointer: number; x: number; y: number; look: boolean; moved: boolean; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  const edge = Math.max(44, Math.round(size));

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(edge * dpr);
    if (canvas.width !== px) canvas.width = px;
    if (canvas.height !== px) canvas.height = px;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const a = minimapProject(bounds, edge, bounds.minX, bounds.minZ);
    const b = minimapProject(bounds, edge, bounds.maxX, bounds.maxZ);
    // Untergrund zwischenspeichern: nur neu, wenn Version, Größe oder Farben sich ändern.
    const key = [version, px, bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ, teamColors.join(), terrain?.colors.join(), !!paint, !!fog, !!terrain].join('|');
    if (cache.current?.key !== key) {
      const base = cache.current?.canvas ?? document.createElement('canvas');
      base.width = px;
      base.height = px;
      const g = base.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#39424b';
      g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      const put = (img: HTMLCanvasElement | null) => img && g.drawImage(img, a.x, a.y, b.x - a.x, b.y - a.y);
      if (terrain) put(layer(terrain, terrain.colors.map((c) => hexRgba(c))));
      if (paint) put(layer(paint, [null, hexRgba(teamColors[0], 215), hexRgba(teamColors[1], 215)]));
      if (fog) put(layer(fog, FOG));
      cache.current = { key, canvas: base };
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);
    ctx.drawImage(cache.current.canvas, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k = Math.max(0.75, edge / 200);
    ctx.lineJoin = 'round';
    for (const p of points) {
      const at = minimapProject(bounds, edge, p.x, p.z);
      const r = (p.size ?? 3) * k;
      shapePath(ctx, p.shape, at.x, at.y, r);
      if (p.shape === 'ring') {
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 3.6 * k;
        ctx.stroke();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.8 * k;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 2.2 * k;
        ctx.stroke();
        ctx.fillStyle = p.color;
        ctx.fill();
      }
    }
    if (frame && frame.length > 2) {
      ctx.beginPath();
      frame.forEach(([x, z], i) => {
        const at = minimapProject(bounds, edge, x, z);
        if (i === 0) ctx.moveTo(at.x, at.y);
        else ctx.lineTo(at.x, at.y);
      });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    for (const ping of pings ?? []) {
      const at = minimapProject(bounds, edge, ping.x, ping.z);
      pingMark(ctx, ping, at.x, at.y, k);
    }
  }, [edge, bounds, paint, fog, terrain, version, points, frame, pings, teamColors]);

  useEffect(() => () => void (press.current?.timer && clearTimeout(press.current.timer)), []);

  const at = (e: { clientX: number; clientY: number }): { x: number; z: number } => {
    const r = ref.current!.getBoundingClientRect();
    return minimapUnproject(bounds, edge, ((e.clientX - r.left) / Math.max(1, r.width)) * edge, ((e.clientY - r.top) / Math.max(1, r.height)) * edge);
  };
  const stop = () => {
    if (press.current?.timer) clearTimeout(press.current.timer);
    press.current = null;
  };
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const p = at(e);
    if (e.button === 2) return void onCommand?.(p.x, p.z);
    if (e.button !== 0) return;
    if (onPing && (e.altKey || pingMode)) return void onPing(p.x, p.z);
    if (onCommand && commandMode) return void onCommand(p.x, p.z);
    stop();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const touch = e.pointerType !== 'mouse';
    const next: NonNullable<typeof press.current> = { pointer: e.pointerId, x: e.clientX, y: e.clientY, look: true, moved: false, timer: null };
    press.current = next;
    if (!touch) return void onLook(p.x, p.z);
    // Finger: erst beim Loslassen oder Ziehen hinsehen, damit langes Drücken ein Befehl sein kann.
    if (onCommand) {
      next.timer = setTimeout(() => {
        next.look = false;
        onCommand(p.x, p.z);
      }, LONG_PRESS_MS);
    }
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const s = press.current;
    if (!s || s.pointer !== e.pointerId || !s.look) return;
    if (e.pointerType !== 'mouse' && !s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < DRAG_PX) return;
    if (s.timer) clearTimeout(s.timer);
    s.moved = true;
    const p = at(e);
    onLook(p.x, p.z);
  };
  const up = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const s = press.current;
    if (!s || s.pointer !== e.pointerId) return;
    if (e.pointerType !== 'mouse' && s.look && !s.moved) {
      const p = at(e);
      onLook(p.x, p.z);
    }
    stop();
  };

  return (
    <canvas
      ref={ref}
      className={`hud-stratmap${commandMode || pingMode ? ' hud-stratmap-aim' : ''}`}
      role="img"
      aria-label={label}
      data-hud-strat-map=""
      style={{ width: edge, height: edge }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={stop}
      onMouseDown={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}

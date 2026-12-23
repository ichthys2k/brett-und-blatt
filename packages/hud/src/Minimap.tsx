import { KnsDialog } from '@brett-und-blatt/ui';
import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useHud } from './HudRoot';
import { minimapProject, minimapSpeech, minimapUnproject, type MinimapBounds, type MinimapKind, type MinimapPoint } from './light';

/*
 * Minikarte (`Minimap`, H5 #1808, Abschnitt 5): Draufsicht als Canvas, gezeichnet nur, wenn neue Punkte kommen (die Welt
 * liefert sie höchstens mit 4 Hz, Leitplanke 8). Jede Art hat eine eigene Form (Farbe ist nie das einzige Merkmal):
 * du = Dreieck, Mitspieler = Ring, Party = Stern, Helfer = Punkt, ausgewählt = Punkt mit Ring, Sammelstück = Raute, Ziel = Quadrat,
 * Befehlsziel = Kreuz. Antippen öffnet die große Karte (`onExpand`, Taste M, am Controller Select); in der großen Karte
 * (`MinimapWindow`) meldet Antippen den Weltpunkt (`onPick`, z. B. „Befehl am Ziel“). Die Karte liest keinen Weltzustand.
 */

/** Eingefärbtes Gebiet unter den Punkten (z. B. ein Stadtviertel); Farbe nie als einziges Merkmal: der Name steht im Vorleser-Text. */
export interface MinimapArea {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  color: string;
  name?: string;
}

export interface MinimapProps {
  points: readonly MinimapPoint[];
  /** Gebiete, die vor den Punkten gezeichnet werden (flach, halbdurchsichtig). */
  areas?: readonly MinimapArea[];
  bounds: MinimapBounds;
  /** Namen der Arten für den Vorleser-Text (z. B. `{ item: 'Mutscheln', goal: 'Korb' }`). */
  names?: Partial<Record<MinimapKind, string>>;
  onExpand?: () => void;
  /** Antippen meldet den Weltpunkt (nur in der großen Karte bzw. wenn `onExpand` fehlt). */
  onPick?: (x: number, z: number) => void;
  /** Kantenlänge in px; fehlt sie, füllt die Karte ihre Zone. */
  size?: number;
}

const STYLE: Readonly<Record<MinimapKind, { color: string; r: number }>> = {
  self: { color: '#1f2a33', r: 5 },
  player: { color: '#2f6c3d', r: 4 },
  unit: { color: '#7a4fb3', r: 3.5 },
  selected: { color: '#d2562f', r: 4 },
  item: { color: '#c98644', r: 2.5 },
  goal: { color: '#a4682f', r: 5 },
  target: { color: '#d2562f', r: 5 },
  friend: { color: '#8a2c9e', r: 6 },
};

/** Zeichenreihenfolge: Sammelstücke unten, du oben. */
const ORDER: readonly MinimapKind[] = ['item', 'goal', 'target', 'unit', 'selected', 'player', 'friend', 'self'];

function draw(canvas: HTMLCanvasElement, points: readonly MinimapPoint[], bounds: MinimapBounds, size: number, areas: readonly MinimapArea[] = []): void {
  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const px = Math.max(1, Math.round(size * dpr));
  if (canvas.width !== px) canvas.width = px;
  if (canvas.height !== px) canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  for (const a of areas) {
    const p0 = minimapProject(bounds, size, a.x0, a.z0);
    const p1 = minimapProject(bounds, size, a.x1, a.z1);
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = a.color;
    ctx.fillRect(Math.min(p0.x, p1.x), Math.min(p0.y, p1.y), Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y));
    ctx.globalAlpha = 1;
  }
  const k = Math.max(1, size / 120);
  for (const kind of ORDER) {
    for (const p of points) {
      if (p.kind !== kind) continue;
      const { x, y } = minimapProject(bounds, size, p.x, p.z);
      drawMapMarker(ctx, kind, x, y, k);
    }
  }
}

/** Ein Zeichen der Karte an `(x, y)` (auch für die Geländekarte). */
export function drawMapMarker(ctx: CanvasRenderingContext2D, kind: MinimapKind, x: number, y: number, k: number): void {
  const { color, r: r0 } = STYLE[kind];
  const r = r0 * k;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5 * k;
  ctx.beginPath();
  if (kind === 'self') {
    ctx.moveTo(x, y - r * 1.3);
    ctx.lineTo(x + r, y + r);
    ctx.lineTo(x - r, y + r);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'player') {
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'selected') {
    ctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'friend') {
    for (let i = 0; i < 10; i += 1) {
      const w = (i * Math.PI) / 5;
      const d = i % 2 === 0 ? r : r * 0.45;
      ctx.lineTo(x + Math.sin(w) * d, y - Math.cos(w) * d);
    }
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'item') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'goal') {
    ctx.rect(x - r, y - r, 2 * r, 2 * r);
    ctx.fill();
  } else if (kind === 'target') {
    ctx.moveTo(x - r, y - r);
    ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r);
    ctx.lineTo(x - r, y + r);
    ctx.stroke();
  } else {
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Zeichenreihenfolge für beide Karten. */
export const MAP_MARKER_ORDER = ORDER;

export function Minimap({ points, areas, bounds, names, onExpand, onPick, size }: MinimapProps) {
  const hud = useHud();
  const zone = hud.rects.minimap;
  const edge = Math.max(44, Math.round(size ?? Math.min(zone?.width ?? 160, zone?.height ?? 160)));
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) draw(ref.current, points, bounds, edge, areas);
  }, [points, areas, bounds, edge]);
  const speech = minimapSpeech(points, names);
  const pick = (event: ReactPointerEvent<HTMLElement>) => {
    if (!onPick) return;
    const r = event.currentTarget.getBoundingClientRect();
    const at = minimapUnproject(bounds, edge, ((event.clientX - r.left) / Math.max(1, r.width)) * edge, ((event.clientY - r.top) / Math.max(1, r.height)) * edge);
    onPick(at.x, at.z);
  };
  const canvas = <canvas ref={ref} className="hud-minimap-canvas" style={{ width: edge, height: edge }} aria-hidden="true" />;
  if (onExpand) {
    return (
      <button type="button" className="hud-minimap bub-game-button" data-hud-minimap="" aria-label={`${speech}. Große Karte öffnen`} onClick={onExpand} style={{ width: edge, height: edge }}>
        {canvas}
      </button>
    );
  }
  return (
    <div className="hud-minimap" role="img" aria-label={speech} data-hud-minimap="" style={{ width: edge, height: edge }} onPointerUp={pick}>
      {canvas}
    </div>
  );
}

export interface MinimapWindowProps extends Omit<MinimapProps, 'onExpand' | 'size'> {
  title: string;
  /** Hinweis unter der Karte, z. B. „Tippe auf die Karte: Die Auswahl geht dorthin.“ */
  hint?: string;
  onClose: () => void;
  /** Zusätzliches unter der Karte, z. B. Blattwahl und Schnellreise. */
  children?: ReactNode;
}

/** Große Karte als Fenster (`KnsDialog`): B, Esc und Schließen beenden; Antippen meldet den Weltpunkt. */
export function MinimapWindow({ title, hint, onClose, children, ...map }: MinimapWindowProps) {
  // Unter Zusätzlichem (Knöpfe) braucht die Karte selbst weniger Höhe.
  const edge = typeof window !== 'undefined' ? Math.max(160, Math.min(520, window.innerWidth - 80, window.innerHeight - (children ? 440 : 220))) : 320;
  return (
    <KnsDialog title={title} onClose={onClose} size="m" className="hud-window hud-map-window" data-hud-map-window="">
      <div className="hud-map-body">
        <Minimap {...map} size={edge} />
        {hint && <p className="hud-map-hint">{hint}</p>}
        {children}
      </div>
    </KnsDialog>
  );
}

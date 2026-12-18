/*
 * Schlanke Tafeln mit Canvas-Text (HUD H3 #1806, Entscheidung 6): eine Leinwand je Tafel als Textur, Bereiche (Plätze,
 * Knöpfe) in Bildpunkten für das Treffen mit Strahl und Finger. Neu gezeichnet wird nur bei Änderung (Leitplanke 8).
 * Ohne Emoji: Symbole sind Farbfelder oder kurze Wörter.
 */
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';

export interface Region {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Farben der Tafeln (dunkel, warm wie die Taverne; Kontrast Text/Grund über 7:1). */
export const XR_COLORS = {
  panel: 'rgba(30, 26, 22, 0.9)',
  slot: '#3a3129',
  slotHover: '#5a4a3a',
  border: '#7a6a58',
  selected: '#f0b54a',
  text: '#f6eedf',
  muted: '#cbbca6',
  good: '#8fd18a',
  disabledText: '#8f8576',
} as const;

/** Bildpunkte je Meter Tafel (Text bleibt in 1,2 m gut lesbar), höchstens 1024 Bildpunkte breit. */
export const XR_PX_PER_M = 1400;
export const XR_MAX_PX = 1024;

export class PanelSurface {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: CanvasTexture;
  regions: Region[] = [];

  constructor(readonly width: number, readonly height: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
  }

  /** Bildpunkte für eine Tafel von `w` × `h` Metern. */
  static sizeFor(w: number, h: number): [number, number] {
    const scale = Math.min(XR_PX_PER_M, XR_MAX_PX / Math.max(w, h));
    return [Math.max(16, Math.round(w * scale)), Math.max(16, Math.round(h * scale))];
  }

  draw(fn: (ctx: CanvasRenderingContext2D, w: number, h: number) => Region[]): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.regions = fn(this.ctx, this.width, this.height);
    this.texture.needsUpdate = true;
  }

  regionAt(x: number, y: number): string | null {
    for (const r of this.regions) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
    return null;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Text in eine Breite einpassen (Auslassungspunkte statt Überlauf). */
export function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

export function font(px: number, bold = false): string {
  return `${bold ? '700 ' : ''}${Math.round(px)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
}

/*
 * Inhalte der VR-Tafeln (HUD H3 #1806): Anzeige-Tafel (Ziel, Statusleisten, Ereignisband mit seinen Knöpfen) und
 * Fenster-Tafel (Beutel, Reaktionen) als Raster großer Felder mit „Schließen“. Gezeichnet mit Canvas-Text; Farbe ist nie
 * das einzige Merkmal (Anzahl und Name stehen am Feld).
 */
import type { XrKnocker } from '../knocks';
import type { HudPanel3D as HudPanel3DSpec } from '../light/layout';
import type { FeedLine, GoalLine, StatusBar } from '../Widgets';
import { HudPanel3D } from './HudPanel3D';
import { useXrImages } from './images';
import { XR_COLORS, fitText, font, roundRect, type Region } from './surface';

export interface XrInfo {
  goal?: { title: string; lines?: readonly GoalLine[]; note?: string } | null;
  bars?: readonly StatusBar[];
  /** Kurze Textzeilen unter den Leisten (z. B. der Stand des Teams). */
  notes?: readonly string[];
  /** Ereignisband wie am Bildschirm; Knöpfe der Zeilen sind mit dem Strahl wählbar. */
  feed?: readonly FeedLine[];
}

const INFO_W = 0.5;

/** Anzahl Zeilen der Anzeige-Tafel (für die Höhe). */
function infoRows(info: XrInfo): number {
  const feed = (info.feed ?? []).slice(0, 3);
  return (info.goal ? 1 + (info.goal.lines?.length ?? 0) + (info.goal.note ? 1 : 0) : 0) + (info.bars?.length ?? 0) + (info.notes?.length ?? 0) + feed.length + feed.filter((l) => l.actions?.length).length;
}

/** Anzeige-Tafel: Ziel, Statusleisten und Ereignisband; Zeilenhöhe = `panel.slotSize`. */
export function InfoPanel3D({ panel, info }: { panel: HudPanel3DSpec; info: XrInfo }) {
  const row = panel.slotSize;
  const rows = Math.max(1, infoRows(info));
  const height = rows * row + row * 0.4;
  const feed = (info.feed ?? []).slice(0, 3);
  const actions = new Map<string, () => void>();
  feed.forEach((l) => l.actions?.forEach((a, i) => actions.set(`${l.id}:${i}`, a.onPress)));
  const version = JSON.stringify([info.goal, info.bars, info.notes, feed.map((l) => [l.id, l.text, l.tone, l.actions?.map((a) => a.label)])]);
  return (
    <HudPanel3D
      panel={panel}
      width={INFO_W}
      height={height}
      version={version}
      onPress={(id) => actions.get(id)?.()}
      draw={(ctx, w, h, hovered) => {
        const regions: Region[] = [];
        const rh = (h - (h * 0.4) / (rows + 0.4)) / rows;
        const pad = rh * 0.2;
        ctx.fillStyle = XR_COLORS.panel;
        roundRect(ctx, 0, 0, w, h, rh * 0.3);
        ctx.fill();
        let y = pad;
        const text = (t: string, size: number, color: string, bold = false) => {
          ctx.font = font(size, bold);
          ctx.fillStyle = color;
          ctx.textBaseline = 'middle';
          ctx.fillText(fitText(ctx, t, w - pad * 2), pad, y + rh / 2);
          y += rh;
        };
        if (info.goal) {
          text(info.goal.title, rh * 0.5, XR_COLORS.text, true);
          for (const l of info.goal.lines ?? []) text(`${l.label}: ${Math.min(l.have, l.need)} von ${l.need}`, rh * 0.44, l.have >= l.need ? XR_COLORS.good : XR_COLORS.muted);
          if (info.goal.note) text(info.goal.note, rh * 0.42, XR_COLORS.muted);
        }
        for (const b of info.bars ?? []) {
          const label = `${b.label} ${b.value}/${b.max}`;
          ctx.font = font(rh * 0.44, true);
          ctx.fillStyle = XR_COLORS.text;
          ctx.textBaseline = 'middle';
          ctx.fillText(label, pad, y + rh / 2);
          const lx = pad + ctx.measureText(label).width + pad;
          const lw = Math.max(0, w - lx - pad);
          ctx.fillStyle = XR_COLORS.slot;
          roundRect(ctx, lx, y + rh * 0.38, lw, rh * 0.24, rh * 0.12);
          ctx.fill();
          ctx.fillStyle = XR_COLORS.good;
          roundRect(ctx, lx, y + rh * 0.38, lw * Math.max(0, Math.min(1, b.max > 0 ? b.value / b.max : 0)), rh * 0.24, rh * 0.12);
          ctx.fill();
          y += rh;
        }
        for (const n of info.notes ?? []) text(n, rh * 0.42, XR_COLORS.muted);
        for (const l of feed) {
          text(l.text, rh * 0.42, l.tone === 'warning' ? XR_COLORS.selected : l.tone === 'success' ? XR_COLORS.good : XR_COLORS.text);
          if (l.actions?.length) {
            let x = pad;
            l.actions.forEach((a, i) => {
              const id = `${l.id}:${i}`;
              ctx.font = font(rh * 0.42, true);
              const bw = Math.min(w - pad - x, ctx.measureText(a.label).width + rh);
              ctx.fillStyle = hovered === id ? XR_COLORS.slotHover : XR_COLORS.slot;
              roundRect(ctx, x, y + rh * 0.08, bw, rh * 0.84, rh * 0.2);
              ctx.fill();
              ctx.strokeStyle = hovered === id ? XR_COLORS.selected : XR_COLORS.border;
              ctx.lineWidth = Math.max(2, rh * 0.05);
              ctx.stroke();
              ctx.fillStyle = XR_COLORS.text;
              ctx.textBaseline = 'middle';
              ctx.fillText(fitText(ctx, a.label, bw - rh * 0.5), x + rh * 0.25, y + rh / 2);
              regions.push({ id, x, y: y + rh * 0.08, w: bw, h: rh * 0.84 });
              x += bw + pad;
            });
            y += rh;
          }
        }
        return regions;
      }}
    />
  );
}

export interface XrTile {
  id: string;
  label: string;
  /** Anzahl am Feld (Beutel). */
  count?: number | null;
  /** Farbfeld des Gegenstands (solange kein Bild da ist). */
  color?: string | null;
  /** Bild des Gegenstands (Bildadresse); geht dem Farbfeld vor. */
  image?: string | null;
  disabled?: boolean;
  /** Gewählt (Rahmen). */
  active?: boolean;
}

/** Spalten der Fenster-Tafel. */
export const XR_WINDOW_COLUMNS = 5;
export const XR_CLOSE = '__schliessen';

/** Zerlegt `text` an den Leerstellen in höchstens `lines` Zeilen; was dann noch zu breit ist, wird beim Zeichnen kleiner (`drawFitted`). */
export function wrapText(measure: (t: string) => number, text: string, width: number, lines: number): string[] {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const last = out[out.length - 1];
    if (last !== undefined && (out.length === lines || measure(`${last} ${word}`) <= width)) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

/** Zeichnet eine Zeile und verkleinert sie, bis sie passt (höchstens auf 60 %), statt sie gleich abzuschneiden. */
function drawFitted(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, size: number, bold = false): void {
  ctx.font = font(size, bold);
  const k = Math.max(0.6, Math.min(1, width / Math.max(1, ctx.measureText(text).width)));
  if (k < 1) ctx.font = font(size * k, bold);
  ctx.fillText(fitText(ctx, text, width), x, y);
}

/** Geschätzte Zeilen des Hinweises (die Höhe der Tafel steht fest, bevor gemessen wird). */
const hintLines = (hint: string, width: number, size: number): number => Math.max(1, Math.min(3, Math.ceil((hint.length * size * 0.5) / width)));

/**
 * Fenster-Tafel: Titel, Hinweis, Raster großer Felder (Platzgröße `panel.slotSize`, Abstand `panel.gap`), unten
 * „Schließen“. Auf Knopfdruck vor den Körper gestellt, bleibt im Raum stehen (Abschnitt 3.5).
 */
export function WindowPanel3D({
  panel,
  title,
  hint,
  tiles,
  onPick,
  onClose,
}: {
  panel: HudPanel3DSpec;
  title: string;
  hint?: string;
  tiles: readonly XrTile[];
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const slot = panel.slotSize * 1.6; // Feld mit Namen: 1,6 × Mindestgröße
  const gap = panel.gap ?? 0.012;
  const cols = Math.min(XR_WINDOW_COLUMNS, Math.max(1, tiles.length));
  const rows = Math.max(1, Math.ceil(tiles.length / cols));
  const foot = panel.slotSize * 1.1;
  const width = Math.max(0.42, cols * slot + (cols + 1) * gap);
  const lines = hint ? hintLines(hint, width - gap * 2, panel.slotSize * 0.3) : 0;
  const head = panel.slotSize * (hint ? 1.7 + (lines - 1) * 0.4 : 1);
  const height = head + rows * slot + (rows + 1) * gap + foot;
  const images = useXrImages(tiles.map((t) => t.image));
  const version = JSON.stringify([title, hint, tiles, images.loaded]);
  return (
    <HudPanel3D
      panel={panel}
      width={width}
      height={height}
      version={version}
      renderOrder={25}
      onPress={(id) => (id === XR_CLOSE ? onClose() : onPick(id))}
      draw={(ctx, w, h, hovered) => {
        const k = w / width;
        const regions: Region[] = [];
        ctx.fillStyle = XR_COLORS.panel;
        roundRect(ctx, 0, 0, w, h, panel.slotSize * k * 0.3);
        ctx.fill();
        ctx.textBaseline = 'middle';
        ctx.fillStyle = XR_COLORS.text;
        drawFitted(ctx, title, gap * k, panel.slotSize * k * 0.5, w - gap * k * 2, panel.slotSize * k * 0.42, true);
        if (hint) {
          ctx.font = font(panel.slotSize * k * 0.3);
          ctx.fillStyle = XR_COLORS.muted;
          const parts = wrapText((t) => ctx.measureText(t).width, hint, w - gap * k * 2, lines);
          parts.forEach((t, i) => drawFitted(ctx, t, gap * k, panel.slotSize * k * (1.25 + i * 0.4), w - gap * k * 2, panel.slotSize * k * 0.3));
        }
        const gridW = cols * slot + (cols - 1) * gap;
        const x0 = (width - gridW) / 2;
        tiles.forEach((t, i) => {
          const x = (x0 + (i % cols) * (slot + gap)) * k;
          const y = (head + gap + Math.floor(i / cols) * (slot + gap)) * k;
          const s = slot * k;
          const hot = hovered === t.id && !t.disabled;
          ctx.fillStyle = hot ? XR_COLORS.slotHover : XR_COLORS.slot;
          roundRect(ctx, x, y, s, s, s * 0.12);
          ctx.fill();
          ctx.lineWidth = Math.max(2, s * (t.active ? 0.07 : 0.03));
          ctx.strokeStyle = t.active ? XR_COLORS.selected : hot ? XR_COLORS.text : XR_COLORS.border;
          ctx.stroke();
          const image = images.get(t.image);
          const pictured = Boolean(image || t.color);
          ctx.globalAlpha = t.disabled ? 0.55 : 1;
          if (image) ctx.drawImage(image, x + s * 0.23, y + s * 0.05, s * 0.54, s * 0.54);
          else if (t.color) {
            ctx.fillStyle = t.color;
            roundRect(ctx, x + s * 0.3, y + s * 0.14, s * 0.4, s * 0.4, s * 0.06);
            ctx.fill();
          }
          ctx.fillStyle = t.disabled ? XR_COLORS.disabledText : XR_COLORS.text;
          ctx.textAlign = 'center';
          ctx.font = font(s * 0.18, true);
          const parts = wrapText((l) => ctx.measureText(l).width, t.label, s * 0.92, pictured ? 1 : 3);
          parts.forEach((l, n) => drawFitted(ctx, l, x + s / 2, pictured ? y + s * 0.7 : y + s * (0.45 + (n - (parts.length - 1) / 2) * 0.21), s * 0.92, s * 0.18, true));
          if (t.count !== undefined && t.count !== null) {
            ctx.font = font(s * 0.16);
            ctx.fillStyle = XR_COLORS.muted;
            ctx.fillText(`${t.count} Stück`, x + s / 2, y + s * 0.87);
          }
          ctx.textAlign = 'left';
          ctx.globalAlpha = 1;
          if (!t.disabled) regions.push({ id: t.id, x, y, w: s, h: s });
        });
        const bw = Math.min(w * 0.5, 0.16 * k);
        const bh = panel.slotSize * k * 0.85;
        const bx = (w - bw) / 2;
        const by = h - foot * k + (foot * k - bh) / 2;
        const hot = hovered === XR_CLOSE;
        ctx.fillStyle = hot ? XR_COLORS.slotHover : XR_COLORS.slot;
        roundRect(ctx, bx, by, bw, bh, bh * 0.25);
        ctx.fill();
        ctx.strokeStyle = hot ? XR_COLORS.selected : XR_COLORS.border;
        ctx.lineWidth = Math.max(2, bh * 0.05);
        ctx.stroke();
        ctx.fillStyle = XR_COLORS.text;
        ctx.font = font(bh * 0.42, true);
        ctx.textAlign = 'center';
        ctx.fillText('Schließen', bx + bw / 2, by + bh / 2);
        ctx.textAlign = 'left';
        regions.push({ id: XR_CLOSE, x: bx, y: by, w: bw, h: bh });
        return regions;
      }}
    />
  );
}

const KNOCK_W = 0.48;

/** Tafel „Jemand klopft an“ mit zwei Knöpfen; weitere Wartende kommen nacheinander. */
export function KnockPanel3D({ panel, knocker, more, onAnswer }: { panel: HudPanel3DSpec; knocker: XrKnocker; more: number; onAnswer: (id: string, ok: boolean) => void }) {
  const row = panel.slotSize;
  const gap = panel.gap ?? 0.02;
  const height = row * (more > 0 ? 2.6 : 2.1) + gap * 2;
  const title = knocker.display ? 'Ein Tisch-Bildschirm möchte zuschauen.' : `${knocker.name} klopft an.`;
  return (
    <HudPanel3D
      panel={panel}
      width={KNOCK_W}
      height={height}
      version={JSON.stringify([knocker, more])}
      renderOrder={26}
      // Die Kennung steckt im Bereich: Ein zweiter Druck vor dem Neuzeichnen trifft nie die nächste Person.
      onPress={(region) => onAnswer(region.slice(region.indexOf(':') + 1), region.startsWith('ja:'))}
      draw={(ctx, w, h, hovered) => {
        const k = w / KNOCK_W;
        const g = gap * k;
        const rh = row * k;
        ctx.fillStyle = XR_COLORS.panel;
        roundRect(ctx, 0, 0, w, h, rh * 0.3);
        ctx.fill();
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillStyle = XR_COLORS.text;
        drawFitted(ctx, title, w / 2, g + rh * 0.5, w - g * 2, rh * 0.45, true);
        if (more > 0) {
          ctx.fillStyle = XR_COLORS.muted;
          drawFitted(ctx, more === 1 ? 'Noch jemand wartet.' : `Noch ${more} warten.`, w / 2, g + rh * 1.2, w - g * 2, rh * 0.36);
        }
        const bw = (w - g * 3) / 2;
        const by = h - g - rh;
        const buttons = [
          { id: `ja:${knocker.id}`, label: 'Hereinlassen', x: g },
          { id: `nein:${knocker.id}`, label: 'Nicht jetzt', x: g * 2 + bw },
        ];
        const regions = buttons.map(({ id, label, x }) => {
          const hot = hovered === id;
          ctx.fillStyle = hot ? XR_COLORS.slotHover : XR_COLORS.slot;
          roundRect(ctx, x, by, bw, rh, rh * 0.25);
          ctx.fill();
          ctx.strokeStyle = hot ? XR_COLORS.selected : XR_COLORS.border;
          ctx.lineWidth = Math.max(2, rh * 0.05);
          ctx.stroke();
          ctx.fillStyle = XR_COLORS.text;
          drawFitted(ctx, label, x + bw / 2, by + rh / 2, bw - g, rh * 0.34, true);
          return { id, x, y: by, w: bw, h: rh };
        });
        ctx.textAlign = 'left';
        return regions;
      }}
    />
  );
}

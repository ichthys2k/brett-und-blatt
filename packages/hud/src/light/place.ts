import type { HudForm, HudLayout, HudPlacement, HudSpec, HudWidgetKind } from './layout';

/*
 * Lage der Bausteine auf dem Bildschirm (Abschnitt 2.4 und 3, H1 #1804): eine reine Rechnung `placeWidgets` aus Anker,
 * Anteil der kürzeren Kante und Sicherheitsrand, wie `tableLayout` und `knsLayout`. Die Aufstellung ist Vorliebe, die
 * Rechnung garantiert: Bausteine überlappen nie, bleiben im Sicherheitsrand und Ziele sind mindestens 44 px groß.
 * Stößt ein Baustein an einen schon gesetzten, gibt die Leiste zuerst Plätze ab (der Rest wird gewischt) und rückt
 * dann wie jeder andere Baustein von seinem Anker weg; findet er keinen Platz, entfällt er (`missing`).
 */

export interface HudInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface HudRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlacedWidget extends HudRect {
  widget: HudWidgetKind;
  /** Bedienbar (Knopf, Leistenplatz) oder nur Anzeige. */
  target: boolean;
  /** Kleinstes Ziel in px (Leistenplatz, Knopf); 0 bei reinen Anzeigen. */
  targetSize: number;
  /** Leiste: sichtbare Plätze (der Rest wird gewischt) und Kantenlänge eines Platzes. */
  slots?: number;
  slotSize?: number;
  /** Sichtbare Zeilen (Feed). */
  lines?: number;
}

export interface PlaceOptions {
  /** Nur diese Bausteine (z. B. `HudSpec.widgets`); fehlt es, alle der Aufstellung. */
  widgets?: readonly HudWidgetKind[];
  /** Plätze der Leiste im aktuellen Modus (Standard 9). */
  hotbarSlots?: number;
  /** Daumenzonen reservieren (Touch-Steuerung sichtbar). */
  touch?: boolean;
  /** Zeilen in den Statusleisten (Standard 1). */
  statusBars?: number;
}

export interface PlaceResult {
  form: HudForm;
  rects: PlacedWidget[];
  /** Bausteine, die keinen freien Platz fanden. */
  missing: HudWidgetKind[];
}

/** Sicherheitsrand mindestens 12 px (Abschnitt 3). */
export const HUD_SAFE_MIN = 12;
/** Kleinstes Ziel für Finger, Maus und Controller. */
export const HUD_MIN_TARGET = 44;
/** Wenigstens so viele Plätze der Leiste bleiben sichtbar, bevor sie ausweicht. */
export const HUD_MIN_VISIBLE_SLOTS = 3;
/** Abstand zwischen zwei Bausteinen. */
const GAP = 8;
const SLOT_GAP = 6;
const SLOT_PAD = 4;
/** Schrittweite beim Ausweichen. */
const STEP = 4;

/** Bausteine, die nur Platz für die Touch-Steuerung der Welt (`WorldTouchControls`) freihalten. */
export const TOUCH_RESERVED: readonly HudWidgetKind[] = ['touchMove', 'touchLook', 'touchActions'];

/** Kantenlänge eines Leistenplatzes je Form (Abschnitt 3). */
export const HUD_SLOT_SIZE: Readonly<Record<HudForm, number>> = {
  'phone-portrait': 48,
  'phone-landscape': 44,
  desktop: 56,
  tv: 84,
  xr: 56,
};

/**
 * Form des HUD aus der Fläche der Bühne und dem Zeiger: Hochformat wie `knsLayout` (höher als breit), Fernseher ab 1600 px
 * ohne feinen Zeiger, Desktop ab 1000 × 560 px, sonst Handy quer. `./light` kennt `@brett-und-blatt/ui` nicht; die Regel
 * für hoch und quer ist dieselbe.
 */
export function hudForm(width: number, height: number, pointer: 'fine' | 'coarse' | 'none' = 'fine', xr = false): HudForm {
  if (xr) return 'xr';
  if (width >= 1600 && pointer !== 'fine') return 'tv';
  if (height > width && width < 1000) return 'phone-portrait';
  if (width < 1000 || height < 560) return 'phone-landscape';
  return 'desktop';
}

const p = (widget: HudWidgetKind, anchor: HudPlacement['anchor'], dx = 0, dy = 0, hidden = false): HudPlacement => (hidden ? { widget, anchor, dx, dy, hidden } : { widget, anchor, dx, dy });

/**
 * Grundaufstellungen (H1: Desktop und beide Handy-Formen; Fernseher folgt in H2 und nutzt bis dahin die Desktop-Aufstellung).
 * Reihenfolge = Vorrang beim Ausweichen; Knöpfe und Leiste unten rücken über die Daumenzonen. Der Blick-Stick liegt im
 * Daumenbereich rechts mit drin (`touchActions`).
 */
export const DEFAULT_LAYOUTS: Readonly<Partial<Record<HudForm, HudLayout>>> = {
  desktop: {
    form: 'desktop',
    places: [
      p('touchMove', 'bottom-left'),
      p('touchActions', 'bottom-right'),
      p('touchLook', 'bottom-right', 0, 0, true),
      p('crosshair', 'center'),
      p('menuButton', 'top-left'),
      p('goal', 'top'),
      p('minimap', 'top-right'),
      p('status', 'top-left', 0, 0.08),
      p('hotbar', 'bottom'),
      p('modeButton', 'bottom-right'),
      p('bagButton', 'bottom-right', 0, 0.08),
      p('commandCard', 'bottom-right', 0, 0.18),
      p('selection', 'bottom-left'),
      p('feed', 'bottom-left', 0, 0.1),
    ],
  },
  'phone-portrait': {
    form: 'phone-portrait',
    places: [
      p('touchMove', 'bottom-left'),
      p('touchActions', 'bottom-right'),
      p('touchLook', 'bottom-right', 0, 0, true),
      p('crosshair', 'center'),
      p('menuButton', 'top-left'),
      p('minimap', 'top-right'),
      p('goal', 'top'),
      p('modeButton', 'bottom-right'),
      p('bagButton', 'bottom-right'),
      p('hotbar', 'bottom-left'),
      p('status', 'top-left', 0, 0.15),
      p('feed', 'top-left', 0, 0.16),
      p('commandCard', 'bottom-right', 0, 0.5),
      p('selection', 'bottom-left', 0, 0.5),
    ],
  },
  'phone-landscape': {
    form: 'phone-landscape',
    places: [
      p('touchMove', 'bottom-left'),
      p('touchActions', 'bottom-right'),
      p('touchLook', 'bottom-right', 0, 0, true),
      p('crosshair', 'center'),
      p('menuButton', 'top-left'),
      p('minimap', 'top-right'),
      p('goal', 'top'),
      p('status', 'top-left', 0.15),
      p('hotbar', 'bottom-left', 0.42),
      p('bagButton', 'bottom-right'),
      p('modeButton', 'bottom-right'),
      p('feed', 'top-left', 0, 0.16),
      // Ausweichplätze, wenn links oben kein Platz bleibt (große Schrift).
      p('feed', 'top-right', 0, 0.16),
      p('feed', 'top', 0, 0.16),
      p('commandCard', 'right', 0, -0.3),
      p('selection', 'top-left', 0, 0.2),
    ],
  },
};

/** Wirksame Aufstellung einer Form: eigene der Welt, sonst die Grundaufstellung (Fernseher bis H2 wie Desktop). */
export function layoutFor(spec: Pick<HudSpec, 'layouts'> | undefined, form: HudForm): HudLayout {
  const own = spec?.layouts?.find((l) => l.form === form);
  if (own) return own;
  return DEFAULT_LAYOUTS[form] ?? { ...DEFAULT_LAYOUTS.desktop!, form };
}

interface Size {
  width: number;
  height: number;
  target: number;
  slots?: number;
  slotSize?: number;
  lines?: number;
}

/** Höchstzahl der Feed-Zeilen je Form (quer ist wenig Höhe). */
export function feedLinesFor(form: HudForm): number {
  return form === 'phone-landscape' ? 2 : 3;
}

function hotbarSize(form: HudForm, slots: number, text: number): Size {
  const slot = HUD_SLOT_SIZE[form];
  const n = Math.max(1, slots);
  return {
    width: n * slot + (n - 1) * SLOT_GAP + 2 * SLOT_PAD,
    // Platz für den Namen des gewählten Gegenstands über der Leiste.
    height: slot + 2 * SLOT_PAD + Math.round(text * 1.35),
    target: slot,
    slots: n,
    slotSize: slot,
  };
}

function sizeOf(widget: HudWidgetKind, form: HudForm, w: number, m: HudInsets, fontScale: number, options: PlaceOptions, slots: number): Size {
  const phone = form === 'phone-portrait' || form === 'phone-landscape';
  const text = (phone ? 16 : form === 'tv' ? 27 : 18) * fontScale;
  const inner = w - m.left - m.right;
  const button = phone ? 48 : form === 'tv' ? 72 : 56;
  switch (widget) {
    case 'hotbar':
      return hotbarSize(form, slots, text);
    case 'bagButton':
    case 'modeButton':
      // Auf dem Handy nur Symbol mit Vorleser-Namen, sonst Symbol, Wort und Taste.
      return phone ? { width: button, height: button, target: button } : { width: Math.round(button + text * 7.5), height: button, target: button };
    case 'menuButton':
      return { width: button, height: button, target: button };
    case 'goal':
      return { width: Math.min(phone ? 320 : 560, inner - 2 * (button + GAP)), height: Math.round(text * 1.3 * 2 + 12), target: 0 };
    case 'status':
      return { width: Math.min(phone ? 200 : 260, inner), height: Math.round((options.statusBars ?? 1) * (text * 1.3 + 10) + 8), target: 0 };
    case 'feed': {
      // `slots` ist hier die Zeilenzahl: Der Feed gibt wie die Leiste zuerst Zeilen ab, bevor er ausweicht.
      const lines = Math.max(1, slots);
      const line = Math.max(HUD_MIN_TARGET, Math.round(text * 1.6)) + 4;
      return { width: Math.min(phone ? 300 : 380, inner), height: lines * line + 8, target: HUD_MIN_TARGET, lines };
    }
    case 'crosshair':
      return { width: 32, height: 32, target: 0 };
    case 'minimap': {
      const size = phone ? 72 : 160;
      return { width: size, height: size, target: size };
    }
    case 'touchMove': {
      // Stick der Welt (112 px, bis 540 px Breite 98 px) mit 16 px Rand: Reservierung ab dem Sicherheitsrand.
      const size = (w <= 540 ? 98 : 112) + 4;
      return { width: size, height: size, target: size };
    }
    case 'touchActions': {
      // Daumenknöpfe (56 px, Sprung 64 px) und ggf. Blick-Stick: im Hochformat zwei Reihen, quer eine.
      if (form === 'phone-portrait') return { width: Math.max(0, Math.min(270, inner - 116 - GAP)), height: 136, target: 56 };
      return { width: Math.min(300, Math.round(w * 0.4)), height: 124, target: 56 };
    }
    case 'touchLook':
      return { width: 124, height: 124, target: 112 };
    case 'commandCard':
      return { width: 3 * button + 2 * SLOT_GAP, height: 2 * button + SLOT_GAP, target: button };
    case 'selection':
      return { width: Math.min(260, inner), height: Math.round(text * 1.3 * 2 + 16), target: 0 };
  }
}

function overlaps(a: HudRect, b: HudRect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Rechteck aus Anker und Versatz (Anteil der kürzeren Kante) innerhalb des Sicherheitsrands. */
function anchored(place: HudPlacement, size: { width: number; height: number }, w: number, h: number, m: HudInsets, shift: number): HudRect {
  const s = Math.min(w, h);
  const dx = place.dx * s;
  const dy = place.dy * s;
  const a = place.anchor;
  const x = a.endsWith('left') || a === 'left' ? m.left + dx : a.endsWith('right') || a === 'right' ? w - m.right - dx - size.width : (w - size.width) / 2 + dx;
  let y = a.startsWith('top') ? m.top + dy : a.startsWith('bottom') ? h - m.bottom - dy - size.height : (h - size.height) / 2 + dy;
  // Ausweichen: unten nach oben, sonst nach unten.
  y += a.startsWith('bottom') ? -shift : shift;
  return { x: Math.round(x), y: Math.round(y), width: Math.round(size.width), height: Math.round(size.height) };
}

function inside(r: HudRect, w: number, h: number, m: HudInsets): boolean {
  return r.x >= m.left - 0.5 && r.y >= m.top - 0.5 && r.x + r.width <= w - m.right + 0.5 && r.y + r.height <= h - m.bottom + 0.5;
}

function grow(r: HudRect, by: number): HudRect {
  return { x: r.x - by, y: r.y - by, width: r.width + 2 * by, height: r.height + 2 * by };
}

/** Wirksamer Sicherheitsrand: mindestens 12 px, sonst die Aussparung des Geräts. */
export function safeMargins(safe: Partial<HudInsets> = {}): HudInsets {
  return {
    top: Math.max(HUD_SAFE_MIN, safe.top ?? 0),
    right: Math.max(HUD_SAFE_MIN, safe.right ?? 0),
    bottom: Math.max(HUD_SAFE_MIN, safe.bottom ?? 0),
    left: Math.max(HUD_SAFE_MIN, safe.left ?? 0),
  };
}

/**
 * Rechtecke je Baustein für eine Fläche `width` × `height` (px). `fontScale` ist die Schriftgröße des Browsers geteilt
 * durch 16 px; Textbausteine wachsen mit, Ziele bleiben mindestens 44 px. Bausteine ohne freien Platz stehen in `missing`.
 */
export function placeWidgets(layout: HudLayout, width: number, height: number, safe: Partial<HudInsets> = {}, fontScale = 1, options: PlaceOptions = {}): PlaceResult {
  const m = safeMargins(safe);
  const fs = Math.max(0.5, fontScale);
  const wanted = options.widgets ? new Set(options.widgets) : null;
  const order = [...layout.places].filter((place) => !place.hidden && (!wanted || wanted.has(place.widget)));
  // Touch-Reservierungen zuerst; ohne Touch-Steuerung entfallen sie.
  const touch = order.filter((place) => TOUCH_RESERVED.includes(place.widget));
  const rest = order.filter((place) => !TOUCH_RESERVED.includes(place.widget));
  const queue = options.touch ? [...touch, ...rest] : rest;
  const rects: PlacedWidget[] = [];
  const missing: HudWidgetKind[] = [];
  const allSlots = Math.max(1, Math.min(9, options.hotbarSlots ?? 9));
  // Mehrere Einträge desselben Bausteins sind Ausweichplätze in dieser Reihenfolge.
  const groups = new Map<HudWidgetKind, HudPlacement[]>();
  for (const place of queue) groups.set(place.widget, [...(groups.get(place.widget) ?? []), place]);
  for (const [widget, places] of groups) {
    let found: PlacedWidget | null = null;
    for (const place of places) {
      found = placeOne(place, layout.form, width, height, m, fs, options, allSlots, rects);
      if (found) break;
    }
    if (found) rects.push(found);
    else missing.push(widget);
  }
  return { form: layout.form, rects, missing };
}

function placeOne(place: HudPlacement, form: HudForm, width: number, height: number, m: HudInsets, fs: number, options: PlaceOptions, allSlots: number, rects: readonly PlacedWidget[]): PlacedWidget | null {
  {
    const scale = Math.min(1.4, Math.max(0.8, place.scale ?? 1));
    const free = (r: HudRect) => inside(r, width, height, m) && rects.every((o) => !overlaps(grow(r, GAP / 2), grow(o, GAP / 2)));
    let found: PlacedWidget | null = null;
    const minSlots = Math.min(allSlots, HUD_MIN_VISIBLE_SLOTS);
    const maxLines = feedLinesFor(form);
    const tries =
      place.widget === 'hotbar'
        ? Array.from({ length: allSlots - minSlots + 1 }, (_, i) => allSlots - i)
        : place.widget === 'feed'
          ? Array.from({ length: maxLines }, (_, i) => maxLines - i)
          : [allSlots];
    // Erst ohne Ausweichen mit weniger Plätzen versuchen (Leiste), dann ausweichen.
    for (let shift = 0; !found && shift <= height; shift += STEP) {
      for (const slots of tries) {
        const size = sizeOf(place.widget, form, width, m, fs, options, slots);
        const scaled = { width: size.width * (size.target ? Math.max(1, scale) : scale), height: size.height * (size.target ? Math.max(1, scale) : scale) };
        const r = anchored(place, scaled, width, height, m, shift);
        if (size.width <= 0 || size.height <= 0) break;
        if (free(r)) {
          found = { widget: place.widget, ...r, target: size.target > 0, targetSize: Math.round(size.target * Math.max(1, scale)) };
          if (size.slots !== undefined) {
            found.slots = size.slots;
            found.slotSize = size.slotSize!;
          }
          if (size.lines !== undefined) found.lines = size.lines;
          break;
        }
      }
      // Anzeigen in der Mitte (Fadenkreuz) weichen nicht aus.
      if (place.anchor === 'center') break;
    }
    return found;
  }
}

/** Prüfgrößen der Layout-Prüfung (Abschnitt 2.7) je Form mit Sicherheitsrand; Touch nur auf dem Handy. */
export const LAYOUT_PROBES: readonly { form: HudForm; width: number; height: number; safe: Partial<HudInsets>; touch: boolean }[] = [
  { form: 'phone-portrait', width: 390, height: 844, safe: { top: 47, bottom: 34 }, touch: true },
  { form: 'phone-portrait', width: 360, height: 640, safe: {}, touch: true },
  { form: 'phone-landscape', width: 844, height: 390, safe: { left: 47, right: 47, bottom: 21 }, touch: true },
  { form: 'desktop', width: 1280, height: 800, safe: {}, touch: false },
  { form: 'desktop', width: 1920, height: 1080, safe: {}, touch: false },
  { form: 'tv', width: 1920, height: 1080, safe: { top: 60, right: 60, bottom: 60, left: 60 }, touch: false },
];

/**
 * Prüft eine Aufstellung an einer Prüfgröße; liefert die Fehler als Sätze (leer = in Ordnung): keine Überlappung, im
 * Sicherheitsrand, Ziele ab 44 px, jeder gewünschte Baustein hat Platz, die Leiste zeigt mindestens drei Plätze.
 */
export function layoutProblems(result: PlaceResult, width: number, height: number, safe: Partial<HudInsets>, wanted: readonly HudWidgetKind[]): string[] {
  const m = safeMargins(safe);
  const problems: string[] = [];
  const where = `${result.form} ${width}×${height}`;
  for (const r of result.rects) {
    if (!inside(r, width, height, m)) problems.push(`${where}: ${r.widget} ragt aus dem Sicherheitsrand`);
    if (r.target && r.targetSize < HUD_MIN_TARGET) problems.push(`${where}: ${r.widget} hat Ziele unter ${HUD_MIN_TARGET} px (${r.targetSize})`);
    if (r.widget === 'hotbar' && (r.slots ?? 0) < HUD_MIN_VISIBLE_SLOTS) problems.push(`${where}: Leiste zeigt nur ${r.slots} Plätze`);
  }
  for (let i = 0; i < result.rects.length; i += 1) {
    for (let j = i + 1; j < result.rects.length; j += 1) {
      if (overlaps(result.rects[i]!, result.rects[j]!)) problems.push(`${where}: ${result.rects[i]!.widget} überlappt ${result.rects[j]!.widget}`);
    }
  }
  for (const widget of result.missing) if (wanted.includes(widget)) problems.push(`${where}: kein Platz für ${widget}`);
  return problems;
}

/** Aufstellungen sind gültig: bekannte Anker, Versatz 0..0,5 (negativ nur mittig), Maßstab 0,8..1,4. */
export function layoutShapeProblems(layout: HudLayout): string[] {
  const problems: string[] = [];
  for (const place of layout.places) {
    const centred = (axis: 'x' | 'y') => (axis === 'x' ? ['top', 'center', 'bottom'] : ['left', 'center', 'right']).includes(place.anchor);
    for (const [axis, value] of [['x', place.dx], ['y', place.dy]] as const) {
      const min = centred(axis) ? -0.5 : 0;
      if (!Number.isFinite(value) || value < min || value > 0.5) problems.push(`${layout.form}: ${place.widget} Versatz ${axis} = ${value} außerhalb ${min}..0,5`);
    }
    if (place.scale !== undefined && (place.scale < 0.8 || place.scale > 1.4)) problems.push(`${layout.form}: ${place.widget} Maßstab ${place.scale} außerhalb 0,8..1,4`);
  }
  return problems;
}

import type { HudAnchor, HudForm, HudLayout, HudPlacement, HudSpec, HudWidgetKind } from './layout';
import { DEFAULT_HUD_PREFS, hudSizeFactor, type HudPrefs } from './prefs';

/*
 * Lage der Bausteine auf dem Bildschirm (Abschnitt 2.4 und 3, H1 #1804): eine reine Rechnung `placeWidgets` aus Anker,
 * Anteil der kürzeren Kante und Sicherheitsrand, wie `tableLayout` und `knsLayout`. Die Aufstellung ist Vorliebe, die
 * Rechnung garantiert: Bausteine überlappen nie, bleiben im Sicherheitsrand und Ziele sind mindestens 44 px groß.
 * Stößt ein Baustein an einen schon gesetzten, gibt die Leiste zuerst Plätze ab (der Rest wird gewischt) und rückt
 * dann wie jeder andere Baustein von seinem Anker weg; findet er keinen Platz, entfällt er (`missing`).
 * H2 (#1805): Größe klein/mittel/groß und Linkshänder (`HudPrefs`), Fernseher-Aufstellung, Daumenknöpfe als Gruppe
 * (`thumbCluster`) und die Daumenzonen-Regeln (`thumbProblems`: 200 px um die untere Ecke, höchstens drei Knöpfe).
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
  /** Umgebrochene Leiste (`Hotbar.wrap`): Plätze je Reihe. */
  columns?: number;
  /** Sichtbare Zeilen (Feed). */
  lines?: number;
}

export interface PlaceOptions {
  /** Nur diese Bausteine (z. B. `HudSpec.widgets`); fehlt es, alle der Aufstellung. */
  widgets?: readonly HudWidgetKind[];
  /** Plätze der Leiste im aktuellen Modus (Standard 9). */
  hotbarSlots?: number;
  /** Die Leiste darf am Handy hochkant umbrechen (`Hotbar.wrap`). */
  hotbarWrap?: boolean;
  /** Daumenzonen reservieren (Touch-Steuerung sichtbar). */
  touch?: boolean;
  /** Zeilen in den Statusleisten (Standard 1). */
  statusBars?: number;
  /** Höhe der Zeile unter der Minikarte (`HudSpec.minimapCaption`). Auf dem Handy hoch steht sie ohne eigenen Platz darunter. */
  minimapCaption?: number;
  /** Größe und Linkshänder (Standard: mittel, rechts). */
  prefs?: HudPrefs;
  /** Daumenknöpfe in der Gruppe rechts unten (1–3, Standard 3). */
  touchButtons?: number;
  /** Blick-Stick sichtbar (nur mit `touch`; Standard: wenn die Aufstellung ihn führt). */
  lookStick?: boolean;
  /** Befehlskarte (H4): Befehle der vollsten Seite (1–9, Standard 6) und Seitenzahl (ab 2 eine Kopfzeile mit Blättern). */
  commandSlots?: number;
  commandPages?: number;
}

/** Maße der Befehlskarte aus Knopfgröße, Befehlen der vollsten Seite und Seitenzahl. */
export function commandCardSize(button: number, slots = 6, pages = 1): { width: number; height: number; rows: number } {
  const rows = Math.max(1, Math.ceil(Math.min(9, Math.max(1, slots)) / 3));
  const head = pages > 1 ? HUD_MIN_TARGET + SLOT_GAP : 0;
  return { width: 3 * button + 2 * SLOT_GAP, height: rows * button + (rows - 1) * SLOT_GAP + head, rows };
}

/** Knopfgröße der Befehlskarte je Form (wie Beutel- und Modusknopf). */
export function commandButtonSize(form: HudForm): number {
  return form === 'phone-portrait' || form === 'phone-landscape' ? 48 : form === 'tv' ? 72 : 56;
}

export interface PlaceResult {
  form: HudForm;
  /** Linkshänder: Aufstellung gespiegelt (die Daumenknöpfe liegen links unten). */
  mirrored: boolean;
  /** Faktor der Größe (klein 0,85, mittel 1, groß 1,2). */
  factor: number;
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
/** Rand rundum am Fernseher (5 u bei 1920 px, Abschnitt 3.4). */
export const HUD_TV_SAFE = 60;
/** Daumenzone: Viertelkreis mit diesem Halbmesser um jede untere Ecke (Abschnitt 3.1). */
export const THUMB_RADIUS = 200;
/** Höchstens so viele Aktionsknöpfe in einer Daumenzone (Leitplanke 1). */
export const THUMB_MAX_BUTTONS = 3;
/** Abstand zwischen zwei Bausteinen. */
const GAP = 8;
const SLOT_GAP = 6;
const SLOT_PAD = 4;
/** Schrittweite beim Ausweichen. */
const STEP = 4;

/** Bausteine, die nur Platz für die Touch-Steuerung der Welt (`WorldTouchControls`) freihalten. */
export const TOUCH_RESERVED: readonly HudWidgetKind[] = ['touchMove', 'touchLook', 'touchActions'];

/**
 * Überlagerungen (G3 #1968): Die Ergebniskarte erscheint nur am Ende eines Laufs und darf dann die übrigen Zonen
 * zudecken (Leisten, Band, Karte, Blick-Stick), nie aber Bewegen-Stick und Daumenknöpfe. Sie weicht nicht aus und wird auf die Bühne gekürzt.
 */
export const OVERLAY_WIDGETS: readonly HudWidgetKind[] = ['result'];
/** Davon darf eine Überlagerung nur den Blick-Stick zudecken (er ist bei einer Karte am Ende eines Laufs nicht nötig). */
const OVERLAY_KEEPS_FREE: readonly HudWidgetKind[] = ['touchMove', 'touchActions'];

/** Ein Daumenknopf: Mittelpunkt von der unteren Ecke der Gruppe aus (nach innen gemessen) und Halbmesser, in px. */
export interface ThumbButton {
  cx: number;
  cy: number;
  r: number;
}

/**
 * Lage der Daumenknöpfe (`TouchCluster`): der erste (die Haupthandlung, 84 px) sitzt in der Ecke, der zweite (62 px)
 * daneben zur Bildmitte hin, der dritte darüber. Die Größen sind für Kinderfinger gewählt (etwa 14 und 10 mm). Alle liegen bei jeder Größe innerhalb von 200 px um die Ecke.
 */
export function thumbCluster(count: number, factor = 1): { width: number; height: number; buttons: ThumbButton[] } {
  const n = Math.max(1, Math.min(THUMB_MAX_BUTTONS, Math.round(count)));
  const pad = 6;
  const r0 = Math.max(HUD_MIN_TARGET / 2, Math.min(44, Math.round(42 * factor)));
  const r1 = Math.max(HUD_MIN_TARGET / 2, Math.min(32, Math.round(31 * factor)));
  const c0 = pad + r0;
  const d = r0 + r1 + 8;
  const buttons: ThumbButton[] = [{ cx: c0, cy: c0, r: r0 }];
  if (n >= 2) buttons.push({ cx: c0 + d, cy: c0, r: r1 });
  if (n >= 3) buttons.push({ cx: c0, cy: c0 + d, r: r1 });
  return { width: n >= 2 ? c0 + d + r1 + pad : 2 * c0, height: n >= 3 ? c0 + d + r1 + pad : 2 * c0, buttons };
}

/** Kantenlänge eines Sticks (Bestand `WorldTouchControls`: 112 px, bis 540 px Breite 98 px) mit Faktor. */
export function stickSize(width: number, factor = 1): number {
  return Math.round((width <= 540 ? 98 : 112) * factor);
}

const MIRROR: Readonly<Record<HudAnchor, HudAnchor>> = {
  'top-left': 'top-right',
  top: 'top',
  'top-right': 'top-left',
  left: 'right',
  center: 'center',
  right: 'left',
  'bottom-left': 'bottom-right',
  bottom: 'bottom',
  'bottom-right': 'bottom-left',
};

/** Linkshänder: links und rechts tauschen (Daumenzonen gespiegelt, Abschnitt 1 Leitplanke 6); mittige Versätze kehren sich um. */
export function mirrorLayout(layout: HudLayout): HudLayout {
  return {
    form: layout.form,
    places: layout.places.map((place) => {
      const centred = place.anchor === 'top' || place.anchor === 'center' || place.anchor === 'bottom';
      return { ...place, anchor: MIRROR[place.anchor], dx: centred && place.dx !== 0 ? -place.dx : place.dx };
    }),
  };
}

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
  // Fernseher: großer Bildschirm ohne feinen Zeiger (Controller, Fernbedienung, große Tafel).
  if (xr) return 'xr';
  if (width >= 1600 && pointer !== 'fine') return 'tv';
  if (height > width && width < 1000) return 'phone-portrait';
  if (width < 1000 || height < 560) return 'phone-landscape';
  return 'desktop';
}

const p = (widget: HudWidgetKind, anchor: HudPlacement['anchor'], dx = 0, dy = 0, hidden = false): HudPlacement => (hidden ? { widget, anchor, dx, dy, hidden } : { widget, anchor, dx, dy });

/**
 * Grundaufstellungen je Form (H1: Desktop und Handy, H2: Fernseher, Blick-Stick und Daumenzonen). Reihenfolge = Vorrang
 * beim Ausweichen. Auf dem Handy liegen links der Bewegen-Stick, rechts die Daumenknöpfe in der Ecke; quer liegt der
 * Blick-Stick daneben zur Mitte hin, hoch wird gewischt. Beutel, Modus und Reaktionen liegen außerhalb der Daumenzonen
 * (höchstens drei Knöpfe darin).
 * Linkshänder spiegeln die Aufstellung (`mirrorLayout`).
 */
export const DEFAULT_LAYOUTS: Readonly<Partial<Record<HudForm, HudLayout>>> = {
  desktop: {
    form: 'desktop',
    places: [
      p('touchMove', 'bottom-left'),
      p('touchActions', 'bottom-right'),
      p('touchLook', 'bottom-right', 0.3),
      p('crosshair', 'center'),
      p('menuButton', 'top-left'),
      p('world', 'top-left', 0, 0.1),
      p('people', 'top-right'),
      p('goal', 'top'),
      p('run', 'top'),
      p('result', 'center'),
      p('minimap', 'top-right'),
      p('status', 'top-left', 0, 0.08),
      p('hotbar', 'bottom'),
      p('keyLegend', 'bottom-left'),
      p('modeButton', 'bottom-right'),
      p('bagButton', 'bottom-right', 0, 0.08),
      p('radialButton', 'left'),
      p('commandCard', 'bottom-right', 0, 0.18),
      p('selection', 'bottom-left', 0, 0.1),
      p('feed', 'bottom-left', 0, 0.12),
      // Infokarte (G4 #1969) zuletzt: unter Leuteband und Karte am rechten Rand, nimmt nur, was übrig bleibt.
      p('info', 'top-right', 0, 0.3),
      p('info', 'right'),
    ],
  },
  tv: {
    form: 'tv',
    places: [
      p('touchMove', 'bottom-left'),
      p('touchActions', 'bottom-right'),
      p('touchLook', 'bottom-right', 0.3),
      p('crosshair', 'center'),
      p('menuButton', 'top-left'),
      p('world', 'top-left', 0, 0.1),
      p('people', 'top-right'),
      p('goal', 'top'),
      p('run', 'top'),
      p('result', 'center'),
      p('minimap', 'top-right'),
      p('status', 'top-left', 0, 0.08),
      p('hotbar', 'bottom'),
      p('keyLegend', 'bottom-left'),
      p('modeButton', 'bottom-right'),
      p('bagButton', 'bottom-right', 0, 0.08),
      p('radialButton', 'left'),
      p('commandCard', 'bottom-right', 0, 0.2),
      p('selection', 'bottom-left', 0, 0.12),
      p('feed', 'bottom-left', 0, 0.14),
      p('info', 'top-right', 0, 0.3),
      p('info', 'right'),
    ],
  },
  'phone-portrait': {
    form: 'phone-portrait',
    places: [
      p('touchMove', 'bottom-left'),
      p('touchActions', 'bottom-right'),
      // Hochformat: kein Blick-Stick, Umsehen durch Wischen auf der freien Fläche (Abschnitt 3.1).
      p('touchLook', 'bottom-left', 0.282, 0, true),
      p('crosshair', 'center'),
      p('menuButton', 'top-left'),
      p('world', 'top-left', 0, 0.1),
      p('people', 'top-right'),
      p('minimap', 'top-right'),
      p('goal', 'top'),
      p('run', 'top'),
      p('result', 'center'),
      p('hotbar', 'bottom-left'),
      // Knöpfe als Säule am rechten Rand, weit über der Daumengruppe (nicht neben dem Fadenkreuz).
      p('bagButton', 'right'),
      p('bagButton', 'right', 0, -0.2),
      p('modeButton', 'right', 0, -0.15),
      p('modeButton', 'right', 0.2, -0.2),
      p('radialButton', 'right', 0, -0.32),
      p('radialButton', 'right', 0.2),
      p('radialButton', 'top-right', 0, 0.22),
      p('keyLegend', 'bottom', 0, 0, true),
      // Befehlskarte links über dem Bewegen-Stick (rechts liegen schon drei Daumenknöpfe), die Auswahl darüber (H5 #1808);
      // beide vor Statusleisten und Ereignisband, damit bei großer Schrift das Band Zeilen abgibt.
      p('commandCard', 'bottom-left', 0, 0.3),
      p('selection', 'bottom-left', 0, 0.3),
      p('status', 'top-left', 0, 0.15),
      p('feed', 'top-left', 0, 0.16),
      p('info', 'top-right', 0, 0.3),
      p('info', 'left', 0, 0.1),
    ],
  },
  'phone-landscape': {
    form: 'phone-landscape',
    places: [
      p('touchMove', 'bottom-left'),
      p('touchActions', 'bottom-right'),
      p('touchLook', 'bottom-right', 0.46),
      // Niedrige Bühne (Kopfzeilen über der Welt): weiter links, damit der Stick unten neben der Daumengruppe bleibt.
      p('touchLook', 'bottom', 0.5),
      p('crosshair', 'center'),
      p('menuButton', 'top-left'),
      // Ortsanzeige (G2 #1967) direkt unter dem Menüknopf.
      p('world', 'top-left', 0, 0.16),
      p('goal', 'top'),
      p('run', 'top'),
      p('result', 'center'),
      // Auswahl (H5 #1808) vor Statusleisten und Band: bei wenig Höhe gibt das Band Zeilen ab oder weicht nach rechts aus.
      p('selection', 'top-left', 0, 0.2),
      p('selection', 'bottom', 0.1, 0.3),
      p('selection', 'top', 0, 0.12),
      p('status', 'top-left', 0.15),
      p('status', 'top-left', 0, 0.2),
      p('hotbar', 'bottom-left', 0.5),
      // Reaktionen, Modus und Beutel als Reihe oben rechts: außerhalb der Daumenzone auch bei niedriger Bühne.
      p('radialButton', 'top-right'),
      p('modeButton', 'top-right', 0.2),
      p('bagButton', 'top-right', 0.4),
      p('bagButton', 'right', 0, -0.15),
      p('keyLegend', 'bottom', 0, 0, true),
      p('feed', 'top-left', 0, 0.16),
      // Ausweichplätze, wenn links oben kein Platz bleibt (große Schrift).
      p('feed', 'top-right', 0, 0.16),
      p('feed', 'top', 0, 0.16),
      p('feed', 'top', -0.4, 0.3),
      // Befehlskarte unten in der Mitte zwischen den Sticks (außerhalb beider Daumenzonen, H5 #1808).
      p('commandCard', 'bottom'),
      p('commandCard', 'right', 0, -0.3),
      // Minikarte neben der Knopfreihe oben rechts (Reaktionen, Modus, Beutel), damit die Reihe nicht nach unten rückt.
      p('minimap', 'top', 0.3),
      p('minimap', 'top', 0, 0.3),
      p('minimap', 'left'),
      p('minimap', 'top-right'),
      // Leuteband oben rechts unter der Knopfreihe: es zählt nicht zur Daumenzone, die Knopfreihe schon (G1 #1966).
      // Bei großen Knöpfen und niedriger Bühne weicht es nach oben in die Mitte bzw. nach links aus.
      p('people', 'top-right'),
      p('people', 'top', 0.25),
      p('people', 'top', -0.25, 0.15),
      p('people', 'left', 0, -0.1),
      p('info', 'left', 0, 0.1),
    ],
  },
};

/**
 * Handy quer für die Erkundungswelten: die Minikarte am linken Rand unter dem Menüknopf statt neben dem Fadenkreuz, ist dort
 * kein Platz (Ortsanzeige), rechts neben der Ortsanzeige. Sie kommt vor dem Ereignisband; die übrigen Plätze bleiben Ausweichplätze.
 */
export function minimapAtEdge(places: readonly HudPlacement[]): HudPlacement[] {
  const edge = [p('minimap', 'top-left', 0, 0.16), p('minimap', 'top', -0.4, 0.16)];
  const at = places.findIndex((place) => place.widget === 'feed');
  return at < 0 ? [...places, ...edge] : [...places.slice(0, at), ...edge, ...places.slice(at)];
}

/** Wirksame Aufstellung einer Form: eigene der Welt, sonst die Grundaufstellung. */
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

/** Breite der Zeichen „LB“/„RB“ an den Enden der Leiste am Fernseher (Abschnitt 3.4). */
function shoulderWidth(form: HudForm, slot: number): number {
  return form === 'tv' ? Math.round(slot * 0.6) + SLOT_GAP : 0;
}

function hotbarSize(form: HudForm, slots: number, text: number): Size {
  const slot = HUD_SLOT_SIZE[form];
  const n = Math.max(1, slots);
  return {
    width: n * slot + (n - 1) * SLOT_GAP + 2 * SLOT_PAD + 2 * shoulderWidth(form, slot),
    // Platz für den Namen des gewählten Gegenstands über der Leiste.
    height: slot + 2 * SLOT_PAD + Math.round(text * 1.35),
    target: slot,
    slots: n,
    slotSize: slot,
  };
}

/** So weit (Anteil der Höhe) rückt eine umgebrochene Leiste höchstens nach oben, um den Daumenknöpfen auszuweichen. */
const WRAP_REACH = 0.4;

/** Alle Plätze, bei Bedarf in mehreren Reihen und so weit oben wie nötig; `null`, wenn nirgends Platz ist. */
function placeWrapped(place: HudPlacement, form: HudForm, width: number, height: number, m: HudInsets, fs: number, slots: number, free: (r: HudRect) => boolean): PlacedWidget | null {
  const slot = HUD_SLOT_SIZE[form];
  const perRow = Math.max(1, Math.floor((width - m.left - m.right - 2 * SLOT_PAD + SLOT_GAP) / (slot + SLOT_GAP)));
  // Volle Reihen: beim Graben stehen so die sechs Stoffe oben und die Werkzeuge darunter.
  const rows = Math.ceil(slots / perRow);
  const columns = Math.min(perRow, slots);
  const row = hotbarSize(form, columns, 16 * fs);
  const size = { width: row.width, height: row.height + (rows - 1) * (slot + SLOT_GAP) };
  const scale = Math.min(1.4, Math.max(1, place.scale ?? 1));
  for (let shift = 0; shift <= height * WRAP_REACH; shift += STEP) {
    const r = anchored(place, { width: size.width * scale, height: size.height * scale }, width, height, m, shift);
    if (free(r)) return { widget: 'hotbar', ...r, target: true, targetSize: Math.round(slot * scale), slots, slotSize: slot, columns };
  }
  return null;
}

function sizeOf(widget: HudWidgetKind, form: HudForm, w: number, m: HudInsets, fontScale: number, options: PlaceOptions, slots: number): Size {
  const phone = form === 'phone-portrait' || form === 'phone-landscape';
  const f = hudSizeFactor(options.prefs?.size);
  const text = (phone ? 16 : form === 'tv' ? 27 : 18) * fontScale;
  const inner = w - m.left - m.right;
  // Die Größe (klein, mittel, groß) wirkt auf die Touch-Steuerung: Sticks und Daumenknöpfe.
  const button = phone ? 48 : form === 'tv' ? 72 : 56;
  switch (widget) {
    case 'hotbar':
      return hotbarSize(form, slots, text);
    case 'bagButton':
    case 'modeButton':
    case 'radialButton':
      // Auf dem Handy nur Symbol mit Vorleser-Namen, sonst Symbol, Wort und Taste.
      return phone ? { width: button, height: button, target: button } : { width: Math.round(button + text * 7.5), height: button, target: button };
    case 'menuButton':
      // Weltmenü-Knopf und Zurück nebeneinander (G1 #1966): am Handy nur Symbole, sonst Symbol und Wort.
      return { width: phone ? 2 * button + SLOT_GAP : Math.round(2 * (button + text * 3) + SLOT_GAP), height: button, target: button };
    case 'people': {
      // Leuteband oben rechts (G1 #1966): Gesichter der Party und der Mitspieler, antippen klappt die Liste auf.
      const width = form === 'phone-portrait' ? 148 : form === 'phone-landscape' ? 124 : form === 'tv' ? 420 : 300;
      return { width: Math.min(width, inner), height: button, target: HUD_MIN_TARGET };
    }
    case 'world': {
      // Ortsanzeige (G2 #1967): Symbol, Ortsname und Zeile mit Tageszeit, Wetter und Hinweis; optional ein Knopf „Zurück an meinen Platz“.
      const width = phone ? 196 : form === 'tv' ? 380 : 260;
      return { width: Math.min(width, inner), height: button, target: HUD_MIN_TARGET };
    }
    case 'info': {
      // Infokarte (G4 #1969): Kopf mit Art, bis zu drei Zeilen Angaben bzw. Sperrgründe, ein Sperrgrund darf umbrechen; quer eine Zeile weniger.
      const lines = form === 'phone-landscape' ? 4 : 5;
      return { width: Math.min(phone ? 232 : form === 'tv' ? 400 : 280, inner), height: Math.round(text * 1.3 * lines + 14), target: 0 };
    }
    case 'run':
      // Laufleiste (G3 #1968): Zeit mit Zwischenzielen und Sternen; auf dem Handy eine Zeile, sonst darunter Name und Bestzeit; unten ein Balken.
      return { width: Math.min(phone ? 320 : form === 'tv' ? 640 : 520, inner - 2 * (button + GAP)), height: phone ? Math.round(text * 1.2) + 12 : Math.round(text * 1.3 * 2 + 18), target: 0 };
    case 'result': {
      // Ergebniskarte (G3 #1968): Titel, Werte in zwei Spalten, Hinweis und eine Knopfreihe; quer niedriger durch weniger Zeilen.
      // Die Karte selbst ist nur so hoch wie ihr Inhalt; die Zone lässt Platz für umbrochene Werte und Knopftexte.
      const rows = phone ? 6 : 10;
      return { width: Math.min(phone ? 340 : form === 'tv' ? 640 : 480, inner), height: Math.round(text * 1.3 * rows + HUD_MIN_TARGET + 24), target: HUD_MIN_TARGET };
    }
    case 'keyLegend': {
      // Tastenleiste: höchstens fünf Einträge in zwei Zeilen links unten (nur Anzeige).
      const line = Math.round(text * 1.45) + 6;
      return { width: Math.min(form === 'tv' ? 420 : 380, Math.round(inner * 0.32)), height: 2 * line + 8, target: 0 };
    }
    case 'goal':
      // Quer schmaler: so passt das Ziel in die Kopfreihe neben Ortsanzeige und Knopfreihe, statt zur Mitte zu rücken.
      return { width: Math.min(form === 'phone-landscape' ? 240 : phone ? 320 : 560, inner - 2 * (button + GAP)), height: Math.round(text * 1.3 * 2 + 12), target: 0 };
    case 'status':
      // Quer etwas schmaler, damit die Leisten auf niedriger Bühne zwischen Bewegen-Stick und Befehlskarte passen (G1 #1966).
      return { width: Math.min(form === 'phone-landscape' ? 176 : phone ? 200 : 260, inner), height: Math.round((options.statusBars ?? 1) * (text * 1.3 + 10) + 8), target: 0 };
    case 'feed': {
      // `slots` ist hier die Zeilenzahl: Der Feed gibt wie die Leiste zuerst Zeilen ab, bevor er ausweicht.
      const lines = Math.max(1, slots);
      const line = Math.max(HUD_MIN_TARGET, Math.round(text * 1.6)) + 4;
      // Im Hochformat bleibt rechts Platz für die Knopfsäule (Beutel, Modus, Reaktionen).
      // Quer neben der Zielanzeige (links von ihr) bleiben etwa 240 px.
      const width = form === 'phone-portrait' ? Math.min(300, inner - (button + GAP)) : form === 'phone-landscape' ? Math.min(240, inner) : Math.min(380, inner);
      return { width, height: lines * line + 8, target: HUD_MIN_TARGET, lines };
    }
    case 'crosshair':
      return { width: 32, height: 32, target: 0 };
    case 'minimap': {
      const size = phone ? 72 : 160;
      // Quer steht die Minikarte am Rand: die Zeile darunter bekommt Platz, damit nichts darüber liegt.
      return { width: size, height: size + (form === 'phone-portrait' ? 0 : (options.minimapCaption ?? 0)), target: size };
    }
    case 'touchMove':
    case 'touchLook': {
      // Stick der Welt mit 4 px Rand: Reservierung ab dem Sicherheitsrand.
      const size = stickSize(w, f) + 4;
      return { width: size, height: size, target: size };
    }
    case 'touchActions': {
      // Daumenknöpfe als Gruppe in der Ecke (`thumbCluster`).
      const cluster = thumbCluster(options.touchButtons ?? THUMB_MAX_BUTTONS, f);
      return { width: cluster.width, height: cluster.height, target: Math.min(...cluster.buttons.map((b) => 2 * b.r)) };
    }
    case 'commandCard': {
      const card = commandCardSize(button, options.commandSlots, options.commandPages);
      return { width: card.width, height: card.height, target: button };
    }
    case 'selection':
      // H5 (#1808): eine Zeile mit den Namen der Auswahl, darunter die Knöpfe der Kontrollgruppen (fünf zu je 44 px).
      return { width: Math.min(260, inner), height: Math.round(text * 1.3) + HUD_MIN_TARGET + 22, target: HUD_MIN_TARGET };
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
 * Am Fernseher gilt rundum mindestens der Rand `HUD_TV_SAFE`.
 */
export function placeWidgets(layout: HudLayout, width: number, height: number, safe: Partial<HudInsets> = {}, fontScale = 1, options: PlaceOptions = {}): PlaceResult {
  const result = placeAll(layout, width, height, safe, fontScale, options);
  if (result.missing.length === 0 || !result.rects.some((r) => r.widget === 'hotbar' && r.columns)) return result;
  // Die umgebrochene Leiste darf nichts anderes verdrängen: Dann lieber eine Reihe zum Wischen.
  const single = placeAll(layout, width, height, safe, fontScale, { ...options, hotbarWrap: false });
  return single.missing.length < result.missing.length ? single : result;
}

function placeAll(layout: HudLayout, width: number, height: number, safe: Partial<HudInsets> = {}, fontScale = 1, options: PlaceOptions = {}): PlaceResult {
  const prefs = options.prefs ?? DEFAULT_HUD_PREFS;
  const tv = layout.form === 'tv';
  const m = safeMargins(tv ? { top: Math.max(HUD_TV_SAFE, safe.top ?? 0), right: Math.max(HUD_TV_SAFE, safe.right ?? 0), bottom: Math.max(HUD_TV_SAFE, safe.bottom ?? 0), left: Math.max(HUD_TV_SAFE, safe.left ?? 0) } : safe);
  const fs = Math.max(0.5, fontScale);
  const lay = prefs.leftHanded ? mirrorLayout(layout) : layout;
  const wanted = options.widgets ? new Set(options.widgets) : null;
  const lookShown = options.lookStick ?? true;
  const order = [...lay.places].filter((place) => !place.hidden && (!wanted || wanted.has(place.widget)) && (place.widget !== 'touchLook' || lookShown));
  // Touch-Reservierungen zuerst (dazu das Fadenkreuz, das nie ausweicht); ohne Touch-Steuerung entfallen sie.
  const first = (place: HudPlacement) => TOUCH_RESERVED.includes(place.widget) || place.widget === 'crosshair';
  const touch = order.filter(first).sort((a, b) => Number(b.widget === 'crosshair') - Number(a.widget === 'crosshair'));
  const rest = order.filter((place) => !first(place));
  const queue = options.touch ? [...touch, ...rest] : [...touch.filter((place) => place.widget === 'crosshair'), ...rest];
  const rects: PlacedWidget[] = [];
  const missing: HudWidgetKind[] = [];
  const allSlots = Math.max(1, Math.min(9, options.hotbarSlots ?? 9));
  // Mehrere Einträge desselben Bausteins sind Ausweichplätze in dieser Reihenfolge.
  const groups = new Map<HudWidgetKind, HudPlacement[]>();
  for (const place of queue) groups.set(place.widget, [...(groups.get(place.widget) ?? []), place]);
  const placeOptions = { ...options, prefs };
  for (const [widget, places] of groups) {
    let found: PlacedWidget | null = null;
    for (const place of places) {
      found = placeOne(place, layout.form, width, height, m, fs, placeOptions, allSlots, rects);
      if (found) break;
    }
    if (found) rects.push(found);
    else missing.push(widget);
  }
  return { form: layout.form, mirrored: prefs.leftHanded, factor: hudSizeFactor(prefs.size), rects, missing };
}

function placeOne(place: HudPlacement, form: HudForm, width: number, height: number, m: HudInsets, fs: number, options: PlaceOptions, allSlots: number, rects: readonly PlacedWidget[]): PlacedWidget | null {
  const scale = Math.min(1.4, Math.max(0.8, place.scale ?? 1));
  const overlay = OVERLAY_WIDGETS.includes(place.widget);
  const free = (r: HudRect) => inside(r, width, height, m) && rects.every((o) => (overlay && !OVERLAY_KEEPS_FREE.includes(o.widget)) || OVERLAY_WIDGETS.includes(o.widget) || !overlaps(grow(r, GAP / 2), grow(o, GAP / 2)));
  let found: PlacedWidget | null = null;
  const minSlots = Math.min(allSlots, HUD_MIN_VISIBLE_SLOTS);
  const maxLines = feedLinesFor(form);
  const tries =
    place.widget === 'hotbar'
      ? Array.from({ length: allSlots - minSlots + 1 }, (_, i) => allSlots - i)
      : place.widget === 'feed'
        ? Array.from({ length: maxLines }, (_, i) => maxLines - i)
        : [allSlots];
  if (place.widget === 'hotbar' && options.hotbarWrap && form === 'phone-portrait') {
    const wrapped = placeWrapped(place, form, width, height, m, fs, allSlots, free);
    if (wrapped) return wrapped;
  }
  // Erst ohne Ausweichen mit weniger Plätzen versuchen (Leiste), dann ausweichen.
  for (let shift = 0; !found && shift <= height; shift += STEP) {
    for (const slots of tries) {
      const size = sizeOf(place.widget, form, width, m, fs, options, slots);
      if (overlay) size.height = Math.min(size.height, height - m.top - m.bottom);
      const scaled = { width: size.width * (size.target ? Math.max(1, scale) : scale), height: size.height * (size.target ? Math.max(1, scale) : scale) };
      // Die Ergebniskarte weicht den Sticks nach oben aus.
      const r = anchored(place, scaled, width, height, m, overlay && place.anchor === 'center' ? -shift : shift);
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
    // Anzeigen in der Mitte (Fadenkreuz) weichen nicht aus, Sticks auch nicht (ein Stick oben ist keiner für den Daumen):
    // passt ein Stick nicht, gilt sein nächster Ausweichplatz, sonst entfällt er (Umsehen durch Wischen).
    if ((place.anchor === 'center' && !overlay) || place.widget === 'touchLook' || place.widget === 'touchMove') break;
  }
  return found;
}

/** Prüfgrößen der Layout-Prüfung (Abschnitt 2.7) je Form mit Sicherheitsrand; Touch nur auf dem Handy. */
export const LAYOUT_PROBES: readonly { form: HudForm; width: number; height: number; safe: Partial<HudInsets>; touch: boolean; fonts?: readonly number[] }[] = [
  { form: 'phone-portrait', width: 390, height: 844, safe: { top: 47, bottom: 34 }, touch: true },
  { form: 'phone-portrait', width: 360, height: 640, safe: {}, touch: true },
  { form: 'phone-landscape', width: 844, height: 390, safe: { left: 47, right: 47, bottom: 21 }, touch: true },
  // In der Web-App bleiben unter den Kopfzeilen im Querformat nur etwa 300 px (H2 #1805); bei 200 % Schrift reicht das
  // nicht für Ziel, Band und Leiste zugleich (dann hilft Vollbild), geprüft wird bis 150 %.
  { form: 'phone-landscape', width: 844, height: 300, safe: {}, touch: true, fonts: [1, 1.5] },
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
      const [a, b] = [result.rects[i]!, result.rects[j]!];
      // Überlagerungen (Ergebniskarte) decken Zonen zu, nur Sticks und Daumenknöpfe bleiben frei.
      if ((OVERLAY_WIDGETS.includes(a.widget) && !OVERLAY_KEEPS_FREE.includes(b.widget)) || (OVERLAY_WIDGETS.includes(b.widget) && !OVERLAY_KEEPS_FREE.includes(a.widget))) continue;
      if (overlaps(a, b)) problems.push(`${where}: ${result.rects[i]!.widget} überlappt ${result.rects[j]!.widget}`);
    }
  }
  for (const widget of result.missing) if (wanted.includes(widget)) problems.push(`${where}: kein Platz für ${widget}`);
  return problems;
}

/** Aktionsknöpfe, die in der Daumenzone mitzählen (Sticks und die Leiste zählen nicht: sie wählen, sie lösen nichts aus). */
const THUMB_COUNTED: readonly HudWidgetKind[] = ['bagButton', 'modeButton', 'menuButton', 'radialButton', 'commandCard'];

function distanceToRect(px: number, py: number, r: HudRect): number {
  const dx = Math.max(r.x - px, 0, px - (r.x + r.width));
  const dy = Math.max(r.y - py, 0, py - (r.y + r.height));
  return Math.hypot(dx, dy);
}

/**
 * Daumenzonen-Regeln (H2 #1805, Abschnitt 3.1, Leitplanke 1) für eine Aufstellung mit Touch-Steuerung: Jeder Daumenknopf
 * und der Bewegen-Stick liegen ganz im Viertelkreis von 200 px um ihre untere Ecke des Sicherheitsrands; in jeder
 * Daumenzone liegen höchstens drei Aktionsknöpfe (Daumenknöpfe plus Knöpfe wie Beutel oder Modus, die hineinragen).
 */
export function thumbProblems(result: PlaceResult, width: number, height: number, safe: Partial<HudInsets>, touchButtons = THUMB_MAX_BUTTONS): string[] {
  const m = result.form === 'tv' ? safeMargins({ top: HUD_TV_SAFE, right: HUD_TV_SAFE, bottom: HUD_TV_SAFE, left: HUD_TV_SAFE, ...safe }) : safeMargins(safe);
  const where = `${result.form} ${width}×${height}${result.mirrored ? ' links' : ''} ×${result.factor}`;
  const problems: string[] = [];
  const bottom = height - m.bottom;
  const corners = { left: { x: m.left, y: bottom }, right: { x: width - m.right, y: bottom } };
  const counts = { left: 0, right: 0 };
  const cluster = result.rects.find((r) => r.widget === 'touchActions');
  if (cluster) {
    const side = result.mirrored ? 'left' : 'right';
    const c = corners[side];
    const geo = thumbCluster(touchButtons, result.factor);
    for (const b of geo.buttons) {
      // Mittelpunkt in Bildschirmkoordinaten: von der unteren Ecke der Gruppe nach innen.
      const x = side === 'right' ? cluster.x + cluster.width - b.cx : cluster.x + b.cx;
      const y = cluster.y + cluster.height - b.cy;
      const reach = Math.hypot(x - c.x, y - c.y) + b.r;
      if (reach > THUMB_RADIUS + 0.5) problems.push(`${where}: Daumenknopf liegt ${Math.round(reach)} px von der Ecke (höchstens ${THUMB_RADIUS})`);
    }
    counts[side] += geo.buttons.length;
  }
  const move = result.rects.find((r) => r.widget === 'touchMove');
  if (move) {
    const c = corners[result.mirrored ? 'right' : 'left'];
    const r = Math.min(move.width, move.height) / 2;
    const reach = Math.hypot(move.x + move.width / 2 - c.x, move.y + move.height / 2 - c.y) + r;
    if (reach > THUMB_RADIUS + 0.5) problems.push(`${where}: Bewegen-Stick liegt ${Math.round(reach)} px von der Ecke`);
  }
  for (const r of result.rects) {
    if (!THUMB_COUNTED.includes(r.widget)) continue;
    for (const side of ['left', 'right'] as const) if (distanceToRect(corners[side].x, corners[side].y, r) < THUMB_RADIUS) counts[side] += 1;
  }
  for (const side of ['left', 'right'] as const) {
    if (counts[side] > THUMB_MAX_BUTTONS) problems.push(`${where}: ${counts[side]} Knöpfe in der Daumenzone ${side === 'left' ? 'links' : 'rechts'} (höchstens ${THUMB_MAX_BUTTONS})`);
  }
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

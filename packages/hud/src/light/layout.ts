import type { ActionDef, Hotbar, HudMode, InputBinding } from './actions';
import type { ContainerDef } from './containers';
import type { DeckSpec } from './deck';
import type { ActionId, ContainerId, ItemDef } from './items';
import type { RecipeDef } from './recipes';
import type { SelectionDef } from './select';
import type { WorldMenuSpec } from './worldMenu';

/*
 * Spezifikation und Layout (Abschnitt 2.4). Eine Welt beschreibt ihr HUD als `HudSpec` in `src/hud.ts`; sie baut es nicht selbst.
 * `placeWidgets`, `hudForm` und `DEFAULT_LAYOUTS` stehen in `place.ts` (H1, Fernseher H2); `DEFAULT_PANELS` in `panels.ts` (H3).
 * H2 (#1805) ergänzt `radialButton` (Knopf für das Radialmenü, z. B. Reaktionen) und `keyLegend` (Tastenleiste).
 * G1 (#1966): `menuButton` ist der Weltmenü-Knopf mit Zurück (`WorldMenu`), `people` das Leuteband oben rechts (`PeopleBand`).
 * G3 (#1968): `run` ist die Laufleiste (`RunTrack`) oben in der Mitte, `result` die Ergebniskarte (`ResultCard`) in der Mitte.
 * G4 (#1969): `info` ist die Infokarte (`InfoCard`) zu dem, was man anschaut (Bauwerk, Bewohner, Ort).
 * G2 (#1967): `world` ist die Ortsanzeige (`WorldChip`: Ortsname, Tageszeit, Wetter) oben links unter dem Menüknopf.
 */

export type HudForm = 'phone-portrait' | 'phone-landscape' | 'desktop' | 'tv' | 'xr';
export type HudAnchor = 'top-left' | 'top' | 'top-right' | 'left' | 'center' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right';
export type HudWidgetKind =
  | 'hotbar'
  | 'status'
  | 'feed'
  | 'minimap'
  | 'selection'
  | 'commandCard'
  | 'crosshair'
  | 'touchMove'
  | 'touchLook'
  | 'touchActions'
  | 'bagButton'
  | 'modeButton'
  | 'menuButton'
  | 'radialButton'
  | 'keyLegend'
  | 'goal'
  | 'people'
  | 'world'
  | 'run'
  | 'result'
  | 'info';

export const HUD_WIDGETS: readonly HudWidgetKind[] = [
  'hotbar',
  'status',
  'feed',
  'minimap',
  'selection',
  'commandCard',
  'crosshair',
  'touchMove',
  'touchLook',
  'touchActions',
  'bagButton',
  'modeButton',
  'menuButton',
  'radialButton',
  'keyLegend',
  'goal',
  'people',
  'world',
  'run',
  'result',
  'info',
];

export interface HudPlacement {
  widget: HudWidgetKind;
  anchor: HudAnchor;
  /** Versatz vom Anker als Anteil der kürzeren Bildschirmkante (0..0,5), zusätzlich zum Sicherheitsrand. */
  dx: number;
  dy: number;
  /** 0,8..1,4; Ziele bleiben trotzdem >= 44 px. */
  scale?: number;
  hidden?: boolean;
}

export interface HudLayout {
  form: HudForm;
  places: readonly HudPlacement[];
}

/** Ansicht in VR (H3 #1806): Ego/Verfolger (Figur in Lebensgröße) oder Tisch-Diorama (`vrDiorama`). */
export type XrView = 'ego' | 'diorama';

/** VR: Tafeln im Raum statt Bildschirmzonen (Abschnitt 3.5, H3 #1806). */
export interface HudPanel3D {
  widget: HudWidgetKind | 'containerWindow';
  /** Tischkante des Dioramas (raumfest), mitlaufend vor dem Körper (folgt träge), Haltehand. Es gibt bewusst kein kopffestes Anbringen. */
  mount: 'diorama-edge' | 'body' | 'hand';
  /** m; Strahl 0,8–3, direkt 0,42–0,46. */
  distance: number;
  /** Grad unter der Augenlinie (10–35). */
  below: number;
  /** Grad seitlich (−45..45), positiv = rechts. */
  side: number;
  /** m; ergibt mit `distance` mindestens 2,5° (Strahl) bzw. mindestens 3,2 cm (direkt). Bei Anzeigen die Zeilenhöhe. */
  slotSize: number;
  /** m; Abstand zwischen zwei Zielen (Standard `XR_MIN_GAP`, 12 mm). */
  gap?: number;
  /** Nur in dieser Ansicht; fehlt = in beiden. */
  view?: XrView;
  /** Wann die Tafel erscheint: immer, mit der Handflächen-Geste der Haltehand, auf Knopfdruck (z. B. Beutel). Pflicht bei `mount: 'hand'` (nicht `always`). */
  trigger?: 'always' | 'palm' | 'button';
  /** Neigung zum Betrachter in Grad (Dioramakante 30–40); Standard: senkrecht zur Blicklinie. */
  tilt?: number;
}

/** Eine Befehlskarte (Abschnitt 5, H4): Seiten wie Reiter, je Seite höchstens neun Aktionen (Raster 3 × 3). */
export interface CommandCardDef {
  id: string;
  label: string;
  pages: readonly { id: string; label: string; commands: readonly ActionId[] }[];
}

/** Höchstzahl der Befehle je Seite einer Befehlskarte. */
export const MAX_CARD_COMMANDS = 9;

export interface HudSpec {
  /** `WorldInfo.id` (gleich dem Ordnernamen der Welt). */
  world: string;
  items: readonly ItemDef[];
  categories: readonly { id: string; label: string }[];
  containers: readonly ContainerDef[];
  hotbars: readonly Hotbar[];
  recipes?: readonly RecipeDef[];
  /** Stationen (H4): Tags aus `RecipeDef.station` mit Namen für Rezeptbuch und Vorleser („An der Werkbank“). */
  stations?: readonly { id: string; label: string }[];
  actions: readonly ActionDef[];
  /** Befehlskarten (H4): je Seite höchstens neun Befehle im Raster 3 × 3; ein Modus nennt seine Karte in `commandCard`. */
  commandCards?: readonly CommandCardDef[];
  /** Auswahl von Einheiten (H5 #1808): Auswahlanzeige, Kontrollgruppen, Kreisauswahl am Controller; Pflicht mit dem Baustein `selection`. */
  selection?: SelectionDef;
  /** Weltspezifische Zusätze zu `DEFAULT_BINDINGS` (Abschnitt 4); gleiche Eingabe ersetzt die Grundbelegung. */
  bindings: readonly InputBinding[];
  /** Eingaben der Grundbelegung, die diese Welt nicht will (z. B. `key:KeyB`, wenn der Beutel dort nur auf `E` liegt, #2211). */
  withoutDefaults?: readonly string[];
  /** `modes[0]` ist der Startmodus. */
  modes: readonly HudMode[];
  /** Zeilen der Statusleisten (1–3, Standard 1; H5 #1808): bestimmt die Höhe des Bausteins `status`. */
  statusBars?: number;
  /**
   * Anzeigen, die bei Platzmangel fehlen dürfen (G5 #1970, z. B. die Questanzeige `goal` auf dem Handy hoch mit großen Knöpfen): Die
   * Belegungsprüfung (HUD 8) verlangt sie nicht überall, `HudRoot` legt sie ohne eigenen Platz über die Zonen.
   */
  softWidgets?: readonly HudWidgetKind[];
  /** Höhe (px) der Zeile unter der Minikarte (Koordinaten und Landschaft der Geländekarte). */
  minimapCaption?: number;
  /** Welche Bausteine die Welt überhaupt benutzt. */
  widgets: readonly HudWidgetKind[];
  /** Nur Abweichungen von `DEFAULT_LAYOUTS` (H1). */
  layouts?: readonly HudLayout[];
  /** Nur Abweichungen von `DEFAULT_PANELS` (H3): ersetzt den Eintrag mit gleichem Baustein, gleicher Befestigung und Ansicht. */
  panels?: readonly HudPanel3D[];
  /** Schnellverschieben: wohin geht ein Stapel aus welchem Behälter (Reihenfolge = Vorrang). */
  transfer: readonly { from: ContainerId | '*'; to: readonly ContainerId[] }[];
  /** Ablegen in die Welt erlaubt (Standard false, Entscheidung 9). */
  allowDrop: boolean;
  /** Fußleiste der Strategie-Oberfläche (S1 #2127): Modi mit je einem Raster aus höchstens neun Symbolknöpfen; geprüft in HUD 13. */
  deck?: DeckSpec;
  /** Weltmenü (G1 #1966): Pflicht mit dem Baustein `menuButton`; bietet immer Zurück und die Wahl der Knöpfe. */
  menu?: WorldMenuSpec;
  /** Die Welt kennt das Ducken (Taste Z, am Controller B, Knopf „Ducken“); die Seite „Tasten“ im Weltmenü nennt es dann (#1964). */
  crouch?: boolean;
  /** Die Welt hat den Hechtsprung ohne eigene HUD-Aktion (vom Eingabeverwalter auf X); er steht in der Seite „Tasten“. */
  dive?: boolean;
}

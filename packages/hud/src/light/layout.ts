import type { ActionDef, Hotbar, HudMode, InputBinding } from './actions';
import type { ContainerDef } from './containers';
import type { ContainerId, ItemDef } from './items';
import type { RecipeDef } from './recipes';

/*
 * Spezifikation und Layout (Abschnitt 2.4). Eine Welt beschreibt ihr HUD als `HudSpec` in `src/hud.ts`; sie baut es nicht selbst.
 * `placeWidgets`, `hudForm` und `DEFAULT_LAYOUTS` stehen in `place.ts` (H1, Fernseher H2); `DEFAULT_PANELS` folgt in H3.
 * H2 (#1805) ergänzt `radialButton` (Knopf für das Radialmenü, z. B. Reaktionen) und `keyLegend` (Tastenleiste).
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
  | 'goal';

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

/** VR: Tafeln im Raum statt Bildschirmzonen. */
export interface HudPanel3D {
  widget: HudWidgetKind | 'containerWindow';
  /** Tischkante des Dioramas, mitlaufend vor dem Körper, Haltehand. */
  mount: 'diorama-edge' | 'body' | 'hand';
  /** m; Strahl 0,8–3, direkt 0,42–0,46. */
  distance: number;
  /** Grad unter der Augenlinie (10–35). */
  below: number;
  /** Grad seitlich (−45..45). */
  side: number;
  /** m; ergibt mit `distance` mindestens 2,5°. */
  slotSize: number;
}

export interface HudSpec {
  /** `WorldInfo.id` (gleich dem Ordnernamen der Welt). */
  world: string;
  items: readonly ItemDef[];
  categories: readonly { id: string; label: string }[];
  containers: readonly ContainerDef[];
  hotbars: readonly Hotbar[];
  recipes?: readonly RecipeDef[];
  actions: readonly ActionDef[];
  /** Weltspezifische Zusätze zu `DEFAULT_BINDINGS` (Abschnitt 4); gleiche Eingabe ersetzt die Grundbelegung. */
  bindings: readonly InputBinding[];
  /** `modes[0]` ist der Startmodus. */
  modes: readonly HudMode[];
  /** Welche Bausteine die Welt überhaupt benutzt. */
  widgets: readonly HudWidgetKind[];
  /** Nur Abweichungen von `DEFAULT_LAYOUTS` (H1). */
  layouts?: readonly HudLayout[];
  /** Nur Abweichungen von `DEFAULT_PANELS` (H3). */
  panels?: readonly HudPanel3D[];
  /** Schnellverschieben: wohin geht ein Stapel aus welchem Behälter (Reihenfolge = Vorrang). */
  transfer: readonly { from: ContainerId | '*'; to: readonly ContainerId[] }[];
  /** Ablegen in die Welt erlaubt (Standard false, Entscheidung 9). */
  allowDrop: boolean;
}

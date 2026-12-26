import { DEFAULT_LAYOUTS, symbolIcon, type ActionDef, type HudLayout, type HudPlacement, type HudSpec, type ItemDef } from '@brett-und-blatt/hud/light';

import { ITEMS, ITEM_TYPES, type ItemType } from './items';
import { stickerUrl } from './sticker';
import * as T from './tuning';

/*
 * HUD von Schneegestöber als Daten (geprüft von `hudContractChecks`). Belegung wie in allen Welten: RT werfen, LT benutzen
 * (tauschen, auftauen, Mütze einlösen; aufgehoben wird von selbst; ist nichts da, fangen), A springen und abspringen, B ducken (beim Rennen Bauchrutschen), X Hechtsprung, L3 rennen (Tastatur: Leertaste, Z, Umschalt), Y Beutel, Steuerkreuz runter Sätze, Select Karte. Steuerkreuz
 * hoch formt, links zeigt; RB fängt, LB blättert durch die Leiste, Steuerkreuz rechts nimmt den gewählten Platz. Die Leiste zeigt die sechs Plätze und die zwei Knöpfe „Formen“ und „Zeigen“; auf dem Handy hochkant hat „Formen“ einen eigenen
 * Knopf, damit alle sechs Plätze in die Breite passen. Am Finger rennt, wer den Stick ganz drückt; „Benutzen“ steht als Knopf im
 * Ereignisband.
 * Mit der VR-Brille wirft die rechte Hand (Abzug oder Griff halten, schwingen, loslassen), B fängt, A springt ab, der Abzug links
 * benutzt, X formt, der Griff links zeigt, Y öffnet den Beutel, Stick links drücken die Sätze; Stick rechts hoch und runter blättert
 * durch die Leiste, Drücken nimmt den Platz.
 */

/** Farbe je Gegenstand für den Platz in Leiste und Beutel (dort liegt darauf sein Aufkleber aus `sticker.ts`). */
export const ITEM_COLORS: Readonly<Record<ItemType, string>> = {
  sling: '#8a5a2b', arm: '#6b4423', balloon: '#c94f7c', ice: '#7fd4f5', slush: '#8b7d6b', powder: '#f2f6fa',
  cocoa: '#7b4a2e', soup: '#e08a2c', bottle: '#c0392b', scarf: '#3f8f4f', beanie: '#2f66c4', jacket: '#8e44ad',
  spring: '#f2c14e', snowshoes: '#5d6d7e', glider: '#16a085', umbrella: '#e74c3c', wallkit: '#aeb9c4', bell: '#d4a017',
};

const act = (id: string, label: string, verb: string, icon: string, group: ActionDef['group'], extra: Partial<ActionDef> = {}): ActionDef => ({ id, label, verb, icon: symbolIcon(icon), group, ...extra });

export const HUD_ACTIONS = {
  throw: 'use',
  catch: 'secondary',
  use: 'benutzen',
  jump: 'jump',
  sprint: 'rennen',
  pack: 'formen',
  ping: 'zeigen',
  slot: 'platz',
  radial: 'radial',
  bag: 'bag',
  drop: 'ablegen',
  map: 'map',
} as const;

const ACTIONS: ActionDef[] = [
  act(HUD_ACTIONS.throw, 'Schneeball werfen', 'Werfen', 'schneeball', 'use', { worldInput: 'primary' }),
  act(HUD_ACTIONS.catch, 'Schneeball fangen', 'Fangen', 'schild', 'use', { worldInput: 'secondary' }),
  act(HUD_ACTIONS.use, 'Tauschen, helfen, Schlitten', 'Benutzen', 'teilen', 'use', { prompt: true }),
  act(HUD_ACTIONS.jump, 'Springen', 'Springen', 'sprung', 'use', { worldInput: 'jump' }),
  { id: HUD_ACTIONS.sprint, label: 'Rennen', verb: 'Rennen', icon: { kind: 'glyph', name: 'vorspulen' }, group: 'use', worldInput: 'sprint' },
  act(HUD_ACTIONS.pack, 'Schneeball formen', 'Formen', 'formen', 'command'),
  act(HUD_ACTIONS.ping, 'Zeigen', 'Zeigen', 'ping', 'social'),
  // Am Controller blättern LB und RB durch die Plätze, Steuerkreuz rechts nimmt den gewählten; sonst tippt man den Platz an.
  act(HUD_ACTIONS.slot, 'Gewählten Platz benutzen', 'Nehmen', 'auswaehlen', 'use', { prompt: true }),
  act(HUD_ACTIONS.radial, 'Feste Sätze', 'Sätze', 'sprechblase', 'social'),
  // Am Finger und Controller legt man im Beutel ab (Knopf je Platz).
  act(HUD_ACTIONS.drop, 'Gewählten Platz ablegen', 'Ablegen', 'tiefer', 'inventory', { prompt: true }),
  act(HUD_ACTIONS.bag, 'Beutel ansehen', 'Beutel', 'lager', 'inventory'),
  act(HUD_ACTIONS.map, 'Karte', 'Karte', 'karte', 'view'),
];

const ITEM_DEFS: ItemDef[] = ITEM_TYPES.map((t) => ({
  id: t,
  name: ITEMS[t].name,
  category: 'fund',
  icon: { kind: 'image', src: stickerUrl(t) },
  maxStack: T.STACK_MAX,
}));

/** Höhe der Leiste hochkant über dem unteren Rand (Anteil der Breite): knapp über der Daumengruppe. */
const HOTBAR_LIFT = 0.36;
/** Knöpfe hochkant als Säule unter der Minikarte: Formen, Sätze, Beutel. */
const COLUMN: readonly HudPlacement[] = [
  { widget: 'modeButton', anchor: 'top-right', dx: 0, dy: 0.38 },
  { widget: 'radialButton', anchor: 'top-right', dx: 0, dy: 0.5 },
  { widget: 'bagButton', anchor: 'top-right', dx: 0, dy: 0.5 },
];
/** Reihenfolge der Platzsuche: Knöpfe zuerst, dann Zustand, Laufleiste und zuletzt die Meldungen. */
const ORDER = (w: HudPlacement['widget']): number => (w === 'status' ? 1 : w === 'run' ? 2 : w === 'feed' ? 3 : 0);
/** Zeilen im Zustandsfeld: die eigene Wärme und das Squad. */
const STATUS_ROWS = 2;

export const SNOW_HUD: HudSpec = {
  world: 'schneegestoeber',
  items: ITEM_DEFS,
  categories: [{ id: 'fund', label: 'Fundstücke' }],
  containers: [{ id: 'leiste', label: 'Leiste', form: 'grid', size: T.BAR_SLOTS, authority: 'local' }],
  hotbars: [
    {
      id: 'leiste',
      label: 'Leiste',
      slots: [
        ...Array.from({ length: T.BAR_SLOTS }, (_, i) => ({ kind: 'real' as const, ref: { container: 'leiste', index: i } })),
        { kind: 'action' as const, action: HUD_ACTIONS.pack },
        { kind: 'action' as const, action: HUD_ACTIONS.ping },
      ],
      editable: false,
    },
  ],
  actions: ACTIONS,
  withoutDefaults: ['key:KeyR', 'key:KeyB'],
  bindings: [
    // X gehört wie in allen Welten dem Hecht, LT benutzt (fängt, wenn nichts da ist); RB fängt, LB blättert.
    { action: HUD_ACTIONS.catch, device: 'gamepad', input: 'pad:rb', modes: ['boden'] },
    { action: HUD_ACTIONS.sprint, device: 'keyboard', input: 'key:ShiftLeft' },
    { action: HUD_ACTIONS.sprint, device: 'gamepad', input: 'pad:l3' },
    // Am Finger und mit der Brille rennt, wer den Stick ganz drückt.
    { action: HUD_ACTIONS.sprint, device: 'touch', input: 'touch:stick' },
    { action: HUD_ACTIONS.sprint, device: 'xr-controller', input: 'xr:left-stick' },
    { action: HUD_ACTIONS.pack, device: 'keyboard', input: 'key:KeyT' },
    { action: HUD_ACTIONS.pack, device: 'gamepad', input: 'pad:dpad-up', modes: ['boden'] },
    { action: HUD_ACTIONS.ping, device: 'keyboard', input: 'key:KeyV' },
    { action: HUD_ACTIONS.ping, device: 'gamepad', input: 'pad:dpad-left', modes: ['boden'] },
    { action: HUD_ACTIONS.slot, device: 'gamepad', input: 'pad:dpad-right', modes: ['boden'] },
    // E öffnet den Beutel und Q fängt (Cornelius 25.12.2026); benutzt wird mit R, H bleibt für alle, die es so gewohnt sind.
    { action: HUD_ACTIONS.catch, device: 'keyboard', input: 'key:KeyQ' },
    { action: HUD_ACTIONS.bag, device: 'keyboard', input: 'key:KeyE' },
    { action: HUD_ACTIONS.use, device: 'keyboard', input: 'key:KeyR' },
    { action: HUD_ACTIONS.use, device: 'keyboard', input: 'key:KeyH' },
    { action: HUD_ACTIONS.drop, device: 'keyboard', input: 'key:KeyC', modes: ['boden'] },
    { action: HUD_ACTIONS.throw, device: 'xr-controller', input: 'xr:right-trigger' },
    { action: HUD_ACTIONS.throw, device: 'xr-controller', input: 'xr:right-grip' },
    { action: HUD_ACTIONS.use, device: 'xr-controller', input: 'xr:left-trigger' },
    { action: HUD_ACTIONS.pack, device: 'xr-controller', input: 'xr:x', modes: ['boden'] },
    { action: HUD_ACTIONS.ping, device: 'xr-controller', input: 'xr:left-grip', modes: ['boden'] },
    { action: HUD_ACTIONS.slot, device: 'xr-controller', input: 'xr:right-stick-press', modes: ['boden'] },
  ],
  modes: [
    { id: 'boden', label: 'Am Boden', hotbar: 'leiste', touchActions: [HUD_ACTIONS.throw, HUD_ACTIONS.catch, HUD_ACTIONS.jump], pointer: 'free', crosshair: 'dot', dpad: 'hud' },
    { id: 'flug', label: 'In der Luft', hotbar: 'leiste', touchActions: [HUD_ACTIONS.jump], pointer: 'free', crosshair: 'none', dpad: 'hud' },
  ],
  // Handy quer, niedrige Bühne mit großer Schrift: Die Laufleiste (Sturm) bekommt keinen eigenen Platz, `HudRoot` legt sie oben in
  // die Mitte über die Zonen; so passt die Minikarte.
  layouts: [
    // Breit: „Sätze“ rechts über dem Beutel, damit hohe Hinweise mit Knopf (Absprung) links nach oben wachsen können.
    ...(['desktop', 'tv'] as const).map((form): HudLayout => ({
      form,
      places: DEFAULT_LAYOUTS[form]!.places.filter((p) => p.widget !== 'modeButton').map((p) => (p.widget === 'radialButton' ? { ...p, anchor: 'bottom-right', dy: 0.2 } : p)),
    })),
    // Handy hochkant: Die Leiste liegt in ganzer Breite über Stick und Daumenknöpfen, so sind alle sechs Plätze zu sehen; „Formen“ hat
    // einen eigenen Knopf (`modeButton`), „Zeigen“ geht zusätzlich über Karte und Beutel.
    {
      form: 'phone-portrait',
      places: [
        ...DEFAULT_LAYOUTS['phone-portrait']!.places
          .filter((p) => p.widget !== 'bagButton' && p.widget !== 'modeButton' && p.widget !== 'radialButton')
          .map((p) => (p.widget === 'hotbar' ? { ...p, anchor: 'bottom' as const, dx: 0, dy: HOTBAR_LIFT } : p)),
        ...COLUMN,
      ].sort((a, b) => ORDER(a.widget) - ORDER(b.widget)),
    } satisfies HudLayout,
    // Handy quer: Das Zustandsfeld liegt oben links unter dem Menü, damit die Bildmitte frei bleibt (nur wenn es dort eng
    // wird, rechts neben der Figur über der Leiste). Für die
    // Minikarte gibt es einen zweiten Platz, falls es bei großer Schrift eng wird.
    {
      form: 'phone-landscape',
      places: [
        ...DEFAULT_LAYOUTS['phone-landscape']!.places
          .filter((p) => p.widget !== 'run' && p.widget !== 'modeButton')
          .flatMap((p): HudPlacement[] => (p.widget === 'status' ? [{ ...p, anchor: 'top-left' as const, dx: 0, dy: 0.16 }, { widget: 'status' as const, anchor: 'bottom' as const, dx: 0.4, dy: 0.27 }] : [p])),
        { widget: 'minimap', anchor: 'top-right', dx: 0.5, dy: 0 } satisfies HudPlacement,
        // Die Karte geht vor, dann sucht sich das Zustandsfeld oben links seinen Platz; die Meldungen weichen als Letzte.
      ].sort((a, b) => ORDER(a.widget) - ORDER(b.widget)),
    } satisfies HudLayout,
  ],
  // Ducken liegt auf Z, am Controller auf B (vom Eingabeverwalter, ohne eigene Aktion); am Finger gibt es keinen Knopf dafür.
  crouch: true,
  dive: true,
  statusBars: STATUS_ROWS,
  // Nur auf dem kleinsten Handy mit doppelter Schrift bleibt kein eigener Platz; dann liegen die Meldungen über den Zonen.
  softWidgets: ['feed'],
  widgets: ['menuButton', 'people', 'run', 'status', 'feed', 'minimap', 'hotbar', 'crosshair', 'touchMove', 'touchActions', 'bagButton', 'modeButton', 'radialButton', 'keyLegend', 'result'],
  menu: { sections: ['back', 'view', 'keys', 'layout', 'room', 'restart', 'world'] },
  transfer: [],
  // Mit der Brille: Zustand rechts und Karte links, beide unter der Blicklinie, damit die Mitte zum Werfen frei bleibt.
  panels: [
    ...(['goal', 'status', 'feed'] as const).map((widget) => ({ widget, mount: 'body' as const, distance: 1.3, below: 14, side: 28, slotSize: 0.058, view: 'ego' as const, trigger: 'always' as const })),
    { widget: 'minimap', mount: 'body', distance: 1.3, below: 16, side: -30, slotSize: 0.06, view: 'ego', trigger: 'always' },
  ],
  allowDrop: false,
};

import { symbolIcon, type ActionDef, type DeckCommand, type DeckSpec, type HudSpec, type PadException } from '@brett-und-blatt/hud/light';

/*
 * HUD von Farbenland als Daten. Gezeichnet wird mit den Strategie-Bausteinen (`StratFrame` u. a., docs/spiele/strategie-ui.md);
 * die Beschreibung hier trägt Controller-Belegung, Fußleiste und Weltmenü und wird von `hudContractChecks` geprüft.
 */

/** Kontrollgruppen (Ziffern 1 bis 4). */
export const LAND_GROUPS = 4;
/** Halbmesser (m) der Kreiswahl am Controller. */
export const LAND_CIRCLE = 7;

/** Aktionen am Controller; dieselben Knöpfe stehen auf dem Bildschirm. */
export const LAND_ACTIONS = {
  ok: 'ausfuehren',
  circle: 'kreis',
  all: 'alle',
  cancel: 'abwaehlen',
  advance: 'vorruecken',
  idle: 'bauer',
  group: 'gruppe',
  up: 'leiste-hoch',
  down: 'leiste-runter',
  left: 'leiste-links',
  right: 'leiste-rechts',
  map: 'map',
  phrases: 'zurufe',
} as const;

const A = LAND_ACTIONS;
const act = (id: string, label: string, verb: string, icon: string): ActionDef => ({ id, label, verb, icon: symbolIcon(icon), group: 'command' });

const ACTIONS: ActionDef[] = [
  act(A.ok, 'Wählen oder losschicken', 'Losschicken', 'gehen'),
  act(A.circle, 'Figuren im Kreis wählen', 'Umkreis', 'auswaehlen'),
  act(A.all, 'Alle Figuren wählen', 'Alle', 'gruppe'),
  act(A.cancel, 'Abbrechen oder abwählen', 'Abwählen', 'loeschen'),
  act(A.advance, 'Hierhin vorrücken', 'Vorrücken', 'pinsel'),
  act(A.idle, 'Nächster freier Bauer', 'Bauer', 'bauer'),
  act(A.group, 'Nächste Gruppe', 'Gruppe', 'stern'),
  act(A.phrases, 'Zurufe ans Team', 'Zurufe', 'sprechblase'),
];
const DECK_MOVES: ActionDef[] = [
  act(A.up, 'Knopfleiste hoch', 'Hoch', 'vor'),
  act(A.down, 'Knopfleiste runter', 'Runter', 'zurueck'),
  act(A.left, 'Knopfleiste links', 'Links', 'zurueck'),
  act(A.right, 'Knopfleiste rechts', 'Rechts', 'vor'),
];

const c = (id: string, label: string, icon: string, hint?: string): DeckCommand => ({ id, label, icon: symbolIcon(icon), ...(hint ? { hint } : {}) });

/** Grundstellung der Fußleiste; im Spiel wechselt ihr Inhalt mit der Auswahl (`ui/deck.ts`). */
export const LAND_DECK: DeckSpec = {
  modes: [
    {
      id: 'befehlen',
      label: 'Befehlen',
      icon: symbolIcon('gruppe'),
      grid: [
        c('advance', 'Vorrücken', 'pinsel', 'Hinlaufen und unterwegs färben'),
        c('go', 'Gehen', 'gehen'),
        c('ability', 'Fähigkeit', 'sprung'),
        c('stop', 'Stopp', 'anhalten'),
        c('hold', 'Halten', 'schild'),
        c('patrol', 'Streife', 'rochade'),
        c('home', 'Heim zum Trocknen', 'trocken'),
        c('formation', 'Aufstellung', 'formation'),
        c('build', 'Bauen', 'bauen'),
      ],
    },
  ],
};

const COMMAND_MODE = 'Eigener Modus „Befehlen“: Die Figuren werden von oben gelenkt, niemand springt oder trägt einen Beutel.';
/** Abweichungen von der gemeinsamen Controller-Belegung (Prüfung HUD 12). */
export const LAND_PAD_EXCEPTIONS: readonly PadException[] = [
  { world: 'farbenland', mode: 'befehlen', input: 'pad:a', action: A.ok, why: COMMAND_MODE },
  { world: 'farbenland', mode: 'befehlen', input: 'pad:b', action: A.cancel, why: COMMAND_MODE },
  { world: 'farbenland', mode: 'befehlen', input: 'pad:y', action: A.all, why: COMMAND_MODE },
  { world: 'farbenland', mode: 'befehlen', input: 'pad:dpad-down', action: A.down, why: COMMAND_MODE },
];

const pad = (action: string, input: string) => ({ action, device: 'gamepad' as const, input: `pad:${input}`, modes: ['befehlen'] });

export const FARBENLAND_HUD: HudSpec = {
  world: 'farbenland',
  deck: LAND_DECK,
  items: [],
  categories: [],
  containers: [],
  hotbars: [],
  actions: [{ id: A.map, label: 'Karte', verb: 'Karte', icon: symbolIcon('karte'), group: 'view' }, ...ACTIONS, ...DECK_MOVES],
  commandCards: [
    {
      id: 'befehle',
      label: 'Befehle',
      pages: [
        { id: 'befehle', label: 'Befehle', commands: ACTIONS.map((a) => a.id) },
        { id: 'leiste', label: 'Knopfleiste', commands: DECK_MOVES.map((a) => a.id) },
      ],
    },
  ],
  selection: { label: 'Figuren', unit: 'Figuren', groups: LAND_GROUPS, circleRadius: LAND_CIRCLE },
  bindings: [
    pad(A.ok, 'a'),
    pad(A.cancel, 'b'),
    pad(A.circle, 'x'),
    pad(A.all, 'y'),
    pad(A.advance, 'rt'),
    pad(A.idle, 'lb'),
    pad(A.group, 'rb'),
    pad(A.up, 'dpad-up'),
    pad(A.down, 'dpad-down'),
    pad(A.left, 'dpad-left'),
    pad(A.right, 'dpad-right'),
    pad(A.phrases, 'l3'),
  ],
  modes: [{ id: 'befehlen', label: 'Befehlen', commandCard: 'befehle', touchActions: [], pointer: 'free', crosshair: 'none', dpad: 'hud' }],
  widgets: ['selection', 'commandCard', 'minimap', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'keys', 'layout', 'room', 'restart', 'world'] },
  transfer: [],
  allowDrop: false,
};

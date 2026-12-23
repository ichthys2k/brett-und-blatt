import { symbolIcon, type ActionDef, type DeckCommand, type DeckSpec, type HudSpec, type PadException } from '@brett-und-blatt/hud/light';

/* HUD des Ameisenbaus als Daten; gezeichnet mit denselben Strategie-Bausteinen wie Farbenland. */

/** Halbmesser (m) der Kreiswahl am Controller. */
export const ANT_CIRCLE = 5;

export const ANT_ACTIONS = {
  ok: 'ausfuehren',
  circle: 'kreis',
  all: 'alle',
  cancel: 'abwaehlen',
  advance: 'vorruecken',
  idle: 'freie',
  group: 'bau',
  up: 'leiste-hoch',
  down: 'leiste-runter',
  left: 'leiste-links',
  right: 'leiste-rechts',
  map: 'map',
} as const;

const A = ANT_ACTIONS;
const act = (id: string, label: string, verb: string, icon: string): ActionDef => ({ id, label, verb, icon: symbolIcon(icon), group: 'command' });
const ACTIONS: ActionDef[] = [
  act(A.ok, 'Wählen oder losschicken', 'Losschicken', 'gehen'),
  act(A.circle, 'Ameisen im Kreis wählen', 'Umkreis', 'auswaehlen'),
  act(A.all, 'Alle Wächterinnen wählen', 'Wache', 'gruppe'),
  act(A.cancel, 'Abbrechen oder abwählen', 'Abwählen', 'loeschen'),
  act(A.advance, 'Hierhin vorrücken', 'Vorrücken', 'nass'),
  act(A.idle, 'Nächste freie Arbeiterin', 'Freie', 'bauer'),
  act(A.group, 'Nächster Bauplatz', 'Bauplatz', 'haus'),
];
const DECK_MOVES: ActionDef[] = [
  act(A.up, 'Knopfleiste hoch', 'Hoch', 'vor'),
  act(A.down, 'Knopfleiste runter', 'Runter', 'zurueck'),
  act(A.left, 'Knopfleiste links', 'Links', 'zurueck'),
  act(A.right, 'Knopfleiste rechts', 'Rechts', 'vor'),
];

const c = (id: string, label: string, icon: string, hint?: string): DeckCommand => ({ id, label, icon: symbolIcon(icon), ...(hint ? { hint } : {}) });
/** Grundstellung der Knopfleiste; im Spiel wechselt ihr Inhalt mit der Auswahl (`ui/deck.ts`). */
export const ANT_DECK: DeckSpec = {
  modes: [
    {
      id: 'befehlen',
      label: 'Befehlen',
      icon: symbolIcon('gruppe'),
      grid: [c('gather', 'Sammeln', 'sammeln', 'Zur nächsten Futterstelle'), c('go', 'Gehen', 'gehen'), c('home', 'Heim', 'haus'), c('stop', 'Stopp', 'anhalten')],
    },
  ],
};

const COMMAND_MODE = 'Eigener Modus „Befehlen“: Die Ameisen werden von oben gelenkt, niemand springt oder trägt einen Beutel.';
export const ANT_PAD_EXCEPTIONS: readonly PadException[] = [
  { world: 'ameisenbau', mode: 'befehlen', input: 'pad:a', action: A.ok, why: COMMAND_MODE },
  { world: 'ameisenbau', mode: 'befehlen', input: 'pad:b', action: A.cancel, why: COMMAND_MODE },
  { world: 'ameisenbau', mode: 'befehlen', input: 'pad:y', action: A.all, why: COMMAND_MODE },
  { world: 'ameisenbau', mode: 'befehlen', input: 'pad:dpad-down', action: A.down, why: COMMAND_MODE },
];
const pad = (action: string, input: string) => ({ action, device: 'gamepad' as const, input: `pad:${input}`, modes: ['befehlen'] });

export const AMEISENBAU_HUD: HudSpec = {
  world: 'ameisenbau',
  deck: ANT_DECK,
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
  selection: { label: 'Ameisen', unit: 'Ameisen', groups: 0, circleRadius: ANT_CIRCLE },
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
  ],
  modes: [{ id: 'befehlen', label: 'Befehlen', commandCard: 'befehle', touchActions: [], pointer: 'free', crosshair: 'none', dpad: 'hud' }],
  widgets: ['selection', 'commandCard', 'minimap', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'keys', 'layout', 'restart', 'world'] },
  transfer: [],
  allowDrop: false,
};

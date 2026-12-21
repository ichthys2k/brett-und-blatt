import { symbolIcon, type ActionDef, type HudSpec, type PadException } from '@brett-und-blatt/hud/light';

/*
 * HUD der Schneeball-Arena als Daten. Gezeichnet wird mit den Strategie-Bausteinen (`StratFrame`, `AbilityBar` u. a.,
 * docs/spiele/strategie-ui.md); die Beschreibung hier trägt Controller-Belegung und Weltmenü (`hudContractChecks`).
 */

export const ARENA_ACTIONS = {
  throw: 'werfen',
  q: 'faehigkeit-q',
  w: 'faehigkeit-w',
  e: 'faehigkeit-e',
  r: 'faehigkeit-r',
  level: 'lernen',
  shop: 'bude',
  recall: 'heimweg',
  phrases: 'radial',
  board: 'teams',
  camera: 'kamera',
  map: 'map',
} as const;
const A = ARENA_ACTIONS;

const act = (id: string, label: string, verb: string, icon: string): ActionDef => ({ id, label, verb, icon: symbolIcon(icon), group: 'command' });

const PLAY: ActionDef[] = [
  act(A.throw, 'Schneeball werfen', 'Werfen', 'schneeball'),
  act(A.q, 'Erste Fähigkeit', 'Fähigkeit 1', 'stern'),
  act(A.w, 'Zweite Fähigkeit', 'Fähigkeit 2', 'stern'),
  act(A.e, 'Dritte Fähigkeit', 'Fähigkeit 3', 'stern'),
  act(A.r, 'Große Fähigkeit', 'Fähigkeit 4', 'stern'),
  act(A.level, 'Fähigkeit verbessern (halten und Taste drücken)', 'Verbessern', 'stern'),
];
const TEAM: ActionDef[] = [
  act(A.shop, 'Bude öffnen', 'Bude', 'bude'),
  act(A.recall, 'Heimweg zum Ofen', 'Heimweg', 'haus'),
  act(A.phrases, 'Zurufe ans Team', 'Zurufe', 'sprechblase'),
  act(A.board, 'Beide Teams ansehen', 'Teams', 'gruppe'),
  act(A.camera, 'Kamera folgt der Figur', 'Kamera', 'karte'),
];

const HERO_MODE = 'Die Figur hat vier eigene Fähigkeiten auf den Gesichtstasten und RB; niemand springt, duckt sich oder trägt einen Beutel.';
/** Abweichungen von der gemeinsamen Controller-Belegung (Prüfung HUD 12). */
export const ARENA_PAD_EXCEPTIONS: readonly PadException[] = [
  { world: 'schneeball-arena', mode: 'spielen', input: 'pad:a', action: A.throw, why: HERO_MODE },
  { world: 'schneeball-arena', mode: 'spielen', input: 'pad:b', action: A.e, why: HERO_MODE },
  { world: 'schneeball-arena', mode: 'spielen', input: 'pad:y', action: A.w, why: HERO_MODE },
];

const pad = (action: string, input: string) => ({ action, device: 'gamepad' as const, input: `pad:${input}`, modes: ['spielen'] });

export const ARENA_HUD: HudSpec = {
  world: 'schneeball-arena',
  items: [],
  categories: [],
  containers: [],
  hotbars: [],
  actions: [{ id: A.map, label: 'Karte', verb: 'Karte', icon: symbolIcon('karte'), group: 'view' }, ...PLAY, ...TEAM],
  commandCards: [
    {
      id: 'spiel',
      label: 'Aktionen',
      pages: [
        { id: 'figur', label: 'Figur', commands: PLAY.map((a) => a.id) },
        { id: 'team', label: 'Team', commands: TEAM.map((a) => a.id) },
      ],
    },
  ],
  bindings: [
    pad(A.throw, 'a'),
    pad(A.q, 'x'),
    pad(A.w, 'y'),
    pad(A.e, 'b'),
    pad(A.r, 'rb'),
    pad(A.level, 'lb'),
    pad(A.shop, 'dpad-up'),
    pad(A.phrases, 'dpad-down'),
    pad(A.recall, 'dpad-left'),
    pad(A.board, 'dpad-right'),
    pad(A.camera, 'l3'),
  ],
  modes: [{ id: 'spielen', label: 'Spielen', commandCard: 'spiel', touchActions: [], pointer: 'free', crosshair: 'none', dpad: 'hud' }],
  widgets: ['commandCard', 'minimap', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'keys', 'layout', 'room', 'restart', 'world'] },
  transfer: [],
  allowDrop: false,
};

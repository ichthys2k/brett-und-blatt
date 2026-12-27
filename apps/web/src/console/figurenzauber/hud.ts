import type { HudSpec, InputBinding } from '@brett-und-blatt/hud/light';

/*
 * HUD von Figurenzauber als Daten: kein Inventar. Je Rolle ein Modus mit eigenen Daumenknöpfen; die Haupthandlung liegt
 * wie überall auf RT, Linksklick und F, die Karte auf LT, Rechtsklick und R, „Benutzen“ auf LT und E, „Tisch zeigen“ auf T.
 * Sätze und Gesten wie in den anderen Welten: G, Steuerkreuz runter oder der Knopf (das Steuerkreuz läuft darum nicht).
 */

const main = (action: string): InputBinding[] => [
  { action, device: 'keyboard', input: 'key:KeyF', modes: [action === 'laterne' ? 'waechter' : 'verwandler'] },
  { action, device: 'mouse', input: 'mouse:left', modes: [action === 'laterne' ? 'waechter' : 'verwandler'] },
  { action, device: 'gamepad', input: 'pad:rt', modes: [action === 'laterne' ? 'waechter' : 'verwandler'] },
];

export const FIGUR_HUD: HudSpec = {
  world: 'figurenzauber',
  items: [],
  categories: [],
  containers: [],
  hotbars: [],
  actions: [
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use', worldInput: 'jump' },
    { id: 'hecht', label: 'Hecht', verb: 'Hecht', icon: { kind: 'glyph', name: 'vorspulen' }, group: 'use', worldInput: 'action' },
    { id: 'verzaubern', label: 'Berühren', verb: 'Berühren', icon: { kind: 'glyph', name: 'hand' }, group: 'use', worldInput: 'primary' },
    { id: 'karte', label: 'Karte werfen', verb: 'Karte', icon: { kind: 'glyph', name: 'karte' }, group: 'use', worldInput: 'secondary' },
    { id: 'laterne', label: 'Laterne', verb: 'Leuchten', icon: { kind: 'glyph', name: 'leuchtstern' }, group: 'use', worldInput: 'primary' },
    { id: 'benutzen', label: 'Benutzen', verb: 'Benutzen', icon: { kind: 'glyph', name: 'haken-einfach' }, group: 'use', prompt: true },
    { id: 'tisch', label: 'Tisch oder Ergebnis zeigen', verb: 'Tisch', icon: { kind: 'glyph', name: 'karte' }, group: 'use', prompt: true },
    { id: 'radial', label: 'Sagen', verb: 'Sagen', icon: { kind: 'glyph', name: 'winken' }, group: 'social' },
    { id: 'ducken', label: 'Ducken', verb: 'Ducken', icon: { kind: 'glyph', name: 'pfeil-runter' }, group: 'use' },
    { id: 'sinken', label: 'Tiefer', verb: 'Tiefer', icon: { kind: 'glyph', name: 'pfeil-runter' }, group: 'use' },
  ],
  bindings: [
    ...main('verzaubern'),
    ...main('laterne'),
    { action: 'karte', device: 'keyboard', input: 'key:KeyR', modes: ['verwandler'] },
    { action: 'karte', device: 'mouse', input: 'mouse:right', modes: ['verwandler'] },
    { action: 'karte', device: 'gamepad', input: 'pad:lt', modes: ['verwandler'] },
    { action: 'ducken', device: 'keyboard', input: 'key:KeyZ', modes: ['warten', 'gast', 'waechter', 'verwandler'] },
    { action: 'ducken', device: 'gamepad', input: 'pad:b', modes: ['warten', 'gast', 'waechter', 'verwandler'] },
    // Holt den weggelegten Warteraum bzw. das Ergebnis zurück: Die Knöpfe dafür erreicht eine gefangene Maus nicht.
    { action: 'tisch', device: 'keyboard', input: 'key:KeyT' },
    { action: 'benutzen', device: 'keyboard', input: 'key:KeyE', modes: ['gast', 'waechter', 'verwandler'] },
    { action: 'sinken', device: 'keyboard', input: 'key:KeyZ', modes: ['geist'] },
    { action: 'sinken', device: 'gamepad', input: 'pad:b', modes: ['geist'] },
  ],
  modes: [
    { id: 'warten', label: 'Warten', touchActions: ['jump', 'ducken', 'hecht'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
    { id: 'gast', label: 'Gast', touchActions: ['jump', 'ducken', 'hecht'], pointer: 'free', crosshair: 'dot', dpad: 'hud' },
    { id: 'waechter', label: 'Wächter', touchActions: ['jump', 'laterne', 'hecht'], pointer: 'free', crosshair: 'target', dpad: 'hud' },
    { id: 'verwandler', label: 'Verwandler', touchActions: ['jump', 'verzaubern', 'karte'], pointer: 'free', crosshair: 'target', dpad: 'hud' },
    { id: 'geist', label: 'Geist', touchActions: ['jump', 'sinken'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
  ],
  widgets: ['goal', 'feed', 'radialButton', 'crosshair', 'touchMove', 'touchLook', 'touchActions', 'keyLegend', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'touch', 'layout', 'room'] },
  crouch: true,
  transfer: [],
  allowDrop: false,
};

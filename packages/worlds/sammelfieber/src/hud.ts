import { DEFAULT_LAYOUTS, symbolIcon, type ActionDef, type DeckSpec, type HudIcon, type HudLayout, type HudSpec } from '@brett-und-blatt/hud/light';
import { CARRY_CAP } from './field';

/*
 * HUD von Sammelfieber als Daten (HUD-Vorhaben #1802, H5 #1808; Spezifikation docs/spiele/hud-inventar.md, 6 und 7.4).
 * Probe für Strategie, strikt gewaltfrei: Im Modus `befehlen` wählt man die eigenen Helfer (Bots `b0` …) mit Rahmen, Lasso,
 * Antippen, „Alle“ oder „In der Nähe“ und schickt sie zum Sammeln oder zum Korb. Kontrollgruppen 1–4 merken eine Auswahl
 * (Umschalt + Ziffer bzw. Knopf „Merken“ und Gruppenknöpfe am Auswahlfeld, am Controller Steuerkreuz rechts). Vier Gruppen und
 * „Merken“ passen nebeneinander ins Auswahlfeld (260 px, Ziele ab 44 px). Der Korb (`CARRY_CAP` = 4) ist ein
 * Behälter nur zur Anzeige, der gemeinsame Vorrat ein Wert der Statusleisten, die Rundenzeit eine feste Zeile im
 * Ereignisband. Die Kamera liegt auf `V` und Rechtsklick bzw. `R` (Sekundär); Ziffern gehören im Befehlen den Gruppen
 * (vorher wechselten 1/2/3 die Kamera). `C` wechselt den Modus, der Hecht liegt daher nur auf `X` (`hechtKeys`).
 */

const glyph = (name: string): HudIcon => ({ kind: 'glyph', name });

/** Befehle der Befehlskarte. */
export const SAMMEL_COMMANDS = {
  auto: 'sammeln',
  korb: 'korb',
  hierher: 'hierher',
  alle: 'alle',
  kreis: 'kreis',
  gruppe: 'gruppe',
} as const;

const COMMAND_ACTIONS: ActionDef[] = [
  { id: SAMMEL_COMMANDS.auto, label: 'Frei sammeln', verb: 'Sammeln', icon: glyph('rucksack'), group: 'command' },
  { id: SAMMEL_COMMANDS.korb, label: 'Zum Korb bringen', verb: 'Zum Korb', icon: glyph('kasten'), group: 'command' },
  { id: SAMMEL_COMMANDS.hierher, label: 'Bei mir sammeln', verb: 'Bei mir', icon: glyph('zielflagge'), group: 'command' },
  { id: SAMMEL_COMMANDS.alle, label: 'Alle Helfer wählen', verb: 'Alle', icon: glyph('personen'), group: 'command' },
  { id: SAMMEL_COMMANDS.kreis, label: 'Helfer in der Nähe wählen', verb: 'Nähe', icon: glyph('kreis'), group: 'command' },
  { id: SAMMEL_COMMANDS.gruppe, label: 'Nächste Gruppe', verb: 'Gruppe', icon: glyph('kreislauf'), group: 'command' },
];

/** Halbmesser (m) der Kreiswahl um die eigene Figur. */
export const SAMMEL_CIRCLE = 7;
/** Kontrollgruppen im Modus `befehlen`. */
export const SAMMEL_GROUPS = 4;

/** Fußleiste im Befehlen (Strategie-UI S7 #2133): sechs Symbolknöpfe auf Q W E / A S D; im Laufen gibt es keine Fußleiste. */
export const SAMMEL_DECK: DeckSpec = {
  modes: [
    {
      id: 'befehlen',
      label: 'Befehlen',
      icon: symbolIcon('gruppe'),
      grid: [
        { id: SAMMEL_COMMANDS.auto, label: 'Frei sammeln', icon: symbolIcon('sammeln'), hint: 'Helfer suchen selbst Mutscheln' },
        { id: SAMMEL_COMMANDS.korb, label: 'Zum Korb bringen', icon: symbolIcon('lager'), hint: 'Helfer liefern ab' },
        { id: SAMMEL_COMMANDS.hierher, label: 'Bei mir sammeln', icon: symbolIcon('gehen'), hint: 'Helfer kommen zu dir' },
        { id: SAMMEL_COMMANDS.alle, label: 'Alle Helfer wählen', icon: symbolIcon('gruppe') },
        { id: SAMMEL_COMMANDS.kreis, label: 'Helfer in der Nähe wählen', icon: symbolIcon('auswaehlen') },
        { id: SAMMEL_COMMANDS.gruppe, label: 'Nächste Gruppe', icon: symbolIcon('stern') },
        null,
        null,
        null,
      ],
    },
  ],
};

export const SAMMEL_HUD: HudSpec = {
  world: 'sammelfieber',
  deck: SAMMEL_DECK,
  items: [
    { id: 'brezel', name: 'Mutschel', plural: 'Mutscheln', category: 'fund', icon: { kind: 'swatch', color: '#c98644' }, maxStack: CARRY_CAP },
    { id: 'gold', name: 'Goldene Mutschel', plural: 'Goldene Mutscheln', category: 'fund', icon: glyph('leuchtstern'), maxStack: CARRY_CAP },
  ],
  categories: [{ id: 'fund', label: 'Fundstücke' }],
  containers: [{ id: 'korb', label: 'Korb', form: 'grid', size: CARRY_CAP, authority: 'local' }],
  hotbars: [],
  actions: [
    { id: 'use', label: 'Winken', verb: 'Winken', icon: glyph('winken'), group: 'use', worldInput: 'primary' },
    { id: 'secondary', label: 'Kamera wechseln', verb: 'Kamera', icon: glyph('augen'), group: 'view', worldInput: 'secondary' },
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: glyph('pfeil-lang'), group: 'use', worldInput: 'jump' },
    { id: 'hecht', label: 'Hecht', verb: 'Hecht', icon: glyph('vorspulen'), group: 'use', worldInput: 'action' },
    { id: 'mode', label: 'Laufen oder Befehlen', verb: 'Modus', icon: glyph('kreislauf'), group: 'view' },
    { id: 'radial', label: 'Reaktionen', verb: 'Reaktionen', icon: glyph('winken'), group: 'social' },
    { id: 'map', label: 'Karte', verb: 'Karte', icon: glyph('landkarte'), group: 'view' },
    ...COMMAND_ACTIONS,
  ],
  commandCards: [
    {
      id: 'befehle',
      label: 'Befehle',
      pages: [{ id: 'befehle', label: 'Befehle', commands: COMMAND_ACTIONS.map((a) => a.id) }],
    },
  ],
  selection: { label: 'Helfer', unit: 'Helfer', groups: SAMMEL_GROUPS, circleRadius: SAMMEL_CIRCLE, modes: ['befehlen'] },
  bindings: [
    { action: 'secondary', device: 'keyboard', input: 'key:KeyV' },
    // Controller: LB wechselt den Modus (das Steuerkreuz bewegt im Laufen die Figur), Y öffnet im Laufen die Reaktionen.
    { action: 'mode', device: 'gamepad', input: 'pad:lb', modes: ['laufen'] },
    { action: 'mode', device: 'gamepad', input: 'pad:lb', modes: ['befehlen'] },
    { action: 'radial', device: 'gamepad', input: 'pad:y', modes: ['laufen'] },
    // Befehlen: Y frei sammeln, B zum Korb, Steuerkreuz runter bei mir, hoch alle, rechts nächste Gruppe, RB in der Nähe.
    { action: SAMMEL_COMMANDS.auto, device: 'gamepad', input: 'pad:y', modes: ['befehlen'] },
    { action: SAMMEL_COMMANDS.korb, device: 'gamepad', input: 'pad:b', modes: ['befehlen'] },
    { action: SAMMEL_COMMANDS.hierher, device: 'gamepad', input: 'pad:dpad-down', modes: ['befehlen'] },
    { action: SAMMEL_COMMANDS.alle, device: 'gamepad', input: 'pad:dpad-up', modes: ['befehlen'] },
    { action: SAMMEL_COMMANDS.gruppe, device: 'gamepad', input: 'pad:dpad-right', modes: ['befehlen'] },
    { action: SAMMEL_COMMANDS.kreis, device: 'gamepad', input: 'pad:rb', modes: ['befehlen'] },
    // Tastatur im Befehlen: die Befehle liegen auf dem Raster der Fußleiste (Q W E / A S D nach Position, `deck` unten; Ziffern rufen Gruppen).
  ],
  modes: [
    { id: 'laufen', label: 'Laufen', touchActions: ['jump', 'hecht', 'secondary'], pointer: 'free', crosshair: 'none', dpad: 'move' },
    { id: 'befehlen', label: 'Befehlen', commandCard: 'befehle', touchActions: ['jump', 'hecht'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
  ],
  // Handy quer (bis 300 px Bühne): Befehlskarte unten zwischen Stick und Daumenknöpfen, Auswahl oben in der Mitte, Minikarte
  // neben Modus- und Reaktionsknopf; das Ereignisband gibt Zeilen ab.
  layouts: [
    // Handy hoch: Grundaufstellung, nur die Laufleiste steht links unter dem Menüknopf (rechts liegt die Minikarte) (G3 #1968).
    {
      form: 'phone-portrait',
      places: DEFAULT_LAYOUTS['phone-portrait']!.places.map((place) => (place.widget === 'run' ? { ...place, anchor: 'top-left' as const, dy: 0.1 } : place)),
    } satisfies HudLayout,
    {
      form: 'phone-landscape',
      places: [
        { widget: 'touchMove', anchor: 'bottom-left', dx: 0, dy: 0 },
        { widget: 'touchActions', anchor: 'bottom-right', dx: 0, dy: 0 },
        { widget: 'menuButton', anchor: 'top-left', dx: 0, dy: 0 },
        { widget: 'commandCard', anchor: 'bottom', dx: 0, dy: 0 },
        { widget: 'selection', anchor: 'top', dx: 0, dy: 0 },
        { widget: 'modeButton', anchor: 'top-right', dx: 0, dy: 0 },
        { widget: 'radialButton', anchor: 'top-right', dx: 0.2, dy: 0 },
        { widget: 'radialButton', anchor: 'top-right', dx: 0.25, dy: 0 },
        { widget: 'minimap', anchor: 'top-right', dx: 0.45, dy: 0 },
        { widget: 'minimap', anchor: 'top-right', dx: 0.5, dy: 0 },
        { widget: 'status', anchor: 'top-left', dx: 0, dy: 0 },
        { widget: 'status', anchor: 'bottom-left', dx: 0.49, dy: 0 },
        { widget: 'feed', anchor: 'top-left', dx: 0, dy: 0.16 },
        { widget: 'feed', anchor: 'top-right', dx: 0, dy: 0.2 },
        { widget: 'feed', anchor: 'top', dx: 0, dy: 0.36 },
        { widget: 'feed', anchor: 'top', dx: 0, dy: 0.4 },
        { widget: 'feed', anchor: 'top', dx: 0.3, dy: 0.2 },
        { widget: 'feed', anchor: 'left', dx: 0.4, dy: 0 },
        { widget: 'keyLegend', anchor: 'bottom', dx: 0, dy: 0, hidden: true },
        { widget: 'people', anchor: 'top-right', dx: 0, dy: 0 },
        { widget: 'people', anchor: 'top', dx: 0.25, dy: 0 },
        // Laufleiste (Runde, G3 #1968): hier ohne eigenen Platz, `HudRoot` legt sie oben in die Mitte über die Zonen (nur im Laufen;
        // im Befehlen steht dort die Auswahl). Die Ergebniskarte in der Mitte.
        { widget: 'result', anchor: 'center', dx: 0, dy: 0 },
      ],
    },
  ],
  // Eine Statusleiste: der eigene Korb; der gemeinsame Vorrat (bis zum nächsten Stern) steht seit G3 #1968 in der Laufleiste.
  statusBars: 1,
  widgets: ['run', 'result', 'status', 'feed', 'minimap', 'selection', 'commandCard', 'touchMove', 'touchActions', 'modeButton', 'radialButton', 'keyLegend', 'menuButton', 'people'],
  // Weltmenü mit Zurück und Leuteband oben rechts (G1 #1966).
  menu: { sections: ['back', 'view', 'figure', 'touch', 'layout', 'room', 'restart', 'world'] },
  transfer: [],
  allowDrop: false,
};

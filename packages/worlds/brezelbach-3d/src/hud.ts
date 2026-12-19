import { DEFAULT_LAYOUTS, type ActionDef, type CommandCardDef, type HudIcon, type HudLayout, type HudSpec } from '@brett-und-blatt/hud/light';
import { BREZEL3D_CATALOG, CATEGORY_LABELS, type VillageCategory } from './catalog';

/*
 * HUD von Brezelbach 3D als Daten (HUD-Vorhaben #1802, H4 #1807; Spezifikation docs/spiele/hud-inventar.md, 7.3).
 * Kein Inventar: Die 19 Bauwerke sind Befehle (`ActionDef` der Gruppe `build`) auf einer Befehlskarte mit einer Seite je
 * Kategorie aus `catalog.ts` und einer Werkzeug-Seite (Drehen, Versetzen, Abreißen, Ausrichtung, Ansicht). Ziffern 1–9 wählen
 * Plätze der aktuellen Seite, am Controller wandert die Auswahl mit LB/RB über alle Seiten. Die Kamera liegt auf `V` (vorher
 * zusätzlich auf 1/2/3), die Ausrichtung auf `Q` – nur im Modus `bauen`, weil `Q` im Spaziergang die Figur dreht
 * (`WorldInputManager`). Die Sterne der Baukasse und die Zahl der Bauwerke zeigen die Statusleisten, Meldungen und die
 * gewählte Bauweise das Ereignisband. Die Aufgabenkarte für Sterne bleibt ein eigenes Fenster der Welt.
 */

/** Kennung des Befehls für ein Bauwerk. */
export const buildAction = (typeId: string): string => `bau-${typeId}`;
/** Bauwerk zu einem Befehl (oder `null`). */
export function buildTypeOf(action: string): string | null {
  if (!action.startsWith('bau-')) return null;
  const id = action.slice(4);
  return BREZEL3D_CATALOG.some((s) => s.id === id) ? id : null;
}

/** Werkzeuge der Karte; Bauen ist das Werkzeug, sobald ein Bauwerk gewählt ist. */
export const TOOL_ACTIONS = { rotate: 'werkzeug-drehen', move: 'werkzeug-versetzen', remove: 'werkzeug-abreissen' } as const;
export type ToolAction = (typeof TOOL_ACTIONS)[keyof typeof TOOL_ACTIONS];

export const CARD_CATEGORIES: readonly VillageCategory[] = ['haus', 'markt', 'natur', 'deko', 'weg'];
export const TOOL_PAGE = 'werkzeug';

const BUILD_ICONS: Readonly<Record<string, string>> = {
  'weg-pflaster': 'weg',
  'weg-holz': 'leiter',
  'haus-giebel': 'burg',
  'haus-laden': 'geldsack',
  'haus-taverne': 'krug',
  'haus-turm': 'burg',
  'haus-fachwerk': 'mauer',
  marktstand: 'zelt',
  brunnen: 'becher',
  kisten: 'paket',
  'baum-eiche': 'blatt',
  'baum-tanne': 'keimling',
  busch: 'keimling',
  blumenbeet: 'blatt',
  laterne: 'gluehbirne',
  bank: 'ablage-unten',
  fass: 'urne',
  zaun: 'mauer',
  'brezel-denkmal': 'medaille',
};

const glyph = (name: string): HudIcon => ({ kind: 'glyph', name });

const BUILD_ACTIONS: ActionDef[] = BREZEL3D_CATALOG.map((spec) => ({
  id: buildAction(spec.id),
  label: spec.name,
  // Tastenleiste: höchstens zwölf Zeichen.
  verb: spec.name.length <= 12 ? spec.name : `${spec.name.slice(0, 11)}.`,
  icon: glyph(BUILD_ICONS[spec.id] ?? 'kasten'),
  group: 'build',
}));

export const BREZEL3D_CARD: CommandCardDef = {
  id: 'baukasten',
  label: 'Dorf-Baukasten',
  pages: [
    ...CARD_CATEGORIES.map((cat) => ({
      id: cat,
      label: CATEGORY_LABELS[cat],
      commands: BREZEL3D_CATALOG.filter((s) => s.category === cat).map((s) => buildAction(s.id)),
    })),
    { id: TOOL_PAGE, label: 'Werkzeug', commands: [TOOL_ACTIONS.rotate, TOOL_ACTIONS.move, TOOL_ACTIONS.remove, 'drehen', 'kamera'] },
  ],
};

export const BREZEL3D_HUD: HudSpec = {
  world: 'brezelbach-3d',
  items: [],
  categories: [],
  containers: [],
  hotbars: [],
  actions: [
    { id: 'use', label: 'Bauen', verb: 'Bauen', icon: glyph('hand'), group: 'use', worldInput: 'primary' },
    { id: 'secondary', label: 'Drehen oder Ansicht', verb: 'Drehen', icon: glyph('wiederholen'), group: 'view', worldInput: 'secondary' },
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: glyph('pfeil-lang'), group: 'use', worldInput: 'jump' },
    { id: 'hecht', label: 'Hecht', verb: 'Hecht', icon: glyph('vorspulen'), group: 'use', worldInput: 'action' },
    // Reaktionen über das gemeinsame Radialmenü (G4 #1969), Karte als Minikarte mit großer Karte.
    { id: 'radial', label: 'Reaktionen', verb: 'Reaktionen', icon: glyph('winken'), group: 'social' },
    { id: 'map', label: 'Karte', verb: 'Karte', icon: glyph('landkarte'), group: 'view' },
    { id: 'drehen', label: 'Ausrichtung drehen', verb: 'Ausrichtung', icon: glyph('wiederholen'), group: 'build' },
    { id: 'kamera', label: 'Ansicht wechseln', verb: 'Ansicht', icon: glyph('kamera'), group: 'view' },
    { id: TOOL_ACTIONS.rotate, label: 'Gebäude drehen', verb: 'Drehen', icon: glyph('neuladen'), group: 'build' },
    { id: TOOL_ACTIONS.move, label: 'Gebäude versetzen', verb: 'Versetzen', icon: glyph('hand-rechts'), group: 'build' },
    { id: TOOL_ACTIONS.remove, label: 'Abreißen', verb: 'Abreißen', icon: glyph('papierkorb'), group: 'build' },
    ...BUILD_ACTIONS,
  ],
  bindings: [
    // Bauen vor der Figur liegt zusätzlich auf E (wie bisher), die Ausrichtung auf Q nur in der Bauansicht.
    { action: 'use', device: 'keyboard', input: 'key:KeyE', modes: ['bauen'] },
    { action: 'drehen', device: 'keyboard', input: 'key:KeyQ', modes: ['bauen'] },
    { action: 'kamera', device: 'keyboard', input: 'key:KeyV' },
    // Controller: Y öffnet die Reaktionen (das Steuerkreuz bewegt die Figur, LB/RB wählen auf der Karte), Select die Karte.
    { action: 'radial', device: 'gamepad', input: 'pad:y' },
  ],
  modes: [
    { id: 'bauen', label: 'Bauansicht', commandCard: 'baukasten', touchActions: ['jump', 'hecht', 'secondary'], pointer: 'free', crosshair: 'none', dpad: 'move' },
    { id: 'spazieren', label: 'Spaziergang', commandCard: 'baukasten', touchActions: ['jump', 'hecht', 'secondary'], pointer: 'free', crosshair: 'none', dpad: 'move' },
  ],
  commandCards: [BREZEL3D_CARD],
  // Handy hoch: Die Karte (sechs Seiten, bis zu fünf Befehle) steht oben rechts, bevor Statusleisten und Ereignisband ihren Platz
  // suchen; in der Grundaufstellung rutschte sie unter dem Band in die Daumenzone (vier Knöpfe rechts unten).
  layouts: [
    {
      form: 'phone-portrait',
      places: [
        { widget: 'touchMove', anchor: 'bottom-left', dx: 0, dy: 0 },
        { widget: 'touchActions', anchor: 'bottom-right', dx: 0, dy: 0 },
        { widget: 'menuButton', anchor: 'top-left', dx: 0, dy: 0 },
        { widget: 'touchLook', anchor: 'bottom-left', dx: 0.282, dy: 0, hidden: true },
        // Leuteband zuerst: Es steht in jeder Welt oben rechts (G1 #1966), die Befehlskarte rückt darunter.
        { widget: 'people', anchor: 'top-right', dx: 0, dy: 0 },
        { widget: 'commandCard', anchor: 'top-right', dx: 0, dy: 0 },
        // Laufleiste (Lieferlauf, G3 #1968) oben in der Mitte, die Ergebniskarte in der Mitte.
        { widget: 'run', anchor: 'top', dx: 0, dy: 0 },
        { widget: 'result', anchor: 'center', dx: 0, dy: 0 },
        // Minikarte (G4 #1969) links unter dem Menüknopf, die Infokarte zum Bauwerk unter dem Leuteband bzw. der Befehlskarte.
        { widget: 'minimap', anchor: 'top-left', dx: 0, dy: 0 },
        { widget: 'radialButton', anchor: 'right', dx: 0, dy: -0.3 },
        { widget: 'radialButton', anchor: 'right', dx: 0.2, dy: 0 },
        { widget: 'status', anchor: 'top-left', dx: 0, dy: 0 },
        { widget: 'feed', anchor: 'top-left', dx: 0, dy: 0.16 },
        { widget: 'info', anchor: 'left', dx: 0, dy: -0.1 },
        { widget: 'info', anchor: 'bottom-left', dx: 0, dy: 0.3 },
        // Questanzeige (G5 #1970) zuletzt: Was nach Karte, Leuteband, Befehlskarte und Infokarte übrig bleibt; sonst legt `HudRoot` sie über die Zonen.
        { widget: 'goal', anchor: 'bottom-left', dx: 0, dy: 0.25 },
        { widget: 'goal', anchor: 'top-left', dx: 0, dy: 0.2 },
        { widget: 'keyLegend', anchor: 'bottom', dx: 0, dy: 0, hidden: true },
        { widget: 'people', anchor: 'top', dx: 0.25, dy: 0 },
        { widget: 'people', anchor: 'left', dx: 0, dy: -0.2 },
        { widget: 'people', anchor: 'top', dx: 0, dy: 0.4 },
      ],
    },
    {
      // Handy quer: Die Bühne ist unter den Kopfzeilen nur etwa 300 px hoch; die Karte steht unten in der Mitte zwischen
      // Bewegen-Stick und Daumengruppe. Dafür gibt es keinen Blick-Stick: Umsehen im Spaziergang durch Wischen wie im Hochformat.
      form: 'phone-landscape',
      places: [
        { widget: 'touchMove', anchor: 'bottom-left', dx: 0, dy: 0 },
        { widget: 'touchActions', anchor: 'bottom-right', dx: 0, dy: 0 },
        { widget: 'menuButton', anchor: 'top-left', dx: 0, dy: 0 },
        { widget: 'touchLook', anchor: 'bottom-right', dx: 0.46, dy: 0, hidden: true },
        { widget: 'commandCard', anchor: 'bottom', dx: 0, dy: 0 },
        { widget: 'commandCard', anchor: 'right', dx: 0, dy: -0.3 },
        { widget: 'run', anchor: 'top', dx: 0, dy: 0 },
        { widget: 'result', anchor: 'center', dx: 0, dy: 0 },
        // Reaktionen und Minikarte in einer Reihe links vom Leuteband, die Infokarte unter der Reihe (G4 #1969).
        { widget: 'radialButton', anchor: 'top-right', dx: 0.16, dy: 0 },
        { widget: 'status', anchor: 'top-left', dx: 0.15, dy: 0 },
        { widget: 'status', anchor: 'top-left', dx: 0, dy: 0.2 },
        { widget: 'feed', anchor: 'top-left', dx: 0, dy: 0.16 },
        { widget: 'feed', anchor: 'top', dx: 0, dy: 0.16 },
        { widget: 'feed', anchor: 'top', dx: -0.4, dy: 0.3 },
        { widget: 'minimap', anchor: 'top-right', dx: 0.23, dy: 0 },
        // Niedrige Bühne: zwischen Befehlskarte und Daumengruppe.
        { widget: 'minimap', anchor: 'right', dx: 0.5, dy: -0.15 },
        { widget: 'minimap', anchor: 'right', dx: 0.5, dy: -0.1 },
        { widget: 'minimap', anchor: 'top', dx: 0.5, dy: 0.3 },
        // Infokarte zuletzt: Was nach Befehlskarte, Statusleisten und Band übrig bleibt (links über dem Bewegen-Stick).
        { widget: 'info', anchor: 'left', dx: 0, dy: 0.05 },
        { widget: 'info', anchor: 'left', dx: 0, dy: -0.1 },
        { widget: 'keyLegend', anchor: 'bottom', dx: 0, dy: 0, hidden: true },
        { widget: 'people', anchor: 'top-right', dx: 0, dy: 0 },
        { widget: 'people', anchor: 'top', dx: 0.25, dy: 0 },
        { widget: 'people', anchor: 'left', dx: 0, dy: -0.2 },
        { widget: 'people', anchor: 'top', dx: 0, dy: 0.4 },
        // Questanzeige (G5 #1970) zuletzt, in der Kopfreihe neben dem Menüknopf; sonst legt `HudRoot` sie über die Zonen.
        { widget: 'goal', anchor: 'top-left', dx: 0.22, dy: 0 },
        { widget: 'goal', anchor: 'top', dx: -0.1, dy: 0.2 },
      ],
    },
    // Desktop und Fernseher: wie die Grundaufstellung, die Questanzeige (G5 #1970) steht unter der Laufleiste statt auf ihr.
    ...(['desktop', 'tv'] as const).map(
      (form): HudLayout => ({
        form,
        places: DEFAULT_LAYOUTS[form]!.places.map((place) => (place.widget === 'goal' ? { ...place, dy: 0.1 } : place)),
      }),
    ),
  ],
  widgets: ['goal', 'commandCard', 'run', 'result', 'status', 'feed', 'minimap', 'info', 'radialButton', 'touchMove', 'touchLook', 'touchActions', 'keyLegend', 'menuButton', 'people'],
  // Weltmenü mit Zurück und Leuteband oben rechts (G1 #1966).
  // Die Questanzeige darf bei Platzmangel fehlen (Handy hoch mit großen Knöpfen); `HudRoot` legt sie dann über die Zonen.
  softWidgets: ['goal'],
  menu: { sections: ['back', 'view', 'figure', 'touch', 'layout', 'room', 'restart', 'world'] },
  // Ducken liegt auf Z, am Controller auf B und als Knopf „Ducken“ (Duck-Taste in den Welten, #1831).
  crouch: true,
  transfer: [],
  allowDrop: false,
};

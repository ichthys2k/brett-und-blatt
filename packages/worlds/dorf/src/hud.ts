import { DEFAULT_LAYOUTS, type HudLayout, type HudSpec } from '@brett-und-blatt/hud/light';

/*
 * HUD des Dorfs Brezelbach als Daten (HUD-Vorhaben #1964, G2 #1967; Spezifikation docs/spiele/hud-inventar.md, Abschnitt 10,
 * Zielbild docs/spiele/hud-genres.md). Das Dorf ist ein Treffpunkt: kein Beutel, keine Leiste, keine Rezepte und kein Bauen
 * (Entscheidung „eigene Dorf-Belegung“). Dafür: Ortsanzeige (`world`) mit Ortsname, Tageszeit und Wetter oben links unter dem
 * Menüknopf, Minikarte mit Tischen, Orten und Toren, Ereignisband für Tisch, Portal und Ort in der Nähe, Reaktionen und drei
 * Daumenknöpfe (Springen, Benutzen, Hinsetzen). Schwarzes Brett, „Heute im Dorf“, Tischliste und Schutzblase öffnet die
 * Web-App als Fenster aus dem Weltmenü (Abschnitt „Diese Welt“) bzw. dem Leuteband.
 */
export const DORF_HUD: HudSpec = {
  world: 'dorf',
  items: [],
  categories: [],
  containers: [],
  hotbars: [],
  actions: [
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use', worldInput: 'jump' },
    // Benutzen (Tür, Zauntor, Falltür): steht im Ereignisband, sobald man auf so einen Block schaut.
    { id: 'benutzen', label: 'Benutzen', verb: 'Benutzen', icon: { kind: 'glyph', name: 'hand' }, group: 'use', prompt: true },
    { id: 'sitzen', label: 'Hinsetzen oder aufstehen', verb: 'Hinsetzen', icon: { kind: 'glyph', name: 'flamme' }, group: 'social', prompt: true },
    { id: 'tisch', label: 'Tischspiel öffnen', verb: 'Tischspiel', icon: { kind: 'glyph', name: 'wuerfel' }, group: 'social', prompt: true },
    { id: 'radial', label: 'Reaktionen', verb: 'Reaktionen', icon: { kind: 'glyph', name: 'winken' }, group: 'social' },
    { id: 'map', label: 'Karte', verb: 'Karte', icon: { kind: 'glyph', name: 'landkarte' }, group: 'view' },
    { id: 'menu', label: 'Weltmenü', verb: 'Menü', icon: { kind: 'glyph', name: 'menue' }, group: 'menu' },
  ],
  // `M` öffnet die Karte, am Controller Steuerkreuz hoch (im Dorf gibt es keinen Modus, der es belegt); Hinsetzen auf `E` bzw.
  // Steuerkreuz links, Tischspiel auf `T` bzw. Steuerkreuz rechts, Benutzen auf `O` bzw. Select, Reaktionen auf `G` bzw. Steuerkreuz runter.
  bindings: [
    { action: 'map', device: 'keyboard', input: 'key:KeyM' },
    { action: 'map', device: 'gamepad', input: 'pad:dpad-up' },
    { action: 'benutzen', device: 'keyboard', input: 'key:KeyO' },
    { action: 'benutzen', device: 'gamepad', input: 'pad:select' },
    { action: 'tisch', device: 'keyboard', input: 'key:KeyT' },
    { action: 'tisch', device: 'gamepad', input: 'pad:dpad-right' },
    { action: 'sitzen', device: 'keyboard', input: 'key:KeyE' },
    { action: 'sitzen', device: 'gamepad', input: 'pad:dpad-left' },
  ],
  modes: [{ id: 'laufen', label: 'Laufen', touchActions: ['jump', 'benutzen', 'sitzen'], pointer: 'locked', crosshair: 'dot', dpad: 'hud' }],
  // Questanzeige (G5 #1970): oben Mitte; auf dem Handy quer steht sie in der Kopfreihe neben dem Menüknopf, damit Minikarte und Leuteband Platz behalten.
  layouts: [
    {
      form: 'phone-landscape',
      places: DEFAULT_LAYOUTS['phone-landscape']!.places.flatMap((place) => {
        if (place.widget === 'world') return [{ ...place, dx: 0.37, dy: 0 }, place];
        if (place.widget === 'goal') return [{ ...place, dx: 0.22 }, place];
        return [place];
      }),
    } satisfies HudLayout,
  ],
  widgets: ['goal', 'crosshair', 'feed', 'minimap', 'touchMove', 'touchLook', 'touchActions', 'menuButton', 'world', 'radialButton', 'keyLegend', 'people'],
  menu: { sections: ['back', 'view', 'layout', 'room', 'restart', 'world'] },
  transfer: [],
  allowDrop: false,
};

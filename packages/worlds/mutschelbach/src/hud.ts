import { DEFAULT_LAYOUTS, minimapAtEdge, type HudSpec } from '@brett-und-blatt/hud/light';

/*
 * HUD von Mutschelbach als Daten (Lobby-Umbau #2161, nach dem Muster des Dorfs, HUD-Vorhaben #1964): ein Treffpunkt ohne Beutel,
 * Leiste und Bauen. Weltmenü oben links (mit Schnellreise zu den Stadtteilen), Leuteband oben rechts, Ortsanzeige, Minikarte mit
 * Vierteln, Tischen und Portalen, Ereignisband, Sagen-und-Gesten-Rad. Touch: Stick, Ziehen zum Umsehen, drei Daumenknöpfe
 * (Springen, Rennen, Benutzen; im Glockenlauf statt Benutzen „Ducken“) und der Ansicht-Knopf. Controller wie in allen Welten (#1964): LT Benutzen, RT Haupthandlung, L3 Rennen, Select Karte, Steuerkreuz runter Sagen und Gesten (das Steuerkreuz bewegt hier nicht).
 */
export const MUTSCHEL_HUD: HudSpec = {
  world: 'mutschelbach',
  items: [],
  categories: [],
  containers: [],
  hotbars: [],
  actions: [
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use', worldInput: 'jump' },
    { id: 'sprint', label: 'Rennen', verb: 'Rennen', icon: { kind: 'glyph', name: 'vorspulen' }, group: 'use', worldInput: 'sprint' },
    // Benutzen: Tisch, Portal oder Ort in der Nähe (steht im Ereignisband und im Panel).
    { id: 'benutzen', label: 'Benutzen', verb: 'Benutzen', icon: { kind: 'glyph', name: 'hand' }, group: 'use', prompt: true },
    // Der zweite Knopf der Ortstafel, etwa „Andere Pflanze“ am leeren Beet.
    { id: 'wahl', label: 'Zweite Wahl', verb: 'Zweite Wahl', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use' },
    // Ansicht: Ich, normal, weit (Taste C, Steuerkreuz hoch); Mausrad und zwei Finger zoomen stufenlos.
    { id: 'mode', label: 'Ansicht', verb: 'Ansicht', icon: { kind: 'glyph', name: 'kamera' }, group: 'view' },
    // Nur im Wasser (Modus „schwimmen“): hinunter mit der Duck-Taste, hinauf mit Springen.
    { id: 'tauchen', label: 'Tauchen', verb: 'Tauchen', icon: { kind: 'glyph', name: 'pfeil-runter' }, group: 'use' },
    // Glockenlauf (Modus „parcours“): solange gehalten geduckt; beim Rennen gibt das eine Rolle.
    { id: 'ducken', label: 'Ducken', verb: 'Ducken', icon: { kind: 'glyph', name: 'pfeil-runter' }, group: 'use' },
    // Minigolf-Park (Modus „golf“): halten lädt auf, loslassen schlägt.
    { id: 'schlag', label: 'Schlagen', verb: 'Schlagen', icon: { kind: 'glyph', name: 'golfloch' }, group: 'use', worldInput: 'primary' },
    { id: 'radial', label: 'Sagen und Gesten', verb: 'Sagen', icon: { kind: 'glyph', name: 'winken' }, group: 'social' },
    { id: 'map', label: 'Karte', verb: 'Karte', icon: { kind: 'glyph', name: 'landkarte' }, group: 'view' },
    { id: 'menu', label: 'Weltmenü', verb: 'Menü', icon: { kind: 'glyph', name: 'menue' }, group: 'menu' },
  ],
  bindings: [
    { action: 'benutzen', device: 'keyboard', input: 'key:KeyE' },
    { action: 'wahl', device: 'keyboard', input: 'key:KeyR' },
    { action: 'wahl', device: 'gamepad', input: 'pad:dpad-right' },
    // Am Touch tippt man den Knopf in der Ortstafel, in der Brille steht er unter „Mehr“.
    { action: 'wahl', device: 'touch', input: 'touch:action-b' },
    { action: 'wahl', device: 'xr-controller', input: 'xr:b' },
    { action: 'wahl', device: 'xr-hand', input: 'hand:pinch-left' },
    { action: 'sprint', device: 'keyboard', input: 'key:ShiftLeft' },
    { action: 'sprint', device: 'gamepad', input: 'pad:l3' },
    { action: 'tauchen', device: 'keyboard', input: 'key:KeyZ', modes: ['schwimmen'] },
    { action: 'tauchen', device: 'gamepad', input: 'pad:b', modes: ['schwimmen'] },
    { action: 'ducken', device: 'keyboard', input: 'key:KeyZ', modes: ['parcours'] },
    { action: 'ducken', device: 'gamepad', input: 'pad:b', modes: ['parcours'] },
    { action: 'schlag', device: 'keyboard', input: 'key:Space', modes: ['golf'] },
    { action: 'schlag', device: 'mouse', input: 'mouse:left', modes: ['golf'] },
    { action: 'schlag', device: 'gamepad', input: 'pad:rt', modes: ['golf'] },
    // In der Brille schlägt auch der Schwung mit dem Schläger in der Hand.
    { action: 'schlag', device: 'xr-controller', input: 'xr:right-trigger', modes: ['golf'] },
  ],
  modes: [
    { id: 'laufen', label: 'Laufen', touchActions: ['jump', 'sprint', 'benutzen'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
    { id: 'schwimmen', label: 'Schwimmen', touchActions: ['jump', 'tauchen', 'benutzen'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
    // Im Parcours steht „Ducken“ auf dem dritten Daumenknopf; benutzt wird dort über die Ortstafel.
    { id: 'parcours', label: 'Parcours', touchActions: ['jump', 'sprint', 'ducken'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
    { id: 'golf', label: 'Minigolf', touchActions: ['schlag', 'benutzen'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
  ],
  widgets: ['feed', 'minimap', 'touchMove', 'touchActions', 'menuButton', 'world', 'modeButton', 'radialButton', 'keyLegend', 'people', 'run', 'result'],
  menu: { sections: ['back', 'view', 'touch', 'layout', 'room', 'world'] },
  // Handy quer: Ortsanzeige in der Kopfreihe neben dem Menüknopf, darunter am linken Rand die Minikarte statt neben der Bildmitte.
  // Die Landkarte ist mindestens 96 px groß (`LandMinikarte`), deshalb bekommt sie hier auch so viel Platz.
  layouts: [
    {
      form: 'phone-landscape',
      places: minimapAtEdge(DEFAULT_LAYOUTS['phone-landscape']!.places).map((place) => {
        if (place.widget === 'world') return { ...place, dx: 0.37, dy: 0 };
        if (place.widget === 'minimap') return { ...place, scale: 96 / 72 };
        return place;
      }),
    },
  ],
  // Ducken liegt auf Z, am Controller auf B (#1831); im Wasser heißt es Tauchen.
  crouch: true,
  transfer: [],
  allowDrop: false,
};

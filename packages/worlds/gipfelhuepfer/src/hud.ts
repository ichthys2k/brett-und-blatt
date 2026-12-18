import type { HudSpec } from '@brett-und-blatt/hud/light';

/*
 * HUD von Gipfelhüpfer als Daten (HUD-Vorhaben #1802, H1 #1804; Spezifikation docs/spiele/hud-inventar.md, 6 und 7.2).
 * Kein Inventar, keine Leiste, ein Modus: Zielanzeige (Gipfel, Laufzeit), Statusleiste (Sterne) und Ereignisband. Die Probe
 * zeigt, dass das HUD einer Welt ohne Inventar nichts aufzwingt. Kamera wechseln liegt auf Rechtsklick, `R` und `V`.
 */
export const GIPFEL_HUD: HudSpec = {
  world: 'gipfelhuepfer',
  items: [],
  categories: [],
  containers: [],
  hotbars: [],
  actions: [
    { id: 'use', label: 'Aktion', verb: 'Aktion', icon: { kind: 'glyph', name: 'hand' }, group: 'use', worldInput: 'primary' },
    { id: 'secondary', label: 'Kamera wechseln', verb: 'Kamera', icon: { kind: 'glyph', name: 'augen' }, group: 'view', worldInput: 'secondary' },
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use', worldInput: 'jump' },
  ],
  bindings: [{ action: 'secondary', device: 'keyboard', input: 'key:KeyV' }],
  modes: [{ id: 'laufen', label: 'Laufen', touchActions: ['jump', 'use', 'secondary'], pointer: 'free', crosshair: 'none', dpad: 'move' }],
  widgets: ['goal', 'status', 'feed', 'touchMove', 'touchActions'],
  transfer: [],
  allowDrop: false,
};

import type { HudSpec } from '@brett-und-blatt/hud/light';

/*
 * HUD des Rumpelpfads als Daten (HUD-Vorhaben #1964, G3 #1968; Spezifikation docs/spiele/hud-inventar.md, Abschnitt 10,
 * Zielbild docs/spiele/hud-genres.md). Hindernisrennen: kein Inventar, keine Leiste, ein Modus. Oben links Weltmenü, oben
 * rechts Leuteband, oben in der Mitte die Laufleiste (eigene Zeit, Rastplätze, Meter bis ins Ziel, Sterne, eigene Bestzeit), am Ende die
 * Ergebniskarte mit eigener Zeit, Sternen und – im Raum – der Teamsumme. Keine Rangliste: Namen stehen in Beitrittsreihenfolge,
 * nie nach Zeit. Springen und Hecht liegen als Daumenknöpfe unten rechts, der Blick-Stick nur in der Verfolger-Kamera.
 */
export const RUMPEL_HUD: HudSpec = {
  world: 'rumpelpfad',
  items: [],
  categories: [],
  containers: [],
  hotbars: [],
  actions: [
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use', worldInput: 'jump' },
    { id: 'hecht', label: 'Hecht', verb: 'Hecht', icon: { kind: 'glyph', name: 'vorspulen' }, group: 'use', worldInput: 'action' },
  ],
  bindings: [],
  modes: [{ id: 'laufen', label: 'Laufen', touchActions: ['jump', 'hecht'], pointer: 'free', crosshair: 'none', dpad: 'move' }],
  widgets: ['run', 'result', 'touchMove', 'touchLook', 'touchActions', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'figure', 'touch', 'layout', 'room', 'restart', 'world'] },
  // Ducken liegt auf Z, am Controller auf B und als Knopf „Ducken“ (Duck-Taste in den Welten, #1831).
  crouch: true,
  transfer: [],
  allowDrop: false,
};

/** Richtzeit der Strecke (ms): bis dahin drei Sterne, bis zum 1,4-Fachen zwei, sonst einer. */
export const RUMPEL_PAR_MS = 85_000;
/** Sterne je Lauf. */
export const RUMPEL_STARS = 3;
/**
 * Schlüssel der eigenen Bestzeit (`brett-und-blatt:bestzeiten`). Seit dem Umbau vom 24.12.2026 (Kugelbahnen, 355 m statt
 * 230 m) sind Zeiten der alten Strecke nicht vergleichbar; sie bleiben unter `rumpelpfad` unangetastet liegen.
 */
export const RUMPEL_BEST_KEY = 'rumpelpfad-2';
/** Bestzeit der früheren, kürzeren Strecke. Wird nur noch gelesen und angezeigt, nie geändert. */
export const RUMPEL_OLD_BEST_KEY = 'rumpelpfad';

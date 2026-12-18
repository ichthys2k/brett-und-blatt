import type { HudSpec, ItemDef, RecipeDef } from '@brett-und-blatt/hud/light';
import { VOXEL_BLOCK_DEFS } from '@brett-und-blatt/welt3d/light';

/*
 * HUD von Klötzchenland als Daten (HUD-Vorhaben #1802, H0 #1803; Spezifikation docs/spiele/hud-inventar.md, 6 und 7.1).
 * Ein Zählbeutel (`pouch`, Entscheidung 2), eine Leiste aus virtuellen Plätzen, die aus dem Beutel zählen, sechs kleine
 * Rezepte. `kreislauf.ts` rechnet über diese Tabelle und `@brett-und-blatt/hud/light`; die Oberfläche zieht in H1 um.
 * H4 (#1807): Basteln über das Rezeptbuch, im Raum zusätzlich die gemeinsame Kiste (`kiste.ts`).
 */

/** Schlüssel der Fundstücke: Blockschlüssel plus `zweig`. */
export type ItemKey =
  | 'gras'
  | 'erde'
  | 'stein'
  | 'holz'
  | 'pflaster'
  | 'fachwerk'
  | 'dachziegel'
  | 'laub'
  | 'zweig'
  | 'sand'
  | 'schnee'
  | 'planken'
  | 'backstein'
  | 'glas'
  | 'erz'
  | 'eis'
  | 'pilz'
  | 'band'
  | 'leiter';

const swatch = (key: string, fallback: string) => ({ kind: 'swatch' as const, color: VOXEL_BLOCK_DEFS.find((b) => b.key === key)?.handColor ?? fallback });

function item(id: ItemKey, name: string, category: 'natur' | 'gebaut', text: string, color = '#8a6a48'): ItemDef & { id: ItemKey } {
  return { id, name, category, text, icon: swatch(id, color), maxStack: 99, tags: id === 'zweig' ? ['zutat'] : ['block'] };
}

/** Fundstücke in der Reihenfolge des Beutels. */
export const KLOETZCHEN_ITEMS: readonly (ItemDef & { id: ItemKey })[] = [
  item('gras', 'Gras', 'natur', 'Ein Block Wiese.'),
  item('erde', 'Erde', 'natur', 'Bleibt übrig, wenn du Gras oder Erde abbaust.'),
  item('stein', 'Stein', 'natur', 'Fester Fels.'),
  item('holz', 'Holz', 'natur', 'Aus Baumstämmen; daraus werden Planken und Fachwerk.'),
  item('pflaster', 'Pflaster', 'gebaut', 'Bleibt übrig, wenn du Stein abbaust.'),
  item('fachwerk', 'Fachwerk', 'gebaut', 'Wand für dein Häuschen, gebastelt aus Holz und Pflaster.'),
  item('dachziegel', 'Dach', 'gebaut', 'Dachziegel, gebastelt aus Erde und einem Zweig.'),
  item('laub', 'Laub', 'natur', 'Blätter aus der Baumkrone.'),
  item('zweig', 'Zweig', 'natur', 'Steckt manchmal im Laub.', '#7a5230'),
  item('sand', 'Sand', 'natur', 'Daraus wird Glas.'),
  item('schnee', 'Schnee', 'natur', 'Weiß und kühl.'),
  item('planken', 'Planken', 'gebaut', 'Gesägtes Holz.'),
  item('backstein', 'Backstein', 'gebaut', 'Gebrannte Erde mit Pflaster.'),
  item('glas', 'Glas', 'gebaut', 'Durchsichtig, aus Sand.'),
  item('erz', 'Erz', 'natur', 'Glänzt im Fels.'),
  item('eis', 'Eis', 'gebaut', 'Rutschig wie ein zugefrorener Teich, aus Schnee gebastelt.', '#a8d8f0'),
  item('pilz', 'Sprungpilz', 'gebaut', 'Federt dich hoch hinaus; mit gedrückter Sprungtaste noch höher.', '#d9503f'),
  item('band', 'Förderband', 'gebaut', 'Trägt dich weiter, in die Richtung, in die du beim Setzen schaust.', '#6e6a74'),
  item('leiter', 'Leiterblock', 'gebaut', 'Davorstehen und nach vorn steuern: du kletterst hoch.', '#b98a52'),
];

export const KLOETZCHEN_RECIPES: readonly RecipeDef[] = [
  { id: 'fachwerk', name: 'Fachwerk', needs: [{ item: 'holz', count: 1 }, { item: 'pflaster', count: 1 }], makes: [{ item: 'fachwerk', count: 2 }] },
  { id: 'dach', name: 'Dach', needs: [{ item: 'erde', count: 2 }, { item: 'zweig', count: 1 }], makes: [{ item: 'dachziegel', count: 2 }] },
  { id: 'planken', name: 'Planken', needs: [{ item: 'holz', count: 1 }], makes: [{ item: 'planken', count: 2 }] },
  { id: 'backstein', name: 'Backstein', needs: [{ item: 'erde', count: 2 }, { item: 'pflaster', count: 1 }], makes: [{ item: 'backstein', count: 2 }] },
  { id: 'glas', name: 'Glas', needs: [{ item: 'sand', count: 3 }], makes: [{ item: 'glas', count: 2 }] },
  { id: 'eis', name: 'Eis', needs: [{ item: 'schnee', count: 3 }], makes: [{ item: 'eis', count: 2 }] },
  { id: 'pilz', name: 'Sprungpilz', needs: [{ item: 'laub', count: 2 }, { item: 'erde', count: 1 }], makes: [{ item: 'pilz', count: 1 }] },
  { id: 'band', name: 'Förderband', needs: [{ item: 'planken', count: 2 }, { item: 'pflaster', count: 1 }], makes: [{ item: 'band', count: 2 }] },
  { id: 'leiter', name: 'Leiterblock', needs: [{ item: 'planken', count: 2 }, { item: 'zweig', count: 1 }], makes: [{ item: 'leiter', count: 2 }] },
  { id: 'rasen', name: 'Rasen', needs: [{ item: 'erde', count: 1 }, { item: 'zweig', count: 1 }], makes: [{ item: 'gras', count: 2 }] },
];

/** Kennung des Zählbeutels. */
export const BEUTEL_ID = 'beutel';
/** Gemeinsame Kiste im Raum (H4 #1807): feste Plätze, die Raumleitung entscheidet (`authority: 'host'`). */
export const KISTE_ID = 'kiste';
export const KISTE_SIZE = 12;

export const KLOETZCHEN_HUD: HudSpec = {
  world: 'kloetzchenland',
  items: KLOETZCHEN_ITEMS,
  categories: [
    { id: 'natur', label: 'Funde' },
    { id: 'gebaut', label: 'Gebastelt' },
  ],
  containers: [
    { id: BEUTEL_ID, label: 'Beutel', form: 'pouch', size: KLOETZCHEN_ITEMS.length, authority: 'local' },
    { id: KISTE_ID, label: 'Gemeinsame Kiste', form: 'grid', size: KISTE_SIZE, authority: 'host' },
  ],
  hotbars: [
    {
      id: 'leiste',
      label: 'Blockauswahl',
      slots: (['holz', 'planken', 'fachwerk', 'dachziegel', 'pflaster', 'backstein', 'glas', 'erde', 'sand'] as const).map((id) => ({ kind: 'item' as const, item: id })),
      counts: [BEUTEL_ID],
      editable: true,
    },
  ],
  recipes: KLOETZCHEN_RECIPES,
  actions: [
    { id: 'use', label: 'Abbauen', verb: 'Abbauen', icon: { kind: 'glyph', name: 'werkzeug' }, group: 'use', worldInput: 'primary', hold: true },
    { id: 'secondary', label: 'Setzen', verb: 'Setzen', icon: { kind: 'glyph', name: 'mauer' }, group: 'build', worldInput: 'secondary' },
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use', worldInput: 'jump' },
    { id: 'hecht', label: 'Hecht', verb: 'Hecht', icon: { kind: 'glyph', name: 'vorspulen' }, group: 'use', worldInput: 'action' },
    { id: 'bag', label: 'Beutel', verb: 'Beutel', icon: { kind: 'glyph', name: 'rucksack' }, group: 'inventory' },
    { id: 'mode', label: 'Laufen oder Bauen', verb: 'Modus', icon: { kind: 'glyph', name: 'kreislauf' }, group: 'view' },
    { id: 'drehen', label: 'Vorlage drehen', verb: 'Drehen', icon: { kind: 'glyph', name: 'wiederholen' }, group: 'build', prompt: true },
    { id: 'tisch', label: 'Tischspiel öffnen', verb: 'Tischspiel', icon: { kind: 'glyph', name: 'wuerfel' }, group: 'social', prompt: true },
    { id: 'sitzen', label: 'Hinsetzen oder aufstehen', verb: 'Hinsetzen', icon: { kind: 'glyph', name: 'flamme' }, group: 'social', prompt: true },
    { id: 'radial', label: 'Reaktionen', verb: 'Reaktionen', icon: { kind: 'glyph', name: 'winken' }, group: 'social' },
    { id: 'menu', label: 'Einstellungen', verb: 'Menü', icon: { kind: 'glyph', name: 'menue' }, group: 'menu' },
  ],
  // Belegung (H2 #1805): `B` Beutel, `C` (und `K`) Modus, `G` Reaktionen, `R` bleibt Setzen; die Vorlage dreht `V` (früher `R`,
  // das dreifach belegt war: Setzen, Reaktionen, Drehen). `X` und Gamepad-X sind der Hecht (Bewegung hat Vorrang, #1822),
  // Abbauen liegt am Controller auf RT, Setzen auf LT. Am Controller bedient das Steuerkreuz das HUD (`dpad: 'hud'`):
  // hoch Modus, runter Reaktionen, links Drehen (Modus „bauen“) bzw. Hinsetzen (Modus „laufen“, L5), rechts Tischspiel.
  bindings: [
    { action: 'mode', device: 'keyboard', input: 'key:KeyK' },
    { action: 'drehen', device: 'keyboard', input: 'key:KeyV', modes: ['bauen'] },
    { action: 'drehen', device: 'gamepad', input: 'pad:dpad-left', modes: ['bauen'] },
    { action: 'tisch', device: 'keyboard', input: 'key:KeyT' },
    { action: 'tisch', device: 'gamepad', input: 'pad:dpad-right' },
    // Sitzplätze am Lagerfeuer (L5 #1872): `E`, am Controller Steuerkreuz links (im Modus „bauen“ dreht es die Vorlage).
    { action: 'sitzen', device: 'keyboard', input: 'key:KeyE' },
    { action: 'sitzen', device: 'gamepad', input: 'pad:dpad-left', modes: ['laufen'] },
  ],
  // Drei Daumenknöpfe je Modus (wie die Bühne vor der HUD-Aufstellung): „laufen“ Springen, Hecht, Abbauen; „bauen“
  // Springen, Setzen, Abbauen. Tischspiel und Drehen stehen als Knopf im Ereignisband, sobald sie möglich sind.
  modes: [
    { id: 'laufen', label: 'Laufen', hotbar: 'leiste', touchActions: ['jump', 'hecht', 'use'], pointer: 'locked', crosshair: 'dot', dpad: 'hud' },
    { id: 'bauen', label: 'Bauen', hotbar: 'leiste', touchActions: ['jump', 'secondary', 'use'], pointer: 'locked', crosshair: 'dot', dpad: 'hud' },
  ],
  widgets: ['hotbar', 'goal', 'crosshair', 'feed', 'touchMove', 'touchLook', 'touchActions', 'bagButton', 'modeButton', 'menuButton', 'radialButton', 'keyLegend'],
  // Schnellverschieben zwischen Beutel und gemeinsamer Kiste (nur im Raum sichtbar); allein legt „Rüberlegen“ auf die Leiste.
  transfer: [
    { from: BEUTEL_ID, to: [KISTE_ID] },
    { from: KISTE_ID, to: [BEUTEL_ID] },
  ],
  allowDrop: false,
};

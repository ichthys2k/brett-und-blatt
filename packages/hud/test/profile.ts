import type { ActionDef, HudIcon, HudSpec, ItemDef, PadException } from '../src/light';

/*
 * Genre-Profile aus Abschnitt 6 der Spezifikation (docs/spiele/hud-inventar.md) als geprüfte Beispiel-HudSpecs (H5 #1808).
 * Jedes Profil besteht `hudContractChecks` (profile.test.ts) und dient neuen Welten als Vorlage: Jump'n'Run, Bauen, Aufbau,
 * Rollenspiel, Fabrik, Zielspiel und Echtzeitstrategie. Alle bleiben gewaltfrei (Leitplanke 5): Das Zielspiel spritzt
 * Wasser und Farbe, die Strategie schickt Helfer zum Sammeln und Bringen.
 */

const glyph = (name: string): HudIcon => ({ kind: 'glyph', name });
const swatch = (color: string): HudIcon => ({ kind: 'swatch', color });

/** Bewegung, die fast jede Welt braucht (Springen, Hecht); Benutzen und Sekundär mit eigenem Namen. */
const MOVE: readonly ActionDef[] = [
  { id: 'jump', label: 'Springen', verb: 'Springen', icon: glyph('pfeil-lang'), group: 'use', worldInput: 'jump' },
  { id: 'hecht', label: 'Hecht', verb: 'Hecht', icon: glyph('vorspulen'), group: 'use', worldInput: 'action' },
];
const use = (label: string, icon = 'hand'): ActionDef => ({ id: 'use', label, verb: label.length <= 12 ? label : label.slice(0, 12), icon: glyph(icon), group: 'use', worldInput: 'primary' });
const secondary = (label: string, icon = 'augen'): ActionDef => ({ id: 'secondary', label, verb: label.length <= 12 ? label : label.slice(0, 12), icon: glyph(icon), group: 'view', worldInput: 'secondary' });
const BAG: ActionDef = { id: 'bag', label: 'Beutel', verb: 'Beutel', icon: glyph('rucksack'), group: 'inventory' };
const MODE = (label: string): ActionDef => ({ id: 'mode', label, verb: 'Modus', icon: glyph('kreislauf'), group: 'view' });
const RADIAL: ActionDef = { id: 'radial', label: 'Reaktionen', verb: 'Reaktionen', icon: glyph('winken'), group: 'social' };
const MAP: ActionDef = { id: 'map', label: 'Karte', verb: 'Karte', icon: glyph('landkarte'), group: 'view' };

const item = (id: string, name: string, category: string, icon: HudIcon, maxStack = 99, extra: Partial<ItemDef> = {}): ItemDef => ({ id, name, category, icon, maxStack, ...extra });

/** Jump'n'Run (wie Gipfelhüpfer): kein Inventar, keine Leiste; Ziel, Sterne, Ereignisband. Kleinstes HUD. */
export const PROFILE_JUMP: HudSpec = {
  world: 'profil-huepfen',
  items: [],
  categories: [],
  containers: [],
  hotbars: [],
  actions: [use('Aktion'), secondary('Kamera wechseln'), ...MOVE, RADIAL],
  bindings: [{ action: 'radial', device: 'gamepad', input: 'pad:y' }],
  modes: [{ id: 'laufen', label: 'Laufen', touchActions: ['jump', 'hecht', 'use'], pointer: 'free', crosshair: 'none', dpad: 'move' }],
  widgets: ['goal', 'status', 'feed', 'touchMove', 'touchLook', 'touchActions', 'radialButton', 'keyLegend', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'layout', 'room', 'restart'] },
  transfer: [],
  allowDrop: false,
};

const BLOCKS: ItemDef[] = [
  item('holz', 'Holz', 'rohstoff', swatch('#a0703c')),
  item('stein', 'Stein', 'rohstoff', swatch('#8a8a8a')),
  item('planken', 'Planken', 'baustoff', swatch('#c89a5a')),
  item('glas', 'Glas', 'baustoff', swatch('#bfe6f5')),
];

/** Bauen (wie Klötzchenland): Zählbeutel, Leiste aus virtuellen Plätzen, Rezeptbuch, Fadenkreuz, Modus „bauen“. */
export const PROFILE_BUILD: HudSpec = {
  world: 'profil-bauen',
  items: BLOCKS,
  categories: [
    { id: 'rohstoff', label: 'Rohstoffe' },
    { id: 'baustoff', label: 'Baustoffe' },
  ],
  containers: [{ id: 'beutel', label: 'Beutel', form: 'pouch', size: 0, authority: 'local' }],
  hotbars: [{ id: 'leiste', label: 'Blockauswahl', slots: BLOCKS.map((b) => ({ kind: 'item' as const, item: b.id })), counts: ['beutel'], editable: true }],
  recipes: [
    { id: 'planken', name: 'Planken', needs: [{ item: 'holz', count: 1 }], makes: [{ item: 'planken', count: 4 }] },
    { id: 'glas', name: 'Glas', needs: [{ item: 'stein', count: 2 }], makes: [{ item: 'glas', count: 1 }] },
  ],
  actions: [use('Abbauen', 'werkzeug'), { ...secondary('Setzen', 'mauer'), group: 'build' }, ...MOVE, BAG, MODE('Laufen oder Bauen'), RADIAL],
  bindings: [],
  modes: [
    { id: 'laufen', label: 'Laufen', hotbar: 'leiste', touchActions: ['jump', 'hecht', 'use'], pointer: 'locked', crosshair: 'dot', dpad: 'hud' },
    { id: 'bauen', label: 'Bauen', hotbar: 'leiste', touchActions: ['jump', 'secondary', 'use'], pointer: 'locked', crosshair: 'dot', dpad: 'hud' },
  ],
  widgets: ['hotbar', 'goal', 'crosshair', 'feed', 'touchMove', 'touchLook', 'touchActions', 'bagButton', 'modeButton', 'radialButton', 'keyLegend', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'layout', 'room', 'restart'] },
  transfer: [],
  allowDrop: false,
};

/** Aufbau (wie Brezelbach 3D): kein Beutel, Bauwerke als Befehle auf einer Befehlskarte, Sterne als Statusleiste, Minikarte. */
export const PROFILE_SETTLE: HudSpec = {
  world: 'profil-aufbau',
  items: [],
  categories: [],
  containers: [],
  hotbars: [],
  actions: [
    use('Bauen'),
    secondary('Ansicht drehen', 'wiederholen'),
    ...MOVE,
    MAP,
    { id: 'bau-haus', label: 'Haus', verb: 'Haus', icon: glyph('burg'), group: 'build' },
    { id: 'bau-baum', label: 'Baum', verb: 'Baum', icon: glyph('blatt'), group: 'build' },
    { id: 'bau-weg', label: 'Weg', verb: 'Weg', icon: glyph('weg'), group: 'build' },
    { id: 'bau-brunnen', label: 'Brunnen', verb: 'Brunnen', icon: glyph('becher'), group: 'build' },
    { id: 'abreissen', label: 'Abreißen', verb: 'Abreißen', icon: glyph('papierkorb'), group: 'build' },
  ],
  commandCards: [
    {
      id: 'baukasten',
      label: 'Baukasten',
      pages: [
        { id: 'haeuser', label: 'Häuser', commands: ['bau-haus', 'bau-brunnen'] },
        { id: 'natur', label: 'Natur und Wege', commands: ['bau-baum', 'bau-weg'] },
        { id: 'werkzeug', label: 'Werkzeug', commands: ['abreissen'] },
      ],
    },
  ],
  bindings: [],
  modes: [
    { id: 'bauen', label: 'Bauansicht', commandCard: 'baukasten', touchActions: ['jump', 'hecht', 'secondary'], pointer: 'free', crosshair: 'none', dpad: 'move' },
    { id: 'spazieren', label: 'Spaziergang', commandCard: 'baukasten', touchActions: ['jump', 'hecht', 'secondary'], pointer: 'free', crosshair: 'none', dpad: 'move' },
  ],
  widgets: ['commandCard', 'status', 'feed', 'minimap', 'touchMove', 'touchActions', 'keyLegend', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'layout', 'room', 'restart'] },
  transfer: [],
  allowDrop: false,
};

/** Rollenspiel: Beutel mit festen Plätzen, Ausrüstung mit Filter, Leiste = erste Zeile des Beutels, Auftragsgegenstand `keep`. */
export const PROFILE_RPG: HudSpec = {
  world: 'profil-rollenspiel',
  items: [
    item('apfel', 'Apfel', 'essen', glyph('blatt'), 20, { plural: 'Äpfel', text: 'Gibt Ausdauer zurück.' }),
    item('laterne', 'Laterne', 'ausruestung', glyph('gluehbirne'), 1, { tags: ['ausruestung'] }),
    item('stiefel', 'Wanderstiefel', 'ausruestung', glyph('gehen'), 1, { tags: ['ausruestung'] }),
    item('brief', 'Brief an die Müllerin', 'auftrag', glyph('brief-eingang'), 1, { keep: true }),
    item('muenze', 'Muschel', 'tausch', glyph('scheibe'), 999, { plural: 'Muscheln', text: 'Wird am Stand getauscht.' }),
  ],
  categories: [
    { id: 'essen', label: 'Essen' },
    { id: 'ausruestung', label: 'Ausrüstung' },
    { id: 'auftrag', label: 'Aufträge' },
    { id: 'tausch', label: 'Tauschware' },
  ],
  containers: [
    { id: 'beutel', label: 'Beutel', form: 'grid', size: 20, authority: 'local' },
    { id: 'ausruestung', label: 'Ausrüstung', form: 'grid', size: 4, accepts: ['ausruestung'], authority: 'local' },
  ],
  hotbars: [
    {
      id: 'leiste',
      label: 'Schnellplätze',
      slots: Array.from({ length: 5 }, (_, index) => ({ kind: 'real' as const, ref: { container: 'beutel', index } })),
      editable: true,
    },
  ],
  actions: [use('Benutzen'), secondary('Reden', 'sprechblase'), ...MOVE, BAG, MODE('Laufen oder Reden'), MAP, RADIAL],
  bindings: [],
  modes: [
    { id: 'laufen', label: 'Laufen', hotbar: 'leiste', touchActions: ['jump', 'hecht', 'use'], pointer: 'locked', crosshair: 'dot', dpad: 'hud' },
    { id: 'reden', label: 'Reden', hotbar: 'leiste', touchActions: ['jump', 'secondary', 'use'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
  ],
  // Viele Bausteine: am Handy kein Blick-Stick, Umsehen durch Wischen (wie Brezelbach 3D), damit quer alles Platz hat.
  widgets: ['hotbar', 'status', 'goal', 'feed', 'minimap', 'touchMove', 'touchActions', 'bagButton', 'modeButton', 'radialButton', 'keyLegend', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'layout', 'room', 'restart'] },
  transfer: [
    { from: 'beutel', to: ['ausruestung'] },
    { from: 'ausruestung', to: ['beutel'] },
  ],
  allowDrop: false,
};

/** Fabrik: Zählbeutel, je Maschine Eingang und Ausgang bei der Raumleitung, Rezepte mit Herstellungszeit, Befehlskarte. */
export const PROFILE_FACTORY: HudSpec = {
  world: 'profil-fabrik',
  items: [
    item('erz', 'Erz', 'rohstoff', swatch('#7a5c48')),
    item('kohle', 'Kohle', 'rohstoff', swatch('#333333')),
    item('barren', 'Barren', 'zwischen', swatch('#c9c9d1')),
    item('zahnrad', 'Zahnrad', 'teil', glyph('zahnrad')),
  ],
  categories: [
    { id: 'rohstoff', label: 'Rohstoffe' },
    { id: 'zwischen', label: 'Zwischenstufen' },
    { id: 'teil', label: 'Teile' },
  ],
  containers: [
    { id: 'beutel', label: 'Beutel', form: 'pouch', size: 0, authority: 'local' },
    { id: 'ofen:eingang', label: 'Ofen, Eingang', form: 'grid', size: 2, authority: 'host' },
    { id: 'ofen:ausgang', label: 'Ofen, Ausgang', form: 'grid', size: 1, authority: 'host' },
  ],
  stations: [{ id: 'ofen', label: 'Am Ofen' }],
  recipes: [
    { id: 'barren', name: 'Barren schmelzen', needs: [{ item: 'erz', count: 2 }, { item: 'kohle', count: 1 }], makes: [{ item: 'barren', count: 1 }], seconds: 4, station: 'ofen' },
    { id: 'zahnrad', name: 'Zahnrad', needs: [{ item: 'barren', count: 2 }], makes: [{ item: 'zahnrad', count: 1 }], seconds: 2 },
  ],
  hotbars: [{ id: 'leiste', label: 'Bauteile', slots: [{ kind: 'item', item: 'erz' }, { kind: 'item', item: 'kohle' }, { kind: 'item', item: 'barren' }, { kind: 'item', item: 'zahnrad' }], counts: ['beutel'], editable: true }],
  actions: [
    use('Abbauen', 'werkzeug'),
    { ...secondary('Setzen', 'mauer'), group: 'build' },
    ...MOVE,
    BAG,
    MODE('Laufen, Bauen, Leitungen'),
    MAP,
    { id: 'band', label: 'Förderband legen', verb: 'Band', icon: glyph('weg'), group: 'build' },
    { id: 'ofen', label: 'Ofen bauen', verb: 'Ofen', icon: glyph('flamme'), group: 'build' },
    { id: 'drehen', label: 'Drehen', verb: 'Drehen', icon: glyph('wiederholen'), group: 'build' },
  ],
  commandCards: [{ id: 'bauen', label: 'Maschinen', pages: [{ id: 'maschinen', label: 'Maschinen', commands: ['band', 'ofen', 'drehen'] }] }],
  bindings: [],
  modes: [
    { id: 'laufen', label: 'Laufen', hotbar: 'leiste', touchActions: ['jump', 'hecht', 'use'], pointer: 'locked', crosshair: 'dot', dpad: 'hud' },
    { id: 'bauen', label: 'Bauen', hotbar: 'leiste', commandCard: 'bauen', touchActions: ['jump', 'secondary', 'use'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
    { id: 'leitungen', label: 'Leitungen', commandCard: 'bauen', touchActions: ['secondary', 'use'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
  ],
  widgets: ['hotbar', 'commandCard', 'feed', 'minimap', 'touchMove', 'touchActions', 'bagButton', 'modeButton', 'keyLegend', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'layout', 'room', 'restart'] },
  transfer: [
    { from: 'beutel', to: ['ofen:eingang'] },
    { from: 'ofen:ausgang', to: ['beutel'] },
  ],
  allowDrop: false,
};

/** Zielspiel (gewaltfrei): Wasserspritze und Farbklecks auf Zielscheiben; Wasser und Farbe als Statusleisten. */
export const PROFILE_AIM: HudSpec = {
  world: 'profil-zielspiel',
  items: [
    item('spritze', 'Wasserspritze', 'werkzeug', glyph('becher'), 1, { text: 'Spritzt Wasser auf Zielscheiben und Blumen.' }),
    item('pinsel', 'Farbpinsel', 'werkzeug', glyph('palette'), 1, { text: 'Malt Farbkleckse auf die Scheiben.' }),
    item('wasser', 'Wasser', 'vorrat', swatch('#5aa9e6'), 999),
    item('farbe', 'Farbe', 'vorrat', swatch('#e6a05a'), 999),
  ],
  categories: [
    { id: 'werkzeug', label: 'Werkzeuge' },
    { id: 'vorrat', label: 'Vorrat' },
  ],
  containers: [
    { id: 'werkzeuge', label: 'Werkzeuge', form: 'grid', size: 4, authority: 'local' },
    { id: 'vorrat', label: 'Vorrat', form: 'pouch', size: 0, authority: 'local' },
  ],
  hotbars: [{ id: 'werkzeuge', label: 'Werkzeuge', slots: Array.from({ length: 4 }, (_, index) => ({ kind: 'real' as const, ref: { container: 'werkzeuge', index } })), editable: false }],
  actions: [use('Spritzen', 'becher'), secondary('Zielen', 'lupe'), ...MOVE, MODE('Laufen oder Zielen'), MAP],
  bindings: [],
  modes: [
    { id: 'laufen', label: 'Laufen', hotbar: 'werkzeuge', touchActions: ['jump', 'hecht', 'use'], pointer: 'locked', crosshair: 'dot', dpad: 'hud' },
    { id: 'zielen', label: 'Zielen', hotbar: 'werkzeuge', touchActions: ['jump', 'secondary', 'use'], pointer: 'locked', crosshair: 'target', dpad: 'hud' },
  ],
  widgets: ['hotbar', 'crosshair', 'status', 'feed', 'minimap', 'touchMove', 'touchLook', 'touchActions', 'modeButton', 'keyLegend', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'layout', 'room', 'restart'] },
  transfer: [],
  allowDrop: false,
};

/**
 * Echtzeitstrategie (wie die Probe in Sammelfieber): Helfer auswählen (Rahmen, Lasso, Kreis, Kontrollgruppen 1–5) und
 * schicken; Teamvorrat bei der Raumleitung, keine Leiste. Am Controller Kreisauswahl statt Rahmen.
 */
export const PROFILE_RTS: HudSpec = {
  world: 'profil-strategie',
  items: [
    item('beere', 'Beere', 'vorrat', glyph('punkt-rot'), 999, { plural: 'Beeren' }),
    item('holz', 'Holz', 'vorrat', swatch('#a0703c'), 999),
  ],
  categories: [{ id: 'vorrat', label: 'Vorrat' }],
  containers: [{ id: 'vorrat', label: 'Teamvorrat', form: 'pouch', size: 0, authority: 'host' }],
  hotbars: [],
  actions: [
    use('Winken', 'winken'),
    secondary('Ansicht wechseln', 'kamera'),
    ...MOVE,
    MODE('Laufen oder Befehlen'),
    MAP,
    { id: 'sammeln', label: 'Sammeln gehen', verb: 'Sammeln', icon: glyph('rucksack'), group: 'command' },
    { id: 'bringen', label: 'Zum Lager bringen', verb: 'Bringen', icon: glyph('kasten'), group: 'command' },
    { id: 'hingehen', label: 'Hingehen', verb: 'Hingehen', icon: glyph('zielflagge'), group: 'command' },
    { id: 'alle', label: 'Alle Helfer wählen', verb: 'Alle', icon: glyph('personen'), group: 'command' },
    { id: 'kreis', label: 'Helfer in der Nähe wählen', verb: 'Nähe', icon: glyph('kreis'), group: 'command' },
  ],
  commandCards: [{ id: 'befehle', label: 'Befehle', pages: [{ id: 'befehle', label: 'Befehle', commands: ['sammeln', 'bringen', 'hingehen', 'alle', 'kreis'] }] }],
  selection: { label: 'Helfer', unit: 'Helfer', groups: 5, circleRadius: 6, modes: ['befehlen'] },
  bindings: [
    { action: 'mode', device: 'gamepad', input: 'pad:lb', modes: ['laufen'] },
    { action: 'mode', device: 'gamepad', input: 'pad:lb', modes: ['befehlen'] },
    { action: 'kreis', device: 'gamepad', input: 'pad:rb', modes: ['befehlen'] },
    { action: 'alle', device: 'gamepad', input: 'pad:dpad-up', modes: ['befehlen'] },
    { action: 'sammeln', device: 'gamepad', input: 'pad:y', modes: ['befehlen'] },
    { action: 'bringen', device: 'gamepad', input: 'pad:b', modes: ['befehlen'] },
    { action: 'sammeln', device: 'keyboard', input: 'key:KeyQ', modes: ['befehlen'] },
    { action: 'bringen', device: 'keyboard', input: 'key:KeyE', modes: ['befehlen'] },
  ],
  modes: [
    { id: 'laufen', label: 'Laufen', touchActions: ['jump', 'hecht', 'secondary'], pointer: 'free', crosshair: 'none', dpad: 'move' },
    { id: 'befehlen', label: 'Befehlen', commandCard: 'befehle', touchActions: ['jump', 'hecht'], pointer: 'free', crosshair: 'none', dpad: 'hud' },
  ],
  widgets: ['selection', 'commandCard', 'minimap', 'status', 'feed', 'touchMove', 'touchActions', 'modeButton', 'keyLegend', 'menuButton', 'people'],
  menu: { sections: ['back', 'view', 'layout', 'room', 'restart'] },
  // Handy quer (bis 300 px Bühne): Befehlskarte unten zwischen Stick und Daumenknöpfen, Auswahl oben in der Mitte,
  // Minikarte neben dem Modusknopf; das Band gibt Zeilen ab.
  layouts: [
    {
      form: 'phone-landscape',
      places: [
        { widget: 'touchMove', anchor: 'bottom-left', dx: 0, dy: 0 },
        { widget: 'touchActions', anchor: 'bottom-right', dx: 0, dy: 0 },
        { widget: 'commandCard', anchor: 'bottom', dx: 0, dy: 0 },
        { widget: 'selection', anchor: 'top', dx: 0, dy: 0 },
        { widget: 'modeButton', anchor: 'top-right', dx: 0, dy: 0 },
        { widget: 'minimap', anchor: 'top-right', dx: 0.4, dy: 0 },
        { widget: 'status', anchor: 'top-left', dx: 0, dy: 0 },
        { widget: 'feed', anchor: 'top-left', dx: 0, dy: 0.16 },
        { widget: 'feed', anchor: 'top-right', dx: 0, dy: 0.2 },
        { widget: 'keyLegend', anchor: 'bottom', dx: 0, dy: 0, hidden: true },
      ],
    },
  ],
  transfer: [],
  allowDrop: false,
};

/** Alle Profile in der Reihenfolge von Abschnitt 6. */
export const GENRE_PROFILES: readonly { name: string; spec: HudSpec }[] = [
  { name: "Jump'n'Run", spec: PROFILE_JUMP },
  { name: 'Bauen', spec: PROFILE_BUILD },
  { name: 'Aufbau', spec: PROFILE_SETTLE },
  { name: 'Rollenspiel', spec: PROFILE_RPG },
  { name: 'Fabrik', spec: PROFILE_FACTORY },
  { name: 'Zielspiel', spec: PROFILE_AIM },
  { name: 'Echtzeitstrategie', spec: PROFILE_RTS },
];

/** Abweichungen der Genre-Vorlagen von der Controller-Grundbelegung (hudContractChecks Punkt 12; Vorlagen, keine Welten). */
export const PROFILE_PAD_EXCEPTIONS: readonly PadException[] = [
  { world: 'profil-huepfen', mode: 'laufen', input: 'pad:y', action: 'radial', why: 'Steuerkreuz bewegt die Figur, kein Beutel.' },
  { world: 'profil-strategie', mode: 'befehlen', input: 'pad:y', action: 'sammeln', why: 'Eigener Modus Befehlen.' },
  { world: 'profil-strategie', mode: 'befehlen', input: 'pad:b', action: 'bringen', why: 'Eigener Modus Befehlen.' },
];

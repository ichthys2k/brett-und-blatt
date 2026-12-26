import { DEFAULT_LAYOUTS, type HudLayout, type HudSpec, type ItemDef, type RecipeDef, TERRAIN_CAPTION_HEIGHT } from '@brett-und-blatt/hud/light';
import { VOXEL_BLOCK_DEFS } from '@brett-und-blatt/welt3d/light';
import { GEAR_KINDS, STATION_WERKBANK, STATION_WERKBANK_2, STATION_WERKBANK_3, TOOL_KINDS, TOOL_TIERS, TOOL_TIER_COLORS, gearName, toolName, type GearKey, type GearKind, type ToolKey, type ToolKind, type ToolTier } from './werkzeug';

/*
 * HUD von Klötzchenland als Daten (HUD-Vorhaben #1802, H0 #1803; Spezifikation docs/spiele/hud-inventar.md, 6 und 7.1).
 * Ein Zählbeutel (`pouch`, Entscheidung 2), eine Leiste aus virtuellen Plätzen, die aus dem Beutel zählen, sechs kleine
 * Rezepte. `kreislauf.ts` rechnet über diese Tabelle und `@brett-und-blatt/hud/light`; die Oberfläche zieht in H1 um.
 * H4 (#1807): Basteln über das Rezeptbuch, im Raum zusätzlich die gemeinsame Kiste (`kiste.ts`).
 */

/** Schlüssel der Fundstücke: Blockschlüssel plus `zweig`, `werkbank`, die neun Werkzeuge und der Wasser-Eimer (leer, voll). */
export type ItemKey =
  | ToolKey
  | GearKey
  | SurvivalItemKey
  | 'werkbank'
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
  | 'leiter'
  | 'leuchtstein'
  | 'gluehpilz'
  | 'kiste'
  | 'kaktus'
  | 'kerze'
  | 'schild'
  | 'eimer'
  | 'eimer-wasser'
  | 'brezel'
  | 'brennofen'
  | 'backofen'
  | FormItemKey;

/** Nur im Überlebensmodus zu finden oder zu basteln (#2230, Etappe 2): Pfeile und Essen. */
export type SurvivalItemKey = 'pfeil' | 'beere' | 'broesel' | 'gebaeck' | AndenkenKey;
/** Andenken aus den Truhen der drei Dungeons (Etappe 6): zum Sammeln, nicht setzbar. */
export type AndenkenKey = 'andenken-ofen' | 'andenken-wuerfel' | 'andenken-krone';

/** Formblöcke (#1843): Schlüssel gleich dem Blockschlüssel. */
export type FormItemKey =
  | 'halbstufe-planken'
  | 'treppe-planken'
  | 'halbstufe-pflaster'
  | 'treppe-pflaster'
  | 'halbstufe-dunkelholz'
  | 'treppe-dunkelholz'
  | 'halbstufe-backstein'
  | 'treppe-backstein'
  | 'zaun-holz'
  | 'zauntor-holz'
  | 'tuer-holz'
  | 'falltuer-holz';

const FORM_MATERIAL_NAMES = { planken: 'Planken', pflaster: 'Pflaster', dunkelholz: 'Dunkelholz', backstein: 'Backstein' } as const;

const swatch = (key: string, fallback: string) => ({ kind: 'swatch' as const, color: VOXEL_BLOCK_DEFS.find((b) => b.key === key)?.handColor ?? fallback });

function item(id: ItemKey, name: string, category: 'natur' | 'gebaut', text: string, color = '#8a6a48'): ItemDef & { id: ItemKey } {
  return { id, name, category, text, icon: swatch(id, color), maxStack: 99, tags: id === 'zweig' || id === 'brezel' ? ['zutat'] : ['block'] };
}

const TOOL_TEXT: Readonly<Record<ToolKind, string>> = {
  spitzhacke: 'Schürft Stein, Pflaster, Erz und Backstein schneller.',
  axt: 'Schürft Holz, Planken und Fachwerk schneller.',
  schaufel: 'Schürft Erde, Gras, Sand und Schnee schneller.',
};

/** Werkzeuge als Gegenstände im Beutel (`tags: ['werkzeug']`, `maxStack: 1`); kein Block, nicht setzbar. */
const TOOL_ITEMS: readonly (ItemDef & { id: ItemKey })[] = TOOL_KINDS.flatMap((kind) =>
  TOOL_TIERS.map((tier: ToolTier) => {
    const id = `${kind}-${tier}` as ToolKey;
    return {
      id,
      name: toolName(id),
      category: 'werkzeug',
      text: `${TOOL_TEXT[kind]} Man sieht ihr den Gebrauch an; an der Werkbank wird sie wieder wie neu.`,
      icon: { kind: 'swatch' as const, color: TOOL_TIER_COLORS[tier] },
      accent: TOOL_TIER_COLORS[tier],
      maxStack: 1,
      tags: ['werkzeug'],
    };
  }),
);

/** Wasser-Eimer (3.W2): kein Block, nicht setzbar; leer nimmt er eine Quelle auf, voll gießt er sie aus. Ein Stück je Zustand. */
const BUCKET_ITEM_DEFS: readonly (ItemDef & { id: ItemKey })[] = [
  {
    id: 'eimer',
    name: 'Eimer',
    category: 'werkzeug',
    text: 'Zielst du auf stehendes Wasser, füllt er sich. Man sieht ihm den Gebrauch an; an der Werkbank wird er wieder wie neu.',
    icon: { kind: 'swatch', color: '#9aa3ad' },
    maxStack: 1,
    tags: ['werkzeug'],
  },
  {
    id: 'eimer-wasser',
    name: 'Wassereimer',
    category: 'werkzeug',
    text: 'Gefüllt mit einer Wasserquelle. Zielst du auf einen freien Platz, gießt du sie wieder aus.',
    icon: { kind: 'swatch', color: '#4f9fe0' },
    maxStack: 1,
    tags: ['werkzeug'],
  },
];

const GEAR_TEXT: Readonly<Record<GearKind, string>> = {
  schwert: 'Flink. Gedrückt halten: ein Rundschwung, der alle Klötzchen-Wesen um dich herum trifft. In friedlichen Welten ein Schmuckstück für die Hand.',
  schlaegel: 'Langsam, aber kräftig: schubst Klötzchen-Wesen weit weg.',
  speer: 'Reicht weit: So bleibt der Abstand groß.',
  bogen: 'Halten spannt, Loslassen schickt den Pfeil los. Braucht Pfeile im Beutel.',
  schutzschild: 'Halte ihn vor dich, dann prallen Schubser von vorn ab. Liegt er im Beutel, geht das neben jeder Ausrüstung.',
};

/** Ausrüstung des Überlebensmodus: ein Stück je Sorte, nie setzbar; wirkt nur auf Klötzchen-Wesen (`canHit`). */
const GEAR_ITEMS: readonly (ItemDef & { id: ItemKey })[] = GEAR_KINDS.flatMap((kind) =>
  TOOL_TIERS.map((tier: ToolTier) => {
    const id = `${kind}-${tier}` as GearKey;
    return { id, name: gearName(id), category: 'werkzeug', text: GEAR_TEXT[kind], icon: { kind: 'swatch' as const, color: TOOL_TIER_COLORS[tier] }, accent: TOOL_TIER_COLORS[tier], maxStack: 1, tags: ['ausruestung'] };
  }),
);

const survivalItem = (id: SurvivalItemKey, name: string, category: 'natur' | 'gebaut', text: string, color: string, tag: string): ItemDef & { id: ItemKey } => ({ id, name, category, text, icon: { kind: 'swatch', color }, maxStack: 99, tags: [tag] });
const SURVIVAL_ITEMS: readonly (ItemDef & { id: ItemKey })[] = [
  survivalItem('pfeil', 'Pfeil', 'gebaut', 'Für den Bogen, aus Zweig und Pflaster.', '#c9b38a', 'zutat'),
  survivalItem('beere', 'Beere', 'natur', 'Steckt manchmal im Laub. Macht ein wenig satt.', '#b8324a', 'essen'),
  survivalItem('broesel', 'Brösel', 'natur', 'Bleiben übrig, wenn sich ein Klötzchen-Wesen auflöst. Daraus wird Gebäck.', '#e8bd78', 'zutat'),
  survivalItem('andenken-ofen', 'Kleiner Ofen', 'natur', 'Andenken aus der Alten Backstube. Noch ein bisschen warm.', '#a8583c', 'andenken'),
  survivalItem('andenken-wuerfel', 'Goldener Würfel', 'natur', 'Andenken aus dem Würfelkeller. Zeigt immer eine Sechs.', '#ffcf4a', 'andenken'),
  survivalItem('andenken-krone', 'Schattenkrone', 'natur', 'Andenken aus dem Schachgewölbe. Glänzt am schönsten im Licht.', '#5f5088', 'andenken'),
  survivalItem('gebaeck', 'Beerengebäck', 'gebaut', 'Aus Bröseln und Beeren. Macht richtig satt.', '#c98a3c', 'essen'),
];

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
  item('werkbank', 'Werkbank', 'gebaut', 'Hier bastelst du Werkzeuge und machst sie wieder wie neu. Stell sie auf und bleib in der Nähe.', '#7a5230'),
  item('leuchtstein', 'Leuchtstein', 'gebaut', 'Leuchtet hell und warm, aus Erz und Glas. Macht Höhlen und Nächte hell.', '#f4d35e'),
  item('gluehpilz', 'Glühpilz', 'gebaut', 'Leuchtet sanft bläulich, aus einem Sprungpilz und Erz. Federt nicht.', '#8fd3f4'),
  // Formblöcke (#1843)
  ...(['planken', 'pflaster', 'dunkelholz', 'backstein'] as const).flatMap((m) => {
    const name = FORM_MATERIAL_NAMES[m];
    return [
      item(`halbstufe-${m}`, `Halbstufe ${name}`, 'gebaut', 'Ein halber Block. Oben oder unten, je nachdem, wohin du zielst. Hinauf geht es ohne Springen.'),
      item(`treppe-${m}`, `Treppe ${name}`, 'gebaut', 'Steigt in deine Blickrichtung an. Für Dächer und Wege; hinauf geht es ohne Springen.'),
    ];
  }),
  item('zaun-holz', 'Zaun', 'gebaut', 'Verbindet sich mit Nachbarzäunen und Wänden. Zu hoch zum Drüberspringen, gut für Weiden.'),
  item('zauntor-holz', 'Zauntor', 'gebaut', 'Ein Tor im Zaun. Mit „Benutzen“ auf und zu.'),
  item('tuer-holz', 'Tür', 'gebaut', 'Zwei Blöcke hoch. Mit „Benutzen“ auf und zu; offen geht man einfach hindurch.'),
  item('falltuer-holz', 'Falltür', 'gebaut', 'Eine Klappe im Boden oder an der Decke. Mit „Benutzen“ auf und zu.'),
  item('kiste', 'Kiste', 'gebaut', 'Mit „Benutzen“ öffnest du sie: neun Plätze zum Aufbewahren. Abbauen geht erst, wenn sie leer ist.', '#7a5230'),
  item('brennofen', 'Brennofen', 'gebaut', 'Mit „Benutzen“ brennst du Stein, Glas und Backstein. Er arbeitet weiter, auch wenn du weggehst; nichts verbrennt.', '#6f6660'),
  item('backofen', 'Backofen', 'gebaut', 'Mit „Benutzen“ backst du Mutscheln. Er arbeitet weiter, auch wenn du weggehst; nichts verbrennt.', '#c9784a'),
  item('kaktus', 'Kaktus', 'natur', 'Wächst in der Wüste. Pikst nicht, sieht nur so aus.', '#5f9e4a'),
  item('kerze', 'Kerzenblock', 'gebaut', 'Spendet warmes, mildes Licht. Gebastelt aus Schnee und einem Zweig als Docht.', '#f1dc9a'),
  item('schild', 'Schild', 'gebaut', 'Mit „Benutzen“ wählst du einen Text aus einer festen Liste: Wege, Orte, Hinweise, Grüße. Freies Schreiben gibt es nicht.', '#b07a43'),
  // Belohnung der Rätsel-Truhe im Dorf (`orte.ts`): ein Erinnerungsstück, kein Block.
  item('brezel', 'Mutschel', 'gebaut', 'Frisch aus dem Backofen oder als Dank für gelöste Schlösser. Zum Behalten und Zeigen.', '#c98a3c'),
  ...TOOL_ITEMS,
  ...BUCKET_ITEM_DEFS,
  // Überlebensmodus (#2230): immer bekannt, damit gespeicherte Stücke bleiben; ohne Schalter weder zu basteln noch zu finden.
  ...GEAR_ITEMS,
  ...SURVIVAL_ITEMS,
];

/** Zutaten je Werkzeug-Stufe (Kopf) und Art (Stiel: immer 2 Zweige); Werkzeuge gehen nur an der Werkbank. */
const TOOL_HEAD: Readonly<Record<ToolTier, { item: ItemKey; counts: Readonly<Record<ToolKind, number>> }>> = {
  holz: { item: 'planken', counts: { spitzhacke: 3, axt: 3, schaufel: 2 } },
  stein: { item: 'pflaster', counts: { spitzhacke: 3, axt: 3, schaufel: 1 } },
  erz: { item: 'erz', counts: { spitzhacke: 3, axt: 3, schaufel: 1 } },
};

const TOOL_RECIPES: readonly RecipeDef[] = TOOL_KINDS.flatMap((kind) =>
  TOOL_TIERS.map((tier: ToolTier): RecipeDef => {
    const id = `${kind}-${tier}` as ToolKey;
    const head = TOOL_HEAD[tier];
    return { id, name: toolName(id), needs: [{ item: head.item, count: head.counts[kind] }, { item: 'zweig', count: 2 }], makes: [{ item: id, count: 1 }], station: STATION_WERKBANK };
  }),
);

/** Zutaten der Ausrüstung: Anzahl vom Stoff der Stufe (Planken, Pflaster, Erz) und das Übrige; alles an der Werkbank. */
const GEAR_NEEDS: Readonly<Record<GearKind, { head: number; rest: readonly { item: ItemKey; count: number }[] }>> = {
  schwert: { head: 2, rest: [{ item: 'zweig', count: 1 }] },
  schlaegel: { head: 5, rest: [{ item: 'zweig', count: 2 }] },
  speer: { head: 1, rest: [{ item: 'zweig', count: 2 }] },
  bogen: { head: 1, rest: [{ item: 'zweig', count: 4 }] },
  schutzschild: { head: 2, rest: [{ item: 'zweig', count: 2 }, { item: 'holz', count: 2 }] },
};

const GEAR_RECIPES: readonly RecipeDef[] = GEAR_KINDS.flatMap((kind) =>
  TOOL_TIERS.map((tier: ToolTier): RecipeDef => {
    const id = `${kind}-${tier}` as GearKey;
    return { id, name: gearName(id), needs: [{ item: TOOL_HEAD[tier].item, count: GEAR_NEEDS[kind].head }, ...GEAR_NEEDS[kind].rest], makes: [{ item: id, count: 1 }], station: STATION_WERKBANK };
  }),
);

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
  { id: 'werkbank', name: 'Werkbank', needs: [{ item: 'planken', count: 4 }], makes: [{ item: 'werkbank', count: 1 }] },
  // Leuchtblöcke (#1842)
  { id: 'leuchtstein', name: 'Leuchtstein', needs: [{ item: 'erz', count: 1 }, { item: 'glas', count: 1 }], makes: [{ item: 'leuchtstein', count: 2 }] },
  { id: 'gluehpilz', name: 'Glühpilz', needs: [{ item: 'pilz', count: 1 }, { item: 'erz', count: 1 }], makes: [{ item: 'gluehpilz', count: 2 }] },
  // Formblöcke (#1843): Halbstufe 3 → 6, Treppe 3 → 4 aus dem Material; Dunkelholz aus Baumstämmen (Holz).
  ...(['planken', 'pflaster', 'dunkelholz', 'backstein'] as const).flatMap((m): RecipeDef[] => {
    const from: ItemKey = m === 'dunkelholz' ? 'holz' : m;
    const name = FORM_MATERIAL_NAMES[m];
    return [
      { id: `halbstufe-${m}`, name: `Halbstufe ${name}`, needs: [{ item: from, count: 3 }], makes: [{ item: `halbstufe-${m}`, count: 6 }] },
      { id: `treppe-${m}`, name: `Treppe ${name}`, needs: [{ item: from, count: 3 }], makes: [{ item: `treppe-${m}`, count: 4 }] },
    ];
  }),
  { id: 'zaun-holz', name: 'Zaun', needs: [{ item: 'planken', count: 2 }, { item: 'zweig', count: 2 }], makes: [{ item: 'zaun-holz', count: 4 }] },
  { id: 'zauntor-holz', name: 'Zauntor', needs: [{ item: 'planken', count: 2 }, { item: 'zweig', count: 1 }], makes: [{ item: 'zauntor-holz', count: 1 }] },
  { id: 'tuer-holz', name: 'Tür', needs: [{ item: 'planken', count: 4 }], makes: [{ item: 'tuer-holz', count: 2 }] },
  { id: 'kiste', name: 'Kiste', needs: [{ item: 'planken', count: 8 }], makes: [{ item: 'kiste', count: 1 }] },
  { id: 'falltuer-holz', name: 'Falltür', needs: [{ item: 'planken', count: 3 }], makes: [{ item: 'falltuer-holz', count: 2 }] },
  ...TOOL_RECIPES,
  // Wasser-Eimer, Kerzenblock und Schild (3.W2)
  { id: 'eimer', name: 'Eimer', needs: [{ item: 'erz', count: 2 }, { item: 'planken', count: 1 }], makes: [{ item: 'eimer', count: 1 }], station: STATION_WERKBANK },
  { id: 'kerze', name: 'Kerzenblock', needs: [{ item: 'schnee', count: 2 }, { item: 'zweig', count: 1 }], makes: [{ item: 'kerze', count: 2 }] },
  { id: 'schild', name: 'Schild', needs: [{ item: 'planken', count: 2 }, { item: 'zweig', count: 1 }], makes: [{ item: 'schild', count: 2 }] },
  { id: 'rasen', name: 'Rasen', needs: [{ item: 'erde', count: 1 }, { item: 'zweig', count: 1 }], makes: [{ item: 'gras', count: 2 }] },
  // Öfen (#1802)
  { id: 'brennofen', name: 'Brennofen', needs: [{ item: 'pflaster', count: 8 }], makes: [{ item: 'brennofen', count: 1 }] },
  { id: 'backofen', name: 'Backofen', needs: [{ item: 'backstein', count: 6 }, { item: 'planken', count: 2 }], makes: [{ item: 'backofen', count: 1 }] },
  // Geschenkte Baupläne (#1802): erst nach dem Fund, siehe `bauplaene.ts`.
  { id: 'schnee-schaben', name: 'Schnee aus Eis', needs: [{ item: 'eis', count: 1 }], makes: [{ item: 'schnee', count: 1 }] },
  { id: 'komposterde', name: 'Komposterde', needs: [{ item: 'laub', count: 3 }], makes: [{ item: 'erde', count: 1 }] },
  { id: 'kaktus-ziehen', name: 'Kaktus ziehen', needs: [{ item: 'laub', count: 2 }, { item: 'sand', count: 2 }], makes: [{ item: 'kaktus', count: 1 }] },
  // Ausgebaute Werkbank (#1802): nur zusätzliche Rezepte, alles Frühere bleibt wie bisher.
  { id: 'planken-serie', name: 'Planken in Serie', needs: [{ item: 'holz', count: 4 }], makes: [{ item: 'planken', count: 10 }], station: STATION_WERKBANK_2 },
  { id: 'fachwerk-serie', name: 'Fachwerk in Serie', needs: [{ item: 'holz', count: 4 }, { item: 'pflaster', count: 4 }], makes: [{ item: 'fachwerk', count: 10 }], station: STATION_WERKBANK_2 },
  { id: 'glas-fein', name: 'Feines Glas', needs: [{ item: 'sand', count: 6 }], makes: [{ item: 'glas', count: 5 }], station: STATION_WERKBANK_2 },
  { id: 'zweige', name: 'Zweige schnitzen', needs: [{ item: 'holz', count: 1 }], makes: [{ item: 'zweig', count: 4 }], station: STATION_WERKBANK_2 },
  { id: 'dach-serie', name: 'Dach in Serie', needs: [{ item: 'erde', count: 6 }, { item: 'zweig', count: 2 }], makes: [{ item: 'dachziegel', count: 8 }], station: STATION_WERKBANK_3 },
  { id: 'leuchtstein-fein', name: 'Feiner Leuchtstein', needs: [{ item: 'erz', count: 2 }, { item: 'glas', count: 2 }], makes: [{ item: 'leuchtstein', count: 5 }], station: STATION_WERKBANK_3 },
  { id: 'sand-mahlen', name: 'Sand mahlen', needs: [{ item: 'pflaster', count: 2 }], makes: [{ item: 'sand', count: 2 }], station: STATION_WERKBANK_3 },
  // Überlebensmodus (#2230); die Oberfläche zeigt sie nur, solange er läuft.
  ...GEAR_RECIPES,
  { id: 'pfeil', name: 'Pfeile', needs: [{ item: 'zweig', count: 1 }, { item: 'pflaster', count: 1 }], makes: [{ item: 'pfeil', count: 4 }] },
  { id: 'gebaeck', name: 'Beerengebäck', needs: [{ item: 'broesel', count: 3 }, { item: 'beere', count: 2 }], makes: [{ item: 'gebaeck', count: 2 }] },
];

/** Das Schwert gibt es überall, in friedlichen Welten als Schmuck ohne Wirkung (Entscheidung Cornelius, 23.12.2026). */
export const isSword = (item: string): boolean => item.startsWith('schwert-');
const SURVIVAL_ONLY = new Set<string>([...GEAR_ITEMS, ...SURVIVAL_ITEMS].map((i) => i.id).filter((id) => !isSword(id)));
/** Gehört nur zum Überlebensmodus (im friedlichen Modus nirgends angeboten). */
export const isSurvivalItem = (item: string): boolean => SURVIVAL_ONLY.has(item);

/** Kennung des Zählbeutels. */
export const BEUTEL_ID = 'beutel';
/** Gemeinsame Kiste im Raum (H4 #1807): feste Plätze, die Raumleitung entscheidet (`authority: 'host'`). */
export const KISTE_ID = 'kiste';
export const KISTE_SIZE = 12;
/** Kiste als Block (3.C, #1843): je Kisten-Position ein Behälter mit 9 Plätzen und höchstens 99 je Platz (`maxStack`). */
export const KISTENBLOCK_ID = 'kistenblock';
export const KISTENBLOCK_SIZE = 9;
/** Eigene Kiste (Item-System A2, #2039): persönlich, nur der Besitzer, Inhalt verfällt nie; 18 Plätze, `authority: 'local'`. */
export const EIGENE_KISTE_ID = 'eigene-kiste';
export const EIGENE_KISTE_SIZE = 18;
/**
 * Kreiskiste (Item-System B, #2040): gemeinsamer Behälter des geschlossenen Kreises (privater Raum, Party, Klasse), vom Server
 * gebucht (`packages/online/src/worldChest.ts`). `authority: 'host'` heißt hier: nicht lokal; der Server bucht, Umlagern geschieht
 * über `kreisKiste.ts` (Einlegen und Entnehmen als Vorgänge mit Kennung), nie über `consume`/`grant` vom Gast.
 */
export const KREIS_KISTE_ID = 'kreis-kiste';
export const KREIS_KISTE_SIZE = 18;
/**
 * Ablage des Tauschfensters (Item-System C, #2041): zeigt nur das eigene Angebot, gebucht vom Server (`worldTrade.ts`); gilt nur
 * im geschlossenen Kreis und nur mit Schalter `welten-tausch`.
 */
export const TAUSCH_ABLAGE_ID = 'tausch-ablage';
export const TAUSCH_ABLAGE_SIZE = 6;

export const KLOETZCHEN_HUD: HudSpec = {
  world: 'kloetzchenland',
  items: KLOETZCHEN_ITEMS,
  categories: [
    { id: 'natur', label: 'Funde' },
    { id: 'gebaut', label: 'Gebastelt' },
    { id: 'werkzeug', label: 'Werkzeug' },
  ],
  containers: [
    { id: BEUTEL_ID, label: 'Beutel', form: 'pouch', size: KLOETZCHEN_ITEMS.length, authority: 'local' },
    { id: KISTE_ID, label: 'Gemeinsame Kiste', form: 'grid', size: KISTE_SIZE, authority: 'host' },
    { id: KISTENBLOCK_ID, label: 'Kiste', form: 'grid', size: KISTENBLOCK_SIZE, authority: 'host' },
    { id: EIGENE_KISTE_ID, label: 'Eigene Kiste', form: 'grid', size: EIGENE_KISTE_SIZE, authority: 'local' },
    { id: KREIS_KISTE_ID, label: 'Kreiskiste', form: 'grid', size: KREIS_KISTE_SIZE, authority: 'host' },
    { id: TAUSCH_ABLAGE_ID, label: 'Mein Angebot', form: 'grid', size: TAUSCH_ABLAGE_SIZE, authority: 'host' },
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
  stations: [
    { id: STATION_WERKBANK, label: 'Werkbank' },
    { id: STATION_WERKBANK_2, label: 'Werkbank Stufe 2' },
    { id: STATION_WERKBANK_3, label: 'Werkbank Stufe 3' },
  ],
  actions: [
    { id: 'use', label: 'Abbauen', verb: 'Abbauen', icon: { kind: 'glyph', name: 'werkzeug' }, group: 'use', worldInput: 'primary', hold: true },
    { id: 'secondary', label: 'Setzen', verb: 'Setzen', icon: { kind: 'glyph', name: 'mauer' }, group: 'build', worldInput: 'secondary' },
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use', worldInput: 'jump' },
    { id: 'hecht', label: 'Hecht', verb: 'Hecht', icon: { kind: 'glyph', name: 'vorspulen' }, group: 'use', worldInput: 'action' },
    { id: 'bag', label: 'Beutel', verb: 'Beutel', icon: { kind: 'glyph', name: 'rucksack' }, group: 'inventory' },
    { id: 'mode', label: 'Laufen oder Bauen', verb: 'Modus', icon: { kind: 'glyph', name: 'kreislauf' }, group: 'view' },
    { id: 'drehen', label: 'Vorlage drehen', verb: 'Drehen', icon: { kind: 'glyph', name: 'wiederholen' }, group: 'build', prompt: true },
    // Benutzen (#1843, Kontexttaste #1964): Tür, Zauntor, Falltür, Kiste, Hinsetzen, Tischspiel, Tier und Bewohner. Das Ereignisband
    // bietet die Handlung an, sobald sie möglich ist; am Controller löst LT genau diese aus (sonst setzt LT), auf der Tastatur `O`.
    { id: 'benutzen', label: 'Benutzen', verb: 'Benutzen', icon: { kind: 'glyph', name: 'hand' }, group: 'use', prompt: true },
    // Bauwerkzeuge (3.E, #1845): nur im Modus „Großbauen“ (Schalter `?bauen=1`); Knöpfe stehen im Ereignisband.
    { id: 'werkzeug', label: 'Bauwerkzeug wählen', verb: 'Werkzeug', icon: { kind: 'glyph', name: 'winkel' }, group: 'build', prompt: true },
    { id: 'ausfuehren', label: 'Bauwerkzeug ausführen', verb: 'Ausführen', icon: { kind: 'glyph', name: 'haken-einfach' }, group: 'build', prompt: true },
    { id: 'rueckgaengig', label: 'Rückgängig', verb: 'Zurück', icon: { kind: 'glyph', name: 'zurueck' }, group: 'build', prompt: true },
    { id: 'wiederholen', label: 'Wiederholen', verb: 'Wieder', icon: { kind: 'glyph', name: 'weiter' }, group: 'build', prompt: true },
    { id: 'aufheben', label: 'Rahmen aufheben', verb: 'Aufheben', icon: { kind: 'glyph', name: 'kreuz' }, group: 'build', prompt: true },
    { id: 'tisch', label: 'Tischspiel öffnen', verb: 'Tischspiel', icon: { kind: 'glyph', name: 'wuerfel' }, group: 'social', prompt: true },
    { id: 'sitzen', label: 'Hinsetzen, aufstehen oder angeln', verb: 'Hinsetzen', icon: { kind: 'glyph', name: 'flamme' }, group: 'social', prompt: true },
    { id: 'radial', label: 'Reaktionen', verb: 'Reaktionen', icon: { kind: 'glyph', name: 'winken' }, group: 'social' },
    // Karte (#1964): Select (Grundbelegung) und `M` öffnen die große Karte, die Minikarte antippen ebenso.
    { id: 'map', label: 'Karte', verb: 'Karte', icon: { kind: 'glyph', name: 'landkarte' }, group: 'view' },
    { id: 'menu', label: 'Weltmenü', verb: 'Menü', icon: { kind: 'glyph', name: 'menue' }, group: 'menu' },
  ],
  // Belegung (H2 #1805, einheitlicher Controller #1964): `E` Beutel (#2211), `C` (und `K`) Modus, `G` Reaktionen, `R` bleibt Setzen; die Vorlage
  // dreht `V` (früher `R`, das dreifach belegt war: Setzen, Reaktionen, Drehen). `X` und Gamepad-X sind der Hecht (Bewegung hat
  // Vorrang, #1822). Controller wie in allen Welten: A Springen, B Ducken, X Hecht, Y Beutel, RT Abbauen, LT Benutzen (Anlass im
  // Ereignisband, sonst Setzen), Select Karte, Steuerkreuz (`dpad: 'hud'`) hoch Modus, runter Reaktionen, links Drehen (nur „bauen“),
  // rechts frei. Hinsetzen und Tischspiel liegen auf LT, solange sie möglich sind; auf der Tastatur sitzt man mit `O`, Tische bleiben auf `T`.
  withoutDefaults: ['key:KeyB'],
  bindings: [
    { action: 'mode', device: 'keyboard', input: 'key:KeyK' },
    { action: 'drehen', device: 'keyboard', input: 'key:KeyV', modes: ['bauen'] },
    { action: 'drehen', device: 'gamepad', input: 'pad:dpad-left', modes: ['bauen'] },
    { action: 'benutzen', device: 'keyboard', input: 'key:KeyO' },
    { action: 'tisch', device: 'keyboard', input: 'key:KeyT' },
    // Großbauen (3.E, #1845): N Werkzeugrad, L ausführen, U rückgängig, H wiederholen, Rücktaste hebt den Rahmen auf.
    // Controller (eigener Modus, Ausnahme in `hudContractChecks`): Steuerkreuz runter Werkzeugrad, rechts ausführen, links rückgängig,
    // Select wiederholen, B hebt auf (Zurück-Bedeutung passt); Setzen bleibt auf LT (`noContext`); Ecken setzt „Setzen“ (Rechtsklick, R, LT, Daumenknopf, VR B).
    { action: 'werkzeug', device: 'keyboard', input: 'key:KeyN', modes: ['werkzeuge'] },
    { action: 'ausfuehren', device: 'keyboard', input: 'key:KeyL', modes: ['werkzeuge'] },
    { action: 'rueckgaengig', device: 'keyboard', input: 'key:KeyU', modes: ['werkzeuge'] },
    { action: 'wiederholen', device: 'keyboard', input: 'key:KeyH', modes: ['werkzeuge'] },
    { action: 'aufheben', device: 'keyboard', input: 'key:Backspace', modes: ['werkzeuge'] },
    { action: 'werkzeug', device: 'gamepad', input: 'pad:dpad-down', modes: ['werkzeuge'] },
    { action: 'ausfuehren', device: 'gamepad', input: 'pad:dpad-right', modes: ['werkzeuge'] },
    { action: 'rueckgaengig', device: 'gamepad', input: 'pad:dpad-left', modes: ['werkzeuge'] },
    { action: 'wiederholen', device: 'gamepad', input: 'pad:select', modes: ['werkzeuge'] },
    { action: 'aufheben', device: 'gamepad', input: 'pad:b', modes: ['werkzeuge'] },
    // Sitzplätze am Lagerfeuer (L5 #1872) und Angelstellen am See (#1944, dieselbe Taste je nach Ort): am Controller über LT „Benutzen“.
    // Tastatur seit #2211 über `O` „Benutzen“, weil `E` wie in Minecraft den Beutel öffnet (Cornelius 22.12.2026: nur `E`, `B` entfällt).
    { action: 'bag', device: 'keyboard', input: 'key:KeyE' },
  ],
  // Karte (G4 #1969, #1964): Die Minikarte rund um die eigene Lage öffnet beim Antippen die große Karte; Select und `M` öffnen sie ebenso.
  // Drei Daumenknöpfe je Modus (wie die Bühne vor der HUD-Aufstellung): „laufen“ Springen, Hecht, Abbauen; „bauen“
  // Springen, Setzen, Abbauen. Tischspiel und Drehen stehen als Knopf im Ereignisband, sobald sie möglich sind.
  modes: [
    { id: 'laufen', label: 'Laufen', hotbar: 'leiste', touchActions: ['jump', 'hecht', 'use'], pointer: 'locked', crosshair: 'dot', dpad: 'hud' },
    { id: 'bauen', label: 'Bauen', hotbar: 'leiste', touchActions: ['jump', 'secondary', 'use'], pointer: 'locked', crosshair: 'dot', dpad: 'hud' },
    // Großbauen (3.E, #1845): „Setzen“ setzt die Ecken des Rahmens bzw. das Ziel der Kopie; erreichbar nur mit Schalter.
    { id: 'werkzeuge', label: 'Großbauen', hotbar: 'leiste', touchActions: ['jump', 'secondary', 'use'], pointer: 'locked', crosshair: 'target', dpad: 'hud', noContext: true },
  ],
  // Handy hoch (G4 #1969): Das Ziel steht links unter der Ortsanzeige (die Minikarte liegt rechts daneben), die Knopfsäule rechts rückt
  // eng zusammen (Reaktionen, Modus, Beutel mit je 8 px Abstand), damit das Ereignisband auch bei großen Knöpfen und Schrift Platz behält.
  layouts: [
    {
      form: 'phone-portrait',
      places: DEFAULT_LAYOUTS['phone-portrait']!.places.flatMap((place) => {
        if (place.widget === 'goal') return [{ ...place, anchor: 'top-left' as const }, place];
        if (place.widget === 'bagButton' && place.dy === 0) return [{ ...place, dy: 0.025 }, place];
        if (place.widget === 'modeButton' && place.dy === -0.15) return [{ ...place, dy: -0.156 }, place];
        return [place];
      }),
    } satisfies HudLayout,
    {
      // Handy quer: Ortsanzeige und Ziel stehen in der Kopfreihe neben dem Menüknopf, damit unter dem Menü das Ereignisband Platz behält.
      form: 'phone-landscape',
      places: DEFAULT_LAYOUTS['phone-landscape']!.places.flatMap((place) => {
        if (place.widget === 'world') return [{ ...place, dx: 0.37, dy: 0 }, place];
        if (place.widget === 'goal') return [{ ...place, dx: 0.22 }, place];
        // Ausweichplatz der Minikarte neben dem Ereignisband (große Schrift, Blick-Stick).
        if (place.widget === 'minimap' && place.anchor === 'top-right') return [place, { widget: 'minimap', anchor: 'top', dx: -0.413, dy: 0.21 }];
        return [place];
      }),
    } satisfies HudLayout,
  ],
  widgets: ['hotbar', 'goal', 'crosshair', 'feed', 'touchMove', 'touchLook', 'touchActions', 'bagButton', 'modeButton', 'menuButton', 'world', 'minimap', 'radialButton', 'keyLegend', 'people'],
  // Weltmenü mit Zurück und Leuteband oben rechts (G1 #1966).
  menu: { sections: ['back', 'view', 'layout', 'room', 'restart', 'world'] },
  // Schnellverschieben zwischen Beutel und gemeinsamer Kiste (nur im Raum sichtbar); allein legt „Rüberlegen“ auf die Leiste.
  transfer: [
    { from: BEUTEL_ID, to: [KISTE_ID, KISTENBLOCK_ID, EIGENE_KISTE_ID, KREIS_KISTE_ID, TAUSCH_ABLAGE_ID] },
    { from: TAUSCH_ABLAGE_ID, to: [BEUTEL_ID] },
    { from: KREIS_KISTE_ID, to: [BEUTEL_ID] },
    { from: EIGENE_KISTE_ID, to: [BEUTEL_ID] },
    { from: KISTE_ID, to: [BEUTEL_ID] },
    { from: KISTENBLOCK_ID, to: [BEUTEL_ID] },
  ],
  allowDrop: false,
  // Geländekarte: Koordinaten, Höhe und Landschaft stehen unter der Minikarte.
  minimapCaption: TERRAIN_CAPTION_HEIGHT,
};

/**
 * Dieselbe Belegung mit Mut und Hunger (#2230, Etappe 2), nur solange der Überlebensmodus läuft. Die beiden Leisten stehen direkt unter
 * dem Menüknopf bzw. der Ortsanzeige; friedlich zeigt die Bühne weiter `KLOETZCHEN_HUD`.
 */
export const KLOETZCHEN_HUD_UEBERLEBEN: HudSpec = {
  ...KLOETZCHEN_HUD,
  actions: [
    ...KLOETZCHEN_HUD.actions,
    // Daumenknöpfe mit Ausrüstung oder Essen in der Hand (die Bühne tauscht „Abbauen“ und „Hecht“ aus).
    { id: 'schlagen', label: 'Schlagen', verb: 'Schlagen', icon: { kind: 'glyph', name: 'werkzeug' }, group: 'use', worldInput: 'primary', hold: true, prompt: true },
    { id: 'spannen', label: 'Bogen spannen', verb: 'Spannen', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use', worldInput: 'primary', hold: true, prompt: true },
    { id: 'essen', label: 'Essen', verb: 'Essen', icon: { kind: 'glyph', name: 'hand' }, group: 'use', worldInput: 'primary', prompt: true },
    { id: 'schuetzen', label: 'Schild halten', verb: 'Schild', icon: { kind: 'glyph', name: 'mauer' }, group: 'use', worldInput: 'secondary', hold: true, prompt: true },
  ],
  widgets: [...KLOETZCHEN_HUD.widgets, 'status'],
  statusBars: 2,
  // Auf dem Handy gehen Mut, Hunger und Ereignisband der Ortsanzeige, dem Ziel und der Minikarte vor: Diese drei kommen zuletzt und
  // dürfen bei Platzmangel (kleines Handy mit großer Schrift) fehlen. Hoch stehen die Leisten direkt unter dem Menüknopf.
  softWidgets: ['world', 'goal', 'minimap'],
  layouts: (KLOETZCHEN_HUD.layouts ?? []).map((l) => {
    const late = (w: string) => w === 'goal' || w === 'minimap' || w === 'world';
    const early = l.places.filter((q) => !late(q.widget)).map((q) => (q.widget === 'status' && l.form === 'phone-portrait' ? { ...q, dy: 0.1 } : q));
    if (l.form === 'phone-landscape') {
      // Ganz niedrige Bühne: Leisten in der Kopfreihe neben dem Menüknopf, Ereignisband rechts daneben.
      early.splice(early.findIndex((q) => q.widget === 'status'), 0, { widget: 'status', anchor: 'top-left', dx: 0.39, dy: 0 });
      early.push({ widget: 'feed', anchor: 'top', dx: 0.25, dy: 0.02 }, { widget: 'feed', anchor: 'top', dx: 0.25, dy: 0.2 });
    }
    return { ...l, places: [...early, ...l.places.filter((q) => late(q.widget))] };
  }),
};

/** Daumenknöpfe beim Laufen mit einem Block in der Hand: „Setzen“ statt „Hecht“, damit man ohne Moduswechsel bauen kann. */
export function mitSetzen(touchActions: readonly string[]): readonly string[] {
  return touchActions.map((id) => (id === 'hecht' ? 'secondary' : id));
}

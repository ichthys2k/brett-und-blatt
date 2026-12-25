/*
 * Kulissenmodus: aus Vorlagen eine eigene Kulisse machen. Reine Logik auf der Kulissendatei (ohne three, React, DOM):
 * Griffe zum Anfassen in der Draufsicht, Setzen, Verschieben, Vergrößern, Löschen, Stimmungen und das Einlesen fremder
 * Dateien. Alles ändert eine Kopie, die Ausgangsdatei bleibt stehen.
 */
import { hasKenneyModel, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import bauernhofDaten from './bauernhof.json';
import { WETTER, type FlaechenArt, type KulisseDoc, type Wetter } from './doc';

export const BAUERNHOF_DOC = bauernhofDaten as unknown as KulisseDoc;

/** Halbe Kantenlänge der Draufsicht: so weit darf man Dinge setzen. */
export const PLAN_HALB = 50;

export type GriffArt = 'tier' | 'flaeche' | 'pflanzen' | 'teich' | 'muehle' | 'haus';
export interface GriffRef {
  art: GriffArt;
  i: number;
}
export interface Griff {
  ref: GriffRef;
  name: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
}

export interface Werkzeug {
  id: string;
  name: string;
  art: GriffArt;
}

const TIERE = {
  'animal-cow': { name: 'Kuh', groesse: 2.2, tempo: 1.1, r: 3 },
  'animal-pig': { name: 'Schwein', groesse: 1.7, tempo: 1.2, r: 3 },
  'animal-chick': { name: 'Küken', groesse: 1, tempo: 1.6, r: 2.5 },
  'animal-dog': { name: 'Hund', groesse: 1.35, tempo: 2.4, r: 3 },
  'animal-bunny': { name: 'Hase', groesse: 1.1, tempo: 1.6, r: 2 },
  'animal-crab': { name: 'Krabbe', groesse: 1.1, tempo: 1.3, r: 2.5 },
  'animal-parrot': { name: 'Papagei', groesse: 1.2, tempo: 1.4, r: 2 },
  'animal-monkey': { name: 'Affe', groesse: 1.5, tempo: 1.6, r: 3 },
} as const;

const PFLANZEN = {
  laubwald: { name: 'Laubbäume', modelle: ['nature-kit/tree_default', 'nature-kit/tree_oak', 'nature-kit/tree_fat'], anzahl: 9, groesse: [3, 4.5] },
  nadelwald: { name: 'Nadelbäume', modelle: ['nature-kit/tree_pineRoundA', 'nature-kit/tree_pineTallA'], anzahl: 9, groesse: [3.5, 5] },
  palmen: { name: 'Palmen', modelle: ['nature-kit/tree_palm', 'nature-kit/tree_palmTall', 'nature-kit/tree_palmShort'], anzahl: 5, groesse: [3.5, 4.5] },
  kakteen: { name: 'Kakteen', modelle: ['nature-kit/cactus_short', 'nature-kit/cactus_tall'], anzahl: 6, groesse: [2.5, 3.5] },
  blumen: { name: 'Blumen', modelle: ['nature-kit/flower_yellowA', 'nature-kit/flower_redA'], anzahl: 14, groesse: [2, 3] },
  buesche: { name: 'Büsche', modelle: ['nature-kit/plant_bush', 'nature-kit/grass_large'], anzahl: 8, groesse: [1.6, 2.8] },
  steine: { name: 'Steine', modelle: ['nature-kit/rock_smallA', 'nature-kit/log'], anzahl: 5, groesse: [2, 3] },
} satisfies Record<string, { name: string; modelle: string[]; anzahl: number; groesse: [number, number] }>;

const BOEDEN: Record<Exclude<FlaechenArt, 'wiese'>, string> = { weide: 'Weide', acker: 'Acker', matsch: 'Matsch', hof: 'Hofplatz', weizen: 'Weizen' };

export const WERKZEUGE: readonly Werkzeug[] = [
  ...Object.entries(TIERE).map(([id, t]): Werkzeug => ({ id, name: t.name, art: 'tier' })),
  ...Object.entries(PFLANZEN).map(([id, p]): Werkzeug => ({ id, name: p.name, art: 'pflanzen' })),
  ...Object.entries(BOEDEN).map(([id, name]): Werkzeug => ({ id, name, art: 'flaeche' })),
  { id: 'teich', name: 'Teich', art: 'teich' },
  { id: 'muehle', name: 'Windmühle', art: 'muehle' },
];

/** Höchstzahlen, damit die Kulisse auch auf einfachen Geräten läuft. */
export const GRENZEN = { tiere: 12, pflanzen: 24, flaechen: 20 } as const;

const pflanzenName = (modelle: readonly string[]): string => Object.values(PFLANZEN).find((p) => p.modelle[0] === modelle[0])?.name ?? 'Pflanzen';

export function griffe(doc: KulisseDoc): Griff[] {
  const out: Griff[] = [];
  doc.flaechen.forEach((f, i) => out.push({ ref: { art: 'flaeche', i }, name: f.art === 'wiese' ? 'Wiese' : BOEDEN[f.art], x: f.x, z: f.z, rx: f.rx, rz: f.rz }));
  if (doc.teich) out.push({ ref: { art: 'teich', i: 0 }, name: 'Teich', ...doc.teich });
  doc.streu.forEach((s, i) => {
    if (s.in) out.push({ ref: { art: 'pflanzen', i }, name: pflanzenName(s.modelle), ...s.in });
  });
  doc.gruppen.forEach((g, i) => out.push({ ref: { art: 'haus', i }, name: g.name ?? 'Haus', x: g.x, z: g.z, rx: 3.5, rz: 3.5 }));
  if (doc.muehle) out.push({ ref: { art: 'muehle', i: 0 }, name: 'Windmühle', x: doc.muehle.x, z: doc.muehle.z, rx: 2.5, rz: 2.5 });
  doc.tiere.forEach((t, i) => out.push({ ref: { art: 'tier', i }, name: TIERE[t.art as keyof typeof TIERE]?.name ?? 'Tier', x: t.x, z: t.z, rx: 1.8, rz: 1.8 }));
  return out;
}

const zahl = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const halb = (v: number): number => Math.round(v * 2) / 2;

/** Hält Dinge vom Brett fern; Hohes (Haus, Mühle) kommt nicht vor das Brett. */
function platz(doc: KulisseDoc, art: GriffArt, x: number, z: number, rand: number): { x: number; z: number } {
  let px = zahl(x, -PLAN_HALB, PLAN_HALB);
  let pz = zahl(z, -PLAN_HALB, PLAN_HALB);
  if ((art === 'haus' || art === 'muehle') && pz > 0 && Math.abs(px) < 26) pz = 0;
  const min = doc.gelaende.frei * 0.8 + (art === 'teich' || art === 'haus' || art === 'muehle' ? rand : 0);
  const d = Math.hypot(px, pz);
  if (art !== 'flaeche' && d < min) {
    const f = min / (d || 1);
    px = d ? px * f : min;
    pz *= f;
  }
  return { x: halb(px), z: halb(pz) };
}

export function verschiebe(doc: KulisseDoc, ref: GriffRef, x: number, z: number): KulisseDoc {
  const g = griffe(doc).find((h) => h.ref.art === ref.art && h.ref.i === ref.i);
  if (!g) return doc;
  const p = platz(doc, ref.art, x, z, Math.max(g.rx, g.rz));
  const d = structuredClone(doc);
  if (ref.art === 'flaeche') Object.assign(d.flaechen[ref.i]!, p);
  else if (ref.art === 'teich') Object.assign(d.teich!, p);
  else if (ref.art === 'pflanzen') Object.assign(d.streu[ref.i]!.in!, p);
  else if (ref.art === 'tier') Object.assign(d.tiere[ref.i]!, p);
  else if (ref.art === 'muehle') Object.assign(d.muehle!, p);
  else {
    const h = d.gruppen[ref.i]!;
    // Der Rauch gehört zum Schornstein und zieht mit.
    d.rauch = d.rauch.map((r) => (Math.hypot(r[0] - h.x, r[2] - h.z) < 8 ? [r[0] + p.x - h.x, r[1], r[2] + p.z - h.z] : r));
    Object.assign(h, p);
  }
  return d;
}

export const vergroesserbar = (art: GriffArt): boolean => art === 'flaeche' || art === 'teich' || art === 'pflanzen' || art === 'tier' || art === 'muehle';

export function skaliere(doc: KulisseDoc, ref: GriffRef, f: number): KulisseDoc {
  const d = structuredClone(doc);
  const ellipse = (e: { rx: number; rz: number }) => {
    e.rx = halb(zahl(e.rx * f, 2, 20));
    e.rz = halb(zahl(e.rz * f, 2, 20));
  };
  if (ref.art === 'flaeche') ellipse(d.flaechen[ref.i]!);
  else if (ref.art === 'teich') ellipse(d.teich!);
  else if (ref.art === 'pflanzen') {
    const s = d.streu[ref.i]!;
    ellipse(s.in!);
    s.anzahl = Math.round(zahl(s.anzahl * f, 1, 40));
  } else if (ref.art === 'tier') d.tiere[ref.i]!.groesse = zahl(Math.round(d.tiere[ref.i]!.groesse * f * 10) / 10, 0.6, 3.5);
  else if (ref.art === 'muehle') d.muehle!.hoehe = zahl(Math.round(d.muehle!.hoehe * f * 10) / 10, 4, 10);
  return d;
}

export function entferne(doc: KulisseDoc, ref: GriffRef): KulisseDoc {
  const d = structuredClone(doc);
  if (ref.art === 'flaeche') d.flaechen.splice(ref.i, 1);
  else if (ref.art === 'teich') delete d.teich;
  else if (ref.art === 'pflanzen') d.streu.splice(ref.i, 1);
  else if (ref.art === 'tier') d.tiere.splice(ref.i, 1);
  else if (ref.art === 'muehle') delete d.muehle;
  else {
    const h = d.gruppen[ref.i]!;
    d.rauch = d.rauch.filter((r) => Math.hypot(r[0] - h.x, r[2] - h.z) >= 8);
    d.gruppen.splice(ref.i, 1);
  }
  return d;
}

/** Setzt etwas an eine Stelle. Ohne Platz (Höchstzahl erreicht) bleibt die Datei, wie sie ist, und `ref` ist null. */
export function setze(doc: KulisseDoc, werkzeug: string, x: number, z: number): { doc: KulisseDoc; ref: GriffRef | null } {
  const w = WERKZEUGE.find((v) => v.id === werkzeug);
  const nichts = { doc, ref: null };
  if (!w) return nichts;
  const d = structuredClone(doc);
  if (w.art === 'tier') {
    if (d.tiere.length >= GRENZEN.tiere) return nichts;
    const t = TIERE[w.id as keyof typeof TIERE];
    d.tiere.push({ art: w.id, ...platz(d, 'tier', x, z, t.r), r: t.r, groesse: t.groesse, tempo: t.tempo, anzahl: 1 });
    return { doc: d, ref: { art: 'tier', i: d.tiere.length - 1 } };
  }
  if (w.art === 'pflanzen') {
    if (d.streu.filter((s) => s.in).length >= GRENZEN.pflanzen) return nichts;
    const p = PFLANZEN[w.id as keyof typeof PFLANZEN];
    const saat = d.streu.reduce((a, s) => Math.max(a, s.saat), 0) + 1;
    d.streu.push({ modelle: [...p.modelle], anzahl: p.anzahl, groesse: [p.groesse[0], p.groesse[1]], saat, in: { ...platz(d, 'pflanzen', x, z, 5), rx: 5, rz: 4 } });
    return { doc: d, ref: { art: 'pflanzen', i: d.streu.length - 1 } };
  }
  if (w.art === 'flaeche') {
    if (d.flaechen.length >= GRENZEN.flaechen) return nichts;
    d.flaechen.push({ art: w.id as FlaechenArt, ...platz(d, 'flaeche', x, z, 6), rx: 6, rz: 5 });
    return { doc: d, ref: { art: 'flaeche', i: d.flaechen.length - 1 } };
  }
  if (w.art === 'teich') {
    d.teich = { ...platz(d, 'teich', x, z, 5), rx: 5, rz: 4 };
    return { doc: d, ref: { art: 'teich', i: 0 } };
  }
  d.muehle = { ...platz(d, 'muehle', x, z, 2.5), hoehe: 6.5 };
  return { doc: d, ref: { art: 'muehle', i: 0 } };
}

export interface Stimmung {
  id: string;
  name: string;
  himmel: KulisseDoc['himmel'];
  farben: KulisseDoc['gelaende']['farben'];
  gras: string;
}

export const STIMMUNGEN: readonly Stimmung[] = [
  { id: 'sommer', name: 'Sommer', himmel: BAUERNHOF_DOC.himmel, farben: BAUERNHOF_DOC.gelaende.farben, gras: BAUERNHOF_DOC.gras.farbe },
  { id: 'herbst', name: 'Herbst', himmel: { oben: '#8aaed0', horizont: '#f4e6cf' }, farben: { wiese: '#b5a04a', weide: '#c2ac54', acker: '#8a5a38', matsch: '#6f4e35', hof: '#c9aa7c', weizen: '#d99e48' }, gras: '#c3a84a' },
  { id: 'wueste', name: 'Wüste', himmel: { oben: '#5aa9e6', horizont: '#fbe9c6' }, farben: { wiese: '#e6c47e', weide: '#b9b45c', acker: '#c08e55', matsch: '#a97a48', hof: '#f0d9a2', weizen: '#d9ab55' }, gras: '#b9a24f' },
  { id: 'winter', name: 'Winter', himmel: { oben: '#8fb6da', horizont: '#eef4f8' }, farben: { wiese: '#eef3f6', weide: '#e2ecf2', acker: '#b9a596', matsch: '#9d8d80', hof: '#d9d2c5', weizen: '#dccfa8' }, gras: '#b9c9b4' },
  { id: 'abend', name: 'Abend', himmel: { oben: '#4b5a9a', horizont: '#f4a971' }, farben: { wiese: '#6f9556', weide: '#7fa462', acker: '#855c41', matsch: '#6b4c3b', hof: '#b99670', weizen: '#c99d55' }, gras: '#74a05a' },
];

export function mitStimmung(doc: KulisseDoc, id: string): KulisseDoc {
  const s = STIMMUNGEN.find((v) => v.id === id);
  if (!s) return doc;
  const d = structuredClone(doc);
  d.himmel = { ...s.himmel };
  d.gelaende.farben = { ...s.farben };
  d.gras.farbe = s.gras;
  return d;
}

export const stimmungVon = (doc: KulisseDoc): string | null => STIMMUNGEN.find((s) => s.farben.wiese === doc.gelaende.farben.wiese && s.himmel.oben === doc.himmel.oben)?.id ?? null;

export const WETTER_NAMEN: Record<Wetter, string> = { klar: 'Klar', schnee: 'Schnee', regen: 'Regen', laub: 'Fallendes Laub', funken: 'Glühwürmchen' };

export function mitWetter(doc: KulisseDoc, wetter: Wetter): KulisseDoc {
  return { ...structuredClone(doc), wetter };
}

/** Leeres Land mit Hügeln und Wald in der Ferne, als Grundlage der Vorlagen. */
function land(name: string, stimmung: string, wald: string[], gras: number): KulisseDoc {
  const d = structuredClone(BAUERNHOF_DOC);
  d.id = 'eigene';
  d.name = name;
  d.flaechen = [];
  d.wege = [];
  delete d.teich;
  d.reihen = [];
  d.zaeune = [];
  d.gruppen = [];
  d.tiere = [];
  delete d.muehle;
  d.rauch = [];
  d.streu = [{ modelle: wald, anzahl: 45, groesse: [3, 5], saat: 3, ring: [32, 74] }];
  d.gras.anzahl = gras;
  return mitStimmung(d, stimmung);
}

/** Hügel einer Insel: zwei Buckel an Land, ein paar Inselchen draußen. */
const INSEL_HUEGEL: KulisseDoc['gelaende']['huegel'] = [
  [-20, -15, 11, 3.2],
  [21, -10, 9, 2.4],
  [-42, -40, 13, 7],
  [36, -48, 15, 9],
  [52, -6, 9, 5],
];

/** Die Pirateninsel: Strand rund ums Brett, Palmen, Piratenschiffe, Wachturm und Schatz. */
function pirateninsel(): KulisseDoc {
  const d = land('Eigene Kulisse', 'sommer', [], 260);
  d.himmel = { oben: '#3f9fe0', horizont: '#ffe9c4' };
  d.gelaende.farben = { wiese: '#ecd292', weide: '#7fb457', acker: '#c79c62', matsch: '#b58a58', hof: '#f6e2ac', weizen: '#dfbb6e' };
  d.gelaende.huegel = structuredClone(INSEL_HUEGEL);
  d.gras = { anzahl: 500, bis: 27, farbe: '#8fbf4f' };
  d.meer = { radius: 26, farbe: '#2ba3c9' };
  d.flaechen = [
    { art: 'weide', x: -19, z: -13, rx: 9, rz: 8 },
    { art: 'weide', x: 19, z: -11, rx: 8, rz: 7 },
    { art: 'weide', x: -18, z: 13, rx: 6, rz: 5 },
    { art: 'hof', x: 0, z: 0, rx: 14, rz: 13 },
  ];
  const palmen = ['pirate-kit/palm-straight', 'pirate-kit/palm-bend', 'pirate-kit/palm-detailed-straight', 'pirate-kit/palm-detailed-bend'];
  const gruen = ['pirate-kit/grass-plant', 'nature-kit/plant_bushLarge', 'nature-kit/flower_redA'];
  d.streu = [
    { modelle: palmen, anzahl: 7, groesse: [1.3, 1.9], saat: 5, in: { x: -20, z: -13, rx: 7, rz: 6 } },
    { modelle: palmen, anzahl: 6, groesse: [1.3, 1.8], saat: 9, in: { x: 23, z: -8, rx: 5, rz: 5 } },
    { modelle: ['pirate-kit/palm-bend', 'pirate-kit/palm-straight'], anzahl: 3, groesse: [1, 1.3], saat: 12, in: { x: -18, z: 14, rx: 4, rz: 3 } },
    { modelle: gruen, anzahl: 26, groesse: [1, 1.6], saat: 21, ring: [15, 24] },
    { modelle: ['pirate-kit/rocks-a', 'pirate-kit/rocks-b', 'pirate-kit/rocks-c'], anzahl: 7, groesse: [0.5, 0.9], saat: 33, ring: [17, 25] },
    { modelle: palmen, anzahl: 5, groesse: [1.4, 1.8], saat: 41, in: { x: -42, z: -40, rx: 6, rz: 6 } },
    { modelle: palmen, anzahl: 6, groesse: [1.6, 2.1], saat: 43, in: { x: 36, z: -48, rx: 7, rz: 7 } },
  ];
  const t = (model: string, x: number, z: number, scale: number, rotY: KenneyPlacement['rotY'] = 0, y = 0): KenneyPlacement => ({ kit: 'pirate-kit', model, pos: [x, y, z], rotY, scale });
  d.gruppen = [
    { name: 'Piratenschiff', x: -8, z: -32, teile: [t('ship-pirate-large', 0, 0, 1.25, 90, -0.5)] },
    { name: 'Schiffswrack', x: 34, z: 8, teile: [t('ship-wreck', 0, 0, 1, 180, -0.9), t('rocks-b', 6, 5, 0.8, 90, -0.8)] },
    { name: 'Wachturm', x: 14, z: -13, teile: [t('tower-complete-small', 0, 0, 1.3), t('flag-pirate-high', 3, 2, 1.6), t('cannon', -3.5, 3.5, 1.4, 270), t('cannon-ball', -2, 5, 1.2, 0, 0.4)] },
    { name: 'Schatz', x: -13, z: -9, teile: [t('chest', 0, 0, 1.8, 0), t('tool-shovel', 2.2, 0.6, 1.1), t('barrel', -2.6, -0.8, 1.3), t('barrel', -2.2, 1, 1.1), t('crate', 1.2, -2.4, 1.5, 90)] },
    { name: 'Steg', x: 25, z: 11, teile: [t('structure-platform-dock', 0, 0, 1.4, 90), t('structure-platform-dock', 3.5, 0, 1.4, 90), t('boat-row-small', 4, 4.5, 1.3, 90, -0.2)] },
    { name: 'Lagerplatz', x: -14, z: 3, teile: [{ kit: 'nature-kit', model: 'campfire_logs', pos: [0, 0, 0], rotY: 0, scale: 4 }, { kit: 'nature-kit', model: 'campfire_stones', pos: [0, 0, 0], rotY: 0, scale: 4 }, t('bottle-large', 2.4, 1, 1.3), t('boat-row-large', -4, 3, 1.1, 90, 0.05)] },
  ];
  d.rauch = [[-14, 1, 3]];
  return mit(d, [
    ['animal-crab', -10, 11],
    ['animal-crab', 14, 6],
    ['animal-parrot', 10, -12],
    ['animal-monkey', -15, -14],
  ]);
}

function mit(doc: KulisseDoc, liste: [string, number, number][]): KulisseDoc {
  return liste.reduce((d, [w, x, z]) => setze(d, w, x, z).doc, doc);
}

export const VORLAGEN: readonly { id: string; name: string; doc: () => KulisseDoc }[] = [
  { id: 'insel', name: 'Pirateninsel', doc: pirateninsel },
  { id: 'bauernhof', name: 'Bauernhof', doc: () => ({ ...structuredClone(BAUERNHOF_DOC), id: 'eigene', name: 'Eigene Kulisse' }) },
  { id: 'wiese', name: 'Leere Wiese', doc: () => land('Eigene Kulisse', 'sommer', ['nature-kit/tree_default', 'nature-kit/tree_oak'], 1600) },
  {
    id: 'oase',
    name: 'Wüste mit Oase',
    doc: () =>
      mit(land('Eigene Kulisse', 'wueste', ['nature-kit/cactus_tall', 'nature-kit/cactus_short', 'nature-kit/rock_smallA'], 150), [
        ['weide', -16, -13],
        ['teich', -16, -13],
        ['palmen', -23, -16],
        ['palmen', -8, -19],
        ['kakteen', 17, -12],
        ['steine', 16, 8],
        ['animal-dog', -10, 10],
      ]),
  },
  {
    id: 'winter',
    name: 'Winterwald',
    doc: () =>
      mit(mitWetter(land('Eigene Kulisse', 'winter', ['nature-kit/tree_pineRoundA', 'nature-kit/tree_pineTallA', 'nature-kit/tree_pineDefaultA'], 250), 'schnee'), [
        ['nadelwald', -18, -18],
        ['nadelwald', 18, -16],
        ['teich', 14, 12],
        ['steine', -14, 8],
        ['animal-bunny', -10, -12],
        ['animal-dog', 11, -8],
      ]),
  },
];

const FARBE = /^#[0-9a-f]{6}$/i;
const istZahl = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});
const liste = (v: unknown, max: number): Record<string, unknown>[] => (Array.isArray(v) ? v.slice(0, max).map(obj) : []);
const n = (v: unknown, a: number, b: number, sonst = a): number => (istZahl(v) ? zahl(v, a, b) : sonst);
const modellDa = (name: unknown): name is string => {
  if (typeof name !== 'string') return false;
  const [kit, model] = name.split('/');
  return !!kit && !!model && hasKenneyModel({ kit, model });
};
const punkte = (v: unknown): [number, number][] => (Array.isArray(v) ? v.slice(0, 16) : []).filter((p): p is [number, number] => Array.isArray(p) && istZahl(p[0]) && istZahl(p[1])).map((p) => [n(p[0], -60, 60), n(p[1], -60, 60)]);
const ellipse = (v: Record<string, unknown>) => ({ x: n(v.x, -60, 60), z: n(v.z, -60, 60), rx: n(v.rx, 1, 30), rz: n(v.rz, 1, 30) });

/**
 * Liest eine gespeicherte oder fremde Kulissendatei. Übernommen wird nur, was bekannt ist, mit gedeckelten Zahlen;
 * Gelände und Grundform kommen immer vom Bauernhof. `null`, wenn es keine Kulissendatei ist.
 */
export function lesen(roh: unknown): KulisseDoc | null {
  const r = obj(roh);
  if (r.v !== 1) return null;
  const d = land('Eigene Kulisse', 'sommer', [], 0);
  d.streu = [];
  const h = obj(r.himmel);
  if (typeof h.oben === 'string' && FARBE.test(h.oben) && typeof h.horizont === 'string' && FARBE.test(h.horizont)) d.himmel = { oben: h.oben, horizont: h.horizont };
  const farben = obj(obj(r.gelaende).farben);
  for (const k of Object.keys(d.gelaende.farben) as FlaechenArt[]) {
    const f = farben[k];
    if (typeof f === 'string' && FARBE.test(f)) d.gelaende.farben[k] = f;
  }
  if (WETTER.includes(r.wetter as Wetter)) d.wetter = r.wetter as Wetter;
  const g = obj(r.gras);
  d.gras = { anzahl: Math.round(n(g.anzahl, 0, 1600)), bis: n(g.bis, 16, 40, 36), farbe: typeof g.farbe === 'string' && FARBE.test(g.farbe) ? g.farbe : d.gras.farbe };
  const arten = Object.keys(d.gelaende.farben);
  d.flaechen = liste(r.flaechen, GRENZEN.flaechen)
    .filter((f) => arten.includes(f.art as string))
    .map((f) => ({ art: f.art as FlaechenArt, ...ellipse(f) }));
  d.wege = liste(r.wege, 8).map((w) => ({ breite: n(w.breite, 1, 6), punkte: punkte(w.punkte) }));
  if (r.teich) d.teich = ellipse(obj(r.teich));
  for (const s of liste(r.streu, 40)) {
    const modelle = (Array.isArray(s.modelle) ? s.modelle : []).filter(modellDa).slice(0, 6);
    if (!modelle.length) continue;
    const gr = Array.isArray(s.groesse) ? s.groesse : [];
    const ring = Array.isArray(s.ring) ? s.ring : null;
    d.streu.push({
      modelle,
      anzahl: Math.round(n(s.anzahl, 0, 70)),
      groesse: [n(gr[0], 0.5, 8), n(gr[1], 0.5, 8)],
      saat: Math.round(n(s.saat, 0, 1e6)),
      ...(s.in ? { in: ellipse(obj(s.in)) } : { ring: [n(ring?.[0], 0, 80, 30), n(ring?.[1], 0, 80, 74)] as [number, number] }),
    });
  }
  d.reihen = liste(r.reihen, 6)
    .filter((z) => modellDa(z.modell))
    .map((z) => ({ modell: z.modell as string, x: n(z.x, -60, 60), z: n(z.z, -60, 60), reihen: Math.round(n(z.reihen, 0, 12)), je: Math.round(n(z.je, 0, 16)), dx: n(z.dx, -5, 5), dz: n(z.dz, -5, 5), groesse: n(z.groesse, 0.5, 6) }));
  d.zaeune = liste(r.zaeune, 6)
    .filter((z) => modellDa(z.modell))
    .map((z) => ({ modell: z.modell as string, laenge: n(z.laenge, 1, 6), hoehe: n(z.hoehe, 0.5, 6), punkte: punkte(z.punkte) }));
  const meer = obj(r.meer);
  if (typeof meer.farbe === 'string' && FARBE.test(meer.farbe)) {
    d.meer = { radius: n(meer.radius, 18, 40, 26), farbe: meer.farbe };
    d.gelaende.huegel = structuredClone(INSEL_HUEGEL);
  }
  d.gruppen = liste(r.gruppen, 8).map((gruppe) => ({
    ...(typeof gruppe.name === 'string' ? { name: gruppe.name.slice(0, 20) } : {}),
    x: n(gruppe.x, -60, 60),
    z: n(gruppe.z, -60, 60),
    teile: liste(gruppe.teile, 200).flatMap((t): KenneyPlacement[] => {
      const pos = Array.isArray(t.pos) ? t.pos : [];
      if (typeof t.kit !== 'string' || typeof t.model !== 'string' || !hasKenneyModel({ kit: t.kit, model: t.model })) return [];
      const s = Array.isArray(t.scale) ? ([n(t.scale[0], 0.1, 20), n(t.scale[1], 0.1, 20), n(t.scale[2], 0.1, 20)] as [number, number, number]) : n(t.scale, 0.1, 20, 1);
      const rot = [0, 90, 180, 270].includes(t.rotY as number) ? (t.rotY as KenneyPlacement['rotY']) : 0;
      return [{ kit: t.kit, model: t.model, pos: [n(pos[0], -20, 20), n(pos[1], -5, 20), n(pos[2], -20, 20)], rotY: rot, scale: s }];
    }),
  }));
  let tiere = 0;
  d.tiere = liste(r.tiere, GRENZEN.tiere).flatMap((t) => {
    if (typeof t.art !== 'string' || !(t.art in TIERE)) return [];
    const anzahl = Math.min(Math.round(n(t.anzahl, 1, 4)), GRENZEN.tiere - tiere);
    if (anzahl < 1) return [];
    tiere += anzahl;
    return [{ art: t.art, x: n(t.x, -60, 60), z: n(t.z, -60, 60), r: n(t.r, 0, 8), groesse: n(t.groesse, 0.5, 3.5), tempo: n(t.tempo, 0, 4), anzahl }];
  });
  const m = obj(r.muehle);
  if (r.muehle) d.muehle = { x: n(m.x, -60, 60), z: n(m.z, -60, 60), hoehe: n(m.hoehe, 4, 10, 6.5) };
  d.rauch = (Array.isArray(r.rauch) ? r.rauch.slice(0, 1) : []).filter((p): p is [number, number, number] => Array.isArray(p) && p.length === 3 && p.every(istZahl));
  return d;
}

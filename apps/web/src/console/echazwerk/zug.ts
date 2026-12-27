/*
 * Umbauten im Echazwerk: was die Hand will (`Zug`) und was der Kern daraus macht. Rein. Die Bauansicht prüft damit das
 * Geisterbild, der Arbeitsfaden baut mit denselben Regeln; sein Wort gilt.
 */
import { BUILDING, BUILDINGS, RECIPES, WARE, WARES, WORK_SITES, checkEdit, defaultRecipe, laneDir, laneTier, laneValue, opposite, type Dir, type Edit, type Plot, type Refusal, type SiteSpec } from '@brett-und-blatt/fabrik';
import { setzePlan, type Bauplan } from './bauplan';
import { beltEdit, placeEdit, type BeltParts } from '@brett-und-blatt/fabrik/plan';
import type { Bau } from './protokoll';

/** Die freie Fabrik und die erste Stufe bauen ohne Material. */
export const SPEC: BauSpec = { ...WORK_SITES[0]!, charged: false };

/** Werkort mit dem, was in den Spielstufen dazukommt. */
export interface BauSpec extends SiteSpec {
  /** Obere Zeile des Mühlkanals (zwei Felder breit): Nur dort drehen sich Wasserräder. */
  kanal?: number;
  /** Feld oben links des Sägebocks (2 × 2), dort wird nicht gebaut. */
  bock?: number;
}

/** Der Mühlkanal und der Sägebock der Spielstufen, in Feldern. */
export const KANAL = 10;
export const BOCK = 40 * WORK_SITES[0]!.width + 60;

/** Ab Stufe 2 kosten Werkstätten Bretter, und die Zahl der Häuser ist begrenzt (Gesamtplan, Spielphasen). */
export function stufenSpec(epoche: number): BauSpec {
  if (epoche < 2) return SPEC;
  return { ...SPEC, charged: true, maxMachines: epoche === 2 ? 25 : epoche === 3 ? 45 : epoche === 4 ? 80 : 140, bock: BOCK, ...(epoche >= 3 ? { kanal: KANAL } : {}) };
}

/** Liegt das Feld auf dem Sägebock? */
export function amBock(spec: BauSpec, feld: number): boolean {
  if (spec.bock === undefined) return false;
  const [x, y] = [(feld % spec.width) - (spec.bock % spec.width), Math.floor(feld / spec.width) - Math.floor(spec.bock / spec.width)];
  return x >= 0 && x < 2 && y >= 0 && y < 2;
}

export type Zug =
  | { art: 'bahn'; teile: BeltParts }
  /** `ware` -1 = keine Wahl. */
  | { art: 'haus'; type: number; feld: number; ware: number }
  /** Ein Zug Wellen; belegte Felder werden übersprungen. */
  | { art: 'wellen'; felder: number[] }
  | { art: 'abreissen'; felder: number[] }
  /** Bahnfeld eine Vierteldrehung weiter; auf einer Kreuzung kehrt die Brücke um. */
  | { art: 'drehen'; feld: number }
  /** Ein Bauplan mit der Ecke oben links auf (x, y). */
  | { art: 'bauplan'; plan: Bauplan; x: number; y: number };

export const GRUENDE: Record<Refusal, string> = {
  ground: 'Hier endet die Baufläche.',
  occupied: 'Hier ist kein Platz, da steht schon etwas.',
  bridge: 'Eine Brücke geht nur quer über eine gerade Bahn.',
  limit: 'Mehr davon passt nicht auf diese Baufläche.',
  material: 'Dafür fehlen Bretter. Säg welche am Sägebock.',
  route: 'Diese Verbindung geht nicht.',
  unknown: 'Das geht hier nicht.',
  nothing: 'Hier ändert sich nichts.',
};

/** Die Änderung zum Zug oder der Grund, warum es sie nicht gibt. */
export function aenderungFuer(plot: Plot, zug: Zug): { edit: Edit; grund: null } | { edit: null; grund: string } {
  const nein = (grund: string): { edit: null; grund: string } => ({ edit: null, grund });
  switch (zug.art) {
    case 'bauplan': {
      // Nur die Prüfung; gesetzt wird in `Ort.baue`, das auch den Rest für den Bauhelfer behält.
      const r = setzePlan(plot, zug.plan, zug.x, zug.y);
      return 'grund' in r ? nein(r.grund) : { edit: r.edit ?? {}, grund: null };
    }
    case 'bahn':
      return pruefe(plot, beltEdit(plot, zug.teile));
    case 'haus': {
      if (BUILDINGS[zug.type]?.kind === 'sorter' && zug.ware < 0) return nein('Wähle zuerst, welche Ware geradeaus fährt.');
      const { kanal } = plot.spec as BauSpec;
      if (zug.type === BUILDING['water-wheel'] && kanal !== undefined) {
        // Das Rad rastet in den Kanal ein, wenn man nah genug zielt.
        const y = Math.floor(zug.feld / plot.width);
        if (y < kanal - 2 || y > kanal + 3) return nein('Das Wasserrad dreht sich nur im Mühlkanal, oben bei den Wellen im Wasser.');
        const at = kanal * plot.width + Math.min(zug.feld % plot.width, plot.width - 2);
        return pruefe(plot, { addBuildings: [{ id: plot.nextBuilding, type: zug.type, at, recipe: -1, filter: -1 }] });
      }
      const r = placeEdit(plot, zug.type, zug.feld, defaultRecipe(zug.type), zug.ware);
      if (!r.edit) return nein(GRUENDE[r.reason!]);
      const grund = verboten(plot, zug.type, r.edit.addBuildings![0]!.at);
      return grund ? nein(grund) : { edit: r.edit, grund: null };
    }
    case 'wellen': {
      const felder = [...new Set(zug.felder)].filter((f) => !plot.owner[f] && !plot.lanes[f * 2] && !plot.lanes[f * 2 + 1] && !amBock(plot.spec, f));
      if (felder.length === 0) return nein('Hier ist kein Platz für eine Welle.');
      return pruefe(plot, { addBuildings: felder.map((at, i) => ({ id: plot.nextBuilding + i, type: BUILDING.shaft, at, recipe: -1, filter: -1 })) });
    }
    case 'abreissen': {
      const lanes = zug.felder.flatMap((f) => [f * 2, f * 2 + 1]).filter((lane) => plot.lanes[lane]).map((lane): [number, number] => [lane, 0]);
      const removeBuildings = [...new Set(zug.felder.map((f) => plot.owner[f]!).filter(Boolean))];
      return lanes.length + removeBuildings.length > 0 ? pruefe(plot, { lanes, removeBuildings }) : nein('Hier ist nichts zum Abreißen.');
    }
    case 'drehen': {
      const [unten, oben] = [plot.lanes[zug.feld * 2]!, plot.lanes[zug.feld * 2 + 1]!];
      if (!unten && !oben) return nein(plot.owner[zug.feld] ? 'Häuser musst du nicht drehen: Bahnen dürfen an jeder Seite anschließen.' : 'Hier liegt keine Bahn zum Drehen.');
      const [lane, wert] = oben ? [zug.feld * 2 + 1, oben] : [zug.feld * 2, unten];
      const dir = laneDir(wert);
      return pruefe(plot, { lanes: [[lane, laneValue(oben ? opposite(dir) : (((dir + 1) & 3) as Dir), laneTier(wert))]] });
    }
  }
}

/** Kanal und Sägebock gehören nicht zur Baufläche. Wellen dürfen in den Kanal. */
function verboten(plot: Plot, type: number, at: number): string | null {
  const { kanal } = plot.spec as BauSpec;
  const { width, height, kind } = BUILDINGS[type]!;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) if (amBock(plot.spec, at + y * plot.width + x)) return 'Da steht der Sägebock.';
  }
  const oben = Math.floor(at / plot.width);
  return kanal !== undefined && kind !== 'shaft' && oben + height > kanal && oben < kanal + 2 ? 'Im Mühlkanal steht nur das Wasserrad.' : null;
}

function pruefe(plot: Plot, edit: Edit): { edit: Edit; grund: null } | { edit: null; grund: string } {
  const grund = checkEdit(plot, edit);
  return grund ? { edit: null, grund: GRUENDE[grund] } : { edit, grund: null };
}

const plaetze = new WeakMap<Bau, Plot>();

/** Der gemeldete Bau in der Form, die der Kern zum Prüfen braucht. */
export function bauplatz(bau: Bau, spec: SiteSpec, bretter = 0): Plot {
  let plot = plaetze.get(bau);
  if (!plot) {
    const owner = new Int32Array(bau.breite * bau.hoehe);
    const buildings = new Map(bau.gebaeude.map((b) => {
      const type = BUILDINGS[b.type]!;
      for (let y = 0; y < type.height; y++) owner.fill(b.id, b.at + y * bau.breite, b.at + y * bau.breite + type.width);
      // `filter` braucht der Kern nicht, die Anzeige nennt damit die Ware der Sortierweiche.
      return [b.id, { id: b.id, type, at: b.at, recipe: RECIPES[defaultRecipe(b.type)] ?? null, filter: b.filter }] as const;
    }));
    plot = {
      spec, id: spec.id, width: bau.breite, height: bau.hoehe, blocked: new Uint8Array(owner.length), lanes: bau.spuren, owner, buildings,
      belts: bau.spuren.reduce((n, v) => n + (v ? 1 : 0), 0), machines: bau.gebaeude.filter((b) => BUILDINGS[b.type]!.kind === 'machine').length,
      stock: WARES.map(() => 0), nextBuilding: Math.max(0, ...buildings.keys()) + 1, routes: new Map(),
    };
    for (const feld of spec.blocked ?? []) plot.blocked[feld] = 1;
    plaetze.set(bau, plot);
  }
  // Der Stapel ändert sich auch ohne Umbau, der Ort derselbe Plan mit anderem Bestand wäre sonst veraltet.
  if (plot.spec !== spec || plot.stock[WARE.board] !== bretter) {
    plot = { ...plot, spec, id: spec.id, stock: plot.stock.map((n, ware) => (ware === WARE.board ? bretter : n)) };
    plaetze.set(bau, plot);
  }
  return plot;
}

const mengen = (liste: readonly (readonly [number, number])[]): string => liste.map(([ware, n]) => `${n} ${WARES[ware]!.name}`).join(' und ');

/** „2 Korn → 1 Mehl“, bei Quellen nur die Ware, sonst ein kurzer Satz zur Aufgabe. */
export function wasEsTut(type: number): string {
  const { kind, key } = BUILDINGS[type]!;
  const rezept = RECIPES[defaultRecipe(type)];
  if (rezept) return rezept.inputs.length > 0 ? `${mengen(rezept.inputs)} → ${mengen(rezept.outputs)}` : `gibt ${WARES[rezept.outputs[0]![0]]!.name}`;
  if (kind === 'router') return key === 'merger' ? 'macht aus zwei Bahnen eine' : 'macht aus einer Bahn zwei';
  if (kind === 'sorter') return 'eine Ware fährt geradeaus, der Rest biegt ab';
  if (kind === 'store') return 'bewahrt 100 Waren auf';
  if (kind === 'wheel') return 'dreht sich im Mühlkanal und treibt die Wellen an';
  if (kind === 'shaft') return 'bringt die Kraft vom Rad zu den Werkstätten';
  return kind === 'yard' ? 'nimmt alles an, gibt eine Ware aus' : 'nimmt alles an und zählt';
}

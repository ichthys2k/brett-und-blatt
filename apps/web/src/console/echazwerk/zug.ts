/*
 * Umbauten im Echazwerk: was die Hand will (`Zug`) und was der Kern daraus macht. Rein. Die Bauansicht prüft damit das
 * Geisterbild, der Arbeitsfaden baut mit denselben Regeln; sein Wort gilt.
 */
import { BUILDINGS, RECIPES, WARES, WORK_SITES, checkEdit, defaultRecipe, laneDir, laneTier, laneValue, opposite, type Dir, type Edit, type Plot, type Refusal, type SiteSpec } from '@brett-und-blatt/fabrik';
import { beltEdit, placeEdit, type BeltParts } from '@brett-und-blatt/fabrik/plan';
import type { Bau } from './protokoll';

/** Kosten und Freischaltung kommen später (A4 und A5); bis dahin baut die Probe ohne Material. */
export const SPEC = { ...WORK_SITES[0]!, charged: false };

export type Zug =
  | { art: 'bahn'; teile: BeltParts }
  /** `ware` -1 = keine Wahl. */
  | { art: 'haus'; type: number; feld: number; ware: number }
  | { art: 'abreissen'; felder: number[] }
  /** Bahnfeld eine Vierteldrehung weiter; auf einer Kreuzung kehrt die Brücke um. */
  | { art: 'drehen'; feld: number };

export const GRUENDE: Record<Refusal, string> = {
  ground: 'Hier endet die Baufläche.',
  occupied: 'Hier ist kein Platz, da steht schon etwas.',
  bridge: 'Eine Brücke geht nur quer über eine gerade Bahn.',
  limit: 'Mehr davon passt nicht auf diese Baufläche.',
  material: 'Dafür fehlt Baumaterial.',
  route: 'Diese Verbindung geht nicht.',
  unknown: 'Das geht hier nicht.',
  nothing: 'Hier ändert sich nichts.',
};

/** Die Änderung zum Zug oder der Grund, warum es sie nicht gibt. */
export function aenderungFuer(plot: Plot, zug: Zug): { edit: Edit; grund: null } | { edit: null; grund: string } {
  const nein = (grund: string): { edit: null; grund: string } => ({ edit: null, grund });
  switch (zug.art) {
    case 'bahn':
      return pruefe(plot, beltEdit(plot, zug.teile));
    case 'haus': {
      if (BUILDINGS[zug.type]?.kind === 'sorter' && zug.ware < 0) return nein('Wähle zuerst, welche Ware geradeaus fährt.');
      const r = placeEdit(plot, zug.type, zug.feld, defaultRecipe(zug.type), zug.ware);
      return r.edit ? { edit: r.edit, grund: null } : nein(GRUENDE[r.reason!]);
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

function pruefe(plot: Plot, edit: Edit): { edit: Edit; grund: null } | { edit: null; grund: string } {
  const grund = checkEdit(plot, edit);
  return grund ? { edit: null, grund: GRUENDE[grund] } : { edit, grund: null };
}

const plaetze = new WeakMap<Bau, Plot>();

/** Der gemeldete Bau in der Form, die der Kern zum Prüfen braucht. */
export function bauplatz(bau: Bau, spec: SiteSpec): Plot {
  let plot = plaetze.get(bau);
  if (!plot) {
    const owner = new Int32Array(bau.breite * bau.hoehe);
    const buildings = new Map(bau.gebaeude.map((b) => {
      const type = BUILDINGS[b.type]!;
      for (let y = 0; y < type.height; y++) owner.fill(b.id, b.at + y * bau.breite, b.at + y * bau.breite + type.width);
      return [b.id, { id: b.id, type, at: b.at, recipe: RECIPES[defaultRecipe(b.type)] ?? null }] as const;
    }));
    plot = {
      spec, id: spec.id, width: bau.breite, height: bau.hoehe, blocked: new Uint8Array(owner.length), lanes: bau.spuren, owner, buildings,
      belts: bau.spuren.reduce((n, v) => n + (v ? 1 : 0), 0), machines: bau.gebaeude.filter((b) => BUILDINGS[b.type]!.kind === 'machine').length,
      stock: WARES.map(() => 0), nextBuilding: Math.max(0, ...buildings.keys()) + 1, routes: new Map(),
    };
    for (const feld of spec.blocked ?? []) plot.blocked[feld] = 1;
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
  return kind === 'yard' ? 'nimmt alles an, gibt eine Ware aus' : 'nimmt alles an und zählt';
}

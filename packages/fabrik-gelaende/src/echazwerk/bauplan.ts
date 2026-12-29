/*
 * Baupläne (Stufe 5): einen Rahmen kopieren und woanders wieder setzen. Rein. Ein Plan kennt nur, was ganz im Rahmen steht:
 * Häuser mit ihrer Wahl und Bahnfelder. Gesetzt wird in einem Zug; was die Bretter nicht hergeben, merkt sich der Bauhelfer.
 */
import { BUILDING, BUILDINGS, WARE, costOf, emptyFold, validFold, validHerd, type Edit, type Fold, type Plot } from '@brett-und-blatt/fabrik';
import { gesperrtGrund, type BauSpec } from './zug';

/** So viele Häuser und Bahnstücke passen in einen Plan (Gesamtplan: ein Befehl, eine Nachricht). */
export const MAX_TEILE = 500;

export interface PlanHaus {
  type: number;
  x: number;
  y: number;
  recipe: number;
  filter: number;
  /** Nur bei gefalteten Häusern. Eine Kopie kommt ohne ruhende Waren. */
  fold?: Fold;
  /** Tiere oder Ackerfelder einer Farm. */
  herd?: number;
}
export interface PlanBahn {
  x: number;
  y: number;
  /** 1: obere Bahn einer Brücke. */
  oben: 0 | 1;
  /** Richtung und Bahnart, wie im Kern. */
  wert: number;
}
export interface Bauplan {
  breite: number;
  hoehe: number;
  haeuser: PlanHaus[];
  bahnen: PlanBahn[];
}
/** Ein Haus, auf dessen Bretter der Bauhelfer wartet. `nr`: zu welchem Setzen es gehört. */
export interface HelferTeil {
  nr: number;
  type: number;
  at: number;
  recipe: number;
  filter: number;
  fold?: Fold;
  herd?: number;
}

export const teileVon = (plan: Bauplan): number => plan.haeuser.length + plan.bahnen.length;
export const preis = (type: number, fold?: Fold): number => costOf(BUILDINGS[type]!, fold).reduce((n, [, m]) => n + m, 0);
export const planPreis = (plan: Bauplan): number => plan.haeuser.reduce((n, h) => n + preis(h.type, h.fold), 0);

const mehr = (n: number, eins: string, viele: string): string => `${n} ${n === 1 ? eins : viele}`;
export const inhalt = (plan: Bauplan): string => `${mehr(plan.haeuser.length, 'Haus', 'Häuser')}, ${mehr(plan.bahnen.length, 'Bahnstück', 'Bahnstücke')}`;

/** Was zwischen den Ecken `a` und `b` ganz drinsteht, oder warum daraus kein Plan wird. */
export function kopiere(plot: Plot, a: number, b: number): { plan: Bauplan; halb: number } | { grund: string } {
  const w = plot.width;
  const [x0, x1] = [Math.min(a % w, b % w), Math.max(a % w, b % w)];
  const [y0, y1] = [Math.min(Math.floor(a / w), Math.floor(b / w)), Math.max(Math.floor(a / w), Math.floor(b / w))];
  const haeuser: PlanHaus[] = [];
  const bahnen: PlanBahn[] = [];
  const gesehen = new Set<number>();
  let halb = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const feld = y * w + x;
      for (const oben of [0, 1] as const) {
        const wert = plot.lanes[feld * 2 + oben]!;
        if (wert) bahnen.push({ x, y, oben, wert });
      }
      const id = plot.owner[feld]!;
      if (!id || gesehen.has(id)) continue;
      gesehen.add(id);
      const h = plot.buildings.get(id)!;
      const [hx, hy] = [h.at % w, Math.floor(h.at / w)];
      if (hx < x0 || hy < y0 || hx + h.type.width - 1 > x1 || hy + h.type.height - 1 > y1) halb++;
      else haeuser.push({ type: h.type.id, x: hx, y: hy, recipe: h.recipe?.id ?? -1, filter: (h as { filter?: number }).filter ?? -1, ...(h.fold ? { fold: emptyFold(h.fold) } : {}), ...(h.herd ? { herd: h.herd } : {}) });
    }
  }
  const teile = [...haeuser.map((h) => [h.x, h.y, h.x + BUILDINGS[h.type]!.width, h.y + BUILDINGS[h.type]!.height]), ...bahnen.map((s) => [s.x, s.y, s.x + 1, s.y + 1])];
  if (teile.length === 0) return { grund: halb ? 'Die Häuser stehen nur halb im Rahmen. Zieh ihn etwas größer.' : 'Im Rahmen steht nichts zum Kopieren.' };
  if (haeuser.length + bahnen.length > MAX_TEILE) return { grund: `Das ist zu groß: Ein Bauplan hat höchstens ${MAX_TEILE} Teile. Zieh den Rahmen kleiner.` };
  const links = Math.min(...teile.map((t) => t[0]!));
  const oben = Math.min(...teile.map((t) => t[1]!));
  return {
    halb,
    plan: {
      breite: Math.max(...teile.map((t) => t[2]!)) - links,
      hoehe: Math.max(...teile.map((t) => t[3]!)) - oben,
      haeuser: haeuser.map((h) => ({ ...h, x: h.x - links, y: h.y - oben })),
      bahnen: bahnen.map((s) => ({ ...s, x: s.x - links, y: s.y - oben })),
    },
  };
}

/** Die Felder, die ein Haus belegt. */
function footprintCells(breite: number, at: number, type: number): number[] {
  const { width, height } = BUILDINGS[type]!;
  return Array.from({ length: width * height }, (_, i) => at + Math.floor(i / width) * breite + (i % width));
}

/** Felder, auf die der Bauhelfer noch wartet: Dorthin kommt kein neuer Plan. */
export function reserviert(plot: Plot, rest: readonly HelferTeil[]): Set<number> {
  return new Set(rest.flatMap((t) => footprintCells(plot.width, t.at, t.type)));
}

/** Darf auf diesem Feld etwas neu entstehen? `haus`: Art des Hauses, -1 für eine Bahn. */
function frei(plot: Plot, feld: number, haus: number): boolean {
  const spec = plot.spec as BauSpec;
  if (plot.blocked[feld] || plot.owner[feld] || plot.lanes[feld * 2] || plot.lanes[feld * 2 + 1]) return false;
  const [x, y] = [feld % plot.width, Math.floor(feld / plot.width)];
  if (spec.bock !== undefined) {
    const [bx, by] = [x - (spec.bock % spec.width), y - Math.floor(spec.bock / spec.width)];
    if (bx >= 0 && bx < 2 && by >= 0 && by < 2) return false;
  }
  if (spec.kanal === undefined || haus < 0) return true;
  const nass = y === spec.kanal || y === spec.kanal + 1;
  return nass === (haus === BUILDING['water-wheel']);
}

export interface Lage {
  /** Warum es hier nicht geht, `null`: passt. */
  grund: string | null;
  /** Je Haus, ob sein Platz frei ist. */
  haeuser: boolean[];
  /** Felder unter Bahnen und Häusern, die nicht gehen. */
  falsch: number[];
}

/** Passt der Plan mit der Ecke oben links auf (x, y)? */
export function lage(plot: Plot, plan: Bauplan, x: number, y: number, rest: readonly HelferTeil[] = []): Lage {
  const w = plot.width;
  const belegt = reserviert(plot, rest);
  const falsch: number[] = [];
  const geht = (px: number, py: number, haus: number): boolean => {
    if (px < 0 || py < 0 || px >= w || py >= plot.height) return false;
    const feld = py * w + px;
    if (!belegt.has(feld) && frei(plot, feld, haus)) return true;
    falsch.push(feld);
    return false;
  };
  const draussen = x < 0 || y < 0 || x + plan.breite > w || y + plan.hoehe > plot.height;
  const haeuser = plan.haeuser.map((h) => {
    let gut = true;
    const { width, height } = BUILDINGS[h.type]!;
    for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) gut = geht(x + h.x + i, y + h.y + j, h.type) && gut;
    return gut;
  });
  let bahnen = true;
  for (const s of plan.bahnen) bahnen = geht(x + s.x, y + s.y, -1) && bahnen;
  if (draussen) return { grund: 'Hier ragt der Plan über die Baufläche hinaus.', haeuser, falsch };
  if (!bahnen || haeuser.includes(false)) return { grund: 'Hier ist kein Platz. Schieb den Plan auf eine freie Stelle.', haeuser, falsch };
  const maschine = (type: number): boolean => BUILDINGS[type]!.kind === 'machine';
  const viele = plot.machines + rest.filter((t) => maschine(t.type)).length + plan.haeuser.filter((h) => maschine(h.type)).length;
  if (plan.haeuser.some((h) => maschine(h.type)) && viele > plot.spec.maxMachines) {
    return { grund: `Mehr als ${plot.spec.maxMachines} Quellen und Werkstätten passen nicht.`, haeuser, falsch };
  }
  const yards = plan.haeuser.filter((h) => h.type === BUILDING.yard).length;
  if (yards && yards + [...plot.buildings.values()].filter((b) => b.type.id === BUILDING.yard).length > BUILDINGS[BUILDING.yard]!.maxPerSite!) {
    return { grund: 'Mehr Werkhöfe passen nicht.', haeuser, falsch };
  }
  const fremd = plan.haeuser.find((h) => (plot.spec as BauSpec).gesperrt?.includes(h.type));
  if (fremd) return { grund: gesperrtGrund(fremd.type), haeuser: plan.haeuser.map((h) => h !== fremd), falsch };
  if (plot.belts + plan.bahnen.length > plot.spec.maxBelts) return { grund: 'Mehr Bahnen passen nicht auf diese Baufläche.', haeuser, falsch };
  return { grund: null, haeuser, falsch };
}

const haus = (plot: Plot, t: Omit<HelferTeil, 'nr'>, i: number) => ({ id: plot.nextBuilding + i, type: t.type, at: t.at, recipe: t.recipe, filter: t.filter, ...(t.fold ? { fold: t.fold } : {}), ...(t.herd ? { herd: t.herd } : {}) });

/**
 * Setzt den Plan: Bahnen und alles Kostenlose sofort, Werkstätten der Reihe nach, solange die Bretter reichen. Der Rest
 * kommt nach `rest`, für den Bauhelfer. `edit` ist `null`, wenn noch gar nichts gebaut werden kann.
 */
export function setzePlan(plot: Plot, plan: Bauplan, x: number, y: number, rest: readonly HelferTeil[] = []): { edit: Edit | null; rest: Omit<HelferTeil, 'nr'>[] } | { grund: string } {
  const { grund } = lage(plot, plan, x, y, rest);
  if (grund) return { grund };
  const w = plot.width;
  let bretter = plot.stock[WARE.board]!;
  const jetzt: Omit<HelferTeil, 'nr'>[] = [];
  const spaeter: Omit<HelferTeil, 'nr'>[] = [];
  for (const h of plan.haeuser) {
    const t = { type: h.type, at: (y + h.y) * w + x + h.x, recipe: h.recipe, filter: h.filter, ...(h.fold ? { fold: h.fold } : {}), ...(h.herd ? { herd: h.herd } : {}) };
    const kostet = plot.spec.charged ? preis(h.type, h.fold) : 0;
    if (kostet <= bretter) {
      bretter -= kostet;
      jetzt.push(t);
    } else spaeter.push(t);
  }
  const lanes = plan.bahnen.map((s): [number, number] => [((y + s.y) * w + x + s.x) * 2 + s.oben, s.wert]);
  const edit = jetzt.length + lanes.length > 0 ? { lanes, addBuildings: jetzt.map((t, i) => haus(plot, t, i)) } : null;
  return { edit, rest: spaeter };
}

/**
 * Was der Bauhelfer jetzt bauen kann. `weg`: Dort steht inzwischen etwas anderes, das lässt er aus.
 * `edit` ist `null`, solange er nur wartet.
 */
export function helferSchritt(plot: Plot, rest: readonly HelferTeil[]): { edit: Edit | null; gebaut: HelferTeil[]; weg: HelferTeil[] } {
  let bretter = plot.stock[WARE.board]!;
  let maschinen = plot.machines;
  const gebaut: HelferTeil[] = [];
  const weg: HelferTeil[] = [];
  for (const t of rest) {
    if (!footprintCells(plot.width, t.at, t.type).every((feld) => frei(plot, feld, t.type))) {
      weg.push(t);
      continue;
    }
    const maschine = BUILDINGS[t.type]!.kind === 'machine';
    if (preis(t.type, t.fold) > bretter || (maschine && maschinen >= plot.spec.maxMachines)) continue;
    bretter -= preis(t.type, t.fold);
    if (maschine) maschinen++;
    gebaut.push(t);
  }
  return { edit: gebaut.length > 0 ? { addBuildings: gebaut.map((t, i) => haus(plot, t, i)) } : null, gebaut, weg };
}

/** Die gemerkten Häuser aus dem gesicherten Text der Stufe. */
export function helferAus(text: string | undefined, schluessel: 'helfer' | 'helfer2' = 'helfer'): HelferTeil[] {
  try {
    const liste = (JSON.parse(text ?? '') as Record<string, unknown>)[schluessel];
    if (!Array.isArray(liste)) return [];
    const ganz = (n: unknown): boolean => Number.isInteger(n);
    return (liste as HelferTeil[])
      .filter((t) => t && [t.nr, t.type, t.at, t.recipe, t.filter].every(ganz) && BUILDINGS[t.type] !== undefined && t.at >= 0 && (t.type === BUILDING.folded ? validFold(t.fold) : !t.fold) && validHerd(t.recipe, t.herd ?? 0))
      .slice(0, MAX_TEILE)
      .map(({ nr, type, at, recipe, filter, fold, herd }) => ({ nr, type, at, recipe, filter, ...(fold ? { fold } : {}), ...(herd ? { herd } : {}) }));
  } catch {
    return [];
  }
}

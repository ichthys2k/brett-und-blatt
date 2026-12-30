/*
 * Die wachsende Siedlung (#2577, D6): Was im Haus „Ziel“ eines Bauplatzes ankommt, versorgt die Siedlung daneben. Sie wächst vom
 * leeren Platz bis zur Bürgerstadt. Fehlt etwas, wartet nur das Wachsen; nichts brennt, niemand zieht aus, nichts kostet Unterhalt.
 * Alles folgt aus den Liefersummen und dem Bau im Stand (`site.delivered`): Gespeichert wird nichts, und alle Geräte zeigen dasselbe.
 * Rein, ohne three und DOM.
 */
import { WARE, isHeap, type WareKey } from '@brett-und-blatt/fabrik';
import { CELL_M } from '@brett-und-blatt/gelaende';
import { HANG, TAL, type Hill } from './hill';

/** Hausarten, die beste zuerst: So stehen sie auch vom Dorfplatz nach außen. */
export const HOUSE_KINDS = ['town', 'craft', 'hut'] as const;
export type HouseKind = (typeof HOUSE_KINDS)[number];
/** Einwohner je Haus. */
const PEOPLE: Record<HouseKind, number> = { town: 8, craft: 6, hut: 4 };

export interface Stage {
  name: string;
  /** Wer dazukommt. */
  who: string;
  /** Was dafür insgesamt geliefert sein muss, seit Anfang gezählt. */
  needs: Partial<Record<WareKey, number>>;
  /** Häuser, wenn die Stufe erreicht ist. */
  houses: Record<HouseKind, number>;
}

/**
 * Die Stufen. Startwerte: Ein Holzplatz bringt 15 Holz in der Minute, ein Backofen 12 Mutscheln, ein Steinmetz 10 Quader. Von den
 * Häusern dürfen je Stufe weder die besseren noch alle zusammen weniger werden, sonst schrumpfte etwas.
 */
export const STAGES: readonly Stage[] = [
  { name: 'Siedlungsplatz', who: 'Noch wohnt hier niemand.', needs: {}, houses: { town: 0, craft: 0, hut: 0 } },
  { name: 'Weiler', who: 'Die ersten Bauern ziehen ein.', needs: { wood: 20, water: 20 }, houses: { town: 0, craft: 0, hut: 3 } },
  { name: 'Bauerndorf', who: 'Mehr Bauern kommen und bauen einen Brunnen.', needs: { board: 40, grain: 40 }, houses: { town: 0, craft: 0, hut: 8 } },
  { name: 'Handwerkerdorf', who: 'Handwerker bauen Fachwerkhäuser.', needs: { board: 100, mutschel: 40 }, houses: { town: 0, craft: 6, hut: 7 } },
  { name: 'Marktort', who: 'Die ersten Bürger kommen, und es gibt einen Markt.', needs: { ashlar: 60, mutschel: 100 }, houses: { town: 3, craft: 10, hut: 5 } },
  { name: 'Bürgerstadt', who: 'Bürger wohnen in hohen Steinhäusern rund um den Turm.', needs: { board: 250, ashlar: 150, mutschel: 200 }, houses: { town: 9, craft: 11, hut: 4 } },
  // Ab hier braucht es Waren aus den Fernländern (D8). Nur hinten anhängen: So schrumpft keine Siedlung, die schon steht.
  { name: 'Glockenstadt', who: 'Eine Glocke ruft alle auf den Platz.', needs: { bell: 10 }, houses: { town: 13, craft: 9, hut: 2 } },
  { name: 'Gelehrtenstadt', who: 'Die Leute lesen Flugblätter und erzählen davon.', needs: { leaflet: 100 }, houses: { town: 18, craft: 6, hut: 0 } },
  { name: 'Baumeisterstadt', who: 'Mit Gerüsten und Riemen bauen alle noch höher.', needs: { scaffold: 30, 'drive-belt': 20 }, houses: { town: 24, craft: 0, hut: 0 } },
];

export interface Need {
  ware: number;
  have: number;
  want: number;
}

export interface Settlement {
  /** Nummer der erreichten Stufe in `STAGES`. */
  stage: number;
  /** Was die nächste Stufe braucht; leer, wenn alles erreicht ist. */
  needs: Need[];
  /** Weg zur nächsten Stufe, 0 bis 1. */
  progress: number;
  /** Häuser vom Dorfplatz nach außen. */
  houses: HouseKind[];
  people: number;
}

const needsOf = (stage: Stage, delivered: ArrayLike<number>): Need[] =>
  (Object.entries(stage.needs) as [WareKey, number][]).map(([key, want]) => ({ ware: WARE[key], want, have: Math.min(want, delivered[WARE[key]] ?? 0) }));

/** Stand der Siedlung aus den Liefersummen eines Platzes. Auch auf dem Weg zur nächsten Stufe kommen schon Häuser dazu. */
export function settlementOf(delivered: ArrayLike<number>): Settlement {
  let stage = 0;
  while (stage + 1 < STAGES.length && needsOf(STAGES[stage + 1]!, delivered).every((n) => n.have >= n.want)) stage++;
  const [now, next] = [STAGES[stage]!, STAGES[stage + 1]];
  const needs = next ? needsOf(next, delivered) : [];
  const progress = needs.length > 0 ? needs.reduce((sum, n) => sum + n.have / n.want, 0) / needs.length : 1;
  const houses: HouseKind[] = [];
  // Je Art zusammen mit den besseren: So wird jedes Haus mit der Zeit nur besser.
  let [before, after] = [0, 0];
  for (const kind of HOUSE_KINDS) {
    before += now.houses[kind];
    after += (next ?? now).houses[kind];
    const upTo = Math.floor(before + (after - before) * progress + 1e-9);
    while (houses.length < upTo) houses.push(kind);
  }
  return { stage, needs, progress, houses, people: houses.reduce((sum, kind) => sum + PEOPLE[kind], 0) };
}

/** Gibt es auf diesem Platz eine Siedlung? Ab dem ersten „Ziel“ oder der ersten Lieferung. */
export function hasSettlement(hill: Hill): boolean {
  return hill.site.delivered.some((n) => n > 0) || [...hill.site.buildings.values()].some((b) => b.type.kind === 'target');
}

/** Kantenlänge einer Hausstelle und Abstand der Stellen in Baufeldern. */
export const LOT = 4;
const PITCH = 6;
/** Mehr darf der Boden unter einem Haus nicht auseinanderliegen (Zentimeter). */
const MAX_STEP = 150;

export interface Lot {
  /** Ecke in Baufeldern. */
  x: number;
  y: number;
  /** Höhe des Sockels in Zentimetern: die höchste Stelle darunter. */
  level: number;
  /** Vierteldrehungen; die Tür schaut zum Dorfplatz. */
  turn: number;
}

/** Ist diese Stelle der Welt (Meter, Mitte der Hausstelle) schon belegt, etwa von einem Stadthaus oder Weg? */
export type Occupied = (x: number, z: number) => boolean;

/** Dorfplatz (Ecke in Baufeldern) auf Hang und Talplatz, gleich neben der Beispielfabrik. */
const CENTRES = new Map([[HANG.spec.id, [70, 66]], [TAL.spec.id, [38, 34]]] as const);

/**
 * Wo die Häuser eines Platzes stehen. Die Stellen haben eine feste Reihenfolge rund um den Dorfplatz; belegte werden übersprungen.
 * Baut jemand auf eine Hausstelle, zieht die Siedlung also von selbst weiter und steht nie auf Haus, Bahn, Graben oder Halde.
 */
export class Village {
  private readonly order: readonly { x: number; y: number }[];
  private readonly centre: readonly [number, number];
  private known: { key: string; lots: Lot[] } | null = null;

  constructor(private readonly hill: Hill, occupied: Occupied = () => false) {
    const { side, corner, spec } = hill.area;
    const water = new Set(hill.water);
    const deposits = [...hill.site.deposits.values()].filter((d) => !isHeap(d.ware, d.grow, d.rest));
    // Nur, was sich nie ändert: So bleibt der Dorfplatz, wo er ist.
    const fits = ({ x, y }: { x: number; y: number }): boolean => {
      if (x < 1 || y < 1 || x + LOT >= side || y + LOT >= side) return false;
      if (this.cells(x, y).some((cell) => water.has(cell))) return false;
      return !occupied(corner.x + x + LOT / 2, corner.z + y + LOT / 2);
    };
    const rich = ({ x, y }: { x: number; y: number }): boolean => this.cells(x, y).some((cell) => deposits.some((d) => d.area.has(cell)));
    const flat = ({ x, y }: { x: number; y: number }): boolean => {
      const cm = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]].map(([a, b]) => hill.firstCm(Math.floor(x / CELL_M) + a!, Math.floor(y / CELL_M) + b!));
      return Math.max(...cm) - Math.min(...cm) <= MAX_STEP;
    };
    const around = ([cx, cy]: readonly [number, number]) => {
      const reach = Math.ceil(side / PITCH);
      const lots: { x: number; y: number; away: number }[] = [];
      for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
        // Jede zweite Reihe versetzt: ein Dorf, kein Schachbrett.
        const [x, y] = [cx + i * PITCH + (j & 1) * (PITCH / 2), cy + j * PITCH];
        if (x > -LOT && y > -LOT && x < side && y < side) lots.push({ x, y, away: (x - cx) ** 2 + (y - cy) ** 2 });
      }
      return lots.sort((a, b) => a.away - b.away || a.y - b.y || a.x - b.x);
    };
    const fixed = CENTRES.get(spec.id);
    const quarter = (Math.round(side / 4 / CELL_M) * CELL_M) - LOT / 2;
    const far = side - quarter - LOT;
    const best = (fixed ? [fixed] : ([[quarter, quarter], [far, quarter], [quarter, far], [far, far]] as const)).map((centre) => {
      const lots = around(centre);
      return { centre, lots, score: fixed ? 0 : lots.slice(0, 25).reduce((n, lot) => n + (fits(lot) && flat(lot) ? (rich(lot) ? 1 : 3) : 0), 0) };
    }).reduce((a, b) => (b.score > a.score ? b : a));
    this.centre = best.centre;
    const lots = best.lots.filter(fits);
    // Auf Vorkommen erst, wenn sonst nichts frei ist; auf der Alb liegt überall Kalk.
    this.order = [...lots.filter((lot) => !rich(lot)), ...lots.filter(rich)];
  }

  private cells(x: number, y: number): number[] {
    return Array.from({ length: LOT * LOT }, (_, n) => (y + Math.floor(n / LOT)) * this.hill.area.side + x + (n % LOT));
  }

  /** Die ersten `count` freien Stellen; die erste ist der Dorfplatz. Auf einem vollen Platz sind es weniger. `reserved`: Felder eines Großprojekts. */
  lots(count: number, reserved: readonly number[] = []): readonly Lot[] {
    const { hill } = this;
    const { site } = hill;
    const key = `${hill.bau.fassung}:${hill.groundVersion}:${site.deposits.size}:${count}:${reserved.join()}`;
    if (this.known?.key === key) return this.known.lots;
    const heaps = hill.heaps;
    const lots: Lot[] = [];
    for (const { x, y } of this.order) {
      if (lots.length >= count) break;
      if (heaps.some((h) => x < h.x + h.width && x + LOT > h.x && y < h.y + h.height && y + LOT > h.y)) continue;
      const cells = this.cells(x, y);
      if (cells.some((cell) => reserved.includes(cell) || site.owner[cell] || site.lanes[cell * 2] || site.lanes[cell * 2 + 1])) continue;
      const heights = cells.map((cell) => site.heights?.[cell] ?? 0);
      const level = Math.max(...heights);
      if (level - Math.min(...heights) > MAX_STEP) continue;
      const [dx, dy] = [this.centre[0] - x, this.centre[1] - y];
      lots.push({ x, y, level, turn: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy >= 0 ? 0 : 2 });
    }
    this.known = { key, lots };
    return lots;
  }
}

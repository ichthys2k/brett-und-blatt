/*
 * Großprojekte (#2577, Z5): eine Baustelle auf einem Bauplatz, die in Abschnitten wächst. Jeder Abschnitt hat seine eigene Rechnung;
 * es zählt, was seit dem Beginn im Haus „Ziel“ dieses Platzes ankommt oder aus dem Vorrat gebracht wird. Zu viel Geliefertes gilt für
 * spätere Abschnitte. Fehlt etwas, wartet nur die Baustelle.
 *
 * Ein neues Projekt ist ein Eintrag in `PROJECTS` und seine Zeichnung in `projectScene.ts` (Web-App). Im Stand steht je Platz nur, was
 * hier `Project` heißt (Eintrag `projekte`); Katalog und Rechenkern wissen nichts davon. Rein, ohne three und DOM.
 */
import { WARE, WARES, isHeap, type WareKey } from '@brett-und-blatt/fabrik';
import type { Hill } from './hill';
import type { Need, Occupied } from './settlement';

export interface Section {
  name: string;
  /** Was man sieht, sobald er steht. */
  built: string;
  needs: Partial<Record<WareKey, number>>;
  /** Steht erst, wenn man ihn selbst nach Bauplan gebaut hat (`Project.toBuild`); der Bauplan liegt in der Web-App. */
  byHand?: true;
}

/** Fläche, die frei sein muss: Mitte so viele Felder hinter dem Anfang, Kantenlänge gerade. */
export interface Pad {
  along: number;
  size: number;
}

export interface ProjectKind {
  name: string;
  /** Wozu das gut ist, vor dem Beginn. */
  why: string;
  /** Was er kann, wenn er fertig ist. */
  perk: string;
  sections: readonly Section[];
  /** Vom unteren zum oberen Ende. */
  pads: readonly Pad[];
  /** Sucht sich einen Hang. */
  uphill: boolean;
  /** Fertig: Auf neuen Linien von und zu diesem Platz kostet der Anstieg keine Zeit. */
  liftsLines?: true;
}

/** Mengen sind Startwerte bis zur Probe mit Kindern. Alle Waren gibt es im Gelände (`HOUSES`). */
export const PROJECTS = {
  lift: {
    name: 'Lastenaufzug',
    why: 'Oben auf der Achalm werden Steine gebraucht. Tragen ist zu schwer. Bau einen Aufzug, der sie den Hang hinaufzieht!',
    perk: 'Der Aufzug hebt jetzt alles den Hang hinauf: Auf neuen Linien von und zu diesem Platz kostet der Anstieg keine Zeit mehr.',
    sections: [
      { name: 'Fundament', built: 'Das Fundament liegt.', needs: { ashlar: 40, gravel: 30 } },
      { name: 'Mast', built: 'Mast und Gerüste stehen.', needs: { wood: 40, board: 60 } },
      { name: 'Seil', built: 'Das Seil ist gespannt.', needs: { rope: 20 } },
      { name: 'Korb', built: 'Der Korb hängt am Seil und fährt.', needs: { board: 30, rope: 5 }, byHand: true },
    ],
    pads: [{ along: 0, size: 4 }, { along: 10, size: 2 }, { along: 20, size: 4 }],
    uphill: true,
    liftsLines: true,
  },
  church: {
    name: 'Marienkirche',
    why: 'Die Stadt wünscht sich eine Kirche wie die Marienkirche in Reutlingen, mit hohem Turm, Glocken und einem goldenen Engel obendrauf.',
    perk: 'Die Marienkirche steht: Oben läuten die Glocken, und auf dem Turm glänzt der goldene Engel.',
    sections: [
      { name: 'Fundament', built: 'Das Fundament liegt.', needs: { ashlar: 60, gravel: 40 } },
      { name: 'Langhaus', built: 'Die Mauern des Langhauses stehen.', needs: { ashlar: 80, wood: 30 } },
      { name: 'Dach', built: 'Das Dach ist gedeckt.', needs: { board: 80, scaffold: 6 } },
      { name: 'Turm', built: 'Der Turm ragt über die Stadt.', needs: { ashlar: 80, scaffold: 10 }, byHand: true },
      { name: 'Glocken', built: 'Die Glocken hängen.', needs: { bell: 3, rope: 10 } },
    ],
    pads: [{ along: 0, size: 6 }, { along: 6, size: 6 }, { along: 12, size: 4 }],
    uphill: false,
  },
  wall: {
    name: 'Stadtmauer',
    why: 'Früher hatte Reutlingen eine Mauer mit Toren und Türmen, um die Stadt zu schützen. Bau ein Stück davon, mit Tor und Wehrgang!',
    perk: 'Die Mauer steht: Auf dem Wehrgang dreht der Nachtwächter seine Runde.',
    sections: [
      { name: 'Fundament', built: 'Das Fundament liegt.', needs: { ashlar: 50, gravel: 60 } },
      { name: 'Mauer', built: 'Die Mauer steht, mit Zinnen.', needs: { ashlar: 120 } },
      { name: 'Tor', built: 'Das Tor ist eingehängt.', needs: { board: 40, wood: 30 }, byHand: true },
      { name: 'Türme', built: 'Die Türme stehen.', needs: { ashlar: 80, scaffold: 8 } },
      { name: 'Fahnen', built: 'Die Fahnen wehen.', needs: { cloth: 6, rope: 6 } },
    ],
    pads: [{ along: 0, size: 4 }, { along: 8, size: 4 }, { along: 16, size: 4 }],
    uphill: false,
  },
  castle: {
    name: 'Schloss Lichtenstein',
    why: 'Auf einem steilen Felsen über dem Echaztal steht Schloss Lichtenstein. Bau dein eigenes, mit Turm und Zugbrücke!',
    perk: 'Das Schloss steht: Um den Turm kreist jetzt ein Storch.',
    sections: [
      { name: 'Felsen', built: 'Der Felsen ist aufgemauert.', needs: { limestone: 80, gravel: 60 } },
      { name: 'Schloss', built: 'Die Mauern stehen.', needs: { ashlar: 100, wood: 30 } },
      { name: 'Dächer', built: 'Die Dächer sind gedeckt.', needs: { board: 60, copper: 10 } },
      { name: 'Turm', built: 'Der runde Turm steht.', needs: { ashlar: 80, scaffold: 8 } },
      { name: 'Zugbrücke', built: 'Die Zugbrücke ist herunter.', needs: { board: 40, rope: 15 } },
    ],
    pads: [{ along: 0, size: 4 }, { along: 8, size: 6 }],
    uphill: true,
  },
  bridge: {
    name: 'Neckarbrücke',
    why: 'Über den Neckar führt in Tübingen eine Steinbrücke, darunter fahren die Stocherkähne. Bau eine mit drei Bögen!',
    perk: 'Die Brücke steht: Unter ihr fährt jetzt ein Stocherkahn hindurch.',
    sections: [
      { name: 'Pfeiler', built: 'Die Pfeiler stehen.', needs: { ashlar: 80, mortar: 20 } },
      { name: 'Bögen', built: 'Die Bögen tragen.', needs: { beam: 20, ashlar: 60 } },
      { name: 'Fahrbahn', built: 'Die Fahrbahn ist gepflastert.', needs: { gravel: 80, mortar: 10 } },
      { name: 'Geländer', built: 'Geländer und Laternen stehen.', needs: { board: 30, iron: 8 } },
    ],
    pads: [{ along: 0, size: 4 }, { along: 8, size: 4 }, { along: 16, size: 4 }],
    uphill: false,
  },
  slide: {
    name: 'Holzrutsche',
    why: 'Die Holzfäller müssen die Stämme den Berg hinunterbringen. Bau ihnen eine lange Rutsche!',
    perk: 'Die Rutsche steht: Jetzt sausen die Stämme den Hang hinunter.',
    sections: [
      { name: 'Stützen', built: 'Die Stützen stehen.', needs: { wood: 60, beam: 10 } },
      { name: 'Rinne', built: 'Die Rinne ist gezimmert.', needs: { board: 90, nails: 20 } },
      { name: 'Fangbecken', built: 'Unten wartet das Fangbecken.', needs: { ashlar: 40, rope: 8 } },
    ],
    pads: [{ along: 0, size: 4 }, { along: 10, size: 2 }, { along: 20, size: 4 }],
    uphill: true,
  },
  terraces: {
    name: 'Weinberg',
    why: 'An sonnigen Hängen wächst Wein auf Terrassen mit Trockenmauern. Bau dir einen Weinberg!',
    perk: 'Der Weinberg steht: Schmetterlinge flattern über die Reben.',
    sections: [
      { name: 'Mauern', built: 'Die Mauern halten den Hang.', needs: { limestone: 100, gravel: 40 } },
      { name: 'Pfähle', built: 'Die Pfähle stecken.', needs: { wood: 60, rope: 6 } },
      { name: 'Reben', built: 'Die Reben ranken.', needs: { water: 60, grain: 20 } },
      { name: 'Kelter', built: 'Die Kelterhütte steht.', needs: { beam: 10, jug: 6 } },
    ],
    pads: [{ along: 0, size: 6 }, { along: 8, size: 6 }],
    uphill: true,
  },
} as const satisfies Record<string, ProjectKind>;
export type ProjectId = keyof typeof PROJECTS;
export const PROJECT_IDS = Object.keys(PROJECTS) as ProjectId[];
export const kindOf = (id: ProjectId): ProjectKind => PROJECTS[id];

/** Mitte der ersten Fläche (Ecke zwischen vier Baufeldern) und wohin es geht: 0 = +x, 1 = +y, 2 = -x, 3 = -y. */
export interface Place {
  x: number;
  y: number;
  turn: number;
}

export interface Project {
  kind: ProjectId;
  /** `null`: Gerade ist nirgends Platz; das Gelieferte zählt trotzdem. */
  place: Place | null;
  /** Je Ware die Liefersumme, ab der gezählt wird. */
  since: Record<number, number>;
  /** Der `byHand`-Abschnitt ist noch nicht selbst gebaut. Fehlt bei früher begonnenen Baustellen: Die wachsen wie bisher. */
  toBuild?: true;
}

const waresOf = (kind: ProjectKind): number[] => [...new Set(kind.sections.flatMap((s) => Object.keys(s.needs)))].map((key) => WARE[key as WareKey]);

export const newProject = (kind: ProjectId, place: Place, delivered: ArrayLike<number>): Project =>
  ({
    kind, place, since: Object.fromEntries(waresOf(kindOf(kind)).map((ware) => [ware, delivered[ware] ?? 0])),
    ...(kindOf(kind).sections.some((s) => s.byHand) ? { toBuild: true as const } : {}),
  });

export interface Progress {
  /** Abschnitt, an dem gebaut wird; so viele wie `sections`, wenn alles steht. */
  section: number;
  done: boolean;
  /** Was der laufende Abschnitt braucht. */
  needs: Need[];
  /** Je Abschnitt 0 bis 1. */
  parts: number[];
  /** Alles Material ist da, jetzt muss man den Abschnitt selbst bauen. */
  byHand?: true;
}

export function progressOf({ kind, since, toBuild }: Project, delivered: ArrayLike<number>): Progress {
  const { sections } = kindOf(kind);
  const left = new Map(waresOf(kindOf(kind)).map((ware) => [ware, Math.max(0, (delivered[ware] ?? 0) - (since[ware] ?? 0))]));
  const parts = sections.map(() => 0);
  for (const [section, { needs }] of sections.entries()) {
    const bill = (Object.entries(needs) as [WareKey, number][]).map(([key, want]): Need => ({ ware: WARE[key], want, have: Math.min(want, left.get(WARE[key])!) }));
    if (bill.some((n) => n.have < n.want)) {
      parts[section] = bill.reduce((sum, n) => sum + n.have / n.want, 0) / bill.length;
      return { section, done: false, needs: bill, parts };
    }
    // Er zeigt sich erst, wenn er selbst gebaut ist; das Gelieferte bleibt stehen und zählt dann.
    if (toBuild && sections[section]!.byHand) return { section, done: false, needs: bill, parts, byHand: true };
    for (const n of bill) left.set(n.ware, left.get(n.ware)! - n.want);
    parts[section] = 1;
  }
  return { section: sections.length, done: true, needs: [], parts };
}

/** Spart der fertige Aufzug auf diesem Platz den Linien den Anstieg? */
export const liftsLines = ({ project, site }: Hill): boolean => project !== null && kindOf(project.kind).liftsLines === true && progressOf(project, site.delivered).done;

// ---------------------------------------------------------------- Stelle

export const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** Die Flächen als Rechtecke in Baufeldern (Ecke und Kante). */
export function padsAt(kind: ProjectId, { x, y, turn }: Place): { x: number; y: number; size: number }[] {
  const [dx, dy] = STEPS[turn]!;
  return kindOf(kind).pads.map(({ along, size }) => ({ x: x + dx * along - size / 2, y: y + dy * along - size / 2, size }));
}

export function cellsAt(hill: Hill, kind: ProjectId, place: Place): number[] {
  const { side } = hill.area;
  return padsAt(kind, place).flatMap((pad) => Array.from({ length: pad.size * pad.size }, (_, n) => (pad.y + Math.floor(n / pad.size)) * side + pad.x + (n % pad.size)));
}

const inside = (hill: Hill, kind: ProjectId, place: Place): boolean =>
  padsAt(kind, place).every(({ x, y, size }) => x >= 1 && y >= 1 && x + size < hill.area.side && y + size < hill.area.side);

/** Felder, auf denen schon etwas steht, liegt oder fließt. */
function builtOn(hill: Hill): (cell: number) => boolean {
  const { site, heaps, water, area: { side } } = hill;
  const wet = new Set(water);
  return (cell) => {
    const [x, y] = [cell % side, Math.floor(cell / side)];
    return Boolean(site.owner[cell] || site.lanes[cell * 2] || site.lanes[cell * 2 + 1] || site.blocked[cell]) || wet.has(cell) || hill.baustelleAt(cell) !== null
      || heaps.some((h) => x >= h.x && x < h.x + h.width && y >= h.y && y < h.y + h.height);
  };
}

/** Steht der Baustelle dort nichts im Weg? */
export const isClear = (hill: Hill, kind: ProjectId, place: Place): boolean => inside(hill, kind, place) && !cellsAt(hill, kind, place).some(builtOn(hill));

/** Höher darf der Boden dazwischen nicht über die gerade Verbindung ragen (Zentimeter). */
const BULGE = 200;
/** So viele Felder um Gebautes bleiben möglichst frei. */
const AIR = 3;
/** Mehr Anstieg bringt der Stelle keinen Vorteil (Zentimeter). */
const RISE_MAX = 800;

/**
 * Die beste freie Stelle: am Hang, nahe an der Fabrik, nicht auf einem Vorkommen. `occupied` sagt, was die Stadt belegt, `avoid`, wo es
 * nur ungern steht (Siedlung). `null`, wenn nichts frei ist.
 */
export function findPlace(hill: Hill, kind: ProjectId, occupied: Occupied = () => false, avoid: (cell: number) => boolean = () => false): Place | null {
  const { site, area: { side, corner } } = hill;
  const { pads, uphill } = kindOf(kind);
  const built = builtOn(hill);
  const deposits = [...site.deposits.values()].filter((d) => !isHeap(d.ware, d.grow, d.rest));
  const taken = Array.from({ length: side * side }, (_, cell) => built(cell) || occupied(corner.x + (cell % side) + 0.5, corner.z + Math.floor(cell / side) + 0.5));
  // Je Feld, wie ungern: dicht an Gebautem, wo noch angebaut wird, auf Vorkommen und in der Siedlung.
  const cost = taken.map((_, cell) => (deposits.some((d) => d.area.has(cell)) ? 2 : 0) + (avoid(cell) ? 1 : 0));
  taken.forEach((yes, cell) => {
    if (!yes) return;
    const [cx, cy] = [cell % side, Math.floor(cell / side)];
    for (let y = Math.max(0, cy - AIR); y <= Math.min(side - 1, cy + AIR); y++) for (let x = Math.max(0, cx - AIR); x <= Math.min(side - 1, cx + AIR); x++) cost[y * side + x] = Math.max(2, cost[y * side + x]!);
  });
  const houses = [...site.buildings.values()].map((b) => [b.at % side, Math.floor(b.at / side)] as const);
  const middle = [0, 1].map((k) => (houses.length > 0 ? houses.reduce((sum, h) => sum + h[k]!, 0) / houses.length : side / 2));
  const heightAt = (x: number, y: number): number => site.heights?.[y * side + x] ?? 0;
  const length = pads.at(-1)!.along;
  let best: { place: Place; score: number } | null = null;
  for (let y = 2; y < side; y += 2) for (let x = 2; x < side; x += 2) for (let turn = 0; turn < 4; turn++) {
    const place = { x, y, turn };
    if (!inside(hill, kind, place)) continue;
    const [dx, dy] = STEPS[turn]!;
    const rise = heightAt(x + dx * length, y + dy * length) - heightAt(x, y);
    const away = Math.hypot(x + (dx * length) / 2 - middle[0]!, y + (dy * length) / 2 - middle[1]!);
    let score = (uphill ? Math.min(rise, RISE_MAX) / 40 : 0) - away / 4;
    if (best && score <= best.score) continue;
    let bulges = false;
    for (let n = 1; n < length && !bulges; n++) bulges = heightAt(x + dx * n, y + dy * n) > heightAt(x, y) + (rise * n) / length + BULGE;
    if (bulges) continue;
    const cells = cellsAt(hill, kind, place);
    if (cells.some((cell) => taken[cell])) continue;
    // Ohne Hang: je ebener, desto weniger Sockel.
    if (!uphill) {
      const heights = cells.map((cell) => site.heights?.[cell] ?? 0);
      score -= (Math.max(...heights) - Math.min(...heights)) / 40;
    }
    // Auch unter dem Seil soll möglichst nichts stehen.
    const between = Array.from({ length }, (_, n) => (y + dy * n) * side + x + dx * n);
    score -= Math.max(...[...cells, ...between].map((cell) => cost[cell]!)) * 8;
    if (!best || score > best.score) best = { place, score };
  }
  return best?.place ?? null;
}

// ---------------------------------------------------------------- Speichern

type Row = { site: number; kind: ProjectId; place: Place | null; since: [ware: number, n: number][]; toBuild?: true };

/** Eintrag `projekte`; `null`, wenn es keine gibt. */
export function projectsText(hills: readonly Hill[]): string | null {
  const rows = hills.flatMap(({ site, project }): Row[] => (project ? [{ site: site.id, kind: project.kind, place: project.place, since: Object.entries(project.since).map(([ware, n]) => [Number(ware), n]), ...(project.toBuild ? { toBuild: project.toBuild } : {}) }] : []));
  return rows.length > 0 ? JSON.stringify(rows) : null;
}

const isPlace = (v: unknown): v is Place => {
  const p = v as Place | null;
  return !!p && Number.isInteger(p.x) && Number.isInteger(p.y) && STEPS[p.turn] !== undefined;
};

/** Setzt die gespeicherten Projekte auf ihre Plätze; Unlesbares fällt weg. */
export function readProjects(text: string | null | undefined, hills: readonly Hill[]): void {
  try {
    const rows = JSON.parse(text ?? '[]') as Row[];
    for (const { site, kind, place, since, toBuild } of rows) {
      const hill = hills.find((h) => h.site.id === site);
      if (!hill || !Object.hasOwn(PROJECTS, kind) || !since.every(([ware, n]) => WARES[ware] && Number.isInteger(n))) continue;
      hill.project = { kind, place: isPlace(place) && inside(hill, kind, place) ? { x: place.x, y: place.y, turn: place.turn } : null, since: Object.fromEntries(since), ...(toBuild === true ? { toBuild } : {}) };
    }
  } catch {
    // Ohne lesbaren Eintrag gibt es keine Baustelle; die Fabrik lädt trotzdem.
  }
}

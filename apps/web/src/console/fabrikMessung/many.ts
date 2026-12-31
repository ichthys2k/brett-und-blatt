/*
 * Messaufbau für viele Bauplätze (Plan „Überall bauen“, E2): dicht nebeneinander liegende, voll bebaute Plätze, und was ihr
 * Stand kostet. Nur zum Messen, ohne React, three und DOM; nichts davon wird gespeichert. Gebaut wird am Zug `found` vorbei,
 * weil der bei `MAX_PLOTS` endet.
 */
import { TERRAIN_PLANT, loadFactory, saveFactory } from '@brett-und-blatt/fabrik';
import { createWorksite, loadWorksite, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { areaAt } from '@brett-und-blatt/fabrik-gelaende/area';
import { HANG, Hill, PIT_ID, TAL, type Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { MAX_PLOTS, areaOf, foundMove, recordOf, unpackGround, unpackRuns, type FoundMove, type PlotRecord } from '@brett-und-blatt/fabrik-gelaende/plots';
import { restoreWorks, storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { Works } from '@brett-und-blatt/fabrik-gelaende/works';

export const STAGES = [8, 24, 48, 64] as const;
/** Ketten je Platz: so viele passen auf 56 × 56 Felder, zusammen 108 Häuser. */
export const CHAINS = 12;
/** Mitte der Plätze (Kachel): von hier aus wird ringsum gefüllt. */
const CENTRE = { tx: 24, tz: -6 };
/** Spielzeit, bis die Bahnen gefüllt sind. */
const WARM_TICKS = 20 * 120;

type Fresh = ConstructorParameters<typeof Hill>[4];

function freshOf(move: FoundMove, side: number): NonNullable<Fresh> {
  return {
    ground: unpackGround(move.ground)!,
    deposits: move.deposits.map(([ware, amount, limit, grow, rest, runs], n) => ({ id: n + 1, ware, amount, limit, grow, rest, cells: unpackRuns(runs, side * side)! })),
  };
}

/** Die ersten `count` Kacheln rings um `CENTRE`, auf denen alle Ketten Platz haben. */
export function denseTiles(ground: Ground, count: number): FoundMove[] {
  const near: { tx: number; tz: number; away: number }[] = [];
  for (let dx = -8; dx <= 8; dx++) for (let dz = -8; dz <= 8; dz++) near.push({ tx: CENTRE.tx + dx, tz: CENTRE.tz + dz, away: dx * dx + dz * dz });
  near.sort((a, b) => a.away - b.away || a.tx - b.tx || a.tz - b.tz);
  const moves: FoundMove[] = [];
  for (const { tx, tz } of near) {
    if (moves.length === count) break;
    const area = areaAt(tx, tz);
    if (!area.buildable || area.existing !== null || area.keepGround) continue;
    const move = foundMove(area, ground.base);
    const plot = areaOf(recordOf(move, 0, '', []));
    if (new Hill(ground, plot, undefined, undefined, freshOf(move, plot.side)).terraces(CHAINS) === CHAINS) moves.push(move);
  }
  if (moves.length < count) throw new Error(`Nur ${moves.length} passende Kacheln gefunden.`);
  return moves;
}

/** Hang und Talplatz leer, dazu die eigenen Plätze voll bebaut und angelaufen. */
export function manyWorks(ground: Ground, moves: readonly FoundMove[]): Works {
  const hang = new Hill(ground);
  const names: string[] = [];
  const plots = moves.map((move, n) => {
    const record = recordOf(move, n, '', names);
    names.push(record.name);
    const area = areaOf(record);
    const hill = new Hill(ground, area, hang.ort.factory, undefined, freshOf(move, area.side));
    hill.terraces(CHAINS);
    return hill;
  });
  const works = new Works(hang, ground, plots);
  works.skip(WARM_TICKS);
  return works;
}

/** Was die Ablage schreibt: wie beim Sichern im Spiel, nur immer in einen leeren Werkort. */
export function storeMany(works: Works, now: number): { worksite: Worksite; entries: Record<string, string> } {
  const stored = storeWorks(createWorksite('fabrik-messung'), works, DIG_VERSIONS, now);
  if (!stored.ok) throw new Error(`Sichern ging nicht: ${stored.reason}`);
  return { worksite: stored.worksite, entries: saveWorksite(stored.worksite) };
}

/**
 * Lädt den Stand wieder. Bis `MAX_PLOTS` geht das wie im Spiel. Darüber liest `readPlots` den Stand als beschädigt; dann
 * laufen dieselben Schritte hier ohne diese Grenze.
 */
export function loadMany(ground: Ground, entries: Record<string, string>): Works {
  const read = loadWorksite(entries, DIG_VERSIONS);
  if (!read.ok) throw new Error(`Lesen ging nicht: ${read.reason}`);
  const { worksite } = read;
  const { saved } = worksite.plants.find((p) => p.id === TERRAIN_PLANT)!;
  const records = Object.entries(saved).filter(([key]) => key.startsWith('platz:')).map(([, text]) => {
    const { spec, ...rest } = JSON.parse(text) as Omit<PlotRecord, 'spec'> & { spec: Omit<PlotRecord['spec'], 'streams'> & { streams: { cells: string; flow: number }[] } };
    const streams = spec.streams.map(({ cells, flow }) => ({ cells: unpackRuns(cells, spec.width * spec.height)!, flow }));
    return { ...rest, keep: false, spec: { ...spec, streams } };
  }).sort((a, b) => a.n - b.n);
  if (records.length <= MAX_PLOTS) {
    const restored = restoreWorks(worksite, ground, DIG_VERSIONS);
    if (!restored.ok) throw new Error(`Laden ging nicht: ${restored.reason}`);
    return restored.works;
  }
  return loadUnlimited(ground, worksite, saved, records);
}

export function loadUnlimited(ground: Ground, worksite: Worksite, saved: Record<string, string>, records: readonly PlotRecord[]): Works {
  const loaded = loadFactory([HANG.spec, TAL.spec, ...records.map((r) => r.spec)], saved);
  if (!loaded.ok) throw new Error(`Laden ging nicht: ${loaded.reason}`);
  const mined = loaded.factory.sites.find((s) => s.id === HANG.spec.id)!.deposits.get(PIT_ID)?.mined ?? 0;
  const hills = [HANG, TAL, ...records.map(areaOf)].map((area) => {
    const pit = worksite.pits.find((p) => p.region.id === area.region.id)!;
    return new Hill(ground, area, loaded.factory, { ground: pit.ground, columns: pit.columns, mined });
  });
  for (const hill of hills) hill.pitState();
  const [hang, tal, ...own] = hills;
  return new Works(hang!, tal!, own);
}

export interface Cost {
  plots: number;
  houses: number;
  /** Zeichen der Fabrik samt Plätzen (`plants.saved`). */
  plantChars: number;
  /** Zeichen aller Einträge des Werkorts, auch des Bodens. */
  chars: number;
  loadMs: number;
  /** Mittel und 95-%-Wert von `TICKS` Takten. */
  tickMs: number;
  tickP95Ms: number;
  saveMs: number;
}

const TICKS = 200;
const median = (list: number[]): number => list.sort((a, b) => a - b)[Math.floor(list.length / 2)]!;

/** Misst Sichern, Laden und Takte an diesen Werken; sie rechnen dabei `TICKS` Takte weiter. */
export function measureWorks(ground: Ground, works: Works, now: () => number = () => performance.now()): Cost {
  const times: number[] = [];
  const start = works.hills[0]!.site.tick;
  for (let n = 1; n <= TICKS; n++) {
    const before = now();
    works.run(start + n, Infinity);
    times.push(now() - before);
  }
  times.sort((a, b) => a - b);
  const saves: number[] = [];
  const loads: number[] = [];
  let stored = storeMany(works, 0);
  for (let n = 0; n < 3; n++) {
    let before = now();
    stored = storeMany(works, 0);
    saves.push(now() - before);
    before = now();
    loadMany(ground, stored.entries);
    loads.push(now() - before);
  }
  const length = (entries: Record<string, string>): number => Object.values(entries).reduce((sum, text) => sum + text.length, 0);
  return {
    plots: works.hills.length - 2,
    houses: works.factory.sites.reduce((sum, site) => sum + site.buildings.size, 0),
    plantChars: length(stored.worksite.plants[0]!.saved),
    chars: length(stored.entries),
    loadMs: median(loads),
    tickMs: times.reduce((a, b) => a + b, 0) / TICKS,
    tickP95Ms: times[Math.ceil(TICKS * 0.95) - 1]!,
    saveMs: median(saves),
  };
}

/** Zum Prüfen, dass der Ladeweg nichts verliert. */
export const factoryText = (works: Works): string => JSON.stringify(saveFactory(works.factory));

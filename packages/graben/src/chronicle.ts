/**
 * Boden im Protokoll einer gemeinsamen Stadt: Nur der Server schreibt mit (`Chronicle`), und nur er nimmt zurück. Die Rücknahme
 * geht als Handgriff durch die gemeinsame Reihe, damit alle Geräte dasselbe rechnen. Regeln in docs/spiele/stadtwelt.md.
 */
import { CELL_M, TILE_CELLS, type Column, type DigSite } from '@brett-und-blatt/gelaende';
import { LEAD } from '@brett-und-blatt/werkort/live';
import { plotOf, type Change, type Journal, type Station, type StationKind, type Value } from '@brett-und-blatt/werkort';

/** Ein Schlüssel je Säule: `boden:<Gebiet>:<Nummer>`. */
export const soilKey = (region: string, index: number): string => `boden:${region}:${index}`;

export function readSoilKey(key: string): { region: string; index: number } | null {
  const match = /^boden:(.+):(\d+)$/.exec(key);
  return match ? { region: match[1]!, index: Number(match[2]) } : null;
}

/** Wie im Speicherformat: Oberkante des Gewachsenen, dann je Lage Stoff und Dicke. */
export const columnText = (column: Column | null): Value => column && [column.firm, ...column.loose.flat()].join(' ');

/** Nur für geprüfte Texte aus dem eigenen Protokoll; `validColumn` prüft danach gegen den Boden. */
export function readColumn(text: string): Column {
  const [firm, ...rest] = text.split(' ').map(Number);
  return { firm: firm!, loose: Array.from({ length: Math.floor(rest.length / 2) }, (_, k) => [rest[2 * k]!, rest[2 * k + 1]!] as const) };
}

export { LEAD };

/** So viele Säulen trägt ein Handgriff höchstens, damit die Nachricht klein bleibt. */
const COLUMNS_PER_COMMAND = 200;

export type RestoreCommand = { k: 'restore'; region: string; columns: readonly (readonly [index: number, column: Value])[] };

/** Die Rücknahme als Handgriffe. Schlüssel, die kein Boden sind, bleiben hier außen vor. */
export function restoreCommands(changes: readonly Change[]): RestoreCommand[] {
  const regions = new Map<string, [number, Value][]>();
  for (const [key, , value] of changes) {
    const at = readSoilKey(key);
    if (at) regions.set(at.region, [...(regions.get(at.region) ?? []), [at.index, value]]);
  }
  return [...regions].flatMap(([region, columns]) =>
    Array.from({ length: Math.ceil(columns.length / COLUMNS_PER_COMMAND) }, (_, k): RestoreCommand => ({ k: 'restore', region, columns: columns.slice(k * COLUMNS_PER_COMMAND, (k + 1) * COLUMNS_PER_COMMAND) })));
}

/** Werkbank oder Ofen zurückholen (`stands`) oder wegnehmen. */
export interface RestoreStation extends Pick<Station, 'i' | 'j' | 'turn'> {
  k: 'restoreStation';
  station: StationKind;
  stands: boolean;
}

/** Je Werkbank und Ofen ein Schlüssel; der Inhalt eines Ofens steht nicht im Protokoll. */
export const stationKey = ({ kind, i, j, turn }: Pick<Station, 'kind' | 'i' | 'j' | 'turn'>): string => `bank:${kind}:${i}:${j}:${turn}`;

export function readStationKey(key: string): Omit<RestoreStation, 'k' | 'stands'> | null {
  const match = /^bank:(bench|oven):(-?\d+):(-?\d+):([0-3])$/.exec(key);
  return match ? { station: match[1] as StationKind, i: Number(match[2]), j: Number(match[3]), turn: Number(match[4]) as Station['turn'] } : null;
}

/** Schreibt am Server mit, wer welche Säule geändert hat. */
export class Chronicle {
  /** Punkt → wer ihn oder einen Nachbarn zuletzt bewegt hat. Was von dort aus rutscht, geht auf diese Person. */
  private readonly cause = new Map<string, string>();
  private who: string | null = null;
  private ms = 0;

  constructor(readonly journal: Journal) {}

  /** Was ab jetzt geschieht, hat diese Person getan; `null` = es rutscht nur nach. */
  acting(who: string | null, ms: number): void {
    this.who = who;
    this.ms = ms;
  }

  /** Alles liegt still, also rutscht auch nichts mehr auf jemandes Rechnung. */
  still(): void {
    this.cause.clear();
  }

  attach(site: DigSite): void {
    const { region } = site;
    const width = region.tw * TILE_CELLS;
    site.watch = (index, before, after, from) => {
      // Nach einem Neustart weiß niemand mehr, wer das Rutschen ausgelöst hat.
      const who = this.who ?? this.cause.get(soilKey(region.id, from)) ?? '';
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) this.cause.set(soilKey(region.id, index + b * width + a), who);
      const x = (region.tx * TILE_CELLS + (index % width)) * CELL_M * 100;
      const z = (region.tz * TILE_CELLS + Math.floor(index / width)) * CELL_M * 100;
      this.journal.note(who, this.ms, plotOf(x, z), [[soilKey(region.id, index), columnText(before), columnText(after)]]);
    };
  }
}

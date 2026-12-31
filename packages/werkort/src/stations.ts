/**
 * Was man selbst aufstellt: Werkbank und Lehmofen. Jede Stelle nimmt ein Feld des Rasters ein; dessen vier Ecken gräbt niemand an.
 * Der Ofen rechnet nach der Uhrzeit, er schmilzt also auch weiter, wenn niemand spielt.
 */
import { editable, inRegion, type Region } from '@brett-und-blatt/gelaende';

export type StationKind = 'bench' | 'oven';
/** Vierteldrehungen; bei 0 blickt die Vorderseite nach +z. */
export type Turn = 0 | 1 | 2 | 3;

export interface Station {
  readonly kind: StationKind;
  /** Ecke des Felds mit den kleineren Nummern. */
  readonly i: number;
  readonly j: number;
  readonly turn: Turn;
  /** Nur im Ofen: so viele Eisen liegen darin, fertig oder noch nicht. */
  readonly load: number;
  /** Uhrzeit in Millisekunden, seit der das erste davon schmilzt. */
  readonly since: number;
}

export const MAX_STATIONS = 32;

/** Die vier Ecken eines Felds. */
export const cornersOf = ({ i, j }: Pick<Station, 'i' | 'j'>): readonly (readonly [number, number])[] => [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]];

const count = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const KINDS: readonly string[] = ['bench', 'oven'] satisfies StationKind[];

/**
 * Liest die gesicherten Zeilen; `null` = beschädigt. Jede Stelle muss ganz in einem der Gebiete liegen. `seamed`: Gebiete ohne
 * festen Rand (offenes Land und Bauplätze). Dort genügt eine Ecke: Etwas darf über die Naht reichen, auch wenn der Nachbar inzwischen fehlt.
 */
export function readStations(v: unknown, regions: readonly Region[], seamed: readonly Region[] = []): Station[] | null {
  if (!Array.isArray(v) || v.length > MAX_STATIONS) return null;
  const taken = new Set<string>();
  const out: Station[] = [];
  for (const row of v as unknown[]) {
    if (!Array.isArray(row) || row.length !== 6) return null;
    const [kind, i, j, turn, load, since] = row as unknown[];
    if (!KINDS.includes(kind as string) || !Number.isSafeInteger(i) || !Number.isSafeInteger(j) || !count(turn) || turn > 3 || !count(load) || !count(since)) return null;
    if (kind !== 'oven' && load > 0) return null;
    const station: Station = { kind: kind as StationKind, i: i as number, j: j as number, turn: turn as Turn, load, since };
    const corners = cornersOf(station);
    const onSeam = corners.some(([a, b]) => seamed.some((region) => inRegion(region, a, b)));
    if (!onSeam && !regions.some((region) => corners.every(([a, b]) => editable(region, a, b)))) return null;
    if (taken.has(`${i},${j}`)) return null;
    taken.add(`${i},${j}`);
    out.push(station);
  }
  return out;
}

export const stationRows = (stations: readonly Station[]): unknown[] => stations.map(({ kind, i, j, turn, load, since }) => [kind, i, j, turn, load, since]);

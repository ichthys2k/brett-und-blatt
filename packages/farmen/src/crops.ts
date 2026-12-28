/**
 * Säen und Ernten auf gehackten Feldern. Einmal gesät, wächst die Pflanze nach jeder Ernte wieder nach; nichts verwelkt. Gerechnet
 * wird aus der Uhrzeit, also auch während niemand spielt. Die Ernte liegt auf dem Hofstapel. Alles reines JSON.
 */
import { cellKey, inArea, type CellKey, type FarmArea, type FarmCells } from './cells';
import { cellGround, FIELD_MAX_RISE, type FarmGround } from './ground';

/** Schlüssel wie die Waren der Fabrik (Rezepte von `farm-field`). */
export type CropKind = 'grain' | 'flax' | 'madder';
export const CROPS: Readonly<Record<CropKind, string>> = { grain: 'Korn', flax: 'Flachs', madder: 'Krapp' };
const KINDS = Object.keys(CROPS) as CropKind[];

/** `since`: gesät oder zuletzt geerntet (Millisekunden). */
export interface Crop {
  kind: CropKind;
  since: number;
}

export interface Plot {
  crops: Readonly<Record<CellKey, Crop>>;
  /** Hofstapel: geerntete Waren je Sorte. */
  stack: Readonly<Partial<Record<CropKind, number>>>;
}

export const EMPTY_PLOT: Plot = { crops: {}, stack: {} };
/** Von der Saat bis zur Ernte. Startwert für die Probe. */
export const GROW_MS = 90_000;

/** 0 gesät, 1 halb hoch, 2 reif. */
export function cropStage({ since }: Crop, now: number): 0 | 1 | 2 {
  const age = now - since;
  return age >= GROW_MS ? 2 : age >= GROW_MS / 3 ? 1 : 0;
}

/** Wann sich das nächste Bild ändert; `null` = alles ist reif. */
export function nextStageAt({ crops }: Plot, now: number): number | null {
  let next = Infinity;
  for (const crop of Object.values(crops)) {
    const at = [crop.since + GROW_MS / 3, crop.since + GROW_MS].find((t) => t > now);
    if (at !== undefined && at < next) next = at;
  }
  return next === Infinity ? null : next;
}

export type TendRefusal = 'unusable';

export interface Tending {
  cells: FarmCells;
  plot: Plot;
  area: FarmArea;
  ground: FarmGround;
  /** Was auf ein leeres Feld gesät wird. */
  seed: CropKind;
  aim: { x: number; z: number };
  now: number;
}

/** Ein Handgriff am Feld: Reifes ernten, Leeres besäen. Wachsendes bleibt, so läuft man Reihen ab. */
export function tend({ cells, plot, area, ground, seed, aim, now }: Tending): { plot: Plot; refusal: TendRefusal | null } {
  const x = Math.floor(aim.x);
  const z = Math.floor(aim.z);
  const key = cellKey(x, z);
  const crop = plot.crops[key];
  if (cells[key] !== 'field' || !inArea(area, x, z)) return { plot, refusal: null };
  const { rise, wet, soil } = cellGround(ground, x, z);
  if (wet || !soil || rise > FIELD_MAX_RISE) return { plot, refusal: 'unusable' };
  if (crop) {
    if (cropStage(crop, now) < 2) return { plot, refusal: null };
    return {
      plot: { crops: { ...plot.crops, [key]: { kind: crop.kind, since: now } }, stack: { ...plot.stack, [crop.kind]: (plot.stack[crop.kind] ?? 0) + 1 } },
      refusal: null,
    };
  }
  return { plot: { ...plot, crops: { ...plot.crops, [key]: { kind: seed, since: now } } }, refusal: null };
}

/** Saat geht mit ihrem Feld; der Hofstapel bleibt. */
export function prunePlot(plot: Plot, cells: FarmCells): Plot {
  const all = Object.entries(plot.crops);
  const kept = all.filter(([key]) => cells[key as CellKey] === 'field');
  return kept.length === all.length ? plot : { ...plot, crops: Object.fromEntries(kept) };
}

/** Prüft einen Stand aus fremden Daten. */
export function validPlot(v: unknown, area: FarmArea): v is Plot {
  const record = (o: unknown): o is Record<string, unknown> => typeof o === 'object' && o !== null && !Array.isArray(o);
  if (!record(v) || !record(v.crops) || !record(v.stack)) return false;
  const crops = Object.entries(v.crops).every(([key, crop]) => {
    const [x, z] = key.split(',').map(Number) as [number, number];
    return Number.isInteger(x) && Number.isInteger(z) && key === cellKey(x, z) && inArea(area, x, z)
      && record(crop) && KINDS.includes(crop.kind as CropKind) && Number.isFinite(crop.since);
  });
  return crops && Object.entries(v.stack).every(([kind, n]) => KINDS.includes(kind as CropKind) && Number.isInteger(n) && (n as number) >= 0);
}

export const TEND_TEXT: Record<TendRefusal, string> = {
  unusable: 'Hier wächst nichts mehr. Ebne den Boden.',
};

/** Reife Felder und Hofstapel in einem Satz, `null` = nichts gesät und nichts geerntet. */
export function plotSummary({ crops, stack }: Plot, now: number): string | null {
  const parts: string[] = [];
  const all = Object.values(crops);
  const ripe = all.filter((c) => cropStage(c, now) === 2).length;
  if (ripe > 0) parts.push(`${ripe === 1 ? '1 Feld ist' : `${ripe} Felder sind`} reif`);
  else if (all.length > 0) parts.push('Die Saat wächst');
  const stored = KINDS.flatMap((k) => (stack[k] ? [`${stack[k]} ${CROPS[k]}`] : []));
  if (stored.length > 0) parts.push(`Hofstapel: ${stored.join(', ')}`);
  return parts.length > 0 ? `${parts.join('. ')}.` : null;
}

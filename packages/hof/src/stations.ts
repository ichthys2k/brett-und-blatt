import type { PlantId } from './plants';
import { spendStock, stock, withLedger, type HofState } from './state';

/*
 * Stationen des Hofs (H5, Plan `docs/spiele/brezelbach-hof.md`): Die Mühle macht aus Weizen Mehl, das Bienenhaus aus Honigblumen
 * Honig, der Hühnerstall aus Äpfeln Eier. Jede Station arbeitet einen Auftrag nach dem anderen (feste Zeit, nichts verfällt) und
 * liefert mehr, als sie schluckt. Mehl, Honig und Eier ersetzen beim Kochen fehlende Ernte (siehe `recipes.ts`).
 */

export type StationId = 'muehle' | 'bienenhaus' | 'huehnerstall';
export type ProductId = 'mehl' | 'honig' | 'eier';

export interface Station {
  id: StationId;
  name: string;
  emoji: string;
  /** Was hineinkommt. */
  plant: PlantId;
  amount: number;
  /** Was herauskommt. */
  product: ProductId;
  out: number;
  /** So lange dauert ein Auftrag (ms). */
  ms: number;
}

const MIN = 60_000;

export const STATIONS: readonly Station[] = [
  { id: 'muehle', name: 'Mühle', emoji: '🌬️', plant: 'weizen', amount: 2, product: 'mehl', out: 1, ms: 10 * MIN },
  { id: 'bienenhaus', name: 'Bienenhaus', emoji: '🐝', plant: 'honig', amount: 2, product: 'honig', out: 1, ms: 20 * MIN },
  { id: 'huehnerstall', name: 'Hühnerstall', emoji: '🐔', plant: 'aepfel', amount: 2, product: 'eier', out: 3, ms: 30 * MIN },
];

export const PRODUCTS: readonly { id: ProductId; name: string; emoji: string; text: string }[] = [
  { id: 'mehl', name: 'Mehl', emoji: '🥣', text: 'Ersetzt beim Kochen 3 Weizen.' },
  { id: 'honig', name: 'Honig', emoji: '🍯', text: 'Ersetzt beim Kochen 3 Honigblumen.' },
  { id: 'eier', name: 'Eier', emoji: '🥚', text: 'Ein Ei ersetzt beim Kochen eine beliebige Ernte.' },
];

export const stationById = (id: unknown): Station | undefined => STATIONS.find((s) => s.id === id);

/**
 * Bewohner helfen auf dem Hof (H5b): Wer im Dorf eingezogen ist, macht „seine“ Station doppelt so schnell. Müller Dachs die Mühle,
 * Imker Igel das Bienenhaus, Bäckerin Gans den Hühnerstall. Die Seite sagt, wer eingezogen ist (die Kennungen aus Brezelbach).
 */
export const STATION_HELPERS: Readonly<Record<StationId, { resident: string; name: string }>> = {
  muehle: { resident: 'dachs', name: 'Müller Dachs' },
  bienenhaus: { resident: 'igel', name: 'Imker Igel' },
  huehnerstall: { resident: 'gans', name: 'Bäckerin Gans' },
};

/** Dauer eines Auftrags (ms) mit Hilfe der eingezogenen Bewohner. */
export function stationMs(id: StationId, helpers: readonly string[] = []): number {
  const st = stationById(id);
  if (!st) return 0;
  return helpers.includes(STATION_HELPERS[id].resident) ? Math.round(st.ms / 2) : st.ms;
}

export type StationStatus = 'idle' | 'working' | 'done';

/** Zustand einer Station: frei, arbeitet noch oder fertig (der Auftrag wartet auf dich, er verfällt nie). */
export function stationStatus(state: HofState, id: StationId, now: number, helpers: readonly string[] = []): StationStatus {
  const st = stationById(id);
  const job = state.stations?.[id];
  if (!st || !job || job.startedAt === undefined) return 'idle';
  return now - job.startedAt >= stationMs(id, helpers) ? 'done' : 'working';
}

/** Vorrat an Mehl, Honig und Eiern (geliefert minus verbraucht, über alle Geräte). */
export function productStock(state: HofState): Record<ProductId, number> {
  const out: Record<ProductId, number> = { mehl: 0, honig: 0, eier: 0 };
  for (const l of Object.values(state.devices)) {
    for (const p of PRODUCTS) out[p.id] += (l.produced?.[p.id] ?? 0) - (l.usedProducts?.[p.id] ?? 0);
  }
  for (const p of PRODUCTS) out[p.id] = Math.max(0, out[p.id]);
  return out;
}

const nextAt = (state: HofState, now: number): number => Math.max(now, ...Object.values(state.stations ?? {}).map((j) => j.at + 1));

/** Einen Auftrag starten: nur bei freier Station und wenn die Ernte reicht (sie wird verbraucht). */
export function startStation(state: HofState, deviceId: string, id: StationId, now: number, helpers: readonly string[] = []): HofState {
  const st = stationById(id);
  if (!st || stationStatus(state, id, now, helpers) !== 'idle' || stock(state)[st.plant] < st.amount) return state;
  const spent = spendStock(state, deviceId, st.plant, st.amount);
  if (spent === state) return state;
  const { next } = withLedger(spent, deviceId);
  next.stations = { ...(next.stations ?? {}), [id]: { startedAt: now, at: nextAt(state, now) } };
  return next;
}

/** Fertiges abholen: das Produkt kommt in den Vorrat, die Station ist wieder frei. */
export function collectStation(state: HofState, deviceId: string, id: StationId, now: number, helpers: readonly string[] = []): HofState {
  const st = stationById(id);
  if (!st || stationStatus(state, id, now, helpers) !== 'done') return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.produced = { ...(ledger.produced ?? {}), [st.product]: (ledger.produced?.[st.product] ?? 0) + st.out };
  next.stations = { ...(next.stations ?? {}), [id]: { at: nextAt(state, now) } };
  return next;
}

/** Verbraucht Produkte (beim Kochen); nur, wenn genug da ist. */
export function spendProduct(state: HofState, deviceId: string, product: ProductId, amount: number): HofState {
  const n = Math.floor(amount);
  if (n < 1 || productStock(state)[product] < n) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.usedProducts = { ...(ledger.usedProducts ?? {}), [product]: (ledger.usedProducts?.[product] ?? 0) + n };
  return next;
}

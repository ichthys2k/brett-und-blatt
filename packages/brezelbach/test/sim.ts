import { BUILDINGS, UPGRADES, balance, buy, buyUpgrade, buildingRate, createBrezelbach, eraEarned, priceOf, production, tick, upgradeAvailable, type BrezelbachState } from '../src';

/*
 * Simulation für die Abstimmung (#878): ohne Klicks, Partien und Zunfttage kauft ein Spieler immer das, was sich am
 * schnellsten bezahlt macht (Preis ÷ Mehrertrag je Sekunde). Gerechnet wird ereignisweise, nicht im Sekundentakt.
 */

const T0 = 1_000_000_000_000;
const CHUNK_MS = 7 * 3600 * 1000;

export interface SimResult {
  /** Stunden bis eraEarned ≥ Schwelle, je gefragter Schwelle. */
  hours: number[];
  buys: number;
  /** Wie oft die Zeit weitergerechnet wurde: das Maß für den Aufwand, auf jedem Rechner gleich. */
  ticks: number;
}

function withUpgrade(state: BrezelbachState, id: string): BrezelbachState {
  const ledger = state.devices.sim!;
  return { ...state, devices: { ...state.devices, sim: { ...ledger, upgrades: { ...(ledger.upgrades ?? {}), [id]: 1 } } } };
}

export function simulate(thresholds: readonly number[] = [1e9, 1e11], maxBuys = 6000): SimResult {
  let state = createBrezelbach();
  state.devices.sim = { earned: 10, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
  let t = T0;
  state = tick(state, 'sim', t).state;
  const hours: number[] = [];
  let buys = 0;
  let ticks = 0;

  const advance = (ms: number) => {
    let left = ms;
    while (left > 0) {
      const step = Math.min(left, CHUNK_MS);
      t += step;
      state = tick(state, 'sim', t).state;
      ticks += 1;
      left -= step;
    }
  };

  while (buys < maxBuys && hours.length < thresholds.length) {
    const rate = production(state);
    type Choice = { cost: number; score: number; act: () => BrezelbachState };
    let best: Choice | null = null;
    const consider = (cost: number, gain: number, act: () => BrezelbachState) => {
      if (!(gain > 0)) return;
      const score = cost / gain;
      if (!best || score < best.score) best = { cost, score, act };
    };
    for (const b of BUILDINGS) consider(priceOf(state, b.id), buildingRate(state, b.id), () => buy(state, 'sim', b.id));
    for (const u of UPGRADES) {
      if (!upgradeAvailable(state, u)) continue;
      consider(u.cost, production(withUpgrade(state, u.id)) - rate, () => buyUpgrade(state, 'sim', u.id));
    }
    const pick = best as Choice | null;
    if (!pick) break;
    const missing = pick.cost - balance(state);
    if (missing > 0) {
      if (!(rate > 0)) break;
      advance(Math.ceil((missing / rate) * 1000) + 1);
    }
    state = pick.act();
    buys += 1;
    while (hours.length < thresholds.length && eraEarned(state) >= thresholds[hours.length]!) hours.push((t - T0) / 3600_000);
  }
  return { hours, buys, ticks };
}

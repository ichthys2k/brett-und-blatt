import { describe, it } from 'vitest';
import {
  BUILDINGS,
  DISCOVERIES,
  UPGRADES,
  LEVEL_MAX,
  balance,
  bookReward,
  buy,
  buyUpgrade,
  buildingRate,
  canDiscover,
  canLevelUp,
  canRise,
  createBrezelbach,
  discover,
  discoveryLevel,
  eraEarned,
  feedSourdough,
  harvestSourdough,
  hasDiscovery,
  knowledgeBalance,
  knowledgeEarned,
  levelOf,
  levelUp,
  priceOf,
  production,
  rankOf,
  rise,
  tick,
  upgradeAvailable,
  upgradeCost,
  knowledgeForSeconds,
  type BrezelbachState,
  type DeviceLedger,
} from '../src';
import * as mod from '../src';

/*
 * Balancing-Simulation (Thread „Fortschritt und Balancing auf ein Jahr“): Ein Spieler besucht Brezelbach einmal am Tag,
 * hat zuvor `playMin` Minuten gespielt (Backzeit = playMin × BACKZEIT_RATIO, höchstens Tagesration) und kauft dann
 * gierig nach der besten Amortisation. Läuft nur mit BALANCING_SIM=1; Ausgabe als CSV nach BALANCING_OUT.
 * Nicht modelliert (Mehrertrag, nicht Voraussetzung): Klicken, goldene Brezeln, Zunfttage, Feste, Gebäck, Hof.
 */

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const NODE_FS = 'node:fs';
const enabled = env.BALANCING_SIM === '1';
const T0 = new Date('2027-01-04T18:00:00').getTime();
const DAY = 24 * 3600 * 1000;
const DAILY_CAP_MIN = 180;

interface Scenario {
  name: string;
  playMin: number;
  ratio: number;
  days: number;
  visitsPerDay: number;
  /** Besuch nur jeden n-ten Tag (Standard 1); `playMin` gilt dann je Besuch. */
  every?: number;
}

function ledger(): DeviceLedger {
  return { earned: 10, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
}

function withUpgrade(state: BrezelbachState, id: string): BrezelbachState {
  const copy = structuredClone(state);
  copy.devices.sim!.upgrades = { ...(copy.devices.sim!.upgrades ?? {}), [id]: 1 };
  return copy;
}

const SINGLE = DISCOVERIES.filter((d) => !d.repeatable);
const DEV = 'sim';
// Tore, die Klicken, Zunfttage oder ähnliche Aktivität verlangen (in der Simulation nicht erfüllbar).
const ACTIVITY_GATED = new Set(['click-master', 'guild-day-plus', 'meister-guilds']);
// Reihenfolge der Forschung: erst die Holz-Kette (Öfen ohne dich), dann Wissen, Klick und Rest nach Preis.
const PRIORITY = (id: string): number => (DISCOVERIES.find((d) => d.id === id)?.repeatable ? 4 : id.startsWith('oven-') ? 0 : id === 'scriptorium-plus' ? 1 : id === 'apprentices' || id === 'royal-hand' ? 2 : 3);

function spendKnowledge(state: BrezelbachState): BrezelbachState {
  for (let guard = 0; guard < 80; guard++) {
    const ready = DISCOVERIES.filter((d) => canDiscover(state, d.id) && !(d.repeatable && discoveryLevel(state, d.id) >= 6)).sort(
      (a, b) => PRIORITY(a.id) - PRIORITY(b.id) || a.cost - b.cost,
    );
    const pick = ready[0];
    if (!pick) break;
    state = discover(state, DEV, pick.id);
  }
  return state;
}

function spendPretzels(state: BrezelbachState, t: number, buys: { n: number }): BrezelbachState {
  for (let guard = 0; guard < 4000; guard++) {
    const rate = production(state);
    let best: { cost: number; score: number; act: () => BrezelbachState } | null = null;
    const consider = (cost: number, gain: number, act: () => BrezelbachState) => {
      if (!(gain > 0)) return;
      const score = cost / gain;
      if (!best || score < best.score) best = { cost, score, act };
    };
    for (const b of BUILDINGS) consider(priceOf(state, b.id), buildingRate(state, b.id), () => buy(state, DEV, b.id));
    for (const u of UPGRADES) {
      if (!upgradeAvailable(state, u)) continue;
      consider(upgradeCost(state, u), production(withUpgrade(state, u.id)) - rate, () => buyUpgrade(state, DEV, u.id));
    }
    const pick = best as { cost: number; act: () => BrezelbachState } | null;
    if (!pick || balance(state) < pick.cost) break;
    state = pick.act();
    buys.n += 1;
  }
  void t;
  return state;
}

function spendLevels(state: BrezelbachState): BrezelbachState {
  for (let guard = 0; guard < 200; guard++) {
    const candidates = BUILDINGS.filter((b) => canLevelUp(state, b.id) && levelOf(state, b.id) < LEVEL_MAX);
    // Stufe mit dem größten Zuwachs je Ansatz: das Gebäude mit dem größten Beitrag (Stück × Ertrag).
    candidates.sort((a, b) => ownedTotal(state, b.id) - ownedTotal(state, a.id));
    const pick = candidates[0];
    if (!pick) break;
    state = levelUp(state, DEV, pick.id);
  }
  return state;
}

const ownedTotal = (state: BrezelbachState, id: (typeof BUILDINGS)[number]['id']): number => buildingRate(state, id) * (state.devices.sim!.bought[id] ?? 0);

function run(sc: Scenario) {
  let state = createBrezelbach();
  state.devices.sim = ledger();
  let t = T0;
  state = tick(state, DEV, t).state;
  const rows: string[] = ['day,rank,production,eraEarned,knowledgeEarned,discoveries,levels,staff,buys'];
  const buys = { n: 0 };
  let lastP = 0;
  const milestones: Record<string, number> = {};
  const mark = (key: string, day: number) => {
    if (milestones[key] === undefined) milestones[key] = day;
  };
  const every = sc.every ?? 1;
  for (let day = every; day <= sc.days; day += every) {
    for (let v = 0; v < sc.visitsPerDay; v++) {
      t += (DAY * every) / sc.visitsPerDay;
      state = tick(state, DEV, t).state;
      // Backzeit des Tages: nur beim ersten Besuch gutschreiben (die Partien liegen davor).
      if (v === 0) {
        const mins = Math.min(DAILY_CAP_MIN, sc.playMin * sc.ratio);
        const secs = mins * 60;
        const pretz = Math.max(production(state, t) * secs, (5 * secs) / 60);
        state = bookReward(state, DEV, { sessionId: `d${day}`, gameId: 'sim', seconds: secs, pretzels: pretz, now: t });
        state = feedSourdough(state, DEV, t);
      }
      state = harvestSourdough(state, DEV, t).state;
      state = spendKnowledge(state);
      state = spendLevels(state);
      state = spendPretzels(state, t, buys);
      const anyMod = mod as unknown as { prestigeLevel?: (s: BrezelbachState) => number; prestigePotential?: (s: BrezelbachState) => number };
      const prestigeMode = Number(env.B_PS ?? 0) > 0 && anyMod.prestigeLevel;
      const riseOk = () => (prestigeMode ? anyMod.prestigePotential!(state) >= Math.max(1, Math.ceil(anyMod.prestigeLevel!(state) * Number(env.B_RISEX ?? 2))) : true);
      while (canRise(state) && riseOk()) {
        state = rise(state, DEV, t);
        state = spendKnowledge(state);
        state = spendPretzels(state, t, buys);
      }
    }
    const rk = rankOf(state);
    {
      const anyMod2 = mod as unknown as { prestigeLevel?: (s: BrezelbachState) => number };
      const p = anyMod2.prestigeLevel && Number(env.B_PS ?? 0) > 0 ? anyMod2.prestigeLevel(state) : 0;
      for (const th of [1, 10, 30, 100, 300, 1000, 3000, 10000, 30000, 100000, 200000, 300000]) if (p >= th) mark(`P${th}`, day);
      lastP = p;
    }
    for (let r = 1; r <= 4; r++) if (rk >= r) mark(`rank${r}`, day);
    const disc = SINGLE.filter((d) => hasDiscovery(state, d.id)).length;
    if (disc >= SINGLE.length) mark('alleEntdeckungen', day);
    const open = SINGLE.filter((d) => !ACTIVITY_GATED.has(d.id));
    if (open.every((d) => hasDiscovery(state, d.id))) mark('alleEntdeckungenOhneAktivitaetstor', day);
    const lv = BUILDINGS.reduce((s, b) => s + levelOf(state, b.id), 0);
    if (lv >= BUILDINGS.length * LEVEL_MAX) mark('alleStufen', day);
    for (let n = 1; n <= 8; n++) if (hasDiscovery(state, `oven-${n}`)) mark(`oven${n}`, day);
    if (Math.floor(day / 5) !== Math.floor((day - every) / 5) || day === every) {
      const staff = [1, 2, 3, 4, 5, 6, 7, 8].filter((n) => hasDiscovery(state, `oven-${n}`)).length;
      rows.push([day, rk + ':' + lastP, production(state).toExponential(3), eraEarned(state).toExponential(3), Math.round(knowledgeEarned(state)), disc, lv, staff, buys.n].join(','));
    }
  }
  return { rows, milestones, state };
}

const scenarios: Scenario[] = [
  { name: 'locker-30min', playMin: 30, ratio: 1, days: Number(env.BALANCING_DAYS ?? 450), visitsPerDay: 1 },
  { name: 'regelmaessig-45min', playMin: 45, ratio: 1, days: Number(env.BALANCING_DAYS ?? 450), visitsPerDay: 1 },
  { name: 'regelmaessig-60min', playMin: 60, ratio: 1, days: Number(env.BALANCING_DAYS ?? 450), visitsPerDay: 1 },
  { name: 'alle3tage-120min', playMin: 120, ratio: 1, days: Number(env.BALANCING_DAYS ?? 450), visitsPerDay: 1, every: 3 },
  { name: 'ration-voll-180min', playMin: 180, ratio: 1, days: Number(env.BALANCING_DAYS ?? 450), visitsPerDay: 1 },
];

describe.skipIf(!enabled)('Balancing-Simulation', () => {
  for (const sc of scenarios) {
    it(sc.name, { timeout: 3_600_000 }, async () => {
      const only = env.BALANCING_ONLY;
      if (only && only !== sc.name) return;
      const out = run(sc);
      const outDir = env.BALANCING_OUT ?? '/tmp';
      const { writeFileSync } = await import(/* @vite-ignore */ NODE_FS);
      writeFileSync(`${outDir}/balancing-${env.BALANCING_TAG ?? 'ist'}-${sc.name}.csv`, out.rows.join('\n'));
      console.log(sc.name, JSON.stringify(out.milestones), 'knowledge', Math.round(knowledgeEarned(out.state)), 'bal', Math.round(knowledgeBalance(out.state)), 'rank', rankOf(out.state), 'rewardK', knowledgeForSeconds(out.state, 3600), 'fehlt', SINGLE.filter((d) => !hasDiscovery(out.state, d.id)).map((d) => d.id).join('+'));
    });
  }
});

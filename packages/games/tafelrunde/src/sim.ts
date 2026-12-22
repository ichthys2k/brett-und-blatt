import { Rng } from '@brett-und-blatt/engine';
import {
  abilityAmount,
  abilityTicks,
  AUGMENT_VALUES,
  AURA_RADIUS,
  BONDS,
  CHEER_HASTE,
  COACH_VALUES,
  countBonds,
  FIELD_COLS,
  FIELD_ROWS,
  FIGURES,
  ICE_SLOW,
  ITEMS,
  STAR_PERCENT,
  type AugmentId,
  type BondId,
  type CoachId,
  type FigureKind,
  type ItemId,
  type Measure,
  type Stars,
} from './data';

/*
 * Der Wettstreit als reine, ganzzahlige Rechnung: zwei Aufstellungen und ein Startwert ergeben immer denselben Film.
 * Der Film ist ein nach Zeit sortiertes Ereignisprotokoll; `filmStateAt` leitet daraus den Zustand zu jedem Zeitpunkt
 * ab. 2D- und 3D-Oberfläche spielen ihn nur ab und kennen keine Regeln.
 *
 * Koordinaten: x 0–6 von links, y 0–7 von oben. Seite 0 steht unten (y 4–7, y 4 = vorderste Reihe), Seite 1 oben.
 */

export const TICKS_PER_SECOND = 10;
/** Spätestens nach 30 Sekunden ist Schluss. */
export const MAX_TICKS = 300;
/** Ab hier schneit es immer stärker, damit kein Wettstreit stehen bleibt. */
export const SNOWFALL_FROM = 200;
export const ARENA_ROWS = FIELD_ROWS * 2;
export const FULL_PUSTE = 100;
export const PUSTE_PER_THROW = 12;
export const PUSTE_PER_HIT = 7;
const STEP_TICKS = 5;
const PULSE_TICKS = 20;
const SLOW_TICKS = 20;

export type Side = 0 | 1;

export interface LineupUnit {
  figure: FigureKind;
  stars: Stars;
  item: ItemId | null;
  /** Feld der eigenen Hälfte: Reihe × 7 + Spalte, Reihe 0 ist vorn am Gegner. */
  cell: number;
}
export interface Lineup {
  units: LineupUnit[];
  coach: CoachId | null;
  /** Verstärkungen mit Wirkung im Wettstreit; fehlt, wenn es keine gibt. */
  augments?: readonly AugmentId[];
}

/** Eine Figur zu Beginn des Films; ihr Platz in `Film.units` ist ihre Nummer in den Ereignissen. */
export interface FilmUnit {
  side: Side;
  figure: FigureKind;
  stars: Stars;
  item: ItemId | null;
  x: number;
  y: number;
  /** Größte Trockenheit. */
  max: number;
  shield: number;
  puste: number;
  /** Puste je eigenem Wurf und je Treffer, für die Anzeige der Puste-Leiste. */
  gain: [perThrow: number, perHit: number];
}

/** Warum sich die Trockenheit außerhalb eines Wurfs ändert. */
export type DryCause = 'ability' | 'dry' | 'shield' | 'snowfall';
export type EffectKind = 'snowedIn' | 'slow' | 'haste';

/**
 * Ein Ereignis; an zweiter Stelle steht immer die Zeit in Ticks (Zehntelsekunden).
 * - `m` bewegen: Figur, Zielfeld x/y, Dauer des Schritts (beginnt zur Zeit t; Dauer 0 = Sprung)
 * - `w` Wurf trifft: Figur, Ziel, danach Trockenheit und Schutz des Ziels, Flugdauer (geworfen wurde zur Zeit t − Dauer), 1 = doppelt
 * - `d` Trockenheit neu: Figur, Trockenheit, Schutz, Grund
 * - `f` Fähigkeit: Figur, Mittelpunkt x/y (die Art steht in `FIGURES[…].ability`)
 * - `e` Zustand: Figur, Art, dauert bis Tick
 * - `x` nass: Figur setzt für den Rest aus
 */
export type FilmEvent =
  | ['m', number, number, number, number, number]
  | ['w', number, number, number, number, number, number, 0 | 1]
  | ['d', number, number, number, number, DryCause]
  | ['f', number, number, number, number]
  | ['e', number, number, EffectKind, number]
  | ['x', number, number];

export interface Film {
  units: FilmUnit[];
  events: FilmEvent[];
  /** Länge in Ticks. */
  ticks: number;
  /** null: unentschieden. */
  winner: Side | null;
}

export interface FigureReport {
  /** Nummer in `Film.units`. */
  unit: number;
  figure: FigureKind;
  stars: Stars;
  /** Nässe, die diese Figur verursacht hat. */
  wet: number;
  /** Nässe, die sie abbekommen hat. */
  taken: number;
  /** Nässe, die von ihr abgehalten wurde (Schutz, Bündnis, Ausrüstung). */
  shielded: number;
  /** Trockenheit, die sie sich oder anderen zurückgegeben hat. */
  dried: number;
  /** Wie viele Gegner nach ihrem Treffer nass waren. */
  soaked: number;
  /** Tick, zu dem sie selbst nass war; null: trocken geblieben. */
  outAt: number | null;
}
export interface BondReport {
  bond: BondId;
  step: 1 | 2;
  measure: Measure;
  /** Beitrag in diesem Wettstreit: zusätzliche Nässe, abgehaltene Nässe, getrocknet, gebremste Treffer, Fähigkeiten bzw. Mutscheln. */
  value: number;
}
export interface SideReport {
  figures: FigureReport[];
  bonds: BondReport[];
  wet: number;
  taken: number;
  shielded: number;
  dried: number;
  /** So viele eigene Figuren blieben trocken. */
  dryLeft: number;
}
export interface SimResult {
  film: Film;
  reports: [SideReport, SideReport];
  /** Figuren, die am Ende trocken stehen (Nummern). */
  survivors: number[];
}

interface Fighter {
  id: number;
  side: Side;
  figure: FigureKind;
  x: number;
  y: number;
  max: number;
  dry: number;
  shield: number;
  puste: number;
  gain: [number, number];
  wet: number;
  range: number;
  every: number;
  haste: number;
  stepTicks: number;
  resist: number;
  amount: number;
  ticks: number;
  readyAt: number;
  target: number;
  stunUntil: number;
  slowUntil: number;
  slowPercent: number;
  hasteUntil: number;
  pulse: number;
  pulseBond: number;
  report: FigureReport;
}
interface Ball {
  at: number;
  from: Fighter;
  to: Fighter;
  amount: number;
  flight: number;
  double: boolean;
}

const pct = (value: number, percent: number): number => Math.floor((value * percent) / 100);
const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const DIRS: readonly (readonly [number, number])[] = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
  [-1, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
];

/** Feld der eigenen Hälfte in Koordinaten des ganzen Wettstreitfelds. */
export function arenaSpot(side: Side, cell: number): { x: number; y: number } {
  const col = cell % FIELD_COLS;
  const row = Math.floor(cell / FIELD_COLS);
  return side === 0 ? { x: col, y: FIELD_ROWS + row } : { x: FIELD_COLS - 1 - col, y: FIELD_ROWS - 1 - row };
}

export function simulate(home: Lineup, away: Lineup, seed: string): SimResult {
  const rng = Rng.fromSeed(seed, 'wettstreit');
  const lineups = [home, away] as const;
  const events: FilmEvent[] = [];
  const steps = lineups.map((l) => new Map(countBonds(l.units.map((u) => u.figure)).filter((b) => b.step > 0).map((b) => [b.bond, b.step as 1 | 2])));
  const bondValue = (side: Side, bond: BondId): number => {
    const step = steps[side]!.get(bond);
    return step ? BONDS[bond].values[step - 1]! : 0;
  };
  const contribution = [new Map<BondId, number>(), new Map<BondId, number>()] as const;
  const credit = (side: Side, bond: BondId, value: number): void => {
    if (value > 0) contribution[side].set(bond, (contribution[side].get(bond) ?? 0) + value);
  };

  const all: Fighter[] = [];
  for (const side of [0, 1] as const) {
    const lineup = lineups[side];
    for (const u of lineup.units) {
      const def = FIGURES[u.figure];
      const item = u.item;
      const has = (id: ItemId): number => (item === id ? ITEMS[id].value : 0);
      const starPercent = STAR_PERCENT[u.stars];
      const aug = (id: AugmentId): boolean => lineup.augments?.includes(id) === true;
      const row = Math.floor(u.cell / FIELD_COLS);
      const morePercent = 100 + has('cap') + (lineup.coach === 'bruno' ? COACH_VALUES.brunoDry : 0) + (aug('pullover') ? AUGMENT_VALUES.pullover : 0);
      const max = pct(pct(def.dry, starPercent), morePercent);
      let wet = pct(def.wet, starPercent);
      wet += pct(wet, has('sling') + has('sled') + (aug('training') ? AUGMENT_VALUES.training : 0));
      const more = 100 + has('thermos');
      const shield = pct(max, bondValue(side, 'blocks')) + (row === 0 && aug('rampart') ? pct(max, AUGMENT_VALUES.rampart) : 0);
      const id = all.length;
      all.push({
        id,
        side,
        figure: u.figure,
        ...arenaSpot(side, u.cell),
        max,
        dry: max,
        shield,
        puste: Math.min(FULL_PUSTE, (def.guild === 'juggler' ? bondValue(side, 'juggler') : 0) + (aug('breath') ? AUGMENT_VALUES.breath : 0)),
        gain: [pct(PUSTE_PER_THROW, more), pct(PUSTE_PER_HIT, more)],
        wet,
        range: def.range + has('lantern') + (row === FIELD_ROWS - 1 && aug('lookout') ? 1 : 0),
        every: def.every,
        haste: has('gloves') + (item === 'lantern' ? 10 : 0) + (aug('fingers') ? AUGMENT_VALUES.fingers : 0),
        stepTicks: item === 'sled' ? Math.ceil(STEP_TICKS / 2) : STEP_TICKS,
        resist: has('boots'),
        amount: abilityAmount(u.figure, u.stars),
        ticks: abilityTicks(u.figure, u.stars),
        // Kleine Streuung am Anfang, damit nicht alle im Gleichtakt werfen.
        readyAt: 3 + rng.int(6),
        target: -1,
        stunUntil: 0,
        slowUntil: 0,
        slowPercent: 0,
        hasteUntil: 0,
        pulse: pct(max, has('scarf')),
        pulseBond: def.species === 'ducks' ? pct(max, bondValue(side, 'ducks')) : 0,
        report: { unit: id, figure: u.figure, stars: u.stars, wet: 0, taken: 0, shielded: 0, dried: 0, soaked: 0, outAt: null },
      });
    }
  }
  const units: FilmUnit[] = all.map((f) => {
    const u = f.side === 0 ? home.units[f.id]! : away.units[f.id - home.units.length]!;
    return { side: f.side, figure: f.figure, stars: u.stars, item: u.item, x: f.x, y: f.y, max: f.max, shield: f.shield, puste: f.puste, gain: f.gain };
  });

  const grid = new Array<number>(FIELD_COLS * ARENA_ROWS).fill(-1);
  const at = (x: number, y: number): number => y * FIELD_COLS + x;
  for (const f of all) grid[at(f.x, f.y)] = f.id;
  const dryCount = [home.units.length, away.units.length];
  let balls: Ball[] = [];

  /** Zieht Nässe ab: erst Abzüge der Bündnisse, dann Schutz, dann Trockenheit. Schreibt noch kein Trefferereignis. */
  const soak = (to: Fighter, raw: number, by: Fighter | null, thrown: boolean): void => {
    let amount = raw;
    if (by) {
      const def = FIGURES[to.figure];
      const chess = def.species === 'chess' ? pct(amount, bondValue(to.side, 'chess')) : 0;
      credit(to.side, 'chess', chess);
      amount -= chess;
      const boots = pct(amount, to.resist);
      amount -= boots;
      const leather = thrown ? Math.min(bondValue(to.side, 'tanner'), Math.max(0, amount - 5)) : 0;
      credit(to.side, 'tanner', leather);
      amount -= leather;
      to.report.shielded += chess + boots + leather;
    }
    const held = Math.min(to.shield, amount);
    to.shield -= held;
    to.report.shielded += held;
    const real = Math.min(to.dry, amount - held);
    to.dry -= real;
    to.report.taken += real;
    if (by) by.report.wet += real;
  };
  const checkOut = (t: number, f: Fighter, by: Fighter | null): void => {
    if (f.dry > 0 || f.report.outAt !== null) return;
    f.report.outAt = t;
    if (by) by.report.soaked++;
    grid[at(f.x, f.y)] = -1;
    dryCount[f.side]!--;
    events.push(['x', t, f.id]);
  };
  const hit = (t: number, to: Fighter, amount: number, by: Fighter | null, cause: DryCause): void => {
    if (to.dry <= 0) return;
    soak(to, amount, by, false);
    events.push(['d', t, to.id, to.dry, to.shield, cause]);
    checkOut(t, to, by);
  };
  const dryOff = (t: number, to: Fighter, amount: number, by: Fighter): number => {
    const real = Math.min(to.max - to.dry, amount);
    if (to.dry <= 0 || real <= 0) return 0;
    to.dry += real;
    by.report.dried += real;
    events.push(['d', t, to.id, to.dry, to.shield, 'dry']);
    return real;
  };
  const protect = (t: number, to: Fighter, amount: number): void => {
    to.shield += amount;
    events.push(['d', t, to.id, to.dry, to.shield, 'shield']);
  };
  const enemiesOf = (f: Fighter): Fighter[] => all.filter((o) => o.side !== f.side && o.dry > 0);
  const friendsOf = (side: Side): Fighter[] => all.filter((o) => o.side === side && o.dry > 0);
  /** Nächster Gegner; bei gleichem Abstand der geradeaus stehende, dann der nassere. */
  const nearer = (f: Fighter) => (a: Fighter, b: Fighter): number =>
    distance(f, a) - distance(f, b) || Math.abs(a.x - f.x) + Math.abs(a.y - f.y) - Math.abs(b.x - f.x) - Math.abs(b.y - f.y) || a.dry - b.dry || a.id - b.id;
  const wettest = (list: Fighter[]): Fighter | undefined => list.filter((f) => f.dry < f.max).sort((a, b) => Math.floor((a.dry * 1000) / a.max) - Math.floor((b.dry * 1000) / b.max) || a.id - b.id)[0];

  const useAbility = (t: number, f: Fighter, target: Fighter): void => {
    const kind = FIGURES[f.figure].ability!.kind;
    f.puste = 0;
    if (FIGURES[f.figure].guild === 'juggler' && steps[f.side]!.has('juggler')) credit(f.side, 'juggler', 1);
    const centre = (o: { x: number; y: number }): void => void events.push(['f', t, f.id, o.x, o.y]);
    switch (kind) {
      case 'lump':
        centre(target);
        hit(t, target, f.amount, f, 'ability');
        return;
      case 'avalanche': {
        centre(target);
        const spot = { x: target.x, y: target.y };
        for (const o of enemiesOf(f)) if (distance(o, spot) <= 1) hit(t, o, f.amount, f, 'ability');
        return;
      }
      case 'volley':
        centre(target);
        for (const o of enemiesOf(f).sort(nearer(f)).slice(0, 3)) hit(t, o, f.amount, f, 'ability');
        return;
      case 'snowIn':
        centre(target);
        target.stunUntil = Math.max(target.stunUntil, t + f.ticks);
        events.push(['e', t, target.id, 'snowedIn', target.stunUntil]);
        hit(t, target, f.amount, f, 'ability');
        return;
      case 'blackIce': {
        centre(target);
        const spot = { x: target.x, y: target.y };
        for (const o of enemiesOf(f)) {
          if (distance(o, spot) > 1) continue;
          slow(t, o, ICE_SLOW, f.ticks);
          hit(t, o, f.amount, f, 'ability');
        }
        return;
      }
      case 'towel': {
        const friend = wettest(friendsOf(f.side)) ?? f;
        centre(friend);
        dryOff(t, friend, f.amount, f);
        return;
      }
      case 'stove':
        centre(f);
        for (const o of friendsOf(f.side)) if (distance(o, f) <= AURA_RADIUS) dryOff(t, o, f.amount, f);
        return;
      case 'wall':
        centre(f);
        protect(t, f, f.amount);
        return;
      case 'umbrella':
        centre(f);
        for (const o of friendsOf(f.side)) if (distance(o, f) <= 1) protect(t, o, f.amount);
        return;
      case 'cheer':
        centre(f);
        for (const o of friendsOf(f.side)) {
          if (distance(o, f) > AURA_RADIUS) continue;
          o.hasteUntil = Math.max(o.hasteUntil, t + f.ticks);
          events.push(['e', t, o.id, 'haste', o.hasteUntil]);
        }
        return;
      case 'leap': {
        const far = enemiesOf(f).sort((a, b) => nearer(f)(b, a))[0]!;
        const spot = DIRS.map(([dx, dy]) => ({ x: far.x + dx, y: far.y + dy }))
          .filter((s) => s.x >= 0 && s.x < FIELD_COLS && s.y >= 0 && s.y < ARENA_ROWS && grid[at(s.x, s.y)] === -1)
          .sort((a, b) => distance(f, a) - distance(f, b))[0];
        if (spot) {
          grid[at(f.x, f.y)] = -1;
          f.x = spot.x;
          f.y = spot.y;
          grid[at(f.x, f.y)] = f.id;
          events.push(['m', t, f.id, f.x, f.y, 0]);
        }
        centre(f);
        f.target = far.id;
        const here = { x: f.x, y: f.y };
        for (const o of enemiesOf(f)) if (distance(o, here) <= 1) hit(t, o, f.amount, f, 'ability');
        return;
      }
    }
  };
  const slow = (t: number, o: Fighter, percent: number, ticks: number): void => {
    o.slowPercent = t < o.slowUntil ? Math.max(o.slowPercent, percent) : percent;
    o.slowUntil = Math.max(o.slowUntil, t + ticks);
    events.push(['e', t, o.id, 'slow', o.slowUntil]);
  };

  /** Erster Schritt des kürzesten Wegs zu einem Feld, von dem aus ein Gegner in Wurfweite steht. */
  const stepTowards = (f: Fighter, enemies: Fighter[]): number => {
    const start = at(f.x, f.y);
    const first = new Array<number>(grid.length).fill(-1);
    const queue = [start];
    first[start] = start;
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]!;
      const x = cell % FIELD_COLS;
      const y = Math.floor(cell / FIELD_COLS);
      if (cell !== start && enemies.some((o) => distance(o, { x, y }) <= f.range)) return first[cell]!;
      for (const [dx, sy] of DIRS) {
        // Vorwärts zuerst, damit beide Seiten gleich laufen.
        const dy = f.side === 0 ? sy : -sy;
        const nx = x + (f.side === 0 ? dx : -dx);
        const ny = y + dy;
        if (nx < 0 || nx >= FIELD_COLS || ny < 0 || ny >= ARENA_ROWS) continue;
        const next = at(nx, ny);
        if (grid[next] !== -1 || first[next] !== -1) continue;
        first[next] = cell === start ? next : first[cell]!;
        queue.push(next);
      }
    }
    return -1;
  };

  const act = (t: number, f: Fighter): void => {
    if (f.dry <= 0 || t < f.readyAt || t < f.stunUntil) return;
    let target: Fighter | undefined = f.target >= 0 ? all[f.target] : undefined;
    if (!target || target.dry <= 0 || distance(f, target) > f.range) {
      const enemies = enemiesOf(f);
      target = enemies.sort(nearer(f))[0];
      if (!target) return;
      if (distance(f, target) > f.range) {
        const next = stepTowards(f, enemies);
        if (next < 0) {
          f.readyAt = t + 3;
          return;
        }
        grid[at(f.x, f.y)] = -1;
        f.x = next % FIELD_COLS;
        f.y = Math.floor(next / FIELD_COLS);
        grid[next] = f.id;
        f.readyAt = t + f.stepTicks;
        events.push(['m', t, f.id, f.x, f.y, f.stepTicks]);
        return;
      }
      f.target = target.id;
    }
    const def = FIGURES[f.figure];
    const dice = def.species === 'dice' ? bondValue(f.side, 'dice') : 0;
    const speed = 100 + f.haste + dice + (t < f.hasteUntil ? CHEER_HASTE : 0);
    const brake = t < f.slowUntil ? 100 - f.slowPercent : 100;
    f.readyAt = t + Math.max(2, Math.floor((f.every * 10_000) / (speed * brake)));
    if (def.ability && f.puste >= FULL_PUSTE) {
      useAbility(t, f, target);
      return;
    }
    let amount = f.wet;
    const baker = def.guild === 'baker' ? pct(amount, bondValue(f.side, 'baker')) : 0;
    credit(f.side, 'baker', baker);
    amount += baker;
    const double = def.species === 'cards' && rng.int(100) < bondValue(f.side, 'cards');
    if (double) {
      credit(f.side, 'cards', amount);
      amount *= 2;
    }
    if (dice > 0) credit(f.side, 'dice', Math.floor((amount * dice) / speed));
    f.puste = Math.min(FULL_PUSTE, f.puste + f.gain[0]);
    const flight = 1 + distance(f, target);
    balls.push({ at: t + flight, from: f, to: target, amount, flight, double });
  };

  let t = 0;
  while (t < MAX_TICKS && dryCount[0]! > 0 && dryCount[1]! > 0) {
    t++;
    if (balls.length > 0) {
      const landing = balls.filter((b) => b.at === t);
      if (landing.length > 0) {
        balls = balls.filter((b) => b.at !== t);
        for (const b of landing) {
          const alive = b.to.dry > 0;
          if (alive) {
            soak(b.to, b.amount, b.from, true);
            b.to.puste = Math.min(FULL_PUSTE, b.to.puste + b.to.gain[1]);
          }
          events.push(['w', t, b.from.id, b.to.id, b.to.dry, b.to.shield, b.flight, b.double ? 1 : 0]);
          if (!alive) continue;
          checkOut(t, b.to, b.from);
          const brake = FIGURES[b.from.figure].guild === 'fisher' ? bondValue(b.from.side, 'fisher') : 0;
          if (brake > 0 && b.to.dry > 0) {
            credit(b.from.side, 'fisher', 1);
            // Nur melden, wenn der Zustand sonst bald endete – das spart Ereignisse.
            if (b.to.slowUntil - t < SLOW_TICKS / 2 || b.to.slowPercent < brake) slow(t, b.to, brake, SLOW_TICKS);
          }
        }
      }
    }
    if (t % PULSE_TICKS === 0) {
      for (const f of all) {
        if (f.dry <= 0) continue;
        const total = f.pulse + f.pulseBond;
        if (total > 0) {
          const real = dryOff(t, f, total, f);
          if (f.pulseBond > 0) credit(f.side, 'ducks', Math.floor((real * f.pulseBond) / total));
        }
      }
      for (const side of [0, 1] as const) {
        const blanket = bondValue(side, 'weaver');
        const friend = blanket > 0 ? wettest(friendsOf(side)) : undefined;
        if (friend) credit(side, 'weaver', dryOff(t, friend, blanket, friend));
      }
    }
    if (t > SNOWFALL_FROM && t % 10 === 0) {
      const strength = Math.floor((t - SNOWFALL_FROM) / 10) * 2;
      for (const f of all) hit(t, f, pct(f.max, strength), null, 'snowfall');
    }
    // Wer zuerst handelt, wechselt mit jedem Tick, damit keine Seite einen Vorteil hat.
    const order = t % 2 === 0 ? all : [...all].reverse();
    for (const f of order) act(t, f);
  }

  const survivors = all.filter((f) => f.dry > 0);
  const sum = (side: Side): number => survivors.filter((f) => f.side === side).reduce((s, f) => s + f.dry, 0);
  const winner: Side | null = sum(0) === sum(1) ? null : sum(0) > sum(1) ? 0 : 1;
  // Bälle, die noch in der Luft sind, fallen einfach in den Schnee.
  const report = (side: Side): SideReport => {
    const figures = all.filter((f) => f.side === side).map((f) => f.report);
    const total = (key: 'wet' | 'taken' | 'shielded' | 'dried'): number => figures.reduce((s, f) => s + f[key], 0);
    // Schutz aus Bauklötzen: die Summe zu Beginn; Mutscheln der Obstbauern stehen fest.
    const blocks = units.filter((u) => u.side === side).reduce((s, u) => s + pct(u.max, bondValue(side, 'blocks')), 0);
    return {
      figures,
      bonds: [...steps[side]!].map(([bond, step]) => ({
        bond,
        step,
        measure: BONDS[bond].measure,
        value: bond === 'blocks' ? blocks : bond === 'orchard' ? BONDS.orchard.values[step - 1]! : (contribution[side].get(bond) ?? 0),
      })),
      wet: total('wet'),
      taken: total('taken'),
      shielded: total('shielded'),
      dried: total('dried'),
      dryLeft: figures.filter((f) => f.outAt === null).length,
    };
  };
  return { film: { units, events, ticks: t, winner }, reports: [report(0), report(1)], survivors: survivors.map((f) => f.id) };
}

/** Denselben Film von der anderen Seite: So steht jeder in seiner eigenen Sicht unten. */
export function flipFilm(film: Film): Film {
  const fx = (x: number): number => FIELD_COLS - 1 - x;
  const fy = (y: number): number => ARENA_ROWS - 1 - y;
  return {
    units: film.units.map((u) => ({ ...u, side: (1 - u.side) as Side, x: fx(u.x), y: fy(u.y) })),
    events: film.events.map((e): FilmEvent => (e[0] === 'm' ? ['m', e[1], e[2], fx(e[3]), fy(e[4]), e[5]] : e[0] === 'f' ? ['f', e[1], e[2], fx(e[3]), fy(e[4])] : e)),
    ticks: film.ticks,
    winner: film.winner === null ? null : ((1 - film.winner) as Side),
  };
}

export interface FilmUnitState {
  /** Mit Zwischenstand während eines Schritts (gebrochene Zahlen). */
  x: number;
  y: number;
  dry: number;
  shield: number;
  /** 0–100. */
  puste: number;
  out: boolean;
  snowedIn: boolean;
  slow: boolean;
  haste: boolean;
}
export interface FilmBall {
  from: number;
  to: number;
  /** 0 beim Abwurf, 1 beim Treffer. */
  progress: number;
  double: boolean;
}
export interface FilmState {
  units: FilmUnitState[];
  balls: FilmBall[];
  /** Fähigkeiten der letzten halben Sekunde. */
  abilities: { unit: number; x: number; y: number; age: number }[];
  /** Verstrichene Zeit, auf die Filmlänge begrenzt. */
  t: number;
  done: boolean;
}

/** Zustand zum Zeitpunkt `time` (Ticks, auch gebrochen). Rein und ohne Gedächtnis: Vor- und Zurückspulen geht beliebig. */
export function filmStateAt(film: Film, time: number): FilmState {
  const t = Math.max(0, Math.min(film.ticks, time));
  const units: FilmUnitState[] = film.units.map((u) => ({ x: u.x, y: u.y, dry: u.max, shield: u.shield, puste: u.puste, out: false, snowedIn: false, slow: false, haste: false }));
  const balls: FilmBall[] = [];
  const abilities: FilmState['abilities'] = [];
  const addPuste = (id: number, amount: number): void => {
    const u = units[id]!;
    u.puste = Math.min(FULL_PUSTE, u.puste + amount);
  };
  // Abwürfe liegen vor ihrem Treffer im Protokoll; die Puste dafür zählt ab dem Abwurf.
  const lastCast = new Array<number>(units.length).fill(-1);
  for (const e of film.events) if (e[0] === 'f' && e[1] <= t) lastCast[e[2]] = e[1];
  for (const e of film.events) {
    const start = e[0] === 'w' ? e[1] - e[6] : e[1];
    if (start > t) {
      // Ab hier können nur noch Würfe früher begonnen haben, und die fliegen höchstens zehn Ticks.
      if (e[1] > t + ARENA_ROWS + 2) break;
      continue;
    }
    switch (e[0]) {
      case 'm': {
        const u = units[e[2]]!;
        const part = e[5] === 0 ? 1 : Math.min(1, (t - e[1]) / e[5]);
        u.x += (e[3] - u.x) * part;
        u.y += (e[4] - u.y) * part;
        break;
      }
      case 'w': {
        if (start > lastCast[e[2]]!) addPuste(e[2], film.units[e[2]]!.gain[0]);
        if (e[1] > t) {
          balls.push({ from: e[2], to: e[3], progress: (t - start) / e[6], double: e[7] === 1 });
          break;
        }
        const u = units[e[3]]!;
        u.dry = e[4];
        u.shield = e[5];
        if (!u.out) addPuste(e[3], film.units[e[3]]!.gain[1]);
        break;
      }
      case 'd':
        units[e[2]]!.dry = e[3];
        units[e[2]]!.shield = e[4];
        break;
      case 'f':
        units[e[2]]!.puste = 0;
        if (t - e[1] < 5) abilities.push({ unit: e[2], x: e[3], y: e[4], age: t - e[1] });
        break;
      case 'e':
        if (e[4] > t) units[e[2]]![e[3]] = true;
        break;
      case 'x':
        units[e[2]]!.out = true;
        units[e[2]]!.dry = 0;
        break;
    }
  }
  return { units, balls, abilities, t, done: t >= film.ticks };
}

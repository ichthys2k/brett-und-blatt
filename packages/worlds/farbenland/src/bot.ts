import { FOG_UNKNOWN, nextRandom } from '@brett-und-blatt/strategie/light';
import { BUILDINGS, QUEEN, SUPPLY_MAX, UNITS, UPGRADE_DEFS } from './data';
import { cellsAround } from './land';
import { execute } from './orders';
import { B, U, buildingDef, edgeGap, foeOf, freeCell, gap, homeOf, runtimeOf, seen, supplyOf, unitDef, type Brain, type LandBuilding, type LandState, type LandUnit, type Runtime, type Team } from './state';
import { UNIT_KINDS, UPGRADES, type BuildingKind, type UnitKind } from './types';
import { leadOf } from './units';
import { canPlace, snapBuilding } from './view';

/*
 * Der Bot spielt mit denselben Befehlen wie Menschen und weiß nur, was sein Team sieht (dazu die Lage der beiden Häuser). Er
 * denkt reihum: Vorräte, Bauten, Figuren, Malen, Vorstöße und Schutz. Die Stufen unterscheiden sich in Tempo und Umfang.
 */

export interface BotTune {
  /** Sekunden zwischen zwei Überlegungen. */
  every: number;
  /** Ziel für Bauern, Mühlen und belegte Plätze insgesamt. */
  bauern: number;
  mills: number;
  supply: number;
  /** Erster Vorstoß frühestens (Anteil der Runde) und so viele Plätze an Figuren. */
  push: number;
  wave: number;
  /** Burg frühestens (Anteil der Runde). */
  burg: number;
  brunnen: number;
  works: number;
  upgrades: number;
  /** Nimmt fast nasse Figuren zurück, nutzt Fähigkeiten, verteidigt mit allen. */
  careful: boolean;
  /** Anteil der Figuren beim Vorstoß. */
  share: number;
  /** Bei so viel Vorsprung (Promille) macht der Bot Pause mit Malen und Vorstößen, damit Anfänger aufholen können. */
  calm: number;
}
export const BOT_TUNE: Readonly<Record<'leicht' | 'mittel' | 'schwer', BotTune>> = {
  leicht: { every: 5, bauern: 6, mills: 2, supply: 16, push: 0.45, wave: 7, burg: 0.55, brunnen: 0, works: 1, upgrades: 0, careful: false, share: 0.6, calm: 60 },
  mittel: { every: 1.8, bauern: 12, mills: 5, supply: 44, push: 0.3, wave: 11, burg: 0.35, brunnen: 1, works: 1, upgrades: 1, careful: true, share: 0.75, calm: 1000 },
  schwer: { every: 0.7, bauern: 18, mills: 10, supply: SUPPLY_MAX, push: 0.2, wave: 13, burg: 0.25, brunnen: 2, works: 2, upgrades: 3, careful: true, share: 0.8, calm: 1000 },
};

interface View {
  s: LandState;
  team: Team;
  tune: BotTune;
  brain: Brain;
  rt: Runtime;
  home: LandBuilding;
  foeHome: LandBuilding;
  workers: LandUnit[];
  army: LandUnit[];
  own: LandBuilding[];
  foes: LandUnit[];
}

export function botStep(s: LandState, team: Team): void {
  const brain = s.brains[team - 1]!;
  if (s.time < brain.next) return;
  const tune = BOT_TUNE[brain.level ?? s.options.bots];
  brain.next = s.time + tune.every * (0.85 + nextRandom(s) * 0.3);
  const mine = s.units.filter((u) => u.team === team && !u.wet);
  const v: View = {
    s, team, tune, brain, rt: runtimeOf(s), home: homeOf(s, team), foeHome: homeOf(s, foeOf(team)),
    workers: mine.filter((u) => u.kind === U.bauer), army: mine.filter((u) => u.kind !== U.bauer), own: s.buildings.filter((b) => b.team === team),
    foes: s.units.filter((u) => u.team !== team && !u.wet && seen(s, team, u.x, u.z)),
  };
  tendWorkers(v);
  spend(v);
  lead(v);
}

/* ---------- Bauern ---------- */

function tendWorkers(v: View): void {
  const { s, team, workers, own } = v;
  for (const u of workers) if (u.orders.length === 0) execute(s, team, { c: 'gather', u: [u.id] });
  const builders = (id: number): number => workers.filter((u) => u.orders.some((o) => o.k === 'build' && o.id === id)).length;
  for (const b of own) {
    const open = b.done < 1;
    if (!open && (b.hold > buildingDef(b).hold * 0.75 || s.time - b.dyedAt < 5)) continue;
    if (builders(b.id) >= 1) continue;
    const u = nearest(workers.filter((w) => w.orders[0]?.k === 'gather' && w.load === 0), b);
    if (u) execute(s, team, { c: 'use', u: [u.id], id: b.id });
  }
  // Fehlt eine Sorte, während die andere übrig ist, wechseln ein paar Bauern.
  const [color, wood] = s.stock[team - 1]!;
  const kindOf = (u: LandUnit): number => (u.orders[0]?.k === 'gather' ? (v.rt.land.resources[u.orders[0].id - 1]!.kind === 'baum' ? 1 : 0) : -1);
  const short = wood < 50 && color > wood + 90 ? 1 : color < 60 && wood > color + 90 ? 0 : -1;
  if (short < 0 || nextRandom(s) > 0.35) return;
  const other = workers.filter((u) => kindOf(u) === 1 - short && u.load === 0 && u.work === 0);
  const same = workers.filter((u) => kindOf(u) === short).length;
  if (other.length > 1 && same < workers.length * 0.65) execute(s, team, { c: 'gather', u: [other[0]!.id], k: short === 1 ? 'baum' : 'farbblume' });
}

function nearest<T extends { x: number; z: number }>(list: readonly T[], p: { x: number; z: number }): T | undefined {
  let best: T | undefined;
  let bestD = Infinity;
  for (const u of list) {
    const d = gap(u, p.x, p.z);
    if (d < bestD) {
      bestD = d;
      best = u;
    }
  }
  return best;
}

/* ---------- Ausgeben ---------- */

interface Wish {
  cost: { color: number; wood: number };
  run: () => boolean;
}

function spend(v: View): void {
  const { s, team } = v;
  const free: [number, number] = [...s.stock[team - 1]!];
  for (const w of wishes(v)) {
    if (free[0] >= w.cost.color && free[1] >= w.cost.wood) {
      if (w.run()) {
        free[0] -= w.cost.color;
        free[1] -= w.cost.wood;
      }
      continue;
    }
    // Wichtiges zuerst: Für den ersten unbezahlbaren Wunsch wird gespart, das Übrige bleibt für andere.
    free[0] -= w.cost.color;
    free[1] -= w.cost.wood;
  }
}

const count = (v: View, kind: number): number => v.own.filter((b) => b.kind === kind).length;
const ready = (v: View, kind: number): LandBuilding[] => v.own.filter((b) => b.kind === kind && b.done >= 1);
const units = (v: View, kind: number): number => v.s.units.filter((u) => u.team === v.team && u.kind === kind).length + v.own.reduce((n, b) => n + b.jobs.filter((j) => j.k === kind).length, 0);

function wishes(v: View): Wish[] {
  const { s, team, tune, own } = v;
  const out: Wish[] = [];
  const part = s.time / s.len;
  const { used, cap } = supplyOf(s, team);
  const queued = own.reduce((n, b) => n + b.jobs.filter((j) => !j.on && j.k < 10).reduce((m, j) => m + UNITS[UNIT_KINDS[j.k]!].supply, 0), 0);
  const plan = used + queued;
  const last = s.len - s.time;
  const bauern = units(v, U.bauer);
  const build = (kind: BuildingKind, where: () => [number, number] | null): void => {
    out.push({ cost: BUILDINGS[kind], run: () => raise(v, kind, where) });
  };
  // Plätze für Burgfiguren frei halten, sobald eine Burg geplant ist.
  const kept = part > tune.burg - 0.05 ? Math.max(0, Math.min(tune.supply * 0.3, 4 + 3 * Math.floor(1 + part * 4)) - units(v, U.dame) * 4 - units(v, U.turmwagen) * 3) : 0;
  const train = (kind: UnitKind, max = 2): void => {
    const def = UNITS[kind];
    const at = own.filter((b) => b.done >= 1 && buildingDef(b).trains.includes(kind) && b.jobs.length < max).sort((a, b) => a.jobs.length - b.jobs.length || a.id - b.id)[0];
    const room = kind === 'dame' || kind === 'turmwagen' || kind === 'bauer' ? Math.min(cap, tune.supply) : Math.min(cap, tune.supply - kept);
    if (at && plan + def.supply <= room) out.push({ cost: def, run: () => execute(s, team, { c: 'train', id: at.id, k: kind }) });
  };

  if (bauern < Math.min(8, tune.bauern)) train('bauer');
  const coming = own.filter((b) => b.kind === B.huette && b.done < 1).length * 6;
  const spare = tune.every > 3 ? 1 : 2 + Math.floor(s.time / 60);
  if (cap + coming < tune.supply && cap + coming - plan <= spare && last > 45) build('huette', () => nearHome(v, 'huette'));
  if (count(v, B.muehle) < 1 && bauern >= 6) build('muehle', () => millPlace(v));
  if (count(v, B.werkstatt) < 1 && bauern >= 7) build('werkstatt', () => nearHome(v, 'werkstatt'));
  // Bauern wachsen nach und nach, damit früh auch Figuren zum Schützen da sind.
  if (bauern < Math.min(tune.bauern, 9 + s.time / 14) && last > 100) train('bauer');
  const shop = ready(v, B.werkstatt).length > 0;
  const bubes = units(v, U.bube);
  const springers = units(v, U.springer);
  if (shop && bubes < 3) train('bube');
  const millsNow = Math.min(tune.mills, 1 + Math.floor((s.time / 60) * (tune.mills / 5)));
  if (count(v, B.muehle) < millsNow && last > 60 && s.time > v.brain.bad) build('muehle', () => millPlace(v));
  if (part > tune.burg && count(v, B.burg) < 1 && shop && last > 120) build('burg', () => nearHome(v, 'burg'));
  if (units(v, U.laeufer) < (tune.every > 3 ? 1 : 2)) train('laeufer');
  if (shop && springers < 2 + part * 4) train('springer');
  if (count(v, B.brunnen) < tune.brunnen && part > 0.25 && count(v, B.muehle) > 1 && last > 60) build('brunnen', () => wellPlace(v));
  const castle = ready(v, B.burg)[0];
  if (castle) {
    if (units(v, U.dame) < 1) train('dame', 3);
    const up = UPGRADES.filter((_, i) => !s.ups[team - 1]!.includes(i) && !own.some((b) => b.jobs.some((j) => j.k === 10 + i)));
    if (up[0] && s.ups[team - 1]!.length < tune.upgrades && last > 80 && castle.jobs.length < 2) out.push({ cost: UPGRADE_DEFS[up[0]], run: () => execute(s, team, { c: 'upgrade', id: castle.id, k: up[0]! }) });
    if (units(v, U.turmwagen) < 1 + part * 5) train('turmwagen');
  }
  if (count(v, B.werkstatt) < tune.works && part > 0.15 && s.stock[team - 1]![0] > 150 && s.stock[team - 1]![1] > 100) build('werkstatt', () => nearHome(v, 'werkstatt'));
  if (shop) {
    if (bubes <= springers * 1.5) train('bube', 3);
    else train('springer', 3);
    train('bube', 3);
  }
  return out;
}

function raise(v: View, kind: BuildingKind, where: () => [number, number] | null): boolean {
  const { s, team, workers } = v;
  const place = where();
  if (!place) return false;
  const idle = workers.filter((u) => u.orders[0]?.k === 'gather' && u.load === 0);
  const u = nearest(idle.length > 0 ? idle : workers, { x: place[0], z: place[1] });
  if (!u) return false;
  // Wer schnell denkt, baut Großes zu zweit.
  const mates = [u.id];
  if (v.tune.every < 3 && BUILDINGS[kind].build > 12) {
    const second = nearest(idle.filter((w) => w !== u), u);
    if (second) mates.push(second.id);
  }
  return execute(s, team, { c: 'build', u: mates, b: kind, x: place[0], z: place[1] });
}

const placeable = (v: View, kind: BuildingKind, x: number, z: number): boolean => canPlace(v.rt.land, kind, x, z, v.rt.map.blocked, v.s.vision[v.team - 1]!, v.team);

/** Bauplatz ums Haus: nah, aber nicht zwischen Haus und Rohstoffen. */
function nearHome(v: View, kind: BuildingKind): [number, number] | null {
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (let dz = -18; dz <= 18; dz += 2) {
    for (let dx = -18; dx <= 18; dx += 2) {
      const side = v.team === 1 ? 1 : -1;
      const [x, z] = snapBuilding(kind, v.home.x + dx + side * 0.2, v.home.z + dz + side * 0.2);
      const d = Math.hypot(dx, dz);
      if (d < 6) continue;
      let score = Math.abs(d - (kind === 'huette' ? 8 : 10)) + nextRandom(v.s) * 1.5;
      for (const r of v.rt.land.resources) if (gap(r, x, z) < 4.2) score += 3;
      if (score >= bestD || !placeable(v, kind, x, z)) continue;
      bestD = score;
      best = [x, z];
    }
  }
  return best;
}

/** Mühlen wandern nach außen: viel neuer Boden, gern bei Rohstoffen, nicht vor der Nase der anderen. */
function millPlace(v: View): [number, number] | null {
  const { s, team, rt } = v;
  const ground = s.shown[team - 1]!;
  let best: [number, number] | null = null;
  let bestS = 18;
  const mills = v.own.filter((b) => b.kind === B.muehle || b.kind === B.haus);
  const rivals = s.memory[team - 1]!;
  // Beide Teams suchen im gespiegelten Raster, damit keine Seite bessere Plätze findet.
  const side = team === 1 ? 1 : -1;
  for (let az = -29.5; az < 30; az += 2) {
    for (let ax = -29.5; ax < 30; ax += 2) {
      const [x, z] = [ax * side, az * side];
      const far = gap(v.home, x, z);
      if (gap(v.foeHome, x, z) < 15 || mills.some((m) => gap(m, x, z) < 8.5)) continue;
      const near = Math.min(...mills.map((m) => gap(m, x, z)));
      let score = -near * 1.1 - far * 0.8 + nextRandom(s) * 4;
      if (score + 113 + 30 < bestS || !placeable(v, 'muehle', x, z)) continue;
      cellsAround(rt.map, x, z, 6, (i) => {
        if (rt.land.paintable[i] && ground[i] !== team) score += 1;
      });
      rt.land.resources.forEach((r, i) => {
        if (s.resSeen[team - 1]![i]! > 20 && gap(r, x, z) < 6.5) score += 4;
      });
      for (const m of rivals) if (gap(m, x, z) < 11) score -= m.kind === B.brunnen ? 60 : 20;
      for (const u of v.foes) if (gap(u, x, z) < 10) score -= 12;
      if (score > bestS) {
        bestS = score;
        best = [x, z];
      }
    }
  }
  if (!best) v.brain.bad = s.time + 20;
  return best;
}

/** Brunnen neben die Mühle, die der anderen Seite am nächsten steht und noch keinen hat. */
function wellPlace(v: View): [number, number] | null {
  const wells = v.own.filter((b) => b.kind === B.brunnen);
  const front = v.own.filter((b) => b.kind === B.muehle && !wells.some((w) => gap(w, b.x, b.z) < 9)).sort((a, b) => gap(a, v.foeHome.x, v.foeHome.z) - gap(b, v.foeHome.x, v.foeHome.z))[0];
  if (!front) return null;
  for (let r = 3.5; r < 8; r += 1) {
    for (let k = 0; k < 12; k += 1) {
      const a = Math.atan2(v.foeHome.z - front.z, v.foeHome.x - front.x) + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.52;
      const [x, z] = snapBuilding('brunnen', front.x + Math.cos(a) * r, front.z + Math.sin(a) * r);
      if (placeable(v, 'brunnen', x, z)) return [x, z];
    }
  }
  return null;
}

/* ---------- Führen ---------- */

const ids = (list: readonly LandUnit[]): number[] => list.slice(0, 80).map((u) => u.id);
const weight = (list: readonly LandUnit[]): number => list.reduce((n, u) => n + unitDef(u).supply * (0.4 + (0.6 * u.dry) / u.max), 0);
const fights = (u: LandUnit): boolean => u.kind >= U.springer;

function lead(v: View): void {
  const { s, team, tune, brain, army } = v;
  if (tune.careful) care(v);
  const free = army.filter((u) => u.orders[0]?.k !== 'home' && u.orders[0]?.k !== 'rain' && u.orders[0]?.k !== 'jump');
  const last = s.len - s.time;

  // Schutz: Fremde bei eigenen Gebäuden.
  const alarm = threat(v);
  if (alarm) {
    const helpers = free.filter((u) => fights(u) || (u.kind === U.bube && gap(u, alarm.x, alarm.z) < (tune.careful ? 22 : 10)));
    const foes = v.foes.filter((u) => gap(u, alarm.x, alarm.z) < 12 && u.kind !== U.bauer);
    if (helpers.length > 0 && (weight(helpers) > weight(foes) * 0.6 || gap(v.home, alarm.x, alarm.z) < 14)) {
      const send = helpers.filter((u) => !busyNear(u, alarm.x, alarm.z));
      if (send.length > 0) execute(s, team, { c: 'advance', u: ids(send), x: alarm.x, z: alarm.z });
      for (const u of helpers) delete brain.claims[u.id];
      paint(v, free.filter((u) => !helpers.includes(u)));
      return;
    }
  }

  if (leadOf(s, team) > tune.calm) {
    if (brain.mode === 'los') brain.mode = 'sammeln';
    return;
  }

  // Zum Schluss malen alle.
  if (last < (tune.careful ? 75 : 40)) {
    brain.mode = 'sammeln';
    paint(v, free);
    return;
  }

  const team1 = free.filter((u) => fights(u));
  const bubes = free.filter((u) => u.kind === U.bube);
  const push = [...team1, ...bubes.slice(0, Math.floor(bubes.length * tune.share * 0.6))];
  if (brain.mode === 'los') {
    const gang = push;
    if (weight(gang) < tune.wave * 0.45 || s.time - brain.since > 100) {
      brain.mode = 'sammeln';
      brain.since = s.time;
      gather(v, team1);
    } else advance(v, gang);
    paint(v, free.filter((u) => !gang.includes(u)));
    return;
  }
  brain.mode = 'sammeln';
  const strong = weight(push) >= Math.min(tune.wave * (1 + brain.waves * 0.25), tune.supply * 0.4);
  if (strong && s.time > s.len * tune.push && s.time - brain.since > 12 && aim(v)) {
    brain.mode = 'los';
    brain.since = s.time;
    brain.waves += 1;
    advance(v, push);
    paint(v, free.filter((u) => !push.includes(u)));
    return;
  }
  gather(v, team1.filter((u) => u.kind !== U.turmwagen));
  paint(v, free.filter((u) => !fights(u) || u.kind === U.turmwagen));
}

const busyNear = (u: LandUnit, x: number, z: number): boolean => {
  const o = u.orders[0];
  return (o?.k === 'vor' && gap({ x: o.gx, z: o.gz }, x, z) < 4) || (!o && gap(u, x, z) < 5);
};

/** Wo Hilfe gebraucht wird: ein Gebäude, das umgefärbt wird, sonst Fremde nah an eigenem Bau. */
function threat(v: View): { x: number; z: number } | null {
  const { s, own, foes } = v;
  const hit = own.filter((b) => s.time - b.dyedAt < 4 && b.kind !== B.haus).sort((a, b) => a.hold - b.hold || a.id - b.id)[0];
  if (hit) return hit;
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  for (const u of foes) {
    if (u.kind === U.bauer || u.kind === U.laeufer) continue;
    for (const b of own) {
      const d = edgeGap(u, b);
      if (d < 6 && d + gap(b, v.home.x, v.home.z) * 0.3 < bestD) {
        bestD = d + gap(b, v.home.x, v.home.z) * 0.3;
        best = { x: u.x, z: u.z };
      }
    }
  }
  return best;
}

/** Fast nasse Figuren gehen heim, die Dame lässt es regnen, Springer setzen sich ab. */
function care(v: View): void {
  const { s, team, army, home } = v;
  const tired = army.filter((u) => u.dry < u.max * 0.3 && s.time - u.hurtAt < 5 && u.orders[0]?.k !== 'home' && gap(u, home.x, home.z) > 9);
  for (const u of tired) {
    if (u.kind === U.springer && u.acd <= 0 && nearest(v.foes.filter((f) => gap(f, u.x, u.z) < 8), u)) {
      const d = gap(u, home.x, home.z) || 1;
      execute(s, team, { c: 'ability', u: [u.id], a: 'sprung', x: u.x + ((home.x - u.x) / d) * 5, z: u.z + ((home.z - u.z) / d) * 5 });
    } else execute(s, team, { c: 'home', u: [u.id] });
  }
  for (const u of army) {
    if (u.kind !== U.dame || u.acd > 0 || u.orders[0]?.k === 'rain') continue;
    const ground = s.shown[team - 1]!;
    let best: [number, number] | null = null;
    let bestN = 42;
    for (let k = 0; k < 9; k += 1) {
      const [x, z] = k === 0 ? [u.x, u.z] : [u.x + Math.cos(k * 0.785) * 6, u.z + Math.sin(k * 0.785) * 6];
      let n = 0;
      cellsAround(v.rt.map, x, z, QUEEN.rainRadius, (i) => {
        if (v.rt.land.paintable[i] && ground[i] !== team) n += ground[i] ? 1.4 : 0.8;
      });
      if (n > bestN) {
        bestN = n;
        best = [x, z];
      }
    }
    if (best) execute(s, team, { c: 'ability', u: [u.id], a: 'farbregen', x: best[0], z: best[1] });
  }
}

/** Sammelplatz vor der vordersten Mühle. */
function gather(v: View, list: LandUnit[]): void {
  if (list.length === 0) return;
  const front = v.own.filter((b) => b.done >= 1 && b.kind !== B.huette).sort((a, b) => gap(a, 0, 0) - gap(b, 0, 0) || a.id - b.id)[0] ?? v.home;
  const d = gap(front, v.foeHome.x, v.foeHome.z) || 1;
  const x = front.x + ((v.foeHome.x - front.x) / d) * 4;
  const z = front.z + ((v.foeHome.z - front.z) / d) * 4;
  const away = list.filter((u) => gap(u, x, z) > 7 && !busyNear(u, x, z));
  if (away.length > 0) execute(v.s, v.team, { c: 'advance', u: ids(away), x, z });
}

/** Wählt das nächste Ziel des Vorstoßes: ein bekanntes fremdes Gebäude, sonst fremder Boden. */
function aim(v: View): boolean {
  const { s, team, brain } = v;
  const known = s.memory[team - 1]!.filter((m) => m.kind !== B.haus);
  const from = nearest(v.army.filter(fights), v.foeHome) ?? v.home;
  let best = Infinity;
  for (const m of known) {
    const wells = known.filter((o) => o.kind === B.brunnen && o.done >= 1 && gap(o, m.x, m.z) < 9).length;
    const score = gap(from, m.x, m.z) + wells * 14 + m.hold / 25 - (m.kind === B.muehle ? 8 : 0) + Math.max(0, 16 - gap(v.foeHome, m.x, m.z)) * 1.2;
    if (score >= best) continue;
    best = score;
    brain.goal = m.id;
    [brain.tx, brain.tz] = [m.x, m.z];
  }
  if (best < Infinity) return true;
  brain.goal = 0;
  // Noch nichts entdeckt: Richtung Haus der anderen, mit Abstand.
  const d = gap(v.home, v.foeHome.x, v.foeHome.z);
  [brain.tx, brain.tz] = [v.foeHome.x + ((v.home.x - v.foeHome.x) / d) * 12, v.foeHome.z + ((v.home.z - v.foeHome.z) / d) * 12];
  return true;
}

function advance(v: View, gang: LandUnit[]): void {
  const { s, team, brain } = v;
  if (gang.length === 0) return;
  const target = brain.goal ? s.memory[team - 1]!.find((m) => m.id === brain.goal) : null;
  if (brain.goal ? !target : gang.some((u) => gap(u, brain.tx, brain.tz) < 5)) aim(v);
  for (const u of gang) delete brain.claims[u.id];
  const near = gang.filter((u) => u.kind === U.bube && brain.goal && gap(u, brain.tx, brain.tz) < 9 && u.orders[0]?.k !== 'dye');
  if (near.length > 0) execute(s, team, { c: 'use', u: ids(near), id: brain.goal });
  const rest = gang.filter((u) => !near.includes(u) && u.orders[0]?.k !== 'dye' && !busyNear(u, brain.tx, brain.tz));
  if (rest.length > 0) execute(s, team, { c: 'advance', u: ids(rest), x: brain.tx, z: brain.tz });
}

/* ---------- Malen ---------- */

const BLOCK = 8;
const BLOCKS = 8;

/** Verteilt Figuren mit Farbspur auf Gebiete von 8 × 8 Feldern, die noch nicht eigen sind. */
function paint(v: View, list: LandUnit[]): void {
  const { s, team, brain, rt } = v;
  for (const id of Object.keys(brain.claims)) {
    const u = rt.units.get(Number(id));
    if (!u || u.wet || u.orders.length === 0) delete brain.claims[Number(id)];
  }
  const idle = list.filter((u) => unitDef(u).paint > 0 && brain.claims[u.id] === undefined && (u.orders.length === 0 || u.orders[0]!.k === 'vor' || u.orders[0]!.k === 'go'));
  if (idle.length === 0) return;
  const ground = s.shown[team - 1]!;
  const fog = s.vision[team - 1]!;
  const left = Array.from({ length: BLOCKS * BLOCKS }, () => 0);
  const dark = Array.from({ length: BLOCKS * BLOCKS }, () => 0);
  for (let i = 0; i < ground.length; i += 1) {
    const b = (i >> 9) * BLOCKS + ((i & 63) >> 3);
    if (fog[i] === FOG_UNKNOWN) dark[b]! += 1;
    if (rt.land.paintable[i] && ground[i] !== team) left[b]! += ground[i] === 0 ? 1 : 1.25;
  }
  const claimed = Object.values(brain.claims);
  const wells = s.memory[team - 1]!.filter((m) => m.kind === B.brunnen && m.done >= 1);
  for (const u of idle) {
    let best = -1;
    let bestS = 0;
    for (let k = 0; k < left.length; k += 1) {
      const b = team === 1 ? k : left.length - 1 - k;
      if (left[b]! < 5) continue;
      const x = (b % BLOCKS) * BLOCK - 28;
      const z = Math.floor(b / BLOCKS) * BLOCK - 28;
      let score = u.kind === U.laeufer ? left[b]! * 0.35 + dark[b]! * 1.5 : left[b]!;
      score /= 10 + gap(u, x, z) + gap(v.home, x, z) * 0.35;
      score /= 1 + claimed.filter((c) => c === b).length * 1.6;
      if (wells.some((w) => gap(w, x, z) < 9)) score *= 0.35;
      if (gap(v.foeHome, x, z) < 13) score *= 0.4;
      if (v.tune.careful && v.foes.some((f) => fights(f) && gap(f, x, z) < 8)) score *= 0.5;
      if (score > bestS) {
        bestS = score;
        best = b;
      }
    }
    if (best < 0) continue;
    brain.claims[u.id] = best;
    claimed.push(best);
    sweep(v, u, best);
  }
}

/** Bahnen durch ein Gebiet: vom nächsten Ende her hin und zurück. */
function sweep(v: View, u: LandUnit, block: number): void {
  const { s, team, rt } = v;
  const x0 = (block % BLOCKS) * BLOCK - 28;
  const z0 = Math.floor(block / BLOCKS) * BLOCK - 28;
  const wide = unitDef(u).paint;
  const lanes = wide > 2 ? [-2, 2] : [-2.7, 0, 2.7];
  const alongX = nextRandom(s) < 0.5;
  const flipA = (alongX ? u.z - z0 : u.x - x0) > 0 ? -1 : 1;
  let side = (alongX ? u.x - x0 : u.z - z0) > 0 ? 1 : -1;
  const pts: [number, number][] = [];
  const ground = s.shown[team - 1]!;
  for (const l of lanes) {
    let todo = 0;
    const at = (t: number): [number, number] => (alongX ? [x0 + t, z0 + l * flipA] : [x0 + l * flipA, z0 + t]);
    for (let t = -3.5; t <= 3.5; t += 1) cellsAround(rt.map, ...at(t), Math.max(0.6, wide * 0.8), (i) => {
      if (rt.land.paintable[i] && ground[i] !== team) todo += 1;
    });
    if (todo < 2) continue;
    for (const t of [3.4 * side, -3.4 * side]) {
      const p = at(t);
      if (freeCell(rt, ...p)) pts.push(p);
    }
    side = -side;
  }
  if (pts.length === 0) pts.push([x0, z0]);
  pts.slice(0, 6).forEach(([x, z], i) => execute(s, team, { c: i === 0 ? 'advance' : 'go', u: [u.id], x, z, ...(i > 0 ? { q: true } : {}) }));
}

import {
  BOT_LEVELS, FLAG_ACTING, FLAG_BUILDING, FLAG_MOVING, FLAG_REMEMBERED, FLAG_SHIELD, FLAG_SLOWED, FLAG_WET, PING_KINDS, PING_LIMIT, PING_WINDOW, TEAM_PHRASES, packActors, packGrid,
  isBlockedAt, type ActorRow, type RosterEntry, type StratGame,
} from '@brett-und-blatt/strategie/light';
import { budeOf, type Lane } from './arena';
import { ballAt } from './ball';
import { MUTSCHELMANN, needOf, type Bakery } from './bakery';
import { slideAt, slideRadius, type Bells } from './bells';
import { isSnowGiant, snowGiantOf, takeNeed, type SnowGiant } from './snowgiant';
import { MAPS, isMapId, mapOf, type MapId } from './maps';
import { castAbility, castProblem } from './abilities';
import { atHome, bannerOpen, buff, hasBuff, heroDef, inBrush, isFoe, isThaw, landing, moduleOf, refreshStats, runtimeOf, sees, t10 } from './core';
import { HERO_IDS, LEVEL_XP, MAX_LEVEL, SLOTS } from './heroes';
import { ITEMS, itemIndex } from './items';
import { buyItem, nextBuy, sellItem, spendPoint } from './shop';
import { applyRoster, createArena, flagsOf, freshKnown, makeHero, snowOf, tickArena } from './sim';
import { TUNE } from './tuning';
import { AREA_KINDS, BUFF_KINDS, THING_KINDS, kindIndex, type Thing, type ArenaCommand, type ArenaOptions, type ArenaResult, type ArenaState, type Helper, type Hero, type Order } from './types';

/* Vertrag mit der gemeinsamen Runde: Befehle prüfen, Rahmen je Mitglied, Stand sichern und laden. */

/** Alles über die eigene Figur. */
export interface ArenaOwn {
  /** Figur-Kennung im Rahmen (`ActorRow.id`). */
  id: number;
  /** Nummer in `HERO_IDS`. */
  hero: number;
  x: number;
  z: number;
  dry: number;
  max: number;
  /** Rest des Schirms. */
  shield: number;
  puste: number;
  maxPuste: number;
  level: number;
  /** Fortschritt zur nächsten Stufe 0–100 (Stufe 8: 100). */
  xp: number;
  cookies: number;
  /** Nummern in `ITEMS`, −1 = leerer Platz. */
  items: number[];
  /** Ränge Q, W, E, R und offene Punkte. */
  ranks: number[];
  points: number;
  /** Abklingzeiten Rest und ganz in Sekunden (0,1). */
  cd: number[];
  cdMax: number[];
  /** Je Fähigkeit jetzt einsetzbar (0/1). */
  ready: number[];
  /** m/s mit allen Zuständen (Vorhersage der Bewegung); 0, solange die Figur steht oder springt. */
  speed: number;
  range: number;
  arm: number;
  craft: number;
  guard: number;
  sight: number;
  /** Am Ofen (Bude offen). */
  home: 0 | 1;
  /** Sekunden, bis die nasse Figur wieder mitspielt. */
  wet: number;
  /** Heimweg: Rest in Sekunden. */
  recall: number;
  /** Zustände [Nummer in `BUFF_KINDS`, Rest in Zehntelsekunden]. */
  buffs: number[][];
  /** Befehl: 0 keiner, 1 gehen, 2 vorrücken, 3 Ziel; dazu x, z bzw. Kennung. */
  order: number[];
  /** Aktuelles Wurfziel. */
  target: number;
  auto: [level: 0 | 1, buy: 0 | 1];
  /** Nächstes empfohlenes Stück (Nummer in `ITEMS`) oder −1. */
  next: number;
  /** Eigener Beitrag: mit nass gemacht, Helfer, Schneemann-Treffer (Prozentpunkte), getrocknet. */
  made: number[];
  /** Im Riesenmantel: [Rest, Abklingzeit Riesenball, Abklingzeit Stampfer] in Sekunden. */
  giant?: number[];
  /** Nur Memo: die gemerkte Fähigkeit [Nummer in `HERO_IDS`, Platz]. */
  echo?: number[];
}

/** Rahmen für ein Mitglied: nur, was sein Team sieht. */
export interface ArenaFrame {
  n: number;
  /** Spielzeit und Dauer in Sekunden. */
  t: number;
  len: number;
  team: 1 | 2;
  /** `packActors`: Figuren in Sicht und feste Dinge (`extra`: Stufe bei Helden, Reihe beim Schneemann). */
  a: string;
  own: ArenaOwn | null;
  /** Alle sechs: [Figur-Kennung, Nummer in `HERO_IDS`, Team, Stufe, Zustand 0 nicht zu sehen 1 dabei 2 nass, Trockenheit in % oder −1, Sekunden bis zurück (nur eigenes Team, sonst 0)]. */
  heroes: number[][];
  /** Fahnen je Team. */
  flags: [number, number];
  /** Schneestand in % laut Wissen des Teams: die Schneemänner der Karte, dann 2 Teamfahnen. */
  snow: number[];
  /** Teamfahne von Brett/Blatt erreichbar? */
  open: [0 | 1, 0 | 1];
  /** Boni da? (Boni der Karte) */
  boons: number[];
  /** Karte; fehlt: Marktplatz. */
  map?: MapId;
  /** Ereignis der Karte: [Phase 0 Pause, 1 angekündigt, 2 läuft, Sekunden bis zum Wechsel]. */
  event?: number[];
  /** Große Schneekugel, immer zu sehen: [x·10, z·10, r·10, wer rollt (0 niemand, 1, 2, 3 beide), Lage 0 (Haus Brett) bis 100 (Haus Blatt)]. */
  ball?: number[];
  /** Winterbäckerei: Zutaten am Boden [x·10, z·10]; für alle zu sehen. */
  items?: number[][];
  /** Winterbäckerei: [im Ofen Brett, nötig Brett, im Ofen Blatt, nötig Blatt]. */
  stock?: number[];
  /** Winterbäckerei: getragene Zutaten in der Reihenfolge von `heroes` (nicht zu sehen: 0). */
  carry?: number[];
  /** Lawinenglocken: [Besitz Glocke 1, Besitz Glocke 2, Übernahme 1 (−100 bis 100), Übernahme 2, Balken Brett %, Balken Blatt %]. */
  bells?: number[];
  /** Rollende Lawinen: [Team, x·10, z·10, Halbmesser·10, Richtung in Grad, rollt schon]. */
  slides?: number[][];
  /** Schneeriese, für alle gleich: [Besitz Schale 1, 2, Stand Schale 1, 2 (−100 bis 100), Mantel %, wer ihn nimmt, Figur-Kennung des Riesen (0 keiner), Rest s, Team, Trockenheit %]. */
  giant?: number[];
  /** Flächen: [Nummer in `AREA_KINDS`, x·10, z·10, r·10, Rest·10, Team, x2·10, z2·10] (die letzten beiden nur bei der Eisrutsche). */
  areas: number[][];
  /** Felder mit Schneemauer. */
  walls: number[];
  /** Ereignisse der letzten 0,8 s: [n, Art, …], siehe `readFx`. */
  fx: number[][];
  /** Meldungen der letzten 3 s: [n, Nummer in `NEWS`, Team, Angabe], siehe `newsText`. */
  news: number[][];
  /** Zeichen des eigenen Teams: [n, Nummer in `PING_KINDS`, x·10, z·10, Figur-Kennung]. */
  pings: number[][];
  /** Sätze des eigenen Teams: [n, Nummer in `TEAM_PHRASES`, Figur-Kennung]. */
  says: number[][];
  thaw: 0 | 1;
  /** `packGrid` der Sicht (72 × 72), nur in jedem dritten Rahmen. */
  fog?: string;
  over: (ArenaResult & { snow: [number, number] }) | null;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;

function rows(s: ArenaState, team: 1 | 2): ActorRow[] {
  const out: ActorRow[] = [];
  const known = s.known[team - 1]!;
  const map = mapOf(s);
  const vision = runtimeOf(s).vision[team - 1]!;
  for (const h of s.heroes) {
    if (!sees(team, h)) {
      // Pokerface: Die anderen bekommen nur eine Attrappe mit eigener Kennung, weder Team noch Werte.
      if (h.team !== team && h.wet <= 0 && hasBuff(h, 'pose') && areaSeen(vision, h.x, h.z)) out.push({ id: h.id + 60000, kind: kindIndex('attrappe'), team: 0, x: h.x, z: h.z, yaw: h.yaw, dry: 1, flags: FLAG_BUILDING, extra: 0 });
      continue;
    }
    let flags = 0;
    if (h.moving || h.leap) flags |= FLAG_MOVING;
    if (h.wet > 0) flags |= FLAG_WET;
    if (h.act > 0 || h.recall > 0) flags |= FLAG_ACTING;
    if (hasBuff(h, 'schild') || hasBuff(h, 'festung')) flags |= FLAG_SHIELD;
    if (hasBuff(h, 'langsam') || hasBuff(h, 'wirr')) flags |= FLAG_SLOWED;
    const hidden = h.team !== team && moduleOf(h)?.veiled === true;
    const look = isSnowGiant(h) ? 'schneeriese' : moduleOf(h)?.look?.(h);
    out.push({ id: h.id, kind: look ? kindIndex(look) : h.kind, team: h.team, x: h.x, z: h.z, yaw: h.yaw, dry: hidden ? 1 : h.dry / h.max, flags, extra: h.level });
  }
  for (const h of s.helpers) {
    if (!sees(team, h)) continue;
    const joker = h.sort === 'doppel' ? s.heroes.find((o) => o.id === h.by) : undefined;
    out.push({ id: h.id, kind: h.kind, team: h.team, x: h.x, z: h.z, yaw: h.yaw, dry: h.dry / h.max, flags: (h.moving ? FLAG_MOVING : 0) | (h.act > 0 ? FLAG_ACTING : 0) | (hasBuff(h, 'langsam') ? FLAG_SLOWED : 0), extra: joker?.level ?? 0 });
  }
  [...s.snowmen, ...s.banners].forEach((f, i) => {
    const seen = f.team === team || sees(team, f);
    out.push({ id: f.id, kind: f.kind, team: f.team, x: f.x, z: f.z, yaw: f.yaw, dry: known[i]! / 100, flags: FLAG_BUILDING | (seen ? 0 : FLAG_REMEMBERED) | (seen && f.act > 0 ? FLAG_ACTING : 0), extra: f.sort === 'schneemann' ? map.snowmen[f.spot]!.row : bannerOpen(s, f.team as 1 | 2) ? 1 : 0 });
  });
  s.camps.forEach((c, i) => {
    const seen = sees(team, c);
    if (seen ? c.dry > 0 : known[map.snowmen.length + 2 + i]) out.push({ id: c.id, kind: c.kind, team: 0, x: c.x, z: c.z, yaw: c.yaw, dry: seen ? c.dry / c.max : 1, flags: FLAG_BUILDING | (seen ? (c.act > 0 ? FLAG_ACTING : 0) : FLAG_REMEMBERED), extra: i });
  });
  for (const t of s.things ?? []) {
    // Die getragene Rollkugel verschwindet, solange ihre Figur oben drauf steht (Teil der Gestalt).
    if (t.kind === 'schubkugel' && t.mode === 3) continue;
    // Nur die Rollkugel hat eine Größe (in Prozent).
    if (sees(team, t)) out.push({ id: t.id, kind: kindIndex(t.kind), team: t.team, x: t.x, z: t.z, yaw: t.yaw, dry: 1, flags: t.mode > 1 ? FLAG_MOVING : 0, extra: t.kind === 'schubkugel' ? t.n : 0 });
  }
  for (const tm of [1, 2] as const) {
    const [x, z] = budeOf(tm);
    out.push({ id: 40 + tm, kind: kindIndex('bude'), team: tm, x, z, yaw: tm === 1 ? Math.PI / 2 : -Math.PI / 2, dry: 1, flags: FLAG_BUILDING, extra: 0 });
  }
  return out;
}

export function ownDetails(s: ArenaState, h: Hero): ArenaOwn {
  const def = heroDef(h);
  const from = LEVEL_XP[h.level - 1]!;
  const to = LEVEL_XP[h.level] ?? from;
  const o = h.order;
  return {
    id: h.id, hero: h.hero, x: r2(h.x), z: r2(h.z), dry: Math.ceil(h.dry), max: Math.round(h.max), shield: Math.round(buff(h, 'schild')), puste: Math.floor(h.puste), maxPuste: Math.round(h.s.maxPuste),
    level: h.level, xp: h.level >= MAX_LEVEL ? 100 : Math.floor((100 * (h.xp - from)) / (to - from)), cookies: Math.floor(h.cookies), items: [...h.items], ranks: [...h.ranks], points: h.points,
    cd: h.cds.map(r1), cdMax: SLOTS.map((k, i) => r1(def.abilities[k].cooldown[Math.max(0, h.ranks[i]! - 1)]! * (1 - h.s.haste / 100))), ready: SLOTS.map((_, i) => (castProblem(h, i, s) ? 0 : 1)),
    speed: h.wet > 0 ? 7 : h.leap || h.pause > 0 || h.recall > 0 ? 0 : r2(h.s.speed), range: r1(h.s.range), arm: Math.round(h.s.arm), craft: Math.round(h.s.craft), guard: Math.round(h.guard), sight: r1(h.s.sight),
    home: atHome(h) ? 1 : 0, wet: Math.ceil(h.wet), recall: r1(Math.max(0, h.recall)),
    buffs: [...h.buffs.map((b) => [BUFF_KINDS.indexOf(b.k), Math.min(600, t10(b.t))]), ...(inBrush(mapOf(s).layout, h.x, h.z) && h.wet <= 0 && h.reveal <= 0 ? [[BUFF_KINDS.indexOf('versteckt'), 0]] : [])],
    order: o.k === 'none' ? [0] : o.k === 'target' ? [3, o.id] : [o.k === 'move' ? 1 : 2, r1(o.x), r1(o.z)], target: h.tgt, auto: [h.autoLevel ? 1 : 0, h.autoBuy ? 1 : 0], next: nextBuy(h), made: h.made.map(Math.round),
    ...(isSnowGiant(h) && s.snowgiant ? { giant: [r1(s.snowgiant.left), r1(s.snowgiant.cd[0]), r1(s.snowgiant.cd[1])], ready: [s.snowgiant.cd[0] > 0 ? 0 : 1, s.snowgiant.cd[1] > 0 ? 0 : 1, 0, 0] } : {}),
    ...(def.id === 'memo' && h.hs[1] > 0 ? { echo: [Math.floor((h.hs[1] - 1) / 10), (h.hs[1] - 1) % 10] } : {}),
  };
}

const FX_MAX = 40;
/** Kleine Helferwürfe fallen zuerst weg, wenn zu viel auf einmal passiert. */
function pickFx(s: ArenaState, team: 1 | 2): number[][] {
  const seen = s.fx.filter((f) => (f.mask & team) !== 0);
  let extra = seen.length - FX_MAX;
  const keep = extra <= 0 ? seen : seen.filter((f) => !(extra > 0 && f.row[0] === 0 && (f.row[8] ?? 0) <= 6 && (extra -= 1) >= 0));
  return keep.slice(-FX_MAX).map((f) => [f.n, ...f.row]);
}

export function arenaFrame(s: ArenaState, memberId: string, n: number): ArenaFrame {
  const own = s.heroes.find((h) => h.by === memberId) ?? null;
  const team: 1 | 2 = own?.team ?? 1;
  const rt = runtimeOf(s);
  const map = mapOf(s);
  const fixed = map.snowmen.length + 2;
  const frame: ArenaFrame = {
    n, t: r1(s.time), len: s.len, team, a: packActors(rows(s, team)), own: own ? ownDetails(s, own) : null,
    heroes: s.heroes.map((h) => {
      const mine = h.team === team;
      const seen = mine || sees(team, h);
      return [h.id, h.hero, h.team, h.level, h.wet > 0 ? 2 : seen ? 1 : 0, seen && (mine || !moduleOf(h)?.veiled) ? Math.ceil((100 * h.dry) / h.max) : -1, mine ? Math.ceil(h.wet) : 0];
    }),
    flags: [flagsOf(s, 1), flagsOf(s, 2)],
    snow: s.known[team - 1]!.slice(0, fixed),
    open: [bannerOpen(s, 1) ? 1 : 0, bannerOpen(s, 2) ? 1 : 0],
    boons: s.known[team - 1]!.slice(fixed + map.camps.length),
    areas: s.areas
      .filter((a) => a.team === team || areaSeen(rt.vision[team - 1]!, a.x, a.z) || (a.kind === 'rutsche' && areaSeen(rt.vision[team - 1]!, a.x2, a.z2)))
      .slice(-24)
      .map((a) => [AREA_KINDS.indexOf(a.kind), t10(a.x), t10(a.z), t10(a.r), Math.max(0, t10(a.t)), a.team, ...(a.kind === 'rutsche' ? [t10(a.x2), t10(a.z2)] : [])]),
    walls: s.walls.flatMap((w) => w.cells),
    fx: pickFx(s, team),
    news: s.news.filter((f) => (f.mask & team) !== 0).slice(-10).map((f) => [f.n, ...f.row]),
    pings: s.notes.filter((p) => p.team === team && p.ping).slice(-6).map((p) => [p.n, PING_KINDS.indexOf(p.ping!), t10(p.x), t10(p.z), p.by]),
    says: s.notes.filter((p) => p.team === team && p.phrase !== undefined).slice(-6).map((p) => [p.n, p.phrase!, p.by]),
    thaw: isThaw(s) ? 1 : 0,
    over: s.over ? { ...s.over, snow: [snowOf(s, 1), snowOf(s, 2)] } : null,
  };
  if (map.id !== 'marktplatz') frame.map = map.id;
  if (s.event) frame.event = [s.event.phase, s.event.phase === 2 ? 0 : Math.max(0, Math.ceil(s.event.at - s.time))];
  const ball = ballAt(s);
  if (ball && s.ball) {
    const line = map.lanes[0]!;
    const from = line[0]![0];
    frame.ball = [t10(ball.x), t10(ball.z), t10(ball.r), s.ball.push, Math.round((100 * (ball.x - from)) / (line[line.length - 1]![0] - from))];
  }
  if (s.bakery) {
    const b = s.bakery;
    frame.items = b.items.map((i) => [t10(i.x), t10(i.z)]);
    frame.stock = [b.stock[0], needOf(b, 1), b.stock[1], needOf(b, 2)];
    frame.carry = s.heroes.map((h) => (h.team === team || sees(team, h) ? b.carry[h.slot]! : 0));
  }
  if (s.bells) {
    const b = s.bells;
    frame.bells = [b.owner[0], b.owner[1], Math.round(b.pull[0] * 100), Math.round(b.pull[1] * 100), Math.min(100, Math.floor(b.fill[0])), Math.min(100, Math.floor(b.fill[1]))];
    frame.slides = b.slides.slice(0, 4).map((slide) => {
      const at = slideAt(s, slide);
      return [slide.team, t10(at.x), t10(at.z), t10(slideRadius(slide.k)), Math.round((Math.atan2(at.dx, at.dz) * 180) / Math.PI), slide.wait > 0 ? 0 : 1];
    });
  }
  if (s.snowgiant) {
    const g = s.snowgiant;
    const h = snowGiantOf(s);
    frame.giant = [g.owner[0], g.owner[1], Math.round(g.pull[0] * 100), Math.round(g.pull[1] * 100), g.takeBy ? Math.min(100, Math.floor((100 * g.take) / takeNeed(s, g.takeBy))) : 0, g.takeBy, h?.id ?? 0, h ? Math.ceil(g.left) : 0, h?.team ?? 0, h ? Math.ceil((100 * h.dry) / h.max) : 0];
  }
  if (n % 3 === 0) frame.fog = packGrid(rt.vision[team - 1]!);
  return frame;
}
const areaSeen = (vision: Uint8Array, x: number, z: number): boolean => vision[Math.max(0, Math.min(71, Math.floor(z + 36))) * 72 + Math.max(0, Math.min(71, Math.floor(x + 36)))] === 2;

/* ---------- Befehle ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const coord = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 60;
const idOk = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 65535;
const slotOk = (v: unknown): boolean => typeof v === 'string' && (SLOTS as readonly string[]).includes(v);

export function validCommand(v: unknown): v is ArenaCommand {
  if (!isObj(v)) return false;
  switch (v.c) {
    case 'move':
    case 'advance':
      return coord(v.x) && coord(v.z);
    case 'stop':
    case 'recall':
      return true;
    case 'target':
      return idOk(v.id);
    case 'stick':
      return coord(v.dx) && coord(v.dz) && Math.hypot(v.dx, v.dz) <= 1.5;
    case 'cast':
      return slotOk(v.slot) && (v.x === undefined) === (v.z === undefined) && (v.x === undefined || (coord(v.x) && coord(v.z))) && (v.id === undefined || idOk(v.id));
    case 'level':
      return slotOk(v.slot);
    case 'buy':
      return typeof v.item === 'string' && itemIndex(v.item) >= 0;
    case 'sell':
      return Number.isInteger(v.slot) && (v.slot as number) >= 0 && (v.slot as number) < 6;
    case 'ping':
      return (PING_KINDS as readonly unknown[]).includes(v.kind) && coord(v.x) && coord(v.z);
    case 'phrase':
      return Number.isInteger(v.i) && (v.i as number) >= 0 && (v.i as number) < TEAM_PHRASES.length;
    case 'autoLevel':
    case 'autoBuy':
      return typeof v.on === 'boolean';
    default:
      return false;
  }
}

/** Höchstens vier Zeichen oder Sätze in zehn Sekunden je Person. */
function maySay(s: ArenaState, id: string): boolean {
  const list = (s.said[id] ?? []).filter((t) => s.time - t < PING_WINDOW);
  if (list.length >= PING_LIMIT) return false;
  list.push(s.time);
  s.said[id] = list;
  return true;
}

const inMap = (v: number): number => Math.max(-35.5, Math.min(35.5, v));

export function applyCommand(s: ArenaState, memberId: string, c: ArenaCommand): void {
  if (s.over || !validCommand(c)) return;
  const h = memberId ? s.heroes.find((o) => o.by === memberId) : undefined;
  if (!h) return;
  const order = (o: Order): void => {
    if (h.wet > 0) return;
    h.order = o;
    h.stick = null;
    h.recall = 0;
  };
  switch (c.c) {
    case 'move':
    case 'advance':
      order({ k: c.c, x: inMap(c.x), z: inMap(c.z) });
      break;
    case 'stop':
      order({ k: 'none' });
      break;
    case 'target': {
      const t = runtimeOf(s).byId.get(c.id);
      if (!t || !isFoe(s, h.team, t)) return;
      if (!sees(h.team, t) && t.sort !== 'schneemann' && t.sort !== 'fahne' && t.sort !== 'lager') return;
      order({ k: 'target', id: t.id });
      break;
    }
    case 'stick': {
      if (h.wet > 0) return;
      const l = Math.hypot(c.dx, c.dz);
      if (l < 0.12) {
        h.stick = null;
        return;
      }
      h.order = { k: 'none' };
      h.recall = 0;
      const k = l > 1 ? 1 / l : 1;
      h.stick = { dx: c.dx * k, dz: c.dz * k, t: 1 };
      break;
    }
    case 'cast':
      castAbility(s, h, SLOTS.indexOf(c.slot), { x: c.x, z: c.z, id: c.id });
      break;
    case 'level':
      spendPoint(h, SLOTS.indexOf(c.slot));
      break;
    case 'buy':
      if (buyItem(h, itemIndex(c.item))) h.autoBuy = false;
      break;
    case 'sell':
      if (sellItem(h, c.slot)) h.autoBuy = false;
      break;
    case 'recall':
      if (h.wet > 0 || h.leap || atHome(h) || hasBuff(h, 'festung') || isSnowGiant(h)) return;
      h.order = { k: 'none' };
      h.stick = null;
      h.recall = TUNE.recall;
      break;
    case 'ping':
    case 'phrase':
      if (!maySay(s, memberId)) return;
      s.serial += 1;
      s.notes.push({ n: s.serial, at: s.time, team: h.team, by: h.id, ...(c.c === 'ping' ? { ping: c.kind, x: inMap(c.x), z: inMap(c.z) } : { phrase: c.i, x: h.x, z: h.z }) });
      break;
    case 'autoLevel':
      h.autoLevel = c.on;
      h.waited = s.time;
      break;
    case 'autoBuy':
      h.autoBuy = c.on;
      break;
  }
}

/* ---------- Übergabe ---------- */

const saveHero = (h: Hero): unknown[] => [
  h.hero, h.by, BOT_LEVELS.indexOf(h.bot), r2(h.x), r2(h.z), r1(h.dry), r1(h.puste), h.level, r1(h.xp), r1(h.cookies), h.points, h.ranks, h.cds.map(r1), h.items, r1(h.wet), (h.autoLevel ? 1 : 0) | (h.autoBuy ? 2 : 0) | (h.brain.rest ? 4 : 0), h.brain.lane, h.made.map(Math.round),
  h.buffs.map((b) => [BUFF_KINDS.indexOf(b.k), r1(b.t), r2(b.v)]), h.order.k === 'move' ? [1, r1(h.order.x), r1(h.order.z)] : h.order.k === 'advance' ? [2, r1(h.order.x), r1(h.order.z)] : h.order.k === 'target' ? [3, h.order.id] : [0], r2(h.yaw), r1(h.cd), r1(s0(h.hurtAt)), h.hs.map(r2),
];
const s0 = (v: number): number => Math.max(-99, v);

const saveThing = (t: Thing): number[] => [t.id, THING_KINDS.indexOf(t.kind), t.by, r2(t.x), r2(t.z), r2(t.yaw), r2(t.t), t.mode, r2(t.tx), r2(t.tz), r2(t.fuse), t.n];
/** Höchstens so viele Dinge nimmt ein Stand an. */
const MAX_THINGS = 120;
/** So viele Zahlen hat ein Verlauf höchstens (siehe Zenzi). */
const PAST_MAX = 12;

/** [Ofen Brett, Ofen Blatt, Riesen Brett, Riesen Blatt, 6 × getragen, je Zutat Kennung, x, z, Rest]. */
const saveBakery = (b: Bakery): number[] => [...b.stock, ...b.done, ...b.carry, ...b.items.flatMap((i) => [i.id, r1(i.x), r1(i.z), r1(i.t)])];
/** [Besitz 2, Übernahme 2, Balken 2, je Lawine Team, Weg, Meter, Ende, Anteil, Vorwarnung]. */
const saveBells = (b: Bells): number[] => [...b.owner, ...b.pull.map(r2), ...b.fill.map(r2), ...b.slides.flatMap((l) => [l.team, l.lane, r2(l.p), r2(l.end), r2(l.k), r2(l.wait)])];
/** [Besitz 2, Stand 2, Mantel-Sekunden, nehmendes Team, Platz des Riesen, Rest, Abklingzeiten 2, Weg]. */
const saveSnowGiant = (g: SnowGiant): number[] => [...g.owner, ...g.pull.map(r2), r2(g.take), g.takeBy, g.slot, r2(g.left), ...g.cd.map(r2), g.lane];
function loadSnowGiant(raw: unknown): SnowGiant {
  if (!Array.isArray(raw) || raw.length !== 11 || !raw.every((v) => typeof v === 'number' && Number.isFinite(v))) throw new Error('Liste erwartet');
  const n = raw as number[];
  const team = (v: number): 0 | 1 | 2 => (v === 1 || v === 2 ? v : 0);
  return { owner: [team(n[0]!), team(n[1]!)], pull: [n[2]!, n[3]!], take: n[4]!, takeBy: team(n[5]!), slot: Number.isInteger(n[6]) && n[6]! >= 0 && n[6]! < 6 ? n[6]! : -1, left: n[7]!, cd: [n[8]!, n[9]!], lane: n[10] ? 1 : 0 };
}
/** Höchstens so viele Riesen stehen über der Helfergrenze im Stand. */
const MAX_GIANTS = 12;

function loadBakery(raw: unknown): Bakery {
  if (!Array.isArray(raw) || raw.length < 10 || (raw.length - 10) % 4 || raw.length > 10 + 4 * TUNE.bakery.max || !raw.every((v) => typeof v === 'number' && Number.isFinite(v))) throw new Error('Liste erwartet');
  const n = raw as number[];
  const items = [];
  for (let i = 10; i < n.length; i += 4) items.push({ id: n[i]!, x: n[i + 1]!, z: n[i + 2]!, t: n[i + 3]! });
  return { stock: [n[0]!, n[1]!], done: [n[2]!, n[3]!], carry: n.slice(4, 10).map((v) => Math.max(0, Math.min(TUNE.bakery.carry, v))), items };
}

function loadBells(raw: unknown): Bells {
  if (!Array.isArray(raw) || raw.length < 6 || (raw.length - 6) % 6 || raw.length > 6 + 6 * 8 || !raw.every((v) => typeof v === 'number' && Number.isFinite(v))) throw new Error('Liste erwartet');
  const n = raw as number[];
  const owner = (v: number): 0 | 1 | 2 => (v === 1 || v === 2 ? v : 0);
  const slides = [];
  for (let i = 6; i < n.length; i += 6) slides.push({ team: (n[i] === 2 ? 2 : 1) as 1 | 2, lane: (n[i + 1] ? 1 : 0) as Lane, p: n[i + 2]!, end: n[i + 3]!, k: Math.max(0, Math.min(1, n[i + 4]!)), wait: n[i + 5]!, hits: [] });
  return { owner: [owner(n[0]!), owner(n[1]!)], pull: [n[2]!, n[3]!], fill: [n[4]!, n[5]!], slides };
}

/** Kompakter Stand; Schneebälle in der Luft, Flächen und Mauern entfallen bei der Übergabe. */
export function saveArena(s: ArenaState): unknown {
  return {
    v: 1, k: s.tick, t: r2(s.time), r: s.rng, o: [s.options.minutes, s.options.bots, ...(s.options.map ? [s.options.map] : [])], e: s.over, i: s.nextId, n: s.serial, w: s.waves,
    h: s.heroes.map(saveHero),
    b: s.helpers.filter((u) => u.sort === 'helfer' && u.dry > 0).map((u) => [u.id, u.team, u.kind, u.lane, u.wp, r1(u.x), r1(u.z), Math.ceil(u.dry), Math.round(u.max), r1(u.amt), r1(u.cd), ...((u as Helper).kind === MUTSCHELMANN() ? [0, r1((u as Helper).life)] : (u as Helper).by ? [(u as Helper).by] : [])]),
    s: [...s.snowmen, ...s.banners].map((f) => Math.ceil(f.dry)),
    c: s.camps.map((c) => [Math.ceil(c.dry), Math.round(c.max), Math.ceil(c.back)]),
    p: s.boons.map(Math.ceil),
    m: s.known,
    ...(s.things?.length ? { q: s.things.map(saveThing) } : {}),
    ...(s.past ? { u: s.past.map((p) => p.map(r1)) } : {}),
    ...(s.bakery ? { x: saveBakery(s.bakery) } : {}),
    ...(s.bells ? { y: saveBells(s.bells) } : {}),
    ...(s.snowgiant ? { z: saveSnowGiant(s.snowgiant) } : {}),
    ...(s.event ? { g: [s.event.phase, r2(s.event.at), ...s.event.done, ...(s.ball ? [r2(s.ball.s), r2(s.ball.rolled), s.ball.push] : [])] } : {}),
  };
}

export function loadArena(raw: unknown, roster: readonly RosterEntry[]): ArenaState | null {
  try {
    if (!isObj(raw) || raw.v !== 1 || !Array.isArray(raw.h) || raw.h.length !== 6) return null;
    const num = (v: unknown): number => {
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('Zahl erwartet');
      return v;
    };
    const nums = (v: unknown, count: number): number[] => {
      if (!Array.isArray(v) || v.length !== count) throw new Error('Liste erwartet');
      return v.map(num);
    };
    const [minutes, bots, mapId] = raw.o as [unknown, unknown, unknown];
    const options = { minutes, bots, ...(mapId === undefined ? {} : { map: mapId }) };
    if (!validOptions(options)) return null;
    const s = createArena(options, [], 'x');
    s.tick = num(raw.k);
    s.time = num(raw.t);
    s.rng = num(raw.r) | 0;
    s.nextId = num(raw.i);
    s.serial = num(raw.n);
    s.waves = num(raw.w);
    s.over = isObj(raw.e) ? (raw.e as unknown as ArenaResult) : null;
    s.heroes = (raw.h as unknown[][]).map((a, slot) => {
      const id = HERO_IDS[num(a[0])];
      if (!id) throw new Error('Unbekannte Figur');
      const h = makeHero(slot, id, typeof a[1] === 'string' ? a[1] : '', options);
      h.bot = BOT_LEVELS[num(a[2])] ?? options.bots;
      h.level = Math.max(1, Math.min(MAX_LEVEL, num(a[7])));
      h.items = nums(a[13], 6).map((i) => (ITEMS[i] ? i : -1));
      h.buffs = (a[18] as number[][]).map((b) => ({ k: BUFF_KINDS[num(b[0])]!, t: num(b[1]), v: num(b[2]) })).filter((b) => b.k);
      refreshStats(h);
      [h.x, h.z, h.dry, h.puste] = [num(a[3]), num(a[4]), Math.min(h.max, num(a[5])), num(a[6])];
      [h.xp, h.cookies, h.points] = [num(a[8]), num(a[9]), num(a[10])];
      h.ranks = nums(a[11], 4);
      h.cds = nums(a[12], 4);
      h.wet = num(a[14]);
      const bits = num(a[15]);
      h.autoLevel = (bits & 1) !== 0;
      h.autoBuy = (bits & 2) !== 0;
      h.brain.rest = (bits & 4) !== 0;
      h.brain.lane = (num(a[16]) ? 1 : 0) as Lane;
      h.made = nums(a[17], 4);
      const o = a[19] as number[];
      h.order = o[0] === 1 || o[0] === 2 ? { k: o[0] === 1 ? 'move' : 'advance', x: num(o[1]), z: num(o[2]) } : o[0] === 3 ? { k: 'target', id: num(o[1]) } : { k: 'none' };
      [h.yaw, h.cd, h.hurtAt] = [num(a[20]), num(a[21]), num(a[22])];
      h.waited = s.time;
      // Stände ohne Merkzettel (ältere Fassung) sind gültig.
      if (a[23] !== undefined) h.hs = nums(a[23], 4) as Hero['hs'];
      return h;
    });
    s.helpers = (raw.b as unknown[]).slice(0, TUNE.maxHelpers + MAX_GIANTS).map((row) => {
      const [id, team, kind, lane, wp, x, z, dry, max, amt, cd, by = 0, life = 0] = nums(row, Array.isArray(row) && (row.length === 12 || row.length === 13) ? row.length : 11) as [number, number, number, number, number, number, number, number, number, number, number, number?, number?];
      const sled = kind === 1;
      const giant = kind === kindIndex('riese');
      const big = kind === MUTSCHELMANN();
      const h: Helper = {
        id, team: team === 2 ? 2 : 1, sort: 'helfer', kind: sled ? 1 : giant || big ? kind : 0, x, z, yaw: team === 2 ? -Math.PI / 2 : Math.PI / 2, r: sled ? 0.5 : big ? 1 : giant ? 0.75 : 0.35, speed: sled ? TUNE.sledge.speed : big ? TUNE.bakery.giant.speed : TUNE.helper.speed, goal: null, arrive: 0.5, moving: false,
        dry, max, guard: 0, cd, tgt: 0, act: 0, buffs: [], vis: 3, lane: lane ? 1 : 0, wp: Math.max(1, Math.min(5, wp)), life: big ? life : 0, amt, by,
      };
      return h;
    });
    const map = mapOf(s);
    const solid = [...s.snowmen, ...s.banners];
    nums(raw.s, solid.length).forEach((v, i) => {
      const f = solid[i]!;
      f.dry = Math.max(0, Math.min(f.max, v));
    });
    (raw.c as unknown[]).slice(0, map.camps.length).forEach((row, i) => {
      const [dry, max, back] = nums(row, 3) as [number, number, number];
      Object.assign(s.camps[i]!, { dry, max, back });
    });
    s.boons = nums(raw.p, map.boons.length);
    const m = raw.m as unknown[];
    s.known = [nums(m[0], freshKnown(map).length), nums(m[1], freshKnown(map).length)];
    if (s.event) {
      const g = raw.g as unknown[];
      const [phase, at, one, two, ...ball] = nums(g, g.length === 7 ? 7 : 4) as [number, number, number, number, ...number[]];
      s.event = { phase: phase === 1 || phase === 2 ? phase : 0, at, done: [one, two] };
      s.ball = ball.length === 3 ? { s: ball[0]!, rolled: Math.max(0, ball[1]!), push: ([0, 1, 2, 3] as const)[ball[2]!] ?? 0 } : null;
    }
    if (s.bakery) s.bakery = loadBakery(raw.x);
    if (s.bells) s.bells = loadBells(raw.y);
    if (s.snowgiant) {
      s.snowgiant = loadSnowGiant(raw.z);
      for (const h of s.heroes) if (isSnowGiant(h)) h.r = TUNE.snowGiant.body;
    }
    if (raw.q !== undefined) {
      if (!Array.isArray(raw.q) || raw.q.length > MAX_THINGS) return null;
      s.things = raw.q.map((row) => {
        const [id, kind, by, x, z, yaw, t, mode, tx, tz, fuse, n] = nums(row, 12) as [number, number, number, number, number, number, number, number, number, number, number, number];
        const owner = s.heroes.find((h) => h.id === by);
        const name = THING_KINDS[kind];
        if (!owner || !name) throw new Error('Unbekanntes Ding');
        return { id, kind: name, team: owner.team, by, x, z, yaw, t, mode, tx, tz, fuse, n, vis: 3, hits: [] };
      });
    }
    if (raw.u !== undefined) {
      if (!Array.isArray(raw.u) || raw.u.length !== 6) return null;
      s.past = raw.u.map((p) => {
        if (!Array.isArray(p) || p.length > PAST_MAX || p.length % 2) throw new Error('Liste erwartet');
        return p.map(num);
      });
    }
    // Wer mitten im Flug übergeben wurde, landet auf freiem Boden.
    for (const h of s.heroes) if (isBlockedAt(runtimeOf(s).map, h.x, h.z)) [h.x, h.z] = landing(s, h.x, h.z);
    applyRoster(s, roster);
    // Der Laufzeit-Speicher aus `createArena` kennt noch die alten Figuren.
    const fresh = { ...s };
    runtimeOf(fresh);
    return fresh;
  } catch {
    return null;
  }
}

export function validOptions(v: unknown): v is ArenaOptions {
  return isObj(v) && (v.minutes === 5 || v.minutes === 8 || v.minutes === 12) && (BOT_LEVELS as readonly unknown[]).includes(v.bots) && (v.map === undefined || isMapId(v.map));
}

const numbers = (v: unknown, max: number): boolean => Array.isArray(v) && v.length <= max && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const table = (v: unknown, max: number, width: number): boolean => Array.isArray(v) && v.length <= max && v.every((r) => numbers(r, width));
const OWN_LISTS: readonly (readonly [keyof ArenaOwn, number])[] = [['items', 6], ['ranks', 4], ['cd', 4], ['cdMax', 4], ['ready', 4], ['order', 3], ['auto', 2], ['made', 4]];
const OWN_GIANT = 3;
const OWN_NUMBERS: readonly (keyof ArenaOwn)[] = ['id', 'hero', 'x', 'z', 'dry', 'max', 'shield', 'puste', 'maxPuste', 'level', 'xp', 'cookies', 'points', 'speed', 'range', 'arm', 'craft', 'guard', 'sight', 'home', 'wet', 'recall', 'target', 'next'];

function validOwn(v: unknown): boolean {
  if (v === null) return true;
  if (!isObj(v)) return false;
  return OWN_NUMBERS.every((k) => typeof v[k] === 'number' && Number.isFinite(v[k])) && HERO_IDS[v.hero as number] !== undefined && OWN_LISTS.every(([k, n]) => numbers(v[k], n) && ((v[k] as number[]).length === n || k === 'order')) && table(v.buffs, 20, 2) && (v.giant === undefined || (numbers(v.giant, OWN_GIANT) && (v.giant as number[]).length === OWN_GIANT)) && (v.echo === undefined || (numbers(v.echo, 2) && HERO_IDS[(v.echo as number[])[0]!] !== undefined && SLOTS[(v.echo as number[])[1]!] !== undefined));
}

export function validFrame(v: unknown): v is ArenaFrame {
  if (!isObj(v) || (v.map !== undefined && !isMapId(v.map))) return false;
  const map = MAPS[(v.map as MapId | undefined) ?? 'marktplatz'];
  const fixed = map.snowmen.length + 2;
  if (v.event !== undefined && !(numbers(v.event, 2) && (v.event as number[]).length === 2)) return false;
  if (v.ball !== undefined && !(numbers(v.ball, 5) && (v.ball as number[]).length === 5)) return false;
  if (v.items !== undefined && !table(v.items, TUNE.bakery.max, 2)) return false;
  if (v.stock !== undefined && !(numbers(v.stock, 4) && (v.stock as number[]).length === 4)) return false;
  if (v.carry !== undefined && !(numbers(v.carry, 6) && (v.carry as number[]).length === 6)) return false;
  if (v.bells !== undefined && !(numbers(v.bells, 6) && (v.bells as number[]).length === 6)) return false;
  if (v.giant !== undefined && !(numbers(v.giant, 10) && (v.giant as number[]).length === 10)) return false;
  if (v.slides !== undefined && !(table(v.slides, 4, 6) && (v.slides as number[][]).every((r) => r.length === 6))) return false;
  return (
    Number.isInteger(v.n) && typeof v.t === 'number' && typeof v.len === 'number' && (v.team === 1 || v.team === 2) && typeof v.a === 'string' && v.a.length < 8000 && validOwn(v.own) && table(v.heroes, 6, 7) && (v.heroes as number[][]).every((h) => h.length === 7 && HERO_IDS[h[1]!] !== undefined) && numbers(v.flags, 2) && (v.flags as number[]).length === 2 &&
    numbers(v.snow, fixed) && (v.snow as number[]).length === fixed && numbers(v.open, 2) && numbers(v.boons, map.boons.length) && table(v.areas, 24, 8) && numbers(v.walls, 200) && table(v.fx, FX_MAX, 12) && table(v.news, 10, 4) && table(v.pings, 6, 5) && table(v.says, 6, 3) && (v.thaw === 0 || v.thaw === 1) &&
    (v.fog === undefined || (typeof v.fog === 'string' && v.fog.length < 4000)) && (v.over === null || (isObj(v.over) && [0, 1, 2].includes(v.over.winner as number) && typeof v.over.why === 'string' && numbers(v.over.snow, 2)))
  );
}

export const arenaGame: StratGame<ArenaState, ArenaCommand, ArenaFrame, ArenaOptions> = {
  id: 'schneeball-arena',
  tickHz: 20,
  frameHz: 10,
  perTeam: 3,
  defaultOptions: { minutes: 8, bots: 'leicht' },
  validOptions,
  create: (options, roster, seed) => createArena(options, roster, seed),
  tick: tickArena,
  validCommand,
  command: applyCommand,
  setRoster: applyRoster,
  frame: arenaFrame,
  validFrame,
  save: saveArena,
  load: loadArena,
  isOver: (s) => s.over !== null,
};

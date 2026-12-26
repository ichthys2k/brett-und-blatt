/*
 * Reine Hilfen des Figurenzauber-Clients: Kollision aus der Kartenbeschreibung, Türen und Tor als Mechanik
 * (`physik3d/mechanism`), Zielwahl und was gerade benutzt werden kann. Gültig ist am Ende immer die Antwort des Servers.
 */
import { MechanismLog, type MechanismSpec } from '@brett-und-blatt/physik3d/mechanism';
import type { WorldSensorSpec, WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { FZ_CARD, FZ_EYE, FZ_LANTERN, FZ_REACH, FZ_TOUCH, distance, liftUp, sightClear, type FzBox, type FzMap, type FzView, type Vec3 } from '@brett-und-blatt/world-figurenzauber';

export const center = (b: FzBox): Vec3 => [b.x, b.y + b.h / 2, b.z];

export function staticColliders(map: FzMap): WorldStaticColliderSpec[] {
  return [...map.solids, ...(map.barriers ?? [])].map((b, i) => ({
    kind: 'cuboid',
    id: `s${i}`,
    position: center(b),
    half: [b.w / 2, b.h / 2, b.d / 2],
    ...(b.wall ? { wall: b.wall } : {}),
  }));
}

/** Waagerechte Richtung von der Wand hinter der Leiter weg (zur nächstliegenden Kastenfläche hin gerechnet). */
export function ladderNormal(map: FzMap, ladder: FzBox): Vec3 {
  const thinX = ladder.w <= ladder.d;
  const touching = map.solids.find(
    (b) =>
      b.y + b.h > ladder.y + 1 &&
      (thinX
        ? Math.abs(b.z - ladder.z) < b.d / 2 && Math.abs(Math.abs(b.x - ladder.x) - (b.w + ladder.w) / 2) < 0.1
        : Math.abs(b.x - ladder.x) < b.w / 2 && Math.abs(Math.abs(b.z - ladder.z) - (b.d + ladder.d) / 2) < 0.1),
  );
  const sign = touching ? Math.sign(thinX ? ladder.x - touching.x : ladder.z - touching.z) : 1;
  return thinX ? [sign, 0, 0] : [0, 0, sign];
}

export function sensors(map: FzMap): WorldSensorSpec[] {
  return [
    ...(map.ladders ?? []).map((b, i): WorldSensorSpec => ({ id: `leiter-${i}`, kind: 'ladder', position: center(b), half: [b.w / 2, b.h / 2, b.d / 2], normal: b.n ?? ladderNormal(map, b) })),
    // Trampoline: eine flache Zone über der Matte federt hoch.
    ...map.solids.flatMap((b, i): WorldSensorSpec[] => (b.bounce ? [{ id: `feder-${i}`, kind: 'spring', boost: b.bounce, position: [b.x, b.y + b.h + 0.2, b.z], half: [b.w / 2 - 0.1, 0.2, b.d / 2 - 0.1] }] : [])),
  ];
}

export interface GateMover {
  id: string;
  box: FzBox;
  lift?: boolean;
  /** Aufzug: Mittelpunkt oben und Fahrzeit (s). */
  open?: Vec3;
  moveSec?: number;
}

/** Platz, den eine stehende Figur braucht (m). */
const HEADROOM = 1.6;

/**
 * Lichtschranke des Aufzugs: Steht die eigene Figur unter der Plattform, hält diese über ihrem Kopf an, statt sie in den
 * Boden zu drücken. `center`: Mitte der Plattform laut Takt; rechnet nur für die eigene Physik.
 */
export function liftClear(box: FzBox, center: Vec3, feet: Vec3): Vec3 {
  const under = Math.abs(feet[0] - box.x) < box.w / 2 + 0.28 && Math.abs(feet[2] - box.z) < box.d / 2 + 0.28 && feet[1] < center[1] - box.h / 2 - 0.05 && feet[1] > box.y - 1;
  return under ? [center[0], Math.max(center[1], feet[1] + HEADROOM + box.h / 2), center[2]] : center;
}

/** Alles, was auf- und zugeht: Türen der Karte, das Ausgangstor und die Aufzüge. */
export const movers = (map: FzMap): GateMover[] => [
  ...(map.doors ?? []).map((d) => ({ id: d.id, box: d.box, ...(d.lift ? { lift: true } : {}) })),
  { id: 'ausgang', box: map.exit.gate, ...(map.exit.lift ? { lift: true } : {}) },
  ...(map.lifts ?? []).map((l) => ({ id: l.id, box: l.box, open: [l.box.x, l.top + l.box.h / 2, l.box.z] as Vec3, moveSec: 3 })),
];

/** Jedes Tor fährt nach unten (Fallgatter nach oben); sein Schalter wird aus dem Stand des Servers (bzw. dem Zeittakt) gedrückt und gelöst. */
export function mechanismSpec(map: FzMap): MechanismSpec {
  return {
    switches: movers(map).map((m) => ({ id: m.id, pos: [m.box.x, 0, m.box.z], half: [0, 0, 0], mode: 'hold', holdSec: 0 })),
    movers: movers(map).map((m) => ({ id: m.id, kind: 'door', size: [m.box.w, m.box.h, m.box.d], closed: center(m.box), open: m.open ?? [m.box.x, m.lift ? m.box.y + m.box.h * 1.4 : m.box.y - m.box.h / 2 - 0.05, m.box.z], moveSec: m.moveSec ?? 0.45, switches: [m.id] })),
  };
}

/** Offene Türen zur Serverzeit: Zeittore aus dem Takt, alle anderen laut Server; das Ausgangstor laut `gateOpen`, Aufzüge aus der Dunkelphase. */
export function openNow(map: FzMap, view: Pick<FzView, 'doors' | 'gateOpen' | 'dark'> | null, now: number): Set<string> {
  const open = new Set<string>();
  for (const d of map.doors ?? []) {
    if (d.timer ? now % (d.timer.openMs + d.timer.closedMs) < d.timer.openMs : view?.doors.includes(d.id)) open.add(d.id);
  }
  if (view?.gateOpen) open.add('ausgang');
  for (const l of map.lifts ?? []) if (liftUp(l.periodMs, view?.dark, now)) open.add(l.id);
  return open;
}

/** Trägt Wechsel ins Protokoll der Mechanik ein. `before` wird fortgeschrieben. */
export function syncMechanism(log: MechanismLog, map: FzMap, before: Set<string>, open: ReadonlySet<string>, now: number): void {
  for (const { id } of movers(map)) {
    if (open.has(id) === before.has(id)) continue;
    const press = open.has(id);
    if (press) before.add(id);
    else before.delete(id);
    // Nur die letzten Wechsel behalten: Das Protokoll ist begrenzt, ältere ändern die Lage nicht mehr.
    if (log.all().length > 64) log.load(log.snapshot().slice(-16));
    log.add({ switchId: id, t: now / 1000, press, by: 'server' });
  }
}

export const walls = (map: FzMap, open: ReadonlySet<string>): FzBox[] => [...map.solids, ...movers(map).filter((m) => !open.has(m.id)).map((m) => m.box)];

const eye = (p: Vec3): Vec3 => [p[0], p[1] + FZ_EYE, p[2]];
const body = (p: Vec3): Vec3 => [p[0], p[1] + 1, p[2]];
const sees = (a: Vec3, b: Vec3, boxes: readonly FzBox[]) => sightClear(eye(a), body(b), boxes) || sightClear(eye(a), eye(b), boxes);

export type Spell = 'touch' | 'card' | 'lantern';
export const SPELL_RULE = { touch: FZ_TOUCH, card: FZ_CARD, lantern: FZ_LANTERN } as const;
/** Höchster Winkel (rad) zwischen Blickrichtung und Ziel. */
const CONE: Record<Spell, number> = { touch: Math.PI, card: 0.6, lantern: 0.75 };

/** Wen die Handlung jetzt träfe: in Reichweite, mit freier Sicht, möglichst in Blickrichtung (`lookYaw` wie die Kamera). */
export function pickTarget(spell: Spell, me: Vec3, lookYaw: number, others: readonly { id: string; pos: Vec3 }[], boxes: readonly FzBox[]): string | null {
  const fx = -Math.sin(lookYaw);
  const fz = -Math.cos(lookYaw);
  let best: { id: string; score: number } | null = null;
  for (const o of others) {
    const d = distance(me, o.pos);
    if (d > SPELL_RULE[spell].range || !sees(me, o.pos, boxes)) continue;
    const dx = o.pos[0] - me[0];
    const dz = o.pos[2] - me[2];
    const flat = Math.hypot(dx, dz);
    const angle = flat < 0.5 ? 0 : Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / flat)));
    if (angle > CONE[spell]) continue;
    const score = angle * 8 + d;
    if (!best || score < best.score) best = { id: o.id, score };
  }
  return best?.id ?? null;
}

export type Use = { act: 'pickup' } | { act: 'seal'; seal: string } | { act: 'escape' } | { act: 'power' } | { act: 'sneak' };

/** Was „Benutzen“ gerade täte – nur für lebende Gäste und Wächter in der laufenden Runde. */
export function usable(map: FzMap, view: FzView, me: Vec3, boxes: readonly FzBox[]): Use | null {
  if (view.phase !== 'play' || view.you.state !== 'alive') return null;
  const near = (p: Vec3, r: number) => distance(me, p) <= r && sees(me, p, boxes);
  // Der Stromschalter geht für alle: Wer ihn umlegt, verrät keine Rolle.
  const power: Use | null = map.power && near(map.power.pos, map.power.radius) ? { act: 'power' } : null;
  if (view.you.role === 'verwandler') return map.secrets?.some((s) => near(s.a, FZ_REACH) || near(s.b, FZ_REACH)) ? { act: 'sneak' } : power;
  if (view.gateOpen && distance(me, map.exit.pos) <= map.exit.radius) return { act: 'escape' };
  if (view.you.role === 'gast' && !view.you.lantern && view.lanterns.some((l) => near(l.pos, FZ_REACH))) return { act: 'pickup' };
  const seal = map.seals.find((s) => !view.seals.includes(s.id) && near(s.pos, FZ_REACH));
  return seal ? { act: 'seal', seal: seal.id } : power;
}

/**
 * Wie weit die Kamera von `from` aus Richtung `to` darf, ohne in einer Wand zu stecken: Anteil der Strecke (0..1) bis
 * zum ersten Kasten, der nicht schon um `from` liegt.
 */
export function clearFraction(from: Vec3, to: Vec3, boxes: readonly FzBox[], pad = 0.12): number {
  let best = 1;
  for (const b of boxes) {
    const lo = [b.x - b.w / 2 - pad, b.y - pad, b.z - b.d / 2 - pad];
    const hi = [b.x + b.w / 2 + pad, b.y + b.h + pad, b.z + b.d / 2 + pad];
    let t0 = 0;
    let t1 = 1;
    for (let k = 0; k < 3 && t0 <= t1; k += 1) {
      const d = to[k]! - from[k]!;
      if (Math.abs(d) < 1e-9) {
        if (from[k]! < lo[k]! || from[k]! > hi[k]!) t1 = -1;
        continue;
      }
      const p = (lo[k]! - from[k]!) / d;
      const q = (hi[k]! - from[k]!) / d;
      t0 = Math.max(t0, Math.min(p, q));
      t1 = Math.min(t1, Math.max(p, q));
    }
    if (t0 <= t1 && t0 > 0 && t0 < best) best = t0;
  }
  return best;
}

/** Steht der Fußpunkt in einem Kriechgang (oder kurz davor)? */
export const inCrawl = (map: FzMap, p: Vec3): boolean =>
  (map.crawls ?? []).some((b) => Math.abs(p[0] - b.x) <= b.w / 2 && Math.abs(p[2] - b.z) <= b.d / 2 && Math.abs(p[1] - b.y) < 0.6);

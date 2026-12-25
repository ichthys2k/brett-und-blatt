/*
 * Reine Hilfen des Figurenzauber-Clients: Kollision aus der Kartenbeschreibung, Türen und Tor als Mechanik
 * (`physik3d/mechanism`), Zielwahl und was gerade benutzt werden kann. Gültig ist am Ende immer die Antwort des Servers.
 */
import { MechanismLog, type MechanismSpec } from '@brett-und-blatt/physik3d/mechanism';
import type { WorldSensorSpec, WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { FZ_CARD, FZ_EYE, FZ_LANTERN, FZ_REACH, FZ_TOUCH, distance, sightClear, type FzBox, type FzMap, type FzView, type Vec3 } from '@brett-und-blatt/world-figurenzauber';

export const center = (b: FzBox): Vec3 => [b.x, b.y + b.h / 2, b.z];

export function staticColliders(map: FzMap): WorldStaticColliderSpec[] {
  return map.solids.map((b, i) => ({ kind: 'cuboid', id: `s${i}`, position: center(b), half: [b.w / 2, b.h / 2, b.d / 2] }));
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
  return (map.ladders ?? []).map((b, i) => ({ id: `leiter-${i}`, kind: 'ladder', position: center(b), half: [b.w / 2, b.h / 2, b.d / 2], normal: ladderNormal(map, b) }));
}

export interface GateMover {
  id: string;
  box: FzBox;
}

/** Alles, was auf- und zugeht: Türen der Karte und das Ausgangstor. */
export const movers = (map: FzMap): GateMover[] => [...(map.doors ?? []).map((d) => ({ id: d.id, box: d.box })), { id: 'ausgang', box: map.exit.gate }];

/** Jedes Tor fährt nach unten; sein Schalter wird aus dem Stand des Servers (bzw. dem Zeittakt) gedrückt und gelöst. */
export function mechanismSpec(map: FzMap): MechanismSpec {
  return {
    switches: movers(map).map((m) => ({ id: m.id, pos: [m.box.x, 0, m.box.z], half: [0, 0, 0], mode: 'hold', holdSec: 0 })),
    movers: movers(map).map((m) => ({ id: m.id, kind: 'door', size: [m.box.w, m.box.h, m.box.d], closed: center(m.box), open: [m.box.x, m.box.y - m.box.h / 2 - 0.05, m.box.z], moveSec: 0.45, switches: [m.id] })),
  };
}

/** Offene Türen zur Serverzeit: Zeittore aus dem Takt, alle anderen laut Server; das Ausgangstor laut `gateOpen`. */
export function openNow(map: FzMap, view: Pick<FzView, 'doors' | 'gateOpen'> | null, now: number): Set<string> {
  const open = new Set<string>();
  for (const d of map.doors ?? []) {
    if (d.timer ? now % (d.timer.openMs + d.timer.closedMs) < d.timer.openMs : view?.doors.includes(d.id)) open.add(d.id);
  }
  if (view?.gateOpen) open.add('ausgang');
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

export type Use = { act: 'pickup' } | { act: 'seal'; seal: string } | { act: 'escape' };

/** Was „Benutzen“ gerade täte – nur für lebende Gäste und Wächter in der laufenden Runde. */
export function usable(map: FzMap, view: FzView, me: Vec3, boxes: readonly FzBox[]): Use | null {
  if (view.phase !== 'play' || view.you.state !== 'alive' || view.you.role === 'verwandler') return null;
  const near = (p: Vec3, r: number) => distance(me, p) <= r && sees(me, p, boxes);
  if (view.gateOpen && distance(me, map.exit.pos) <= map.exit.radius) return { act: 'escape' };
  if (view.you.role === 'gast' && !view.you.lantern && view.lanterns.some((l) => near(l.pos, FZ_REACH))) return { act: 'pickup' };
  const seal = map.seals.find((s) => !view.seals.includes(s.id) && near(s.pos, FZ_REACH));
  return seal ? { act: 'seal', seal: seal.id } : null;
}

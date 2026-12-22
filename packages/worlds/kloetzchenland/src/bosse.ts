import type { DungeonPlan, DungeonRaum, Vec3 } from '@brett-und-blatt/welt3d/light';
import type { Mob, MobDef, MobPart, MobPartPose } from './mobs';

/*
 * Dungeon-Wesen und Bosse (#2230, Etappe 6): Kippturm, Rösselhupf, Ofenkoloss, Meister Sechs und Schattendame – ohne three, React
 * und DOM. Gerechnet wird wie bei allen Wesen nur auf dem führenden Gerät. Was andere Geräte sehen müssen, passt in neun Bits
 * des Zustands (`Mob.extra`); die Netzform bleibt gleich. Kein Wesen verlässt seinen Raum, keines ändert Blöcke.
 *
 * `extra`: Ofenkoloss Bit 0–3 nasse Klappen · Meister Sechs Bit 0–2 Augenzahl · Schattendame Bit 0–5 Zielfeld (0–63).
 * Bei allen Bossen stehen in Bit 6–8 die Mutsteine über dem Kopf (0–5).
 */

/** Was die Dungeon-Wesen von der Welt brauchen. */
export interface BossWelt {
  /** Personen im selben Raum. */
  nahe: readonly Vec3[];
  /** Begehbar in der Höhe des Raums? */
  frei: (x: number, z: number) => boolean;
  /** Lampenlicht 0–15. */
  licht: (x: number, z: number) => number;
  /** Wasser am Fuß oder direkt daneben? */
  nass: (pos: Vec3) => boolean;
  rand: () => number;
  /** Friedlich: Alle bewegen sich nur, niemand wird geschubst. */
  calm: boolean;
  /** Meister Sechs bei der Sechs: `n` Rollwürfel holen. */
  helfer: (n: number) => void;
}

/** Nur auf dem führenden Gerät. */
export interface DungeonHirn {
  plan: DungeonPlan;
  area: DungeonRaum;
  /** Höchster Mut dieser Runde (nur Bosse). */
  max: number;
  /** Für wie viele Personen im Bossraum der Mut gerechnet ist; 0 = nach einer Übergabe noch unbekannt. */
  personen: number;
  /** Laufzeit des gegenwärtigen Verhaltens und Restzeit, in der der Ofenkoloss kalt ist. */
  uhr: number;
  kalt: number;
  /** Meister Sechs: anstrengende Zahlen seit der letzten Eins. */
  folge: number;
  /** Sprung: von, nach, Zeit und Dauer. */
  hop: { from: Vec3; to: Vec3; t: number; dauer: number } | null;
}

export const BOSS_STEINE = 5;
const STEIN_SHIFT = 6;
export const bossSteine = (extra: number): number => (extra >> STEIN_SHIFT) & 7;
/** Mut eines Bosses je nach Zahl der Personen im Raum. */
export const bossMut = (def: MobDef, personen: number): number => Math.round(def.courage * (1 + 0.7 * (Math.min(6, Math.max(1, personen)) - 1)));

/** Meister Sechs: so lange (Sekunden) gilt eine Augenzahl; bei der Eins verschnauft er. */
export const SECHS_DAUER = 7;
export const augenzahl = (extra: number): number => extra & 7;
/** Ofenkoloss: alle vier Klappen nass; so lange bleibt er dann kalt. */
export const ALLE_NASS = 15;
export const OFEN_KALT = 11;
const BECKEN_NAH = 2.4;
/** Schattendame: ab so viel Lampenlicht sieht man ihren Weg und trifft sie voll. */
export const DAME_LICHT = 7;

const dist = (a: Vec3, x: number, z: number): number => Math.hypot(a[0] - x, a[2] - z);
const nearest = (pos: Vec3, list: readonly Vec3[]): Vec3 | null => list.reduce<Vec3 | null>((b, p) => (!b || dist(p, pos[0], pos[2]) < dist(b, pos[0], pos[2]) ? p : b), null);
const yawTo = (from: Vec3, x: number, z: number): number => Math.atan2(x - from[0], z - from[2]);
const drin = (r: DungeonRaum, x: number, z: number, rand: number): boolean => x >= r.min[0] + rand && x <= r.max[0] + 1 - rand && z >= r.min[1] + rand && z <= r.max[1] + 1 - rand;

/** Brett der Schattendame: acht mal acht Felder zu zwei mal zwei Blöcken. */
export function feldMitte(area: DungeonRaum, feld: number): readonly [number, number] {
  return [area.min[0] + (feld % 8) * 2 + 1, area.min[1] + 1 + Math.floor(feld / 8) * 2 + 1];
}
export function feldAn(area: DungeonRaum, x: number, z: number): number {
  const c = (v: number) => Math.min(7, Math.max(0, Math.floor(v / 2)));
  return c(z - area.min[1] - 1) * 8 + c(x - area.min[0]);
}

/** Kann dieser Schlag wirken? Faktor auf die Kraft; 0 = er schubst nur. */
export function trefferFaktor(mob: Mob, licht: number): number {
  switch (mob.def.trick) {
    case 'ofen':
      return (mob.extra & 15) === ALLE_NASS ? 1 : 0;
    case 'dame':
      return licht >= DAME_LICHT ? 1 : 0.4;
    default:
      return 1;
  }
}

/** So nah trifft ein Schubser dieses Wesens; `null` = gerade keiner (etwa beim Werfen). */
export function schubsWeite(mob: Mob): number | null {
  switch (mob.def.trick) {
    case 'turm':
    case 'roessel':
      return 1.5;
    case 'ofen':
      return 2.9;
    case 'sechs':
      return augenzahl(mob.extra) === 5 ? null : augenzahl(mob.extra) === 4 ? 3.3 : 2.4;
    case 'dame':
      return 1.5;
    default:
      return null;
  }
}

/** Geradeaus gehen, an Hindernissen entlang gleiten; `false`, wenn gar nichts geht. */
function gehe(mob: Mob, h: DungeonHirn, w: BossWelt, x: number, z: number, speed: number, dt: number): boolean {
  const { agent } = mob;
  const d = dist(agent.pos, x, z);
  if (d < 0.05) return false;
  const step = Math.min(d, speed * dt);
  const [dx, dz] = [((x - agent.pos[0]) / d) * step, ((z - agent.pos[2]) / d) * step];
  for (const [ax, az] of [[dx, dz], [dx, 0], [0, dz]] as const) {
    const [nx, nz] = [agent.pos[0] + ax, agent.pos[2] + az];
    if (Math.abs(ax) + Math.abs(az) < 1e-6 || !drin(h.area, nx, nz, mob.def.radius) || !w.frei(nx, nz)) continue;
    agent.pos = [nx, agent.pos[1], nz];
    agent.yaw = yawTo([0, 0, 0], dx, dz);
    return true;
  }
  return false;
}

/** Laufender Sprung; `true`, solange er dauert. Bei der Landung wird geschubst. */
function springe(mob: Mob, h: DungeonHirn, dt: number, hoch: number, calm: boolean): boolean {
  const j = h.hop;
  if (!j) return false;
  j.t = Math.min(j.dauer, j.t + dt);
  const k = j.t / j.dauer;
  mob.agent.pos = [j.from[0] + (j.to[0] - j.from[0]) * k, j.to[1] + Math.sin(k * Math.PI) * hoch, j.from[2] + (j.to[2] - j.from[2]) * k];
  mob.moving = true;
  if (k < 1) return true;
  h.hop = null;
  mob.agent.pos = [j.to[0], j.to[1], j.to[2]];
  if (!calm) mob.bump = 0.35;
  return true;
}

/** Ausholen läuft ab; `'jetzt'` genau in dem Bild, in dem es endet. */
function holtAus(mob: Mob, dt: number): 'nein' | 'noch' | 'jetzt' {
  if (mob.wind <= 0) return 'nein';
  mob.wind = Math.max(0, mob.wind - dt);
  mob.moving = false;
  return mob.wind > 0 ? 'noch' : 'jetzt';
}

/** Kippturm: fährt nur längs oder quer. In einer Linie mit jemandem holt er aus und rauscht bis zur Wand. */
function stepTurm(mob: Mob, h: DungeonHirn, w: BossWelt, dt: number): void {
  const { agent } = mob;
  if (mob.slide?.roll) return;
  if (mob.bump > 0) mob.bump = 0;
  const aus = holtAus(mob, dt);
  if (aus === 'noch') return;
  if (aus === 'jetzt') {
    mob.slide = { x: Math.round(Math.sin(agent.yaw)), z: Math.round(Math.cos(agent.yaw)), left: 14, roll: true };
    mob.bump = 14 / 6.5 + 0.2;
    mob.rest = 1.6;
    return;
  }
  if (mob.slide) return;
  mob.moving = false;
  const ziel = w.calm ? null : nearest(agent.pos, w.nahe);
  mob.hunting = ziel !== null;
  h.uhr -= dt;
  if (ziel) {
    const [dx, dz] = [ziel[0] - agent.pos[0], ziel[2] - agent.pos[2]];
    if (Math.min(Math.abs(dx), Math.abs(dz)) < 0.7) {
      if (mob.rest > 0) return;
      agent.yaw = Math.abs(dx) > Math.abs(dz) ? yawTo([0, 0, 0], Math.sign(dx), 0) : yawTo([0, 0, 0], 0, Math.sign(dz));
      mob.wind = 0.65;
      return;
    }
    // Den kleineren Abstand ausgleichen, bis er in einer Linie steht; ist dort etwas im Weg, über die andere Achse.
    const quer = Math.abs(dx) < Math.abs(dz) !== h.uhr > 0;
    const ok = quer ? gehe(mob, h, w, ziel[0], agent.pos[2], mob.def.speed * 1.4, dt) : gehe(mob, h, w, agent.pos[0], ziel[2], mob.def.speed * 1.4, dt);
    mob.moving = ok;
    if (!ok && h.uhr <= 0) h.uhr = 1.2;
    return;
  }
  wandere(mob, h, w, dt, true);
}

/** Ziellos: ein Stück gehen, stehen bleiben; `gerade` nur längs oder quer. */
function wandere(mob: Mob, h: DungeonHirn, w: BossWelt, dt: number, gerade: boolean): void {
  const { agent } = mob;
  if (agent.timer > 0) {
    agent.timer -= dt;
    agent.target = null;
    return;
  }
  if (!agent.target) {
    const a = gerade ? Math.floor(w.rand() * 4) * (Math.PI / 2) : w.rand() * Math.PI * 2;
    const l = 2 + w.rand() * 4;
    agent.target = [agent.pos[0] + Math.round(Math.sin(a) * 100) / 100 * l, agent.pos[1], agent.pos[2] + Math.round(Math.cos(a) * 100) / 100 * l];
  }
  mob.moving = gehe(mob, h, w, agent.target[0], agent.target[2], mob.def.speed, dt);
  if (!mob.moving || dist(agent.pos, agent.target[0], agent.target[2]) < 0.1) agent.timer = 0.8 + w.rand() * 2;
}

const L_ZUEGE = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const;
/** Felder, die ein Rösselhupf von hier erreicht. */
export function roesselZiele(pos: Vec3, area: DungeonRaum, frei: (x: number, z: number) => boolean): Vec3[] {
  const [cx, cz] = [Math.floor(pos[0]) + 0.5, Math.floor(pos[2]) + 0.5];
  return L_ZUEGE.map(([dx, dz]): Vec3 => [cx + dx, pos[1], cz + dz]).filter((p) => drin(area, p[0], p[2], 0.4) && frei(p[0], p[2]));
}

/** Rösselhupf: springt nur im L, duckt sich vor jedem Sprung und schubst bei der Landung. */
function stepRoessel(mob: Mob, h: DungeonHirn, w: BossWelt, dt: number): void {
  const { agent } = mob;
  if (springe(mob, h, dt, 1.2, w.calm)) return;
  mob.moving = false;
  const aus = holtAus(mob, dt);
  if (aus === 'noch' || mob.slide || mob.bump > 0) return;
  const ziel = w.calm ? null : nearest(agent.pos, w.nahe);
  mob.hunting = ziel !== null;
  if (aus === 'jetzt') {
    if (agent.target) h.hop = { from: agent.pos, to: agent.target, t: 0, dauer: 0.5 };
    mob.rest = ziel ? 0.9 : 1.5 + w.rand() * 2;
    return;
  }
  if (mob.rest > 0) return;
  const felder = roesselZiele(agent.pos, h.area, w.frei);
  if (felder.length === 0) return;
  agent.target = ziel ? felder.reduce((b, p) => (dist(p, ziel[0], ziel[2]) < dist(b, ziel[0], ziel[2]) ? p : b)) : felder[Math.min(felder.length - 1, Math.floor(w.rand() * felder.length))]!;
  agent.yaw = yawTo(agent.pos, agent.target[0], agent.target[2]);
  mob.wind = 0.4;
}

/** Ofenkoloss: Seine Klappen werden nass, wenn er an ein Becken gerät. Erst mit allen vieren ist er kalt und verliert Mut. */
function stepOfen(mob: Mob, h: DungeonHirn, w: BossWelt, dt: number): void {
  const { agent } = mob;
  if (mob.bump > 0 && !mob.slide?.roll) mob.moving = false;
  if (h.kalt > 0) {
    h.kalt -= dt;
    mob.moving = false;
    mob.wind = 0;
    if (h.kalt <= 0) {
      mob.extra &= ~15;
      mob.rest = 1;
    }
    return;
  }
  if (!w.calm) {
    const naheBecken = h.plan.becken.findIndex((b, i) => (mob.extra & (1 << i)) === 0 && dist(agent.pos, b[0], b[1]) < BECKEN_NAH);
    // Ein ausgegossener Eimer hilft auch: Er macht die nächste trockene Klappe nass.
    const eimer = naheBecken < 0 && h.uhr <= 0 && !h.plan.becken.some((b) => dist(agent.pos, b[0], b[1]) < BECKEN_NAH + 0.6) && w.nass(agent.pos);
    h.uhr = Math.max(0, h.uhr - dt);
    const klappe = naheBecken >= 0 ? naheBecken : eimer ? [0, 1, 2, 3].find((i) => (mob.extra & (1 << i)) === 0) ?? -1 : -1;
    if (klappe >= 0) {
      mob.extra |= 1 << klappe;
      mob.flash = 0.3;
      if (eimer) h.uhr = 3;
      if ((mob.extra & 15) === ALLE_NASS) {
        h.kalt = OFEN_KALT;
        mob.wind = mob.bump = 0;
        mob.slide = null;
        return;
      }
    }
  }
  if (mob.slide) return;
  const aus = holtAus(mob, dt);
  if (aus === 'noch') return;
  // Zu mehreren wendet er sich reihum jedem zu: So kann eine Person locken, während die anderen warten.
  const ziel = w.calm || w.nahe.length === 0 ? null : w.nahe[Math.floor(mob.t / 6) % w.nahe.length]!;
  mob.hunting = ziel !== null;
  if (aus === 'jetzt') {
    const weit = ziel !== null && dist(ziel, agent.pos[0], agent.pos[2]) > 3;
    if (weit) mob.slide = { x: Math.sin(agent.yaw), z: Math.cos(agent.yaw), left: 6, roll: true };
    mob.bump = weit ? 6 / 6.5 : 0.4;
    mob.rest = 2;
    return;
  }
  if (mob.bump > 0) return;
  mob.moving = false;
  if (!ziel) {
    if (!w.calm) return;
    wandere(mob, h, w, dt, false);
    return;
  }
  const d = dist(ziel, agent.pos[0], agent.pos[2]);
  if (mob.rest <= 0 && (d < 2.6 || (d > 3.5 && d < 7))) {
    agent.yaw = yawTo(agent.pos, ziel[0], ziel[2]);
    mob.wind = 0.8;
    return;
  }
  if (d > 2.3) mob.moving = gehe(mob, h, w, ziel[0], ziel[2], mob.def.speed, dt);
}

/** Meister Sechs: würfelt alle paar Sekunden; 1 verschnaufen, 2 rollen, 3 hüpfen, 4 Trabanten kreisen weit, 5 werfen, 6 Helfer holen. */
function stepSechs(mob: Mob, h: DungeonHirn, w: BossWelt, dt: number): void {
  const { agent } = mob;
  if (springe(mob, h, dt, 1.6, w.calm)) return;
  h.uhr -= dt;
  if (mob.slide?.roll) return;
  if (h.uhr <= 0 || augenzahl(mob.extra) === 0) {
    const alt = augenzahl(mob.extra);
    // Nie zweimal dieselbe Zahl; nach zwei anstrengenden Zahlen kommt spätestens die Eins.
    let neu = 1 + Math.floor(w.rand() * 5.999);
    if (neu === alt) neu = (neu % 6) + 1;
    h.folge = neu === 1 ? 0 : h.folge + 1;
    if (h.folge > 2) {
      neu = 1;
      h.folge = 0;
    }
    mob.extra = (mob.extra & ~7) | neu;
    mob.wind = mob.bump = 0;
    mob.rest = 0.8;
    h.uhr = neu === 1 ? 5 : SECHS_DAUER;
    if (neu === 6 && !w.calm) w.helfer(Math.min(4, 1 + w.nahe.length));
  }
  if (mob.slide) return;
  const zahl = augenzahl(mob.extra);
  const aus = holtAus(mob, dt);
  if (aus === 'noch') return;
  const ziel = w.calm ? null : nearest(agent.pos, w.nahe);
  mob.hunting = ziel !== null;
  mob.moving = false;
  if (!ziel) {
    if (w.calm && zahl !== 1) wandere(mob, h, w, dt, false);
    return;
  }
  const d = dist(ziel, agent.pos[0], agent.pos[2]);
  if (aus === 'jetzt') {
    if (zahl === 2) {
      mob.slide = { x: Math.sin(agent.yaw), z: Math.cos(agent.yaw), left: 9, roll: true };
      mob.bump = 9 / 6.5;
      mob.rest = 1.2;
    } else if (zahl === 3) {
      const l = Math.min(4, Math.max(0, d - 0.8));
      const to: Vec3 = [agent.pos[0] + Math.sin(agent.yaw) * l, agent.pos[1], agent.pos[2] + Math.cos(agent.yaw) * l];
      if (drin(h.area, to[0], to[2], mob.def.radius) && w.frei(to[0], to[2])) h.hop = { from: agent.pos, to, t: 0, dauer: 0.7 };
      mob.rest = 1.1;
    } else {
      mob.bump = zahl === 4 ? 1.3 : 0.4;
      mob.rest = zahl === 4 ? 1.6 : 1.7;
    }
    return;
  }
  if (zahl === 1) return;
  if (mob.bump <= 0 && mob.rest <= 0 && (zahl === 5 || d < (zahl === 2 ? 8 : zahl === 3 ? 6 : zahl === 4 ? 4 : 2.3))) {
    agent.yaw = yawTo(agent.pos, ziel[0], ziel[2]);
    mob.wind = 0.6;
    return;
  }
  if (d > 2 && zahl !== 5) mob.moving = gehe(mob, h, w, ziel[0], ziel[2], mob.def.speed, dt);
  else agent.yaw = yawTo(agent.pos, ziel[0], ziel[2]);
}

/** Bester Zug der Dame: in einer der acht Richtungen dorthin, wo sie jemandem am nächsten kommt; `null`, wenn alles verstellt ist. */
export function damenZug(area: DungeonRaum, von: number, ziel: number | null, frei: (x: number, z: number) => boolean, rand: () => number): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    for (let n = 1; n < 8; n += 1) {
      const [i, j] = [(von % 8) + dx * n, Math.floor(von / 8) + dz * n];
      if (i < 0 || j < 0 || i > 7 || j > 7) break;
      const [x, z] = feldMitte(area, j * 8 + i);
      if (!frei(x - 0.5, z - 0.5) || !frei(x + 0.5, z + 0.5)) break;
      const d = ziel === null ? rand() : Math.hypot(i - (ziel % 8), j - Math.floor(ziel / 8)) + n * 0.01;
      if (d < bestD) {
        bestD = d;
        best = j * 8 + i;
      }
    }
  }
  return best;
}

/** Schattendame: steht auf einem Feld, zeigt ihren Zug und gleitet dann über die ganze Linie. */
function stepDame(mob: Mob, h: DungeonHirn, w: BossWelt, dt: number): void {
  const { agent } = mob;
  const [zx, zz] = feldMitte(h.area, mob.extra & 63);
  if (h.kalt > 0) {
    // Unterwegs (`kalt` zählt hier die Restzeit des Zugs)
    h.kalt -= dt;
    const d = dist(agent.pos, zx, zz);
    const step = Math.min(d, 9 * dt);
    if (d > 1e-3) agent.pos = [agent.pos[0] + ((zx - agent.pos[0]) / d) * step, agent.pos[1], agent.pos[2] + ((zz - agent.pos[2]) / d) * step];
    mob.moving = true;
    if (d - step > 1e-3 && h.kalt > 0) return;
    h.kalt = 0;
    mob.bump = 0;
    mob.moving = false;
    mob.rest = w.calm ? 3 : mob.courage < h.max * 0.4 ? 1.1 : 1.9;
    return;
  }
  const aus = holtAus(mob, dt);
  if (aus === 'noch') return;
  if (aus === 'jetzt') {
    h.kalt = 2.5;
    if (!w.calm) mob.bump = 2.5;
    return;
  }
  mob.moving = false;
  mob.bump = 0;
  const ziel = w.calm ? null : nearest(agent.pos, w.nahe);
  mob.hunting = ziel !== null;
  if (mob.rest > 0 || (!ziel && !w.calm)) return;
  const zug = damenZug(h.area, feldAn(h.area, agent.pos[0], agent.pos[2]), ziel ? feldAn(h.area, ziel[0], ziel[2]) : null, w.frei, w.rand);
  if (zug === null) {
    mob.rest = 1;
    return;
  }
  mob.extra = (mob.extra & ~63) | zug;
  const [nx, nz] = feldMitte(h.area, zug);
  agent.yaw = yawTo(agent.pos, nx, nz);
  mob.wind = 1.2;
}

/** Ein Bild eines Dungeon-Wesens auf dem führenden Gerät. */
export function stepDungeonWesen(mob: Mob, h: DungeonHirn, w: BossWelt, dt: number): void {
  const { trick } = mob.def;
  if (trick === 'turm') stepTurm(mob, h, w, dt);
  else if (trick === 'roessel') stepRoessel(mob, h, w, dt);
  else if (trick === 'ofen') stepOfen(mob, h, w, dt);
  else if (trick === 'sechs') stepSechs(mob, h, w, dt);
  else if (trick === 'dame') stepDame(mob, h, w, dt);
  if (mob.def.boss) mob.extra = (mob.extra & 63) | ((w.calm ? 0 : Math.min(BOSS_STEINE, Math.max(1, Math.ceil((mob.courage / h.max) * BOSS_STEINE)))) << STEIN_SHIFT);
}

// ---------------------------------------------------------------------------------------------------------------- Figuren

const p = (x: number, y: number, z: number, w: number, h: number, d: number, color: string): MobPart => ({ at: [x, y, z], size: [w, h, d], color });
/** Die letzten fünf Quader jedes Bosses sind die Mutsteine über dem Kopf. */
const steine = (y: number): MobPart[] => Array.from({ length: BOSS_STEINE }, (_, i) => p((i - 2) * 0.34, y, 0, 0.2, 0.2, 0.2, '#ffcf4a'));

export const TURM_PARTS: readonly MobPart[] = [
  p(0, 0.12, 0, 0.84, 0.24, 0.84, '#efe6d2'), p(0, 0.66, 0, 0.62, 0.86, 0.62, '#f7f1e3'), p(0, 1.18, 0, 0.8, 0.2, 0.8, '#efe6d2'),
  p(-0.29, 1.38, -0.29, 0.22, 0.22, 0.22, '#f7f1e3'), p(0.29, 1.38, -0.29, 0.22, 0.22, 0.22, '#f7f1e3'), p(-0.29, 1.38, 0.29, 0.22, 0.22, 0.22, '#f7f1e3'), p(0.29, 1.38, 0.29, 0.22, 0.22, 0.22, '#f7f1e3'),
  p(0, 0.34, 0, 0.72, 0.1, 0.72, '#c9a15a'), p(-0.13, 0.84, 0.32, 0.09, 0.13, 0.03, '#2e2622'), p(0.13, 0.84, 0.32, 0.09, 0.13, 0.03, '#2e2622'), p(0, 0.66, 0.32, 0.18, 0.05, 0.03, '#2e2622'),
];
export const ROESSEL_PARTS: readonly MobPart[] = [
  p(0, 0.1, 0, 0.66, 0.2, 0.66, '#3d3550'), p(0, 0.26, 0, 0.5, 0.14, 0.5, '#c9a15a'), p(0, 0.62, -0.06, 0.34, 0.64, 0.4, '#54496e'), p(0, 1.02, 0.08, 0.32, 0.36, 0.5, '#5f5480'), p(0, 0.94, 0.42, 0.26, 0.24, 0.24, '#7a6d9c'),
  p(-0.1, 1.27, -0.04, 0.09, 0.18, 0.09, '#54496e'), p(0.1, 1.27, -0.04, 0.09, 0.18, 0.09, '#54496e'), p(0, 0.86, -0.3, 0.12, 0.7, 0.12, '#c9a15a'),
  p(-0.17, 1.08, 0.2, 0.03, 0.12, 0.1, '#fff6d8'), p(0.17, 1.08, 0.2, 0.03, 0.12, 0.1, '#fff6d8'), p(0, 0.88, 0.55, 0.14, 0.03, 0.03, '#2e2622'),
];

/** Ofenkoloss: Quader 2 bis 5 sind glühende Klappen, 6 bis 9 dieselben nass; 10 und 11 Glut im Maul. */
export const OFEN_PARTS: readonly MobPart[] = [
  p(0, 1.35, 0, 2.1, 1.9, 1.9, '#a8583c'), p(0, 2.42, 0, 1.6, 0.34, 1.4, '#8f4830'),
  p(-0.62, 0.62, 0.98, 0.5, 0.3, 0.1, '#ff9a3c'), p(0.62, 0.62, 0.98, 0.5, 0.3, 0.1, '#ff9a3c'), p(-1.08, 1.5, -0.3, 0.1, 0.5, 0.6, '#ff9a3c'), p(1.08, 1.5, -0.3, 0.1, 0.5, 0.6, '#ff9a3c'),
  p(-0.62, 0.62, 0.98, 0.5, 0.3, 0.1, '#5b7fa3'), p(0.62, 0.62, 0.98, 0.5, 0.3, 0.1, '#5b7fa3'), p(-1.08, 1.5, -0.3, 0.1, 0.5, 0.6, '#5b7fa3'), p(1.08, 1.5, -0.3, 0.1, 0.5, 0.6, '#5b7fa3'),
  p(0, 1.14, 0.97, 0.8, 0.26, 0.05, '#ff7a2a'), p(0, 1.06, 1.0, 0.5, 0.12, 0.04, '#ffd070'),
  p(0, 1.2, 0.955, 1.0, 0.52, 0.05, '#2b2020'), p(-0.4, 1.86, 0.97, 0.18, 0.26, 0.05, '#fff6d8'), p(0.4, 1.86, 0.97, 0.18, 0.26, 0.05, '#fff6d8'), p(-0.4, 1.82, 1.0, 0.09, 0.14, 0.04, '#2e2622'), p(0.4, 1.82, 1.0, 0.09, 0.14, 0.04, '#2e2622'),
  p(0.5, 2.8, -0.3, 0.36, 0.5, 0.36, '#7c3f2b'), p(-1.3, 1.1, 0.3, 0.34, 0.9, 0.4, '#8f4830'), p(1.3, 1.1, 0.3, 0.34, 0.9, 0.4, '#8f4830'), p(-1.3, 0.58, 0.42, 0.44, 0.34, 0.5, '#e9dcc0'), p(1.3, 0.58, 0.42, 0.44, 0.34, 0.5, '#e9dcc0'),
  p(-0.6, 0.2, 0.05, 0.6, 0.4, 0.9, '#6e3a29'), p(0.6, 0.2, 0.05, 0.6, 0.4, 0.9, '#6e3a29'), ...steine(3.3),
];

/** Meister Sechs: Quader 1 bis 6 sind die Augen oben, 7 bis 12 die Trabanten. */
export const SECHS_PARTS: readonly MobPart[] = [
  p(0, 1.05, 0, 1.8, 1.8, 1.8, '#f6f1e4'), ...Array.from({ length: 6 }, () => p(0, 1.965, 0, 0.32, 0.05, 0.32, '#b23a3a')), ...Array.from({ length: 6 }, () => p(0, 1, 0, 0.36, 0.36, 0.36, '#cf4b4b')),
  p(-0.36, 1.3, 0.91, 0.2, 0.28, 0.05, '#2e2622'), p(0.36, 1.3, 0.91, 0.2, 0.28, 0.05, '#2e2622'), p(0, 0.86, 0.91, 0.62, 0.1, 0.05, '#2e2622'), p(-0.3, 0.94, 0.91, 0.1, 0.1, 0.05, '#2e2622'), p(0.3, 0.94, 0.91, 0.1, 0.1, 0.05, '#2e2622'),
  p(0, 1.05, -0.91, 0.32, 0.32, 0.05, '#b23a3a'), p(0.91, 1.45, 0.4, 0.05, 0.32, 0.32, '#b23a3a'), p(0.91, 0.65, -0.4, 0.05, 0.32, 0.32, '#b23a3a'), p(-0.91, 1.05, 0, 0.05, 0.32, 0.32, '#b23a3a'), ...steine(2.6),
];

export const DAME_PARTS: readonly MobPart[] = [
  p(0, 0.1, 0, 1.3, 0.2, 1.3, '#c9a15a'), p(0, 0.55, 0, 1.12, 0.75, 1.12, '#4a3d66'), p(0, 1.2, 0, 0.82, 0.6, 0.78, '#54467a'), p(0, 1.72, 0, 0.6, 0.5, 0.52, '#5f5088'), p(0, 2.2, 0.02, 0.5, 0.5, 0.46, '#efe2cf'),
  p(0, 1.3, -0.5, 1.2, 1.7, 0.1, '#2f2743'), p(-0.62, 1.25, -0.2, 0.1, 1.5, 0.6, '#2f2743'), p(0.62, 1.25, -0.2, 0.1, 1.5, 0.6, '#2f2743'), p(-0.46, 1.55, 0.2, 0.18, 0.18, 0.56, '#5f5088'), p(0.46, 1.55, 0.2, 0.18, 0.18, 0.56, '#5f5088'),
  p(0, 2.5, 0, 0.56, 0.14, 0.52, '#ffcf4a'), p(-0.22, 2.66, 0, 0.1, 0.2, 0.1, '#ffcf4a'), p(0, 2.7, 0, 0.12, 0.28, 0.12, '#ffcf4a'), p(0.22, 2.66, 0, 0.1, 0.2, 0.1, '#ffcf4a'),
  p(-0.11, 2.24, 0.26, 0.07, 0.1, 0.03, '#2e2622'), p(0.11, 2.24, 0.26, 0.07, 0.1, 0.03, '#2e2622'), p(0, 2.08, 0.26, 0.16, 0.04, 0.03, '#a34a5c'), p(0, 1.72, 0.27, 0.16, 0.16, 0.04, '#ffcf4a'), ...steine(3.15),
];

const AUGEN: readonly (readonly (readonly [number, number])[])[] = [
  [], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
];
const weg = (o: MobPartPose): void => {
  o.sx = o.sy = o.sz = 0;
};

/** Zustand der Dungeon-Wesen im Bild, nach `mobPartPose`; `calm` = reduzierte Bewegung. */
export function bossPose(def: MobDef, index: number, mob: Pick<Mob, 't' | 'extra' | 'bump' | 'moving'>, calm: boolean, out: MobPartPose): MobPartPose {
  if (def.boss) {
    const stein = index - (def.parts.length - BOSS_STEINE);
    if (stein >= 0) {
      if (stein >= bossSteine(mob.extra)) weg(out);
      else if (!calm) out.y += Math.sin(mob.t * 2 + stein) * 0.05;
      return out;
    }
  }
  if (def.trick === 'ofen') {
    const nass = mob.extra & 15;
    if (index >= 2 && index <= 5 && (nass & (1 << (index - 2))) !== 0) weg(out);
    else if (index >= 6 && index <= 9 && (nass & (1 << (index - 6))) === 0) weg(out);
    else if ((index === 10 || index === 11) && nass === ALLE_NASS) weg(out);
    else if (index === 11 && !calm) out.sy *= 1 + Math.sin(mob.t * 9) * 0.3;
  } else if (def.trick === 'sechs') {
    if (index >= 1 && index <= 6) {
      const at = AUGEN[augenzahl(mob.extra)]?.[index - 1];
      if (at) {
        out.x += at[0] * 0.55;
        out.z += at[1] * 0.55;
      } else weg(out);
    } else if (index >= 7 && index <= 12) {
      const weit = augenzahl(mob.extra) === 4 && mob.bump > 0;
      const a = (index - 7) * (Math.PI / 3) + (calm ? 0 : mob.t * (weit ? 4 : 1.2));
      const r = weit ? 2.9 : 1.6;
      out.x = Math.cos(a) * r;
      out.z = Math.sin(a) * r;
      out.y = weit ? 0.8 : 1 + (calm ? 0 : Math.sin(mob.t * 2 + index) * 0.25);
    }
  } else if (def.trick === 'dame' && !calm && index >= 5 && index <= 7) {
    // Der Umhang weht beim Ziehen nach hinten.
    out.z -= mob.moving || mob.bump > 0 ? 0.16 : Math.sin(mob.t * 1.6 + index) * 0.03;
  }
  return out;
}
/** Quader, die von selbst leuchten. */
export const bossGlueht = (def: MobDef, index: number): boolean =>
  (def.boss !== undefined && index >= def.parts.length - BOSS_STEINE) || (def.trick === 'ofen' && ((index >= 2 && index <= 5) || index === 10 || index === 11));

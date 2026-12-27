/*
 * Das begehbare Rathaus am Markt: Mauern mit zwei offenen Türen nach Osten, ein Saal mit Holzboden und Decke, hinten die
 * Bibliothek (Regale, Lesetische, das Lernportal). Der Turm vor der Fassade steht zwischen den beiden Eingängen und reicht
 * in den Saal. Die Kenney-Teile liegen in der Welt, die Regale und der Teppich sind einfache farbige Kästen, die die Bühne
 * zeichnet. Rein, ohne three und DOM.
 */
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { platte, type Bau } from './bau';
import { CELL, type Blocker, type WeltTeil } from './spec';

const TOWN = 'fantasy-town-kit';

/** Grundstück des Rathauses (mit Vorplatz im Osten). */
export const RATHAUS_FLAECHE = { x0: -24.4, z0: -8, x1: -10, z1: 8 } as const;
/** Innenraum zwischen den Mauern. */
export const RATHAUS_SAAL = { x0: -23.9, z0: -6.7, x1: -12.9, z1: 6.7 } as const;
/** Unterkante der Saaldecke in Metern. */
export const RATHAUS_DECKE = 6;
/** Mitten der beiden Türen (z) in der Ostmauer. */
export const RATHAUS_TUEREN = [-4.8, 4.8] as const;
/** Lichte Breite der Türen: Die Bogenöffnung des Modells ist 0,6 Einheiten breit. */
const TUER_PLATTE = 3.2;
export const TUER_BREITE = 0.6 * TUER_PLATTE;
/** Standort des Lernportals an der Westwand. */
export const BIBLIOTHEK_PORTAL = { x: -22.4, z: 0 } as const;

export const imRathausSaal = (x: number, z: number): boolean => x > RATHAUS_SAAL.x0 && x < RATHAUS_SAAL.x1 && z > RATHAUS_SAAL.z0 && z < RATHAUS_SAAL.z1;

export interface Kasten {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  farbe: string;
  /** Ein einzelnes Buch: in der Brille erst aus der Nähe gezeichnet. */
  buch?: boolean;
}

/** Bis zu diesem Abstand vom Rathaus (m) stehen in der Brille die Bücher in den Regalen. */
export const BUECHER_WEITE_VR = 8;

/** Sind die Bücher von `x`, `z` aus nah genug, um sie in der Brille zu zeichnen? */
export function buecherNah(x: number, z: number): boolean {
  const f = RATHAUS_FLAECHE;
  return Math.hypot(Math.max(f.x0 - x, 0, x - f.x1), Math.max(f.z0 - z, 0, z - f.z1)) < BUECHER_WEITE_VR;
}

interface Regal {
  /** Mitte der Rückwand, an der Mauer. */
  x: number;
  z: number;
  /** Richtung, in die die Bücher schauen. */
  nach: 'o' | 's' | 'n';
  breite: number;
}

/** Regale an den Wänden: links und rechts vom Portal und entlang der Nord- und Südmauer. */
export const REGALE: readonly Regal[] = [
  { x: RATHAUS_SAAL.x0, z: -4.6, nach: 'o', breite: 3.8 },
  { x: RATHAUS_SAAL.x0, z: 4.6, nach: 'o', breite: 3.8 },
  { x: -21.6, z: RATHAUS_SAAL.z0, nach: 's', breite: 3.6 },
  { x: -17.6, z: RATHAUS_SAAL.z0, nach: 's', breite: 3.6 },
  { x: -21.6, z: RATHAUS_SAAL.z1, nach: 'n', breite: 3.6 },
  { x: -17.6, z: RATHAUS_SAAL.z1, nach: 'n', breite: 3.6 },
];
const REGAL_TIEFE = 0.55;
const REGAL_HOEHE = 3.1;

/** Lesetische im Saal. */
const TISCHE: readonly (readonly [number, number])[] = [
  [-18.8, -3.4],
  [-18.8, 3.4],
];

/** Grundriss eines Regals. */
function regalFlaeche(r: Regal): { x0: number; z0: number; x1: number; z1: number } {
  if (r.nach === 'o') return { x0: r.x, z0: r.z - r.breite / 2, x1: r.x + REGAL_TIEFE, z1: r.z + r.breite / 2 };
  const z0 = r.nach === 's' ? r.z : r.z - REGAL_TIEFE;
  return { x0: r.x - r.breite / 2, z0, x1: r.x + r.breite / 2, z1: z0 + REGAL_TIEFE };
}

const HOLZ = '#7a4a2a';
const HOLZ_DUNKEL = '#553219';
const BUCHFARBEN = ['#b8423a', '#2f6f9f', '#3f8a52', '#d2a23a', '#7b4f9b', '#c76a2c', '#2f8a86', '#e3d3ac'] as const;

/** Regale mit Büchern und der Teppich, als Kästen (immer gleich). */
export function rathausMoebel(): Kasten[] {
  const out: Kasten[] = [];
  let n = 7;
  const zufall = () => (n = (n * 48271) % 2147483647) / 2147483647;
  for (const r of REGALE) {
    // Lokale Maße: u entlang der Wand, t von der Wand weg.
    const kasten = (u: number, y: number, t: number, su: number, sy: number, st: number, farbe: string, buch = false) => {
      const rest = { farbe, ...(buch ? { buch } : {}) };
      if (r.nach === 'o') out.push({ x: r.x + t, y, z: r.z + u, sx: st, sy, sz: su, ...rest });
      else out.push({ x: r.x + u, y, z: r.z + (r.nach === 's' ? t : -t), sx: su, sy, sz: st, ...rest });
    };
    kasten(0, REGAL_HOEHE / 2, 0.04, r.breite, REGAL_HOEHE, 0.08, HOLZ_DUNKEL);
    for (const s of [-1, 1]) kasten(s * (r.breite / 2 - 0.05), REGAL_HOEHE / 2, REGAL_TIEFE / 2, 0.1, REGAL_HOEHE, REGAL_TIEFE, HOLZ);
    for (let fach = 0; fach <= 4; fach += 1) {
      const y = 0.12 + fach * 0.74;
      kasten(0, y, REGAL_TIEFE / 2, r.breite, 0.08, REGAL_TIEFE, HOLZ);
      if (fach === 4) break;
      let u = -r.breite / 2 + 0.14;
      for (;;) {
        const dick = 0.09 + zufall() * 0.11;
        if (u + dick > r.breite / 2 - 0.14) break;
        const hoch = 0.4 + zufall() * 0.22;
        const farbe = BUCHFARBEN[Math.floor(zufall() * BUCHFARBEN.length)]!;
        // Ab und zu eine Lücke.
        if (zufall() > 0.08) kasten(u + dick / 2, y + 0.04 + hoch / 2, 0.3, dick - 0.012, hoch, 0.34, farbe, true);
        u += dick;
      }
    }
  }
  // Dielenboden unter den Brettern: Durch deren Fugen sähe man sonst Wiese und Straße. Er reicht durch die Türen.
  const s = RATHAUS_SAAL;
  out.push({ x: (s.x0 + s.x1) / 2, y: 0.035, z: 0, sx: s.x1 - s.x0, sy: 0.03, sz: s.z1 - s.z0, farbe: HOLZ });
  for (const z of RATHAUS_TUEREN) out.push({ x: s.x1 + 0.25, y: 0.035, z, sx: 0.55, sy: 0.03, sz: TUER_BREITE, farbe: HOLZ });
  // Roter Läufer vom Saal zum Portal und Teppiche unter den Lesetischen.
  out.push({ x: -19.4, y: 0.095, z: 0, sx: 5.6, sy: 0.02, sz: 2.2, farbe: '#9c3b34' });
  for (const [x, z] of TISCHE) out.push({ x, y: 0.095, z, sx: 2.8, sy: 0.02, sz: 2.8, farbe: '#3d5a80' });
  return out;
}

/** Marktstand des Markts, der genau vor einer der Rathaustüren steht. */
const vorDerTuer = (from: string, x: number, z: number): boolean => from.startsWith('markt') && Math.abs(x + 9) < 0.1 && RATHAUS_TUEREN.some((t) => Math.abs(z - t) < 0.1);

/**
 * Räumt die zwei Marktstände vor den Türen aus der gespielten Welt. Erst hier und nicht im Bauplan, damit ihre Kennungen
 * bleiben: Ein auf der gemeinsamen Baustelle umgesetzter Stand steht woanders und bleibt stehen.
 */
export function freieRathausTueren<W extends { teile: readonly WeltTeil[]; blocker: readonly Blocker[] }>(w: W): W {
  return {
    ...w,
    teile: w.teile.filter((t) => !vorDerTuer(t.from, t.pos[0]!, t.pos[2]!)),
    blocker: w.blocker.filter((b) => !vorDerTuer(b.from, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)),
  };
}

/** Die Saaldecke als fester Körper, damit niemand beim Klettern durch sie in den Dachraum gerät. */
export function rathausDeckeCollider(): WorldStaticColliderSpec {
  const s = RATHAUS_SAAL;
  return { kind: 'cuboid', id: 'rathaus-decke', position: [(s.x0 + s.x1) / 2, RATHAUS_DECKE + 0.15, 0], half: [(s.x1 - s.x0) / 2, 0.15, (s.z1 - s.z0) / 2] };
}

/** Räumt Straßenschmuck aus dem Saal (er lag früher unsichtbar im massiven Rathaus). */
export function raeumeRathausSaal(b: Bau): void {
  const drin = (x: number, z: number) => imRathausSaal(x, z);
  for (let i = b.teile.length - 1; i >= 0; i -= 1) {
    const t = b.teile[i]!;
    if (t.from === 'schmuck' && drin(t.pos[0]!, t.pos[2]!)) b.teile.splice(i, 1);
  }
  for (let i = b.blocker.length - 1; i >= 0; i -= 1) {
    const k = b.blocker[i]!;
    if (k.from === 'schmuck' && drin((k.x0 + k.x1) / 2, (k.z0 + k.z1) / 2)) b.blocker.splice(i, 1);
  }
}

/** Baut Mauern, Boden, Decke, Türen und die Möbel aus Kenney-Teilen. */
export function baueRathausSaal(b: Bau, wandHoehe: number, aussenX: number): void {
  const s = RATHAUS_SAAL;
  const west = RATHAUS_FLAECHE.x0;
  const nord = s.z0 - 0.5;
  const sued = s.z1 + 0.5;
  const mauer = (x0: number, z0: number, x1: number, z1: number) => b.put(TOWN, 'wall-block', [(x0 + x1) / 2, 0, (z0 + z1) / 2], 0, [x1 - x0, wandHoehe, z1 - z0], true);
  mauer(west, nord, s.x0, sued);
  mauer(s.x0, nord, aussenX, s.z0);
  mauer(s.x0, s.z1, aussenX, sued);
  // Ostmauer mit zwei Türöffnungen; darüber je ein Sturz ohne Kollision.
  const [t1, t2] = RATHAUS_TUEREN;
  const h = TUER_BREITE / 2;
  mauer(s.x1, s.z0, aussenX, t1 - h);
  mauer(s.x1, t1 + h, aussenX, t2 - h);
  mauer(s.x1, t2 + h, aussenX, s.z1);
  for (const m of RATHAUS_TUEREN) {
    b.put(TOWN, 'wall-block', [(s.x1 + aussenX) / 2, 2.6, m], 0, [aussenX - s.x1, wandHoehe - 2.6, TUER_BREITE]);
    platte(b, 'wall-doorway-round', 'o', aussenX, m, TUER_PLATTE, 0, 3);
  }
  const mx = (s.x0 + s.x1) / 2;
  const bx = s.x1 - s.x0;
  const bz = s.z1 - s.z0;
  b.put(TOWN, 'planks', [mx, 0, 0], 0, [bx, 1.3, bz]);
  b.put(TOWN, 'planks', [mx, RATHAUS_DECKE, 0], 0, [bx, 5, bz]);

  for (const r of REGALE) {
    const f = regalFlaeche(r);
    b.block(f.x0, f.z0, f.x1, f.z1);
  }
  for (const [x, z] of TISCHE) {
    b.put(TOWN, 'pillar-wood', [x, 0, z], 0, [1.6, 0.72, 1.6]);
    b.put(TOWN, 'planks', [x, 0.72, z], 0, [1.5, 1.4, 1.5], true);
    for (const dx of [-1.25, 1.25]) b.put(TOWN, 'stall-stool', [x + dx, 0, z], 0, 1.6);
  }
  for (const [x, z] of [[-16.9, -5.9], [-16.9, 5.9]] as const) b.put(TOWN, 'lantern', [x, 0, z], 0, CELL * 0.8);
}

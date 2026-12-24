import type { MapIconId } from '@brett-und-blatt/hud/light';
import { bauSperren } from './bausperren';
import { GOLFPARK } from './golf/sperre';
import type { Kollision } from './kollision';
import { ORTE } from './orte';
import { LANDSCHAFTSZIELE } from './reiseziele';
import type { Schild } from './schilder';
import { STADT_R, type Blocker, type WeltTeil } from './spec';
import { STADTTEILE } from './stadtteile';

/*
 * Wegweiser der Stadt (Etappe 1 des Wegweiser-Plans): Pfosten mit zugespitzten Brettern, die in Richtung Ziel zeigen.
 * Namen, Lage und Richtung kommen aus den Weltdaten, damit verschobene Ziele von selbst stimmen. Jeder Pfosten sucht sich
 * in der gespielten Welt (samt gebauten Teilen) einen freien Platz nahe seinem Wunschort; gibt es keinen, fällt er weg.
 * Gebautes wird nie verschoben. Rein, ohne three und DOM.
 */

export interface WegZiel {
  id: string;
  name: string;
  x: number;
  z: number;
  zeichen: MapIconId;
  farbe: string;
}

const mitte = (a: number, b: number) => (a + b) / 2;
const VIERTEL_ZEICHEN: Record<string, MapIconId> = { markt: 'haus', brettgasse: 'tisch', abenteuer: 'portal', gelehrte: 'stern', kirche: 'flagge' };
const ORT_ZIELE: Record<string, MapIconId> = { 'ort-rathaus': 'haus', 'ort-laden': 'herz', 'portal-bibliothek': 'ort' };
const LAND_ZEICHEN: Record<string, MapIconId> = { 'echaz-auen': 'tropfen', buchenwald: 'baum', sonnensteine: 'berg', streuobstwiese: 'baum', achalm: 'berg', savanne: 'tier' };

/** Alle Ziele, auf die ein Wegweiser zeigen kann. */
export function wegZiele(): WegZiel[] {
  const viertel = STADTTEILE.map((s) => ({
    id: s.id,
    name: s.name,
    x: s.id === 'markt' ? 0 : mitte(s.x0, s.x1),
    z: s.id === 'markt' ? 0 : mitte(s.z0, s.z1),
    zeichen: VIERTEL_ZEICHEN[s.id]!,
    farbe: s.farbe,
  }));
  const orte = ORTE.filter((o) => o.id in ORT_ZIELE).map((o) => ({ id: o.id, name: o.name, x: o.x, z: o.z, zeichen: ORT_ZIELE[o.id]!, farbe: '#d9a441' }));
  const land = LANDSCHAFTSZIELE.map((l) => ({ id: l.id, name: l.name, x: l.plaetze[0]![0], z: l.plaetze[0]![1], zeichen: LAND_ZEICHEN[l.id] ?? 'flagge', farbe: l.farbe }));
  const golf = { id: 'minigolf-park', name: 'Minigolf-Park', x: mitte(GOLFPARK.x0, GOLFPARK.x1), z: mitte(GOLFPARK.z0, GOLFPARK.z1), zeichen: 'flagge' as const, farbe: '#46a34a' };
  return [...viertel, ...orte, ...land, golf];
}

export interface Pfosten {
  id: string;
  /** Wunschort; gesucht wird höchstens `SUCHE` Meter darum. */
  x: number;
  z: number;
  /** Höchstens fünf, das erste Brett hängt oben. */
  ziele: readonly string[];
}

export const PFOSTEN: readonly Pfosten[] = [
  { id: 'markt', x: 2, z: -9.2, ziele: ['brettgasse', 'kirche', 'abenteuer', 'gelehrte', 'ort-rathaus'] },
  { id: 'nord', x: 2.8, z: -34, ziele: ['brettgasse', 'kirche', 'markt', 'minigolf-park', 'buchenwald'] },
  { id: 'sued', x: -2.8, z: 30, ziele: ['abenteuer', 'gelehrte', 'markt', 'portal-bibliothek', 'echaz-auen'] },
  { id: 'ost', x: 30, z: 2.8, ziele: ['abenteuer', 'kirche', 'markt', 'ort-laden', 'streuobstwiese'] },
  { id: 'west', x: -30, z: -2.8, ziele: ['brettgasse', 'gelehrte', 'markt', 'sonnensteine'] },
  { id: 'nordtor', x: 4.8, z: -65, ziele: ['markt', 'minigolf-park', 'buchenwald', 'achalm'] },
  { id: 'suedtor', x: -4.8, z: 65, ziele: ['markt', 'echaz-auen', 'sonnensteine', 'savanne'] },
  { id: 'gartentor', x: 65, z: 4.8, ziele: ['markt', 'streuobstwiese', 'achalm'] },
];

export const SUCHE = 6;
/** Die drei Stadttore: Von drinnen nach draußen zeigt ein Brett zum passenden Tor, nicht durch die Mauer. */
const TORE: readonly (readonly [number, number])[] = [[0, -STADT_R], [0, STADT_R], [STADT_R, 0]];
const drinnen = (x: number, z: number) => Math.abs(x) < STADT_R && Math.abs(z) < STADT_R;

/** Punkt, auf den ein Brett an `(x, z)` zeigt. */
export function zeigtAuf(x: number, z: number, ziel: { x: number; z: number }): readonly [number, number] {
  if (!drinnen(x, z) || drinnen(ziel.x, ziel.z)) return [ziel.x, ziel.z];
  return TORE.reduce((a, b) => (Math.hypot(a[0] - x, a[1] - z) + Math.hypot(a[0] - ziel.x, a[1] - ziel.z) <= Math.hypot(b[0] - x, b[1] - z) + Math.hypot(b[0] - ziel.x, b[1] - ziel.z) ? a : b));
}

/** Laternen und Bäume ragen in die Bretter: Sie brauchen mehr Abstand als der Pfosten selbst. */
const HOHES = /lantern|tree|banner|stall-(red|green)|pillar/;

export interface PfostenWelt {
  teile: readonly WeltTeil[];
  kollision: Kollision;
}

export function freierStand(welt: PfostenWelt, p: { x: number; z: number }, ziele: readonly { x: number; z: number }[] = [], hoeheAn: (x: number, z: number) => number = () => 0): readonly [number, number] | null {
  const sperren = bauSperren();
  const nah = welt.teile.filter((t) => Math.abs(t.pos[0] - p.x) < SUCHE + 4 && Math.abs(t.pos[2] - p.z) < SUCHE + 4);
  // Auch die Bretter dürfen in keiner Wand, keinem Dach und keiner Krone stecken.
  const armeFrei = (x: number, z: number) =>
    ziele.every((ziel) => {
      const [ax, az] = zeigtAuf(x, z, ziel);
      const l = Math.hypot(ax - x, az - z) || 1;
      return [1, 2, BRETT.ansatz + BRETT.lang].every((d) => !welt.kollision.blockedAt(x + ((ax - x) / l) * d, z + ((az - z) / l) * d, 0.1, hoeheAn(x, z) + BRETT.unten));
    });
  const frei = (x: number, z: number) =>
    !welt.kollision.blocked(x, z, 1) &&
    !sperren.some((s) => x > s.x0 - 1 && x < s.x1 + 1 && z > s.z0 - 1 && z < s.z1 + 1) &&
    !nah.some((t) => (t.from === 'bau' && Math.hypot(t.pos[0] - x, t.pos[2] - z) < 2.8) || (HOHES.test(t.model) && Math.hypot(t.pos[0] - x, t.pos[2] - z) < 2.8)) &&
    armeFrei(x, z);
  for (let r = 0; r <= SUCHE; r += 0.5) {
    const n = r === 0 ? 1 : 16;
    for (let i = 0; i < n; i += 1) {
      const w = (i / n) * Math.PI * 2;
      const x = Math.round((p.x + Math.cos(w) * r) * 100) / 100;
      const z = Math.round((p.z + Math.sin(w) * r) * 100) / 100;
      if (frei(x, z)) return [x, z];
    }
  }
  return null;
}

export const BRETT = { lang: 2.8, hoch: 0.6, abstand: 0.66, unten: 2.5, ansatz: 0.14 } as const;
const PFOSTEN_HALB = 0.14;

/** Bretter und Pfosten als Schilder für die Bühne, dazu die Blocker der Pfosten. */
export function baueWegweiser(welt: PfostenWelt, hoeheAn: (x: number, z: number) => number): { schilder: Schild[]; blocker: Blocker[] } {
  const ziele = new Map(wegZiele().map((z) => [z.id, z]));
  const schilder: Schild[] = [];
  const blocker: Blocker[] = [];
  for (const p of PFOSTEN) {
    const stand = freierStand(welt, p, p.ziele.flatMap((id) => ziele.get(id) ?? []), hoeheAn);
    if (!stand) continue;
    const [x, z] = stand;
    const boden = [x, z] as const;
    const oben = BRETT.unten + (p.ziele.length - 1) * BRETT.abstand;
    const hoehe = oben + 0.5;
    for (const [i, [dx, dz]] of ([[0, 1], [0, -1], [1, 0], [-1, 0]] as const).entries()) {
      schilder.push({ id: `pfosten-${p.id}-${i}`, text: '', x: x + dx * PFOSTEN_HALB, y: hoehe / 2, z: z + dz * PFOSTEN_HALB, drehung: dx === 0 ? (dz > 0 ? 0 : 180) : dx > 0 ? 90 : 270, breite: PFOSTEN_HALB * 2, hoehe, stil: 'pfosten', boden, einseitig: true });
    }
    p.ziele.forEach((id, i) => {
      const ziel = ziele.get(id);
      if (!ziel) return;
      const [ax, az] = zeigtAuf(x, z, ziel);
      const l = Math.hypot(ax - x, az - z) || 1;
      const rx = (ax - x) / l;
      const rz = (az - z) / l;
      const mx = BRETT.ansatz + BRETT.lang / 2;
      schilder.push({
        id: `wegweiser-${p.id}-${ziel.id}`,
        text: ziel.name,
        x: x + rx * mx,
        y: oben - i * BRETT.abstand,
        z: z + rz * mx,
        // Vorderseite quer zur Richtung: von vorn zeigt die Spitze nach links, von hinten nach rechts.
        drehung: (Math.atan2(rz, -rx) * 180) / Math.PI,
        breite: BRETT.lang,
        hoehe: BRETT.hoch,
        stil: ziel.farbe,
        pfeil: ziel.zeichen,
        boden,
      });
    });
    const y = hoeheAn(x, z);
    blocker.push({ x0: x - 0.2, z0: z - 0.2, x1: x + 0.2, z1: z + 0.2, from: 'wegweiser', y0: y - 0.5, y1: y + hoehe });
  }
  return { schilder, blocker };
}

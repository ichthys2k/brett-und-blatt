/*
 * Die Wassermühle an der Echaz (#2452, Etappe 2): Fachwerkhaus mit Wasserrad, Pegel und Schieber auf dem Nordufer östlich
 * des Entenstegs. Wie der Gasthof und die Orte der Auen steht sie nicht in `Welt.teile` und wird nirgends gespeichert. Was
 * Spielende bauen, setzen oder formen, hat Vorrang: Berührt das den Platz, gilt der nächste freie, sonst fehlt die Mühle
 * ganz. Die Welt kennt keine Geschichte und kein Quest-Paket; die Web-App sagt, was an den fünf Stellen geschieht und ob
 * sich das Rad dreht. Rein, ohne three und DOM.
 */
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { belegt } from './auen';
import { Bau } from './bau';
import { standHoehe } from './bruecke';
import { fachwerkhaus } from './haus';
import { Kollision } from './kollision';
import { WASSER_Y } from './relief';
import type { Blocker } from './spec';
import type { Welt } from './welt';

export type MuehleStation = 'biber' | 'rad' | 'pegel' | 'schieber' | 'gans';

/** Reihenfolge wie im Gespräch; `gans` steht erst nach dem Finale da. */
export const MUEHLE_STATIONEN: readonly MuehleStation[] = ['biber', 'rad', 'pegel', 'schieber', 'gans'];

export const MUEHLE_NAMEN: Readonly<Record<MuehleStation, string>> = { biber: 'Baumeister Biber', rad: 'Mühlrad', pegel: 'Pegel', schieber: 'Schieber', gans: 'Bäckerin Gans' };

/** Ankunfts-Kennung der Bühne (`arrival`): Die Figur erscheint vor der Mühle. */
export const MUEHLE_ANKUNFT = 'muehle';

/** Mitten (x) entlang der Echaz in Wunschreihenfolge. */
export const MUEHLE_PLAETZE: readonly number[] = [118, 134, -175];

export const MUEHLE_REICHWEITE = 2.2;

/** Halbmesser des Rads in Metern (Modell `watermill` mit Skala `RAD_SKALA`). */
export const RAD_SKALA = 2;
export const RAD_R = 0.8995 * RAD_SKALA;

export interface Stelle {
  x: number;
  y: number;
  z: number;
}

export interface Muehle {
  /** Mitte des Hauses. */
  x: number;
  y: number;
  z: number;
  /** Uferlinie (z) an der Hausmitte: Südlich davon steht Wasser. */
  ufer: number;
  teile: (KenneyPlacement & { id: string; from: string })[];
  blocker: Blocker[];
  colliders: WorldStaticColliderSpec[];
  kollision: Kollision;
  /** Nabe des Rads; die Achse zeigt nach Norden ins Haus. */
  rad: Stelle;
  /** Pfosten des Pegels und Mitte des Schiebers. */
  pegelPfosten: Stelle;
  schieberTor: Stelle;
  /** Wo man steht, um etwas zu tun (bei `biber` und `gans` steht dort die Figur). */
  stationen: Readonly<Record<MuehleStation, Stelle>>;
  /** Hier kommt man an, mit Blick nach Osten auf die Mühle. */
  ankunft: readonly [number, number];
  /** Fläche der Mühle; die Zierde der Auen weicht ihr in der Bühne. */
  flaeche: { x0: number; z0: number; x1: number; z1: number };
}

/** Erstes z südlich der Stadt, an dem der Boden unter Wasser liegt. */
export function uferZ(welt: Pick<Welt, 'relief'>, x: number): number | null {
  for (let z = 240; z < 320; z += 0.25) if (welt.relief.y(x, z) < WASSER_Y) return z;
  return null;
}

function platz(welt: Welt, cx: number): { u: number; flaeche: Muehle['flaeche'] } | null {
  const u = uferZ(welt, cx);
  if (u === null) return null;
  const flaeche = { x0: cx - 10, z0: u - 9, x1: cx + 7, z1: u + 1 };
  const { relief } = welt;
  if (relief.bearbeitet?.(flaeche.x0 - 1, flaeche.z0 - 1, flaeche.x1 + 1, flaeche.z1 + 1)) return null;
  const gebaut = belegt(welt, flaeche);
  const hoehe = relief.y(cx, u - 3.6);
  for (let x = flaeche.x0; x <= flaeche.x1 + 0.01; x += 0.6) {
    for (let z = flaeche.z0; z <= flaeche.z1 + 0.01; z += 0.6) {
      if (gebaut.blocked(x, z, 0.35) || relief.boden?.(x, z)) return null;
      // Das Land um das Haus ist flach genug; das Ufer darf abfallen.
      if (z <= u - 2.5 && x >= cx - 7 && x <= cx + 5 && Math.abs(relief.y(x, z) - hoehe) > 0.8) return null;
    }
  }
  return { u, flaeche };
}

/** Die Mühle auf dem ersten freien Platz; `null`, wenn alle verbaut sind. */
export function muehle(welt: Welt): Muehle | null {
  let gefunden: { cx: number; u: number; flaeche: Muehle['flaeche'] } | null = null;
  for (const cx of MUEHLE_PLAETZE) {
    const p = platz(welt, cx);
    if (p) {
      gefunden = { cx, ...p };
      break;
    }
  }
  if (!gefunden) return null;
  const { cx, u, flaeche } = gefunden;
  const cz = u - 3.6;
  const boden = (x: number, z: number) => standHoehe(welt.relief, x, z);
  const y = boden(cx, cz);

  const teile: Muehle['teile'] = [];
  const bau = new Bau();
  fachwerkhaus(bau, { cx, cz, w: 5, d: 4, front: 'w', etagen: 1, dachH: 2.4 });
  for (const t of bau.teile) teile.push({ id: `muehle-${teile.length}`, kit: t.kit, model: t.model, pos: [t.pos[0], t.pos[1] + y - 0.05, t.pos[2]], rotY: t.rotY ?? 0, scale: t.scale ?? 1, from: 'muehle' });

  const rad = { x: cx + 0.4, y: WASSER_Y + RAD_R - 0.15, z: u - 0.7 };
  const pegelPfosten = { x: cx - 6, y: boden(cx - 6, u - 0.3), z: u - 0.3 };
  const schieberTor = { x: cx + 4.8, y: boden(cx + 4.8, u - 0.1), z: u - 0.1 };

  const blocker: Blocker[] = [];
  const colliders: WorldStaticColliderSpec[] = [];
  const fest = (x: number, z: number, hx: number, hz: number, unten: number, oben: number) => {
    blocker.push({ x0: x - hx, z0: z - hz, x1: x + hx, z1: z + hz, from: 'muehle', y0: unten, y1: oben });
    colliders.push({ kind: 'cuboid', id: `muehle-${colliders.length}`, position: [x, (unten + oben) / 2, z], half: [hx, (oben - unten) / 2, hz] });
  };
  fest(cx, cz, 2.6, 2.1, y - 0.4, y + 4);
  fest(rad.x, rad.z, RAD_R, 0.85, WASSER_Y - 0.5, rad.y + RAD_R);
  fest(pegelPfosten.x, pegelPfosten.z, 0.15, 0.15, pegelPfosten.y - 0.5, pegelPfosten.y + 2);
  for (const s of [-1, 1]) fest(schieberTor.x + s * 1.3, schieberTor.z, 0.15, 0.15, schieberTor.y - 0.5, schieberTor.y + 1.8);

  const stelle = (x: number, z: number): Stelle => ({ x, y: boden(x, z), z });
  return {
    x: cx,
    y,
    z: cz,
    ufer: u,
    teile,
    blocker,
    colliders,
    kollision: new Kollision(blocker),
    rad,
    pegelPfosten,
    schieberTor,
    stationen: {
      biber: stelle(cx - 4.4, u - 4.4),
      rad: stelle(cx - 2.6, u - 1.1),
      pegel: stelle(cx - 6, u - 1.5),
      schieber: stelle(cx + 4.8, u - 1.4),
      gans: stelle(cx - 4.2, u - 7.4),
    },
    ankunft: [cx - 9, u - 4.4],
    flaeche,
  };
}

/** Die Stelle in Reichweite von `(x, z)`, ohne die abwesende Bäckerin. */
export function muehleStationAn(m: Muehle | null, x: number, z: number, gans: boolean): MuehleStation | null {
  if (!m) return null;
  let best: MuehleStation | null = null;
  let d = MUEHLE_REICHWEITE;
  for (const id of MUEHLE_STATIONEN) {
    if (id === 'gans' && !gans) continue;
    const e = Math.hypot(m.stationen[id].x - x, m.stationen[id].z - z);
    if (e <= d) [best, d] = [id, e];
  }
  return best;
}

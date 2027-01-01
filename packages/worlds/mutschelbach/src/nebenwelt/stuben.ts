/*
 * Stuben hinter den Haustüren der Brettgasse (#2577, Testschalter `stadt=neu`): Jede ist eine eigene kleine Szene wie die
 * Nebenwelten, etwas geräumiger als das Haus von außen. Gezeichnet wird sie nur, solange man darin ist. Rein.
 */
import { inDieWelt, NEUE_HAEUSER, stehendeHaeuser, type NeuesHaus } from '../fachwerk/brettgasse';
import { FELD, farbe, Netz } from '../fachwerk/bauen';
import { zufall } from '../fachwerk/rezept';
import type { Blocker } from '../spec';
import type { Welt } from '../welt';
import type { Nebenwelt } from './typen';

/** Östlich aller Nebenwelten, noch innerhalb dessen, was die Stadt an Posen annimmt. */
const MITTE_X = 3685;
const ERSTE_Z = 300;
const ABSTAND = 20;
export const HAUSSTUBE_DECKE = 3.2;
/** So nah muss man vor der Haustür stehen (Meter). */
export const TUER_REICHWEITE = 1.5;

export interface Haustuer {
  /** Stelle vor der Tür. */
  x: number;
  z: number;
  stube: number;
}

/** Die Stelle vor der Haustür: mittleres Gefach der Schauseite, wie in `bauHaus`. */
export function haustuer(haus: NeuesHaus): Haustuer {
  const { w, d, vorne } = haus.rezept;
  const k = vorne[0]?.length ?? (w > 7.5 ? 5 : 3);
  const [x, z] = inDieWelt(haus, (Math.floor(k / 2) + 0.5) * (w / k) - w / 2, d / 2 + 0.45);
  return { x, z, stube: NEUE_HAEUSER.indexOf(haus) };
}

/** Etwas geräumiger als das Haus; breite Häuser werden gedeckelt, damit jede Stube bis x = 3700 passt. */
/** Die Türen der stehenden Häuser. Wo eine Zeile an ein Nachbarhaus stößt, ist kein Platz und damit keine Tür. */
export function haustueren(welt: Pick<Welt, 'teile' | 'zeilenHaeuser' | 'kollision'>): Haustuer[] {
  return stehendeHaeuser(welt.teile, welt.zeilenHaeuser)
    .map(haustuer)
    .filter((t) => !welt.kollision.blocked(t.x, t.z, 0.3));
}

const masse = (haus: NeuesHaus) => ({ w: Math.min(haus.rezept.w + 1.4, 11), d: Math.min(haus.rezept.d + 1.4, 11) });

interface Moebel {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

/** Feste Möbel, relativ zur Raummitte; die Tür ist in der Südwand (+z), der Weg davor bleibt frei. */
function moebel(w: number, d: number) {
  return {
    kamin: { x: 0, z: -d / 2 + 0.35, w: 1.8, d: 0.7, h: HAUSSTUBE_DECKE },
    tisch: { x: -w / 4, z: -0.2, w: 1.5, d: 0.8, h: 0.8 },
    regal: { x: w / 2 - 0.25, z: -d / 4, w: 0.5, d: 1.8, h: 1.9 },
    fass: { x: w / 2 - 0.55, z: d / 4, w: 0.8, d: 0.8, h: 0.95 },
  } satisfies Record<string, Moebel>;
}

let cache: readonly Nebenwelt[] | null = null;

export function stuben(): readonly Nebenwelt[] {
  cache ??= NEUE_HAEUSER.map((haus, i) => {
    const { w, d } = masse(haus);
    const mz = ERSTE_Z + i * ABSTAND;
    const blocker: Blocker[] = [];
    const block = (x: number, z: number, bw: number, bd: number, h: number) =>
      blocker.push({ x0: MITTE_X + x - bw / 2, z0: mz + z - bd / 2, x1: MITTE_X + x + bw / 2, z1: mz + z + bd / 2, y0: 0, y1: h, from: 'stube' });
    for (const s of [-1, 1]) {
      block(s * (w / 2 + 0.25), 0, 0.5, d + 1, HAUSSTUBE_DECKE);
      block(0, s * (d / 2 + 0.25), w + 1, 0.5, HAUSSTUBE_DECKE);
    }
    for (const m of Object.values(moebel(w, d))) block(m.x, m.z, m.w, m.d, m.h);
    const tuer = haustuer(haus);
    return {
      id: 'stube',
      name: 'Stube',
      mitte: [MITTE_X, mz],
      halb: Math.max(w, d) / 2,
      ankunft: [MITTE_X, mz + d / 2 - 1.1, 0],
      ausgang: [MITTE_X, mz + d / 2 - 0.3],
      // Die Kamera schaut an der Hauswand entlang, nicht ins Haus.
      zurueck: [tuer.x, tuer.z, haus.drehung + Math.PI / 2],
      stube: i,
      decke: HAUSSTUBE_DECKE,
      landschaft: { id: 'stube', name: 'Stube', gebiet: { x0: MITTE_X - 20, z0: mz - 20, x1: MITTE_X + 20, z1: mz + 20 }, rand: 0, farbe: [46, 32, 22], hemi: 1.1, sonne: 0.3, sicht: 1 },
      boden: '#2a1d12',
      teile: [],
      blocker,
      wirkungen: [],
      wesen: [],
      schilder: [],
      orte: [],
      wasser: [],
      kristalle: [],
      glimmen: [],
      zapfen: [],
      tropfen: [],
      fledermaeuse: [],
      kaefer: [],
      libellen: [],
      lichter: [{ x: MITTE_X, y: 1.6, z: mz - d / 2 + 1.3, farbe: '#ffb060', weite: 14, stark: 14 }],
    } satisfies Nebenwelt;
  });
  return cache;
}

/** Wände, Boden, Balken und Möbel einer Stube als ein Netz (Atlas der Häuser). */
export function stubenNetz(i: number): Netz {
  const haus = NEUE_HAEUSER[i]!;
  const { w, d } = masse(haus);
  const [mx, mz] = stuben()[i]!.mitte;
  const n = new Netz();
  const r = zufall(haus.rezept.seed * 13 + 5);
  const x0 = mx - w / 2, x1 = mx + w / 2, z0 = mz - d / 2, z1 = mz + d / 2, H = HAUSSTUBE_DECKE;
  const weiss = farbe('#ffffff'), holz = farbe(haus.rezept.holz), diele = farbe('#c49a6c'), putz = farbe('#efe3c8'), stein = farbe('#cfc6b4');
  const M = moebel(w, d);

  // Dielen in Streifen, jede etwas anders getönt.
  const bahnen = Math.round(w / 0.5);
  for (let b = 0; b < bahnen; b++) {
    const a = x0 + (b * w) / bahnen, e = x0 + ((b + 1) * w) / bahnen;
    n.quad([a, 0.02, z1], [e, 0.02, z1], [e, 0.02, z0], [a, 0.02, z0], FELD.holz, farbe('#c49a6c', 0.8 + r() * 0.4));
  }
  // Wände, von innen gesehen gegen den Uhrzeigersinn: Nord, Süd, West, Ost.
  const waende = [
    { o: [x0, z0], u: [1, 0], len: w },
    { o: [x1, z1], u: [-1, 0], len: w },
    { o: [x0, z1], u: [0, -1], len: d },
    { o: [x1, z0], u: [0, 1], len: d },
  ] as const;
  waende.forEach((s, wand) => {
    const innen = [-s.u[1], s.u[0]] as const;
    const p = (a: number, y: number, t = 0) => [s.o[0] + s.u[0] * a + innen[0] * t, y, s.o[1] + s.u[1] * a + innen[1] * t] as const;
    const flaeche = (a0: number, b0: number, a1: number, b1: number, feld: number, col: typeof weiss, t = 0) =>
      n.quad(p(a0, b0, t), p(a1, b0, t), p(a1, b1, t), p(a0, b1, t), feld, col);
    const balken = (a: number, y: number, aw: number, h: number) => {
      const c = p(a, y + h / 2, 0.05);
      n.block(c[0], y, c[2], Math.abs(s.u[0]) * aw + Math.abs(innen[0]) * 0.1, h, Math.abs(s.u[1]) * aw + Math.abs(innen[1]) * 0.1, FELD.holz, holz);
    };
    flaeche(0, 0, s.len, 0.9, FELD.stein, stein);
    flaeche(0, 0.9, s.len, H, FELD.putz, putz);
    const felder = Math.max(2, Math.round(s.len / 1.7));
    for (let k = 0; k <= felder; k++) balken(Math.min(s.len - 0.08, Math.max(0.08, (k * s.len) / felder)), 0.9, 0.16, H - 0.9);
    balken(s.len / 2, 0.86, s.len, 0.14);
    balken(s.len / 2, H - 0.18, s.len, 0.18);
    if (wand === 1) {
      flaeche(s.len / 2 - 0.55, 0, s.len / 2 + 0.55, 2.1, FELD.tuer, weiss, 0.12);
    } else if (wand > 1) {
      // Zwei Fenster je Seitenwand, hell vom Tag draußen.
      for (const m of [s.len * 0.3, s.len * 0.72]) {
        flaeche(m - 0.45, 1.25, m + 0.45, 2.25, FELD.glas, farbe('#ffffff', 1), 0.11);
        for (const [a, y, aw, h] of [[m, 1.17, 1.06, 0.09], [m, 2.25, 1.06, 0.09], [m - 0.49, 1.25, 0.09, 1], [m + 0.49, 1.25, 0.09, 1], [m, 1.25, 0.05, 1]] as const) balken(a, y, aw, h);
      }
    }
  });
  // Deckenbalken.
  for (let z = z0 + 0.8; z < z1 - 0.4; z += 1.3) n.block(mx, H - 0.2, z, w, 0.2, 0.2, FELD.holz, holz);

  // Kamin mit Feuer.
  const k = M.kamin, kz = mz + k.z;
  for (const s of [-1, 1]) n.block(mx + s * 0.72, 0, kz, 0.36, 1.3, k.d, FELD.stein, stein);
  n.block(mx, 1.3, kz, 1.9, 0.3, k.d + 0.1, FELD.stein, weiss);
  n.block(mx, 1.6, mz - d / 2 + 0.2, 1.1, H - 1.6, 0.4, FELD.stein, stein);
  n.block(mx, 0, mz - d / 2 + 0.05, 1.1, 1.3, 0.08, FELD.putz, farbe('#1c120c'));
  for (let q = 0; q < 3; q++) n.block(mx, 0.04 + q * 0.07, kz - 0.05 + (q % 2) * 0.12, 0.8, 0.1, 0.12, FELD.holz, holz);
  for (let q = 0; q < 14; q++) {
    const h = 0.12 + r() * 0.35;
    n.block(mx + (r() - 0.5) * 0.7, 0.15, kz - 0.1 + r() * 0.2, 0.09, h, 0.09, FELD.putz, farbe(r() < 0.5 ? '#ffb13b' : '#ff6a1f', 1.4));
  }

  // Tisch mit zwei Bänken und Krügen.
  const tx = mx + M.tisch.x, tz = mz + M.tisch.z;
  n.block(tx, 0.72, tz, M.tisch.w, 0.08, M.tisch.d, FELD.holz, diele);
  for (const a of [-0.6, 0.6]) n.block(tx + a, 0, tz, 0.1, 0.72, 0.6, FELD.holz, holz);
  for (const s of [-0.68, 0.68]) {
    n.block(tx, 0.42, tz + s, M.tisch.w - 0.1, 0.07, 0.26, FELD.holz, diele);
    for (const a of [-0.55, 0.55]) n.block(tx + a, 0, tz + s, 0.08, 0.42, 0.2, FELD.holz, holz);
  }
  for (let q = 0; q < 3; q++) n.block(tx - 0.4 + q * 0.4 + r() * 0.1, 0.8, tz + (r() - 0.5) * 0.4, 0.12, 0.18, 0.12, FELD.putz, farbe(q % 2 ? '#8a5a3a' : '#5f7a8c'));
  // Regal mit Krügen.
  const rx = mx + M.regal.x, rz = mz + M.regal.z;
  for (const a of [-0.88, 0.88]) n.block(rx, 0, rz + a, 0.45, M.regal.h, 0.06, FELD.holz, holz);
  for (const y of [0.4, 1.0, 1.6]) {
    n.block(rx, y, rz, 0.45, 0.06, 1.8, FELD.holz, diele);
    for (let q = 0; q < 5; q++) if (r() < 0.75) n.block(rx, y + 0.06, rz - 0.65 + q * 0.33, 0.18, 0.14 + r() * 0.2, 0.18, FELD.putz, farbe(['#8a5a3a', '#5f7a8c', '#c8b070', '#7a8a4a'][Math.floor(r() * 4)]!));
  }
  // Fass.
  const fx = mx + M.fass.x, fz = mz + M.fass.z;
  for (const dreh of [0, Math.PI / 4]) {
    const c = Math.cos(dreh) * 0.34, s = Math.sin(dreh) * 0.34;
    n.box([fx, 0.47, fz], [c, 0, s], [0, 0.47, 0], [-s, 0, c], FELD.holz, diele);
  }
  for (const y of [0.18, 0.72]) n.block(fx, y, fz, 0.72, 0.06, 0.72, FELD.holz, farbe('#3a3a3a'));
  // Teppich vor dem Kamin.
  n.block(mx, 0.02, kz + 1.2, 1.8, 0.012, 1.1, FELD.putz, farbe(haus.rezept.laden, 2));
  return n;
}

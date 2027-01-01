/*
 * Der Schönbergturm bei Pfullingen („Pfullinger Unterhose“, Theodor Fischer, 1905): zwei achteckige Turmbeine mit je einer
 * Wendeltreppe, dazwischen der hohe Bogen, unten der Vorbau mit Eingang, oben der Aussichtsgang unter zwei Spitzhelmen.
 * Hier stehen nur Lage, Maße und alles Feste (Wände, Böden, Rampen) für Physik und Kamera; gezeichnet wird in `bauen.ts`.
 * Maße nach Fotos und dem Kartonmodell 1:87 von wediul-kartonmodelle.de (nur abgemessen, nichts übernommen).
 * Rein, ohne three und DOM.
 */
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import type { Relief } from '../relief';

/** Mitte des Turms: auf dem Sporn, der südwestlich von Pfullingen aus der Alb nach Norden läuft. */
export const SCHOENBERG = { x: 18, z: 640 } as const;

/** Alle Maße in Metern, `x` ab der Turmmitte, `z` nach Süden (Eingang), Höhen ab dem Boden im Vorbau. */
export const M = {
  /** Halbe Länge und halbe Tiefe des Grundrisses, Ende der geraden Seiten, halbe Breite der Stirnflächen. */
  lang: 3.9,
  tief: 1.45,
  ecke: 3.07,
  stirn: 0.6,
  /** Halbe Breite des Bogens und halbe Breite der lichten Lücke zwischen den Beinen. */
  bogen: 1.5,
  spalt: 0.67,
  kaempfer: 16.1,
  /** Boden und Decke des Aussichtsgangs, Brüstung und Fenstersturz darin. */
  gang: 18.6,
  trauf: 20.6,
  bruestung: 19.4,
  sturz: 20.2,
  first: 23.4,
  spitze: 26.2,
  /** Wandstärke. */
  wand: 0.22,
  /** Wendeltreppe: Mitte der Beine, Spindel, Außenradius, Umdrehungen. */
  bein: 2.285,
  spindel: 0.18,
  treppe: 1.2,
  umdrehungen: 6,
  /** Vorbau: halbe Breite, Vorderkante, Höhe; Tür halbe Breite und Höhe. */
  vorbau: 1.9,
  vorn: 1.75,
  vorbauHoch: 2.9,
  tuer: 0.6,
  tuerHoch: 2.35,
  /** Durchgang vom Vorbau ins Turmbein. */
  innentuer: 0.5,
  innentuerHoch: 2.2,
} as const;

export const STEIGUNG_JE_RUNDE = M.gang / M.umdrehungen;
/** Ab hier (Winkel in der letzten Runde) ist der Boden des Aussichtsgangs über der Treppe offen. */
export const LOCH_AB = (130 / 180) * Math.PI;

export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];
/** `-1` westliches Bein, `1` östliches. */
export type Seite = -1 | 1;
export const SEITEN: readonly Seite[] = [-1, 1];

/** Punkt auf der Wendeltreppe im Bein `s`: Winkel `w` ab dem Antritt (an der Innentür), Abstand `r` von der Spindel. */
export function treppenPunkt(s: Seite, w: number, r: number): P2 {
  const t = s === 1 ? Math.PI + w : -w;
  return [s * M.bein + r * Math.cos(t), r * Math.sin(t)];
}

export const treppenHoehe = (w: number): number => (w / (Math.PI * 2)) * STEIGUNG_JE_RUNDE;

export interface Wand {
  a: P2;
  b: P2;
  y0: number;
  y1: number;
  dick: number;
  /** `false`: nur fest, nicht gezeichnet (Fensteröffnungen); `true` ohne Angabe. */
  sichtbar?: boolean;
  art: 'putz' | 'sockel' | 'gruen';
}

const nachInnen = (a: P2, b: P2, mitte: P2, um: number): [P2, P2] => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  let nx = -dz / l, nz = dx / l;
  if (nx * (mitte[0] - a[0]) + nz * (mitte[1] - a[1]) < 0) [nx, nz] = [-nx, -nz];
  return [[a[0] + nx * um, a[1] + nz * um], [b[0] + nx * um, b[1] + nz * um]];
};

/** Grundriss eines Beins: erst die fünf Außenflächen, dann die drei zur Mitte. */
export function beinUmriss(s: Seite): P2[] {
  const { bogen, ecke, lang, tief, stirn, spalt } = M;
  return [[s * bogen, tief], [s * ecke, tief], [s * lang, stirn], [s * lang, -stirn], [s * ecke, -tief], [s * bogen, -tief], [s * spalt, -stirn], [s * spalt, stirn]];
}

/** Umriss des ganzen Turms (für den Aussichtsgang). */
export const UMRISS: readonly P2[] = [
  [-M.ecke, M.tief], [M.ecke, M.tief], [M.lang, M.stirn], [M.lang, -M.stirn], [M.ecke, -M.tief], [-M.ecke, -M.tief], [-M.lang, -M.stirn], [-M.lang, M.stirn],
];

/** Fenster je Seite des Umrisses: Anzahl und Breite. */
export const FENSTER: readonly (readonly [number, number])[] = [[4, 0.88], [1, 0.7], [1, 0.75], [1, 0.7], [4, 0.88], [1, 0.7], [1, 0.75], [1, 0.7]];

function wande(): Wand[] {
  const w: Wand[] = [];
  const add = (a: P2, b: P2, y0: number, y1: number, mitte: P2, art: Wand['art'] = 'putz', extra: Partial<Wand> = {}, dick: number = M.wand) => {
    const [p, q] = nachInnen(a, b, mitte, dick / 2);
    w.push({ a: p, b: q, y0, y1, dick, art, ...extra });
  };
  for (const s of SEITEN) {
    const u = beinUmriss(s);
    const mitte: P2 = [s * M.bein, 0];
    for (let i = 0; i < 5; i += 1) add(u[i]!, u[i + 1]!, -0.05, M.gang, mitte);
    add(u[5]!, u[6]!, -0.05, M.kaempfer, mitte);
    add(u[7]!, u[0]!, -0.05, M.kaempfer, mitte);
    // Innenfläche mit der Tür zum Vorbau.
    const x = s * M.spalt;
    add([x, -M.stirn], [x, -M.innentuer], -0.05, M.kaempfer, mitte);
    add([x, M.innentuer], [x, M.stirn], -0.05, M.kaempfer, mitte);
    add([x, -M.innentuer], [x, M.innentuer], M.innentuerHoch, M.kaempfer, mitte);
  }
  // Vorbau: Front mit Tür, zwei Wangen, Rückwand zwischen den Beinen.
  const drin: P2 = [0, 0];
  const { vorbau: v, vorn: f, vorbauHoch: h, tuer: t } = M;
  add([-v, f], [-t, f], -0.05, h, drin, 'sockel');
  add([t, f], [v, f], -0.05, h, drin, 'sockel');
  add([-t, f], [t, f], M.tuerHoch, h, drin, 'sockel');
  for (const s of SEITEN) add([s * v, M.tief], [s * v, f], -0.05, h, drin, 'sockel');
  add([-M.bogen, -M.tief], [M.bogen, -M.tief], -0.05, h, drin, 'sockel');
  // Aussichtsgang: Brüstung, Sturz, Pfeiler zwischen den Fenstern und unsichtbar die Öffnungen selbst.
  UMRISS.forEach((a, i) => {
    const b = UMRISS[(i + 1) % UMRISS.length]!;
    add(a, b, M.gang, M.bruestung, drin);
    add(a, b, M.sturz, M.trauf, drin);
    const [anzahl, breit] = FENSTER[i]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const auf = (d: number): P2 => [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l];
    const pfeiler = (l - anzahl * breit) / (anzahl + 1);
    let d = 0;
    for (let k = 0; k <= anzahl; k += 1) {
      add(auf(d), auf(d + pfeiler), M.bruestung, M.sturz, drin);
      if (k < anzahl) add(auf(d + pfeiler), auf(d + pfeiler + breit), M.bruestung, M.sturz, drin, 'putz', { sichtbar: false });
      d += pfeiler + breit;
    }
  });
  // Treppe: Mauerstück unter dem niedrigen Teil und am Loch oben die Absperrungen.
  for (const s of SEITEN) {
    const unten = (190 / 180) * Math.PI;
    w.push({ a: treppenPunkt(s, unten, M.spindel), b: treppenPunkt(s, unten, M.treppe), y0: -0.05, y1: treppenHoehe(unten) - 0.08, dick: 0.1, art: 'putz' });
    w.push({ a: treppenPunkt(s, LOCH_AB, M.spindel), b: treppenPunkt(s, LOCH_AB, M.treppe), y0: M.gang, y1: M.gang + 0.95, dick: 0.07, art: 'gruen', sichtbar: false });
    const bis = (300 / 180) * Math.PI;
    for (let k = 0; k < 8; k += 1) {
      const p = LOCH_AB + ((bis - LOCH_AB) * k) / 8, q = LOCH_AB + ((bis - LOCH_AB) * (k + 1)) / 8;
      w.push({ a: treppenPunkt(s, p, M.treppe), b: treppenPunkt(s, q, M.treppe), y0: M.gang + 0.85, y1: M.gang + 0.95, dick: 0.06, art: 'gruen' });
    }
  }
  return w;
}

export const WAENDE: readonly Wand[] = wande();

/** Liegt `(x, z)` in einem Loch des Aussichtsgang-Bodens (über der Treppe)? */
export function imLoch(x: number, z: number): boolean {
  for (const s of SEITEN) {
    const dx = x - s * M.bein;
    const r = Math.hypot(dx, z);
    if (r < M.spindel || r > M.treppe) continue;
    const t = Math.atan2(z, dx);
    const w = ((s === 1 ? t - Math.PI : -t) + Math.PI * 4) % (Math.PI * 2);
    if (w > LOCH_AB) return true;
  }
  return false;
}

/** Der Boden des Aussichtsgangs als Streifen `[x0, x1, z0, z1]` mit den Löchern der Treppen. */
export function gangBoden(schritt = 0.1): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  const t = M.tief - M.wand / 2;
  const n = Math.ceil((2 * t) / schritt);
  for (let j = 0; j < n; j += 1) {
    const z0 = -t + (2 * t * j) / n, z1 = -t + (2 * t * (j + 1)) / n, z = (z0 + z1) / 2;
    const halb = M.lang - M.wand / 2 - Math.max(0, Math.abs(z) - M.stirn) * ((M.lang - M.ecke) / (M.tief - M.stirn));
    let von: number | null = null;
    for (let x = -halb; x < halb; x += schritt) {
      const frei = !imLoch(x + schritt / 2, z);
      if (frei && von === null) von = x;
      if (!frei && von !== null) {
        out.push([von, x, z0, z1]);
        von = null;
      }
    }
    if (von !== null) out.push([von, halb, z0, z1]);
  }
  return out;
}

/** Decke über dem Vorbau und der Boden unten (liegt über dem Hang). */
export const BODEN = { x0: -M.lang, x1: M.lang, z0: -M.tief, z1: M.vorn } as const;

/** Zwei Stufen vor der Tür: Vorderkante jeder Stufe und wie tief sie unter dem Boden liegt. */
export const STUFEN: readonly (readonly [number, number])[] = [[M.vorn + 0.4, 0.2], [M.vorn + 0.8, 0.4]];

/** Höhe des Bodens im Turm: die höchste Stelle des Hangs unter dem Grundriss. */
export function turmBoden(relief: Pick<Relief, 'y'>): number {
  let y = -Infinity;
  for (let x = BODEN.x0; x <= BODEN.x1 + 1e-6; x += (BODEN.x1 - BODEN.x0) / 8)
    for (let z = BODEN.z0; z <= BODEN.z1 + 1e-6; z += (BODEN.z1 - BODEN.z0) / 4) y = Math.max(y, relief.y(SCHOENBERG.x + x, SCHOENBERG.z + z));
  return y + 0.03;
}

/** Dreiecke der Rampe, auf der man die Treppe hinaufgeht (ab Turmmitte, ab Turmboden). */
export function rampe(s: Seite, jeRunde = 24): P3[][] {
  const out: P3[][] = [];
  const n = M.umdrehungen * jeRunde;
  const punkt = (i: number, r: number): P3 => {
    const w = (i / jeRunde) * Math.PI * 2;
    const [x, z] = treppenPunkt(s, w, r);
    return [x, treppenHoehe(w), z];
  };
  for (let i = 0; i < n; i += 1) {
    const a = punkt(i, M.spindel), b = punkt(i, M.treppe), c = punkt(i + 1, M.treppe), d = punkt(i + 1, M.spindel);
    out.push([a, b, c], [a, c, d]);
  }
  return out;
}

/** Alles Feste des Turms als ein Dreiecksnetz in Weltkoordinaten. */
export function schoenbergColliders(relief: Pick<Relief, 'y'>): WorldStaticColliderSpec[] {
  const y0 = turmBoden(relief);
  const v: number[] = [];
  const ix: number[] = [];
  const tri = (a: P3, b: P3, c: P3) => {
    for (const p of [a, b, c]) {
      ix.push(v.length / 3);
      v.push(SCHOENBERG.x + p[0], y0 + p[1], SCHOENBERG.z + p[2]);
    }
  };
  const quad = (a: P3, b: P3, c: P3, d: P3) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const platte = (x0: number, x1: number, z0: number, z1: number, y: number) => quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
  for (const w of WAENDE) {
    const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], l = Math.hypot(dx, dz);
    const nx = (-dz / l) * (w.dick / 2), nz = (dx / l) * (w.dick / 2);
    const e = (p: P2, s: number, y: number): P3 => [p[0] + nx * s, y, p[1] + nz * s];
    for (const s of [-1, 1]) quad(e(w.a, s, w.y0), e(w.b, s, w.y0), e(w.b, s, w.y1), e(w.a, s, w.y1));
    for (const p of [w.a, w.b]) quad(e(p, -1, w.y0), e(p, 1, w.y0), e(p, 1, w.y1), e(p, -1, w.y1));
    quad(e(w.a, -1, w.y1), e(w.b, -1, w.y1), e(w.b, 1, w.y1), e(w.a, 1, w.y1));
  }
  for (const s of SEITEN) {
    for (const t of rampe(s)) tri(t[0]!, t[1]!, t[2]!);
    // Spindel.
    for (let i = 0; i < 8; i += 1) {
      const [ax, az] = treppenPunkt(s, (i / 8) * Math.PI * 2, M.spindel), [bx, bz] = treppenPunkt(s, ((i + 1) / 8) * Math.PI * 2, M.spindel);
      quad([ax, 0, az], [bx, 0, bz], [bx, M.gang, bz], [ax, M.gang, az]);
    }
  }
  platte(-M.ecke, M.ecke, BODEN.z0, BODEN.z1, 0);
  for (const s of SEITEN) platte(Math.min(s * M.ecke, s * M.lang), Math.max(s * M.ecke, s * M.lang), -M.stirn, M.stirn, 0);
  for (const [x0, x1, z0, z1] of gangBoden()) platte(x0, x1, z0, z1, M.gang);
  platte(-M.ecke, M.ecke, -M.tief, M.tief, M.trauf);
  STUFEN.forEach(([z, tiefer], i) => {
    const von = i === 0 ? M.vorn : STUFEN[i - 1]![0];
    platte(-1.1, 1.1, von, z, -tiefer);
    quad([-1.1, -tiefer - 0.4, z], [1.1, -tiefer - 0.4, z], [1.1, -tiefer, z], [-1.1, -tiefer, z]);
  });
  // Gewölbe des großen Bogens.
  for (let i = 0; i < 12; i += 1) {
    const p = (i / 12) * Math.PI, q = ((i + 1) / 12) * Math.PI;
    const a: P2 = [-Math.cos(p) * M.bogen, M.kaempfer + Math.sin(p) * M.bogen], b: P2 = [-Math.cos(q) * M.bogen, M.kaempfer + Math.sin(q) * M.bogen];
    quad([a[0], a[1], M.tief], [b[0], b[1], M.tief], [b[0], b[1], -M.tief], [a[0], a[1], -M.tief]);
  }
  return [{ kind: 'trimesh', id: 'schoenbergturm', vertices: new Float32Array(v), indices: new Uint32Array(ix) }];
}

/** Steckt der Punkt in einem Stück des Turms? Davor bleiben Kamera, Pferd und Greif. */
export function imSchoenberg(x: number, z: number, y: number, relief: Pick<Relief, 'y'>, r = 0.2): boolean {
  const dx = x - SCHOENBERG.x, dz = z - SCHOENBERG.z;
  if (Math.abs(dx) > M.lang + 0.6 || Math.abs(dz) > M.vorn + 0.6) return false;
  const h = y - turmBoden(relief);
  if (h < -1 || h > M.spitze) return false;
  // Helme und Dach.
  if (h > M.trauf - 0.15) return h < M.first || Math.abs(Math.abs(dx) - M.bein) < 1.2;
  for (const w of WAENDE) {
    if (h < w.y0 - 0.1 || h > w.y1 + 0.1) continue;
    const ux = w.b[0] - w.a[0], uz = w.b[1] - w.a[1];
    const t = Math.max(0, Math.min(1, ((dx - w.a[0]) * ux + (dz - w.a[1]) * uz) / (ux * ux + uz * uz || 1)));
    if (Math.hypot(dx - w.a[0] - ux * t, dz - w.a[1] - uz * t) < r + w.dick / 2) return true;
  }
  // Boden des Gangs, Gewölbe und Stufen.
  if (Math.abs(h - M.gang) < r && Math.abs(dx) < M.lang && Math.abs(dz) < M.tief && !imLoch(dx, dz)) return true;
  if (h > M.kaempfer && h < M.gang && Math.abs(dx) < M.bogen && Math.abs(dz) < M.tief + r && (h - M.kaempfer) ** 2 + dx ** 2 > (M.bogen - r) ** 2) return true;
  for (const s of SEITEN) {
    const px = dx - s * M.bein, d = Math.hypot(px, dz);
    if (d < M.spindel + r && h < M.gang) return true;
    if (d > M.treppe || h > M.gang) continue;
    const a = Math.atan2(dz, px);
    const w = ((s === 1 ? a - Math.PI : -a) + Math.PI * 4) % (Math.PI * 2);
    const ueber = (((h - treppenHoehe(w)) % STEIGUNG_JE_RUNDE) + STEIGUNG_JE_RUNDE) % STEIGUNG_JE_RUNDE;
    if (ueber < r * 0.6 || ueber > STEIGUNG_JE_RUNDE - r) return true;
  }
  return false;
}

/** Steht man im Turm (Füße bei `pos`)? Dort ist es zu eng für die Kamera hinter der Figur: Man schaut aus ihren Augen. */
export function drinImSchoenberg(pos: readonly [number, number, number], relief: Pick<Relief, 'y'>): boolean {
  const x = Math.abs(pos[0] - SCHOENBERG.x), z = pos[2] - SCHOENBERG.z;
  if (x > M.lang || z < -M.tief || z > M.vorn) return false;
  if (x > M.ecke && Math.abs(z) > M.stirn + (M.lang - x) * ((M.tief - M.stirn) / (M.lang - M.ecke))) return false;
  const h = pos[1] - turmBoden(relief);
  return h > -0.5 && h < M.trauf;
}

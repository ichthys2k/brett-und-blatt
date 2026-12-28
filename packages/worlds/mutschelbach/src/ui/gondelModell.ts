/*
 * Formen der Seilbahn: altmodische Holzgondel, Stützen aus Balken und die beiden Stationen. Jede Form ist EIN Netz mit
 * Farben an den Ecken, damit die Bahn auch auf schwachen Tablets nur wenige Zeichenaufrufe kostet.
 */
import { BoxGeometry, BufferAttribute, Color, CylinderGeometry, Euler, Matrix4, Quaternion, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KABINE_TIEF, SPUR, bahnDreh, type Trasse } from '../schlitten/gondel';

type P = readonly [number, number, number];

const LACK = '#8e2b22';
const LACK_TIEF = '#6a1f1a';
const CREME = '#eadbb4';
const MESSING = '#d3a43f';
const DACH = '#2f5d4a';
const HOLZ = '#8a5a33';
const BALKEN = '#5c3b22';
const EISEN = '#2b2f36';
const STEIN = '#a9a294';
const SCHINDEL = '#a3352a';
const SEIL = '#23262b';

/** Sammelt gefärbte Teile und macht daraus ein Netz. */
function bau() {
  const teile: BufferGeometry[] = [];
  const farbe = new Color();
  const add = (g: BufferGeometry, f: string, pos: P, q?: Quaternion) => {
    if (q) g.applyQuaternion(q);
    g.applyMatrix4(new Matrix4().makeTranslation(pos[0], pos[1], pos[2]));
    farbe.set(f);
    const n = g.getAttribute('position').count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) c.set([farbe.r, farbe.g, farbe.b], i * 3);
    g.setAttribute('color', new BufferAttribute(c, 3));
    teile.push(g);
  };
  const dreh = (x: number, y: number, z: number) => new Quaternion().setFromEuler(new Euler(x, y, z));
  return {
    kasten: (f: string, masse: P, pos: P, rot?: P) => add(new BoxGeometry(...masse), f, pos, rot && dreh(...rot)),
    rund: (f: string, r: number, lang: number, pos: P, rot: P = [0, 0, 0], ecken = 10, rOben = r) => add(new CylinderGeometry(rOben, r, lang, ecken), f, pos, dreh(...rot)),
    ring: (f: string, r: number, dick: number, pos: P, rot: P, ecken = 16) => add(new TorusGeometry(r, dick, 5, ecken), f, pos, dreh(...rot)),
    /** Ein Balken von `a` nach `b`. */
    balken: (f: string, a: P, b: P, dick: number) => {
      const v = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const lang = v.length();
      add(new BoxGeometry(dick, lang, dick), f, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), v.divideScalar(lang)));
    },
    fertig: (): BufferGeometry => {
      const g = mergeGeometries(teile)!;
      teile.forEach((t) => t.dispose());
      return g;
    },
  };
}

/** Innenmaße der Kabine: halbe Breite (x) und halbe Länge (z). */
const HB = 1.05;
const HL = 1.3;

/** Die Gondel; der Ursprung liegt am Seil, der Boden `KABINE_TIEF` darunter. Der Bügel greift außen (+x) herum. */
export function kabinenForm(): BufferGeometry {
  const b = bau();
  const y = -KABINE_TIEF;
  // Boden mit Messingkante und gewölbtem Unterteil.
  b.kasten(BALKEN, [HB * 2 + 0.12, 0.12, HL * 2 + 0.12], [0, y - 0.06, 0]);
  b.kasten(MESSING, [HB * 2 + 0.18, 0.04, HL * 2 + 0.18], [0, y, 0]);
  b.kasten(LACK_TIEF, [HB * 1.7, 0.16, HL * 1.7], [0, y - 0.2, 0]);
  // Brüstung: lackierte Felder mit cremefarbenem Rahmen und Goldleisten.
  const WAND = 0.82;
  for (const x of [-HB, HB]) {
    b.kasten(LACK, [0.07, WAND, HL * 2], [x, y + WAND / 2, 0]);
    for (const z of [-HL / 2, HL / 2]) {
      b.kasten(CREME, [0.09, WAND - 0.26, HL - 0.3], [x, y + WAND / 2, z]);
      b.kasten(LACK_TIEF, [0.11, WAND - 0.38, HL - 0.42], [x, y + WAND / 2, z]);
    }
    b.kasten(MESSING, [0.12, 0.07, HL * 2 + 0.06], [x, y + WAND, 0]);
  }
  for (const z of [-HL, HL]) {
    b.kasten(LACK, [HB * 2, WAND, 0.07], [0, y + WAND / 2, z]);
    b.kasten(CREME, [HB * 2 - 0.4, WAND - 0.26, 0.09], [0, y + WAND / 2, z]);
    b.kasten(LACK_TIEF, [HB * 2 - 0.54, WAND - 0.38, 0.11], [0, y + WAND / 2, z]);
    b.kasten(MESSING, [HB * 2 + 0.06, 0.07, 0.12], [0, y + WAND, z]);
    // Wappenschild: eine Mutschel aus Messing.
    for (const w of [0, Math.PI / 4]) b.kasten(MESSING, [0.22, 0.22, 0.13], [0, y + WAND / 2, z], [0, 0, w]);
  }
  // Türgriff außen.
  b.rund(MESSING, 0.035, 0.26, [HB + 0.09, y + 0.62, 0.05], [Math.PI / 2, 0, 0], 8);
  // Pfosten an Ecken und Seitenmitten, oben ein Sturz mit kleinen Bögen.
  const OBEN = 2.12;
  for (const x of [-HB, HB]) {
    for (const z of [-HL, 0, HL]) {
      b.rund(CREME, 0.045, OBEN - WAND, [x, y + (OBEN + WAND) / 2, z], [0, 0, 0], 8);
      b.rund(MESSING, 0.07, 0.06, [x, y + WAND + 0.06, z], [0, 0, 0], 8);
      if (z !== 0) b.balken(CREME, [x, y + OBEN - 0.34, z], [x, y + OBEN, z - Math.sign(z) * 0.36], 0.06);
    }
    b.kasten(LACK, [0.1, 0.2, HL * 2 + 0.1], [x, y + OBEN + 0.06, 0]);
    b.kasten(MESSING, [0.12, 0.03, HL * 2 + 0.12], [x, y + OBEN - 0.04, 0]);
  }
  for (const z of [-HL, HL]) {
    b.kasten(LACK, [HB * 2 + 0.1, 0.2, 0.1], [0, y + OBEN + 0.06, z]);
    for (const x of [-HB, HB]) b.balken(CREME, [x, y + OBEN - 0.34, z], [x - Math.sign(x) * 0.36, y + OBEN, z], 0.06);
  }
  // Bank mit Lehne hinten.
  b.kasten(HOLZ, [HB * 2 - 0.14, 0.09, 0.55], [0, y + 0.42, -0.78]);
  b.kasten(BALKEN, [HB * 2 - 0.3, 0.38, 0.1], [0, y + 0.19, -0.98]);
  b.kasten(HOLZ, [HB * 2 - 0.14, 0.14, 0.07], [0, y + 0.76, -HL + 0.1]);
  // Gewölbtes Dach in Stufen, mit Messingrand und Knauf.
  const D = y + OBEN + 0.16;
  [1.16, 1.04, 0.84, 0.54].forEach((anteil, i) => b.kasten(i === 0 ? MESSING : DACH, [HB * 2 * anteil, i === 0 ? 0.05 : 0.09, HL * 2 * (anteil + (1 - anteil) * 0.55)], [0, D + [0, 0.07, 0.16, 0.24][i]!, 0]));
  // Bügel: außen am Dach vorbei hinauf zum Seil, oben zwei Laufrollen.
  const KOPF = D + 0.3;
  b.balken(EISEN, [0, KOPF, 0], [0.48, KOPF + 0.2, 0], 0.11);
  b.balken(EISEN, [0.48, KOPF + 0.2, 0], [0.48, -0.12, 0], 0.11);
  b.balken(EISEN, [0.48, -0.12, 0], [0.04, 0.14, 0], 0.11);
  b.kasten(EISEN, [0.16, 0.14, 0.72], [0, 0.14, 0]);
  for (const z of [-0.27, 0.27]) {
    b.rund(MESSING, 0.14, 0.09, [0, 0.14, z], [0, 0, Math.PI / 2], 12);
    b.rund(EISEN, 0.05, 0.19, [0, 0.14, z], [0, 0, Math.PI / 2], 8);
  }
  b.kasten(MESSING, [0.3, 0.1, 0.3], [0, KOPF, 0]);
  // Gehäuse der Laterne vorn unterm Dach.
  b.kasten(EISEN, [0.2, 0.04, 0.2], [0, y + OBEN - 0.02, HL + 0.14]);
  b.kasten(EISEN, [0.18, 0.04, 0.18], [0, y + OBEN - 0.28, HL + 0.14]);
  b.balken(EISEN, [0, y + OBEN + 0.02, HL], [0, y + OBEN, HL + 0.14], 0.04);
  return b.fertig();
}

/** Das leuchtende Glas der Laterne (eigenes Netz, ohne Schatten). */
export function laternenForm(): BufferGeometry {
  return new BoxGeometry(0.14, 0.22, 0.14).translate(0, -KABINE_TIEF + 1.97, HL + 0.14);
}

/** Alles, was stillsteht: Stützen, Stationen und Seile, in Weltmaßen. */
export function bahnForm(seil: Trasse, boden: (x: number, z: number) => number): BufferGeometry {
  const b = bau();
  const d = bahnDreh(seil);
  /** Lokal (quer, hoch, längs) zu einer Stelle der Bahn in Weltmaßen. */
  const an = (p: { x: number; z: number }, x: number, y: number, z: number): P => [p.x + Math.cos(d) * x + Math.sin(d) * z, y, p.z - Math.sin(d) * x + Math.cos(d) * z];
  const grund = (p: { x: number; z: number }, x: number, z: number) => {
    const [wx, , wz] = an(p, x, 0, z);
    return boden(wx, wz);
  };
  const quer: P = [0, d, 0];

  // Seile samt Umlauf um die beiden Räder.
  for (let i = 0; i + 1 < seil.punkte.length; i += 1) {
    const [a, c] = [seil.punkte[i]!, seil.punkte[i + 1]!];
    for (const s of [-SPUR, SPUR]) b.balken(SEIL, an(a, s, a.seil, 0), an(c, s, c.seil, 0), 0.09);
  }

  // Stützen: vier schräge Balken auf Steinsockeln, verstrebt, mit Joch, Rollen und Häubchen.
  for (const p of seil.punkte.slice(1, -1)) {
    const top = p.seil - 0.3;
    const unten = Math.min(...[-2, 2].flatMap((x) => [-2, 2].map((z) => grund(p, x, z))));
    const weite = (y: number) => 0.75 + 1.35 * Math.min(1, Math.max(0, (top - y) / (top - unten)));
    const ecke = (sx: number, sz: number, y: number) => an(p, sx * weite(y), y, sz * weite(y));
    const SEITEN = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    for (const [sx, sz] of SEITEN) {
      const fuss = grund(p, sx * 2.1, sz * 2.1);
      b.balken(BALKEN, ecke(sx, sz, fuss), ecke(sx, sz, top), 0.34);
      b.kasten(STEIN, [0.9, 1.1, 0.9], an(p, sx * weite(fuss), fuss + 0.15, sz * weite(fuss)), quer);
    }
    const felder = Math.max(1, Math.round((top - unten) / 4.2));
    for (let f = 0; f < felder; f += 1) {
      const y0 = unten + ((top - unten) * f) / felder + 0.7;
      const y1 = unten + ((top - unten) * (f + 1)) / felder;
      SEITEN.forEach(([sx, sz], i) => {
        const [tx, tz] = SEITEN[(i + 1) % 4]!;
        b.balken(HOLZ, ecke(sx, sz, y0), ecke(tx, tz, y1), 0.14);
        b.balken(BALKEN, ecke(sx, sz, y1), ecke(tx, tz, y1), 0.18);
      });
    }
    // Joch unter beiden Seilen; außen bleibt Platz für den Bügel der Gondel.
    b.kasten(BALKEN, [SPUR * 2 + 0.4, 0.38, 0.5], [p.x, p.seil - 0.45, p.z], quer);
    for (const s of [-1, 1]) {
      b.balken(HOLZ, an(p, s * 0.8, p.seil - 2.2, 0), an(p, s * (SPUR - 0.3), p.seil - 0.6, 0), 0.2);
      for (const z of [-0.45, 0.45]) b.rund(HOLZ, 0.19, 0.22, an(p, s * SPUR, p.seil - 0.22, z), [0, d, Math.PI / 2], 10);
      b.kasten(EISEN, [0.1, 0.1, 1.2], an(p, s * (SPUR - 0.18), p.seil - 0.24, 0), quer);
    }
    // Spitzes Häubchen mit Wimpel.
    b.rund(SCHINDEL, 1.15, 1.1, [p.x, p.seil + 0.6, p.z], [0, d + Math.PI / 4, 0], 4, 0);
    b.rund(EISEN, 0.04, 1.1, [p.x, p.seil + 1.6, p.z], [0, 0, 0], 6);
    b.kasten(MESSING, [0.04, 0.32, 0.62], an(p, 0, p.seil + 1.95, 0.33), quer);
  }

  // Stationen: Bohlensteg, Fachwerkpfosten, Satteldach mit roten Schindeln, liegendes Umlaufrad.
  const enden = [seil.punkte[0]!, seil.punkte[seil.punkte.length - 1]!];
  enden.forEach((p, ende) => {
    const h = p.seil;
    const bohle = h - KABINE_TIEF - 0.22;
    for (const s of [-1, 1]) {
      // Stege neben den Spuren, mit Stufe.
      b.kasten(HOLZ, [0.9, 0.18, 7], an(p, s * 4.3, bohle, 0), quer);
      b.kasten(STEIN, [1.1, Math.max(0.2, bohle - grund(p, s * 4.3, 0) + 0.6), 7.2], an(p, s * 4.3, (bohle + grund(p, s * 4.3, 0) - 0.6) / 2, 0), quer);
      for (const z of [-3.2, 3.2]) {
        const fuss = grund(p, s * 4.6, z) - 0.3;
        b.balken(BALKEN, an(p, s * 4.6, fuss, z), an(p, s * 4.6, h + 1.7, z), 0.42);
        b.balken(BALKEN, an(p, s * 4.6, h + 0.3, z), an(p, s * 3.2, h + 1.7, z), 0.24);
        b.balken(BALKEN, an(p, s * 4.6, h + 0.3, z), an(p, s * 4.6, h + 1.7, z - Math.sign(z) * 1.4), 0.24);
      }
      b.balken(BALKEN, an(p, s * 4.6, h + 1.7, -3.6), an(p, s * 4.6, h + 1.7, 3.6), 0.34);
      // Dachhälfte.
      const q = new Euler(0, d, -s * 0.52, 'YXZ');
      const rot = new Euler().setFromQuaternion(new Quaternion().setFromEuler(q));
      b.kasten(SCHINDEL, [6, 0.22, 8.4], an(p, s * 2.6, h + 3.15, 0), [rot.x, rot.y, rot.z]);
    }
    b.kasten(BALKEN, [0.36, 0.3, 8.6], an(p, 0, h + 4.65, 0), quer);
    for (const z of [-3.2, 3.2]) {
      b.balken(BALKEN, an(p, -4.6, h + 1.7, z), an(p, 4.6, h + 1.7, z), 0.3);
      b.balken(BALKEN, an(p, 0, h + 1.7, z), an(p, 0, h + 4.6, z), 0.26);
    }
    // Umlaufrad mit Speichen und Achse.
    const rad = an(p, 0, h + 0.14, 0);
    b.ring(HOLZ, SPUR - 0.08, 0.13, rad, [Math.PI / 2, 0, 0], 28);
    for (let i = 0; i < 4; i += 1) b.kasten(BALKEN, [(SPUR - 0.1) * 2, 0.12, 0.18], rad, [0, d + (i * Math.PI) / 4, 0]);
    b.rund(EISEN, 0.32, 0.4, rad, [0, 0, 0], 10);
    b.rund(EISEN, 0.12, 1.6, an(p, 0, h + 0.95, 0), [0, 0, 0], 8);
    b.kasten(BALKEN, [9.2, 0.3, 0.4], an(p, 0, h + 1.75, 0), quer);
    // Seil ums Rad.
    const vor = ende === 0 ? -1 : 1;
    for (let i = 0; i < 12; i += 1) {
      const [a, c] = [(i / 12) * Math.PI, ((i + 1) / 12) * Math.PI];
      b.balken(SEIL, an(p, SPUR * Math.cos(a), h, vor * SPUR * Math.sin(a)), an(p, SPUR * Math.cos(c), h, vor * SPUR * Math.sin(c)), 0.09);
    }
    // Schild über der Einfahrt.
    b.kasten(CREME, [2.6, 0.7, 0.16], an(p, 0, h + 2.25, -vor * 3.45), quer);
    b.kasten(LACK, [2.8, 0.12, 0.2], an(p, 0, h + 2.66, -vor * 3.45), quer);
    for (const w of [0, Math.PI / 4]) b.kasten(MESSING, [0.34, 0.34, 0.2], an(p, 0, h + 2.25, -vor * 3.45), [0, d, w]);
  });
  return b.fertig();
}

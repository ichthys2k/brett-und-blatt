/*
 * Das Tübinger Tor der neuen Stadt (`stadt=neu`) nach Cornelius' Fotos: ein hoher Torturm in Ocker mit grauen Eckquadern,
 * zur Vorstadt Spitzbogen mit Wimperg, Strebepfeilern und Uhr, zur Stadt die große Fachwerkwand im Spitzbogenfeld, oben
 * das vorkragende Fachwerkgeschoss unter dem Walmdach mit Glockentürmchen. Links und rechts je ein Torhäuschen mit
 * eigenem Durchgang. Ein Netz mit dem Atlas der Häuser (`ui/fachwerkAtlas.ts`). Rein, ohne three und DOM.
 */
import { farbe, FELD, Netz, uvVon } from '../fachwerk/bauen';
import type { Blocker } from '../spec';
import type { Decke } from '../stadtNeu/decken';

/** Höhe und Halbmesser der beiden Zifferblätter (zur Vorstadt und zur Stadt). */
const UHREN = { aussen: { y: 14.6, r: 1.35 }, stadt: { y: 9.4, r: 0.82 } } as const;

/** Alle Maße in Metern; `x` quer zum Tor ab der Mitte, `z` nach außen (zur Vorstadt). */
export const TOR_MASSE = {
  /** Halbe Breite und halbe Tiefe des Turms. */
  turmB: 4.8,
  turmT: 4.2,
  /** Durchgang im Turm: halbe Breite, Kämpferhöhe, Bogenradius. */
  bogenB: 2.4,
  kaempfer: 2.3,
  radius: 3.9,
  /** Unterkante des Fachwerkgeschosses, Traufe, First, Spitze des Türmchens. */
  fachwerk: 22.6,
  trauf: 26,
  first: 32.8,
  spitze: 38.2,
  /** Torhäuschen: äußerer Rand (so weit bleibt der Mauerring offen), halbe Tiefe, Traufe, Durchgang. */
  hausB: 10.4,
  hausT: 3,
  hausTrauf: 6,
  tuerMitte: 7.6,
  tuerB: 1.7,
  tuerKaempfer: 2.4,
  tuerHoch: 3.7,
} as const;

const M = TOR_MASSE;
type V3 = readonly [number, number, number];
type Farbe = ReturnType<typeof farbe>;

const OCKER = farbe('#f6cd68');
const OCKER_HAUS = farbe('#f6dc96');
const STEIN = farbe('#f4e4c2');
const STEIN_2 = farbe('#e4d3b2');
const QUADER = farbe('#cfc2ac');
const GRAU = farbe('#b3a896');
const PUTZ = farbe('#f4eee0');
const HOLZ = farbe('#b08a7c');
const DACH = farbe('#d2c0b4');
const GRUEN = farbe('#5c9c84');
const ROT = farbe('#b8432f');
const GOLD = farbe('#e0b63c');
const DUNKEL = farbe('#231c18');
const SCHIEFER = farbe('#7d8c92');
const LADEN = farbe('#4d6f4a');

/** Höhe des Spitzbogens über `x` (ab der Mitte), `null` daneben. */
export function bogenHoehe(x: number): number | null {
  const a = Math.abs(x);
  if (a >= M.bogenB) return null;
  return M.kaempfer + Math.sqrt(M.radius ** 2 - (a + M.radius - M.bogenB) ** 2);
}

const tuerHoehe = (x: number): number | null => {
  const a = Math.abs(x) / (M.tuerB);
  return a >= 1 ? null : M.tuerKaempfer + (M.tuerHoch - M.tuerKaempfer) * Math.sqrt(1 - a * a);
};

/** Eine Wandfläche: `o` Punkt bei a = 0, y = 0; `u` läuft (von außen gesehen) nach rechts, `f` zeigt nach außen. */
interface Flaeche {
  o: V3;
  u: V3;
  f: V3;
}

const auf = (s: Flaeche, a: number, y: number, t = 0): V3 => [s.o[0] + s.u[0] * a + s.f[0] * t, s.o[1] + y, s.o[2] + s.u[2] * a + s.f[2] * t];

/** Kantenlänge einer Atlaskachel auf der Wand. */
const KACHEL = 2.4;

class Bauwerk {
  readonly n = new Netz();

  /** Viereck in der Fläche, mit je Kachel einmal dem Bild `feld`; `unten` und `oben` dürfen mit `a` steigen. */
  wand(s: Flaeche, a0: number, a1: number, unten: (a: number) => number, oben: (a: number) => number, feld: number, col: Farbe, t = 0, schritt: number = KACHEL): void {
    const teile = Math.max(1, Math.ceil((a1 - a0) / schritt - 1e-6));
    for (let i = 0; i < teile; i += 1) {
      const p = a0 + ((a1 - a0) * i) / teile;
      const q = a0 + ((a1 - a0) * (i + 1)) / teile;
      const y0 = Math.min(unten(p), unten(q));
      const y1 = Math.max(oben(p), oben(q));
      const lagen = Math.max(1, Math.ceil((y1 - y0) / KACHEL - 1e-6));
      const u0 = (p % KACHEL + KACHEL) % KACHEL;
      const uv = (a: number, v: number) => uvVon(feld, Math.min(1, (u0 + a - p) / KACHEL), v);
      for (let j = 0; j < lagen; j += 1) {
        const yl = (a: number) => unten(a) + ((oben(a) - unten(a)) * j) / lagen;
        const yh = (a: number) => unten(a) + ((oben(a) - unten(a)) * (j + 1)) / lagen;
        const v = Math.min(1, (oben(p) - unten(p)) / lagen / KACHEL + 0.001);
        this.n.tri(auf(s, p, yl(p), t), auf(s, q, yl(q), t), auf(s, q, yh(q), t), uv(p, 0), uv(q, 0), uv(q, v), col);
        this.n.tri(auf(s, p, yl(p), t), auf(s, q, yh(q), t), auf(s, p, yh(p), t), uv(p, 0), uv(q, v), uv(p, v), col);
      }
    }
  }

  rechteck(s: Flaeche, a0: number, y0: number, a1: number, y1: number, feld: number, col: Farbe, t = 0): void {
    this.wand(s, a0, a1, () => y0, () => y1, feld, col, t);
  }

  /** Quader auf der Fläche, von `t0` bis `t1` vor der Wand. */
  quader(s: Flaeche, a0: number, y0: number, a1: number, y1: number, t0: number, t1: number, feld: number, col: Farbe): void {
    this.n.box(auf(s, (a0 + a1) / 2, (y0 + y1) / 2, (t0 + t1) / 2), [(s.u[0] * (a1 - a0)) / 2, 0, (s.u[2] * (a1 - a0)) / 2], [0, (y1 - y0) / 2, 0], [(s.f[0] * (t1 - t0)) / 2, 0, (s.f[2] * (t1 - t0)) / 2], feld, col, 'h');
  }

  /** Schräger Balken oder Stab in der Fläche von `(a0, y0)` nach `(a1, y1)`, `breit` stark, `vor` vor die Wand. */
  strich(s: Flaeche, a0: number, y0: number, a1: number, y1: number, breit: number, vor: number, feld: number, col: Farbe): void {
    const da = a1 - a0;
    const dy = y1 - y0;
    const l = Math.hypot(da, dy);
    const quer: V3 = [((-s.u[0] * dy) / l) * (breit / 2), (da / l) * (breit / 2), ((-s.u[2] * dy) / l) * (breit / 2)];
    this.n.box(auf(s, (a0 + a1) / 2, (y0 + y1) / 2, vor / 2), [(s.u[0] * da) / 2, dy / 2, (s.u[2] * da) / 2], quer, [(s.f[0] * vor) / 2, 0, (s.f[2] * vor) / 2], feld, col, 'h');
  }

  /** Regelmäßiges Vieleck in der Fläche (Scheibe), `t` vor der Wand. */
  scheibe(s: Flaeche, a: number, y: number, r: number, col: Farbe, t: number, ecken = 16): void {
    const uv = uvVon(FELD.putz, 0.5, 0.5);
    for (let i = 0; i < ecken; i += 1) {
      const w = (k: number) => auf(s, a + Math.cos((k / ecken) * Math.PI * 2) * r, y + Math.sin((k / ecken) * Math.PI * 2) * r, t);
      this.n.tri(auf(s, a, y, t), w(i), w(i + 1), uv, uv, uv, col);
    }
  }

  /** Pyramide über dem Rechteck bis zur Spitze (oder zum First zwischen `f0` und `f1`). */
  dach(x0: number, z0: number, x1: number, z1: number, y: number, f0: V3, f1: V3, feld: number, col: Farbe): void {
    const ecken: V3[] = [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]];
    // First entlang z (f0 südlich) oder entlang x (f0 westlich); gleiche Punkte ergeben eine Spitze.
    const entlangX = Math.abs(f1[0] - f0[0]) > Math.abs(f1[2] - f0[2]);
    const oben: V3[] = entlangX ? [f0, f1, f1, f0] : [f0, f0, f1, f1];
    for (let k = 0; k < 4; k += 1) {
      const a = ecken[k]!, b = ecken[(k + 1) % 4]!, c = oben[(k + 1) % 4]!, d = oben[k]!;
      const lang = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const hoch = Math.hypot((a[0] + b[0]) / 2 - (c[0] + d[0]) / 2, c[1] - y, (a[2] + b[2]) / 2 - (c[2] + d[2]) / 2);
      const na = Math.max(1, Math.round(lang / KACHEL)), nh = Math.max(1, Math.round(hoch / KACHEL));
      const p = (i: number, j: number): V3 => {
        const s = i / na, t = j / nh;
        const u: V3 = [a[0] + (b[0] - a[0]) * s, a[1], a[2] + (b[2] - a[2]) * s];
        const v: V3 = [d[0] + (c[0] - d[0]) * s, d[1] + (c[1] - d[1]) * s, d[2] + (c[2] - d[2]) * s];
        return [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t];
      };
      for (let i = 0; i < na; i += 1) for (let j = 0; j < nh; j += 1) this.n.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), feld, col);
    }
  }

  /** Eckquader: abwechselnd lange und kurze Steine an der senkrechten Kante `(x, z)`, nach innen (`sx`, `sz`). */
  eckquader(x: number, z: number, sx: number, sz: number, y0: number, y1: number): void {
    const hoch = 0.56;
    for (let y = y0, i = 0; y < y1 - 0.2; y += hoch, i += 1) {
      const lx = i % 2 ? 0.55 : 1.15;
      const lz = i % 2 ? 1.15 : 0.55;
      const h = Math.min(hoch, y1 - y) - 0.05;
      this.n.block(x + sx * (lx / 2 - 0.08), y, z + sz * (lz / 2 - 0.08), lx, h, lz, FELD.stein, QUADER);
    }
  }

  /** Archivolten und Gewände eines Spitzbogens: drei gestufte Ringe aus Werksteinen. */
  spitzbogen(s: Flaeche): void {
    for (const [ring, t] of [[0, 0.16], [1, 0.34], [2, 0.52]] as const) {
      const versatz = 0.2 + ring * 0.38;
      const r = M.radius + versatz - 0.2;
      const mitte = M.radius - M.bogenB;
      const ende = Math.acos(mitte / r);
      for (const sg of [-1, 1] as const) {
        const punkt = (w: number): [number, number] => [sg * (Math.cos(w) * r - mitte), M.kaempfer + Math.sin(w) * r];
        const schritte = 8;
        for (let i = 0; i < schritte; i += 1) {
          const [a0, y0] = punkt((ende * i) / schritte);
          const [a1, y1] = punkt((ende * (i + 1)) / schritte);
          this.strich(s, a0, y0, a1, y1, 0.34, t, FELD.stein, i % 2 ? STEIN : STEIN_2);
        }
        const [a] = punkt(0);
        this.quader(s, a - 0.17, 0, a + 0.17, M.kaempfer, 0, t, FELD.stein, STEIN);
      }
    }
  }

  /** Schmales Fenster mit Gewände. */
  schlitz(s: Flaeche, a: number, y: number, breit = 0.5, hoch = 0.4): void {
    this.quader(s, a - breit / 2 - 0.16, y - 0.16, a + breit / 2 + 0.16, y + hoch + 0.16, 0, 0.05, FELD.stein, QUADER);
    this.rechteck(s, a - breit / 2, y, a + breit / 2, y + hoch, FELD.putz, DUNKEL, 0.06);
  }

  /** Zifferblatt: rote Scheibe und zwölf weiße Stunden. Die Zeiger kommen aus `bauZeiger`, weil sie sich drehen. */
  uhr(s: Flaeche, a: number, y: number, r: number): void {
    this.scheibe(s, a, y, r, ROT, 0.16, 24);
    this.scheibe(s, a, y, r * 0.62, SCHIEFER, 0.17, 24);
    for (let i = 0; i < 12; i += 1) {
      const w = (i / 12) * Math.PI * 2;
      this.strich(s, a + Math.sin(w) * r * 0.68, y + Math.cos(w) * r * 0.68, a + Math.sin(w) * r * 0.93, y + Math.cos(w) * r * 0.93, r * 0.09, 0.19, FELD.putz, PUTZ);
    }
  }

  /** Stunden- und Minutenzeiger für `stunde:minute`, Winkel im Uhrzeigersinn ab der Zwölf. */
  zeiger(s: Flaeche, y: number, r: number, stunde: number, minute: number): void {
    const hand = (anteil: number, lang: number, breit: number, vor: number) => {
      const w = anteil * Math.PI * 2;
      const dx = Math.sin(w) * r, dy = Math.cos(w) * r;
      this.strich(s, -dx * 0.14, y - dy * 0.14, dx * lang, y + dy * lang, r * breit, vor, FELD.putz, GOLD);
    };
    hand(((stunde % 12) + minute / 60) / 12, 0.55, 0.11, 0.215);
    hand(minute / 60, 0.9, 0.07, 0.24);
    this.scheibe(s, 0, y, r * 0.1, GOLD, 0.25, 10);
  }

  /** Fenster mit Läden und Holzrahmen. */
  fenster(s: Flaeche, a: number, y: number, w: number, h: number, laden: Farbe): void {
    this.rechteck(s, a - w / 2, y, a + w / 2, y + h, FELD.glas, PUTZ, 0.05);
    for (const [p0, q0, p1, q1] of [[a - w / 2, y, a + w / 2, y + 0.07], [a - w / 2, y + h - 0.07, a + w / 2, y + h], [a - w / 2, y, a - w / 2 + 0.07, y + h], [a + w / 2 - 0.07, y, a + w / 2, y + h], [a - 0.03, y, a + 0.03, y + h]] as const)
      this.quader(s, p0, q0, p1, q1, 0, 0.1, FELD.putz, PUTZ);
    for (const sg of [-1, 1]) this.quader(s, a + sg * (w * 0.75) - w * 0.22, y, a + sg * (w * 0.75) + w * 0.22, y + h, 0, 0.09, FELD.putz, laden);
  }
}

/** Die vier Seiten eines Kastens um `(x, z)`: außen (+z), Ost, Stadt (−z), West. */
function seiten(x: number, z: number, hb: number, ht: number) {
  return {
    aussen: { o: [x, 0, z + ht], u: [1, 0, 0], f: [0, 0, 1] },
    ost: { o: [x + hb, 0, z], u: [0, 0, -1], f: [1, 0, 0] },
    stadt: { o: [x, 0, z - ht], u: [-1, 0, 0], f: [0, 0, -1] },
    west: { o: [x - hb, 0, z], u: [0, 0, 1], f: [-1, 0, 0] },
  } as const satisfies Record<string, Flaeche>;
}

/** Wand mit dem Durchgang: außen herum ganz, über der Öffnung nur das Bogenfeld. */
function torwand(b: Bauwerk, s: Flaeche, bis: number, halb: number, oeffnung: number, hoehe: (x: number) => number | null, col: Farbe): void {
  b.rechteck(s, -halb, 0, -oeffnung, bis, FELD.putz, col);
  b.rechteck(s, oeffnung, 0, halb, bis, FELD.putz, col);
  b.wand(s, -oeffnung, oeffnung, (a) => hoehe(Math.max(-oeffnung + 1e-4, Math.min(oeffnung - 1e-4, a)))!, () => bis, FELD.putz, col, 0, oeffnung / 6);
}

/** Wangen und Gewölbe eines Durchgangs von `z0` bis `z1`. */
function gang(b: Bauwerk, x: number, z0: number, z1: number, halb: number, kaempfer: number, hoehe: (x: number) => number | null): void {
  const teile = 12;
  const punkt = (i: number): [number, number] => {
    const a = -halb + (2 * halb * i) / teile;
    return [a, i === 0 || i === teile ? kaempfer : hoehe(a)!];
  };
  // West- und Ostwange (nach innen schauend).
  b.rechteck({ o: [x - halb, 0, z1], u: [0, 0, -1], f: [1, 0, 0] }, 0, 0, z1 - z0, kaempfer, FELD.stein, STEIN);
  b.rechteck({ o: [x + halb, 0, z0], u: [0, 0, 1], f: [-1, 0, 0] }, 0, 0, z1 - z0, kaempfer, FELD.stein, STEIN);
  const scheiben = Math.max(1, Math.round((z1 - z0) / KACHEL));
  for (let i = 0; i < teile; i += 1) {
    const [a0, y0] = punkt(i), [a1, y1] = punkt(i + 1);
    for (let k = 0; k < scheiben; k += 1) {
      const p = z0 + ((z1 - z0) * k) / scheiben, q = z0 + ((z1 - z0) * (k + 1)) / scheiben;
      b.n.quad([x + a0, y0, p], [x + a1, y1, p], [x + a1, y1, q], [x + a0, y0, q], FELD.stein, STEIN);
    }
  }
}

function turm(b: Bauwerk, x: number, z: number): void {
  const { turmB: hb, turmT: ht, fachwerk: fw, trauf } = M;
  const s = seiten(x, z, hb, ht);
  for (const t of [s.aussen, s.stadt]) torwand(b, t, fw, hb, M.bogenB, bogenHoehe, OCKER);
  for (const t of [s.ost, s.west]) b.rechteck(t, -ht, 0, ht, fw, FELD.putz, OCKER);
  gang(b, x, z - ht, z + ht, M.bogenB, M.kaempfer, bogenHoehe);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.eckquader(x + sx * hb, z + sz * ht, -sx, -sz, 0, fw);

  // Außenseite: Quadersockel mit ungleicher Oberkante, Spitzbogen, Wimperg, Medaillon, Kreuzblume.
  const a = s.aussen;
  b.rechteck(a, -hb, 0, -M.bogenB - 1, 6.2, FELD.stein, STEIN, 0.03);
  b.rechteck(a, M.bogenB + 1, 0, hb, 6.2, FELD.stein, STEIN, 0.03);
  b.wand(a, -M.bogenB - 1, M.bogenB + 1, (p) => bogenHoehe(p) ?? 0, () => 6.2, FELD.stein, STEIN, 0.03, 0.4);
  for (const [p, q] of [[-3.6, 6.8], [-2.4, 7.1], [2.2, 6.7], [3.5, 7.2]] as const) b.rechteck(a, p - 0.55, 6.2, p + 0.55, q, FELD.stein, STEIN, 0.03);
  b.spitzbogen(a);
  b.wand(a, -3.3, 0, () => 6.2, (p) => 6.2 + ((p + 3.3) / 3.3) * 2.6, FELD.stein, STEIN, 0.08, 0.55);
  b.wand(a, 0, 3.3, () => 6.2, (p) => 8.8 - (p / 3.3) * 2.6, FELD.stein, STEIN, 0.08, 0.55);
  for (const sg of [-1, 1]) {
    b.strich(a, sg * 3.9, 4.7, 0, 9, 0.36, 0.62, FELD.stein, GRAU);
    for (let i = 1; i < 8; i += 1) b.scheibe(a, sg * 3.9 * (1 - i / 8) + sg * 0.2, 4.7 + 4.3 * (i / 8) + 0.22, 0.13, GRAU, 0.4, 5);
    // Prellsteine am Durchgang.
    b.n.block(x + sg * (M.bogenB + 0.25), 0, z + ht + 0.5, 0.8, 0.55, 0.8, FELD.stein, GRAU);
  }
  b.scheibe(a, 0, 7.5, 0.85, GRAU, 0.2);
  b.scheibe(a, 0, 7.5, 0.65, STEIN, 0.22);
  for (const [p, q] of [[-0.24, 7.6], [0.24, 7.6], [0, 7.2]] as const) b.scheibe(a, p, q, 0.22, ROT, 0.24, 6);
  b.quader(a, -0.13, 8.8, 0.13, 10, 0, 0.3, FELD.stein, GRAU);
  b.scheibe(a, 0, 10, 0.72, GRAU, 0.28, 8);
  b.scheibe(a, 0, 10, 0.4, STEIN, 0.3, 8);
  // Gesims und Strebepfeiler mit Fialen.
  b.quader(a, -hb, 10.6, hb, 10.85, 0, 0.18, FELD.stein, QUADER);
  for (const sg of [-1, 1]) {
    const px = x + sg * (hb - 0.25);
    b.n.block(px, 0, z + ht + 0.45, 1.25, 6.4, 1.3, FELD.stein, QUADER);
    b.n.block(px, 6.4, z + ht + 0.45, 1.45, 0.25, 1.5, FELD.stein, GRAU);
    b.n.block(px, 6.65, z + ht + 0.25, 1.05, 4.2, 0.85, FELD.stein, QUADER);
    b.n.block(px, 10.85, z + ht + 0.25, 1.2, 0.22, 1, FELD.stein, GRAU);
    const spitze: V3 = [px, 13.4, z + ht + 0.15];
    b.dach(px - 0.5, z + ht - 0.2, px + 0.5, z + ht + 0.65, 11.07, spitze, spitze, FELD.stein, GRAU);
  }
  b.quader(a, -1.5, 13.1, 1.5, 16.1, 0, 0.12, FELD.putz, SCHIEFER);
  b.uhr(a, 0, UHREN.aussen.y, UHREN.aussen.r);
  b.schlitz(a, 0, 12.2, 0.9, 0.35);
  for (const y of [17.6, 20.4]) b.schlitz(a, 0, y);
  for (const t of [s.ost, s.west]) for (const [p, y] of [[-1.6, 12], [1.6, 15.4], [-1.6, 18.6]] as const) b.schlitz(t, p, y);

  stadtseite(b, s.stadt);

  // Vorkragendes Fachwerkgeschoss.
  const vor = 0.55;
  const oben = seiten(x, z, hb + vor, ht + vor);
  b.n.block(x, fw - 0.25, z, 2 * (hb + vor) - 0.1, 0.25, 2 * (ht + vor) - 0.1, FELD.holz, HOLZ);
  for (const [t, halb] of [[oben.aussen, hb + vor], [oben.stadt, hb + vor], [oben.ost, ht + vor], [oben.west, ht + vor]] as const) {
    b.rechteck(t, -halb, fw, halb, trauf, FELD.putz, PUTZ);
    for (const [y0, y1] of [[fw, fw + 0.26], [fw + 1.25, fw + 1.42], [trauf - 0.3, trauf]] as const) b.quader(t, -halb, y0, halb, y1, 0, 0.09, FELD.holz, HOLZ);
    const felder = Math.max(5, Math.round((2 * halb) / 1.15));
    const bb = (2 * halb) / felder;
    for (let i = 0; i <= felder; i += 1) {
      const p = Math.max(-halb, Math.min(halb - 0.18, -halb + i * bb - 0.09));
      b.quader(t, p, fw, p + 0.18, trauf, 0, 0.08, FELD.holz, HOLZ);
    }
    for (let i = 0; i < felder; i += 1) {
      const p = -halb + i * bb, q = p + bb;
      // Unten Andreaskreuze und Streben, oben Fenster mit roten Läden.
      b.strich(t, p, fw + 0.2, q, fw + 1.3, 0.13, 0.07, FELD.holz, HOLZ);
      if (i % 2 === 0) b.strich(t, q, fw + 0.2, p, fw + 1.3, 0.13, 0.07, FELD.holz, HOLZ);
      if (i % 2 === 1) b.fenster(t, p + bb / 2, fw + 1.65, bb * 0.42, 1.1, ROT);
      else {
        b.strich(t, p, fw + 1.4, p + bb / 2, trauf - 0.2, 0.12, 0.07, FELD.holz, HOLZ);
        b.strich(t, q, fw + 1.4, q - bb / 2, trauf - 0.2, 0.12, 0.07, FELD.holz, HOLZ);
      }
    }
  }

  // Walmdach mit kurzem First, darauf das Glockentürmchen mit grünem Helm und Wetterfahne.
  const ub = hb + vor + 0.45, ut = ht + vor + 0.45;
  b.n.block(x, trauf - 0.05, z, 2 * ub - 0.15, 0.22, 2 * ut - 0.15, FELD.holz, HOLZ);
  b.dach(x - ub, z - ut, x + ub, z + ut, trauf + 0.15, [x - 0.8, M.first, z], [x + 0.8, M.first, z], FELD.dach, DACH);
  for (const dx of [-0.55, 0.55]) for (const dz of [-0.55, 0.55]) b.n.block(x + dx, M.first - 0.5, z + dz, 0.16, 2.2, 0.16, FELD.holz, HOLZ);
  b.n.block(x, M.first - 0.5, z, 1.35, 0.8, 1.35, FELD.holz, HOLZ);
  b.n.block(x, M.first + 0.65, z, 0.5, 0.6, 0.5, FELD.putz, GOLD);
  b.n.block(x, M.first + 1.7, z, 1.5, 0.16, 1.5, FELD.putz, GRUEN);
  const helm: V3 = [x, M.spitze - 1.4, z];
  b.dach(x - 0.85, z - 0.85, x + 0.85, z + 0.85, M.first + 1.86, helm, helm, FELD.putz, GRUEN);
  b.n.block(x, M.spitze - 1.6, z, 0.07, 1.6, 0.07, FELD.putz, DUNKEL);
  b.n.block(x, M.spitze - 0.9, z, 0.24, 0.24, 0.24, FELD.putz, GOLD);
  b.n.block(x + 0.3, M.spitze - 0.4, z, 0.55, 0.3, 0.04, FELD.putz, GOLD);
}

/** Die Stadtseite: Spitzbogen unten, darüber die hohe Fachwerkwand im Spitzbogenfeld mit dem zweiten Zifferblatt. */
function stadtseite(b: Bauwerk, s: Flaeche): void {
  b.spitzbogen(s);
  b.quader(s, -M.turmB, 7.05, M.turmB, 7.3, 0, 0.2, FELD.stein, QUADER);
  const halb = 2.9, unten = 7.3, kaempfer = 17.6, radius = 4.4;
  const rand = (a: number) => kaempfer + Math.sqrt(Math.max(0, radius ** 2 - (Math.abs(a) + radius - halb) ** 2));
  b.wand(s, -halb, 0, () => unten, rand, FELD.putz, PUTZ, 0.03, halb / 7);
  b.wand(s, 0, halb, () => unten, rand, FELD.putz, PUTZ, 0.03, halb / 7);
  // Rahmen.
  for (const sg of [-1, 1]) {
    b.quader(s, sg * halb - 0.14, unten, sg * halb + 0.14, kaempfer, 0, 0.12, FELD.holz, HOLZ);
    for (let i = 0; i < 7; i += 1) {
      const p = sg * halb * (1 - i / 7), q = sg * halb * (1 - (i + 1) / 7);
      b.strich(s, p, rand(p), q, rand(q), 0.26, 0.12, FELD.holz, HOLZ);
    }
  }
  // Ständer und Riegel.
  for (let i = -2; i <= 2; i += 1) {
    const p = i * (halb / 3);
    b.quader(s, p - 0.08, unten, p + 0.08, rand(p), 0, 0.08, FELD.holz, HOLZ);
  }
  for (const y of [unten + 0.1, 8.7, 10, 11.5, 13, 14.5, 16, 17.5, 19, 20.2]) {
    let w: number = halb;
    while (w > 0.2 && rand(w) < y) w -= 0.1;
    b.quader(s, -w, y - 0.08, w, y + (y === 13 || y === 17.5 ? 0.18 : 0.08), 0, 0.09, FELD.holz, HOLZ);
  }
  // Streben im oberen Drittel, kleine Fenster in der Mitte.
  for (const sg of [-1, 1]) {
    for (const [y0, y1] of [[14.5, 16], [16, 17.5]] as const) b.strich(s, 0, y0, sg * (halb / 3) * 2, y1, 0.12, 0.07, FELD.holz, HOLZ);
    b.strich(s, sg * (halb / 3) * 2, 17.6, sg * 0.1, 20.2, 0.12, 0.07, FELD.holz, HOLZ);
    for (const y of [11.75, 13.4, 14.9, 18]) b.rechteck(s, sg * 0.5 - 0.26, y, sg * 0.5 + 0.26, y + 0.62, FELD.glas, PUTZ, 0.06);
  }
  b.scheibe(s, 0, 9.4, 1.05, PUTZ, 0.14, 24);
  b.uhr(s, 0, UHREN.stadt.y, UHREN.stadt.r);
}

/** Torhäuschen neben dem Turm, `sg` −1 westlich, +1 östlich. */
function haeuschen(b: Bauwerk, x: number, z: number, sg: -1 | 1): void {
  const halb = (M.hausB - M.turmB) / 2;
  const mx = x + sg * (M.turmB + halb);
  const tor = x + sg * M.tuerMitte;
  const h = M.hausTrauf;
  const s = seiten(mx, z, halb, M.hausT);
  for (const [t, richtung] of [[s.aussen, 1], [s.stadt, -1]] as const) {
    const m = (tor - mx) * richtung;
    const w: Flaeche = { o: [tor, 0, t.o[2]], u: t.u, f: t.f };
    const links = -halb - m, rechts = halb - m;
    b.rechteck(w, links, 0, -M.tuerB, h, FELD.putz, OCKER_HAUS);
    b.rechteck(w, M.tuerB, 0, rechts, h, FELD.putz, OCKER_HAUS);
    b.wand(w, -M.tuerB, M.tuerB, (a) => tuerHoehe(Math.max(-M.tuerB + 1e-3, Math.min(M.tuerB - 1e-3, a)))!, () => h, FELD.putz, OCKER_HAUS, 0, M.tuerB / 6);
    for (let i = 0; i < 10; i += 1) {
      const p = -M.tuerB + (M.tuerB * i) / 5, q = p + M.tuerB / 5;
      const y = (a: number) => tuerHoehe(a) ?? M.tuerKaempfer;
      b.strich(w, p, y(p), q, y(q), 0.3, 0.14, FELD.stein, STEIN);
    }
    for (const q of [-M.tuerB, M.tuerB]) b.quader(w, q - 0.17, 0, q + 0.17, M.tuerKaempfer, 0, 0.14, FELD.stein, STEIN);
    for (const a of [-1.2, 0, 1.2]) b.fenster(w, a, 4.2, 0.62, 1.1, LADEN);
  }
  gang(b, tor, z - M.hausT, z + M.hausT, M.tuerB, M.tuerKaempfer, tuerHoehe);
  // Stirnseite am Mauerring.
  const stirn = sg > 0 ? s.ost : s.west;
  b.rechteck(stirn, -M.hausT, 0, M.hausT, h, FELD.putz, OCKER_HAUS);
  const x0 = mx - halb - (sg > 0 ? 0 : 0.35), x1 = mx + halb + (sg > 0 ? 0.35 : 0);
  b.dach(x0, z - M.hausT - 0.45, x1, z + M.hausT + 0.45, h, [x0 + (sg < 0 ? 1.6 : 0), h + 3.2, z], [x1 - (sg > 0 ? 1.6 : 0), h + 3.2, z], FELD.dach, PUTZ);
}

/** Das ganze Tor mit der Mitte des Durchgangs bei `(x, z)`, Außenseite nach Süden. */
export function bauTor(x: number, z: number): Netz {
  const b = new Bauwerk();
  turm(b, x, z);
  haeuschen(b, x, z, -1);
  haeuschen(b, x, z, 1);
  return b.n;
}

/** Die Zeiger beider Uhren, als eigenes Netz, damit sie sich ohne das ganze Tor neu stellen lassen. */
export function bauZeiger(x: number, z: number, stunde: number, minute: number): Netz {
  const b = new Bauwerk();
  const s = seiten(x, z, M.turmB, M.turmT);
  b.zeiger(s.aussen, UHREN.aussen.y, UHREN.aussen.r, stunde, minute);
  b.zeiger(s.stadt, UHREN.stadt.y, UHREN.stadt.r, stunde, minute);
  return b.n;
}

const BERLIN = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Wie spät es in Deutschland ist (Sommer- und Winterzeit eingerechnet). */
export function deutscheZeit(ms: number): { stunde: number; minute: number } {
  const teile = BERLIN.formatToParts(ms);
  const wert = (art: 'hour' | 'minute') => Number(teile.find((t) => t.type === art)!.value);
  return { stunde: wert('hour'), minute: wert('minute') };
}

/** Feste Teile: Pfeiler links und rechts der drei Durchgänge, Strebepfeiler. */
export function torBlocker(x: number, z: number, from: string): Blocker[] {
  const kasten = (a: number, c: number, z0: number, z1: number, hoch: number): Blocker => ({ x0: x + Math.min(a, c), x1: x + Math.max(a, c), z0: z + z0, z1: z + z1, y0: 0, y1: hoch, from });
  return [-1, 1].flatMap((sg) => [
    kasten(sg * M.bogenB, sg * M.turmB, -M.turmT, M.turmT, M.trauf),
    kasten(sg * (M.turmB - 0.9), sg * (M.turmB + 0.4), M.turmT, M.turmT + 1.1, 11),
    kasten(sg * M.turmB, sg * (M.tuerMitte - M.tuerB), -M.hausT, M.hausT, M.hausTrauf),
    kasten(sg * (M.tuerMitte + M.tuerB), sg * M.hausB, -M.hausT, M.hausT, M.hausTrauf),
  ]);
}

/** Was über den Durchgängen hängt: Davor bleibt die Kamera. */
export function torUeberhang(x: number, z: number): Decke[] {
  return [
    { x0: x - M.bogenB, x1: x + M.bogenB, z0: z - M.turmT, z1: z + M.turmT, von: 4.4, bis: M.trauf },
    ...[-1, 1].map((sg): Decke => ({ x0: x + sg * M.tuerMitte - M.tuerB, x1: x + sg * M.tuerMitte + M.tuerB, z0: z - M.hausT, z1: z + M.hausT, von: 3.5, bis: M.hausTrauf + 2 })),
  ];
}

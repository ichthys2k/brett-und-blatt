/*
 * Die Netze der vier übrigen Teilorte: Poltringen (Wasserschloss, Mühle, Steinbrücke, Stephanuskirche), Reusten
 * (Kirchberg mit gelben Kalkwänden, Kellertüren, Ruine Kräheneck), Altingen (Beete, Bienen, Gipsbruch) und Breitenholz
 * (Holzwerker, Ruine Müneck, Sammelstube). Maße in `ammerauen.ts`, Lage in `geo/ammerauen.ts`. Rein, ohne three und DOM.
 */
import { BEETE, BIENEN, GIPSBRUCH, HOLZSTAPEL, KELLER, KIRCHBERG, MUEHLE_POLTRINGEN, RUINEN, SAMMELSTUBE, SCHUPPEN, STEPHANUS, WASSERSCHLOSS } from './ammerauen';
import { kirche, type AmmerGruppe, type AmmerOrtId } from './ammerauenNetz';
import { GLUT, HOLZ, HOLZ_HELL, Netz, STEIN, type P } from './ammerNetzBasis';
import { BRUECKEN } from './geo/bruecken';
import { brueckenStuecke, BRUECKE_HALB } from './bruecke';
import { felsNetz } from './felsen/form';
import { wiesenFarbe } from './gelaende';
import { hash2 } from './rng';

type Boden = (x: number, z: number) => number;

/** Wasserfläche als flaches Rechteck. */
const wasser = (n: Netz, x0: number, z0: number, x1: number, z1: number, y: number) => n.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], '#4d8fb8');

/** Wasserschloss im viereckigen Teich mit Steinrand und Holzsteg; vier runde Ecktürme. */
function wasserschloss(n: Netz, licht: Netz): void {
  const { x, z, y, insel, teich, steg } = WASSERSCHLOSS;
  const o = y + 0.08;
  wasser(n, x - teich, z - teich, x + teich, z - insel, o);
  wasser(n, x - teich, z + insel, x + teich, z + teich, o);
  wasser(n, x - teich, z - insel, x - insel, z + insel, o);
  wasser(n, x + insel, z - insel, x + teich, z + insel, o);
  for (const [a, b, c, d] of [[-teich - 0.5, -teich - 0.5, teich + 0.5, -teich], [-teich - 0.5, teich, -steg, teich + 0.5], [steg, teich, teich + 0.5, teich + 0.5], [-teich - 0.5, -teich, -teich, teich], [teich, -teich, teich + 0.5, teich]] as const) {
    n.box(x + a, y - 0.3, z + b, x + c, y + 0.3, z + d, STEIN);
  }
  n.box(x - steg, y + 0.05, z + insel, x + steg, y + 0.22, z + teich + 0.6, HOLZ_HELL);
  const [wand, ziegel] = ['#efe3c6', '#a8473a'];
  n.box(x - 4, y - 0.3, z - 4, x + 4, y + 6, z + 2.5, wand);
  n.satteldach(x - 4, z - 4, x + 4, z + 2.5, y + 6, 3.2, ziegel, wand);
  for (const [tx, tz] of [[-4, -4], [4, -4], [-4, 2.5], [4, 2.5]] as const) {
    n.kegel(x + tx, y - 0.3, z + tz, 1.3, y + 7.4, 1.3, 8, wand, false);
    n.kegel(x + tx, y + 7.4, z + tz, 1.65, y + 10.2, 0, 8, '#54606e', false);
  }
  n.box(x - 0.8, y, z + 2.5, x + 0.8, y + 2.4, z + 2.62, HOLZ);
  for (const hoch of [1.4, 4]) for (const dx of [-2.3, 1.6]) licht.box(x + dx, y + hoch, z + 2.48, x + dx + 0.7, y + hoch + 1, z + 2.56, GLUT);
}

/** Mühlenhaus am Ufer; das Rad dreht sich in der Bühne. */
function muehle(n: Netz, licht: Netz): void {
  const { x, z, y, w, d } = MUEHLE_POLTRINGEN.haus;
  const wand = '#e9dcc0';
  n.box(x - w / 2, y - 1.6, z - d / 2, x + w / 2, y + 4.4, z + d / 2, wand);
  n.satteldach(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + 4.4, 3, '#7d3f2e', wand);
  for (const hoch of [1.1, 3]) for (const dx of [-2.4, 1.6]) licht.box(x + dx, y + hoch, z + d / 2 - 0.02, x + dx + 0.8, y + hoch + 0.9, z + d / 2 + 0.06, GLUT);
  n.box(x - 0.6, y, z + d / 2, x + 0.6, y + 2.2, z + d / 2 + 0.12, HOLZ);
  // Mühlsteine neben der Tür.
  n.kegel(x - w / 2 - 0.8, y - 0.1, z + 2, 0.9, y + 0.35, 0.9, 10, STEIN);
}

/** Zweibogige Steinbrücke über die Ammer, auf den Maßen der Brücke (`geo/bruecken.ts`). */
function bruecke(n: Netz): void {
  const b = BRUECKEN.find((o) => o.id === 'poltringen');
  if (!b) return;
  for (const s of brueckenStuecke(b)) n.box(s.z - s.lang / 2, s.oben - 0.45, b.z - BRUECKE_HALB, s.z + s.lang / 2, s.oben, b.z + BRUECKE_HALB, STEIN, true);
  const oben = 0.75;
  for (const seite of [-1, 1]) {
    const z = b.z + seite * BRUECKE_HALB;
    // Brüstung und darunter zwei Bögen.
    n.box(b.x - b.mitteHalb, oben, z - 0.2, b.x + b.mitteHalb, oben + 0.8, z + 0.2, '#a89c86');
    for (const mitte of [-5, 5]) {
      const bogen = (i: number): [number, number] => [b.x + mitte - Math.cos((i / 8) * Math.PI) * 4.4, -1.9 + Math.sin((i / 8) * Math.PI) * 1.9];
      for (let i = 0; i < 8; i += 1) {
        const [[ax, ay], [bx, by]] = [bogen(i), bogen(i + 1)];
        const q: [P, P, P, P] = [[ax, ay, z], [bx, by, z], [bx, oben - 0.4, z], [ax, oben - 0.4, z]];
        if (seite > 0) n.quad(...q, STEIN);
        else n.quad(q[3], q[2], q[1], q[0], STEIN);
      }
    }
  }
  for (const dx of [-b.mitteHalb + 0.4, 0, b.mitteHalb - 0.4]) n.box(b.x + dx - 0.7, -2.6, b.z - BRUECKE_HALB, b.x + dx + 0.7, oben - 0.4, b.z + BRUECKE_HALB, '#a89c86');
}

/**
 * Die Kalkwand am Kirchberg: gebankte Schichten mit Simsen, unregelmäßiger Krone und Flucht; an den Enden taucht
 * sie in den Grashang. Fels ins feste Netz, die Grasschulter ins Grasnetz (Stoff wie der Boden), kein Aufruf mehr.
 */
function kalkfels(n: Netz, gras: Netz): void {
  const { x0, x1, wand, y } = KIRCHBERG;
  const spalten = Math.ceil((x1 - x0) / (n.schlicht ? 3.6 : 2.3));
  const anteile = [0, 0.2, 0.34, 0.6, 0.76, 1];
  const vorsprung = [0.9, 0.55, 0.35, 0.05, -0.25];
  const toene = ['#c1a971', '#dcc795', '#ccb37b', '#e5d4a8', '#d3bd87'];
  const sanft = (t: number) => t * t * (3 - 2 * t);
  // Je Spaltengrenze: Höhen der Schichtfugen und Flucht jeder Schicht.
  // Sanftes Rauschen über mehrere Spalten: Bänke liegen waagrecht und brechen nur stellenweise.
  const welle = (seed: number, i: number, lauf: number) => hash2(seed, Math.floor(i / lauf), 0) * (1 - (i % lauf) / lauf) + hash2(seed, Math.floor(i / lauf) + 1, 0) * ((i % lauf) / lauf);
  const stuetzen = Array.from({ length: spalten + 1 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / spalten + (i > 0 && i < spalten ? (hash2(8880, i, 0) - 0.5) * 1.1 : 0);
    const ende = sanft(Math.min(1, Math.min(x - x0, x1 - x) / 8.5));
    const krone = y - 0.1 - welle(8881, i, 3) * 2.3 - hash2(8889, i, 0) * 0.7;
    const oben = 3.15 + (krone - 3.15) * ende;
    const tuer = KELLER.some((t) => Math.abs(x - t) < 2.6);
    // Die Fugen liegen auf festen Höhen; die Krone schneidet sie ab.
    const fugen = anteile.map((a, j) => (j === 0 ? 2.5 : j === 5 ? oben : Math.min(oben, 3 + (y - 3) * a + (welle(8882 + j * 7, i, 5) - 0.5) * 0.7 + (hash2(8890, Math.floor(i / 6), j) > 0.6 ? 0.35 : 0))));
    const flucht = vorsprung.map((v, j) => {
      const frei = wand + v + (hash2(8883, i, j) - 0.5) * 1.1 + (hash2(8884, Math.floor(i / 3), 0) - 0.5) * 1.4;
      // Um die Kellertüren eben, damit Rahmen und Tür davor stehen.
      return tuer && j < 3 ? wand + 0.45 : frei - (1 - ende) * 0.5;
    });
    return { x, oben, fugen, flucht };
  });
  for (let i = 0; i < spalten; i += 1) {
    const [a, b] = [stuetzen[i]!, stuetzen[i + 1]!];
    for (let j = 0; j < 5; j += 1) {
      // Die Farbe läuft mit der Schicht und wechselt nur stellenweise.
      const ton = toene[(j + (hash2(8885, Math.floor(i / 4), j) > 0.7 ? 2 : 0)) % toene.length]!;
      n.quad([a.x, a.fugen[j]!, a.flucht[j]!], [b.x, b.fugen[j]!, b.flucht[j]!], [b.x, b.fugen[j + 1]!, b.flucht[j]!], [a.x, a.fugen[j + 1]!, a.flucht[j]!], ton);
      if (j < 4) n.quad([a.x, a.fugen[j + 1]!, a.flucht[j]!], [b.x, b.fugen[j + 1]!, b.flucht[j]!], [b.x, b.fugen[j + 1]!, b.flucht[j + 1]!], [a.x, a.fugen[j + 1]!, a.flucht[j + 1]!], '#e3d3ac');
    }
    // Grasschulter von der Felskrone zur Hochfläche.
    const profil = (s: (typeof stuetzen)[number]): P[] => [
      [s.x, s.oben, s.flucht[4]!],
      [s.x, s.oben + (y + 0.05 - s.oben) * 0.65, wand - 2.2],
      [s.x, y + 0.05, wand - 4.1],
    ];
    const [pa, pb] = [profil(a), profil(b)];
    for (let k = 0; k < 2; k += 1) wiese(gras, [pa[k]!, pb[k]!, pb[k + 1]!, pa[k + 1]!]);
    // Überhängende Grasbüschel an der Kante.
    if (!n.schlicht && hash2(8886, i, 0) > 0.35) n.kegel((a.x + b.x) / 2, (a.oben + b.oben) / 2 - 0.15, (a.flucht[4]! + b.flucht[4]!) / 2, 0.55, (a.oben + b.oben) / 2 + 0.22, 0, 5, '#5f9a3e', false);
  }
  // Stirnseiten schließen.
  for (const [s, west] of [[stuetzen[0]!, true], [stuetzen[spalten]!, false]] as const) {
    const zs = [s.flucht[0]!, wand - 2.2, wand - 4.1];
    const ys = [s.oben, s.oben + (y + 0.05 - s.oben) * 0.65, y + 0.05];
    for (let k = 0; k < 2; k += 1) {
      const q: [P, P, P, P] = [[s.x, 2.5, zs[k + 1]!], [s.x, 2.5, zs[k]!], [s.x, ys[k]!, zs[k]!], [s.x, ys[k + 1]!, zs[k + 1]!]];
      // Beleuchtet wie der Hang daneben, sonst steht die Stirn als dunkle Kante im Gras.
      wiese(gras, west ? q : [q[1], q[0], q[3], q[2]], [0, 0.75, 0.66]);
    }
  }
  // Abgebrochene Brocken am Fuß.
  for (let i = 0; i < (n.schlicht ? 6 : 14); i += 1) {
    const x = x0 + 3 + hash2(8887, i, 0) * (x1 - x0 - 6);
    if (KELLER.some((t) => Math.abs(x - t) < 2.6)) continue;
    brocken(n, x, 2.85, wand + 1.3 + hash2(8887, i, 1) * 1.8, 0.6 + hash2(8887, i, 2) ** 2 * 1.5, i);
  }
}

/** Ein Viereck mit dem Gras des Geländes, gegen den Uhrzeigersinn von außen. */
function wiese(gras: Netz, [a, b, c, d]: readonly [P, P, P, P], normale?: P): void {
  for (const [p, q, r] of [[a, b, c], [a, c, d]] as const) {
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const;
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]] as const;
    const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const l = Math.hypot(...m);
    if (l < 1e-6) continue;
    for (const e of [p, q, r]) gras.ecke(e, normale ?? [m[0] / l, m[1] / l, m[2] / l], wiesenFarbe(e[0], e[2], e[1]));
  }
}

/** Ein Kalkbrocken aus den Felsformen (20 Dreiecke), halb im Boden. */
function brocken(n: Netz, x: number, y: number, z: number, g: number, variante: number): void {
  const f = felsNetz({ form: 'brocken', stufe: 0, farbe: variante % 3 ? [188, 166, 120] : [166, 146, 108], moos: 0.3, variante });
  for (let i = 0; i < f.positions.length; i += 3) {
    n.ecke(
      [x + f.positions[i]! * g * 1.3, y + f.positions[i + 1]! * g * 0.8, z + f.positions[i + 2]! * g],
      [f.normals[i]!, f.normals[i + 1]!, f.normals[i + 2]!],
      [f.colors[i]! ** 2.2, f.colors[i + 1]! ** 2.2, f.colors[i + 2]! ** 2.2],
    );
  }
}

/** Steinbruchwand: gebankter Fels in drei Tönen, nach Süden. */
function wand(n: Netz, s: { x0: number; x1: number; wand: number; y: number }, farben: readonly [string, string, string], seed: number): void {
  const breit = n.schlicht ? 6 : 3.5;
  const k = Math.ceil((s.x1 - s.x0) / breit);
  const w = (s.x1 - s.x0) / k;
  const hoch = (s.y - 3) / 3;
  for (let i = 0; i < k; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      const vor = 0.7 * hash2(seed, i, j) - j * 0.25;
      n.box(s.x0 + i * w, j === 0 ? 2.5 : 3 + j * hoch, s.wand - 3.4, s.x0 + (i + 1) * w, 3 + (j + 1) * hoch + (j === 2 ? 0.25 : 0), s.wand + vor, farben[Math.floor(hash2(seed + 1, i, j) * 3)]!);
    }
  }
}

function reusten(n: Netz, licht: Netz, gras: Netz, boden: Boden): void {
  kalkfels(n, gras);
  const z = KIRCHBERG.wand + 0.75;
  for (const x of KELLER) {
    // Rundbogentür in der Felswand, Sandsteinrahmen.
    n.scheibe(x, 4.9, z, 1.45, '#d9c9a0', 0, 12);
    n.box(x - 1.45, 3, z - 0.4, x + 1.45, 4.9, z - 0.01, '#d9c9a0');
    n.scheibe(x, 4.9, z + 0.02, 1.1, '#5a3a24', 0, 12);
    n.box(x - 1.1, 3, z, x + 1.1, 4.9, z + 0.03, '#5a3a24');
    licht.scheibe(x, 5.2, z + 0.05, 0.22, GLUT, 0, 8);
  }
  // Geländer und Bank an der Kante: die Aussicht.
  const rand = KIRCHBERG.wand - 3.9;
  for (let x = KIRCHBERG.x0; x <= KIRCHBERG.x1; x += n.schlicht ? 6 : 2.5) n.box(x - 0.07, KIRCHBERG.y - 0.2, rand - 0.07, x + 0.07, KIRCHBERG.y + 1, rand + 0.07, HOLZ);
  n.box(KIRCHBERG.x0, KIRCHBERG.y + 0.85, rand - 0.06, KIRCHBERG.x1, KIRCHBERG.y + 1, rand + 0.06, HOLZ);
  n.box(-1858, KIRCHBERG.y + 0.4, -1875.4, -1855, KIRCHBERG.y + 0.52, -1874.6, HOLZ_HELL);
  for (const x of [-1857.6, -1855.4]) n.box(x - 0.1, KIRCHBERG.y - 0.1, -1875.3, x + 0.1, KIRCHBERG.y + 0.4, -1874.7, HOLZ);
  ruinen(n, boden, (x) => x < -1700);
}

/** Mauerreste mit ausgebrochener Krone; überwachsen, wo `gruen`. */
function ruinen(n: Netz, boden: Boden, welche: (x: number) => boolean, gruen = false): void {
  RUINEN.forEach(([x, z, w, d, h], i) => {
    if (!welche(x)) return;
    const b = boden(x, z);
    n.box(x - w / 2, b - 0.5, z - d / 2, x + w / 2, b + h * 0.7, z + d / 2, '#b3a68c');
    // Zinnenreste an den Enden.
    const lang = w >= d;
    for (const t of [-0.4, 0.05, 0.38]) {
      const [mx, mz] = lang ? [x + t * w, z] : [x, z + t * d];
      n.box(mx - (lang ? w * 0.09 : w / 2), b + h * 0.7, mz - (lang ? d / 2 : d * 0.09), mx + (lang ? w * 0.09 : w / 2), b + h * (0.8 + 0.3 * hash2(8872, i, Math.round(t * 10))), mz + (lang ? d / 2 : d * 0.09), '#a59880');
    }
    if (gruen) for (const t of [-0.3, 0.3]) n.ball(x + (lang ? t * w : w / 2), b + h * 0.55, z + (lang ? d / 2 : t * d), 1, 0.9, '#3f7d35', 5, 3);
  });
}

function altingen(n: Netz, boden: Boden): void {
  // Gemüsebeete in Reihen.
  BEETE.forEach(([x0, z0, x1, z1], nr) => {
    for (let z = z0, j = 0; z + 1.4 <= z1; z += 3, j += 1) {
      const y = boden((x0 + x1) / 2, z);
      n.box(x0, y - 0.2, z, x1, y + 0.16, z + 1.4, '#6b4a32');
      const sorte = ['#4f8f3a', '#7fb048', '#d98a2c', '#3f7a4a', '#b8564c'][(j + nr) % 5]!;
      if (n.schlicht) n.box(x0 + 0.3, y + 0.16, z + 0.4, x1 - 0.3, y + 0.42, z + 1, sorte);
      else for (let x = x0 + 0.5; x < x1 - 0.3; x += 1.1) n.kegel(x, y + 0.12, z + 0.7, 0.38, y + 0.6, 0, 4, sorte);
    }
  });
  BIENEN.forEach(([x, z], i) => {
    const y = boden(x, z);
    n.box(x - 0.45, y, z - 0.45, x + 0.45, y + 0.9, z + 0.45, ['#e8c85a', '#7fa8c8', '#d98a6a'][i % 3]!);
    n.box(x - 0.55, y + 0.9, z - 0.55, x + 0.55, y + 1.05, z + 0.55, HOLZ);
    n.box(x - 0.2, y + 0.2, z + 0.45, x + 0.2, y + 0.3, z + 0.48, '#3a3430');
  });
  wand(n, GIPSBRUCH, ['#f1efe8', '#e2ded2', '#fbfaf6'], 8873);
}

function breitenholz(n: Netz, licht: Netz, boden: Boden): void {
  for (const s of SCHUPPEN) {
    const [x0, x1, z0, z1] = [s.x - s.w / 2, s.x + s.w / 2, s.z - s.d / 2, s.z + s.d / 2];
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) n.box(x - 0.18, 2.8, z - 0.18, x + 0.18, 5.6, z + 0.18, HOLZ);
    n.satteldach(x0, z0, x1, z1, 5.6, 1.8, '#8d5a36', HOLZ_HELL);
    n.box(x0, 2.8, z0, x1, 5.2, z0 + 0.2, HOLZ_HELL);
    // Werkbank.
    n.box(s.x - 2, 3.8, z0 + 0.6, s.x + 2, 4, z0 + 1.6, HOLZ_HELL, true);
    for (const x of [s.x - 1.8, s.x + 1.8]) n.box(x - 0.1, 3, z0 + 0.7, x + 0.1, 3.8, z0 + 1.5, HOLZ);
  }
  for (const [x, z] of HOLZSTAPEL) {
    for (let j = 0; j < 3; j += 1) {
      for (let i = 0; i < 3 - j; i += 1) {
        const [dz, dy] = [(i - (2 - j) / 2) * 0.56, 0.27 + j * 0.46];
        n.box(x - 2, 3 + dy - 0.26, z + dz - 0.26, x + 2, 3 + dy + 0.26, z + dz + 0.26, (i + j) % 2 ? '#8a5c38' : '#9c6c42');
      }
    }
  }
  sammelstube(n, licht);
  ruinen(n, boden, (x) => x > -1700, true);
}

/** Ein offener Laden voller Kuriositäten: Regale, Globus, Fernrohr, Kristalle, ein Riesenschneckenhaus. */
function sammelstube(n: Netz, licht: Netz): void {
  const { x, z, y, w, d, wand } = SAMMELSTUBE;
  const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
  n.box(x0, y - 0.2, z0, x1, y + 0.08, z1, '#8a5c38');
  n.box(x0, y, z0, x1, y + wand, z0 + 0.25, '#ecdcb6');
  for (const s of [x0, x1 - 0.25]) n.box(s, y, z0, s + 0.25, y + wand, z1, '#ecdcb6');
  for (const s of [x0 + 0.12, x1 - 0.12]) n.box(s - 0.14, y, z1 - 0.14, s + 0.14, y + wand, z1 + 0.14, HOLZ);
  n.satteldach(x0, z0, x1, z1, y + wand, 2.2, '#7d3f2e', '#ecdcb6');
  for (const hoch of [1, 1.9]) {
    n.box(x0 + 0.5, y + hoch, z0 + 0.25, x1 - 0.5, y + hoch + 0.1, z0 + 0.8, HOLZ);
    for (let i = 0; i < 9; i += 1) {
      const [px, gr] = [x0 + 0.9 + i * 0.75, 0.14 + 0.14 * hash2(8874, i, Math.round(hoch))];
      const c = ['#c9604f', '#5f88b8', '#d9b462', '#7fb048', '#9b6fb5'][(i + Math.round(hoch)) % 5]!;
      if (i % 3 === 0) n.kegel(px, y + hoch + 0.1, z0 + 0.55, gr, y + hoch + 0.1 + gr * 3, 0, 5, c);
      else if (i % 3 === 1) n.ball(px, y + hoch + 0.1 + gr, z0 + 0.55, gr, gr, c, 6, 3);
      else n.box(px - gr, y + hoch + 0.1, z0 + 0.4, px + gr, y + hoch + 0.1 + gr * 2, z0 + 0.7, c);
    }
  }
  // Globus, Fernrohr und Schneckenhaus.
  n.kegel(x - 2.2, y, z - 0.4, 0.35, y + 0.9, 0.08, 6, HOLZ);
  n.ball(x - 2.2, y + 1.35, z - 0.4, 0.55, 0.55, '#5f88b8', 8, 5);
  n.kegel(x + 2.4, y, z - 0.2, 0.3, y + 1.2, 0.06, 4, HOLZ);
  n.box(x + 1.7, y + 1.2, z - 0.35, x + 3.1, y + 1.45, z - 0.1, '#d9b462', true);
  for (let i = 0; i < 4; i += 1) n.ball(x + 0.6 - i * 0.35, y + 0.7 - i * 0.14, z - 0.5, 0.6 - i * 0.12, 0.6 - i * 0.12, i % 2 ? '#e8b98a' : '#c98a62', 7, 4);
  licht.box(x - 0.2, y + wand - 0.45, z - 0.2, x + 0.2, y + wand - 0.1, z + 0.2, GLUT);
}

/** Alles, was nur die vier Teilorte haben (Erdhäuser, Bäume, Hecken und Schilder kommen gemeinsam). */
export function doerfer(g: Readonly<Record<AmmerOrtId, AmmerGruppe>>, boden: Boden): void {
  const pt = g.poltringen;
  wasserschloss(pt.fest, pt.licht);
  muehle(pt.fest, pt.licht);
  bruecke(pt.fest);
  kirche(pt.fest, pt.licht, STEPHANUS, ['#4a5260', '#3f4652']);
  reusten(g.reusten.fest, g.reusten.licht, g.reusten.gras, boden);
  altingen(g.altingen.fest, boden);
  breitenholz(g.breitenholz.fest, g.breitenholz.licht, boden);
}

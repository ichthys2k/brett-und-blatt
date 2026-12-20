import type { KenneyPlacement, KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import type { KloetzchenDecor } from '@brett-und-blatt/world-kloetzchenland';
import { BLOCK_WOLLE_BLAU, BLOCK_WOLLE_GRUEN, BLOCK_WOLLE_ROT, VOXEL_MAX_Y, type VoxelHideBox } from '@brett-und-blatt/welt3d/light';
import { dorfBaeume, type DorfBaum } from './gelaende';
import {
  BAENKE,
  BRETTGASSE_LAUBEN,
  BRUECKE,
  BRUNNEN,
  GROUND_Y,
  LATERNEN,
  MAUER,
  MUEHLE,
  PODEST,
  PORTALE,
  ACHALM,
  MARIENKIRCHE,
  RATHAUS,
  SCHWARZES_BRETT,
  SPIELHAEUSER,
  STAENDE,
  TAVERNE,
  TORE,
  TURNIERBUEHNE,
  type Box,
  type Gebaeude,
  type Seite,
  type Stand,
} from './karte';

/*
 * Dorf in Kenney-Optik (K4 #1851): übersetzt die Einträge der festen Karte (`karte.ts`) in Kenney-Platzierungen (CC0,
 * `@brett-und-blatt/kenney3d`) und in Kästen, deren Voxel darunter unsichtbar werden (`VoxelHideBox`). Die Voxel bleiben
 * fest: Laufen, Kollision, Tische, Portale, Orte, Karte und Netz ändern sich nicht. Nichts wird doppelt gepflegt – jede
 * Platzierung leitet sich aus einem Karteneintrag ab. Rein, ohne three und DOM; `test/kenney.test.ts` prüft Modelle,
 * Lage, Deckung der Kollisionsblöcke und freie Wege.
 *
 * Maße: ein Block ist 1 m, die Figur etwa 1,4 m. Wandplatten des Fantasy Town Kit sind 1 m groß gebaut und werden auf
 * die Zellen eines Gebäudes gestreckt (gut 2,4 m je Zelle, Stockwerke so hoch wie die Voxel-Wände geteilt).
 */

const TOWN = 'fantasy-town-kit';
const CASTLE = 'castle-kit';
const SHOP = 'mini-shop';
const PLATFORMER = 'platformer-kit';

/** Oberkante des Bodens (Füße der Figur). */
const FLOOR = GROUND_Y + 1;
/** Dicke der Wandplatten: Plattenmodell 0,1 tief, gestreckt auf 0,24 m. */
const PANEL_T = 2.4;
/** Angestrebte Zellbreite der Wände. */
const CELL = 2.4;

/** Ein Teil der Dekorschicht, mit Herkunft für Prüfungen (welcher Karteneintrag es erzeugt hat). */
export interface DorfKenneyPart extends KenneyPlacement {
  from: string;
}

export interface DorfKenney {
  parts: DorfKenneyPart[];
  hide: VoxelHideBox[];
}

class Bau {
  readonly parts: DorfKenneyPart[] = [];
  readonly hide: VoxelHideBox[] = [];
  from = '';

  put(kit: string, model: string, pos: KenneyVec3, rotY: KenneyRotY = 0, scale: number | KenneyVec3 = 1): void {
    const round = (v: number) => Math.round(v * 1000) / 1000;
    this.parts.push({ kit, model, pos: [round(pos[0]), round(pos[1]), round(pos[2])], rotY, scale, from: this.from });
  }

  /** Voxel-Kasten `[x0, y0, z0, x1, y1, z1]` (einschließlich) unsichtbar machen. */
  hideBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    this.hide.push([Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)]);
  }
}

/** Drehung, die die Außenseite (+x im Modell) einer Wandplatte nach `seite` dreht (three.js `rotation.y`). */
const OUTWARD_ROT: Record<Seite, KenneyRotY> = { o: 0, n: 90, w: 180, s: 270 };

/**
 * Wandplatte (Modell dünn bei x ≈ 0,4 … 0,5, breit über z ±0,5, 1 hoch) bündig an die Außenkante `edge` einer Seite,
 * über das Stück `a0 … a1` entlang der Wand, von `y` bis `y + h`. `rising` (nur Giebeldreiecke): +1 steigt zur größeren
 * Koordinate entlang der Wand an, −1 zur kleineren.
 */
function panel(b: Bau, model: string, seite: Seite, edge: number, a0: number, a1: number, y: number, h: number, rising: 1 | -1 = 1): void {
  const rot = OUTWARD_ROT[seite];
  const len = a1 - a0;
  const mid = (a0 + a1) / 2;
  // Modell-z läuft bei o und n zur größeren Koordinate, bei w und s zur kleineren.
  const zUp = seite === 'o' || seite === 'n';
  const mirror = (rising > 0) !== zUp;
  const scale: KenneyVec3 = [PANEL_T, h, mirror ? -len : len];
  const off = PANEL_T * 0.5;
  if (seite === 'o') b.put(TOWN, model, [edge - off, y, mid], rot, scale);
  else if (seite === 'w') b.put(TOWN, model, [edge + off, y, mid], rot, scale);
  else if (seite === 'n') b.put(TOWN, model, [mid, y, edge + off], rot, scale);
  else b.put(TOWN, model, [mid, y, edge - off], rot, scale);
}

/** Teilt `[a, b)` in gleich breite Zellen von etwa `cell` Metern. */
function cells(a: number, b: number, cell = CELL): [number, number][] {
  const n = Math.max(1, Math.round((b - a) / cell));
  const w = (b - a) / n;
  return Array.from({ length: n }, (_, i) => [a + i * w, a + (i + 1) * w]);
}

/** Außenkanten eines Kastens in Weltmetern (Blöcke einschließlich, also `x1 + 1`). */
function extent(box: Box): { x0: number; x1: number; z0: number; z1: number } {
  return { x0: box[0], x1: box[2] + 1, z0: box[1], z1: box[3] + 1 };
}

interface HausStil {
  wand: string;
  fenster: string;
  oben: string;
  tuer: string;
  giebel: string;
  /** Freie Stücke einer Seite `[a, b)` ohne Platten (z. B. wo der Rathausturm vorsteht); Zellgrenzen liegen genau dort. */
  luecken?: Partial<Record<Seite, readonly (readonly [number, number])[]>>;
}

const HOLZ: HausStil = { wand: 'wall-wood', fenster: 'wall-wood-window-shutters', oben: 'wall-wood-detail-cross', tuer: 'wall-wood-doorway-round', giebel: 'wall-wood-slope' };
const STEIN: HausStil = { wand: 'wall', fenster: 'wall-window-glass', oben: 'wall-window-stone', tuer: 'wall-doorway-round', giebel: 'wall-slope' };

/**
 * Haus aus Wandplatten über dem Grundriss eines Karten-Gebäudes: Wände so hoch wie die Voxel-Wände (in Stockwerke
 * geteilt), die Tür genau über der Voxel-Türöffnung (3 Blöcke breit), Satteldach mit dem First entlang der längeren
 * Seite und Giebeldreiecke. Unsichtbar werden nur die Außenwände und das Voxel-Dach; Theken, Tische und Laternen im
 * Inneren bleiben sichtbar.
 */
function haus(b: Bau, g: Gebaeude, stil: HausStil): void {
  b.from = g.id;
  const { x0, x1, z0, z1 } = extent(g.box);
  const floors = Math.max(1, Math.round(g.hoehe / 2.6));
  const fh = g.hoehe / floors;
  const tuerA = g.tuer.mitte - Math.floor((g.tuer.breite - 1) / 2);
  const tuerB = tuerA + g.tuer.breite;
  const sides: { seite: Seite; edge: number; a: number; z: number }[] = [
    { seite: 'n', edge: z0, a: x0, z: x1 },
    { seite: 's', edge: z1, a: x0, z: x1 },
    { seite: 'w', edge: x0, a: z0, z: z1 },
    { seite: 'o', edge: x1, a: z0, z: z1 },
  ];
  for (const s of sides) {
    const hasDoor = !g.turm && g.tuer.seite === s.seite;
    const gaps = stil.luecken?.[s.seite] ?? [];
    const cuts = [...new Set([s.a, s.z, ...(hasDoor ? [tuerA, tuerB] : []), ...gaps.flat()])].sort((p, q) => p - q);
    const segs: { a: number; b: number; door?: boolean; gap?: boolean }[] = [];
    for (let k = 0; k + 1 < cuts.length; k += 1) {
      const a = cuts[k]!;
      const c = cuts[k + 1]!;
      if (c - a < 0.01) continue;
      if (hasDoor && a === tuerA) segs.push({ a, b: c, door: true });
      else if (gaps.some(([p, q]) => a >= p && c <= q)) segs.push({ a, b: c, gap: true });
      else for (const [p, q] of cells(a, c)) segs.push({ a: p, b: q });
    }
    segs.forEach((seg, i) => {
      if (seg.gap) return;
      for (let f = 0; f < floors; f += 1) {
        const y = FLOOR + f * fh;
        let model = f === 0 ? (i % 2 === 1 ? stil.fenster : stil.wand) : i % 2 === 0 ? stil.fenster : stil.oben;
        if (seg.door && f === 0) model = stil.tuer;
        panel(b, model, s.seite, s.edge, seg.a, seg.b, y, fh);
      }
    });
  }
  // Satteldach: First entlang der längeren Seite.
  const top = FLOOR + g.hoehe;
  const alongX = x1 - x0 >= z1 - z0;
  const half = (alongX ? z1 - z0 : x1 - x0) / 2;
  const rise = Math.min(4.2, half * 0.8);
  const sy = rise / 1.14;
  if (alongX) {
    const ridge = (z0 + z1) / 2;
    for (const [a, c] of cells(x0, x1)) {
      const mx = (a + c) / 2;
      b.put(TOWN, 'roof-high', [mx, top, ridge - half / 2], 270, [half, sy, c - a]);
      b.put(TOWN, 'roof-high', [mx, top, ridge + half / 2], 90, [half, sy, c - a]);
    }
    for (const seite of ['w', 'o'] as const) {
      const edge = seite === 'w' ? x0 : x1;
      panel(b, stil.giebel, seite, edge, z0, ridge, top, rise, 1);
      panel(b, stil.giebel, seite, edge, ridge, z1, top, rise, -1);
    }
  } else {
    const ridge = (x0 + x1) / 2;
    for (const [a, c] of cells(z0, z1)) {
      const mz = (a + c) / 2;
      b.put(TOWN, 'roof-high', [ridge - half / 2, top, mz], 0, [half, sy, c - a]);
      b.put(TOWN, 'roof-high', [ridge + half / 2, top, mz], 180, [half, sy, c - a]);
    }
    for (const seite of ['n', 's'] as const) {
      const edge = seite === 'n' ? z0 : z1;
      panel(b, stil.giebel, seite, edge, x0, ridge, top, rise, 1);
      panel(b, stil.giebel, seite, edge, ridge, x1, top, rise, -1);
    }
  }
  // Voxel-Hülle: Außenwände bis zur Wandhöhe, Dach (mit Überstand 1) bis oben.
  const [bx0, bz0, bx1, bz1] = g.box;
  const wallTop = GROUND_Y + g.hoehe;
  b.hideBox(bx0, GROUND_Y + 1, bz0, bx1, wallTop, bz0);
  b.hideBox(bx0, GROUND_Y + 1, bz1, bx1, wallTop, bz1);
  b.hideBox(bx0, GROUND_Y + 1, bz0, bx0, wallTop, bz1);
  b.hideBox(bx1, GROUND_Y + 1, bz0, bx1, wallTop, bz1);
  b.hideBox(bx0 - 1, wallTop + 1, bz0 - 1, bx1 + 1, VOXEL_MAX_Y - 1, bz1 + 1);
}

/**
 * Rathausturm vor der Fassade: Burgturm mit Fenstern und Spitzdach (Castle Kit). Das Erdgeschoss ist der offene
 * Torbogen `tower-square-arch` (ohne Türblatt, anders als `tower-square-mid-door`), damit die offene Voxel-Tür auch
 * optisch offen ist; seine Seiten sind blinde Bögen vor den (sichtbar bleibenden) Voxel-Wänden der Halle, nur das
 * Voxel-Obergeschoss darüber wird unsichtbar.
 */
function rathausTurm(b: Bau, g: Gebaeude): void {
  if (!g.turm) return;
  b.from = `${g.id}-turm`;
  const t = g.turm;
  const { x0, x1, z0, z1 } = extent(t.box);
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const w = x1 - x0;
  const d = z1 - z0;
  // Der Burgturm-Abschnitt ist 0,94 breit und 1,01 hoch gebaut.
  const seg = 5;
  const sx = w / 0.94;
  const sz = d / 0.94;
  const sy = seg / 1.01;
  // Erdgeschoss: Bogenmodell (0,93 breit) gut 6 cm über die Voxel-Wand hinaus, damit nichts flackert; es ist ein
  // Durchgang in beide Richtungen, die Öffnung (gut 3 m breit, gut 3 m hoch) liegt über der Voxel-Tür.
  b.put(CASTLE, 'tower-square-arch', [cx, FLOOR, cz], 0, [(w + 0.12) / 0.93, sy, (d + 0.12) / 0.93]);
  b.put(CASTLE, 'tower-square-mid-windows', [cx, FLOOR + seg, cz], 270, [sz, sy, sx]);
  b.put(CASTLE, 'tower-square-mid-windows', [cx, FLOOR + 2 * seg, cz], 270, [sz, sy, sx]);
  b.put(CASTLE, 'tower-square-top-roof-high', [cx, FLOOR + 3 * seg, cz], 0, [w, 4, d]);
  b.put(CASTLE, 'flag-banner-long', [cx, FLOOR + 3 * seg + 5.2, cz], 0, 1.6);
  // Voxel: erst über dem Bogen unsichtbar (Erdgeschoss mit Halle und Tür bleibt sichtbar).
  b.hideBox(t.box[0], GROUND_Y + 1 + seg, t.box[1], t.box[2], VOXEL_MAX_Y - 1, t.box[3]);
}

/** Stadtmauer (Castle Kit): Mauerstücke auf der Voxel-Mauer, Ecktürme, Tortürme und ein Sturz über jeder Toröffnung. */
function mauer(b: Bau): void {
  b.from = 'mauer';
  const { x0, x1, z0, z1 } = extent(MAUER.box);
  const t = MAUER.dicke;
  const wallY: number = MAUER.hoehe; // Wehrgang 7 m über dem Boden; das Mauermodell trägt die Zinnen darüber.
  // Das Mauermodell läuft entlang Modell-z, sein Wehrgang liegt bei 1,18 (Zinnen bis 1,31). Auf 7 m gestreckt wirkte es
  // glatt und lang gezogen; deshalb ein glatter Sockel (Turmsockel, gestreckt) und darauf das Mauerstück mit etwa 4,7 m
  // bis zum Wehrgang, sodass der Wehrgang genau auf der Voxel-Oberkante liegt.
  const WALK = 1.18;
  const piece = (x: number, z: number, along: 'x' | 'z', len: number, y: number = FLOOR, h: number = wallY) => {
    const rot: KenneyRotY = along === 'x' ? 90 : 0;
    const sy = Math.min(h, 4.72) / WALK;
    const plinth = h - sy * WALK;
    if (plinth > 0.01) b.put(CASTLE, 'tower-square-base', [x, y, z], rot, [t * 0.96, plinth / 1.01, len]);
    b.put(CASTLE, 'wall', [x, y + plinth, z], rot, [t, sy, len]);
  };
  const tower = (x: number, z: number, sx: number, sz: number) => {
    b.put(CASTLE, 'tower-square-base', [x, FLOOR, z], 0, [sx, (wallY + 1.5) / 1.01, sz]);
    b.put(CASTLE, 'tower-square-top-roof', [x, FLOOR + wallY + 1.5, z], 0, [sx, 3, sz]);
  };
  // Ecktürme
  for (const [x, z] of [
    [x0 + t / 2, z0 + t / 2],
    [x1 - t / 2, z0 + t / 2],
    [x0 + t / 2, z1 - t / 2],
    [x1 - t / 2, z1 - t / 2],
  ] as const)
    tower(x, z, t + 1, t + 1);
  const sides: { seite: Seite; along: 'x' | 'z'; mid: number }[] = [
    { seite: 'n', along: 'x', mid: z0 + t / 2 },
    { seite: 's', along: 'x', mid: z1 - t / 2 },
    { seite: 'w', along: 'z', mid: x0 + t / 2 },
    { seite: 'o', along: 'z', mid: x1 - t / 2 },
  ];
  for (const s of sides) {
    const start = (s.along === 'x' ? x0 : z0) + t;
    const end = (s.along === 'x' ? x1 : z1) - t;
    const gates = TORE.filter((g) => g.seite === s.seite).map((g) => {
      const a = g.mitte - Math.floor((g.breite - 1) / 2);
      return { a, b: a + g.breite, hoehe: g.hoehe };
    });
    // Mauerstücke zwischen den Toren; an jedem Tor zwei Tortürme (je 2 m breit) und ein Sturz über der Öffnung.
    let from = start;
    const stretches: [number, number][] = [];
    for (const g of gates.sort((p, q) => p.a - q.a)) {
      const towerSize = 2.4;
      stretches.push([from, g.a - towerSize]);
      from = g.b + towerSize;
      for (const c of [g.a - towerSize / 2, g.b + towerSize / 2]) {
        if (s.along === 'x') tower(c, s.mid, towerSize, t + 1);
        else tower(s.mid, c, t + 1, towerSize);
      }
      // Sturz: glatter Block von der Oberkante der Öffnung bis zum Wehrgang (die Brüstung außen läuft darüber durch).
      const lintelY = FLOOR + g.hoehe;
      const mid = (g.a + g.b) / 2;
      const len = g.b - g.a + 2;
      const [lx, lz, sx, sz] = s.along === 'x' ? [mid, s.mid, len, t] : [s.mid, mid, t, len];
      b.put(CASTLE, 'tower-square-base', [lx, lintelY, lz], 0, [sx, (wallY - g.hoehe) / 1.01, sz]);
    }
    stretches.push([from, end]);
    for (const [a, c] of stretches) {
      for (const [p, q] of cells(a, c, 3.5)) {
        const m = (p + q) / 2;
        if (s.along === 'x') piece(m, s.mid, 'x', q - p);
        else piece(s.mid, m, 'z', q - p);
      }
    }
  }
  // Brüstung: Die Voxel-Brüstung ist außen durchgehend `bruestung` Blöcke hoch und fest (Kollision). Optisch deshalb
  // eine glatte Wand genau so hoch (1 m dick, auch über den Toren), darauf ein Zinnenkranz (nur Zierde, 0,6 m) und die
  // Fackeln der Karte; die niedrigen Zinnen des Mauermodells liegen dahinter und kommen nur nach innen vor.
  const parapetTop = FLOOR + wallY + MAUER.bruestung;
  const bx0 = MAUER.box[0];
  const bz0 = MAUER.box[1];
  const bx1 = MAUER.box[2];
  const bz1 = MAUER.box[3];
  for (const [a, c, fixed, along] of [
    // 3 cm nach außen versetzt und 6 cm dicker als der Block, damit die Flächen nicht mit dem Mauermodell flackern.
    [x0, x1, z0 + 0.47, 'x'],
    [x0, x1, z1 - 0.47, 'x'],
    [z0, z1, x0 + 0.47, 'z'],
    [z0, z1, x1 - 0.47, 'z'],
  ] as const) {
    for (const [p, q] of cells(a, c, 3.5)) {
      const m = (p + q) / 2;
      const [px, pz, sx, sz] = along === 'x' ? [m, fixed, q - p, 1.06] : [fixed, m, 1.06, q - p];
      b.put(CASTLE, 'tower-square-base', [px, FLOOR + wallY, pz], 0, [sx, MAUER.bruestung / 1.01, sz]);
      b.put(CASTLE, 'tower-square-top', [px, parapetTop, pz], 0, [sx, 0.6 / 0.3, sz]);
    }
  }
  // Fackeln auf der Brüstung alle acht Blöcke (die Voxel-Fackeln darunter werden mit der Brüstung unsichtbar).
  for (let x = bx0 + 4; x <= bx1 - 4; x += 8) for (const z of [bz0, bz1]) b.put(TOWN, 'lantern', [x + 0.5, parapetTop + 0.6, z + 0.5], 0, 1.3);
  for (let z = bz0 + 4; z <= bz1 - 4; z += 8) for (const x of [bx0, bx1]) b.put(TOWN, 'lantern', [x + 0.5, parapetTop + 0.6, z + 0.5], 0, 1.3);
  // Voxel: der ganze Mauerring samt Brüstung, Fackeln und Torpfeilern (die Treppen innen bleiben sichtbar).
  const top = GROUND_Y + MAUER.hoehe + MAUER.bruestung + 4;
  b.hideBox(bx0, GROUND_Y + 1, bz0, bx1, top, bz0 + t - 1);
  b.hideBox(bx0, GROUND_Y + 1, bz1 - t + 1, bx1, top, bz1);
  b.hideBox(bx0, GROUND_Y + 1, bz0, bx0 + t - 1, top, bz1);
  b.hideBox(bx1 - t + 1, GROUND_Y + 1, bz0, bx1, top, bz1);
}

/** Marktstand (Fantasy Town) über dem 5 × 3-Grundriss, Auslage aus dem Mini Shop dahinter. */
const STAND_WARE: Record<string, readonly string[]> = {
  brezeln: ['display-bread'],
  obst: ['display-fruit', 'display-fruit'],
  tuch: ['clothing-rack'],
  honig: ['display-small', 'display-cans'],
  toepfer: ['shelf-boxes'],
  kraeuter: ['display-flowers', 'display-flowers'],
};

function stand(b: Bau, s: Stand, i: number): void {
  b.from = `stand-${s.id}`;
  const { x0, x1, z0, z1 } = extent(s.box);
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  // Vorderseite des Stand-Modells ist lokal −z: Front nach Süden heißt 180° gedreht.
  const rot: KenneyRotY = s.front === 's' ? 180 : 0;
  b.put(TOWN, i % 2 === 0 ? 'stall-red' : 'stall-green', [cx, FLOOR, cz], rot, [x1 - x0 + 0.4, 3.3, z1 - z0 + 0.6]);
  const wares = STAND_WARE[s.id] ?? [];
  const back = s.front === 's' ? z0 + 0.9 : z1 - 0.9;
  wares.forEach((model, k) => {
    const x = cx + (k - (wares.length - 1) / 2) * 1.6;
    b.put(SHOP, model, [x, FLOOR, back], s.front === 's' ? 0 : 180, 1.5);
  });
  const [bx0, bz0, bx1, bz1] = s.box;
  b.hideBox(bx0, GROUND_Y + 1, bz0, bx1, GROUND_Y + 3, bz1);
  b.hideBox(bx0 - 1, GROUND_Y + 4, bz0 - 1, bx1 + 1, GROUND_Y + 4, bz1 + 1);
}

function brunnen(b: Bau): void {
  b.from = 'brunnen';
  const [cx, cz] = BRUNNEN.mitte;
  const r = BRUNNEN.radius;
  b.put(TOWN, 'fountain-round-detail', [cx + 0.5, GROUND_Y + 0.02, cz + 0.5], 0, (r + 0.5) / 1);
  b.put(TOWN, 'lantern', [cx + 0.5, FLOOR + 0.6, cz + 0.5], 0, 1.6);
  for (let dz = -r; dz <= r; dz += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      if (Math.hypot(dx, dz) > r + 0.3) continue;
      b.hideBox(cx + dx, GROUND_Y, cz + dz, cx + dx, GROUND_Y + 1, cz + dz);
    }
  }
  b.hideBox(cx, GROUND_Y, cz, cx, BRUNNEN.saeuleBis + 1, cz);
}

function laternen(b: Bau): void {
  b.from = 'laterne';
  for (const [x, z] of LATERNEN) {
    b.put(TOWN, 'lantern', [x + 0.5, FLOOR, z + 0.5], 0, 2);
    b.hideBox(x, GROUND_Y + 1, z, x, GROUND_Y + 3, z);
  }
}

/**
 * Bänke: Die Voxel-Bank ist ein ganzer, 1 m hoher Block, auf dem man steht. Das Bankmodell ist deshalb auf genau 1 m
 * Sitzhöhe gestreckt (Oberkante = Oberkante des Voxels), damit Sitzfläche und Kollision übereinstimmen.
 */
const BANK_MODELL_HOEHE = 0.2255;
function baenke(b: Bau): void {
  b.from = 'bank';
  for (const bank of BAENKE) {
    const [x, z] = bank.at;
    const len = bank.laenge;
    const scale: KenneyVec3 = [3.6, 1 / BANK_MODELL_HOEHE, len / 0.94];
    if (bank.achse === 'x') {
      b.put(TOWN, 'stall-bench', [x + len / 2, FLOOR, z + 0.5], 90, scale);
      b.hideBox(x, GROUND_Y + 1, z, x + len - 1, GROUND_Y + 1, z);
    } else {
      b.put(TOWN, 'stall-bench', [x + 0.5, FLOOR, z + len / 2], 0, scale);
      b.hideBox(x, GROUND_Y + 1, z, x, GROUND_Y + 1, z + len - 1);
    }
  }
}

/** Figurenbühne: Podest bleibt Voxel (begehbar), Fahnen und Bühnenlichter aus Kenney-Teilen. */
function podest(b: Bau): void {
  b.from = 'podest';
  const p = PODEST.box;
  const deck = FLOOR + PODEST.hoehe;
  for (const [x, z] of [
    [p[0], p[1]],
    [p[2], p[1]],
    [p[0], p[3]],
    [p[2], p[3]],
  ] as const) {
    b.put(CASTLE, 'flag', [x + 0.5, deck, z + 0.5], 0, 3.4);
    b.hideBox(x, deck, z, x, deck + 3, z);
  }
  const mx = Math.floor((p[0] + p[2]) / 2);
  for (const z of [p[1], p[3]]) {
    b.put(TOWN, 'lantern', [mx + 0.5, deck, z + 0.5], 0, 1.4);
    b.hideBox(mx, deck, z, mx, deck + 1, z);
  }
}

/** Turnierbühne: Bühne und Pult bleiben Voxel, die Laterne auf dem Pult wird ein Kenney-Teil. */
function turnierbuehne(b: Bau): void {
  b.from = 'turnierbuehne';
  const [px, pz] = TURNIERBUEHNE.pult;
  const y = GROUND_Y + TURNIERBUEHNE.hoehe + 2;
  b.put(TOWN, 'lantern', [px + 0.5, y, pz + 0.5], 0, 1.1);
  b.hideBox(px, y, pz, px, y, pz);
}

function schwarzesBrett(b: Bau): void {
  b.from = 'brett';
  const sb = SCHWARZES_BRETT.box;
  const w = sb[2] - sb[0] + 1;
  b.put(PLATFORMER, 'sign', [(sb[0] + sb[2] + 1) / 2, FLOOR, sb[1] + 0.5], 0, [w / 0.48, 6.2, 6]);
  b.hideBox(sb[0], GROUND_Y + 1, sb[1], sb[2], GROUND_Y + 4, sb[3]);
}

/** Überdachte Brettgasse: Holzpfosten und ein Satteldach über jeder Tischreihe; die Spieltische bleiben Voxel. */
function brettgasse(b: Bau): void {
  b.from = 'brettgasse';
  for (const laube of BRETTGASSE_LAUBEN) {
    const [bx0, bz0, bx1, bz1] = laube.box;
    const { x0, x1, z0, z1 } = extent(laube.box);
    const roofY = laube.dachY;
    const postH = roofY - FLOOR;
    for (const x of [bx0, bx1]) {
      const zs: number[] = [];
      for (let z = bz0; z <= bz1; z += 6) zs.push(z);
      zs.push(bz1);
      for (const z of [...new Set(zs)]) {
        b.put(TOWN, 'pillar-wood', [x + 0.5, FLOOR, z + 0.5], 0, [3.6, postH, 3.6]);
        b.hideBox(x, GROUND_Y + 1, z, x, roofY - 1, z);
      }
    }
    const half = (x1 - x0) / 2 + 0.3;
    const ridge = (x0 + x1) / 2;
    for (const [a, c] of cells(z0 - 0.4, z1 + 0.4)) {
      const mz = (a + c) / 2;
      b.put(TOWN, 'roof', [ridge - half / 2, roofY, mz], 0, [half, 2.2, c - a]);
      b.put(TOWN, 'roof', [ridge + half / 2, roofY, mz], 180, [half, 2.2, c - a]);
    }
    b.hideBox(bx0, roofY - 1, bz0, bx1, roofY, bz1);
  }
}

/**
 * Fahne je Portalfarbe (Wollblock der Voxel-Pfeiler → Kenney-Banner, damit die Farbe sichtbar bleibt): Rot und Grün
 * aus dem Fantasy Town Kit (flache Platte bei x ≈ 0,4, 0,16 … 1 hoch, 0,5 breit), Blau aus dem Castle Kit (Platte bei
 * x ≈ 0, 2,17 hoch, 0,63 breit). `ox` ist der Abstand der Platte von der Modellmitte.
 */
const PORTAL_FAHNEN: Record<number, { kit: string; model: string; ox: number; oy: number; h: number; breite: number; height: number }> = {
  [BLOCK_WOLLE_ROT]: { kit: TOWN, model: 'banner-red', ox: 0.375, oy: 0.16, h: 0.84, breite: 0.5, height: 3.4 },
  [BLOCK_WOLLE_BLAU]: { kit: CASTLE, model: 'flag-banner-long', ox: 0, oy: 0, h: 2.17, breite: 0.63, height: 3.6 },
  [BLOCK_WOLLE_GRUEN]: { kit: TOWN, model: 'banner-green', ox: 0.375, oy: 0.16, h: 0.84, breite: 0.5, height: 3.4 },
};

/** Ob es für die Pfeilerfarbe eines Portals eine Kenney-Fahne gibt (sonst bleiben die farbigen Pfeiler-Voxel sichtbar). */
export function portalFahne(farbe: number): boolean {
  return farbe in PORTAL_FAHNEN;
}

/**
 * Portalbögen: Burgbogen über den Voxel-Pfeilern; die gläserne Torfläche bleibt sichtbar. Die Pfeilerfarbe zeigen
 * Fahnen an beiden Seiten jedes Pfeilers; ohne passende Fahne bleibt der Pfeiler (farbige Wolle) stehen.
 */
function portale(b: Bau): void {
  for (const p of PORTALE) {
    b.from = p.id;
    const fahne = PORTAL_FAHNEN[p.farbe];
    // Ohne Fahne bleiben die farbigen Pfeiler sichtbar; der Bogen steht dann etwas weiter draußen (kein Flackern).
    const extra = fahne ? 0 : 0.12;
    b.put(CASTLE, 'tower-square-arch', [p.x + 0.5, FLOOR, p.z + 1], 0, [(5 + extra) / 0.94, 7 / 1.01, (2 + extra) / 0.94]);
    if (fahne) {
      // Fahne hängt vor der Pfeilerfläche (Pfeiler x = p.x − 2 und p.x + 2, zwei Blöcke tief); Außenseite nach Norden und Süden.
      const sy = fahne.height / fahne.h;
      const sz = 0.9 / fahne.breite;
      const y = FLOOR + 5.6 - (fahne.oy + fahne.h) * sy;
      for (const px of [p.x - 2 + 0.5, p.x + 2 + 0.5]) {
        // Nordseite: Platte 4 cm vor der Bogenfläche bei z = p.z (Modell-+x zeigt nach −z); Südseite bei z = p.z + 2.
        b.put(fahne.kit, fahne.model, [px, y, p.z - 0.04 + fahne.ox], OUTWARD_ROT.n, [1, sy, sz]);
        b.put(fahne.kit, fahne.model, [px, y, p.z + 2.04 - fahne.ox], OUTWARD_ROT.s, [1, sy, sz]);
      }
    }
    if (fahne) {
      b.hideBox(p.x - 2, GROUND_Y + 1, p.z, p.x - 2, GROUND_Y + 7, p.z + 1);
      b.hideBox(p.x + 2, GROUND_Y + 1, p.z, p.x + 2, GROUND_Y + 7, p.z + 1);
    }
    b.hideBox(p.x - 2, GROUND_Y + 6, p.z, p.x + 2, GROUND_Y + 8, p.z + 1);
  }
}

/** Brücke: Holzgeländer und Laternen aus Kenney-Teilen, das Deck bleibt Voxel. */
function bruecke(b: Bau): void {
  b.from = 'bruecke';
  const [bx0, bz0, bx1, bz1] = BRUECKE.box;
  for (const [seite, z] of [
    ['n', bz0 - 1],
    ['s', bz1 + 1],
  ] as const) {
    const edge = seite === 'n' ? z : z + 1;
    for (const [a, c] of cells(bx0, bx1 + 1, 2.4)) {
      b.put(TOWN, 'fence', seite === 'n' ? [(a + c) / 2, FLOOR, edge + 1.2] : [(a + c) / 2, FLOOR, edge - 1.2], seite === 'n' ? 90 : 270, [2.4, 2.6, c - a]);
    }
    b.hideBox(bx0, GROUND_Y + 1, z, bx1, GROUND_Y + 2, z);
    for (let x = bx0 + 2; x <= bx1; x += 6) b.put(TOWN, 'lantern', [x + 0.5, FLOOR, z + 0.5], 0, 1.5);
  }
}

/** Windmühle: Steinturm aus Wandplatten, Spitzdach und Flügelrad an der Nordseite. */
function muehle(b: Bau): void {
  b.from = 'muehle';
  const { x0, x1, z0, z1 } = extent(MUEHLE.box);
  const floors = 4;
  const fh = MUEHLE.hoehe / floors;
  const door = { a: 20, b: 23 };
  for (const s of [
    { seite: 'n' as const, edge: z0, a: x0, c: x1 },
    { seite: 's' as const, edge: z1, a: x0, c: x1 },
    { seite: 'w' as const, edge: x0, a: z0, c: z1 },
    { seite: 'o' as const, edge: x1, a: z0, c: z1 },
  ]) {
    const segs = s.seite === 'w' ? [[s.a, door.a], [door.a, door.b], [door.b, s.c]] : cells(s.a, s.c);
    segs.forEach(([a, c], i) => {
      for (let f = 0; f < floors; f += 1) {
        const isDoor = s.seite === 'w' && a === door.a && f === 0;
        const model = isDoor ? 'wall-doorway-round' : f > 0 && i % 2 === 1 ? 'wall-window-small' : 'wall';
        panel(b, model, s.seite, s.edge, a!, c!, FLOOR + f * fh, fh);
      }
    });
  }
  const top = FLOOR + MUEHLE.hoehe;
  b.put(TOWN, 'roof-high-point', [(x0 + x1) / 2, top, (z0 + z1) / 2], 0, [(x1 - x0 + 1) / 1.1, 4, (z1 - z0 + 1) / 1.1]);
  const f = MUEHLE.fluegel;
  b.put(TOWN, 'windmill', [f.x + 0.5, f.y + 0.5, f.z + 0.6], 90, (f.arm + 0.5) / 1.56);
  const [bx0, bz0, bx1, bz1] = MUEHLE.box;
  b.hideBox(bx0, GROUND_Y + 1, bz0, bx1, GROUND_Y + MUEHLE.hoehe, bz0);
  b.hideBox(bx0, GROUND_Y + 1, bz1, bx1, GROUND_Y + MUEHLE.hoehe, bz1);
  b.hideBox(bx0, GROUND_Y + 1, bz0, bx0, GROUND_Y + MUEHLE.hoehe, bz1);
  b.hideBox(bx1, GROUND_Y + 1, bz0, bx1, GROUND_Y + MUEHLE.hoehe, bz1);
  b.hideBox(bx0 - 1, GROUND_Y + MUEHLE.hoehe + 1, bz0 - 1, bx1 + 1, VOXEL_MAX_Y - 1, bz1 + 1);
  b.hideBox(f.x - f.arm, f.y - f.arm, f.z, f.x + f.arm, f.y + f.arm, f.z + 1);
}

/** Bäume: Laubbäume im Park und auf der Wiese, Tannen und Laubbäume gemischt im Wald. */
function baeume(b: Bau, list: readonly DorfBaum[]): void {
  b.from = 'baum';
  for (const t of list) {
    const height = t.h + 2.5;
    const pick = (t.x * 7 + t.z * 13) & 3;
    const pos: KenneyVec3 = [t.x + 0.5, FLOOR, t.z + 0.5];
    if (t.ort === 'wald' && pick < 2) b.put(PLATFORMER, pick === 0 ? 'tree-pine' : 'tree-pine-small', pos, 0, height / (pick === 0 ? 2 : 1.4));
    else {
      const model = (['tree-high-round', 'tree', 'tree-high', 'tree-crooked'] as const)[pick]!;
      const mh = model === 'tree-high' ? 2.97 : model === 'tree-high-round' ? 2.75 : 2.41;
      b.put(TOWN, model, pos, ((pick * 90) % 360) as KenneyRotY, height / mh);
    }
    const top = GROUND_Y + t.h;
    b.hideBox(t.x, GROUND_Y + 1, t.z, t.x, top, t.z);
    b.hideBox(t.x - 2, top - 1, t.z - 2, t.x + 2, top + 2, t.z + 2);
  }
}

/**
 * Burgturm auf der Achalm (Castle Kit), nach den Fotos des heutigen Turms: schmal, viereckig, aus Bruchstein, unten mit
 * Tür, in der Mitte Fenster, oben ein flacher Abschluss mit Zinnen (kein Spitzdach); darauf eine Fahne.
 */
function achalmTurm(b: Bau): void {
  b.from = 'achalm';
  const t = ACHALM.turm;
  const { x0, x1, z0, z1 } = extent(t);
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const w = x1 - x0;
  const d = z1 - z0;
  const seg = ACHALM.turmHoehe / 3;
  const y = GROUND_Y + ACHALM.hoehe + 1;
  const sx = w / 0.94;
  const sz = d / 0.94;
  const sy = seg / 1.01;
  b.put(CASTLE, 'tower-square-mid-door', [cx, y, cz], 270, [sz, sy, sx]);
  b.put(CASTLE, 'tower-square-mid-windows', [cx, y + seg, cz], 270, [sz, sy, sx]);
  b.put(CASTLE, 'tower-square-top', [cx, y + 2 * seg, cz], 270, [sz, sy, sx]);
  b.put(CASTLE, 'flag-banner-long', [cx, y + 3 * seg + 0.2, cz], 0, 1.6);
  b.hideBox(t[0], GROUND_Y + ACHALM.hoehe + 1, t[1], t[2], GROUND_Y + ACHALM.hoehe + ACHALM.turmHoehe, t[3]);
}

/** Baut die ganze Dekorschicht des Dorfs aus der Karte. */
export function buildDorfKenney(trees: readonly DorfBaum[] = dorfBaeume()): DorfKenney {
  const b = new Bau();
  const turm = RATHAUS.turm!.box;
  haus(b, RATHAUS, { ...STEIN, luecken: { s: [[turm[0], turm[2] + 1]] } });
  rathausTurm(b, RATHAUS);
  haus(b, MARIENKIRCHE, STEIN);
  rathausTurm(b, MARIENKIRCHE);
  haus(b, TAVERNE, HOLZ);
  for (const g of SPIELHAEUSER) haus(b, g, HOLZ);
  mauer(b);
  achalmTurm(b);
  STAENDE.forEach((s, i) => stand(b, s, i));
  brunnen(b);
  laternen(b);
  baenke(b);
  podest(b);
  turnierbuehne(b);
  schwarzesBrett(b);
  brettgasse(b);
  portale(b);
  bruecke(b);
  muehle(b);
  baeume(b, trees);
  return { parts: b.parts, hide: b.hide };
}

/** Rasterzelle der Dekorschicht (zwei Chunks): je Zelle ein Netz und ein Zeichenaufruf. */
export const DORF_DECOR_CELL = 32;

let cached: KloetzchenDecor | null = null;

/** Dekorschicht für die Voxel-Bühne (einmal berechnet). */
export function dorfDecor(): KloetzchenDecor {
  if (!cached) {
    const { parts, hide } = buildDorfKenney();
    cached = { placements: parts.map(({ from: _from, ...p }) => p), hide, cellSize: DORF_DECOR_CELL };
  }
  return cached;
}

/*
 * Die Bauten der neuen Stadt nach `plan.ts`: Mauerring mit Ecktürmen und Torhäusern, gepflasterte Wege,
 * Kirchberg mit Stützmauern und Treppe, hölzerner Glockenturm und die Trennzeilen aus Häusern. Rein, ohne three und DOM.
 */
import { Bau, platte, satteldach, turm } from '../bau';
import { CELL } from '../spec';
import { torBlocker } from '../tor/bauen';
import { torhaus } from '../wahrzeichen';
import type { ZeilenHaus } from './haeuser';
import { KIRCHBERG, LUECKE, MAUER, NEUE_TORE, SCHUTZ_LANG, TIEFE, TREPPE, VERSATZ, WEG_BREIT, WEGE, ZEILEN, type Zeile } from './plan';

const CASTLE = 'castle-kit';
const TOWN = 'fantasy-town-kit';

export const RING_HOCH = 6.2;
const RING_DICK = 1.2;
/** Halbe Breite eines Torhauses: halbe Öffnung und ein Turm; so weit bleibt der Ring offen. */
const TOR_HALB = 6 + CELL * 1.9 - 0.2;
// Das Tübinger Tor füllt mit seinen Torhäuschen dieselbe Lücke (`TOR_MASSE.hausB`).

/** Eine Mauer mit achsparallelem Grundriss. */
function quader(b: Bau, x0: number, z0: number, x1: number, z1: number, y0 = 0, y1 = RING_HOCH, solid = true): void {
  b.put(CASTLE, 'wall', [(x0 + x1) / 2, y0, (z0 + z1) / 2], 0, [x1 - x0, (y1 - y0) / 1.31, z1 - z0], solid);
}

/** Ein Stück des Rings von `a` nach `c`. Schräg wird nur gedreht gezeichnet; fest sind dort kurze Kästen. */
function ringStueck(b: Bau, ax: number, az: number, cx: number, cz: number): void {
  const lang = Math.hypot(cx - ax, cz - az);
  const n = Math.max(1, Math.ceil(lang / 4.8));
  const [ux, uz] = [(cx - ax) / lang, (cz - az) / lang];
  const gerade = Math.abs(ux) < 1e-6 || Math.abs(uz) < 1e-6;
  const grad = (Math.atan2(-uz, ux) * 180) / Math.PI;
  for (let i = 0; i < n; i += 1) {
    const s = lang / n;
    const mx = ax + ux * s * (i + 0.5);
    const mz = az + uz * s * (i + 0.5);
    if (!gerade) b.put(CASTLE, 'wall', [mx, 0, mz], grad, [s + 0.2, RING_HOCH / 1.31, RING_DICK]);
    else if (Math.abs(uz) < 1e-6) quader(b, mx - s / 2, mz - RING_DICK / 2, mx + s / 2, mz + RING_DICK / 2);
    else quader(b, mx - RING_DICK / 2, mz - s / 2, mx + RING_DICK / 2, mz + s / 2);
  }
  if (gerade) return;
  for (let s = 0; s <= lang; s += 0.6) {
    const [x, z] = [ax + ux * s, az + uz * s];
    b.blocker.push({ x0: x - 0.6, z0: z - 0.6, x1: x + 0.6, z1: z + 0.6, y0: 0, y1: RING_HOCH, from: b.from });
  }
}

/** Mauerring, Ecktürme und Torhäuser. */
function ring(b: Bau): void {
  b.stoff = 'kalk';
  for (let i = 0; i < MAUER.length; i += 1) {
    const [ax, az] = MAUER[i]!;
    const [cx, cz] = MAUER[(i + 1) % MAUER.length]!;
    b.from = 'stadtneu-mauer';
    const lang = Math.hypot(cx - ax, cz - az);
    // Tore liegen nur auf den geraden Seiten.
    const luecken = NEUE_TORE.filter((t) => Math.abs((t.x - ax) * (cz - az) - (t.z - az) * (cx - ax)) < 1e-3 && t.x >= Math.min(ax, cx) && t.x <= Math.max(ax, cx) && t.z >= Math.min(az, cz) && t.z <= Math.max(az, cz))
      .map((t) => Math.hypot(t.x - ax, t.z - az))
      .sort((p, q) => p - q);
    let ab = 0;
    for (const bis of [...luecken, Infinity]) {
      const ende = Math.min(lang, bis - TOR_HALB);
      if (ende - ab > 0.3) ringStueck(b, ax + ((cx - ax) * ab) / lang, az + ((cz - az) * ab) / lang, ax + ((cx - ax) * ende) / lang, az + ((cz - az) * ende) / lang);
      ab = bis + TOR_HALB;
    }
  }
  b.from = 'stadtneu-mauer';
  for (const [x, z] of MAUER) turm(b, x, z, CELL * 1.9, 2);
  for (const t of NEUE_TORE) if (t.id !== 'tuebinger-tor') torhaus(b, t, CELL * 1.9, 2, true);
  delete b.stoff;
  // Das Tübinger Tor ist ein eigenes Bauwerk (`tor/bauen.ts`, gezeichnet von `ui/TuebingerTor.tsx`); hier nur das Feste.
  const sued = NEUE_TORE.find((t) => t.id === 'tuebinger-tor')!;
  b.blocker.push(...torBlocker(sued.x, sued.z, sued.id));
}

function wege(b: Bau): void {
  b.from = 'stadtneu-wege';
  WEGE.forEach((weg, n) => {
    for (let i = 1; i < weg.length; i += 1) {
      const [ax, az] = weg[i - 1]!;
      const [cx, cz] = weg[i]!;
      const h = WEG_BREIT / 2;
      const [x0, x1, z0, z1] = ax === cx ? [ax - h, ax + h, Math.min(az, cz), Math.max(az, cz) + h] : [Math.min(ax, cx) - h, Math.max(ax, cx) + h, az - h, az + h];
      // Je Weg eine Spur höher, damit sich kreuzende Platten nicht flimmern.
      b.put(TOWN, 'road', [(x0 + x1) / 2, 0.02 + n * 0.003 + i * 0.001, (z0 + z1) / 2], 0, [x1 - x0, 1, z1 - z0]);
    }
  });
}

/** Stützmauern rund um die Kuppe, Brüstung, Treppenwangen und Stufen. Die Kuppe selbst ist Gelände (`boden.ts`). */
function kirchberg(b: Bau): void {
  b.from = 'stadtneu-kirchberg';
  b.stoff = 'kalk';
  const { x0, x1, z0, z1, hoch, rand } = KIRCHBERG;
  const oben = hoch + 0.02;
  const ringe = [
    [x0 - rand, z0 - rand, x1 + rand, z0],
    [x0 - rand, z0, x0, z1],
    [x1, z0, x1 + rand, z1],
    [x0 - rand, z1, TREPPE.x0, z1 + rand],
    [TREPPE.x1, z1, x1 + rand, z1 + rand],
  ] as const;
  for (const [a, c, d, e] of ringe) quader(b, a, c, d, e, 0, oben);
  const brustung = [
    [x0 - rand, z0 - rand, x1 + rand, z0 - rand + 0.6],
    [x0 - rand, z0 - rand + 0.6, x0 - rand + 0.6, z1 + rand],
    [x1 + rand - 0.6, z0 - rand + 0.6, x1 + rand, z1 + rand],
    [x0 - rand + 0.6, z1 + rand - 0.6, TREPPE.x0, z1 + rand],
    [TREPPE.x1, z1 + rand - 0.6, x1 + rand - 0.6, z1 + rand],
  ] as const;
  for (const [a, c, d, e] of brustung) quader(b, a, c, d, e, oben, oben + 0.9, false);
  // Die Treppe: Wangen beiderseits, die mit ihr abfallen, und Stufen aus flachen Steinen.
  const stufen = 10;
  const tiefe = (TREPPE.z1 - TREPPE.z0) / stufen;
  for (let i = 0; i < stufen; i += 1) {
    const [a, c] = [TREPPE.z0 + i * tiefe, TREPPE.z0 + (i + 1) * tiefe];
    const y = hoch * (1 - (i + 0.5) / stufen);
    quader(b, TREPPE.x0, a, TREPPE.x1, c, y - 0.2, y + 0.06, false);
    quader(b, TREPPE.x0 - 1.2, a, TREPPE.x0, c, 0, y + 1.2);
    quader(b, TREPPE.x1, a, TREPPE.x1 + 1.2, c, 0, y + 1.2);
  }
  delete b.stoff;
}

/** Der hölzerne Glockenturm der Geschichte „Wer hat die Glocke versteckt?“: Seine Tür liegt an der Station `turm`. */
export const GLOCKENTURM = { x0: 19.4, z0: -38, x1: 23.4, z1: -34 } as const;

function glockenturm(b: Bau): void {
  b.from = 'stadtneu-glockenturm';
  const { x0, z0, x1, z1 } = GLOCKENTURM;
  const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  b.put(TOWN, 'wall-wood-block', [mx, 0, mz], 0, [x1 - x0, 6.4, z1 - z0], true);
  platte(b, 'wall-wood-doorway-round', 'w', x0, mz, 2.2, 0, 3);
  // Gebälk: Eckpfosten und zwei Gurte, darüber Fenster, damit der Turm nicht als brauner Klotz dasteht.
  for (const x of [x0, x1]) for (const z of [z0, z1]) b.put(TOWN, 'pillar-wood', [x, 0, z], 0, [1.8, 6.4, 1.8]);
  for (const y of [3.1, 6.2]) b.put(TOWN, 'wall-wood-block', [mx, y, mz], 0, [x1 - x0 + 0.3, 0.22, z1 - z0 + 0.3]);
  platte(b, 'wall-wood-window-shutters', 'w', x0, mz, 2.2, 3.6, 2.2);
  platte(b, 'wall-wood-window-shutters', 'o', x1, mz, 2.2, 3.6, 2.2);
  platte(b, 'wall-wood-window-shutters', 's', mx, z1, 2.2, 3.6, 2.2);
  platte(b, 'wall-wood-window-shutters', 'n', mx, z0, 2.2, 3.6, 2.2);
  // Offene Glockenstube: vier Pfosten, darin die Glocke, darüber das Dach.
  for (const x of [x0 + 0.35, x1 - 0.35]) for (const z of [z0 + 0.35, z1 - 0.35]) b.put(TOWN, 'pillar-wood', [x, 6.4, z], 0, [2.4, 2.4, 2.4]);
  b.put('platformer-kit', 'coin-gold', [mx, 6.8, mz], 0, 2);
  // Das Gebälk, an dem die Glocke hängt: je ein Holm von Pfosten zu Pfosten und quer darüber der Glockenbalken.
  for (const x of [x0 + 0.35, x1 - 0.35]) b.put(TOWN, 'wall-wood-block', [x, 7.55, mz], 0, [0.22, 0.22, z1 - z0 - 0.7]);
  b.put(TOWN, 'wall-wood-block', [mx, 7.55, mz], 0, [x1 - x0 - 0.7, 0.22, 0.22]);
  satteldach(b, TOWN, 'roof-high', x0 - 0.2, z0 - 0.2, x1 + 0.2, z1 + 0.2, 8.8, 2.4);
}

/** Alles außer den Trennzeilen. */
export function stadtBauten(): Bau {
  const b = new Bau();
  ring(b);
  wege(b);
  kirchberg(b);
  glockenturm(b);
  return b;
}

/** Eine freizuhaltende Fläche. */
export interface Frei {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  name: string;
}

/** Was von der Spanne `[a, b]` bleibt, wenn `weg` herausgenommen ist. */
function ohne(spannen: readonly (readonly [number, number])[], a: number, b: number): [number, number][] {
  return spannen.flatMap(([p, q]) => {
    const out: [number, number][] = [];
    if (a > p) out.push([p, Math.min(q, a)]);
    if (b < q) out.push([Math.max(p, b), q]);
    return out;
  });
}

/** Wo wegen welcher Fläche gekürzt wurde (Meter Länge), für den Bericht und die Tests. */
export type Kuerzungen = Map<string, number>;

/**
 * Häuser entlang einer Spanne auf der Linie `quer` (waagrecht: z, sonst x). Was eine freizuhaltende Fläche berührt,
 * wird ausgespart.
 */
function haeuser(out: ZeilenHaus[], waagrecht: boolean, quer: number, von: number, bis: number, luecke: number | undefined, frei: readonly Frei[], kuerz: Kuerzungen): void {
  let spannen: [number, number][] = [[von, bis]];
  if (luecke !== undefined) spannen = ohne(spannen, luecke - LUECKE / 2, luecke + LUECKE / 2);
  const rand = TIEFE / 2 + 0.5;
  for (const f of frei) {
    const [q0, q1, a0, a1] = waagrecht ? [f.z0, f.z1, f.x0, f.x1] : [f.x0, f.x1, f.z0, f.z1];
    if (q1 <= quer - rand || q0 >= quer + rand) continue;
    const vorher = spannen.reduce((n, [p, q]) => n + q - p, 0);
    spannen = ohne(spannen, a0 - 0.5, a1 + 0.5);
    const weg = vorher - spannen.reduce((n, [p, q]) => n + q - p, 0);
    if (weg > 0.2) kuerz.set(f.name, (kuerz.get(f.name) ?? 0) + weg);
  }
  const rund = (v: number) => Math.round(v * 1000) / 1000;
  for (const [p, q] of spannen) {
    if (q - p < 3) continue;
    const n = Math.max(1, Math.round((q - p) / 8));
    const l = (q - p) / n;
    for (let i = 0; i < n; i += 1) {
      // Wand an Wand: Die Häuser einer Zeile stoßen ohne Spalt aneinander.
      const m = rund(p + l * (i + 0.5));
      const k = out.length;
      out.push({
        cx: waagrecht ? m : quer,
        cz: waagrecht ? quer : m,
        w: waagrecht ? rund(l) : TIEFE - 0.5,
        d: waagrecht ? TIEFE - 0.5 : rund(l),
        front: waagrecht ? (k % 2 ? 'n' : 's') : k % 2 ? 'w' : 'o',
        etagen: 2,
        from: `stadtneu-haus-${k}`,
      });
    }
  }
}

/** Alle Trennzeilen samt Sichtschutzhaus hinter jedem Durchgang, an einem Ende zur Zeile geschlossen. */
export function zeilenBau(frei: readonly Frei[], zeilen: readonly Zeile[] = ZEILEN): { bau: Bau; haeuser: ZeilenHaus[]; kuerzungen: Kuerzungen } {
  const b = new Bau();
  b.from = 'stadtneu-zeile';
  const kuerzungen: Kuerzungen = new Map();
  const haus: ZeilenHaus[] = [];
  for (const z of zeilen) {
    const waagrecht = z.von[1] === z.bis[1];
    const [a, c, quer] = waagrecht ? [z.von[0], z.bis[0], z.von[1]] : [z.von[1], z.bis[1], z.von[0]];
    haeuser(haus, waagrecht, quer, a, c, z.durch, frei, kuerzungen);
    if (z.durch === undefined || !z.seite) continue;
    const davor = haus.length;
    haeuser(haus, waagrecht, quer + z.seite * VERSATZ, z.durch - SCHUTZ_LANG / 2, z.durch + SCHUTZ_LANG / 2, undefined, frei, kuerzungen);
    // Steht dort kein Haus (Straße zum Nordtor), gibt es auch nichts zu schließen: Das Ende ragte sonst in die Straße.
    if (haus.length === davor) continue;
    // Das Ende zwischen Zeile und Sichtschutzhaus schließen.
    const ende = z.durch + SCHUTZ_LANG / 2 - 0.8;
    const [p, q] = [quer + z.seite * (TIEFE / 2 - 0.3), quer + z.seite * (VERSATZ - TIEFE / 2 + 0.3)].sort((m, n) => m - n) as [number, number];
    const [x0, z0, x1, z1] = waagrecht ? [ende - 0.4, p, ende + 0.4, q] : [p, ende - 0.4, q, ende + 0.4];
    if (!frei.some((f) => x0 < f.x1 && x1 > f.x0 && z0 < f.z1 && z1 > f.z0)) {
      b.stoff = 'kalk';
      quader(b, x0, z0, x1, z1);
      delete b.stoff;
    }
  }
  return { bau: b, haeuser: haus, kuerzungen };
}

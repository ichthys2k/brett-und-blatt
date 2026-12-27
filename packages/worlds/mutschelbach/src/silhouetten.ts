/*
 * Fernsilhouetten (Probe): Aus den Häuserteilen wird ein grober Klotz-Nachbau (Wände als Quader, Dächer und Turmhelme),
 * der dort steht, wo die echten Häuser ausgeblendet sind. Rein, ohne three und DOM.
 */
import { placementBox, type KenneyBox } from '@brett-und-blatt/kenney3d/light';
import { ALBTRAUF_HOEHE } from './albtrauf';
import type { WeltTeil } from './spec';

export type FernFarbe = 'putz' | 'holz' | 'dach' | 'stein' | 'helm' | 'fels';
type V = [number, number, number];

/** Eine Fläche der Silhouette: Dreieck mit Farbe. */
export interface FernDreieck {
  a: V;
  b: V;
  c: V;
  farbe: FernFarbe;
  /** Farbe des Teils aus dem Welt-Editor, falls gesetzt. */
  eigen?: readonly [number, number, number];
}

const WAENDE: Readonly<Record<string, FernFarbe>> = {
  'wall-block': 'putz',
  'wall-wood-block': 'holz',
  wall: 'stein',
  'tower-square-base': 'stein',
  'tower-square-mid': 'stein',
  'tower-square-mid-open': 'stein',
  'tower-hexagon-base': 'stein',
};
const SPITZEN: Readonly<Record<string, FernFarbe>> = { 'roof-point': 'dach', 'tower-square-top-roof-high': 'helm', 'tower-hexagon-roof': 'helm' };
/** Kleinere Teile (Stege, Simse) sieht man aus der Ferne nicht. */
const MIN_HOEHE = 1.6;
/** Ab dieser Höhe (m) bekommen Wände einen Sockel von `SOCKEL` Metern nach unten. */
const HOCH_AB = 25;
const SOCKEL = 9;

function quader(out: FernDreieck[], { min: [x0, y0, z0], max: [x1, y1, z1] }: KenneyBox, farbe: FernFarbe, eigen?: readonly [number, number, number]): void {
  const viereck = (a: V, b: V, c: V, d: V) => out.push({ a, b, c, farbe, eigen }, { a, b: c, c: d, farbe, eigen });
  viereck([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  viereck([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
  viereck([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
  viereck([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  viereck([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
}

/** Satteldach mit First entlang `entlang`: zwei Flächen und zwei Giebel. */
function satteldach(out: FernDreieck[], { min: [x0, y0, z0], max: [x1, y1, z1] }: KenneyBox, entlang: 'x' | 'z'): void {
  const farbe = 'dach';
  const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const f: [V, V] = entlang === 'x' ? [[x0, y1, mz], [x1, y1, mz]] : [[mx, y1, z0], [mx, y1, z1]];
  const tri = (a: V, b: V, c: V) => out.push({ a, b, c, farbe });
  if (entlang === 'x') {
    tri([x0, y0, z1], [x1, y0, z1], f[1]);
    tri([x0, y0, z1], f[1], f[0]);
    tri([x1, y0, z0], [x0, y0, z0], f[0]);
    tri([x1, y0, z0], f[0], f[1]);
    tri([x1, y0, z1], [x1, y0, z0], f[1]);
    tri([x0, y0, z0], [x0, y0, z1], f[0]);
  } else {
    tri([x1, y0, z1], [x1, y0, z0], f[0]);
    tri([x1, y0, z1], f[0], f[1]);
    tri([x0, y0, z0], [x0, y0, z1], f[1]);
    tri([x0, y0, z0], f[1], f[0]);
    tri([x0, y0, z1], [x1, y0, z1], f[1]);
    tri([x1, y0, z0], [x0, y0, z0], f[0]);
  }
}

function pyramide(out: FernDreieck[], { min: [x0, y0, z0], max: [x1, y1, z1] }: KenneyBox, farbe: FernFarbe): void {
  const s: V = [(x0 + x1) / 2, y1, (z0 + z1) / 2];
  const ecken: V[] = [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]];
  ecken.forEach((e, i) => out.push({ a: e, b: ecken[(i + 1) % 4]!, c: s, farbe }));
}

/** Die Silhouette aus einer Liste von Teilen. */
export function fernDreiecke(teile: readonly WeltTeil[]): FernDreieck[] {
  const out: FernDreieck[] = [];
  // Zwei Dachhälften eines Hauses stehen nacheinander in der Liste und werden zu einem Dach.
  let halb: { teil: WeltTeil; box: KenneyBox } | null = null;
  const entlang = (t: WeltTeil): 'x' | 'z' => (t.rotY === 90 || t.rotY === 270 ? 'x' : 'z');
  const offen = () => {
    if (halb) satteldach(out, halb.box, entlang(halb.teil));
    halb = null;
  };
  for (const t of teile) {
    const wand = WAENDE[t.model];
    const spitze = SPITZEN[t.model];
    if (t.model === 'roof-high') {
      const box = placementBox(t);
      if (halb && halb.teil.from === t.from && halb.teil.pos[1] === t.pos[1] && entlang(halb.teil) === entlang(t)) {
        const [a, b] = [halb.box, box];
        satteldach(out, { min: [Math.min(a.min[0], b.min[0]), a.min[1], Math.min(a.min[2], b.min[2])], max: [Math.max(a.max[0], b.max[0]), Math.max(a.max[1], b.max[1]), Math.max(a.max[2], b.max[2])] }, entlang(t));
        halb = null;
      } else {
        offen();
        halb = { teil: t, box };
      }
    } else if (spitze) {
      pyramide(out, placementBox(t), spitze);
    } else if (wand) {
      const box = placementBox(t);
      // Bauten auf Bergen reichen tiefer: Die grobe Kulisse kappt die Gipfel, sonst schwebten sie.
      if (box.min[1] > HOCH_AB) box.min = [box.min[0], box.min[1] - SOCKEL, box.min[2]];
      if (box.max[1] - box.min[1] >= MIN_HOEHE) quader(out, box, wand, t.farbe);
    } else if (t.model.startsWith('building-sample-')) {
      quader(out, placementBox(t), 'putz', t.farbe);
    }
  }
  offen();
  if (teile.some((t) => t.from === 'lichtenstein-wahrzeichen')) felsnase(out);
  return out;
}

/**
 * Der schmale Albtrauf unter dem Lichtenstein fehlt der groben Kulisse: ein Felsklotz knapp innerhalb der echten Hochfläche,
 * damit das Schlösschen aus der Ferne nicht in der Luft hängt. Mit echtem Gelände steckt er darin.
 */
function felsnase(out: FernDreieck[]): void {
  const oben = ALBTRAUF_HOEHE - 2;
  const u: V[] = [[226, 0, 1130], [390, 0, 1130], [380, 0, 1006], [236, 0, 1006]];
  const o: V[] = [[268, oben, 1090], [340, oben, 1090], [336, oben, 1012], [270, oben, 1012]];
  const viereck = (a: V, b: V, c: V, d: V) => out.push({ a, b, c, farbe: 'fels' }, { a, b: c, c: d, farbe: 'fels' });
  u.forEach((p, i) => viereck(p, u[(i + 1) % 4]!, o[(i + 1) % 4]!, o[i]!));
  viereck(o[0]!, o[1]!, o[2]!, o[3]!);
}

/** Eine Schicht Häuser, so wie die Bühne sie zeichnet: ihre Sichtweite. */
export interface FernSchicht {
  teile: readonly WeltTeil[];
  sicht: number;
}

/** Jedes wievielte Fenster nachts leuchtet. */
const JEDES_FENSTER = 4;

/** Orte der nachts leuchtenden Fenster. */
export function fernFenster(teile: readonly WeltTeil[]): V[] {
  let n = 0;
  return teile.flatMap((t) => {
    if (!t.model.includes('window') || n++ % JEDES_FENSTER !== 0) return [];
    const { min, max } = placementBox(t);
    return [[(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] as V];
  });
}

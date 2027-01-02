/*
 * Die übrigen Bäume der Welt (Stadtumland, Orte, Landschaften) sind als Kenney-Platzierungen gespeichert. Daran ändert sich
 * nichts: Modellname, Standort, Größe, Kollision und Fällen bleiben. Nur beim Zeichnen bekommt jede Art eine Comic-Form
 * (`form.ts`), in den Kasten des alten Modells eingepasst. Palmen, Schneetannen und krumme Bäume bleiben. Nur three, ohne DOM.
 */
import { kenneyModelBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { Color, Matrix4, Quaternion, SRGBColorSpace, Vector3, type BufferGeometry } from 'three';
import { baumEigen, geteilteForm, sparForm, type Art } from './form';

const MODELLE: Readonly<Record<string, RegExp>> = {
  'nature-kit': /^tree_(default|fat|oak|tall|detailed|plateau|small|simple|thin|blocks|cone|pine)/,
  'fantasy-town-kit': /^tree(-high(-round)?)?$/,
  'platformer-kit': /^tree(-pine(-small)?)?$/,
};

/** Welche Comic-Form ein Teil bekommt; `null` = bleibt, wie es ist. */
export function baumArt({ kit, model }: Pick<KenneyPlacement, 'kit' | 'model'>): Art | null {
  if (!MODELLE[kit]?.test(model)) return null;
  if (/pine|cone/.test(model)) return 'fichte';
  return model.includes('plateau') ? 'schirm' : 'buche';
}

const farben = (l: readonly string[]) => l.map((c) => new Color(c));
const LAUB = farben(['#4e8533', '#5c9438', '#6ba23e', '#7dab3a', '#8cb547']);
const NADEL = farben(['#2b5236', '#325c3a', '#3a6440']);
const HERBST = farben(['#b0601f', '#c98a26', '#9a4a1f']);

/** Laubfarbe (linear) eines Baums: nach Art und Stelle, eine eigene Farbe der Platzierung geht vor. */
export function laubFarbe(p: Pick<KenneyPlacement, 'model' | 'pos' | 'farbe'>, art: Art, out = new Color()): Color {
  const { hell, warm } = baumEigen(p.pos[0], p.pos[2]);
  if (p.farbe) out.setRGB(p.farbe[0] / 255, p.farbe[1] / 255, p.farbe[2] / 255, SRGBColorSpace).multiplyScalar(0.8);
  else {
    const palette = p.model.includes('_fall') ? HERBST : art === 'fichte' ? NADEL : LAUB;
    out.copy(palette[Math.floor(Math.abs(warm * 2 + hell * 3.7) * 7) % palette.length]!);
  }
  if (p.model.includes('_dark')) out.multiplyScalar(0.66);
  return out.offsetHSL(warm * 0.04, 0, 0).multiplyScalar(hell);
}

/** Bei diesem Wert unter der Kronenmitte (in Kronen-Halbmessern) steht der Boden. */
const FUSS: Readonly<Record<Art, number>> = { buche: 1.45, fichte: 1.55, schirm: 1.45 };
/** So viel üppiger als das schmale Modell; die Kollision bleibt am Stamm. */
const BREITER: Readonly<Record<Art, number>> = { buche: 1.12, fichte: 1.18, schirm: 1.3 };

/** Mindestens so breit wie dieser Anteil der Höhe-Streckung. */
const SCHLANK: Readonly<Record<Art, number>> = { buche: 0.68, fichte: 0.6, schirm: 0.9 };

const masse = new Map<Art, { breit: number; oben: number }>();
/** Halbe Breite und Scheitel der Krone einer Form. */
function kronenMass(art: Art): { breit: number; oben: number } {
  let m = masse.get(art);
  if (m) return m;
  const g = geteilteForm(art, 'mittel', 'normal');
  const ort = g.getAttribute('position');
  const laub = g.getAttribute('aLeaf');
  let [x0, x1, oben] = [0, 0, 0];
  for (let i = 0; i < ort.count; i += 1) {
    if (laub.getX(i) < 0.5) continue;
    x0 = Math.min(x0, ort.getX(i));
    x1 = Math.max(x1, ort.getX(i));
    oben = Math.max(oben, ort.getY(i));
  }
  masse.set(art, (m = { breit: (x1 - x0) / 2, oben }));
  return m;
}

const HOCH = new Vector3(0, 1, 0);

/** Bringt eine Form in den Modellraum des ersetzten Modells: gleiche Höhe, ähnliche Breite, Fuß am Boden. */
export function einpassen(p: KenneyPlacement, art: Art, out = new Matrix4()): Matrix4 {
  const { min, max } = kenneyModelBox(p);
  const { breit, oben } = kronenMass(art);
  const eigen = baumEigen(p.pos[0], p.pos[2]);
  const hoch = (max[1] / (oben + FUSS[art])) * (0.96 + (eigen.hoch - 0.9) * 0.36);
  // Sehr schlanke Modelle würden als Laubbaum zur Säule: eine Mindestbreite im Verhältnis zur Höhe.
  const quer = Math.max((Math.max(max[0] - min[0], max[2] - min[2]) / (2 * breit)) * BREITER[art], hoch * SCHLANK[art]) * eigen.breit;
  return out.compose(new Vector3(0, FUSS[art] * hoch, 0), new Quaternion().setFromAxisAngle(HOCH, eigen.dreh), new Vector3(quer, hoch, quer));
}

const formen = new Map<string, BufferGeometry>();
function form(art: Art, hoechstens: number): BufferGeometry {
  const key = `${art}|${hoechstens}`;
  let g = formen.get(key);
  if (!g) formen.set(key, (g = sparForm(art, hoechstens)));
  return g;
}

/** Feste Ecken eines Baums im Modellraum, mit höchstens `hoechstens` Dreiecken. */
export function baumTeil(p: KenneyPlacement, art: Art, hoechstens: number): { positions: Float32Array; normals: Float32Array; colors: Float32Array; indices: Uint32Array } {
  const g = form(art, hoechstens);
  const passt = einpassen(p, art);
  const ort = g.getAttribute('position');
  const normal = g.getAttribute('normal');
  const farbe = g.getAttribute('color');
  const laub = g.getAttribute('aLeaf');
  const n = ort.count;
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const e = passt.elements;
  // Normalen gestreckter Körper: durch das Quadrat der Streckung.
  const s = [0, 4, 8].map((o) => 1 / (e[o]! ** 2 + e[o + 1]! ** 2 + e[o + 2]! ** 2));
  const eigen = laubFarbe(p, art);
  const v = new Vector3();
  for (let i = 0; i < n; i += 1) {
    v.fromBufferAttribute(ort, i).applyMatrix4(passt).toArray(positions, i * 3);
    const [nx, ny, nz] = [normal.getX(i) * s[0]!, normal.getY(i) * s[1]!, normal.getZ(i) * s[2]!];
    v.set(e[0]! * nx + e[4]! * ny + e[8]! * nz, e[1]! * nx + e[5]! * ny + e[9]! * nz, e[2]! * nx + e[6]! * ny + e[10]! * nz)
      .normalize()
      .toArray(normals, i * 3);
    const b = laub.getX(i) > 0.5;
    colors[i * 3] = farbe.getX(i) * (b ? eigen.r : 1);
    colors[i * 3 + 1] = farbe.getY(i) * (b ? eigen.g : 1);
    colors[i * 3 + 2] = farbe.getZ(i) * (b ? eigen.b : 1);
  }
  return { positions, normals, colors, indices: Uint32Array.from(g.getIndex()!.array) };
}

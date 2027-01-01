import { hasKenneyModel, placementBox, type KenneyBox } from '@brett-und-blatt/kenney3d/light';
import { ZELLE, haus, hausFlaeche, platzHinweise, rasten, stempeln, type Hinweis, type TeilSpec } from '@brett-und-blatt/weltbau';
import type { EditorZustand } from './typen';

/** Grundfläche, auf die der Zeiger zeigt, auf das Raster gerastet. Häuser rasten so, dass ihre Kanten auf Zellkanten liegen. */
export function gerastet(z: EditorZustand, x: number, zz: number): [number, number] {
  if (z.werkzeug === 'haus' && (z.raster === 'zelle' || z.raster === 'halb')) {
    const achse = (v: number, zellen: number) => (zellen % 2 === 0 ? (Math.round(v / ZELLE - 0.5) + 0.5) * ZELLE : Math.round(v / ZELLE) * ZELLE);
    return [rasten(achse(x, z.haus.breite), 0.001), rasten(achse(zz, z.haus.tiefe), 0.001)];
  }
  const schritt = z.raster === 'zelle' ? ZELLE : z.raster === 'halb' ? ZELLE / 2 : z.raster === 'fein' ? 0.3 : 0;
  return [rasten(x, schritt), rasten(zz, schritt)];
}

/** Höhe des Bodens (erzeugt + geändert) bei `(x, z)`. */
export function grundHoehe(z: Pick<EditorZustand, 'basis' | 'feld'>, x: number, zz: number): number {
  return z.basis(x, zz) + z.feld.delta(x, zz);
}

/** Teile, die ein Klick an `(x, zz)` setzen würde (leer, wenn das Werkzeug nichts setzt oder nichts gewählt ist). */
export function specsFuer(z: EditorZustand, x: number, zz: number): TeilSpec[] {
  // Gesetzt wird auf dem Boden unter dem Zeiger; `z.hoehe` hebt darüber an.
  const hoehe = Math.round((z.hoehe + grundHoehe(z, x, zz)) * 100) / 100;
  if (z.werkzeug === 'setzen' && z.palette) {
    const s = z.palette.skala;
    const scale = typeof s === 'number' ? s * z.skalaFaktor : ([s[0] * z.skalaFaktor, s[1] * z.skalaFaktor, s[2] * z.skalaFaktor] as [number, number, number]);
    const spec: TeilSpec = { kit: z.palette.kit, model: z.palette.model, pos: [x, hoehe, zz], rotY: z.rotY, scale };
    if (z.fest) spec.solid = true;
    return [spec];
  }
  if (z.werkzeug === 'haus') return haus({ ...z.haus, x, z: zz, y: hoehe });
  if (z.werkzeug === 'vorlage' && z.vorlage) return stempeln(z.vorlage, x, zz, z.viertel, z.gespiegelt).map((t) => ({ ...t, pos: [t.pos[0], t.pos[1] + hoehe, t.pos[2]] as [number, number, number] }));
  return [];
}

export interface Vorschau {
  specs: TeilSpec[];
  boxen: KenneyBox[];
  hinweise: Hinweis[];
}

export function vorschauFuer(z: EditorZustand, x: number, zz: number): Vorschau {
  const specs = specsFuer(z, x, zz);
  const boxen = specs.filter((s) => hasKenneyModel(s)).map((s) => placementBox(s));
  if (boxen.length === 0) return { specs, boxen, hinweise: [] };
  const flaeche =
    z.werkzeug === 'haus'
      ? hausFlaeche({ x, z: zz, breite: z.haus.breite, tiefe: z.haus.tiefe })
      : { x0: Math.min(...boxen.map((b) => b.min[0])), z0: Math.min(...boxen.map((b) => b.min[2])), x1: Math.max(...boxen.map((b) => b.max[0])), z1: Math.max(...boxen.map((b) => b.max[2])) };
  const fest = specs.some((s) => s.solid);
  return { specs, boxen, hinweise: platzHinweise(flaeche, fest, { sperren: z.sperren, blocker: z.blocker }) };
}

/*
 * Alles Gewachsene in einem Rechteck der Welt: Landschaften (nah und fern), Orte darin und der Wald am Albtrauf, mit den festen
 * Stämmen und Felsen. Für Nutzer, die die Welt als Ganzes brauchen (Schneeball Royale), während die Bühne nur die Nähe rechnet.
 * Gras und Kleinzeug bleiben weg. Rein, ohne three und DOM.
 */
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { baueBiome, type BiomTeil } from './biome';
import { BIOME } from './biome/index';
import { FernKacheln, fernOrte } from './fernKacheln';
import type { Rechteck } from './ferne';
import { ABSCHNITT } from './physik';
import type { Blocker } from './spec';
import { traufWald } from './trauf';
import type { Welt } from './welt';

export interface Bewuchs {
  teile: BiomTeil[];
  blocker: Blocker[];
}

/** Rasterweite des Trauf-Walds: weiter als auf der Bühne, die ihn als eigene Schicht zeichnet. */
const TRAUF_RASTER = 9;

const KRONEN = ['tree_default', 'tree_pineRoundA'] as const;
/** Breite der Modelle bei Größe 1. */
const breite = (model: string): number => {
  const b = placementBox({ kit: 'nature-kit', model, pos: [0, 0, 0], rotY: 0, scale: 1 });
  return b.max[0] - b.min[0];
};

/** Rechnet den Bewuchs und gibt dazwischen ab (`pause`), damit eine Ladeanzeige weiterläuft. */
export async function bewuchs(welt: Welt, r: Rechteck, pause: () => Promise<void> = () => Promise.resolve()): Promise<Bewuchs> {
  const innen = (x: number, z: number) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1;
  const out: Bewuchs = { teile: [], blocker: [] };
  const nimm = (teile: readonly BiomTeil[], blocker: readonly Blocker[]) => {
    for (const t of teile) if (innen(t.pos[0], t.pos[2])) out.teile.push(t);
    for (const b of blocker) if (innen((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)) out.blocker.push(b);
  };
  const [nah, fern] = [baueBiome(welt, BIOME), fernOrte(welt)];
  nimm(nah.gross, nah.blocker);
  nimm(fern.gross, fern.blocker);
  const kacheln = new FernKacheln(welt);
  for (let ix = Math.floor(r.x0 / ABSCHNITT); ix * ABSCHNITT < r.x1; ix += 1) {
    await pause();
    for (let iz = Math.floor(r.z0 / ABSCHNITT); iz * ABSCHNITT < r.z1; iz += 1) {
      const k = kacheln.at(ix, iz);
      if (k) nimm(k.gross, k.blocker);
    }
  }
  const weiten = KRONEN.map(breite);
  for (const [i, k] of traufWald(TRAUF_RASTER).entries()) {
    if (!innen(k.x, k.z)) continue;
    const art = k.nadel ? 1 : 0;
    const y = welt.relief.y(k.x, k.z);
    const scale = (2 * k.r) / weiten[art]!;
    out.teile.push({ id: `trauf-${i}`, kit: 'nature-kit', model: KRONEN[art]!, pos: [k.x, y - 0.3, k.z], rotY: 0, scale, from: 'biom' });
    out.blocker.push({ x0: k.x - 0.4, z0: k.z - 0.4, x1: k.x + 0.4, z1: k.z + 0.4, from: 'biom', y0: y - 0.3, y1: y + 3 });
  }
  return out;
}

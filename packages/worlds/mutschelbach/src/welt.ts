import { Bau } from './bau';
import { Kollision } from './kollision';
import { WELT_R, WELT_SEED, type Blocker, type WeltTeil } from './spec';
import { baueOrte } from './orte';
import { baueSchmuck } from './schmuck';
import { baueHaeuser, baueMarkt, baueMauer, baueStrassen } from './stadt';
import { buildUmland } from './umland';
import { baueBurg, baueWahrzeichen } from './wahrzeichen';

export interface Welt {
  teile: WeltTeil[];
  blocker: Blocker[];
  kollision: Kollision;
  haeuser: number;
  baeume: number;
}

/** Baut die ganze Welt: Stadt, Wahrzeichen, Umland und Burg. Deterministisch je Seed. */
export function buildWelt(seed = WELT_SEED, radius = WELT_R): Welt {
  const b = new Bau();
  baueMauer(b);
  baueStrassen(b);
  const markt = baueMarkt(b);
  const sperren = [markt, ...baueWahrzeichen(b), ...baueOrte(b)];
  const haeuser = baueHaeuser(b, sperren, seed);
  baueSchmuck(b, seed);
  baueBurg(b);
  const u = buildUmland(seed, radius);
  const teile = [...b.teile, ...u.teile];
  const blocker = [...b.blocker, ...u.blocker];
  return { teile, blocker, kollision: new Kollision(blocker), haeuser, baeume: u.baeume };
}

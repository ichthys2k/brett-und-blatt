import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { placementBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import dachHuellen from './dachHuellen.json';
import { greifHorste } from './greifen';
import { Kollision } from './kollision';
import type { Blocker } from './spec';
import { stempelStellen } from './stempel';
import type { Welt } from './welt';

/*
 * Feste Körper für alles, was gezeichnet wird, aber keinen Block in `Welt.blocker` hat: Dächer und Zelte als schräge Netze
 * (konvexe Hülle des Modells, `scripts/3d/dach-huellen.mjs`), Obergeschosse, Turmschäfte, Schornsteine, Pfosten, Kisten,
 * Felsen und Stämme als Quader auf ihrer wirklichen Höhe. Die Körper gelten nur für die Physik der eigenen Figur; das
 * Raster (`welt.blocker`: Gehen, Tiere, Sehstrahl, freie Plätze) und die Bauten selbst bleiben unverändert. Rein, ohne three.
 */

const HUELLEN = dachHuellen as Record<string, { v: number[]; i: number[] }>;

/** Ganze Box des Teils. Wandplatten (Fenster, Türen) hängen vor einem Block und bleiben offen. */
const VOLL = /^(wall-block|wall-wood-block|wall|wall-pillar|tower-(square|hexagon)-(base|mid|top)|chimney|crate|barrel|chest|cart|stall|hedge|rock|stone-mountain|cliff_|block-|log|stump)/;
const OFFEN = /(window|doorway|detail|open|roof|flat|small)/;
/** Schlanke Teile: nur der Pfosten ist fest. */
const PFOSTEN = /^(pillar-|lantern$)/;
/** Bäume und Kakteen: nur der Stamm ist fest. */
const STAMM = /^(tree_|cactus_|crops_bambooStageA)/;
/** Begehbare Gebäude bringen ihre Wände selbst mit (`Teil.from`); nur ihre Dächer werden hier fest. */
const EIGENE_WAENDE = /^rathaus(-bibliothek)?$/;
/** Flacheres übersteigt man ohnehin. */
const MIN_HOEHE = 0.35;

type Teil = KenneyPlacement;

/** Schräge Körper der Dächer und Zelte unter den Teilen. */
export function dachColliders(teile: readonly Teil[], kennung = 'dach'): WorldStaticColliderSpec[] {
  const out: WorldStaticColliderSpec[] = [];
  teile.forEach((t, n) => {
    const h = HUELLEN[`${t.kit}/${t.model}`];
    if (!h || (t as { versunken?: boolean }).versunken) return;
    const s = typeof t.scale === 'number' ? [t.scale, t.scale, t.scale] : (t.scale ?? [1, 1, 1]);
    const r = ((t.rotY ?? 0) * Math.PI) / 180;
    const cos = Math.cos(r);
    const sin = Math.sin(r);
    const vertices = new Float32Array(h.v.length);
    for (let k = 0; k < h.v.length; k += 3) {
      const x = h.v[k]! * s[0]!;
      const z = h.v[k + 2]! * s[2]!;
      vertices[k] = t.pos[0] + x * cos + z * sin;
      vertices[k + 1] = t.pos[1] + h.v[k + 1]! * s[1]!;
      vertices[k + 2] = t.pos[2] - x * sin + z * cos;
    }
    out.push({ kind: 'trimesh', id: `${kennung}-${n}`, vertices, indices: Uint32Array.from(h.i) });
  });
  return out;
}

/** Quader für Teile ohne eigenen Block (`blocker` sagt, was schon fest ist). */
export function dingColliders(teile: readonly (Teil & { from?: string; solid?: boolean; versunken?: boolean })[], blocker: readonly Blocker[], kennung = 'ding'): WorldStaticColliderSpec[] {
  const raster = new Kollision(blocker);
  const out: WorldStaticColliderSpec[] = [];
  teile.forEach((t, n) => {
    if (t.solid || t.versunken || EIGENE_WAENDE.test(t.from ?? '')) return;
    const pfosten = PFOSTEN.test(t.model);
    const stamm = STAMM.test(t.model);
    if (!pfosten && !stamm && (!VOLL.test(t.model) || OFFEN.test(t.model))) return;
    const { min, max } = placementBox(t);
    const cx = (min[0] + max[0]) / 2;
    const cz = (min[2] + max[2]) / 2;
    const oben = stamm ? Math.min(max[1], min[1] + 3.5) : max[1];
    if (oben - min[1] < MIN_HOEHE || raster.blockedAt(cx, cz, 0, oben - 0.3)) return;
    const grenze = pfosten ? 0.2 : stamm ? 0.4 : Infinity;
    out.push({
      kind: 'cuboid',
      id: `${kennung}-${n}`,
      position: [cx, (min[1] + oben) / 2, cz],
      half: [Math.max(0.05, Math.min(grenze, (max[0] - min[0]) / 2)), (oben - min[1]) / 2, Math.max(0.05, Math.min(grenze, (max[2] - min[2]) / 2))],
    });
  });
  return out;
}

/** Nur die Pfosten: für Brücken, Orte und Länder, deren übrige Teile schon eigene Körper haben. */
export const pfosten = <T extends Teil>(teile: readonly T[]): T[] => teile.filter((t) => PFOSTEN.test(t.model));

/** Eigene Aufbauten ohne Kenney-Teile: die Wimpelpfähle der Greifenhorste und die Stempelpulte. */
export function aufbautenColliders(welt: Welt): WorldStaticColliderSpec[] {
  const stab = (id: string, x: number, y: number, z: number, hx: number, hoch: number, hz: number): WorldStaticColliderSpec => ({ kind: 'cuboid', id, position: [x, y + hoch / 2, z], half: [hx, hoch / 2, hz] });
  return [
    // Maße wie in `ui/Greifen.tsx` und `ui/Rundgang.tsx`.
    ...greifHorste(welt).map((h) => stab(`horst-${h.id}`, h.x + 1.6, h.y, h.z - 1.1, 0.1, 3.4, 0.1)),
    ...stempelStellen(welt).map((s) => stab(`pult-${s.id}`, s.x, s.y, s.z, 0.42, 1.1, 0.32)),
  ];
}

import type { KenneyPlacement, KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { buildingSpecById, gridToWorldCenter } from './catalog';
import { CASTLE, MOTIVE, TOWN, type HausMotiv, type HausStil, type MotivTeil, type TurmMotiv } from './kenney-motive';
import type { PlacedBuilding } from './village';

/*
 * Brezelbach 3D in Kenney-Optik (K5 #1851): übersetzt die gesetzten Bauwerke des Dorfs in Kenney-Platzierungen (CC0,
 * `@brett-und-blatt/kenney3d`). Nur Optik: Raster, Kollision (`buildVillageColliders`), Kosten, Freischaltungen und
 * Speicherstand bleiben unberührt. Welche Art welches Modell bekommt, steht allein in `kenney-motive.ts`. Rein, ohne
 * three und DOM; `test/kenney.test.ts` prüft Modelle, Lage und Höhen.
 *
 * Wandplatten des Fantasy Town Kit sind 1 m groß gebaut und werden auf die Zellen eines Hauses gestreckt (wie beim Dorf).
 */

/** Schalter für die reine Klötzchen-Optik (`?kenneybrezelbach=0`, gespeichert `0`, Weltmenü „Kenney-Optik“). */
export const KENNEY_SWITCH_KEY = 'brett-und-blatt:kenneybrezelbach';

export function kenneyBrezelbachEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('kenneybrezelbach');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v !== '0' && v !== 'aus';
}

/** Dicke der Wandplatten (Modell 0,1 tief, gestreckt auf 0,24 m). */
const PANEL_T = 2.4;

type Seite = 'n' | 's' | 'o' | 'w';
/** Drehung, die die Außenseite (+x im Modell) einer Wandplatte nach `seite` dreht. */
const OUTWARD_ROT: Record<Seite, KenneyRotY> = { o: 0, n: 90, w: 180, s: 270 };

const round = (v: number) => Math.round(v * 1000) / 1000;

function panel(out: MotivTeil[], stil: string, seite: Seite, edge: number, a0: number, a1: number, y: number, h: number, rising: 1 | -1 = 1): void {
  const rot = OUTWARD_ROT[seite];
  const len = a1 - a0;
  const mid = (a0 + a1) / 2;
  const zUp = seite === 'o' || seite === 'n';
  const mirror = (rising > 0) !== zUp;
  const scale: KenneyVec3 = [PANEL_T, h, mirror ? -len : len];
  const off = PANEL_T * 0.5;
  const kit = TOWN;
  if (seite === 'o') out.push({ kit, model: stil, pos: [edge - off, y, mid], rotY: rot, scale });
  else if (seite === 'w') out.push({ kit, model: stil, pos: [edge + off, y, mid], rotY: rot, scale });
  else if (seite === 'n') out.push({ kit, model: stil, pos: [mid, y, edge + off], rotY: rot, scale });
  else out.push({ kit, model: stil, pos: [mid, y, edge - off], rotY: rot, scale });
}

/** Haus aus Wandplatten im Ortsrahmen: Tür in der Mitte der Vorderseite (+z), Fenster daneben, Satteldach mit Giebeln. */
export function hausTeile(m: HausMotiv): MotivTeil[] {
  const out: MotivTeil[] = [];
  const x0 = -m.breite / 2;
  const x1 = m.breite / 2;
  const z0 = -m.tiefe / 2;
  const z1 = m.tiefe / 2;
  const fh = m.wandHoehe / m.stockwerke;
  const stil: HausStil = m.stil;
  const sides: { seite: Seite; edge: number; a: number; z: number }[] = [
    { seite: 'n', edge: z0, a: x0, z: x1 },
    { seite: 's', edge: z1, a: x0, z: x1 },
    { seite: 'w', edge: x0, a: z0, z: z1 },
    { seite: 'o', edge: x1, a: z0, z: z1 },
  ];
  for (const s of sides) {
    const door = s.seite === 's';
    const cuts = door ? [s.a, -0.6, 0.6, s.z] : [s.a, (s.a + s.z) / 2, s.z];
    for (let k = 0; k + 1 < cuts.length; k += 1) {
      const isDoor = door && k === 1;
      for (let f = 0; f < m.stockwerke; f += 1) {
        const y = f * fh;
        let model = f === 0 ? (k % 2 === 1 ? stil.fenster : stil.wand) : k % 2 === 0 ? stil.fenster : stil.oben;
        if (isDoor) model = f === 0 ? stil.tuer : stil.fenster;
        else if (door && f === 0) model = stil.fenster;
        panel(out, model, s.seite, s.edge, cuts[k]!, cuts[k + 1]!, y, fh);
      }
    }
  }
  // Satteldach: First entlang der längeren Seite, leichter Überstand.
  const top = m.wandHoehe;
  const alongX = x1 - x0 >= z1 - z0;
  const half = (alongX ? z1 - z0 : x1 - x0) / 2;
  const rise = Math.min(2.2, half * 0.8);
  const sy = rise / 1.14;
  const over = 0.12;
  if (alongX) {
    for (const sgn of [-1, 1]) {
      out.push({ kit: TOWN, model: 'roof-high', pos: [0, top, sgn * (half / 2)], rotY: sgn < 0 ? 270 : 90, scale: [half + over, sy, x1 - x0 + 0.1] });
    }
    for (const seite of ['w', 'o'] as const) {
      const edge = seite === 'w' ? x0 : x1;
      panel(out, stil.giebel, seite, edge, z0, 0, top, rise, 1);
      panel(out, stil.giebel, seite, edge, 0, z1, top, rise, -1);
    }
  } else {
    for (const sgn of [-1, 1]) {
      out.push({ kit: TOWN, model: 'roof-high', pos: [sgn * (half / 2), top, 0], rotY: sgn < 0 ? 0 : 180, scale: [half + over, sy, z1 - z0 + 0.1] });
    }
    for (const seite of ['n', 's'] as const) {
      const edge = seite === 'n' ? z0 : z1;
      panel(out, stil.giebel, seite, edge, x0, 0, top, rise, 1);
      panel(out, stil.giebel, seite, edge, 0, x1, top, rise, -1);
    }
  }
  return [...out, ...(m.zusatz ?? [])];
}

/** Burgturm im Ortsrahmen: Sockel, zwei Fenstergeschosse, Spitzdach (Maße wie der Rathausturm des Dorfs). */
export function turmTeile(m: TurmMotiv): MotivTeil[] {
  const w = m.breite;
  const seg = m.geschoss;
  const sx = w / 0.94;
  const sy = seg / 1.01;
  return [
    { kit: CASTLE, model: 'tower-square-base', pos: [0, 0, 0], scale: [w, sy, w] },
    { kit: CASTLE, model: 'tower-square-mid-windows', pos: [0, seg, 0], rotY: 270, scale: [sx, sy, sx] },
    { kit: CASTLE, model: 'tower-square-mid-windows', pos: [0, 2 * seg, 0], rotY: 90, scale: [sx, sy, sx] },
    { kit: CASTLE, model: 'tower-square-top-roof-high', pos: [0, 3 * seg, 0], scale: [w, m.dach / 1.4, w] },
  ];
}

/** Teile eines Motivs im Ortsrahmen (Mitte des Grundrisses bei 0, 0; Boden bei y = 0). */
export function motivTeile(typeId: string): MotivTeil[] | null {
  if (!hasKenneyMotiv(typeId)) return null;
  const motiv = MOTIVE[typeId]!;
  if (motiv.art === 'haus') return hausTeile(motiv);
  if (motiv.art === 'turm') return turmTeile(motiv);
  return [...motiv.teile];
}

/** Kenney-Platzierungen eines gesetzten Bauwerks in Weltkoordinaten (Drehung um die Mitte des Grundrisses). */
export function kenneyForItem(item: PlacedBuilding): KenneyPlacement[] {
  const spec = buildingSpecById(item.typeId);
  const teile = motivTeile(item.typeId);
  if (!spec || !teile) return [];
  const [cx, cz] = gridToWorldCenter(item.gx, item.gz, spec, item.rot);
  const th = (item.rot * Math.PI) / 2;
  const c = Math.round(Math.cos(th));
  const s = Math.round(Math.sin(th));
  return teile.map((p) => {
    // three.js `rotation.y`: (x, z) → (x·cos + z·sin, −x·sin + z·cos)
    const x = p.pos[0] * c + p.pos[2] * s;
    const z = -p.pos[0] * s + p.pos[2] * c;
    return {
      kit: p.kit,
      model: p.model,
      pos: [round(cx + x), round(p.pos[1]), round(cz + z)] as KenneyVec3,
      rotY: ((((p.rotY ?? 0) + item.rot * 90) % 360) as KenneyRotY),
      scale: p.scale,
    };
  });
}

/** Hat die Art ein Kenney-Motiv? (sonst bleibt die bisherige Darstellung) */
export function hasKenneyMotiv(typeId: string): boolean {
  return Object.prototype.hasOwnProperty.call(MOTIVE, typeId);
}

/** Alle Platzierungen des Dorfs. */
export function kenneyForVillage(items: readonly PlacedBuilding[]): KenneyPlacement[] {
  return items.flatMap(kenneyForItem);
}

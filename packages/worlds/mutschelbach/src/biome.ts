/*
 * Landschaften mit Pflanzen, Orten und Tieren als Daten (#2256, Etappe 8 der Tier-Biome, #2248). Jede Landschaft ist ein
 * `Biom` (eine Datei je Landschaft); hier steht, wie daraus Zierde wird. Wie in den Echaz-Auen (`auen.ts`) gilt: Nichts steht
 * in `Welt.teile` oder wird gespeichert, das Gelände bleibt unverändert, und was Spielende bauen, setzen oder formen, hat
 * Vorrang. Dicke Stämme und Felsen haben eigene Blocker für Physik und Tiere. Kennungen folgen aus dem festen Raster.
 * Rein, ohne three und DOM.
 */
import { imStausee } from './stausee/form';
import { aufKartenOrt } from './kartenSperren';
import { inTuebingen, regenwaldTiefe } from './geo/tuebingen';
import { hasKenneyModel, placementBox, type KenneyPlacement, type KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { Landschaft, Wirkung, ZierWesen } from '@brett-und-blatt/weltbau';
import { belegt, type AuenWelt } from './auen';
import { albwegDistance } from './ferne';
import { HIER, LAGEN, dreheGrad, rectLokal, rectWelt, toWelt, type LandId } from './lage';
import { bambusWegWelt, brueckeNah, urwaldWegWelt, wuestenWegWelt } from './lande';
import { inOrtschaft } from './ortschaften';
import { ACHALM, aufLandstrasse, burgwegDistance, flussDistance } from './geografie';
import { WASSER_Y } from './relief';
import { hash2, seedNumber, valueNoise } from './rng';
import { HEIM_R, landwegDistance } from './kranz';
import type { Kollision } from './kollision';
import type { Schild } from './schilder';
import { STADT_R, type Blocker } from './spec';
import { neueStadtBelegt } from './stadtNeu/an';

export type BiomTeil = KenneyPlacement & { id: string; from: string };

/** Eine Pflanze oder ein Stein aus der Streuung. */
export interface Pflanze {
  kit?: string;
  model: string;
  scale: number | [number, number, number];
  /** Einfarbig in diesem Ton (RGB 0..255). */
  farbe?: readonly [number, number, number];
  /** Fester Kern: halbe Breite und Höhe in Metern. */
  kern?: readonly [halb: number, hoch: number];
  /** Ein zweites Teil an derselben Stelle, `dy` über dem Boden (Liane in der Krone, Kappe auf einem Felsen). */
  dazu?: { model: string; dy: number; scale: number | [number, number, number]; farbe?: readonly [number, number, number] };
}

export interface Schicht {
  /** Rasterweite in Metern; je Feld höchstens eine Pflanze. */
  raster: number;
  /** Abstand zu Gebautem in Metern. */
  abstand: number;
  /** Große Dinge bleiben weiter sichtbar. */
  gross?: boolean;
  /** `w(k)` sind feste Zufallszahlen 0..1 des Felds. */
  waehle(w: (k: number) => number, x: number, z: number): Pflanze | null;
}

/** Ein Teil eines Orts, an seinem Platz `(x, z)` auf dem Boden. */
export interface OrtTeil {
  kit?: string;
  model: string;
  x: number;
  z: number;
  /** Höhe über dem Boden. */
  dy?: number;
  /** Höhe vom Boden an dieser Stelle statt am eigenen Platz: Teile eines Hauses oder Felsstapels bleiben bündig. */
  basis?: readonly [x: number, z: number];
  rotY?: KenneyRotY;
  scale?: number | [number, number, number];
  farbe?: readonly [number, number, number];
  kern?: readonly [halbX: number, hoch: number, halbZ: number];
}

/** Ein kleiner Ort: fällt ganz weg, wenn auf seiner Fläche etwas gebaut, geformt oder gesetzt ist. */
export interface Ort {
  id: string;
  flaeche: readonly [x0: number, z0: number, x1: number, z1: number];
  teile: readonly OrtTeil[];
  /** Weicht auch, wenn jemand nur in den Umriss eines seiner Teile gebaut hat (große Felsen ragen über die Fläche hinaus). */
  weichtGanz?: boolean;
}

export interface Biom {
  /** Die Streuung endet in einem verrauschten Saum statt an der Kante des Gebiets. */
  saum?: boolean;
  /** Fernes Land: Alle Angaben unten sind dann lokal und werden über seine Lage (`lage.ts`) in die Welt gestellt. */
  land?: LandId;
  landschaft: Landschaft;
  /** Bodenfarbe (RGB 0..255), die Wiese, Acker und Fels zur Mitte hin annehmen; `staerke` 0..1. */
  /** `fels`: eigener Ton für steile Wände. */
  boden: { farbe: readonly [number, number, number]; staerke: number; felsBleibt?: boolean; fels?: readonly [number, number, number] };
  schichten: readonly Schicht[];
  orte: readonly Ort[];
  /** Schilder mit dem Namen der Landschaft, zwei Pfosten stehen darunter. */
  schilder: readonly Schild[];
  wirkungen: readonly (Omit<Wirkung, 'p'> & { x: number; z: number })[];
  wesen: readonly (Omit<ZierWesen, 'p'> & { x: number; z: number })[];
}

export interface BiomInhalt {
  /** Bäume, Felsen und Orte. */
  gross: BiomTeil[];
  /** Gras, Blumen und Kleinzeug: nur in der Nähe. */
  klein: BiomTeil[];
  blocker: Blocker[];
  wirkungen: Wirkung[];
  wesen: ZierWesen[];
  schilder: Schild[];
}

/** Liegt `(x, z)` auf etwas, das frei bleiben muss: Stadt, Wege, Wasser, Burg? */
export function gesperrt(x: number, z: number): boolean {
  if (neueStadtBelegt(x, z)) return true;
  if (Math.max(Math.abs(x), Math.abs(z)) < STADT_R + 30) return true;
  if (flussDistance(x, z) < 22 || burgwegDistance(x, z) < 6 || albwegDistance(x, z) < 5) return true;
  // In der Heimat bleibt jede Pflanze, auch wo ein neuer Weg vorbeiführt.
  if ((Math.hypot(x, z) > HEIM_R || regenwaldTiefe(x, z) > 0) && landwegDistance(x, z) < 5) return true;
  if (bambusWegWelt(x, z) < 4 || urwaldWegWelt(x, z) < 4 || wuestenWegWelt(x, z) < 4 || brueckeNah(x, z) || aufKartenOrt(x, z)) return true;
  for (const d of [-5, 0, 5]) if (aufLandstrasse(x + d, z) || aufLandstrasse(x, z + d)) return true;
  return Math.hypot(x - ACHALM.x, z - ACHALM.z) < 20;
}

export interface BauWahl {
  /** Nur Orte, Schilder, Wirkungen und Tiere, keine Streuung. */
  ohneStreuung?: boolean;
  /** Nur die Streuung in diesem Rechteck (Kachel des fernen Landes, `fernKacheln.ts`). */
  ausschnitt?: { x0: number; z0: number; x1: number; z1: number };
  /** Gebautes, wenn es schon ausgerechnet ist. */
  gebaut?: Kollision;
}

export function baueBiome(welt: AuenWelt, biome: readonly Biom[], { ohneStreuung, ausschnitt, gebaut: fertig }: BauWahl = {}): BiomInhalt {
  const out: BiomInhalt = { gross: [], klein: [], blocker: [], wirkungen: [], wesen: [], schilder: [] };
  const { relief } = welt;
  const bearbeitet = (x0: number, z0: number, x1: number, z1: number) => Boolean(relief.bearbeitet?.(x0 - 2, z0 - 2, x1 + 2, z1 + 2));
  // Selbst Gebautes: neue Teile (auch ohne Kollision, etwa Wege und Blumen) und die Kästen alles fest Gesetzten.
  const eigenes = [
    ...welt.teile.filter((t) => t.from === 'bau' && hasKenneyModel(t)).map((t) => placementBox(t)).map((b) => ({ x0: b.min[0], z0: b.min[2], x1: b.max[0], z1: b.max[2] })),
    ...welt.blocker.filter((b) => b.from === 'bau'),
  ];
  const verbaut = (t: BiomTeil) => {
    if (!hasKenneyModel(t)) return false;
    const { min, max } = placementBox(t);
    return bearbeitet(min[0], min[2], max[0], max[2]) || eigenes.some((b) => b.x0 < max[0] && b.x1 > min[0] && b.z0 < max[2] && b.z1 > min[2]);
  };
  for (const biom of biome) {
    // Gebiet, Orte, Raster und Schilder sind lokal; Boden, Sperren und alles Ergebnis liegen in der Welt.
    const lage = biom.land ? LAGEN[biom.land] : HIER;
    const { id, gebiet } = biom.landschaft;
    const seed = seedNumber(id);
    const gebaut = fertig ?? belegt(welt, rectWelt(lage, gebiet));
    const frei = (x: number, z: number, abstand: number) => !gebaut.blocked(x, z, abstand) && !relief.boden?.(x, z) && !bearbeitet(x, z, x, z) && !imStausee(x, z) && !inOrtschaft(x, z, abstand);
    const block = (lx: number, lz: number, hx: number, hoch: number, hz: number) => {
      const y = relief.y(...toWelt(lage, lx, lz));
      out.blocker.push({ ...rectWelt(lage, { x0: lx - hx, z0: lz - hz, x1: lx + hx, z1: lz + hz }), from: 'biom', y0: y - 0.3, y1: y + hoch });
    };
    const teil = (liste: BiomTeil[], tid: string, t: OrtTeil) => {
      const [x, z] = toWelt(lage, t.x, t.z);
      const y = relief.y(...toWelt(lage, ...(t.basis ?? ([t.x, t.z] as const)))) + (t.dy ?? 0);
      liste.push({ id: `biom-${tid}`, kit: t.kit ?? 'nature-kit', model: t.model, pos: [x, y, z], rotY: dreheGrad(lage, t.rotY ?? 0) as KenneyRotY, scale: t.scale ?? 1, ...(t.farbe ? { farbe: t.farbe } : {}), from: 'biom' });
    };

    // Orte zuerst: Die Streuung hält Abstand zu ihnen.
    const belegteOrte: Ort['flaeche'][] = [];
    for (const ort of biom.orte) {
      belegteOrte.push(ort.flaeche);
      if (ausschnitt) continue;
      const { x0, z0, x1, z1 } = rectWelt(lage, { x0: ort.flaeche[0], z0: ort.flaeche[1], x1: ort.flaeche[2], z1: ort.flaeche[3] });
      let ok = !bearbeitet(x0, z0, x1, z1);
      for (let x = x0; ok && x <= x1; x += 1) for (let z = z0; ok && z <= z1; z += 1) ok = !gebaut.blocked(x, z, 0.6) && !relief.boden?.(x, z);
      if (!ok) continue;
      const teile: BiomTeil[] = [];
      ort.teile.forEach((t, i) => teil(teile, `${id}-${ort.id}-${i}`, t));
      if (ort.weichtGanz && teile.some(verbaut)) continue;
      out.gross.push(...teile);
      for (const t of ort.teile) if (t.kern) block(t.x, t.z, t.kern[0], t.kern[1], t.kern[2]);
    }
    for (const s of ausschnitt ? [] : biom.schilder) {
      const [wx, wz] = toWelt(lage, s.x, s.z);
      if (!frei(wx, wz, 1.5)) continue;
      out.schilder.push(lage === HIER ? s : { ...s, x: wx, z: wz, drehung: dreheGrad(lage, s.drehung) });
      const r = (s.drehung * Math.PI) / 180;
      for (const seite of [-1, 1]) {
        const d = seite * (s.breite / 2 - 0.25);
        const [x, z] = [s.x + Math.cos(r) * d, s.z - Math.sin(r) * d];
        teil(out.gross, `${s.id}-pfosten${seite}`, { kit: 'fantasy-town-kit', model: 'pillar-wood', x, z, scale: [0.6, s.y + s.hoehe / 2, 0.6] });
        block(x, z, 0.15, s.y, 0.15);
      }
    }
    const nahOrt = (schicht: Schicht, x: number, z: number) =>
      belegteOrte.some(([x0, z0, x1, z1]) => x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1) || biom.schilder.some((s) => Math.hypot(s.x - x, s.z - z) < (schicht.gross ? 9 : 4));

    // Mit Ausschnitt eine Rasterweite mehr nach allen Seiten: Die Pflanzen stehen versetzt im Feld.
    const a = ausschnitt ? rectLokal(lage, ausschnitt) : gebiet;
    if (!ohneStreuung) biom.schichten.forEach((schicht, nr) => {
      const r = schicht.raster;
      const mehr = ausschnitt ? r : 0;
      for (let i = Math.ceil(Math.max(gebiet.x0, a.x0 - mehr) / r); i <= Math.min(gebiet.x1, a.x1 + mehr) / r; i += 1) {
        for (let j = Math.ceil(Math.max(gebiet.z0, a.z0 - mehr) / r); j <= Math.min(gebiet.z1, a.z1 + mehr) / r; j += 1) {
          const w = (k: number) => hash2(seed + nr * 100 + k, i, j);
          const x = (i + (w(1) - 0.5) * 0.8) * r;
          const z = (j + (w(2) - 0.5) * 0.8) * r;
          if (ausschnitt && (x < a.x0 || x >= a.x1 || z < a.z0 || z >= a.z1)) continue;
          // Erst würfeln: Das ist billiger als die Höhen und lässt die meisten Felder leer.
          const p = schicht.waehle(w, x, z);
          if (!p || nahOrt(schicht, x, z)) continue;
          if (biom.saum && Math.min(x - gebiet.x0, gebiet.x1 - x, z - gebiet.z0, gebiet.z1 - z) < 75 * valueNoise(seed + 7, x, z, 60)) continue;
          const [wx, wz] = toWelt(lage, x, z);
          if (gesperrt(wx, wz) || (biom.land === 'bambus' && inTuebingen(wx, wz))) continue;
          const y = relief.y(wx, wz);
          if (y < WASSER_Y + 0.6 || relief.steigung(wx, wz) > 0.65) continue;
          if (!frei(wx, wz, schicht.abstand)) continue;
          teil(schicht.gross ? out.gross : out.klein, `${id}-${nr}-${i}_${j}`, { ...(p.kit ? { kit: p.kit } : {}), model: p.model, x, z, dy: -0.05, rotY: (Math.floor(w(3) * 4) * 90) as KenneyRotY, scale: p.scale, ...(p.farbe ? { farbe: p.farbe } : {}) });
          if (p.kern) block(x, z, p.kern[0], p.kern[1], p.kern[0]);
          if (p.dazu) teil(schicht.gross ? out.gross : out.klein, `${id}-${nr}-${i}_${j}-dazu`, { model: p.dazu.model, x, z, dy: p.dazu.dy, rotY: (Math.floor(w(3) * 4) * 90) as KenneyRotY, scale: p.dazu.scale, ...(p.dazu.farbe ? { farbe: p.dazu.farbe } : {}) });
        }
      }
    });

    if (ausschnitt) continue;
    const punkt = ([x, z]: readonly [number, number]): [number, number, number] => [x, relief.y(x, z), z];
    for (const { x, z, ...w } of biom.wirkungen) {
      const p = toWelt(lage, x, z);
      if (frei(...p, 1.2)) out.wirkungen.push({ ...w, p: punkt(p) });
    }
    for (const { x, z, ...w } of biom.wesen) {
      const p = toWelt(lage, x, z);
      if (frei(...p, 0.8)) out.wesen.push({ ...w, p: punkt(p) });
    }
  }
  return out;
}

/** Ein Namensschild aus Holz auf zwei Pfosten. */
export function namensSchild(id: string, text: string, sub: string, x: number, z: number, drehung: number): Schild {
  return { id: `biom-${id}`, text, sub, x, y: 2.3, z, drehung, breite: 4.4, hoehe: 1.3, stil: '#4f9d5d' };
}

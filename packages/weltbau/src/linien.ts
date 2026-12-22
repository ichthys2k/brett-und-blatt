/*
 * Linien (Welteditor Etappe 1): Zäune entlang der Zellkanten und Flüsse aus Kacheln, die sich selbst zu Geraden, Kurven
 * und Abzweigen verbinden. Beides sind normale Teile im Dokument. Rein, ohne three und DOM.
 */
import type { KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import { ZELLE } from './raster';
import type { AufgeloestesTeil, TeilSpec } from './types';

const rund = (v: number) => Math.round(v * 1000) / 1000;

// ---------- Zäune ----------

/** Nächster Gitterpunkt (Zellecke) des Stadtrasters. */
export function eckeVon(x: number, z: number): [number, number] {
  return [Math.round(x / ZELLE + 0.5), Math.round(z / ZELLE + 0.5)];
}

const eckeLage = (i: number) => (i - 0.5) * ZELLE;

/** Das Modell `fence_simple` steht an der Kante −z seiner Zelle (Versatz in Modelleinheiten). */
const ZAUN_VERSATZ = 0.465;

/**
 * Zaunstücke entlang der Strecke zwischen zwei Gitterpunkten: erst in x-, dann in z-Richtung. Kanten, an denen in
 * `teile` schon ein Zaun steht, bleiben frei.
 */
export function zaunZwischen(teile: readonly AufgeloestesTeil[], a: readonly [number, number], b: readonly [number, number], hoehe: (x: number, z: number) => number): TeilSpec[] {
  const belegt = new Set(teile.filter(istZaun).map((t) => `${rund(t.pos[0])}|${rund(t.pos[2])}`));
  const out: TeilSpec[] = [];
  const setze = (x: number, z: number, rotY: KenneyRotY, fx: number, fz: number) => {
    const k = `${rund(x)}|${rund(z)}`;
    if (belegt.has(k) || out.length >= 200) return;
    belegt.add(k);
    out.push({ kit: 'nature-kit', model: 'fence_simple', pos: [rund(x), rund(hoehe(fx, fz)), rund(z)], rotY, scale: ZELLE, solid: true });
  };
  for (let i = Math.min(a[0], b[0]); i < Math.max(a[0], b[0]); i += 1) {
    const x = eckeLage(i) + ZELLE / 2;
    const z = eckeLage(a[1]);
    setze(x, z + ZAUN_VERSATZ * ZELLE, 0, x, z);
  }
  for (let j = Math.min(a[1], b[1]); j < Math.max(a[1], b[1]); j += 1) {
    const x = eckeLage(b[0]);
    const z = eckeLage(j) + ZELLE / 2;
    setze(x + ZAUN_VERSATZ * ZELLE, z, 90, x, z);
  }
  return out;
}

function istZaun(t: AufgeloestesTeil): boolean {
  return t.kit === 'nature-kit' && t.model === 'fence_simple';
}

// ---------- Flüsse ----------

/** Richtungen als Bits: +z, +x, −z, −x (eine Drehung um 90° schiebt jedes Bit um eins weiter). */
const NACHBARN: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

/** Offene Seiten der Kacheln ohne Drehung. */
const KACHELN: readonly { model: string; offen: number }[] = [
  { model: 'ground_riverStraight', offen: 0b0101 },
  { model: 'ground_riverBend', offen: 0b0011 },
  { model: 'ground_riverSplit', offen: 0b1011 },
  { model: 'ground_riverCross', offen: 0b1111 },
  { model: 'ground_riverEnd', offen: 0b0001 },
];

const drehenBits = (b: number, mal: number) => ((b << mal) | (b >> (4 - mal))) & 0b1111;

/** Kachel und Drehung für die Nachbarn `maske`. */
export function flussKachel(maske: number): { model: string; rotY: KenneyRotY } {
  // Ohne Nachbarn ein Endstück; bei genau einem Nachbarn ebenso, zu ihm gedreht.
  const ziel = maske === 0 ? 0b0001 : maske;
  for (const k of KACHELN) {
    for (let r = 0; r < 4; r += 1) if (drehenBits(k.offen, r) === ziel) return { model: k.model, rotY: (r * 90) as KenneyRotY };
  }
  return { model: 'ground_riverStraight', rotY: 0 };
}

export function istFluss(t: Pick<AufgeloestesTeil, 'kit' | 'model'>): boolean {
  return t.kit === 'nature-kit' && t.model.startsWith('ground_river');
}

/** Über der Wiese, aber unter Figurenfüßen: die Kachel liegt 5 bis 10 cm unter ihrem Ursprung. */
const FLUSS_HOEHE = 0.12;

export interface FlussAenderung {
  setzen: TeilSpec[];
  aendern: [AufgeloestesTeil, { model: string; rotY: KenneyRotY }][];
  entfernen: AufgeloestesTeil[];
}

/** Fluss auf den Zellen (Stadtraster) malen oder wegnehmen; die Kacheln daneben passen sich an. */
export function flussMalen(teile: readonly AufgeloestesTeil[], zellen: ReadonlyArray<readonly [number, number]>, weg: boolean, hoehe: (x: number, z: number) => number): FlussAenderung {
  const schluessel = (x: number, z: number) => `${x},${z}`;
  const vorhanden = new Map<string, AufgeloestesTeil>();
  for (const t of teile) if (istFluss(t)) vorhanden.set(schluessel(Math.round(t.pos[0] / ZELLE), Math.round(t.pos[2] / ZELLE)), t);
  const danach = new Set(vorhanden.keys());
  const betroffen = new Map<string, readonly [number, number]>();
  for (const c of zellen) {
    if (weg) danach.delete(schluessel(c[0], c[1]));
    else danach.add(schluessel(c[0], c[1]));
    betroffen.set(schluessel(c[0], c[1]), c);
    for (const [dx, dz] of NACHBARN) betroffen.set(schluessel(c[0] + dx, c[1] + dz), [c[0] + dx, c[1] + dz]);
  }
  const out: FlussAenderung = { setzen: [], aendern: [], entfernen: [] };
  for (const [k, [x, z]] of betroffen) {
    const alt = vorhanden.get(k);
    if (!danach.has(k)) {
      if (alt) out.entfernen.push(alt);
      continue;
    }
    const maske = NACHBARN.reduce((m, [dx, dz], i) => (danach.has(schluessel(x + dx, z + dz)) ? m | (1 << i) : m), 0);
    const kachel = flussKachel(maske);
    if (!alt) out.setzen.push({ kit: 'nature-kit', model: kachel.model, pos: [x * ZELLE, rund(hoehe(x * ZELLE, z * ZELLE) + FLUSS_HOEHE), z * ZELLE], rotY: kachel.rotY, scale: [ZELLE, 1, ZELLE] });
    else if (alt.model !== kachel.model || (alt.rotY ?? 0) !== kachel.rotY) out.aendern.push([alt, kachel]);
  }
  return out;
}

/*
 * Schauplatz „Schachgarten Oferdingen“ als reine Daten: Daraus entstehen die Welt Mutschelbach (`schachort.ts` dort) und
 * beide Kulissen am 3D-Schachbrett (`Schachort.tsx`). Meter, Ursprung = Mitte des Schauplatzes (`schauplaetze.ts` der Welt),
 * x nach Osten, z nach Süden. Ohne three, React und DOM.
 */
import type { KenneyPlacement, KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';

export interface OrtTeil extends KenneyPlacement {
  pos: KenneyVec3;
  rotY: KenneyRotY;
  scale: number | KenneyVec3;
  /** Steht im Weg (Blocker in der Welt). */
  solid: boolean;
}

/** Kantenlänge eines Kachelfelds der Welt (`CELL` in `spec.ts` von Mutschelbach; der Test vergleicht). */
const KACHEL = 2.4;
const TOWN = 'fantasy-town-kit';
const NATUR = 'nature-kit';

const teil = (kit: string, model: string, x: number, y: number, z: number, scale: number | KenneyVec3, rotY: KenneyRotY = 0, solid = false): OrtTeil => ({ kit, model, pos: [x, y, z], rotY, scale, solid });

/** Spieltisch: Mitte und Höhe der Platte. Gespielt wird von Süden (+z) mit Blick nach Norden auf das große Brett. */
export const TISCH = { x: 0, z: 9, hoehe: 0.75 } as const;
/** Abstand, bis zu dem man den Tisch ansprechen kann. */
export const TISCH_REICHWEITE = 3.2;
/** Das große Bodenbrett nördlich des Platzes (Mitte). Es steht in der Welt immer. */
export const GROSSES_BRETT = { x: 0, z: -16 } as const;

/** Großes Brett mit zwei Türmen, relativ zur Brettmitte (die Welt baut es als Wahrzeichen des Weilers). */
export function grossesBrett(): OrtTeil[] {
  const out: OrtTeil[] = [];
  for (let i = 0; i < 8; i += 1) for (let j = 0; j < 8; j += 1) out.push(teil(TOWN, (i + j) % 2 === 0 ? 'wall-block' : 'wall-wood-block', -4.2 + i * 1.2, 0, -4.2 + j * 1.2, [1.2, 0.08, 1.2]));
  const s = KACHEL * 0.9;
  for (const seite of [-1, 1]) {
    for (const [i, model] of ['tower-square-base', 'tower-square-mid', 'tower-square-top-roof-high'].entries()) out.push(teil('castle-kit', model, seite * 7, i * 1.01 * s, 0, s, 0, i === 0));
  }
  return out;
}

/** Tischplatte auf Steinfuß. */
export function tisch(): OrtTeil[] {
  const { x, z, hoehe } = TISCH;
  const platte = 0.09;
  return [teil(TOWN, 'pillar-stone', x, 0, z, [3, hoehe - platte, 3]), teil(TOWN, 'planks', x, hoehe - platte, z, [1, platte / 0.06, 1], 0, true)];
}

/** Kleines Brett mit angedeuteten Figuren auf dem Tisch; nur in der Welt, am 3D-Tisch liegt dort das echte Brett. */
export function tischBrett(): OrtTeil[] {
  const { x, z, hoehe } = TISCH;
  const feld = 0.07;
  const ecke = (i: number) => (i - 3.5) * feld;
  const out: OrtTeil[] = [];
  for (let i = 0; i < 8; i += 1) for (let j = 0; j < 8; j += 1) out.push(teil(TOWN, (i + j) % 2 === 0 ? 'wall-block' : 'wall-wood-block', x + ecke(i), hoehe, z + ecke(j), [feld, 0.015, feld]));
  for (let i = 0; i < 8; i += 1) {
    for (const [reihe, model] of [[1, 'pillar-stone'], [6, 'pillar-wood']] as const) out.push(teil(TOWN, model, x + ecke(i), hoehe + 0.015, z + ecke(reihe), [0.2, 0.07, 0.2]));
  }
  return out;
}

/** Der Garten um den Tisch: Bänke, Laternen, Hecken, Bäume, Blumen und das Schild am Eingang im Norden. */
export function garten(): OrtTeil[] {
  const { x, z } = TISCH;
  const out: OrtTeil[] = [];
  const bank = KACHEL * 0.8;
  // Sitzplätze am Tisch (Nord und Süd) und zwei Zuschauerbänke an den Seiten.
  for (const s of [-1, 1]) out.push(teil(TOWN, 'stall-bench', x, 0, z + s * 1.15, bank, 90, true));
  for (const s of [-1, 1]) out.push(teil(TOWN, 'stall-bench', x + s * 7, 0, z, bank, 0, true));
  for (const [lx, lz] of [[-4, 1.8], [4, 1.8], [-4, 17.6], [4, 17.6]] as const) out.push(teil(TOWN, 'lantern', lx, 0, lz, KACHEL, 0, true));
  // Die Heckenmodelle liegen neben ihrem Ursprung (0,1 bis 0,5 Kacheln), daher der Versatz.
  const versatz = 0.3 * KACHEL;
  for (let k = 0; k < 5; k += 1) {
    const hz = 5.4 + k * KACHEL;
    out.push(teil(TOWN, 'hedge-large', -10 - versatz, 0, hz, KACHEL, 0, true));
    out.push(teil(TOWN, 'hedge-large', 10 + versatz, 0, hz, KACHEL, 180, true));
  }
  for (let k = 0; k < 6; k += 1) out.push(teil(TOWN, 'hedge-large', -6 + k * KACHEL, 0, 19 - versatz, KACHEL, 270, true));
  for (const [bx, bz] of [[-8.4, 4.6], [8.4, 4.6], [-8.4, 17.4], [8.4, 17.4]] as const) out.push(teil(TOWN, 'tree-high-round', bx, 0, bz, 2.2, 0, true));
  for (const [i, bx] of [-7, -6, -5, -4, 4, 5, 6, 7].entries()) {
    out.push(teil(NATUR, i % 2 === 0 ? 'flower_redA' : 'flower_yellowA', bx, 0, 17.8, 2.4));
    if (bx > 0) out.push(teil(NATUR, i % 2 === 0 ? 'flower_yellowA' : 'flower_redA', bx, 0, 1, 2.4));
  }
  out.push(teil('survival-kit', 'signpost', 2.4, 0, 1.6, 3, 0, true));
  return out;
}

/** Ein Teil um `(dx, dz)` verschoben. */
export const versetzt = (t: OrtTeil, dx: number, dz: number): OrtTeil => ({ ...t, pos: [t.pos[0] + dx, t.pos[1], t.pos[2] + dz] });

/** Alles, was der Testschalter in der Welt neu hinstellt. */
export const neueTeile = (): OrtTeil[] => [...tisch(), ...tischBrett(), ...garten()];

/** Der ganze Ort, wie ihn die Kulissen zeigen: Bestand und Garten, ohne das kleine Brett. */
export const kulissenTeile = (): OrtTeil[] => [...grossesBrett().map((t) => versetzt(t, GROSSES_BRETT.x, GROSSES_BRETT.z)), ...tisch(), ...garten()];

/** Ferne Baumreihe als billiger Horizont (nur Kulisse): deterministisch, ohne Zufall. */
export function fernBaeume(): OrtTeil[] {
  const modelle = ['tree_default', 'tree_oak', 'tree_fat'] as const;
  return Array.from({ length: 70 }, (_, i) => {
    const w = (i / 70) * Math.PI * 2;
    const r = 30 + ((i * 37) % 17);
    return teil(NATUR, modelle[i % 3]!, TISCH.x + Math.cos(w) * r, 0, TISCH.z + Math.sin(w) * r, 3.5 + ((i * 13) % 5) * 0.5);
  });
}

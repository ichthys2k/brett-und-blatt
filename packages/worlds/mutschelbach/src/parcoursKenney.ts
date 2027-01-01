/*
 * Die Optik des Glockenlaufs: jeder Baustein aus `parcours.ts` wird mit Teilen der Kenney-Pakete (CC0) ausgefüllt. Die Teile
 * werden genau auf die Kollisionsboxen gestreckt, damit man steht, wo man etwas sieht. Reine Daten, gezeichnet von
 * `ui/Parcours.tsx`.
 */
import { PARCOURS_VERSATZ } from './stadtNeu/an';
import { kenneyModelBox, type KenneyPlacement, type KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import { BAHN_Z, BOXEN, GLOCKE, H, H2, NZ, RASTPLAETZE, START_X, type ParcoursBox } from './parcours';

const PLATFORMER = 'platformer-kit';
const [VX, VZ] = PARCOURS_VERSATZ;

/** Ein Modell so strecken, dass es genau die Box füllt. `rotY` nur in Vierteln (bei 90 und 270 drehen die Maße mit). */
export function fuell(model: string, x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], rotY: 0 | 90 | 270 = 0, kit = PLATFORMER): KenneyPlacement {
  const m = kenneyModelBox({ kit, model });
  const [w, h, d] = [m.max[0] - m.min[0], m.max[1] - m.min[1], m.max[2] - m.min[2]];
  const [bx, by, bz] = [x[1] - x[0], y[1] - y[0], z[1] - z[0]];
  const [sx, sy, sz] = [(rotY ? bz : bx) / w, by / h, (rotY ? bx : bz) / d];
  const mx = ((m.min[0] + m.max[0]) / 2) * sx;
  const mz = ((m.min[2] + m.max[2]) / 2) * sz;
  const [cx, cz] = [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2];
  // Die Mitte des Modells nach der Drehung abziehen.
  const [c, s] = [Math.round(Math.cos((rotY * Math.PI) / 180)), Math.round(Math.sin((rotY * Math.PI) / 180))];
  return { kit, model, pos: [cx - (mx * c + mz * s), y[0] - m.min[1] * sy, cz - (mz * c - mx * s)], rotY: rotY as KenneyRotY, scale: [sx, sy, sz] };
}

/** Eine Box aus gleichen Teilen mit etwa dem Maß `ziel` (x, y, z) zusammensetzen; `grob` vergrößert die Teile (Brille). */
export function kacheln(model: string, x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], ziel: readonly [number, number, number], rotY: 0 | 90 | 270 = 0, grob = 1): KenneyPlacement[] {
  const n = [x, y, z].map(([a, b], i) => Math.max(1, Math.round((b - a) / (ziel[i]! * grob)))) as [number, number, number];
  const teil = ([a, b]: readonly [number, number], anzahl: number, i: number): [number, number] => [a + ((b - a) * i) / anzahl, a + ((b - a) * (i + 1)) / anzahl];
  const out: KenneyPlacement[] = [];
  // Grob (Brille): Teile im Inneren der Box sieht niemand, sie entfallen.
  const innen = (i: number, anzahl: number) => i > 0 && i < anzahl - 1;
  for (let i = 0; i < n[0]; i += 1) {
    for (let j = 0; j < n[1]; j += 1) {
      for (let k = 0; k < n[2]; k += 1) {
        if (grob > 1 && innen(i, n[0]) && innen(j, n[1]) && innen(k, n[2])) continue;
        out.push(fuell(model, teil(x, n[0], i), teil(y, n[1], j), teil(z, n[2], k), rotY));
      }
    }
  }
  return out;
}

export type Stil = 'wiese' | 'stein' | 'kisten' | 'turm' | 'ziegel' | 'eis' | 'band' | 'feder' | 'hecke' | 'gold';

/** Welcher Baustein wie aussieht (ohne `pk-`). */
export const STIL: Readonly<Record<string, Stil>> = {
  'stufe-1': 'wiese', 'stufe-2': 'wiese', 'deck-1': 'wiese', 'deck-2': 'wiese', 'deck-3': 'wiese',
  'rast-1': 'wiese', 'balken-deck': 'kisten', 'ecke-so': 'wiese', eis: 'eis', band: 'band', 'tunnel-boden': 'kisten',
  'tunnel-decke': 'ziegel', trampolin: 'feder', 'ecke-no': 'wiese', 'karren-ziel': 'kisten', 'klopfer-deck': 'kisten', 'rast-4': 'wiese',
  'geruest-a': 'turm', 'geruest-b': 'turm', 'geruest-c': 'turm',
  'kamin-w': 'ziegel', 'kamin-o': 'ziegel', 'becken-n': 'ziegel', 'becken-s': 'ziegel', 'becken-w': 'ziegel', 'becken-o': 'ziegel',
  'becken-stufe-1': 'stein', 'becken-stufe-2': 'stein', 'lauf-wand': 'hecke', ausguck: 'turm', sims: 'gold',
};

function baustein(b: ParcoursBox, grob: number): KenneyPlacement[] {
  const lage = (model: string, x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], ziel: readonly [number, number, number], rotY: 0 | 90 | 270 = 0) => kacheln(model, x, y, z, ziel, rotY, grob);
  const x = [b.x0, b.x1] as const;
  const y = [b.y0, b.y1] as const;
  const z = [b.z0, b.z1] as const;
  switch (STIL[b.id.slice(3)] ?? 'kisten') {
    case 'wiese': {
      // Oben eine Lage Gras, darunter Erde aus denselben Blöcken.
      const kante = Math.max(b.y0, b.y1 - 1.1);
      return [...(kante > b.y0 ? lage('block-grass', x, [b.y0, kante], z, [2.2, 1.2, 2.2]) : []), ...lage('block-grass', x, [kante, b.y1], z, [1.8, 1.1, 1.8])];
    }
    case 'stein':
      return lage('block-snow', x, y, z, [1.4, 1.2, 1.4]);
    case 'kisten':
      return lage('crate', x, y, z, [1.2, 1.15, 1.2]);
    case 'turm':
      // In der Brille die schlichte Kiste (156 statt 428 Dreiecke je Teil).
      return lage(grob > 1 ? 'crate' : 'crate-strong', x, y, z, [1.3, 1.25, 1.3]);
    case 'ziegel':
      // Die Tunneldecke bekommt eine helle Unterkante, damit man den Durchschlupf darunter erkennt.
      if (b.id === 'pk-tunnel-decke') return [...lage('block-moving-blue', x, [b.y0, b.y0 + 0.16], z, [1.25, 0.16, 1.2]), ...lage('brick', x, [b.y0 + 0.16, b.y1], z, [0.8, 0.6, 0.8])];
      return lage('brick', x, y, z, [0.8, 0.6, 0.8]);
    case 'eis':
      return lage('block-snow-large', x, y, z, [2.5, 1.1, 2.2]);
    case 'band': {
      const oben = b.y1 - 0.3;
      return [...lage('crate', x, [b.y0, oben], z, [1.25, 0.8, 1.25]), ...lage('conveyor-belt', x, [oben, b.y1], z, [1.25, 0.3, 1.25], 270)];
    }
    case 'feder': {
      const oben = b.y1 - 0.25;
      return [...lage('block-grass', x, [b.y0, oben], z, [2.5, 1, 1.5]), ...lage('spring', x, [oben, b.y1], z, [1.6, 0.25, 1.5])];
    }
    case 'hecke':
      return lage('hedge', x, y, z, [0.8, 0.75, 1.5]);
    case 'gold':
      return lage('block-moving-blue', x, y, z, [1, 0.6, 1]);
  }
}

/** Baum, Blume, Fahne: nur Schmuck ohne Kollision, abseits der Laufwege. */
const zier = (model: string, x: number, y: number, z: number, scale = 1.6, rotY: KenneyRotY = 0): KenneyPlacement => ({ kit: PLATFORMER, model, pos: [x, y, z], scale, rotY });
/** Wie `zier`, aber an einer festen Stelle der Strecke (rückt mit ihr). */
const zierFest = (model: string, x: number, y: number, z: number, scale = 1.6, rotY: KenneyRotY = 0): KenneyPlacement => zier(model, x + VX, y, z + VZ, scale, rotY);

/** Startbogen aus Kistensäulen mit Holzbalken. */
function startbogen(): KenneyPlacement[] {
  const x = [START_X - 0.25, START_X + 0.25] as const;
  return [
    ...[-3.75, 3.75].flatMap((dz) => kacheln('crate', x, [0, 3.4], [BAHN_Z + dz - 0.25, BAHN_Z + dz + 0.25], [0.5, 0.57, 0.5])),
    fuell('platform', x, [3.4, 3.65], [BAHN_Z - 4, BAHN_Z + 4], 90),
    fuell('platform', [START_X - 0.2, START_X + 0.2], [0, 0.04], [BAHN_Z - 3.5, BAHN_Z + 3.5], 90),
  ];
}

/** Leitern (die Kollision ist der Leiter-Sensor in `parcours.ts`): flach an der Wand, Sprossen zeigen nach Osten. */
function leiter(x: number, y0: number, y1: number): KenneyPlacement[] {
  const n = Math.max(1, Math.round((y1 - y0) / 1.6));
  const h = (y1 - y0) / n;
  return Array.from({ length: n }, (_, i) => fuell('ladder-long', [x, x + 0.12], [y0 + i * h, y0 + (i + 1) * h], [NZ - 0.45, NZ + 0.45], 90));
}

/** Bäume, Blumen und Hecke am Rand der Bahn: reiner Schmuck. */
const gruen = (): KenneyPlacement[] => [
  zierFest('tree', 15, 0, -26, 1.8),
  zierFest('tree-pine', 15, 0, -16.2, 1.8),
  zierFest('flowers-tall', 17.6, 0, -25.6),
  zierFest('flowers', 17.6, 0, -16.4),
  zierFest('mushrooms', 27.5, 0, -16.6),
  zierFest('plant', 36, 0, -16.6),
  zierFest('rocks', 44.5, 0, -16.6),
  zierFest('tree-pine', 56.4, 0, -20, 1.8),
  zierFest('tree', 56.4, 0, -44, 1.8),
  zierFest('flowers', 48.4, 0, -36),
  zierFest('hedge', 48.3, 0, -40, 1.6, 90),
];

/**
 * Pfosten unter den Schildern, damit sie nicht in der Luft hängen: je zwei, vom Schild bis auf die Strecke darunter (oder
 * den Boden). Nur gezeichnet, ohne Hindernis. Ein Schild ist `4,2 · gross` m breit und `0,54 · gross` m hoch.
 */
export function schildPfosten(schilder: readonly { pos: readonly [number, number, number]; dreh: number; gross?: number }[]): KenneyPlacement[] {
  return schilder.flatMap((s, i) => {
    const gross = s.gross ?? (i === 0 ? 1.5 : 1);
    const unten = s.pos[1] - 0.27 * gross;
    return [-1, 1].flatMap((seite) => {
      const x = s.pos[0] + seite * Math.cos(s.dreh) * 1.8 * gross;
      const z = s.pos[2] - seite * Math.sin(s.dreh) * 1.8 * gross;
      const fuss = Math.max(0, ...BOXEN.filter((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.y1 <= unten).map((b) => b.y1));
      return unten - fuss < 0.08 ? [] : [fuell('crate', [x - 0.07, x + 0.07], [fuss, unten + 0.04], [z - 0.07, z + 0.07])];
    });
  });
}

/** So viel größer sind die Bausteine in der Brille (Dreiecke je Auge, `welt-vr-messung.mjs`). */
export const PARCOURS_GROB_VR = 2;

export function parcoursTeile(grob = 1): KenneyPlacement[] {
  return [
    ...BOXEN.flatMap((b) => baustein(b, grob)),
    ...startbogen(),
    ...leiter(VX + 19.5, 9.2, 12.7),
    ...leiter(VX + 55, 0, H2),
    // Sprungfeder auf der ersten Gerüststufe.
    ...[-1, 0, 1].map((dz) => fuell('spring', [VX + 22.3, VX + 23.3], [5.7, 5.95], [NZ + dz - 0.5, NZ + dz + 0.5])),
    // Glockengestell.
    ...[-0.9, 0.9].map((dz) => fuell('crate', [GLOCKE[0] - 0.12, GLOCKE[0] + 0.12], [GLOCKE[1], GLOCKE[1] + 2.2], [GLOCKE[2] + dz - 0.12, GLOCKE[2] + dz + 0.12])),
    fuell('platform', [GLOCKE[0] - 0.15, GLOCKE[0] + 0.15], [GLOCKE[1] + 2.2, GLOCKE[1] + 2.45], [GLOCKE[2] - 1.1, GLOCKE[2] + 1.1], 90),
    // Fahnen an den Rastplätzen (am Rand der Bahn).
    ...RASTPLAETZE.slice(1).map((r) => zier('flag', r.pos[0], r.pos[1], r.pos[2] + r.halb[1] - 0.15, 2.2)),
    zier('flag', GLOCKE[0] - 0.9, GLOCKE[1], GLOCKE[2] + 2.2, 2.2),
    // Schmuck am Rand; das Grün lässt die Brille weg.
    ...(grob > 1 ? [] : gruen()),
    zier('arrow', VX + 48, H, BAHN_Z - 3.2, 1.8),
    zier('sign', VX + 54.2, H, BAHN_Z - 3, 1.8),
  ];
}

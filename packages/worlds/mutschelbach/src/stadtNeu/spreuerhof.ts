/*
 * Die Spreuerhofstraße (`stadt=neu`): Vorbild ist die engste Straße der Welt in Reutlingen (31 bis 50 cm breit, 3,80 m
 * lang, 1727 nach dem Stadtbrand entstanden, seit 2007 im Guinness-Buch, amtlich eine Straße). Hier liegt sie zwischen
 * zwei Häusern der Nordzeile der Brettgasse und führt in den Hof dahinter. Die Wände stehen 1 m auseinander: Die Figur
 * (Radius 0,4 m) passt durch und gleitet an ihnen entlang. Rein, ohne three und DOM.
 */
import { Bau } from '../bau';
import type { Schild } from '../schilder';
import type { Blocker, WeltTeil } from '../spec';
import { GASSE_NORD } from './gasse';

/** Lage der Straße: die Lücke zwischen den Häusern bei x = -48 und x = -40, von der Gasse (`z1`) in den Hof (`z0`). */
export const SPREUERHOF = { x0: -44.6, x1: -43.4, z0: GASSE_NORD - 5.6, z1: GASSE_NORD + 0.4, mitte: -44 } as const;

/** Steht die Figur in der Straße (oder kurz vor einem ihrer Enden)? */
export const inDerStrasse = (x: number, z: number): boolean => x > SPREUERHOF.x0 && x < SPREUERHOF.x1 && z > SPREUERHOF.z0 - 1.5 && z < SPREUERHOF.z1 + 0.5;

/** So weit darf die Kamera in der Straße hinter der Figur bleiben: weiter stieße sie im Hof an die nächste Häuserzeile. */
export const GASSE_ABSTAND = 7;

/**
 * Blickrichtung in der Straße: Die Kamera dreht sich weich längs zur Straße (0 oder π), denn quer dazu läge sie in den
 * Hauswänden.
 */
export function laengsBlick(yaw: number, dt: number): number {
  const achse = Math.round(yaw / Math.PI) * Math.PI;
  return achse + (yaw - achse) * Math.exp(-dt * 8);
}

/** So weit stehen die Wände der Straße vor den Hauswänden. */
const WAND = 0.1;

const TOWN = 'fantasy-town-kit';

/** Fensterläden und Fachwerkplatten, die von den Nachbarhäusern in die Straße ragten. */
export function ohneSeitenplatten(t: WeltTeil): boolean {
  if (t.from !== 'brettgasse-haeuser' || t.pos[2] > SPREUERHOF.z1 || !t.model.startsWith('wall-') || t.model.endsWith('-block')) return true;
  const { x0, x1 } = SPREUERHOF;
  // Platten sitzen um gut einen Meter hinter ihrer Wandkante (siehe `platte` in `bau.ts`).
  return !((t.rotY === 0 && Math.abs(t.pos[0] - x0 + 0.85) < 0.25) || (t.rotY === 180 && Math.abs(t.pos[0] - x1 - 0.85) < 0.25));
}

/** Die Hausblöcke links und rechts halten die Kamera auch in der Höhe der Obergeschosse draußen. */
export function hoheNachbarn(q: Blocker): Blocker {
  const { x0, x1, z1 } = SPREUERHOF;
  return q.from === 'brettgasse-haeuser' && q.z0 < z1 - 1 && (Math.abs(q.x1 - x0) < 0.1 || Math.abs(q.x0 - x1) < 0.1) ? { ...q, y1: 9 } : q;
}

/** Glatte Wände und Pflaster. */
export function spreuerhofBau(): Bau {
  const b = new Bau();
  b.from = 'viertel-spreuerhof';
  const { x0, x1, z0, z1, mitte } = SPREUERHOF;
  const lang = z1 - z0;
  const mz = (z0 + z1) / 2;
  // Nur gezeichnet: Das Hindernis sind die Häuser selbst.
  for (const x of [x0 + WAND / 2, x1 - WAND / 2]) b.put(TOWN, 'wall-block', [x, 0, mz - 0.2], 0, [WAND, 3, lang - 0.4]);
  b.put(TOWN, 'road', [mitte, 0.045, mz], 0, [x1 - x0, 1, lang + 0.4]);
  return b;
}

/** Straßenschild an beiden Enden und die Tafel zur Geschichte. */
export function spreuerhofSchilder(): Schild[] {
  const { x0, x1, z0, z1 } = SPREUERHOF;
  // Vor den Fensterplatten der Häuser (sie stehen 24 cm vor der Wand).
  const vorn = z1 + 0.3;
  const s = (id: string, text: string, sub: string | undefined, x: number, y: number, z: number, breite: number, hoehe: number, stil: string, drehung = 0): Schild => ({ id, text, sub, x, y, z, drehung, breite, hoehe, stil, einseitig: true });
  return [
    s('spreuerhof-name', 'Spreuerhofstraße', undefined, x0 - 1.2, 2.6, vorn, 2.4, 0.65, '#4f7fc4'),
    s('spreuerhof-hof', 'Spreuerhofstraße', undefined, x0 - 1.2, 2.6, z0 - 0.3, 2.4, 0.65, '#4f7fc4', 180),
    s('spreuerhof-tafel', 'Engste Straße der Welt', 'In Reutlingen: nur 31 cm breit!', x1 + 1.35, 2.05, vorn, 2.5, 0.8, '#d9a441'),
    s('spreuerhof-geschichte', '1727 nach dem Stadtbrand gebaut', '3,80 m lang und eine echte Straße', x1 + 1.35, 1.2, vorn, 2.5, 0.75, '#d9a441'),
  ];
}

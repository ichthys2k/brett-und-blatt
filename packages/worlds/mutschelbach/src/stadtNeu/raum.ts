/*
 * Platz in der neuen Stadt (`stadt=neu`, #2577). Nur abgeleitet aus der erzeugten Welt: Füllhäuser ohne Aufgabe (kein
 * Tor, kein Auftrag, kein Tisch, kein Laden) verschwinden, ihre Bäume bleiben; die Häuserzeilen der Brettgasse rücken
 * auseinander; vor der Mauer südlich vom Gartentor wird der Boden für den Glockenlauf eingeebnet und ein Weg gelegt.
 * Von Spielern Gebautes (eigene Herkunft) bleibt unberührt. Rein, ohne three und DOM.
 */
import { Bau } from '../bau';
import type { Relief } from '../relief';
import type { Blocker, WeltTeil } from '../spec';
import { mitBlockern, mitRelief, type Welt } from '../welt';

/** Füllhäuser der erzeugten Stadt (`stadt.ts`, `fuellung.ts`); Dörfer heißen anders (`…-haus-3`). */
export const FUELLHAUS = /^(haus|fuell-haus)-/;
/** Was von einem Grundstück bleibt. */
const GRUEN = /^(tree|hedge)/;

/**
 * So weit rücken die Häuserzeilen der Brettgasse nach außen. Nach Süden nur ein Stück: Dahinter stehen die Stände eines
 * Auftrags (`wortkisten`) und das Rathaus.
 */
export const WEITER_NORD = 5.2;
export const WEITER_SUED = 0.6;
const GASSE_Z = -27.6;
export const GASSE_NORD = -34 - WEITER_NORD;
export const GASSE_SUED = -20.7 + WEITER_SUED;

/** Der eingeebnete Platz des Glockenlaufs; bis `RAMPE` Meter daneben läuft der Boden in das Gelände aus. */
export const LAUF_PLATZ = { x0: 60, x1: 106, z0: 23, z1: 65 } as const;
const RAMPE = 8;

const imPlatz = (x: number, z: number): boolean => x > LAUF_PLATZ.x0 && x < LAUF_PLATZ.x1 && z > LAUF_PLATZ.z0 && z < LAUF_PLATZ.z1;
const mitte = (b: Blocker): [number, number] => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
const rueck = (z: number): number => (z < GASSE_Z ? -WEITER_NORD : WEITER_SUED);

/** Füllhäuser weg, Brettgasse breiter. */
export function raeume(welt: Welt): Welt {
  const gruen: WeltTeil[] = [];
  const teile: WeltTeil[] = [];
  for (const t of welt.teile) {
    // Ein Baum am Schachturm stünde sonst im nach Norden gerückten Haus.
    if (t.from === 'schachturm' && t.model === 'tree' && t.pos[0] < -12) continue;
    if (t.from === 'brettgasse-haeuser') teile.push({ ...t, pos: [t.pos[0], t.pos[1], t.pos[2] + rueck(t.pos[2])] });
    else if (!FUELLHAUS.test(t.from)) teile.push(t);
    else if (GRUEN.test(t.model)) {
      teile.push(t);
      gruen.push(t);
    }
  }
  const blocker: Blocker[] = [];
  for (const b of welt.blocker) {
    const [x, z] = mitte(b);
    if (b.from === 'schachturm' && x < -12 && b.x1 - b.x0 < 6 && z > -46) continue;
    if (b.from === 'brettgasse-haeuser') blocker.push({ ...b, z0: b.z0 + rueck(z), z1: b.z1 + rueck(z) });
    else if (!FUELLHAUS.test(b.from) || gruen.some((t) => t.from === b.from && Math.hypot(t.pos[0] - x, t.pos[2] - z) < 0.6)) blocker.push(b);
  }
  return mitBlockern({ ...welt, teile }, blocker);
}

/** 0 auf dem Platz, 1 ab `RAMPE` Meter daneben, dazwischen weich. */
function anteil(x: number, z: number): number {
  const d = Math.hypot(Math.max(LAUF_PLATZ.x0 - x, 0, x - LAUF_PLATZ.x1), Math.max(LAUF_PLATZ.z0 - z, 0, z - LAUF_PLATZ.z1));
  const t = Math.min(1, d / RAMPE);
  return t * t * (3 - 2 * t);
}

function eben(relief: Relief): Relief {
  return { ...relief, y: (x, z) => relief.y(x, z) * anteil(x, z) };
}

/** Der Weg vom Gartentor zum Startbogen, mit Fahnen und Laternen. */
function weg(): Bau {
  const b = new Bau();
  b.from = 'stadtneu-laufweg';
  const TOWN = 'fantasy-town-kit';
  for (let z = 4.8; z <= 57.6; z += 2.4) b.put(TOWN, 'road', [61.2, 0.03, z], 0, [2.4, 1, 2.4]);
  for (const x of [63.6]) b.put(TOWN, 'road', [x, 0.03, 57.6], 0, [2.4, 1, 2.4]);
  for (const z of [9.6, 24, 38.4]) b.put(TOWN, 'lantern', [59.4, 0, z], 0, 2.4);
  for (const z of [16.8, 31.2, 45.6]) {
    b.put(TOWN, 'pillar-wood', [59.4, 0, z], 0, [3.4, 6.2, 3.4]);
    b.put(TOWN, z === 31.2 ? 'banner-green' : 'banner-red', [59.4, 2.2, z], 90, 3.6);
  }
  return b;
}

/** Platz für den Glockenlauf: Boden eben, nichts Erzeugtes darauf, Weg vom Gartentor. */
export function vorDerMauer(welt: Welt): Welt {
  const b = weg();
  const teile = welt.teile.filter((t) => !imPlatz(t.pos[0], t.pos[2]));
  const blocker = welt.blocker.filter((q) => !imPlatz(...mitte(q)));
  return mitRelief(mitBlockern({ ...welt, teile: [...teile, ...b.teile] }, [...blocker, ...b.blocker]), eben(welt.relief));
}

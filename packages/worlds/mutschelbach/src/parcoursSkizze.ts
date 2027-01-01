/*
 * Der Glockenlauf als Skizze: farbige Kästen aus denselben Maßen wie die Kollision, für den Blick vom Drachen, vom Pferd
 * oder aus der Ferne. Alle Kästen zusammen sind ein Netz und ein Zeichenaufruf (`ui/Parcours.tsx`). Rein, ohne three und DOM.
 */
import { BOXEN, DREHBALKEN, GLOCKE, KLOPFER, PLATTEN, PLATTFORMEN } from './parcours';
import { STIL, type Stil } from './parcoursKenney';

/** Farben wie die Kenney-Teile der Strecke: Seiten und, wo sie anders ist, die Oberseite. */
const FARBEN: Readonly<Record<Stil, readonly [string, string?]>> = {
  wiese: ['#c98a4b', '#6fcf6a'],
  stein: ['#d7e6f0'],
  kisten: ['#e0a055'],
  turm: ['#c9853f'],
  ziegel: ['#dd7456'],
  eis: ['#c6ecfa'],
  band: ['#c98a4b', '#8f96a3'],
  feder: ['#c98a4b', '#e85a52'],
  hecke: ['#52b858'],
  gold: ['#639ae8'],
};

export interface SkizzenKasten {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  farbe: string;
  /** Farbe der Oberseite, wenn sie anders ist (Gras auf Erde). */
  oben?: string;
}

const um = ([x, y, z]: readonly [number, number, number], [w, h, d]: readonly [number, number, number], farbe: string): SkizzenKasten => ({
  min: [x - w / 2, y - h / 2, z - d / 2],
  max: [x + w / 2, y + h / 2, z + d / 2],
  farbe,
});

export function skizzenKaesten(): SkizzenKasten[] {
  return [
    ...BOXEN.map((b): SkizzenKasten => {
      const [farbe, oben] = FARBEN[STIL[b.id.slice(3)] ?? 'kisten'];
      return { min: [b.x0, b.y0, b.z0], max: [b.x1, b.y1, b.z1], farbe, ...(oben ? { oben } : {}) };
    }),
    ...PLATTEN.map((p) => um(p.center, p.size, '#c8853f')),
    ...PLATTFORMEN.map((p) => um(p.start, p.size, '#c8853f')),
    ...KLOPFER.map((p) => um([p.x, p.y, p.z0], [p.half[0] * 2, p.half[1] * 2, p.half[2] * 2], '#a96b32')),
    ...DREHBALKEN.map((s) => um([s.x, s.bottom + s.height / 2, s.z], [s.length, s.height * 0.8, s.thickness], '#d9534f')),
    // Glockengestell und Glocke: das Ziel soll man von oben erkennen.
    ...[-0.9, 0.9].map((dz) => um([GLOCKE[0], GLOCKE[1] + 1.1, GLOCKE[2] + dz], [0.25, 2.2, 0.25], '#7b4a28')),
    um([GLOCKE[0], GLOCKE[1] + 2.3, GLOCKE[2]], [0.3, 0.25, 2.2], '#7b4a28'),
    um([GLOCKE[0], GLOCKE[1] + 1.6, GLOCKE[2]], [0.9, 0.9, 0.9], '#e8b923'),
  ];
}

/*
 * Die Figuren des Märchenstammtischs als 3D-Gäste (Poker-Bühne, Etappe 1). Noch Platzhalter: Tiere sind umgefärbte
 * Questgeber, Menschen aus dem Figurenbaukasten zusammengesetzt. Kennungen wie `FIGURES` in `packages/ui`.
 */
import { DEFAULT_FIGURE, type FigureSpec } from '@brett-und-blatt/engine';
import { GEBER, type Geber } from './geber';
import type { Figure3d } from './build';
import { buildDrawnFigure } from './stil/figur';
import { buildGeberFigure } from './stil/geber';

const animals: Readonly<Record<string, Geber>> = {
  wolf: { ...GEBER.fuchs, fell: '#77777f', bauch: '#d9d6d0', kleid: 'weste', farbe: '#5a3a2a', hut: 'keine', ding: 'keins' },
  seehas: { ...GEBER.hase, fell: '#b08a5a', kleid: 'fell', farbe: '#b08a5a', hut: 'keine', tasche: undefined, ding: 'keins' },
  kater: { ...GEBER.minka, fell: '#d8822e', bauch: '#f6e2c0', kleid: 'jacke', farbe: '#2f5d3a', hut: 'filzhut', hutFarbe: '#7a1f2b', ding: 'keins' },
};

const person = (look: Partial<FigureSpec>): FigureSpec => ({ ...DEFAULT_FIGURE, build: 'gross', ...look });

const people: Readonly<Record<string, FigureSpec>> = {
  muenchhausen: person({ skin: 2, hair: { form: 'lang', color: 6 }, hat: { form: 'pirat', color: 13 }, top: { form: 'wappenrock', color: 13 }, brows: 'wild', mouth: 'grinsen', glasses: { form: 'monokel', color: 12 } }),
  rotkaeppchen: person({ build: 'kind', skin: 1, hair: { form: 'zoepfe', color: 2 }, hat: { form: 'kapuze', color: 0 }, top: { form: 'kleid', color: 8 }, extra: { form: 'umhang', color: 0 }, brows: 'skeptisch' }),
  rumpelstilzchen: person({ build: 'klein', skin: 3, hair: { form: 'wuschel', color: 5 }, hat: { form: 'zauberhut', color: 14 }, top: { form: 'lederwams', color: 9 }, ears: 'spitz', eyes: 'seitenblick', mouth: 'schief', brows: 'wild' }),
  schulz: person({ skin: 1, hair: { form: 'seitlich', color: 3 }, hat: { form: 'helm', color: 10 }, top: { form: 'lederwams', color: 9 }, extra: { form: 'schal', color: 0 }, eyes: 'punkt', mouth: 'gerade' }),
  eulenspiegel: person({ skin: 1, hair: { form: 'wuschel', color: 3 }, hat: { form: 'narrenkappe', color: 0 }, top: { form: 'narrenwams', color: 3 }, eyes: 'zwinker', mouth: 'zunge' }),
  frauholle: person({ skin: 1, hair: { form: 'dutt', color: 6 }, top: { form: 'kleid', color: 5 }, glasses: { form: 'rund', color: 12 }, eyes: 'froh', extra: { form: 'schal', color: 8 } }),
  mephisto: person({ skin: 2, hair: { form: 'kurz', color: 0 }, hat: { form: 'hoerner', color: 13 }, top: { form: 'magierrobe', color: 13 }, extra: { form: 'umhang', color: 11 }, brows: 'skeptisch', mouth: 'schief' }),
  faust: person({ skin: 2, hair: { form: 'lang', color: 6 }, hat: { form: 'barett', color: 11 }, top: { form: 'magierrobe', color: 15 }, glasses: { form: 'eckig', color: 11 }, brows: 'sanft', mouth: 'gerade' }),
};

/** Unbekannte Plätze (gewöhnliche Bots, Menschen): reihum ein schlichter Gast. */
const strangers: readonly FigureSpec[] = [0, 1, 2, 3, 4].map((i) =>
  person({ skin: (i * 2 + 1) % 6, hair: { form: (['kurz', 'lang', 'locken', 'zopf', 'stoppel'] as const)[i]!, color: (i * 3 + 1) % 6 }, top: { form: 'pulli', color: [5, 3, 1, 6, 4][i]! } }),
);

export const GESTURES = ['still', 'nicken', 'kopfschuetteln', 'kopfschief', 'kinn', 'facepalm', 'schultern', 'abwinken', 'unschuldig', 'zeigen', 'vorbeugen', 'zuruecklehnen', 'verschraenken', 'klopfen', 'lachen', 'jubeln', 'winken', 'haengen', 'staunen', 'erklaeren'] as const;
export type GuestGesture = (typeof GESTURES)[number];
export const MOODS = ['ruhig', 'froh', 'lachen', 'staunen', 'eifer', 'zwinkern', 'skeptisch', 'zu', 'traurig', 'unschuldig', 'finster', 'schelmisch', 'genervt'] as const;
export type GuestMood = (typeof MOODS)[number];

/** Was eine Figur in diesem Augenblick tut. */
export interface GuestCue {
  gesture: GuestGesture;
  /** Seit wann die Geste läuft (ms); sie blendet ein und nach ihrer Dauer wieder aus. */
  ms: number;
  mood: GuestMood;
  /** Mundform 0 bis 5 (`mouthTrack`). */
  mouth: 0 | 1 | 2 | 3 | 4 | 5;
  /** Kopfdrehung zum Angeblickten (rad, links positiv). */
  look: number;
}

export interface Guest {
  figure: Figure3d;
  play(cue: GuestCue, now: number): void;
}

export const GUEST_IDS: readonly string[] = [...Object.keys(animals), ...Object.keys(people)];

/* Haltungen als Zusatz zur Grundhaltung: je Gelenk Drehung um x, y, z. Arme: x negativ = nach vorn, z = abspreizen. */
type Bones = Partial<Record<'body' | 'head' | 'armL' | 'armR' | 'foreArmL' | 'foreArmR', readonly [number, number, number]>>;
interface Pose {
  /** Dauer in ms. */
  ms: number;
  bones: (t: number) => Bones;
}

const POSES: Readonly<Record<GuestGesture, Pose | null>> = {
  still: null,
  nicken: { ms: 900, bones: (t) => ({ head: [Math.max(0, Math.sin(t * 11)) * 0.28, 0, 0] }) },
  kopfschuetteln: { ms: 1200, bones: (t) => ({ head: [0, Math.sin(t * 11) * 0.4, 0] }) },
  kopfschief: { ms: 2200, bones: () => ({ head: [0.03, 0, 0.26] }) },
  kinn: { ms: 2600, bones: (t) => ({ armR: [-0.75, 0, -0.05], foreArmR: [-1.9, 0, -0.4], armL: [-0.3, 0, 0], foreArmL: [-0.5, 0, 1.2], head: [-0.08, 0, -0.14 + Math.sin(t * 2) * 0.03] }) },
  facepalm: { ms: 2200, bones: (t) => ({ armR: [-1.35, 0, -0.1], foreArmR: [-2.15, 0, -0.5], head: [0.32, Math.sin(t * 3) * 0.06, 0], body: [0.1, 0, 0] }) },
  schultern: { ms: 1500, bones: () => ({ armL: [-0.45, 0, -0.55], armR: [-0.45, 0, 0.55], foreArmL: [-1.2, 0, -0.5], foreArmR: [-1.2, 0, 0.5], head: [0, 0, 0.16] }) },
  abwinken: { ms: 1400, bones: (t) => ({ armR: [-1.1, 0, 0.35], foreArmR: [-0.9, 0, Math.sin(t * 14) * 0.5], head: [-0.06, -0.12, -0.08] }) },
  unschuldig: { ms: 2200, bones: (t) => ({ armL: [-0.9, 0, -0.5], armR: [-0.9, 0, 0.5], foreArmL: [-1.4, 0, 0], foreArmR: [-1.4, 0, 0], head: [-0.22, Math.sin(t * 2.5) * 0.12, 0.12] }) },
  zeigen: { ms: 1800, bones: () => ({ armR: [-1.45, 0, 0.1], body: [0.06, -0.15, 0] }) },
  vorbeugen: { ms: 2200, bones: () => ({ body: [0.28, 0, 0], head: [-0.18, 0, 0], armL: [-0.75, 0, -0.1], armR: [-0.75, 0, 0.1], foreArmL: [-0.5, 0, 0.3], foreArmR: [-0.5, 0, -0.3] }) },
  zuruecklehnen: { ms: 2600, bones: () => ({ body: [-0.18, 0, 0], head: [-0.08, 0, 0.08], armL: [0.1, 0, 0.35], armR: [0.1, 0, -0.35] }) },
  verschraenken: { ms: 3200, bones: () => ({ armL: [-0.55, 0, -0.1], armR: [-0.6, 0, 0.1], foreArmL: [-1.35, 0, 1.35], foreArmR: [-1.25, 0, -1.35], body: [-0.07, 0, 0] }) },
  klopfen: { ms: 1300, bones: (t) => ({ armR: [-0.9, 0, 0.1], foreArmR: [-0.7 - Math.abs(Math.sin(t * 12)) * 0.5, 0, 0], body: [0.12, 0, 0], head: [0.08, 0, 0] }) },
  lachen: { ms: 1700, bones: (t) => ({ body: [-0.12 + Math.sin(t * 22) * 0.05, 0, 0], head: [-0.22 + Math.sin(t * 22 - 1) * 0.07, 0, Math.sin(t * 5) * 0.08], armL: [-0.3, 0, 0.2], armR: [-0.3, 0, -0.2] }) },
  jubeln: { ms: 2000, bones: (t) => ({ armL: [-0.15, 0, -2.4 - Math.sin(t * 14) * 0.25], armR: [-0.15, 0, 2.4 + Math.sin(t * 14 + 2) * 0.25], head: [-0.18, 0, 0] }) },
  winken: { ms: 1600, bones: (t) => ({ armR: [-0.15, 0, 2.3], foreArmR: [-0.1, 0, 0.45 + Math.sin(t * 12) * 0.5], head: [0, 0, -0.14] }) },
  haengen: { ms: 2800, bones: (t) => ({ body: [0.24, 0, 0], head: [0.34, Math.sin(t * 2.5) * 0.1, 0], armL: [-0.15, 0, -0.06], armR: [-0.15, 0, 0.06] }) },
  staunen: { ms: 1400, bones: () => ({ body: [-0.14, 0, 0], head: [-0.14, 0, 0], armL: [-0.5, 0, -0.8], armR: [-0.5, 0, 0.8], foreArmL: [-1.1, 0, 0], foreArmR: [-1.1, 0, 0] }) },
  erklaeren: { ms: 2600, bones: (t) => ({ armL: [-0.65 + Math.sin(t * 5) * 0.2, 0, -0.35], armR: [-0.65 + Math.sin(t * 5 + 2) * 0.25, 0, 0.35], foreArmL: [-1.1, 0, 0], foreArmR: [-1.1 + Math.sin(t * 4) * 0.25, 0, 0], head: [Math.sin(t * 6) * 0.06, 0, 0] }) },
};

const smooth = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

/** Maul der Tiere: Öffnung je Mundform. */
const MAW = [0, 0.3, 1, 0.65, 0.45, 0.15] as const;

export function buildGuest(id: string | null, seat: number): Guest {
  const animal = id ? animals[id] : undefined;
  const figure: Figure3d = animal ? buildGeberFigure(animal) : buildDrawnFigure((id ? people[id] : undefined) ?? strangers[seat % strangers.length]!, 'sticker', { who: 'person' });
  const talk = 'talk' in figure ? (figure as Figure3d & { talk: (open: number) => void }).talk : null;
  let turn = 0;
  let last = 0;
  return {
    figure,
    play(cue, now) {
      figure.pose('stehen', now + seat * 577);
      // Die Grundhaltung schaut selbst umher; hier bestimmt die Regie den Blick.
      const head = figure.joints?.nodes.get('head');
      turn += (cue.look - turn) * Math.min(1, Math.max(0, now - last) / 180);
      last = now;
      if (head) head.rotation.y = turn;
      const pose = POSES[cue.gesture];
      if (pose && cue.ms < pose.ms) {
        const amount = smooth(cue.ms / 260) * smooth((pose.ms - cue.ms) / 320);
        for (const [name, [x, y, z]] of Object.entries(pose.bones(cue.ms / 1000))) {
          const bone = figure.joints?.nodes.get(name);
          if (!bone) continue;
          bone.rotation.x += (x - bone.rotation.x) * amount;
          bone.rotation.y += (y + (name === 'head' ? turn : 0) - bone.rotation.y) * amount;
          bone.rotation.z += (z - bone.rotation.z) * amount;
        }
      }
      talk?.(MAW[cue.mouth]);
      const blink = (now + seat * 977) % 3700 < 130;
      figure.face?.(blink ? 'zu' : cue.mood, cue.mouth);
    },
  };
}

/*
 * Die Figuren des Märchenstammtischs als 3D-Gäste (Poker-Bühne, Etappe 1). Noch Platzhalter: Tiere sind umgefärbte
 * Questgeber, Menschen aus dem Figurenbaukasten zusammengesetzt. Kennungen wie `FIGURES` in `packages/ui`.
 */
import { DEFAULT_FIGURE, type FigureSpec } from '@brett-und-blatt/engine';
import { maulAuf, GEBER, type Geber } from './geber';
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

export type GuestClip = 'stehen' | 'winken' | 'zeigen' | 'nachdenken' | 'jubeln' | 'nicken' | 'schade' | 'staunen';
export type GuestMood = 'ruhig' | 'froh' | 'lachen' | 'staunen' | 'eifer' | 'zwinkern' | 'skeptisch' | 'zu' | 'traurig';

/** Regieanweisung für einen Augenblick: Bewegung, Ausdruck und ob gesprochen wird. */
export interface GuestCue {
  clip: GuestClip;
  /** Seit wann der Clip läuft (ms). */
  ms: number;
  mood: GuestMood;
  talking: boolean;
}

export interface Guest {
  figure: Figure3d;
  play(cue: GuestCue, now: number): void;
}

export const GUEST_IDS: readonly string[] = [...Object.keys(animals), ...Object.keys(people)];

export function buildGuest(id: string | null, seat: number): Guest {
  const animal = id ? animals[id] : undefined;
  const figure: Figure3d = animal ? buildGeberFigure(animal) : buildDrawnFigure((id ? people[id] : undefined) ?? strangers[seat % strangers.length]!, 'sticker', { who: 'person' });
  const talk = 'talk' in figure ? (figure as Figure3d & { talk: (open: number) => void }).talk : null;
  return {
    figure,
    play(cue, now) {
      figure.pose(cue.clip, cue.ms);
      const open = cue.talking ? maulAuf(now) : 0;
      if (talk) talk(open);
      // Ab und zu blinzeln; beim Sprechen wechselt die Mundform mit den Silben.
      const blink = (now + seat * 977) % 3700 < 130;
      const speak = open < 0.12 ? 0 : open < 0.5 ? (Math.floor(now / 310) % 3 === 0 ? 3 : 1) : 2;
      figure.face?.(blink ? 'zu' : cue.mood, speak);
    },
  };
}

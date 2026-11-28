import { adventStart, eventFor, eventYear } from './events';

/*
 * Die Weihnachtsgeschichte im Dorf (W8, #893, Plan `docs/spiele/brezelbach-weihnacht.md` 4.4): Lukas 2 und Matthäus 2,
 * Schritt für Schritt nach dem Kalender erzählt, ohne dass man etwas tun muss. Alles rein nach dem Datum (Ortszeit).
 */

export type StoryStage = 'herbergssuche' | 'heiligabend' | 'weihnachten' | 'koenige' | 'dreikoenig';

export interface StoryState {
  stage: StoryStage;
  /** Kennung des Bildes dieser Etappe (`szene-…`). */
  scene: string;
  title: string;
  /** Ein bis zwei Sätze, nach den Evangelien erzählt. */
  text: string;
  /** Fortschritt innerhalb der Etappe 0..1 (Weg von Maria und Josef, Weg der Könige); 1 bei den anderen. */
  progress: number;
  /** Brennende Kerzen am Adventskranz (0 bis 4); nach dem 4. Advent bleiben alle vier. */
  candles: number;
}

const DAY_MS = 24 * 3600 * 1000;

const dayStart = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const daysBetween = (from: Date, to: Date): number => Math.round((dayStart(to).getTime() - dayStart(from).getTime()) / DAY_MS);

/** Brennende Kerzen am Adventskranz: eine je Adventssonntag, der erreicht ist (höchstens 4). */
export function candlesLit(date: Date): number {
  const year = eventYear(date);
  if (year === null) return 0;
  const weeks = Math.floor(daysBetween(adventStart(year), date) / 7);
  return Math.max(1, Math.min(4, weeks + 1));
}

/**
 * Die Etappe der Weihnachtsgeschichte an einem Datum, `null` außerhalb der Saison.
 * 1. Advent bis 23. Dezember: Herbergssuche (Maria und Josef nähern sich dem Stall); 24. Dezember: Geburt, Engel und
 * Hirten; 25. und 26.: Weihnachtsfest; 27. Dezember bis 5. Januar: die Könige sind unterwegs; 6. Januar: Dreikönig.
 */
export function storyStage(date: Date): StoryState | null {
  if (eventFor(date) === null) return null;
  const year = eventYear(date)!;
  const m = date.getMonth();
  const d = date.getDate();
  const candles = candlesLit(date);

  if (m === 0 && d >= 6) {
    return { stage: 'dreikoenig', scene: 'szene-dreikoenig', title: 'Dreikönig', text: 'Die Weisen aus dem Morgenland knien vor dem Kind nieder und bringen Gold, Weihrauch und Myrrhe.', progress: 1, candles: 4 };
  }
  if (m === 11 && d === 24) {
    return { stage: 'heiligabend', scene: 'szene-geburt', title: 'Heiligabend', text: 'Maria gebar ihren Sohn und legte ihn in eine Krippe, denn in der Herberge war kein Platz für sie.', progress: 1, candles: 4 };
  }
  if (m === 11 && (d === 25 || d === 26)) {
    return { stage: 'weihnachten', scene: 'szene-hirten', title: 'Weihnachten', text: 'Fürchtet euch nicht! Die Engel verkünden den Hirten große Freude, und die Hirten eilen zum Stall.', progress: 1, candles: 4 };
  }
  if ((m === 11 && d >= 27) || (m === 0 && d < 6)) {
    const start = new Date(year, 11, 27);
    const end = new Date(year + 1, 0, 6);
    const progress = Math.min(1, Math.max(0, daysBetween(start, date) / daysBetween(start, end)));
    return { stage: 'koenige', scene: 'szene-koenige', title: 'Die Könige sind unterwegs', text: 'Der Stern zeigt den Weisen den Weg. Jeden Tag sind sie dem Stall ein Stück näher.', progress, candles: 4 };
  }
  // 1. Advent bis 23. Dezember (auch Ende November)
  const first = adventStart(year);
  const eve = new Date(year, 11, 24);
  const progress = Math.min(1, Math.max(0, daysBetween(first, date) / daysBetween(first, eve)));
  return { stage: 'herbergssuche', scene: 'szene-herbergssuche', title: 'Herbergssuche', text: 'Maria und Josef sind unterwegs nach Bethlehem. Es ist ein weiter Weg, und noch ist keine Herberge in Sicht.', progress, candles };
}

/** Platz des Stalls im Dorfbild (Prozent der Szene wie `SCENE_PLACES`: `x` Mitte, `y` Standlinie, `size` Breite), am rechten Rand vor den Gebäuden. */
export const STABLE_PLACE = { x: 90, y: 94, size: 17 } as const;

export interface NativityWalker {
  /** Maria und Josef mit dem Esel (`pilger`) oder die drei Könige auf Kamelen (`koenige`). */
  kind: 'pilger' | 'koenige';
  x: number;
  y: number;
  size: number;
  /** Am Stall angekommen (Dreikönig): die Könige stehen dann neben dem Stall. */
  arrived: boolean;
}

/** Was im Dorfbild am Stall zu sehen ist (W8 Nachtrag: Stall als Bauwerk, 28.11.2026). */
export interface NativityScene {
  /** Leer im Advent, mit Maria, Josef, Kind, Ochs und Esel ab Heiligabend. */
  stable: 'leer' | 'krippe';
  /** Der Stern über dem Stall leuchtet erst ab Heiligabend. */
  starLit: boolean;
  /** Der Engel erscheint am Himmel über dem Stall (Heiligabend und Weihnachten). */
  angel: boolean;
  /** Hirten mit Lamm am Stall (Heiligabend und Weihnachten). */
  shepherds: boolean;
  /** Wer gerade zum Stall unterwegs ist. */
  walker?: NativityWalker;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * Math.min(1, Math.max(0, t));

/** Die Szene am Stall zu einer Etappe der Geschichte; rein und nur aus dem Datum abgeleitet. */
export function nativityScene(story: StoryState): NativityScene {
  const stage = story.stage;
  const goalX = STABLE_PLACE.x;
  if (stage === 'herbergssuche') {
    return { stable: 'leer', starLit: false, angel: false, shepherds: false, walker: { kind: 'pilger', x: lerp(5, goalX - 13, story.progress), y: 98, size: 9, arrived: false } };
  }
  if (stage === 'heiligabend' || stage === 'weihnachten') {
    return { stable: 'krippe', starLit: true, angel: true, shepherds: true };
  }
  if (stage === 'koenige') {
    return { stable: 'krippe', starLit: true, angel: false, shepherds: false, walker: { kind: 'koenige', x: lerp(2, goalX - 16, story.progress), y: 98, size: 13, arrived: false } };
  }
  return { stable: 'krippe', starLit: true, angel: false, shepherds: false, walker: { kind: 'koenige', x: goalX - 14, y: 98, size: 13, arrived: true } };
}

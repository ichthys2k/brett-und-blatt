import { DEFAULT_FIGURE, type FigureSpec } from '@brett-und-blatt/engine';
import { countOf, type Beutel, type KreislaufState, withBeutel } from './kreislauf';
import type { ItemKey } from './hud';

/*
 * Freundliche Bewohner im Dorf von Klötzchenland (Welten-Ausbau 3.G, #1846, Schalter `?zaehmen=1`): reine Daten und
 * Regeln ohne three, React und DOM. Feste Figuren aus `figur3d` an festen Plätzen, einfaches Verhalten (stehen, winken,
 * nachts im Haus), feste Sprechblasen-Texte, feste Tauschangebote „Funde gegen Funde“ (Liste, kein Preisfeld, keine
 * Währung, kein Zufall, keine Zeitangebote – HUD-Leitplanke 3) und je ein kleiner Auftrag, der als eingebaute Quest im
 * Quest-Buch steht (`apps/web/src/lib/questCatalog.ts`). Die Welt meldet dafür nur Ereignisnamen über `onGameEvent`:
 * `npc:<id>` beim Ansprechen und `npc:<id>:<auftrag>` beim Abgeben.
 *
 * Die Bewohner tragen die Namen aus Brezelbach (`packages/brezelbach/src/residents.ts`), damit das Quest-Buch nur
 * bekannte Auftraggeber nennt. Bäckerin Gans steht am Marktstand, Baumeister Biber sammelt am Waldrand Holz für seine
 * Brücke (er ist der „Förster“ des Plans).
 */

export type BewohnerId = 'gans' | 'biber';

export interface Tausch {
  id: string;
  /** Was man gibt (Fundstücke aus dem Beutel). */
  give: readonly { item: ItemKey; count: number }[];
  /** Was man bekommt. */
  get: { item: ItemKey; count: number };
}

export interface Auftrag {
  /** Teil des Ereignisnamens `npc:<bewohner>:<id>`. */
  id: string;
  /** Kennung der eingebauten Quest im Quest-Buch. */
  questId: string;
  /** Was abzugeben ist. */
  give: { item: ItemKey; count: number };
  text: string;
  thanks: string;
}

export interface Bewohner {
  id: BewohnerId;
  /** Name wie in Brezelbach (Auftraggeber im Quest-Buch). */
  name: string;
  /** Platz am Tag (Blockmitte x, z). */
  day: readonly [number, number];
  /** Platz in der Nacht (im Haus; die Figur wird dann nicht gezeichnet). */
  night: readonly [number, number];
  /** Blickrichtung am Tag (Gierwinkel). */
  yaw: number;
  figure: FigureSpec;
  /** Feste Sprechblasen-Texte (der Reihe nach, nie Freitext). */
  lines: readonly string[];
  trades: readonly Tausch[];
  task: Auftrag;
}

const person = (parts: Partial<FigureSpec>): FigureSpec => ({ ...DEFAULT_FIGURE, ...parts, pet: { ...DEFAULT_FIGURE.pet, kind: 'keins' } });

/** Alle Bewohner, feste Reihenfolge. Plätze passen zum Dorf aus `chunks.ts` (Marktstand bei 2, 6; Häuser bei z = -3). */
export const BEWOHNER: readonly Bewohner[] = [
  {
    id: 'gans',
    name: 'Bäckerin Gans',
    day: [4.5, 9.5],
    night: [4.5, -0.5],
    yaw: Math.PI,
    figure: person({ build: 'gross', hair: { form: 'dutt', color: 7 }, top: { form: 'kleid', color: 1 }, extra: { form: 'schal', color: 3 }, hat: { form: 'schleife', color: 1 } }),
    lines: [
      'Guten Tag! Schön, dass du vorbeischaust.',
      'Aus Sand wird Glas, aus Erde und Pflaster Backstein – das tausche ich gern mit dir.',
      'Für meine neue Backstube brauche ich Sand. Hilfst du mir?',
    ],
    trades: [
      { id: 'glas', give: [{ item: 'sand', count: 4 }], get: { item: 'glas', count: 2 } },
      { id: 'backstein', give: [{ item: 'erde', count: 2 }, { item: 'pflaster', count: 1 }], get: { item: 'backstein', count: 2 } },
    ],
    task: {
      id: 'sand',
      questId: 'welt:kloetzchenland:baeckerin',
      give: { item: 'sand', count: 5 },
      text: 'Bring Bäckerin Gans 5 Sand.',
      thanks: 'Danke! Damit wird die Backstube schön hell.',
    },
  },
  {
    id: 'biber',
    name: 'Baumeister Biber',
    day: [24.5, -2.5],
    night: [18.5, -0.5],
    yaw: -Math.PI / 2,
    figure: person({ hair: { form: 'wuschel', color: 3 }, top: { form: 'lederwams', color: 9 }, bottom: { form: 'latz', color: 10 }, shoes: { form: 'stiefel', color: 3 }, hat: { form: 'muetze', color: 4 } }),
    lines: [
      'Hallo! Ich sammle Holz für meine Brücke am Bach.',
      'Laub und Zweige kann ich immer gebrauchen. Magst du tauschen?',
      'Hast du ein paar Stämme Holz für mich?',
    ],
    trades: [
      { id: 'zweige', give: [{ item: 'laub', count: 4 }], get: { item: 'zweig', count: 2 } },
      { id: 'planken', give: [{ item: 'holz', count: 1 }], get: { item: 'planken', count: 4 } },
    ],
    task: {
      id: 'holz',
      questId: 'welt:kloetzchenland:biber',
      give: { item: 'holz', count: 5 },
      text: 'Bring Baumeister Biber 5 Holz.',
      thanks: 'Wunderbar, jetzt wächst die Brücke ein gutes Stück.',
    },
  },
];

export function bewohnerById(id: string): Bewohner | undefined {
  return BEWOHNER.find((b) => b.id === id);
}

/** Ab diesem Abstand (Blöcke) winkt ein Bewohner. */
export const BEWOHNER_WAVE_RADIUS = 6;
/** In diesem Abstand kann man einen Bewohner ansprechen. */
export const BEWOHNER_TALK_RADIUS = 3;
/** Bewohner werden nur in diesem Umkreis gezeichnet (Zeichenaufrufe: eine Figur ohne Tier und Umriss kostet etwa 22). */
export const BEWOHNER_DRAW_RADIUS = 28;

export type BewohnerVerhalten = 'stehen' | 'winken' | 'zuhause';

/** Verhalten zu Tageszeit und Abstand: nachts im Haus, sonst winken, wenn jemand nah ist, sonst stehen. */
export function bewohnerVerhalten(night: boolean, distance: number): BewohnerVerhalten {
  if (night) return 'zuhause';
  return distance <= BEWOHNER_WAVE_RADIUS ? 'winken' : 'stehen';
}

/** Sprechblase Nummer `n` (reihum, fest). */
export function bewohnerLine(b: Bewohner, n: number): string {
  const i = ((Math.trunc(n) % b.lines.length) + b.lines.length) % b.lines.length;
  return b.lines[i]!;
}

/** Ereignisname beim Ansprechen (`npc:<id>`) bzw. beim Abgeben eines Auftrags (`npc:<id>:<auftrag>`). */
export function bewohnerEventName(b: Pick<Bewohner, 'id'>, task?: Pick<Auftrag, 'id'>): string {
  return task ? `npc:${b.id}:${task.id}` : `npc:${b.id}`;
}

export type TauschErgebnis = { ok: true; state: KreislaufState } | { ok: false; reason: string };

function missingText(give: readonly { item: ItemKey; count: number }[], beutel: Beutel, names: Readonly<Record<string, string>>): string | null {
  const miss = give.filter((g) => countOf(beutel, g.item) < g.count).map((g) => `${g.count - countOf(beutel, g.item)} ${names[g.item] ?? g.item}`);
  return miss.length > 0 ? `Dir fehlen noch ${miss.join(' und ')}.` : null;
}

/** Fester Tausch: genau die genannten Funde gegen genau den genannten Fund. Kein Zufall, keine Währung. */
export function tausche(state: KreislaufState, trade: Tausch, names: Readonly<Record<string, string>>): TauschErgebnis {
  const missing = missingText(trade.give, state.beutel, names);
  if (missing) return { ok: false, reason: missing };
  const beutel: Beutel = { ...state.beutel };
  for (const g of trade.give) beutel[g.item] = countOf(beutel, g.item) - g.count;
  beutel[trade.get.item] = countOf(beutel, trade.get.item) + trade.get.count;
  return { ok: true, state: withBeutel(state, beutel) };
}

/** Auftrag abgeben: die Funde gehen an den Bewohner, die Welt meldet `npc:<id>:<auftrag>` ans Quest-Buch. */
export function gibAuftrag(state: KreislaufState, task: Auftrag, names: Readonly<Record<string, string>>): TauschErgebnis {
  const missing = missingText([task.give], state.beutel, names);
  if (missing) return { ok: false, reason: missing };
  const beutel: Beutel = { ...state.beutel };
  beutel[task.give.item] = countOf(beutel, task.give.item) - task.give.count;
  return { ok: true, state: withBeutel(state, beutel) };
}

/** Kurzer Text eines Tauschs, z. B. „4 Sand gegen 2 Glas“. */
export function tauschText(trade: Tausch, names: Readonly<Record<string, string>>): string {
  const give = trade.give.map((g) => `${g.count} ${names[g.item] ?? g.item}`).join(' und ');
  return `${give} gegen ${trade.get.count} ${names[trade.get.item] ?? trade.get.item}`;
}

/** Nächster Bewohner in Sprechweite (oder `null`); `night` = alle sind zu Hause. */
export function bewohnerInReach(x: number, z: number, night: boolean, radius = BEWOHNER_TALK_RADIUS): Bewohner | null {
  if (night) return null;
  let best: Bewohner | null = null;
  let bestD = radius;
  for (const b of BEWOHNER) {
    const d = Math.hypot(b.day[0] - x, b.day[1] - z);
    if (d <= bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

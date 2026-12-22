/*
 * Frageformen in allen Quizspielen (#2216, Etappe 1): Eine Frage mit Zeichnung, Bilddatei oder Emoji muss in jedem Spiel
 * das Einrichten und die Sicht überstehen – sonst ist sie dort unlösbar.
 */
import { describe, expect, it } from 'vitest';
import { encodeLearnOption, signImageLines, stemFromChoice, type ChoiceItem, type GameModule, type Options } from '../packages/engine/src';
import { gameModule as bible } from '../packages/games/bible-quiz/src';
import { gameModule as button } from '../packages/games/button-quiz/src';
import { gameModule as duck } from '../packages/games/duck-rally/src';
import { gameModule as einer } from '../packages/games/einer-gegen-alle/src';
import { wheelPoolFromLearn } from '../packages/games/knowledge-wheel/src/rules';
import { gameModule as relay } from '../packages/games/team-relay/src';
import { gameModule as tower } from '../packages/games/tower-climb/src';
import { ladderQuestionsFromLearn } from '../packages/games/treasure-ladder/src/questions';
import { riddlesFromLearnItems } from '../packages/worlds/gipfelhuepfer/src/riddles';

const IMAGES = ['figur:uhr(3; 45)', 'instrument-cello.webp', '🐘🌈'];

const items = (image: string): ChoiceItem[] =>
  Array.from({ length: 30 }, (_, i) => ({ kind: 'choice', id: `bild-${i}`, question: `Frage ${i}?`, correct: `Richtig ${i}`, wrong: [`A ${i}`, `B ${i}`, `C ${i}`], image }));

const lern = (image: string): Options => ({ lern: encodeLearnOption({ name: 'Bilder', kind: 'choice', items: items(image) }) });

/** Alle Werte eines Feldes irgendwo in der Sicht. */
function collect(value: unknown, key: string, out: unknown[] = []): unknown[] {
  if (Array.isArray(value)) for (const v of value) collect(v, key, out);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      if (k === key) out.push(v);
      collect(v, key, out);
    }
  return out;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const games: [string, GameModule<any, any, any>, number][] = [
  ['button-quiz', button, 2],
  ['einer-gegen-alle', einer, 3],
  ['team-relay', relay, 3],
  ['duck-rally', duck, 1],
];

describe('Bilder überstehen Einrichten und Sicht', () => {
  for (const image of IMAGES) {
    for (const [name, game, seats] of games) {
      it(`${name}: ${image}`, () => {
        const view = game.playerView(game.setup(seats, lern(image), 'bild'), 0);
        expect(collect(view, 'image')).toContain(image);
      });
    }

    it(`bible-quiz: ${image}`, () => {
      const view = bible.playerView(bible.setup(1, lern(image), 'bild'), 0) as { currentQuestion: { image?: string; emojis: string } };
      const q = view.currentQuestion;
      expect(q.image ?? q.emojis).toBe(image);
    });

    it(`tower-climb: ${image}`, () => {
      let state = tower.setup(1, lern(image), 'bild');
      const pick = tower.legalMoves(state, 0).find((m) => m.type === 'pick')!;
      state = tower.applyMove(state, 0, pick).state;
      expect(tower.playerView(state, 0).climbers[0]!.question?.image).toBe(image);
    });

    it(`treasure-ladder, knowledge-wheel, Gipfelhüpfer: ${image}`, () => {
      const ladder = ladderQuestionsFromLearn(items(image))[0]!;
      expect(ladder.image ?? ladder.emojis).toBe(image);
      expect(wheelPoolFromLearn(items(image), 'Bilder')!.questions[0]!.image).toBe(image);
      expect(riddlesFromLearnItems(items(image))[0]!.image).toBe(image);
    });
  }

  it('der Fragenkopf behält Bild und Werkzeug; Textflächen nennen das Bild', () => {
    const [item] = items('figur:uhr(3; 45)');
    expect(stemFromChoice(item!)).toMatchObject({ id: 'bild-0', question: 'Frage 0?', image: 'figur:uhr(3; 45)' });
    expect(signImageLines('🐘')).toEqual(['🐘']);
    expect(signImageLines('figur:uhr(3; 45)')[0]).toContain('Bild');
    expect(signImageLines(undefined)).toEqual([]);
  });
});

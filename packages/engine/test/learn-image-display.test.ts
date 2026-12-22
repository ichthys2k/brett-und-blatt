import { describe, expect, it } from 'vitest';
import { deriveItems, fitToDisplay, Rng, type LearnItem } from '../src';

const item = (id: string, image?: string): LearnItem => ({ kind: 'choice', id, question: 'Was zeigen die Emojis?', correct: `Antwort ${id}`, wrong: ['x', 'y', 'z'], ...(image ? { image } : {}) });
const items = [item('emoji', '🌊🚢'), item('figur', 'figur:uhr(3; 45)'), item('datei', 'flagge.webp'), item('ohne')];
const rng = () => Rng.fromSeed('t', 'x');
const ids = (list: readonly LearnItem[]) => list.map((i) => i.id);

describe('Bildfeld passend zur Anzeige eines Spiels', () => {
  it('ohne Bildanzeige: Emoji im Fragetext, Fragen mit Zeichnung oder Datei fallen weg', () => {
    const fitted = fitToDisplay(items);
    expect(ids(fitted)).toEqual(['emoji', 'ohne']);
    expect(fitted[0]).toMatchObject({ question: 'Was zeigen die Emojis? 🌊🚢' });
    expect(fitted[0]).not.toHaveProperty('image');
  });
  it('mit Anzeige bleiben die Emojis im Bildfeld', () => {
    expect(fitToDisplay(items, { emojis: true })[0]).toMatchObject({ question: 'Was zeigen die Emojis?', image: '🌊🚢' });
    expect(ids(fitToDisplay(items, { emojis: true }))).toEqual(['emoji', 'ohne']);
    expect(ids(fitToDisplay(items, { images: true }))).toEqual(['emoji', 'figur', 'ohne']);
    expect(ids(fitToDisplay(items, { images: 'files' }))).toEqual(['emoji', 'figur', 'datei', 'ohne']);
  });
  it('Paare und Begriffe nehmen die Emojis mit', () => {
    expect(deriveItems([item('emoji', '🌊🚢')], 'pair', rng())[0]).toMatchObject({ a: 'Was zeigen die Emojis? 🌊🚢' });
    expect(deriveItems([item('emoji', '🌊🚢')], 'term', rng())[0]).toMatchObject({ explanation: 'Was zeigen die Emojis? 🌊🚢' });
  });
});

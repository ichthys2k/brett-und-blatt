/*
 * Ein Arbeitsblatt am Beamer vorführen (#2247): aus einer gerenderten Fassung wird eine Folge von Folien – je Teilaufgabe eine, beim
 * Zuordnen eine je Aufgabe, dazu Überschriften, Texte und Merkkästen. Schreibflächen und Seitenumbrüche entfallen. Reine Logik.
 */
import type { RenderedExercise, RenderedQuestion, RenderedVersion, Worksheet } from './worksheet';

export type Slide =
  | { type: 'title'; title: string; intro: string; about: string }
  | { type: 'text'; heading: string; text: string; note: boolean }
  | { type: 'question'; exercise: RenderedExercise; question: RenderedQuestion }
  | { type: 'match'; exercise: RenderedExercise };

/** Folien mit etwas zum Aufdecken. */
export const slideHasSolution = (slide: Slide): boolean => slide.type === 'question' || slide.type === 'match';

export function worksheetSlides(sheet: Worksheet, version: RenderedVersion): Slide[] {
  const about = [sheet.subject, sheet.grade ? `Klasse ${sheet.grade}` : ''].filter(Boolean).join(' · ');
  const slides: Slide[] = [{ type: 'title', title: sheet.title || 'Arbeitsblatt', intro: sheet.intro, about }];
  // Eine Überschrift steht über der folgenden Folie, wenn diese ein Text ist; sonst bekommt sie eine eigene.
  let heading = '';
  const flush = () => {
    if (heading) slides.push({ type: 'text', heading, text: '', note: false });
    heading = '';
  };
  for (const block of version.blocks) {
    switch (block.type) {
      case 'heading':
        flush();
        heading = block.text;
        break;
      case 'text':
        if (!block.text.trim()) break;
        slides.push({ type: 'text', heading, text: block.text, note: false });
        heading = '';
        break;
      case 'note':
        if (!block.title.trim() && !block.text.trim()) break;
        flush();
        slides.push({ type: 'text', heading: block.title, text: block.text, note: true });
        break;
      case 'exercise':
        flush();
        for (const question of block.questions) slides.push({ type: 'question', exercise: block, question });
        if (block.match) slides.push({ type: 'match', exercise: block });
        break;
      default:
        break;
    }
  }
  flush();
  return slides;
}

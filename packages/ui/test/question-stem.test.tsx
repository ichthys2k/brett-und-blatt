import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QuestionStem } from '../src';

const html = (image?: string) => renderToStaticMarkup(<QuestionStem question={'Wie spät ist es, \\(x\\)?'} {...(image ? { image } : {})} />);

describe('QuestionStem (#2216)', () => {
  it('zeichnet erzeugte Bilder antippbar', () => {
    expect(html('figur:uhr(3; 45)')).toContain('<svg');
    expect(html('figur:uhr(3; 45)')).toContain('Bild vergrößern');
  });

  it('zeigt Bilddateien, ohne den Dateinamen als Beschreibung zu verraten', () => {
    const out = html('instrument-cello.webp');
    expect(out).toContain('kompendium/bilder/instrument-cello.webp');
    expect(out).not.toMatch(/(alt|aria-label)="[^"]*cello/);
  });

  it('zeigt Emoji als Text und ohne Bild nur die Frage', () => {
    expect(html('🐘🌈')).toContain('🐘🌈');
    expect(html()).not.toContain('bub-stem-media');
  });
});

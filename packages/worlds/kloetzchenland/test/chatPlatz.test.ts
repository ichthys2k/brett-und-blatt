import { describe, expect, it } from 'vitest';
import { chatPlatz } from '../src/ui/chatPlatz';

describe('chatPlatz', () => {
  const stage = { width: 1280, height: 800 };

  it('sitzt unten links, wenn dort nichts liegt', () => {
    expect(chatPlatz(stage, [{ x: 360, y: 700, width: 560, height: 88 }])).toEqual({ left: 8, top: 748 });
  });

  it('weicht Tastenleiste, Ereignisband und Reaktionen nach oben aus', () => {
    const rects = [
      { x: 12, y: 716, width: 380, height: 72 },
      { x: 12, y: 560, width: 380, height: 150 },
      { x: 12, y: 372, width: 191, height: 56 },
    ];
    expect(chatPlatz(stage, rects)).toEqual({ left: 8, top: 508 });
  });

  it('gibt ohne freien Platz null zurück', () => {
    expect(chatPlatz(stage, [{ x: 0, y: 0, width: 400, height: 800 }])).toBeNull();
  });
});

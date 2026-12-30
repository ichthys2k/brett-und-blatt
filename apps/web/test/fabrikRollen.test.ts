import { describe, expect, it } from 'vitest';
import { rolle } from '../src/console/echazwerk/steuerung';

/** Ein Knopf in einem Kasten, dessen Text höher ist als sein Fenster. */
function vorrat(sichtbar: number, gesamt: number) {
  const liste = {
    scrollTop: 0, clientHeight: sichtbar, scrollHeight: gesamt,
    scrollBy({ top }: { top: number }) {
      this.scrollTop = Math.max(0, Math.min(gesamt - sichtbar, this.scrollTop + top));
    },
  };
  const knopf = { closest: () => ({ querySelector: () => liste }) } as unknown as Element;
  return { liste, knopf };
}

describe('Steuerkreuz am Vorrat', () => {
  it('rollt bis ganz unten und zurück, erst dann wandert der Fokus weiter', () => {
    const { liste, knopf } = vorrat(100, 166);
    expect(rolle(knopf, 'up')).toBe(false);
    expect([rolle(knopf, 'down'), rolle(knopf, 'down')]).toEqual([true, true]);
    expect(liste.scrollTop).toBe(66);
    expect(rolle(knopf, 'down')).toBe(false);
    expect([rolle(knopf, 'up'), rolle(knopf, 'up'), rolle(knopf, 'up')]).toEqual([true, true, false]);
    expect(liste.scrollTop).toBe(0);
  });

  it('lässt links, rechts und Knöpfe ohne langen Text in Ruhe', () => {
    expect(rolle(vorrat(100, 166).knopf, 'left')).toBe(false);
    expect(rolle(vorrat(100, 100).knopf, 'down')).toBe(false);
    expect(rolle({ closest: () => null } as unknown as Element, 'down')).toBe(false);
  });
});

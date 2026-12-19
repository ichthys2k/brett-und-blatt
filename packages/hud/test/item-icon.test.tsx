/** Farbige Mini-Icons (#1910/#1909) im HUD: `{ kind: 'item', name }` zeigt das Icon des gewählten Satzes als Bild, Unbekanntes als Platzhalter. */
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { HudIconView, itemIconElement } from '../src/HudIconView';

type Img = ReactElement<{ src?: string; width?: number; alt?: string }>;

describe('HudIconView mit farbigem Mini-Icon', () => {
  it('Icons erscheinen über eine eigene Komponente, die den Symbolsatz des Geräts verfolgt', () => {
    const el = HudIconView({ icon: { kind: 'item', name: 'holz' }, size: 24 }) as ReactElement<{ name: string; size: number }>;
    expect(typeof el.type).toBe('function');
    expect(el.props).toMatchObject({ name: 'holz', size: 24 });
  });

  it('zeigt bekannte Icons als Bild in der gewünschten Größe, in beiden Sätzen', () => {
    for (const set of ['a-aufkleber', 'b-comic'] as const) {
      const el = itemIconElement('holz', 24, set) as Img;
      expect(el.type, set).toBe('img');
      expect(el.props.src, set).toMatch(/holz/);
      expect(el.props.width).toBe(24);
      expect(el.props.alt).toBe('');
    }
  });

  it('zeigt für unbekannte Kennungen den Platzhalter', () => {
    const el = itemIconElement('gibt-es-nicht', undefined, 'a-aufkleber') as Img;
    expect(el.type).not.toBe('img');
  });
});

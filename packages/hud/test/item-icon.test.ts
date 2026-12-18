/** Farbige Mini-Icons (#1910) im HUD: `{ kind: 'item', name }` zeigt das SVG als Bild, Unbekanntes als Platzhalter. */
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { HudIconView } from '../src/HudIconView';

type Img = ReactElement<{ src?: string; width?: number; alt?: string }>;

describe('HudIconView mit farbigem Mini-Icon', () => {
  it('zeigt bekannte Icons als Bild in der gewünschten Größe', () => {
    const el = HudIconView({ icon: { kind: 'item', name: 'holz' }, size: 24 }) as Img;
    expect(el.type).toBe('img');
    expect(el.props.src).toMatch(/holz/);
    expect(el.props.width).toBe(24);
    expect(el.props.alt).toBe('');
  });

  it('zeigt für unbekannte Kennungen den Platzhalter', () => {
    const el = HudIconView({ icon: { kind: 'item', name: 'gibt-es-nicht' } }) as Img;
    expect(el.type).not.toBe('img');
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { applyManualOrder, arrangeTap, moveBefore, moveTo, readHandSort } from '../src/cards/handOrder';
import { HandSortBar } from '../src/cards/HandSortBar';

describe('eigene Reihenfolge der Handkarten', () => {
  it('zeigt nie Karten, die nicht auf der Hand sind (Hot-Seat)', () => {
    expect(applyManualOrder(['x', 'y'], ['a', 'b'])).toEqual(['x', 'y']);
    expect(applyManualOrder([{ id: 'x' }, { id: 'y' }], ['b', 'y']).map((c) => c.id)).toEqual(['y', 'x']);
  });

  it('verschiebt vor eine Karte oder auf ihren Platz', () => {
    expect(moveBefore(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(moveTo(['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'c', 'a']);
    expect(moveTo(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(moveTo(['a', 'b'], 'a', 'z')).toEqual(['a', 'b']);
  });

  it('stellt durch zweimaliges Antippen um', () => {
    const first = arrangeTap(['a', 'b', 'c'], null, 'a');
    expect(first).toEqual({ picked: 'a', order: null });
    expect(arrangeTap(['a', 'b', 'c'], 'a', 'c')).toEqual({ picked: null, order: ['b', 'c', 'a'] });
    expect(arrangeTap(['a', 'b'], 'a', 'a')).toEqual({ picked: null, order: null });
    // Die gewählte Karte ist nicht mehr auf der Hand: Die nächste wird neu gewählt.
    expect(arrangeTap(['a', 'b'], 'z', 'b')).toEqual({ picked: 'b', order: null });
  });

  it('nimmt ohne Speicher „Farbe“', () => {
    expect(readHandSort('brett-und-blatt:test-sortierung')).toBe('color');
  });

  it('bietet „Umstellen“ nur bei eigener Reihenfolge und nur auf Wunsch an', () => {
    const arrange = { active: false, picked: false, onToggle: () => undefined };
    const render = (sort: 'color' | 'manual', withArrange: boolean) =>
      renderToStaticMarkup(<HandSortBar sort={sort} onChoose={() => undefined} arrange={withArrange ? arrange : undefined} />);
    expect(render('manual', true)).toContain('Umstellen');
    expect(render('color', true)).not.toContain('Umstellen');
    expect(render('manual', false)).not.toContain('Umstellen');
  });
});

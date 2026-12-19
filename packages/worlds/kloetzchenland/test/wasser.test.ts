import { describe, expect, it } from 'vitest';
import { WATER_SWITCH_KEY, waterEnabled } from '../src/wasser';

describe('Fließendes Wasser im Klötzchenland (#1848)', () => {
  it('ist standardmäßig an und geht mit ?wasser=0 oder gespeichert 0 aus', () => {
    expect(WATER_SWITCH_KEY).toBe('brett-und-blatt:wasser');
    expect(waterEnabled({ search: '', hash: '' })).toBe(true);
    expect(waterEnabled({ search: '?wasser=1', hash: '' })).toBe(true);
    expect(waterEnabled({ search: '', hash: '#/welt/kloetzchenland?wasser=an' })).toBe(true);
    expect(waterEnabled({ search: '', hash: '' }, '1')).toBe(true);
    expect(waterEnabled({ search: '?wasser=0', hash: '' }, '1')).toBe(false);
  });
});

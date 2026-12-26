import { smallFactory } from '@brett-und-blatt/fabrik/testing';
import { describe, expect, it } from 'vitest';
import { TARGETS, deviceClass, frameRows, frameStats, measureCompute, reportText, shortAgent } from '../src/console/fabrikMessung/measure';

describe('Fabrik-Messung (K4)', () => {
  it('rechnet Bilder je Sekunde und die 95-%-Bildzeit', () => {
    const stats = frameStats([...Array<number>(19).fill(10), 110], 5, 100);
    expect(stats.fps).toBeCloseTo(66.67, 1);
    expect(stats.p95).toBe(10);
    expect(frameRows(stats, TARGETS.desktop).every((row) => row.ok)).toBe(true);
  });
  it('misst jeden Takt und erkennt den längsten Block', () => {
    let time = 0;
    const factory = smallFactory();
    const stats = measureCompute(factory, 2, undefined, () => time++);
    expect(factory.sites[0]!.tick).toBe(40);
    expect(stats.block).toBe(1);
    expect(stats.perSecond).toBeGreaterThan(0);
  });
  it('erkennt die Geräteklasse und kürzt die Browserkennung', () => {
    expect(deviceClass(0, false, 1080)).toBe('desktop');
    expect(deviceClass(5, true, 390)).toBe('phone');
    expect(deviceClass(5, true, 810)).toBe('tablet');
    const agent = 'Mozilla/5.0 (Linux; Android 14; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36';
    expect(shortAgent(agent)).toBe('Android, Chrome 141');
    expect(reportText(['Kerne: 8'], 'phone', [{ title: 'A', rows: [{ label: 'x', target: '1', actual: '2', ok: false }] }])).toContain('x: 2 (Ziel 1) verfehlt');
  });
});

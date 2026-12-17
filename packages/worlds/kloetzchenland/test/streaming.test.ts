import { describe, expect, it } from 'vitest';
import { STREAM_RADIUS, chunkOfPoint, streamKeeps, streamWanted, streamingEnabled } from '../src/streaming';

describe('Streaming-Planung (#1639)', () => {
  it('wünscht ein Quadrat um den Spieler, nächste Chunks zuerst', () => {
    const w = streamWanted(0, 0);
    expect(w).toHaveLength((2 * STREAM_RADIUS + 1) ** 2 * 2);
    expect(w[0]![0]).toBe(0);
    expect(w[0]![2]).toBe(0);
    const d = (c: readonly number[]) => c[0]! ** 2 + c[2]! ** 2;
    for (let i = 1; i < w.length; i += 1) expect(d(w[i]!)).toBeGreaterThanOrEqual(d(w[i - 1]!) - 1);
  });

  it('behält einen Chunk Rand mehr als gewünscht', () => {
    expect(streamKeeps([STREAM_RADIUS + 1, 0, 0], 0, 0)).toBe(true);
    expect(streamKeeps([STREAM_RADIUS + 2, 0, 0], 0, 0)).toBe(false);
    expect(streamKeeps([0, 1, -(STREAM_RADIUS + 2)], 0, 0)).toBe(false);
  });

  it('rechnet Weltpunkte in Chunks um, auch negativ', () => {
    expect(chunkOfPoint(0.5, 15.9)).toEqual([0, 0]);
    expect(chunkOfPoint(-0.1, 16)).toEqual([-1, 1]);
  });

  it('ist an, außer ?gross=0 oder gespeichert 0', () => {
    expect(streamingEnabled({ search: '', hash: '#/welt/kloetzchenland' })).toBe(true);
    expect(streamingEnabled({ search: '?gross=0', hash: '' })).toBe(false);
    expect(streamingEnabled({ search: '', hash: '#/welt/x?gross=aus' })).toBe(false);
    expect(streamingEnabled(undefined, '0')).toBe(false);
    expect(streamingEnabled({ search: '?gross=1', hash: '' }, '0')).toBe(true);
  });
});

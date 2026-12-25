import { describe, expect, it } from 'vitest';
import { RETURN_SYNC_MIN_GAP_MS, watchReturn } from '../src/lib/syncOnReturn';

describe('Abgleich bei der Rückkehr', () => {
  it('gleicht beim Öffnen und bei der Rückkehr ab, nicht im Hintergrund und nicht doppelt', () => {
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    const win = new EventTarget();
    let time = 0;
    let calls = 0;
    const stop = watchReturn(() => calls++, doc as unknown as Document, win as unknown as Window, () => time);
    expect(calls).toBe(1);
    win.dispatchEvent(new Event('focus'));
    expect(calls).toBe(1);
    time = RETURN_SYNC_MIN_GAP_MS;
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(calls).toBe(1);
    doc.visibilityState = 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(calls).toBe(2);
    stop();
    time = 3 * RETURN_SYNC_MIN_GAP_MS;
    win.dispatchEvent(new Event('focus'));
    expect(calls).toBe(2);
  });
});

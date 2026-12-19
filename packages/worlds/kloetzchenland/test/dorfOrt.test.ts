import { describe, expect, it } from 'vitest';
import { DORF_ORT_MAX_AGE_MS, BACK_TO_SPAWN_EVENT, clearReturnSpot, onBackToSpawn, peekReturnSpot, requestBackToSpawn, saveReturnSpot } from '../src/dorfOrt';

function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe('Dorf: Ort merken (D2 #1896)', () => {
  it('findet den gemerkten Ort wieder, nur für diese Welt und nur begrenzte Zeit', () => {
    const s = store();
    saveReturnSpot('dorf', 12.34, 7.89, 1000, s);
    expect(peekReturnSpot('dorf', 2000, s)).toEqual([12.3, 7.9]);
    expect(peekReturnSpot('kloetzchenland', 2000, s)).toBeNull();
    expect(peekReturnSpot('dorf', 1000 + DORF_ORT_MAX_AGE_MS + 1, s)).toBeNull();
    clearReturnSpot(s);
    expect(peekReturnSpot('dorf', 2000, s)).toBeNull();
  });

  it('übersteht kaputte Einträge und fehlenden Speicher', () => {
    const s = store();
    s.setItem('brett-und-blatt:dorf:ort', '{kaputt');
    expect(peekReturnSpot('dorf', 0, s)).toBeNull();
    expect(peekReturnSpot('dorf', 0, null)).toBeNull();
    saveReturnSpot('dorf', Number.NaN, 1, 0, s);
    expect(peekReturnSpot('dorf', 0, s)).toBeNull();
  });

  it('sendet und empfängt „Zurück an meinen Platz“', () => {
    const t = new EventTarget();
    let n = 0;
    const off = onBackToSpawn(() => (n += 1), t);
    requestBackToSpawn(t);
    requestBackToSpawn(t);
    off();
    requestBackToSpawn(t);
    expect(n).toBe(2);
    expect(BACK_TO_SPAWN_EVENT).toBe('bub-dorf-zurueck');
  });
});

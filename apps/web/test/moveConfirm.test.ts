import { describe, expect, it } from 'vitest';
import { loadConfirmMoves, needsConfirm, pendingHolds, saveConfirmMoves } from '../src/lib/moveConfirm';

/** „Zug bestätigen“ (#2313). */
describe('Zug bestätigen', () => {
  it('ist ohne gespeicherte Einstellung aus', () => {
    saveConfirmMoves(false);
    expect(loadConfirmMoves()).toBe(false);
  });

  it('hält nur die genannten Zugarten zurück', () => {
    expect(needsConfirm(['move'], { type: 'move', from: 'e2', to: 'e4' })).toBe(true);
    expect(needsConfirm(['m'], { t: 'm', f: 1, to: 2 })).toBe(true);
    expect(needsConfirm(['move'], { type: 'offerDraw' })).toBe(false);
    expect(needsConfirm(['m'], { t: 'claim' })).toBe(false);
    expect(needsConfirm(['move'], { type: 'play', move: { type: 'move' } })).toBe(true);
    expect(needsConfirm(['move'], { type: 'quizSkip' })).toBe(false);
    expect(needsConfirm(undefined, { type: 'move' })).toBe(false);
  });

  it('verwirft den Zug bei anderer Lage, anderem Platz und in Pausen', () => {
    const pending = { move: {}, seat: 0, position: 'a' };
    const now = { seat: 0, position: 'a', blocked: false };
    expect(pendingHolds(pending, now)).toBe(true);
    expect(pendingHolds(pending, { ...now, position: 'b' })).toBe(false);
    expect(pendingHolds(pending, { ...now, seat: 1 })).toBe(false);
    expect(pendingHolds(pending, { ...now, seat: undefined })).toBe(false);
    expect(pendingHolds(pending, { ...now, blocked: true })).toBe(false);
  });
});

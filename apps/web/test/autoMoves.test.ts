import { describe, expect, it } from 'vitest';
import { onlyMove, premoveStep, type Premove, type PremoveNow } from '../src/lib/autoMoves';

describe('Einzigen Zug ausführen', () => {
  it('nur bei genau einem Zug einer freigegebenen Art', () => {
    expect(onlyMove(['pass'], [{ type: 'pass' }])).toEqual({ move: { type: 'pass' } });
    expect(onlyMove(['pass'], [{ type: 'bid' }])).toBeNull();
    expect(onlyMove(['pass'], [{ type: 'pass' }, { type: 'play' }])).toBeNull();
    expect(onlyMove(['pass'], [])).toBeNull();
    expect(onlyMove(undefined, [{ type: 'pass' }])).toBeNull();
  });
});

describe('Vorgemerkter Zug', () => {
  const premove: Premove = { move: { type: 'move', pieceIndex: 1 }, label: 'Figur 2', stamp: '1' };
  const now: PremoveNow = { spec: { stamp: '1', choices: [{ move: premove.move, label: 'Figur 2' }] }, myTurn: false, armed: false, legal: [] };

  it('wartet, solange andere dran sind, und läuft, wenn die Zugart möglich ist', () => {
    expect(premoveStep(premove, now)).toBe('wait');
    expect(premoveStep(premove, { ...now, myTurn: true, legal: [{ type: 'roll' }] })).toBe('wait');
    expect(premoveStep(premove, { ...now, myTurn: true, armed: true, legal: [{ type: 'move', pieceIndex: 3 }] })).toBe('run');
  });

  it('verfällt mit neuer Runde, fehlender Figur, Passzwang oder verpasster Gelegenheit', () => {
    expect(premoveStep(premove, { ...now, spec: null })).toBe('drop');
    expect(premoveStep(premove, { ...now, spec: { ...now.spec!, stamp: '2' } })).toBe('drop');
    expect(premoveStep(premove, { ...now, spec: { stamp: '1', choices: [{ move: premove.move, label: 'Figur 2 im Ziel' }] } })).toBe('drop');
    expect(premoveStep(premove, { ...now, myTurn: true, legal: [{ type: 'pass' }] })).toBe('drop');
    expect(premoveStep(premove, { ...now, armed: true })).toBe('drop');
  });
});

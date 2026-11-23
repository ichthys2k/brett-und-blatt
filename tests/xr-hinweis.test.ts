import { describe, expect, it } from 'vitest';
import { fanHint, type FanHintState } from '../apps/xr/src/scene/card-views';

const idle: FanHintState = { held: false, playable: false, single: false, picked: 0, choosing: false, canDraw: false, canDrawFromNeighbor: false };

describe('Hinweis am Kartenfächer (#350)', () => {
  it('nennt Antippen und Ablegen, wenn eine Karte allein spielbar ist', () => {
    expect(fanHint({ ...idle, playable: true, single: true })).toEqual(['Leuchtende Karte antippen', 'oder in die Mitte legen']);
  });
  it('nennt zusätzlich den Stapel, wenn auch gezogen werden darf (Mau-Mau, Eins!)', () => {
    expect(fanHint({ ...idle, playable: true, single: true, canDraw: true })).toContain('Ziehen: Stapel antippen');
  });
  it('erklärt Mehrkartenzüge (Präsident, Skat drücken)', () => {
    expect(fanHint({ ...idle, playable: true }).join(' ')).toMatch(/nacheinander/);
  });
  it('zeigt auf den Stapel, wenn keine Karte passt', () => {
    expect(fanHint({ ...idle, canDraw: true }).join(' ')).toMatch(/Stapel/);
  });
  it('Schwarzer Peter: aus der Hand des Nachbarn ziehen', () => {
    expect(fanHint({ ...idle, canDrawFromNeighbor: true, canDraw: true }).join(' ')).toMatch(/Nachbarn/);
  });
  it('beim Greifen, bei Wahlknöpfen und ausgewählten Karten', () => {
    expect(fanHint({ ...idle, playable: true, single: true, held: true })).toEqual(['Über der Tischmitte loslassen']);
    expect(fanHint({ ...idle, playable: true, single: true, choosing: true }).join(' ')).toMatch(/wählen/);
    expect(fanHint({ ...idle, playable: true, picked: 1 })).toEqual([]);
  });
  it('schweigt, wenn man nicht dran ist', () => {
    expect(fanHint(idle)).toEqual([]);
  });
  it('keine Zeile ist zu lang fürs Schild', () => {
    const states: FanHintState[] = [
      { ...idle, playable: true, single: true, canDraw: true },
      { ...idle, playable: true },
      { ...idle, canDraw: true },
      { ...idle, canDrawFromNeighbor: true },
      { ...idle, choosing: true },
      { ...idle, held: true },
    ];
    for (const s of states) for (const line of fanHint(s)) expect(line.length).toBeLessThanOrEqual(34);
  });
});

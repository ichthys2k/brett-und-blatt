import { describe, expect, it } from 'vitest';
import { parseRoute } from '../src/lib/router';

// Plattenjahr-Scanner (#1112, D2): unverlinkte Routen für die Scanner-Seite und gedruckte Karten.
describe('Plattenjahr-Routen', () => {
  const id = '4uLU6hMCjMI75M1A2tKUQC';

  it('öffnet den Scanner', () => {
    expect(parseRoute('#/plattenjahr/scanner')).toEqual({ name: 'recordScanner' });
  });

  it('öffnet eine Karte mit ihrer Spotify-Kennung', () => {
    expect(parseRoute(`#/plattenjahr/k/${id}`)).toEqual({ name: 'recordScanner', track: id });
  });

  it('führt eine kaputte Karte zum Scanner statt ins Leere', () => {
    expect(parseRoute('#/plattenjahr/k/kaputt')).toEqual({ name: 'recordScanner' });
  });

  it('lässt andere Plattenjahr-Pfade beim Hauptmenü', () => {
    expect(parseRoute('#/plattenjahr')).toEqual({ name: 'menu' });
  });
});

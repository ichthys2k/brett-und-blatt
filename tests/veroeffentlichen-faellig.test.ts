// Veröffentlichungstermine (scripts/veroeffentlichen-faellig.mjs): fällig ist, was seit dem letzten Termin liegen geblieben ist,
// auch wenn GitHub den prüfenden Lauf erst Stunden später startet.
import { describe, expect, it } from 'vitest';
// @ts-expect-error – reines JavaScript-Skript ohne Typen
import * as script from '../scripts/veroeffentlichen-faellig.mjs';

interface Lauf {
  sha: string;
  zeit: string;
  status: string;
  conclusion: string | null;
}
const { entscheide, letzterTermin } = script as {
  entscheide(lage: { jetzt: Date; mainSha: string; terminSha?: string | null; letzte: { sha: string; zeit: string } | null; laeufe: Lauf[]; pauseBis?: string | null }): { faellig: boolean };
  letzterTermin(jetzt: Date): Date;
};

const termin = (jetzt: string) => letzterTermin(new Date(jetzt)).toISOString();
const lauf = (conclusion: string | null, zeit: string, sha = 'neu'): Lauf => ({ sha, zeit, status: conclusion ? 'completed' : 'in_progress', conclusion });
const faellig = (jetzt: string, letzte: string | null, laeufe: Lauf[] = [], mainSha = 'neu') =>
  entscheide({ jetzt: new Date(jetzt), mainSha, letzte: letzte ? { sha: 'alt', zeit: letzte } : null, laeufe }).faellig;

describe('Veröffentlichungstermine', () => {
  it('2, 8 und 16 Uhr deutscher Zeit, im Winter und im Sommer', () => {
    expect(termin('2026-12-24T12:00:00Z')).toBe('2026-12-24T07:00:00.000Z');
    expect(termin('2026-12-24T15:00:00Z')).toBe('2026-12-24T15:00:00.000Z');
    expect(termin('2026-12-24T00:30:00Z')).toBe('2026-12-23T15:00:00.000Z');
    expect(termin('2026-07-01T06:30:00Z')).toBe('2026-07-01T06:00:00.000Z');
  });

  it('Zeitumstellung: die ausgefallene Stunde zählt beim Sprung, die doppelte nur einmal', () => {
    expect(termin('2027-03-28T02:00:00Z')).toBe('2027-03-28T01:00:00.000Z');
    expect(termin('2026-10-25T03:00:00Z')).toBe('2026-10-25T00:00:00.000Z');
  });

  it('auch Stunden nach dem Termin noch fällig', () => {
    expect(faellig('2026-12-24T11:53:00Z', '2026-12-24T01:10:00Z')).toBe(true);
    expect(faellig('2026-12-24T11:53:00Z', null)).toBe(true);
  });

  it('nicht ohne verstrichenen Termin oder ohne neuen Stand', () => {
    expect(faellig('2026-12-24T11:53:00Z', '2026-12-24T07:20:00Z')).toBe(false);
    expect(faellig('2026-12-24T11:53:00Z', '2026-12-24T01:10:00Z', [], 'alt')).toBe(false);
  });

  it('was erst nach dem Termin nach main kam, wartet auf den nächsten Termin', () => {
    const lage = { jetzt: new Date('2026-12-24T09:07:00Z'), mainSha: 'neu', letzte: { sha: 'alt', zeit: '2026-12-24T01:10:00Z' }, laeufe: [] };
    expect(entscheide({ ...lage, terminSha: 'alt' }).faellig).toBe(false);
    expect(entscheide({ ...lage, terminSha: 'neu' }).faellig).toBe(true);
    expect(entscheide({ ...lage, terminSha: 'dazwischen' }).faellig).toBe(true);
  });

  it('wartet auf eine laufende Veröffentlichung und gibt nach drei Fehlschlägen bis zum nächsten Termin auf', () => {
    const stand = '2026-12-24T01:10:00Z';
    const jetzt = '2026-12-24T11:53:00Z';
    expect(faellig(jetzt, stand, [lauf(null, '2026-12-24T11:30:00Z')])).toBe(false);
    const rot = ['07:10', '07:50', '08:30'].map((t) => lauf('failure', `2026-12-24T${t}:00Z`));
    expect(faellig(jetzt, stand, rot.slice(1))).toBe(true);
    expect(faellig(jetzt, stand, rot)).toBe(false);
    expect(faellig('2026-12-24T15:07:00Z', stand, rot)).toBe(true);
    expect(faellig(jetzt, stand, rot, 'neuer')).toBe(true);
  });

  it('ruht bis zum Ende einer Pause', () => {
    const lage = { jetzt: new Date('2026-12-26T15:07:00Z'), mainSha: 'neu', letzte: { sha: 'alt', zeit: '2026-12-25T13:00:00Z' }, laeufe: [] };
    expect(entscheide(lage).faellig).toBe(true);
    expect(entscheide({ ...lage, pauseBis: '2026-12-27T02:00:00+01:00' }).faellig).toBe(false);
    expect(entscheide({ ...lage, jetzt: new Date('2026-12-27T01:07:00Z'), pauseBis: '2026-12-27T02:00:00+01:00' }).faellig).toBe(true);
    expect(entscheide({ ...lage, pauseBis: '' }).faellig).toBe(true);
  });
});

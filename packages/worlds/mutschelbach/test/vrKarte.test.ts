import { smallestTarget, tafelLayout, tafelTargets } from '@brett-und-blatt/hud/light';
import { SHARED_MINES } from '../src/abbauberge';
import { describe, expect, it } from 'vitest';
import type { KartenKacheln } from '../src/karte/kacheln';
import { kartenEintraege } from '../src/karte/namen';
import { STEMPEL_LAENDER } from '../src/stempel';
import { karteTafel, kartenPunkte, stempelTafel, vrSichtNach, vrStartSicht, zieleTafel, ZIELE_JE_SEITE } from '../src/vrKarte';
import { wegZiele } from '../src/wegweiser';
import { holeSpielWelt } from '../src/welt';

const welt = holeSpielWelt();
const lage = { eigen: [0, 0] as const, yaw: 0, andere: [], party: [], marke: null };
const ids = (model: Parameters<typeof tafelLayout>[0]) => tafelTargets(tafelLayout(model)).map((c) => c.id);

describe('Karte, Stempelbuch und Ziele in der Brille', () => {
  it('bietet auf der Karte Zoomen, Verschieben und die Zeichen als Ziele an', () => {
    const sicht = vrStartSicht(lage.eigen);
    const tafel = karteTafel({} as KartenKacheln, kartenEintraege(welt), sicht, lage, 0);
    const alle = ids(tafel);
    expect(alle).toEqual(expect.arrayContaining(['k:nah', 'k:weit', 'k:ich', 'k:ganz', 'k:n', 'k:s', 'k:w', 'k:o', 'ziele', 'buch', 'zu']));
    expect(alle).not.toContain('marke-weg');
    expect(alle.some((id) => id.startsWith('ziel:'))).toBe(true);
    expect(smallestTarget(tafelLayout(tafel))).toBeGreaterThanOrEqual(0.052);
  });

  it('zeigt Unerkundetes nicht als Ziel, nur Greifenhorste und die vier Berge', () => {
    const erkundet = { version: 1, kennt: () => false } as unknown as NonNullable<Parameters<typeof kartenPunkte>[2]['erkundet']>;
    const punkte = kartenPunkte(kartenEintraege(welt), { x: 0, z: 0, mpp: 13 }, { ...lage, erkundet });
    const berge = new Set(SHARED_MINES.map((m) => `ziel:${m.id}`));
    expect(punkte.length).toBeGreaterThan(0);
    expect(punkte.filter((p) => !p.id.startsWith('ziel:greif-') && !berge.has(p.id))).toEqual([]);
  });

  it('zoomt, verschiebt und springt zur eigenen Figur zurück', () => {
    const s = vrStartSicht([10, 20]);
    expect(vrSichtNach('k:nah', s, [10, 20]).mpp).toBeLessThan(s.mpp);
    expect(vrSichtNach('k:o', s, [10, 20]).x).toBeGreaterThan(s.x);
    expect(vrSichtNach('k:ich', vrSichtNach('k:ganz', s, [10, 20]), [10, 20])).toEqual(s);
  });

  it('erreicht seitenweise jedes Ziel der Wegweiser', () => {
    const ziele = wegZiele(welt);
    const seiten = Math.ceil(ziele.length / ZIELE_JE_SEITE);
    const gefunden = Array.from({ length: seiten }, (_, i) => ids(zieleTafel(ziele, i, undefined)).filter((id) => id.startsWith('z:'))).flat();
    expect(new Set(gefunden).size).toBe(ziele.length);
    expect(smallestTarget(tafelLayout(zieleTafel(ziele, 0, undefined)))).toBeGreaterThanOrEqual(0.052);
  });

  it('zeigt im Stempelbuch neun Länder und den Weg nur zu offenen', () => {
    const offen = stempelTafel(new Set(), STEMPEL_LAENDER[0]!.id, new Map(), () => true);
    expect(ids(offen).filter((id) => id.startsWith('stempel:'))).toHaveLength(STEMPEL_LAENDER.length);
    expect(ids(offen)).toContain('stempel-weg');
    expect(ids(stempelTafel(new Set([STEMPEL_LAENDER[0]!.id]), STEMPEL_LAENDER[0]!.id, new Map(), () => true))).not.toContain('stempel-weg');
    expect(smallestTarget(tafelLayout(offen))).toBeGreaterThanOrEqual(0.052);
  });
});

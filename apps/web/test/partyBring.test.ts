import { describe, expect, it } from 'vitest';
import { mayBringParty } from '../src/lib/partyBring';
import { hasOwnRoute, partyHref, partyZiel } from '../src/lib/partyFollow';
import { STADT_PORTALE } from '../src/lib/mutschelbachPortale';
import { parseRoute } from '../src/lib/router';

const lobby = (isPublic: boolean) => ({ lobby: { isPublic } as Parameters<typeof mayBringParty>[0]['lobby'] });

describe('Party geht mit in 3D-Räume', () => {
  it('führt jede Kennung zur passenden Adresse', () => {
    expect(parseRoute(partyHref('minigolf', 'ABCD'))).toEqual({ name: 'minigolf', code: 'ABCD' });
    expect(parseRoute(partyHref('rumpelpfad', 'ABCD'))).toMatchObject({ name: 'obstacleRace', code: 'ABCD' });
    expect(parseRoute(partyHref('farbenland', 'ABCD'))).toMatchObject({ name: 'world', worldId: 'farbenland', code: 'ABCD' });
    expect(parseRoute(partyHref('schneeball', 'ABCD'))).toEqual({ name: 'world', worldId: 'schneegestoeber', code: 'ABCD', mode: 'arena' });
    expect(parseRoute(partyHref(undefined, 'ABCD'))).toMatchObject({ name: 'room', code: 'ABCD' });
    expect(partyZiel('minigolf')).toBe('zum Minigolf');
    expect(partyZiel('dorf')).toBe('in eine Welt');
    expect(partyZiel(undefined)).toBe('an einen Tisch');
  });

  it('kennt die eigenen Adressen der Stadt-Portale', () => {
    expect(STADT_PORTALE.filter((p) => hasOwnRoute(p.id)).map((p) => p.id)).toEqual(['schneeball', 'minigolf', 'rumpelpfad']);
    expect(hasOwnRoute('toString')).toBe(false);
  });

  it('nimmt die Party nur in private Räume ohne Klasse mit', () => {
    expect(mayBringParty(lobby(false))).toBe(true);
    expect(mayBringParty(lobby(true))).toBe(false);
    expect(mayBringParty({ ...lobby(false), klassendorf: {} })).toBe(false);
    expect(mayBringParty({ ...lobby(false), klassenstadt: {} })).toBe(false);
    expect(mayBringParty({ ...lobby(false), dorf: true })).toBe(false);
    expect(mayBringParty({ ...lobby(false), tavern: true })).toBe(false);
  });
});

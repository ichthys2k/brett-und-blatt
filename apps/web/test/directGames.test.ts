import { factoryAddress } from '../src/console/fabrikGelaende/FactoryEntry';
import { FZ_MAX_PLAYERS } from '@brett-und-blatt/world-figurenzauber';
import { describe, expect, it } from 'vitest';
import { DIRECT_GAMES } from '../src/lib/directGames';
import { threeDGames, threeDMain } from '../src/lib/dreiD';
import { paths, parseRoute } from '../src/lib/router';
import { filterWorlds } from '../src/lib/worlds';

describe('Eigenständige 3D-Spiele in der Bibliothek', () => {
  it('Figurenzauber steht unter den 3D-Spielen, nicht bei den Experimenten', () => {
    const kachel = threeDMain(threeDGames()).find((g) => g.id === 'figurenzauber');
    expect(kachel?.href).toBe(paths.figurenzauber);
  });

  it('das Echazwerk steht dort auch und führt in die erste Spielstufe', () => {
    const kachel = threeDMain(threeDGames()).find((g) => g.id === 'echazwerk');
    expect(kachel?.href).toBe(paths.echazwerkStufe);
    expect(kachel?.online).toBe(false);
  });

  it('die gemeinsame Stadt führt in die öffentliche', () => {
    const kachel = threeDMain(threeDGames()).find((g) => g.id === 'gemeinsame-stadt');
    expect(parseRoute(kachel!.href)).toMatchObject({ name: 'world', worldId: 'mutschelbach', stadtwelt: 'offen' });
  });

  it('„Meine Fabrik“ führt ohne Testlink in die eigene Fabrik, allein', () => {
    const kachel = threeDMain(threeDGames()).find((g) => g.id === 'meine-fabrik');
    expect(kachel?.href).toBe(paths.factory);
    expect(kachel?.online).toBe(false);
    expect(parseRoute(paths.factory)).toEqual({ name: 'world', worldId: 'mutschelbach', aufbau: true, auftrag: true, bahn: true });
    // Frühere Adressen führen ins selbe Spiel, Testangaben bleiben.
    for (const old of ['#/welt/mutschelbach?fabrik=1&bahn=1', '#/welt/mutschelbach?fabrik=wahl']) {
      expect(parseRoute(old)).toMatchObject({ oldFactory: true });
      expect(factoryAddress(old)).toBe(paths.factory);
    }
    expect(factoryAddress('#/welt/mutschelbach?fabrik=1&grossprojekt=1')).toBe(`${paths.factory}&grossprojekt=1`);
    expect(parseRoute(paths.world('mutschelbach'))).not.toHaveProperty('oldFactory');
  });

  it('die Höchstzahl auf der Kachel ist die des Spiels', () => {
    expect(DIRECT_GAMES[0]!.players.max).toBe(FZ_MAX_PLAYERS);
  });

  it('Suche und Spielerzahl finden es', () => {
    const ids = (players: number | null, query: string) => filterWorlds(DIRECT_GAMES, players, query).map((g) => g.id);
    expect(ids(null, 'figuren')).toEqual(['figurenzauber']);
    expect(ids(null, 'Laterne')).toEqual(['figurenzauber']);
    expect(ids(1, '')).toEqual(['figurenzauber', 'echazwerk', 'gemeinsame-stadt', 'meine-fabrik']);
    expect(ids(33, '')).toEqual(['gemeinsame-stadt']);
    expect(ids(65, '')).toEqual([]);
    expect(ids(null, 'schach')).toEqual([]);
  });

  it('die Vorschau fürs Kachelbild ist eine eigene Adresse ohne Tischcode', () => {
    expect(parseRoute('#/figurenzauber?vorschau=1')).toEqual({ name: 'figurenzauber', preview: true });
    expect(parseRoute('#/figurenzauber')).toEqual({ name: 'figurenzauber' });
  });
});

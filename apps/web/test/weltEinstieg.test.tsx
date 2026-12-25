import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleGolf } from '../src/console/minigolf/ConsoleGolf';
import type { ConsoleWorldProps } from '../src/console/welten/ConsoleWorld';
import { ankunftNehmen } from '../src/lib/mutschelbachPortale';
import { paths, parseRoute } from '../src/lib/router';
import { MINIGOLF_EINSTIEG, einstiegAusLink, istEigeneAdresse, parseWorldRoomInput, weltRaumAdresse } from '../src/lib/weltEinstieg';
import { LOBBY_WORLD_ID } from '../src/lib/worlds';

// Minigolf zu mehreren (#2112): Raum, Link und Beitritt bleiben unter `#/minigolf/<Code>`, alle kommen am ersten Abschlag an.
const gezeigt = vi.hoisted(() => ({ props: [] as ConsoleWorldProps[] }));
vi.mock('../src/console/welten/ConsoleWorld', () => ({
  ConsoleWorld: (props: ConsoleWorldProps) => {
    gezeigt.props.push(props);
    return null;
  },
}));

const CODE = '🦊🍎🚀🎈';

afterEach(() => {
  gezeigt.props = [];
  vi.unstubAllGlobals();
});

describe('Raum im Minigolf-Park', () => {
  it('führt Gastgeber und eingeladene Freunde zur selben Adresse am Park', () => {
    const href = weltRaumAdresse(LOBBY_WORLD_ID, CODE, MINIGOLF_EINSTIEG, { fallback: true });
    expect(href).toBe(paths.minigolfRoom(CODE));
    expect(parseRoute(href)).toEqual({ name: 'minigolf', code: CODE });
    // Die Stadt und andere Welten bleiben, wie sie waren.
    expect(weltRaumAdresse(LOBBY_WORLD_ID, CODE)).toBe(paths.worldRoom(LOBBY_WORLD_ID, CODE));
    expect(weltRaumAdresse('farbenland', CODE, undefined, { mode: 'x' })).toBe(paths.worldRoom('farbenland', CODE, { mode: 'x' }));
  });

  it('erkennt einen eingefügten Minigolf-Link auch in der Stadt, ein Stadt-Link führt in die Stadt', () => {
    const link = `https://spiele.lipponer.de/${paths.minigolfRoom(CODE)}`;
    expect(parseWorldRoomInput(link)).toBe(CODE);
    expect(einstiegAusLink(link)).toBe(MINIGOLF_EINSTIEG);
    expect(einstiegAusLink(paths.worldRoom(LOBBY_WORLD_ID, CODE), MINIGOLF_EINSTIEG)).toBeUndefined();
    expect(einstiegAusLink(CODE, MINIGOLF_EINSTIEG)).toBe(MINIGOLF_EINSTIEG);
    expect(einstiegAusLink(CODE)).toBeUndefined();
  });

  it('geht mit „Zurück“ nicht im Kreis', () => {
    expect(istEigeneAdresse(paths.minigolfRoom(CODE), LOBBY_WORLD_ID, MINIGOLF_EINSTIEG)).toBe(true);
    expect(istEigeneAdresse(paths.world(LOBBY_WORLD_ID), LOBBY_WORLD_ID)).toBe(true);
    expect(istEigeneAdresse(paths.minigolf, LOBBY_WORLD_ID)).toBe(false);
    expect(istEigeneAdresse(paths.menu, LOBBY_WORLD_ID, MINIGOLF_EINSTIEG)).toBe(false);
  });

  it('merkt die Ankunft am ersten Abschlag für jede Adresse neu, auch beim Öffnen eines Raums', () => {
    const merk = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => merk.get(k) ?? null, setItem: (k: string, v: string) => merk.set(k, v), removeItem: (k: string) => merk.delete(k) });
    for (const code of [undefined, CODE]) {
      renderToStaticMarkup(<ConsoleGolf {...(code ? { code } : {})} />);
      expect(ankunftNehmen()).toBe('golf-1');
    }
    expect(gezeigt.props.map((p) => [p.worldId, p.code, p.einstieg?.id])).toEqual([[LOBBY_WORLD_ID, undefined, 'minigolf'], [LOBBY_WORLD_ID, CODE, 'minigolf']]);
    // Eigener Schlüssel je Raum: React baut den Teil neu auf, der den Merkzettel schreibt.
    expect(ConsoleGolf({}).key).not.toBe(ConsoleGolf({ code: CODE }).key);
  });
});

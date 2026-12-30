import type { OpenRoomListing } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { VR_APP_URL, threeDExperiments, threeDGames, threeDMain } from '../src/lib/dreiD';
import { NEBEN_SPIELE, STADT_PORTALE, ankunftMerken, ankunftNehmen, nebenSpiel, stadtPortal, stadtPortale, stadtPortalText } from '../src/lib/mutschelbachPortale';
import { STADT_ORTE, stadtOrtAuskunft } from '../src/lib/stadtOrte';
import { parseRoute } from '../src/lib/router';
import { featuredWorlds, isLobbyWorld, worldInfoById } from '../src/lib/worlds';

const KENNUNGEN = ['kloetzchenland', 'schneeball', 'minigolf', 'rumpelpfad', 'sammelfieber', 'gipfelhuepfer', 'farbenland', 'schneeball-arena', 'brezelbach-3d', 'dorf', 'spielwiese', 'bewegungslabor', 'vr-app', 'bibliothek', 'pairs', 'whisper-wood', 'color-and-shape', 'marketplace', 'treasure-ladder', 'color-sorter', 'grafschaft', 'black-peter', 'monastery-garden', 'mill', 'duck-rally', 'figurenzauber', 'figurenzauber-altstadt', 'figurenzauber-schule', 'knowledge-wheel', 'kniffel', 'chess', 'dominoes', 'turnip-patch', 'market-stalls', 'who-has', 'fruit-bell'];

function room(hub: string, filledSeats: number): OpenRoomListing {
  return { code: 'X', gameId: 'x', gameName: 'x', gameEmoji: 'x', hostName: 'a', hostAvatar: 'x', totalSeats: 8, filledSeats, createdAt: 1, updatedAt: 1, hub };
}

describe('Portale der Stadt Mutschelbach (Refs #2161)', () => {
  it('kennt alle fünfunddreißig festen Kennungen genau einmal', () => {
    expect(STADT_PORTALE.map((p) => p.id).sort()).toEqual([...KENNUNGEN].sort());
  });

  it('führt jedes Ziel auf eine bekannte Seite oder, nur bei der VR-App, nach außen', () => {
    for (const p of STADT_PORTALE) {
      if (p.extern) {
        expect(p.id).toBe('vr-app');
        expect(p.href).toBe(VR_APP_URL);
        continue;
      }
      expect(p.href.startsWith('#/')).toBe(true);
      expect(parseRoute(p.href).name, p.id).not.toBe('home');
      if (p.href.startsWith('#/welt/')) expect(worldInfoById(decodeURIComponent(p.href.slice('#/welt/'.length).split('?')[0]!)), p.id).toBeDefined();
    }
  });

  it('hält Spiele aus Nebenwelten getrennt: Prototyp mit Rückweg, kein Portal der Stadt', () => {
    for (const s of NEBEN_SPIELE) {
      expect(stadtPortal(s.id)).toBeUndefined();
      expect(nebenSpiel(s.id)).toBe(s);
      expect(s.href).toBe(`#/welt/${s.id}`);
      expect(worldInfoById(s.id)?.draft).toBe(true);
      expect(s.ankunft).toBe(`nebenspiel-${s.id}`);
      expect(featuredWorlds.some((w) => w.id === s.id)).toBe(false);
    }
  });

  it('gruppiert in Abenteuerviertel, Forschungslabor und Lernen', () => {
    const gruppe = (g: string) => STADT_PORTALE.filter((p) => p.gruppe === g).map((p) => p.id);
    expect(gruppe('abenteuer')).toEqual(['kloetzchenland', 'schneeball', 'minigolf', 'rumpelpfad', 'sammelfieber', 'gipfelhuepfer', 'farbenland', 'schneeball-arena']);
    expect(gruppe('labor')).toEqual(['brezelbach-3d', 'dorf', 'spielwiese', 'bewegungslabor', 'vr-app']);
    expect(gruppe('lernen')).toEqual(['bibliothek']);
  });

  it('schreibt Schildtexte: Experiment, VR-App und Leute in offenen Runden', () => {
    expect(stadtPortalText(stadtPortal('dorf')!, null)).toContain('Experiment: unfertig, kann wackeln.');
    expect(stadtPortalText(stadtPortal('vr-app')!, null)).toContain('Öffnet die VR-App. Du brauchst eine VR-Brille.');
    expect(stadtPortalText(stadtPortal('rumpelpfad')!, [room('rumpelpfad', 3), room('rumpelpfad', 1)])).toContain('4 Personen an offenen Tischen');
    expect(stadtPortalText(stadtPortal('gipfelhuepfer')!, [room('gipfelhuepfer', 1)])).toContain('eine Person');
    expect(stadtPortalText(stadtPortal('minigolf')!, [room('minigolf', 5)])).not.toContain('Personen');
    expect(stadtPortale(null)).toHaveLength(36);
  });

  it('merkt die Ankunft einmal und löscht sie beim Lesen', () => {
    const store = new Map<string, string>();
    (globalThis as { sessionStorage?: unknown }).sessionStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    ankunftMerken('portal-minigolf');
    expect(ankunftNehmen()).toBe('portal-minigolf');
    expect(ankunftNehmen()).toBeNull();
  });
});

describe('Orte der Stadt', () => {
  it('antwortet für alle fünf Orte mit Knöpfen und kennt keine weiteren', () => {
    for (const id of STADT_ORTE) expect(stadtOrtAuskunft(id, [])?.actions.length, id).toBeGreaterThan(0);
    expect(stadtOrtAuskunft('rathaus', [])!.actions.map((a) => a.id)).toEqual(['party', 'runden', 'turniere', 'questbuch']);
    expect(stadtOrtAuskunft('turniertafel', [])!.actions.map((a) => a.id)).toEqual(['turniere']);
    expect(stadtOrtAuskunft('unbekannt', [])).toBeNull();
  });
});

describe('Experimente und Stadt in den Listen', () => {
  it('führt Mutschelbach zuerst und lässt Experimente aus den Regalen', () => {
    expect(featuredWorlds[0]!.id).toBe('mutschelbach');
    const ids = featuredWorlds.map((w) => w.id);
    expect(ids).not.toContain('dorf');
    expect(ids).not.toContain('brezelbach-3d');
    expect(worldInfoById('dorf')!.experiment).toBe(true);
    expect(worldInfoById('brezelbach-3d')!.experiment).toBe(true);
    expect(isLobbyWorld('mutschelbach') && isLobbyWorld('dorf')).toBe(true);
  });

  it('ordnet #/3d: Stadt zuerst, Experimente am Ende, VR-App als externer Link', () => {
    const alle = threeDGames();
    expect(alle[0]!.id).toBe('mutschelbach');
    const hauptIds = threeDMain(alle).map((g) => g.id);
    for (const id of ['dorf', 'brezelbach-3d', 'bewegungslabor', 'spielwiese']) expect(hauptIds).not.toContain(id);
    const labor = threeDExperiments(alle);
    expect(labor.map((g) => g.id)).toEqual(expect.arrayContaining(['brezelbach-3d', 'dorf', 'spielwiese', 'bewegungslabor', 'vr-app']));
    expect(labor.at(-1)).toMatchObject({ id: 'vr-app', external: true, href: VR_APP_URL });
    for (const g of labor) expect(g.experiment).toBe(true);
  });
});

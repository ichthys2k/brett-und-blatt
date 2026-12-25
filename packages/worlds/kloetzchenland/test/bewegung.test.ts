import {
  BLOCK_BAND_NORD,
  BLOCK_BAND_OST,
  BLOCK_BAND_SUED,
  BLOCK_BAND_WEST,
  BLOCK_EIS,
  BLOCK_LEITER,
  BLOCK_PILZ,
  PLACEABLE_VOXEL_BLOCKS,
} from '@brett-und-blatt/welt3d/light';
import { emptyWorldInput, type WorldInput } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { type Beutel, type KreislaufState, ITEM_BLOCK, createKreislaufState, craft, dropsOf, facingBlock, isMineable, itemKeyOfBlock } from '../src/kreislauf';
import { meta } from '../src/meta';
import { worldModule } from '../src/world';

describe('Bewegungs-Blöcke im Kreislauf (Welten M7)', () => {
  it('Förderband läuft in Blickrichtung (Kamera vorwärts = −sin, −cos)', () => {
    expect(facingBlock(BLOCK_BAND_OST, Math.PI / 2)).toBe(BLOCK_BAND_WEST); // Blick nach −X
    expect(facingBlock(BLOCK_BAND_OST, -Math.PI / 2)).toBe(BLOCK_BAND_OST);
    expect(facingBlock(BLOCK_BAND_OST, 0)).toBe(BLOCK_BAND_NORD); // Blick nach −Z
    expect(facingBlock(BLOCK_BAND_OST, Math.PI)).toBe(BLOCK_BAND_SUED);
    expect(facingBlock(BLOCK_EIS, 1)).toBe(BLOCK_EIS);
  });

  it('Rezepte, Funde und Blöcke passen zusammen', () => {
    const beutel: Beutel = { schnee: 3, laub: 2, erde: 1, planken: 4, pflaster: 2, zweig: 1 };
    let s: KreislaufState = { ...createKreislaufState(), beutel };
    for (const id of ['eis', 'pilz', 'band', 'leiter']) {
      const next = craft(s, id);
      expect(next, id).not.toBeNull();
      s = next!;
    }
    expect(s.beutel.eis).toBe(2);
    expect(s.beutel.pilz).toBe(1);
    expect(s.beutel.band).toBe(2);
    expect(s.beutel.leiter).toBe(2);
    for (const [item, block] of [['eis', BLOCK_EIS], ['pilz', BLOCK_PILZ], ['band', BLOCK_BAND_OST], ['leiter', BLOCK_LEITER]] as const) {
      expect(ITEM_BLOCK[item]).toBe(block);
      expect(isMineable(block)).toBe(true);
      expect(dropsOf(block, [1, 2, 3])[0]?.item).toBe(item);
    }
    expect(itemKeyOfBlock(BLOCK_PILZ)).toBe('pilz');
  });

  it('die neuen Blöcke hängen hinten an der Bauliste (alte Plätze verschieben sich nicht)', () => {
    const keys = PLACEABLE_VOXEL_BLOCKS.map((b) => b.key);
    expect(keys.indexOf('eis')).toBeLessThan(keys.indexOf('pilz'));
    expect(keys.slice(-27, -18)).toEqual(['pilz', 'band-ost', 'band-west', 'band-sued', 'band-nord', 'leiter', 'werkbank', 'leuchtstein', 'gluehpilz']);
    // Formblöcke (#1843) hängen dahinter an, dann die Kiste; der Kaktus (3.F, #1847), Kerzenblock und Schild (3.W2) als Letzte.
    expect(keys.slice(-5)).toEqual(['kaktus', 'kerze', 'schild', 'brennofen', 'backofen']);
    expect(keys.slice(-18, -5)).toEqual([
      'halbstufe-planken',
      'treppe-planken',
      'halbstufe-pflaster',
      'treppe-pflaster',
      'halbstufe-dunkelholz',
      'treppe-dunkelholz',
      'halbstufe-backstein',
      'treppe-backstein',
      'zaun-holz',
      'zauntor-holz',
      'tuer-holz',
      'falltuer-holz',
      'kiste',
    ]);
  });

  it('die Anleitung nennt Hecht, Wand, Kante, Leiter und den Spielplatz', () => {
    const text = meta.howToPlay.join(' ');
    for (const word of ['Hecht', 'Wand', 'Kante', 'Leiter', 'Spielplatz']) expect(text).toContain(word);
  });

  it('die Welt rechnet mit festen Teilschritten: Hecht trägt, Spieler stehen im Spiel auf dem Boden', () => {
    const state = worldModule.setup(1, {}, 'kloetzchenland');
    const inputs = (extra: Partial<WorldInput> = {}) => new Map([['p0', { ...emptyWorldInput(), ...extra }]]);
    let s = state;
    for (let i = 0; i < 90; i += 1) s = worldModule.step(s, inputs(), 1 / 30).state;
    expect(s.players[0]!.character.grounded).toBe(true);
    const x0 = s.players[0]!.character.pos;
    s = worldModule.step(s, inputs({ move: [0, -1], actionPressed: true }), 1 / 30).state;
    for (let i = 0; i < 10; i += 1) s = worldModule.step(s, inputs({ move: [0, -1] }), 1 / 30).state;
    const p = s.players[0]!.character.pos;
    expect(Math.hypot(p[0] - x0[0], p[2] - x0[2])).toBeGreaterThan(2);
    expect(s.players[0]!.character.motion?.dive).toBeDefined();
  });
});

import { STREAMING_VOXEL_WORLD_BOUNDS, VoxelWorldGrid, resolveWorldActionClip } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import {
  ANGEL_REICHWEITE,
  ANGEL_TEXTE,
  BEISS_MS,
  GESCHAFFT_MS,
  PERIODE_MS,
  STELLEN,
  WARTEN_MS,
  WURF_MS,
  angelAktion,
  angelAnsicht,
  angelKnopf,
  angelPhase,
  angelnEnabled,
  angelnStart,
  auswerfen,
  einholen,
  naechsteStelle,
  schwimmerTiefe,
  stelleAn,
  stelleLesen,
  wurfFortschritt,
} from '../src/angeln';
import { emoteById, emoteText, isEmoteId, EMOTES } from '../src/emotes';
import { SITZE, SITZ_REICHWEITE, TAFEL, TAFEL_REICHWEITE } from '../src/platz';
import { DEFAULT_KLOETZCHEN_SEED } from '../src/storage';

describe('Angelstellen (#1944)', () => {
  it('haben eindeutige Kennungen und den Schwimmer vor der Person im Wasser', () => {
    expect(new Set(STELLEN.map((s) => s.id)).size).toBe(STELLEN.length);
    for (const s of STELLEN) expect(Math.hypot(s.schwimmerX - s.x, s.schwimmerZ - s.z)).toBeCloseTo(2.2, 1);
  });

  it('liegen weit von Sitzen, Tafel und Startpunkt, damit sich Hinweise nicht überlagern', () => {
    for (const s of STELLEN) {
      for (const sitz of SITZE) expect(Math.hypot(s.x - sitz.x, s.z - sitz.z)).toBeGreaterThan(SITZ_REICHWEITE + 0.5);
      expect(Math.hypot(s.x - TAFEL.x, s.z - TAFEL.z)).toBeGreaterThan(TAFEL_REICHWEITE + 0.5);
      expect(Math.hypot(s.x - 8.5, s.z - 8.5)).toBeGreaterThan(ANGEL_REICHWEITE + 0.4);
    }
  });

  it('wählt die nächste freie Stelle in Reichweite', () => {
    const a = STELLEN[0]!;
    expect(naechsteStelle(a.x, a.z)?.id).toBe(a.id);
    expect(naechsteStelle(a.x, a.z, new Set([a.id]))?.id).not.toBe(a.id);
    expect(naechsteStelle(a.x + 20, a.z + 20)).toBeNull();
    expect(stelleAn(a.x + 0.1, a.z)?.id).toBe(a.id);
    expect(stelleAn(a.x + 0.6, a.z)).toBeNull();
  });

  it('stehen im Startgelände auf Land mit Wasser vor sich', () => {
    const grid = new VoxelWorldGrid(DEFAULT_KLOETZCHEN_SEED, STREAMING_VOXEL_WORLD_BOUNDS);
    for (const s of STELLEN) {
      const r = stelleLesen(grid, s);
      expect(r, s.id).not.toBeNull();
      expect(r, s.id).not.toBe('fehlt');
      if (r && r !== 'fehlt') expect(r.wasser).toBeLessThan(r.stand + 0.5);
    }
  });
});

describe('Zeittakt (#1944)', () => {
  it('ist fest: 8 Sekunden warten, dann beißt es 4 Sekunden, dann von vorn', () => {
    const l = auswerfen(angelnStart('x'), 1000);
    expect(angelPhase(l, 1000)).toBe('ausgeworfen');
    expect(angelPhase(l, 1000 + WARTEN_MS - 1)).toBe('ausgeworfen');
    expect(angelPhase(l, 1000 + WARTEN_MS)).toBe('beisst');
    expect(angelPhase(l, 1000 + PERIODE_MS - 1)).toBe('beisst');
    expect(angelPhase(l, 1000 + PERIODE_MS)).toBe('ausgeworfen');
    expect(angelPhase(l, 1000 + PERIODE_MS + WARTEN_MS)).toBe('beisst');
    expect(WARTEN_MS).toBe(8000);
    expect(BEISS_MS).toBeGreaterThanOrEqual(3000);
  });

  it('hat keinen Zufall: gleiche Zeit, gleiche Antwort, und die Quelle nutzt Math.random nicht', async () => {
    const l = auswerfen(angelnStart('x'), 0);
    for (let t = 0; t < 40000; t += 777) expect(angelPhase(l, t)).toBe(angelPhase({ ...l }, t));
    expect(schwimmerTiefe(5000)).toBe(schwimmerTiefe(5000));
    const { readFileSync } = await import('node:fs');
    expect(readFileSync(new URL('../src/angeln.ts', import.meta.url), 'utf8')).not.toMatch(/Math\.random|rng\(/);
  });

  it('Einholen beim Beißen ist ein Fang, zu früh nur eingeholt; danach „Geschafft“ und wieder bereit', () => {
    const l = auswerfen(angelnStart('x'), 0);
    const zuFrueh = einholen(l, 3000);
    expect(zuFrueh.fang).toBe(false);
    expect(angelPhase(zuFrueh.lauf, 3000)).toBe('bereit');
    const fang = einholen(l, WARTEN_MS + 500);
    expect(fang.fang).toBe(true);
    expect(angelPhase(fang.lauf, WARTEN_MS + 500)).toBe('eingeholt');
    expect(angelPhase(fang.lauf, WARTEN_MS + 500 + GESCHAFFT_MS)).toBe('bereit');
    expect(einholen(angelnStart('x'), 0).fang).toBe(false);
  });

  it('die Taste wirft aus (bereit, eingeholt) oder holt ein (ausgeworfen, beißt)', () => {
    expect(angelAktion('bereit')).toBe('auswerfen');
    expect(angelAktion('eingeholt')).toBe('auswerfen');
    expect(angelAktion('ausgeworfen')).toBe('einholen');
    expect(angelAktion('beisst')).toBe('einholen');
    expect(angelKnopf('beisst')).toBe('Einholen');
    expect(angelAnsicht('beisst').text).toBe('Es beißt!');
    expect(ANGEL_TEXTE.eingeholt).toBe('Geschafft.');
  });

  it('der Schwimmer zuckt beim Beißen tiefer als beim Warten; der Wurf dauert unter einer Sekunde', () => {
    expect(schwimmerTiefe(WARTEN_MS + 700)).not.toBe(schwimmerTiefe(2000));
    for (let t = WARTEN_MS; t < PERIODE_MS; t += 50) expect(schwimmerTiefe(t)).toBeGreaterThan(0);
    expect(wurfFortschritt(0)).toBe(0);
    expect(wurfFortschritt(WURF_MS)).toBe(1);
  });
});

describe('Netz, Emote und Schalter (#1944)', () => {
  it('Angeln und Fang laufen über feste Emotes mit vorhandener Aktion „werfen“, ohne Rad-Eintrag', () => {
    expect(isEmoteId('angeln')).toBe(true);
    expect(emoteById('angeln')?.action).toBe('werfen');
    expect(resolveWorldActionClip('werfen')).not.toBeNull();
    expect(emoteText('Anna', 'angeln')).toBe('Anna angelt');
    expect(EMOTES.some((e) => e.id === 'angeln')).toBe(false);
    expect(isEmoteId('jubeln')).toBe(true);
  });

  it('Rückschalter ?angeln=0', () => {
    expect(angelnEnabled('?angeln=0')).toBe(false);
    expect(angelnEnabled('?angeln=aus')).toBe(false);
    expect(angelnEnabled('')).toBe(true);
  });
});

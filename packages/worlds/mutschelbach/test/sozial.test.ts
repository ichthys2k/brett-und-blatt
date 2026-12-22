import { describe, expect, it } from 'vitest';
import { LOBBY_PHRASES } from '@brett-und-blatt/online';
import { BUBBLE_RADIUS } from '@brett-und-blatt/welt3d/sozial/schutzblase';
import { emoteEvent, fremdeDarstellung, isValidMutschelEvent, NAMEN_MAX, NAMEN_REICHWEITE, namenAuswahl, phraseEvent, readNamenPref } from '../src/sozial';

describe('Ereignisse', () => {
  it('nimmt feste Emotes und Sätze vom richtigen Absender', () => {
    expect(isValidMutschelEvent(emoteEvent('winken', 'a'), 'a')).toBe(true);
    expect(isValidMutschelEvent(phraseEvent(LOBBY_PHRASES.length - 1, 'a'), 'a')).toBe(true);
  });
  it('weist fremden Absender, Freitext und unbekannte Kennungen ab', () => {
    expect(isValidMutschelEvent(emoteEvent('winken', 'a'), 'b')).toBe(false);
    expect(isValidMutschelEvent(emoteEvent('Hallo Welt, ich bin der Boss', 'a'), 'a')).toBe(false);
    expect(isValidMutschelEvent(phraseEvent(LOBBY_PHRASES.length, 'a'), 'a')).toBe(false);
    expect(isValidMutschelEvent({ type: 'chat', id: 'x', by: 'a' }, 'a')).toBe(false);
    expect(isValidMutschelEvent({ type: 'phrase', id: 'Freitext', by: 'a' }, 'a')).toBe(false);
    expect(isValidMutschelEvent(null, 'a')).toBe(false);
  });
});

describe('Schutzblase und Ruhemodus', () => {
  const basis = { distance: 10, blase: true, ruhe: false, versteckt: false };
  it('zeigt Fremde in der Ferne voll', () => {
    expect(fremdeDarstellung(basis)).toEqual({ opacity: 1, sichtbar: true, emotes: true, saetze: true });
  });
  it('macht Fremde in der Blase durchsichtig und blendet ihre Emotes aus', () => {
    const d = fremdeDarstellung({ ...basis, distance: 1 });
    expect(d.opacity).toBeLessThan(0.2);
    expect(d.emotes).toBe(false);
    expect(d.saetze).toBe(true);
    expect(fremdeDarstellung({ ...basis, distance: BUBBLE_RADIUS + 0.1 }).emotes).toBe(true);
  });
  it('lässt ohne Blase alles zu', () => {
    expect(fremdeDarstellung({ ...basis, blase: false, distance: 0.5 })).toEqual({ opacity: 1, sichtbar: true, emotes: true, saetze: true });
  });
  it('nimmt im Ruhemodus Emotes und Sätze', () => {
    const d = fremdeDarstellung({ ...basis, ruhe: true });
    expect([d.emotes, d.saetze]).toEqual([false, false]);
  });
  it('lässt Ausgeblendete verschwinden', () => {
    expect(fremdeDarstellung({ ...basis, versteckt: true })).toEqual({ opacity: 0, sichtbar: false, emotes: false, saetze: false });
  });
});

describe('Namensschilder', () => {
  const at = (id: string, x: number) => ({ id, pos: [x, 0, 0] });

  it('zeigt nur Figuren in Reichweite, die nächsten zuerst', () => {
    expect(namenAuswahl([0, 0, 0], [at('fern', NAMEN_REICHWEITE + 1), at('weit', 20), at('nah', 2)])).toEqual(['nah', 'weit']);
  });

  it('begrenzt die Zahl der Schilder', () => {
    const viele = Array.from({ length: NAMEN_MAX + 5 }, (_, i) => at(`p${i}`, i * 0.5));
    expect(namenAuswahl([0, 0, 0], viele)).toHaveLength(NAMEN_MAX);
  });

  it('ist ohne gespeicherte Einstellung an', () => {
    expect(readNamenPref(null)).toBe(true);
    expect(readNamenPref({ getItem: () => '0' })).toBe(false);
  });
});

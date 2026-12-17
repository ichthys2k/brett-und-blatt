import { resolveWorldActionClip } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { EMOTES, EMOTE_COOLDOWN_MS, emoteReady, emoteText, isEmoteId } from '../src/emotes';
import { applyKloetzchenEvent, isValidKloetzchenEvent } from '../src/net';
import { createStarterKloetzchenDoc } from '../src/storage';

describe('Emotes (#1689)', () => {
  it('kennt nur eine feste Auswahl, ohne Freitext', () => {
    expect(isEmoteId('winken')).toBe(true);
    expect(isEmoteId('Hallo zusammen')).toBe(false);
    expect(isEmoteId(3)).toBe(false);
    for (const e of EMOTES) expect(resolveWorldActionClip(e.action)).not.toBeNull();
  });

  it('hat eine Abkühlzeit', () => {
    expect(emoteReady(null, 0)).toBe(true);
    expect(emoteReady(1000, 1000 + EMOTE_COOLDOWN_MS - 1)).toBe(false);
    expect(emoteReady(1000, 1000 + EMOTE_COOLDOWN_MS)).toBe(true);
  });

  it('baut den Hinweistext aus dem Namen aus dem Raum', () => {
    expect(emoteText('Anna', 'winken')).toBe('Anna winkt');
    expect(emoteText('Anna', 'frei')).toBeNull();
  });

  it('wird über WorldNet geprüft: Absender stimmt, Kennung fest, auch ohne Baurecht', () => {
    const ok = { type: 'emote', id: 'jubeln', by: 'b' };
    expect(isValidKloetzchenEvent(ok, 'b', 'a', false)).toBe(true);
    expect(isValidKloetzchenEvent(ok, 'c', 'a', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'emote', id: 'x'.repeat(100), by: 'b' }, 'b', 'a', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'emote', id: 'jubeln' }, 'b', 'a', true)).toBe(false);
  });

  it('ändert die Welt nicht', () => {
    const doc = createStarterKloetzchenDoc('s');
    expect(applyKloetzchenEvent(doc, { type: 'emote', id: 'winken', by: 'b' }, 'a')).toBe(doc);
  });
});

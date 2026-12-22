import { describe, expect, it } from 'vitest';
import { CHAT_TEXT_MAX, checkChatText, normalizeChatText } from '../src/chatFilter';

describe('Freitext-Prüfung der Klassenstadt', () => {
  it('lässt normale Sätze durch und bringt sie in Normalform', () => {
    expect(checkChatText('  Hallo   zusammen!  ')).toEqual({ ok: true, text: 'Hallo zusammen!' });
    expect(checkChatText('Treffen wir uns am Brunnen? 😀')).toMatchObject({ ok: true });
    expect(normalizeChatText('a\u0000b\n c')).toBe('a b c');
  });
  it('weist Leeres und zu Langes ab', () => {
    expect(checkChatText('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(checkChatText(5)).toEqual({ ok: false, reason: 'empty' });
    expect(checkChatText('a'.repeat(CHAT_TEXT_MAX + 1))).toEqual({ ok: false, reason: 'long' });
    expect(checkChatText('a'.repeat(CHAT_TEXT_MAX))).toMatchObject({ ok: true });
  });
  it('weist Links, E-Mail-Adressen und Telefonnummern ab', () => {
    expect(checkChatText('schau https://example.org')).toEqual({ ok: false, reason: 'link' });
    expect(checkChatText('geh auf www.spiel.de')).toEqual({ ok: false, reason: 'link' });
    expect(checkChatText('schreib mir an max@mail.de')).toEqual({ ok: false, reason: 'contact' });
    expect(checkChatText('ruf an 0171 234 56 78')).toEqual({ ok: false, reason: 'contact' });
    expect(checkChatText('Ich bin 12 Jahre und wir sind 3')).toMatchObject({ ok: true });
  });
  it('weist grobe Schimpfwörter auch mit Tricks ab', () => {
    expect(checkChatText('du Arschloch')).toEqual({ ok: false, reason: 'rude' });
    expect(checkChatText('Sch3iße'.replace('3', 'e'))).toEqual({ ok: false, reason: 'rude' });
    expect(checkChatText('SCHEIIISSE')).toEqual({ ok: false, reason: 'rude' });
  });
});

import { describe, expect, it } from 'vitest';
import { IMPORT_CAP, balance, createBrezelbach, hasImported, importAmount, importStart, mergeBrezelbach, parseEmojiClickerSave, sameBrezelbach, sanitizeBrezelbach, totalEarned } from '../src';

const encode = (data: unknown) => {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return btoa(String.fromCharCode(...bytes));
};

/** So sieht der Export des alten Clickers aus (gekürzt): u. a. ein Emoji im Text, daher UTF-8. */
const save = { emojis: 7.83e35, lifetimeEmojis: 3.7919429048563636e40, currentEmoji: '🐉', startTime: 1768482527721, creationDate: 1768482527721, version: 1, gameVersion: '3.5.1' };

describe('Übernahme aus dem Emoji Clicker (#847)', () => {
  it('liest den Export-Code (auch mit Anführungszeichen und Zeilenumbrüchen) und rechnet sublinear um', () => {
    const preview = parseEmojiClickerSave(`"${encode(save).replace(/(.{60})/g, '$1\n')}"`);
    if ('error' in preview) throw new Error(preview.error);
    expect(preview.id).toBe('ec:1768482527721');
    expect(preview.lifetime).toBeCloseTo(3.79e40, -38);
    expect(preview.amount).toBeGreaterThan(1e10);
    expect(preview.amount).toBeLessThan(2e10);
  });

  it('Umrechnung: wächst, bleibt gedeckelt, unter 1 nichts', () => {
    expect(importAmount(0)).toBe(0);
    expect(importAmount(0.5)).toBe(0);
    expect(importAmount(10_000)).toBe(10);
    expect(importAmount(1e12)).toBe(1000);
    expect(importAmount(1e60)).toBe(IMPORT_CAP);
    expect(importAmount(Infinity)).toBe(0);
    expect(importAmount(1e20)).toBeGreaterThan(importAmount(1e10));
  });

  it('weist Fremdes und Kaputtes freundlich ab, ohne zu werfen', () => {
    for (const bad of ['', '   ', 'hallo welt', '!!!', 'eyJh', encode([1, 2]), encode({ lifetimeEmojis: 'viel', creationDate: 1 }), encode({ lifetimeEmojis: 1e9 }), encode({ lifetimeEmojis: 0.2, creationDate: 5 }), 'A'.repeat(300_000)]) {
      expect('error' in parseEmojiClickerSave(bad), bad.slice(0, 20)).toBe(true);
    }
  });

  it('schreibt das Startguthaben einmal je Spielstand gut', () => {
    const preview = parseEmojiClickerSave(encode(save));
    if ('error' in preview) throw new Error(preview.error);
    const once = importStart(createBrezelbach(), 'a', preview.id, preview.amount);
    expect(balance(once)).toBe(preview.amount);
    expect(hasImported(once, preview.id)).toBe(true);
    // derselbe Stand noch einmal, auch von einem anderen Gerät: nichts
    expect(importStart(once, 'a', preview.id, preview.amount)).toBe(once);
    expect(importStart(once, 'b', preview.id, preview.amount)).toBe(once);
    // ein anderer Stand zählt
    expect(balance(importStart(once, 'a', 'ec:42', 500))).toBe(preview.amount + 500);
    expect(importStart(createBrezelbach(), 'a', 'ec:1', 0).devices).toEqual({});
  });

  it('gleicht sich verlustfrei ab und übersteht Speichern und Laden', () => {
    const a = importStart(createBrezelbach(), 'a', 'ec:1', 100);
    const b = importStart(createBrezelbach(), 'b', 'ec:2', 200);
    const merged = mergeBrezelbach(a, b);
    expect(totalEarned(merged)).toBe(300);
    expect(hasImported(merged, 'ec:1') && hasImported(merged, 'ec:2')).toBe(true);
    expect(sameBrezelbach(merged, mergeBrezelbach(b, a))).toBe(true);
    expect(sameBrezelbach(mergeBrezelbach(merged, a), merged)).toBe(true);
    expect(sameBrezelbach(sanitizeBrezelbach(JSON.parse(JSON.stringify(merged))), merged)).toBe(true);
    expect(hasImported(sanitizeBrezelbach({ ...a, devices: { a: { ...a.devices.a, imports: ['ec:1', 'x', 5] } } }), 'x')).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { scopeFor, scopeSelector } from '../theme-css';

describe('Helligkeit von Hand', () => {
  it('setzt die Bedingung an :root und vor alles andere', () => {
    expect(scopeSelector(':root', scopeFor.dark)).toBe(":root:where([data-theme='dark'])");
    expect(scopeSelector(":root[data-look='sticker'] .a", scopeFor.auto)).toBe(":root:where(:not([data-theme='light']))[data-look='sticker'] .a");
    expect(scopeSelector('.a .b', scopeFor.dark)).toBe(":where(:root[data-theme='dark']) .a .b");
  });
});

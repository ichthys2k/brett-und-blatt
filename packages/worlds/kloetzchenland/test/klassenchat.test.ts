import { CHAT_SYMBOLS } from '@brett-und-blatt/online';
import { ICONS, hasSprite } from '@brett-und-blatt/ui';
import { describe, expect, it } from 'vitest';
import { CHAT_SYMBOL_ICON, chatSymbolIcon } from '../src/chatSymbole';

/* Klassenchat (#1865): jedes feste Symbol hat ein gezeichnetes Symbol aus dem Icon-Modul, nie ein Unicode-Emoji. */
describe('Klassenchat: Symbole', () => {
  it('ordnet jedem Chat-Symbol ein vorhandenes Icon zu und nichts darüber hinaus', () => {
    expect(Object.keys(CHAT_SYMBOL_ICON).sort()).toEqual(CHAT_SYMBOLS.map((s) => s.id).sort());
    for (const s of CHAT_SYMBOLS) {
      const icon = chatSymbolIcon(s.id);
      expect(icon, s.id).not.toBeNull();
      expect(icon! in ICONS && hasSprite(icon!), s.id).toBe(true);
    }
  });

  it('kennt unbekannte Kennungen nicht', () => {
    expect(chatSymbolIcon(undefined)).toBeNull();
    expect(chatSymbolIcon('constructor')).toBeNull();
    expect(chatSymbolIcon('❤')).toBeNull();
  });
});

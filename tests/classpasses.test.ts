import { describe, expect, it } from 'vitest';
import {
  mergeChildPasses,
  parseNames,
  pickFreePlayerCode,
  randomPin,
  sameChildPasses,
  sanitizeChildPasses,
  type ChildPass,
} from '../apps/web/src/lib/classPassesCore';

const child = (over: Partial<ChildPass> = {}): ChildPass => ({
  classCode: 'K',
  name: 'Mia',
  avatar: '🦊',
  playerCode: '🐶🐱🦊🐻',
  syncCode: 'ABCDEFGH23456789',
  passKey: 'k'.repeat(43),
  token: 't'.repeat(32),
  pin: '123456',
  at: 1,
  ...over,
});

describe('Klassenausweise (#152)', () => {
  it('würfelt eine PIN aus sechs Ziffern', () => {
    expect(randomPin()).toMatch(/^\d{6}$/);
    let i = 0;
    expect(randomPin(() => i++ % 10)).toBe('012345');
  });

  it('liest Namen zeilenweise, ohne Leere und Doppelte', () => {
    expect(parseNames('Mia\n\n  Ben  \nmia\nLeo Karl\r\nZ')).toEqual([
      { name: 'Mia' },
      { name: 'Ben' },
      { name: 'Leo Karl' },
      { name: 'Z' },
    ]);
    expect(parseNames('x\n'.repeat(5), 3)).toEqual([{ name: 'x' }]);
  });

  it('liest Namensliste mit Tier-Emojis aus Zwischenablage (Mia 🦊 oder Mia;🦊)', () => {
    const input = [
      'Mia 🦊',
      'Ben;🐶',
      'Leo Karl\t🐼',
      'Noah 🚗', // kein Tier aus AVATARS -> Bild verwerfen
      'Anna;🚀', // kein Tier -> Bild verwerfen
      '🦁 Sophie', // Tier vorne
      'Felix', // ohne Bild
    ].join('\n');

    expect(parseNames(input)).toEqual([
      { name: 'Mia', avatar: '🦊' },
      { name: 'Ben', avatar: '🐶' },
      { name: 'Leo Karl', avatar: '🐼' },
      { name: 'Noah' },
      { name: 'Anna' },
      { name: 'Sophie', avatar: '🦁' },
      { name: 'Felix' },
    ]);
  });

  it('Dubletten-Prüfung beim Spielercode: zieht neuen Code, wenn schon ein Schloss existiert', async () => {
    const candidates = ['🐶🐱🦊🐻', '🍎🍌🍓🍕'];
    const revoked: string[] = [];
    let call = 0;

    const code = await pickFreePlayerCode(
      async () => candidates[call++] ?? 'DEFAULT',
      async (candidate) => candidate === '🐶🐱🦊🐻', // der erste hat schon ein Schloss
      async (candidate) => {
        revoked.push(candidate);
      },
    );

    expect(code).toBe('🍎🍌🍓🍕');
    expect(revoked).toEqual(['🐶🐱🦊🐻']);
  });

  it('Dubletten-Prüfung bricht nach maxAttempts ab, wenn kein freier Code gefunden wird', async () => {
    await expect(
      pickFreePlayerCode(
        async () => 'COLLISION',
        async () => true, // immer kollidierend
        async () => {},
        3,
      ),
    ).rejects.toThrow('Kein freier Spielercode gefunden');
  });

  it('prüft die Liste und wirft Unbrauchbares weg', () => {
    expect(sanitizeChildPasses(null)).toEqual([]);
    expect(sanitizeChildPasses([child(), { name: 'x' }, child({ pin: '12' })])).toEqual([child()]);
  });

  it('führt zusammen: je Spielercode gilt der jüngere Eintrag', () => {
    const merged = mergeChildPasses(
      [child({ pin: '111111', at: 1 })],
      [child({ pin: '222222', at: 5 }), child({ playerCode: '🍎🍌🍓🍕', name: 'Ben' })],
    );
    expect(merged).toHaveLength(2);
    expect(merged.find((c) => c.name === 'Mia')?.pin).toBe('222222');
    expect(sameChildPasses(merged, [...merged].reverse())).toBe(true);
  });
});

describe('Klassen-Login (#733)', () => {
  it('vergibt vier Emoji ohne Dopplung in der Klasse und erkennt sie wieder', async () => {
    const { isLoginEmoji, randomLoginEmoji } = await import('../apps/web/src/lib/classPassesCore');
    const emojis = ['🐶', '🐱'] as const;
    let n = 0;
    const seq = (values: number[]) => () => values[n++ % values.length]!;
    // Erst kommt 🐶🐶🐶🐶 (vergeben), dann 🐱🐱🐱🐱.
    n = 0;
    expect(randomLoginEmoji(emojis, new Set(['🐶🐶🐶🐶']), seq([0, 0, 0, 0, 1, 1, 1, 1]))).toBe('🐱🐱🐱🐱');
    expect(isLoginEmoji('🐶🐱🐶🐱', emojis)).toBe(true);
    expect(isLoginEmoji('🐶🐱🐶', emojis)).toBe(false);
    expect(isLoginEmoji('🐶🐱🐶🍕', emojis)).toBe(false);
  });

  it('behält Anmeldekennung und Emoji beim Säubern, verwirft kaputte', async () => {
    const { sanitizeChildPasses, classLockName } = await import('../apps/web/src/lib/classPassesCore');
    const base = { classCode: 'K', name: 'Mia', avatar: '🦊', playerCode: 'P', syncCode: 'S', passKey: 'k', token: 't', pin: '123456', at: 1 };
    expect(sanitizeChildPasses([{ ...base, login: '0123456789abcdef', emoji: '🐶🐱🦊🐻' }])[0]).toMatchObject({ login: '0123456789abcdef', emoji: '🐶🐱🦊🐻' });
    expect(sanitizeChildPasses([{ ...base, login: 'kaputt', emoji: '🐶🐱🦊🐻' }])[0]).not.toHaveProperty('login');
    expect(classLockName('🐶🐱🦊🐻🐸🐧', '0123456789abcdef')).toBe('klasse:🐶🐱🦊🐻🐸🐧:0123456789abcdef');
  });
});

describe('Pseudonyme für Noten (#747)', () => {
  const kid = (over: Partial<ChildPass>): ChildPass => ({ classCode: 'K', name: 'Mia', avatar: '🦊', playerCode: 'P1', syncCode: 'SYNCCODE12345678', passKey: 'k', token: 't1', pin: '123456', login: '0123456789abcdef', emoji: '🐶🐱🦊🐻', at: 1, ...over });

  it('vergibt eindeutige Pseudonyme ohne Verwechsler, nur in der eigenen Klasse und nur einmal', async () => {
    const { assignAliases, ALIAS_PATTERN } = await import('../apps/web/src/lib/classPassesCore');
    const list = [kid({}), kid({ playerCode: 'P2', token: 't2', name: 'Ben' }), kid({ playerCode: 'P3', token: 't3', classCode: 'X' }), kid({ playerCode: 'P4', token: 't4', alias: 'K-ABCD' })];
    const changed = assignAliases(list, 'K', 5);
    expect(changed.map((c) => c.playerCode)).toEqual(['P1', 'P2']);
    for (const c of changed) {
      expect(c.alias).toMatch(ALIAS_PATTERN);
      expect(c.alias).not.toMatch(/[01ILO]/);
      expect(c.at).toBe(5);
    }
    expect(new Set([...changed.map((c) => c.alias), 'K-ABCD']).size).toBe(3);
  });

  it('das Pseudonym hat nichts mit Bildern, Rettungscode oder Kennung zu tun und überlebt das Zusammenführen', async () => {
    const { assignAliases, mergeChildPasses } = await import('../apps/web/src/lib/classPassesCore');
    const [withAlias] = assignAliases([kid({})], 'K', 5);
    const alias = withAlias!.alias!;
    for (const secret of ['SYNCCODE', '🐶', '0123', 't1', 'P1']) expect(alias).not.toContain(secret);
    // Ein jüngerer Stand ohne Pseudonym (z. B. neue Karte auf einem anderen Gerät) verliert es nicht.
    const merged = mergeChildPasses([withAlias!], [kid({ syncCode: 'NEUERCODE1234567', at: 9 })]);
    expect(merged[0]).toMatchObject({ syncCode: 'NEUERCODE1234567', alias });
  });

  it('erzeugt die zwei Dateien: Zuordnung mit Spitzname, Vorlage nur mit Pseudonymen', async () => {
    const { aliasFiles } = await import('../apps/web/src/lib/classPassesCore');
    const files = aliasFiles([kid({ alias: 'K-ZZZZ', name: 'Mia' }), kid({ playerCode: 'P2', alias: 'K-AAAA', name: 'Ben; der Große' }), kid({ playerCode: 'P3', classCode: 'X', alias: 'K-BBBB' })], 'K');
    expect(files.mapping).toBe('﻿Pseudonym;Spitzname\r\nK-AAAA;"Ben; der Große"\r\nK-ZZZZ;Mia\r\n');
    expect(files.aliases).toBe('﻿Pseudonym\r\nK-AAAA\r\nK-ZZZZ\r\n');
    expect(files.aliases).not.toContain('Mia');
  });
});

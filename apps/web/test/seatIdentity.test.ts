import { describe, expect, it } from 'vitest';
import map from '../src/lib/avatarMap.json';
import { avatarUrl } from '../src/lib/avatarArt';
import { botAvatar } from '../src/lib/botPortraits';
import {
  DEFAULT_AVATARS,
  defaultAvatar,
  seatIdentity,
  seatMember,
} from '../src/lib/seatIdentity';

describe('seatIdentity', () => {
  it('DEFAULT_AVATARS enthält mindestens 30 gut unterscheidbare Emojis aus avatarMap.json', () => {
    expect(DEFAULT_AVATARS.length).toBeGreaterThanOrEqual(30);
    // Keine Doppelgänger
    const set = new Set(DEFAULT_AVATARS);
    expect(set.size).toBe(DEFAULT_AVATARS.length);

    // Jedes Emoji muss in avatarMap.json existieren und ein Bild haben
    for (const emoji of DEFAULT_AVATARS) {
      const clean = emoji.replace(/\uFE0F/g, '');
      expect((map as Record<string, string>)[clean], `Emoji ${emoji} muss in avatarMap.json existieren`).toBeDefined();
      expect(avatarUrl(emoji), `avatarUrl(${emoji}) muss ein gemaltes Bild liefern`).toBeDefined();
    }
  });

  it('defaultAvatar liefert für jeden Index ein definiertes Emoji aus der Liste und wickelt zyklisch um', () => {
    expect(defaultAvatar(0)).toBe(DEFAULT_AVATARS[0]);
    expect(defaultAvatar(DEFAULT_AVATARS.length)).toBe(DEFAULT_AVATARS[0]);
    expect(defaultAvatar(-1)).toBe(DEFAULT_AVATARS[DEFAULT_AVATARS.length - 1]);
  });

  it('seatMember findet das Mitglied anhand von seat.memberId', () => {
    const members = [
      { id: 'm1', name: 'Alice', avatar: '🐱', connected: true },
      { id: 'm2', name: 'Bob', avatar: '🐶', crest: 'schild:rund;teilung:einfarbig;farben:rot-gold;tier:🐶;raum:1', connected: true },
    ];
    expect(seatMember({ kind: 'bot' }, members)).toBeNull();
    expect(seatMember({ kind: 'human', memberId: null }, members)).toBeNull();
    expect(seatMember({ kind: 'human', memberId: 'm1' }, members)).toEqual(members[0]);
    expect(seatMember({ kind: 'human', memberId: 'unknown' }, members)).toBeNull();
  });

  it('Bots erhalten das Bot-Porträt ihres Spiels ', () => {
    const id0 = seatIdentity({ index: 0, kind: 'bot', gameId: 'ludo' });
    expect(id0.avatar).toBe(botAvatar('ludo'));

    const id1 = seatIdentity({
      index: 1,
      kind: 'bot',
      gameId: 'chess',
      seatAvatar: '🐱',
      memberAvatar: '🐶',
      own: { avatar: '🦊' },
    });
    // Menschliche Avatarwerte werden für Bots ignoriert
    expect(id1.avatar).toBe(botAvatar('chess'));
  });

  it('Menschen ohne eigenen Avatar erhalten Standardwerte je Platz', () => {
    const id0 = seatIdentity({ index: 0, kind: 'human', gameId: 'ludo' });
    const id1 = seatIdentity({ index: 1, kind: 'human', gameId: 'ludo' });

    expect(id0.avatar).toBe(defaultAvatar(0));
    expect(id1.avatar).toBe(defaultAvatar(1));
    expect(id0.avatar).not.toBe(id1.avatar);
  });

  it('Ungültiger Avatar (ohne gemaltes Bild) fällt auf defaultAvatar zurück', () => {
    const id = seatIdentity({
      index: 2,
      kind: 'human',
      gameId: 'mau-mau',
      seatAvatar: '👾', // kein gemalter Tavernengast
    });
    expect(id.avatar).toBe(defaultAvatar(2));
  });

  it('Avatar-Rangfolge: seatAvatar vor memberAvatar vor own.avatar', () => {
    const id = seatIdentity({
      index: 0,
      kind: 'human',
      gameId: 'ludo',
      seatAvatar: '🐱',
      memberAvatar: '🐶',
      own: { avatar: '🦊' },
    });
    expect(id.avatar).toBe('🐱');

    const id2 = seatIdentity({
      index: 0,
      kind: 'human',
      gameId: 'ludo',
      seatAvatar: null,
      memberAvatar: '🐶',
      own: { avatar: '🦊' },
    });
    expect(id2.avatar).toBe('🐶');

    const id3 = seatIdentity({
      index: 0,
      kind: 'human',
      gameId: 'ludo',
      own: { avatar: '🦊' },
    });
    expect(id3.avatar).toBe('🦊');
  });
});

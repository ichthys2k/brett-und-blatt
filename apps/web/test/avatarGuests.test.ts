import { AVATARS } from '@brett-und-blatt/online';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import map from '../src/lib/avatarMap.json';
import { AVATAR_GUESTS, GUEST_SHELVES, guestsOnShelf } from '../src/lib/avatarGuests';

describe('Porträtgalerie (#801)', () => {
  it('jeder Gast hat einen eigenen Namen und einen eigenen Satz', () => {
    const names = AVATARS.map((avatar) => AVATAR_GUESTS[avatar].name);
    const tales = AVATARS.map((avatar) => AVATAR_GUESTS[avatar].tale);
    expect(names.filter((name, i) => names.indexOf(name) !== i), 'doppelte Namen').toEqual([]);
    expect(tales.filter((tale, i) => tales.indexOf(tale) !== i), 'doppelte Sätze').toEqual([]);
    for (const tale of tales) expect(tale).toMatch(/^[A-ZÄÖÜ].*\.$/);
  });

  it('jeder Gast steht in genau einem Regal, jedes Regal hat mindestens vier Gäste', () => {
    const onShelves = GUEST_SHELVES.flatMap((shelf) => guestsOnShelf(shelf.id));
    expect([...onShelves].sort()).toEqual([...AVATARS].sort());
    for (const shelf of GUEST_SHELVES) expect(guestsOnShelf(shelf.id).length, shelf.title).toBeGreaterThanOrEqual(4);
  });

  it('jeder Gast hat eine Großfassung für die Bühne', () => {
    const dir = resolve(__dirname, '../src/assets/avatare/gross');
    const files = new Set(readdirSync(dir));
    const missing = Object.values(map as Record<string, string>).filter((id) => !files.has(`avatar-${id}.webp`));
    expect(missing).toEqual([]);
  });
});

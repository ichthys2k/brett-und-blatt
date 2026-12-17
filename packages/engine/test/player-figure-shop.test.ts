import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FIGURE,
  FIGURE_PART_SLOTS,
  FIGURE_PATTERNS,
  FIGURE_START,
  SHOP_TIERS,
  clampFigure,
  figureNeeds,
  figureUnlock,
  parsePlayerFigure,
  randomFigure,
  shopItems,
  shopKey,
  shopTier,
} from '../src';

const none = { played: 0, wins: 0, stamps: 0, trophies: 0, categoriesComplete: 0 } as Parameters<typeof clampFigure>[1];

/** Alle Teile mit Platz und Form, ohne „keine“; Tier-Plätze fallen auf die des Kindes zusammen. */
const allParts = (): string[] => {
  const keys = new Set<string>();
  for (const slot of FIGURE_PART_SLOTS) for (const form of slot.forms) if (form !== 'keine' && form !== 'keins') keys.add(shopKey(slot.key, form));
  for (const pattern of FIGURE_PATTERNS) if (pattern !== 'keins') keys.add(shopKey('muster', pattern));
  return [...keys];
};

describe('Laden der Spielfigur', () => {
  it('jedes Teil ist Startteil, Ehrengabe oder hat genau eine Preisstufe', () => {
    const honors = new Set(figureNeeds().map((need) => need.id));
    const start = new Set(FIGURE_START);
    const shop = new Set(shopItems().map((item) => item.key));
    for (const key of allParts()) {
      const kinds = [start.has(key), honors.has(key), shop.has(key)].filter(Boolean).length;
      expect(kinds, key).toBe(1);
    }
    // Es steht nichts im Laden, was es gar nicht gibt, und nichts doppelt.
    const parts = new Set(allParts());
    for (const key of shop) expect(parts.has(key), key).toBe(true);
    expect(shopItems().length).toBe(shop.size);
    expect(shop.size).toBeGreaterThan(40);
  });

  it('Preisstufen: teuer und aufsteigend, Sterne folgen den Minuten', () => {
    expect(SHOP_TIERS.schlicht).toMatchObject({ minutes: 100, stars: 9 });
    expect(SHOP_TIERS.schoen).toMatchObject({ minutes: 300, stars: 27 });
    expect(SHOP_TIERS.selten).toMatchObject({ minutes: 1000, stars: 90 });
    expect(shopTier('thut', 'zauberhut')).toBe('selten');
    expect(shopTier('hut', 'muetze')).toBe('schlicht');
    expect(shopTier('hut', 'krone')).toBeUndefined();
  });

  it('ohne Besitz gesperrt, mit Besitz frei; Kind und Tier teilen einen Kauf', () => {
    const owned = new Set<string>();
    expect(figureUnlock('hut', 'muetze', none, owned)).toEqual({ ok: false, hint: '', tier: 'schlicht' });
    expect(figureUnlock('thut', 'muetze', none, owned).ok).toBe(false);
    owned.add('hut:muetze');
    expect(figureUnlock('hut', 'muetze', none, owned).ok).toBe(true);
    expect(figureUnlock('thut', 'muetze', none, owned).ok).toBe(true);
    // Ohne Besitzangabe gilt der Stand vor dem Laden.
    expect(figureUnlock('hut', 'muetze', none).ok).toBe(true);
    // Ehrengaben bleiben Ehrengaben, auch wenn jemand sie „besitzt“.
    expect(figureUnlock('hut', 'krone', none, new Set(['hut:krone'])).ok).toBe(false);
  });

  it('Startfigur: clampFigure wirft Ungekauftes aus Figur und Fellmuster', () => {
    const spec = parsePlayerFigure('haare:lang.2;hut:muetze.1;oben:pulli.3;thals:fliege.2;muster:punkte;schuhe:stiefel.4')!;
    const bare = clampFigure(spec, none, new Set());
    expect(bare.hair.form).toBe('kurz');
    expect(bare.hat.form).toBe('keine');
    expect(bare.top.form).toBe('tshirt');
    expect(bare.shoes.form).toBe('turnschuh');
    expect(bare.pet.neck.form).toBe('keine');
    expect(bare.pet.pattern).toBe('keins');
    const some = clampFigure(spec, none, new Set(['hut:muetze', 'muster:punkte']));
    expect(some.hat.form).toBe('muetze');
    expect(some.pet.pattern).toBe('punkte');
    expect(clampFigure(DEFAULT_FIGURE, none, new Set())).toEqual(DEFAULT_FIGURE);
  });

  it('Zufall würfelt nur Besessenes', () => {
    let seed = 7;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const owned = new Set(['hut:muetze']);
    for (let i = 0; i < 40; i++) {
      const spec = randomFigure(rng, none, DEFAULT_FIGURE, owned);
      expect(clampFigure(spec, none, owned)).toEqual(spec);
    }
  });
});

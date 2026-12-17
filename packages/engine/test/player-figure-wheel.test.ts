import { describe, expect, it } from 'vitest';
import { FIGURE_CATALOG, reactionNeeds, reactionUnlock, type CrestProgress, FIGURE_REACTIONS, DEFAULT_WHEEL, WHEEL_SLOTS, figureClipFor, parseWheel, reactionClip, sanitizeWheel, serializeWheel, setWheelSlot } from '../src';

describe('Reaktionsrad der Spielfigur', () => {
  it('jede Startreaktion hat eine eindeutige Kennung, Beschriftung und einen bekannten Clip', () => {
    expect(FIGURE_REACTIONS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(FIGURE_REACTIONS.map((r) => r.id)).size).toBe(FIGURE_REACTIONS.length);
    for (const reaction of FIGURE_REACTIONS) {
      expect(reaction.label).not.toBe('');
      expect(FIGURE_CATALOG.some((entry) => entry.id === reaction.clip)).toBe(true);
      expect(figureClipFor(reaction.clip)).toBeDefined();
      expect(figureClipFor(reaction.clip, 'pet')).toBeDefined();
      expect(reactionClip(reaction.id)).toBe(reaction.clip);
    }
  });

  it('die Standardbelegung hat acht gültige Plätze', () => {
    expect(DEFAULT_WHEEL).toHaveLength(WHEEL_SLOTS);
    expect(sanitizeWheel(DEFAULT_WHEEL)).toEqual([...DEFAULT_WHEEL]);
  });

  it('verwirft Unbekanntes, füllt auf acht auf und schneidet ab', () => {
    expect(sanitizeWheel(null)).toEqual([...DEFAULT_WHEEL]);
    const fixed = sanitizeWheel(['xyz', 42, 'tanzen', 'jubeln']);
    expect(fixed).toHaveLength(WHEEL_SLOTS);
    expect(fixed.slice(0, 2)).toEqual(['tanzen', 'jubeln']);
    expect(fixed.every((id) => FIGURE_REACTIONS.some((r) => r.id === id))).toBe(true);
    expect(sanitizeWheel(FIGURE_REACTIONS.map((r) => r.id))).toHaveLength(WHEEL_SLOTS);
  });

  it('belegt einen Platz neu und ignoriert Ungültiges', () => {
    const wheel = setWheelSlot(DEFAULT_WHEEL, 2, 'herz');
    expect(wheel[2]).toBe('herz');
    expect(setWheelSlot(wheel, 99, 'ok')).toEqual(wheel);
    expect(setWheelSlot(wheel, 0, 'gibt-es-nicht')).toEqual(wheel);
  });

  it('speichert als JSON und liest Kaputtes als Standard', () => {
    const wheel = setWheelSlot(DEFAULT_WHEEL, 7, 'gute-nacht');
    expect(parseWheel(serializeWheel(wheel))).toEqual(wheel);
    expect(parseWheel('{kaputt')).toEqual([...DEFAULT_WHEEL]);
    expect(parseWheel(null)).toEqual([...DEFAULT_WHEEL]);
  });

  const none: CrestProgress = { stamps: 0, trophies: 0, wins: 0, played: 0, tournamentWins: 0, categoriesComplete: 0 };

  it('das Startpaket hat mindestens acht freie Reaktionen und füllt das Standardrad', () => {
    const free = FIGURE_REACTIONS.filter((r) => !reactionUnlock(r.id, none).locked);
    expect(free.length).toBeGreaterThanOrEqual(WHEEL_SLOTS);
    for (const id of DEFAULT_WHEEL) expect(reactionUnlock(id, none).locked).toBe(false);
  });

  it('jede Bedingung nutzt einen vorhandenen Zähler und eine bekannte Reaktion', () => {
    for (const need of reactionNeeds()) {
      expect(FIGURE_REACTIONS.some((r) => r.id === need.id)).toBe(true);
      expect(need.stat in none).toBe(true);
      expect(need.min).toBeGreaterThan(0);
    }
  });

  it('Wachsen der Zähler schaltet frei und nie wieder zu', () => {
    for (const need of reactionNeeds()) {
      let wasFree = false;
      for (let n = 0; n <= need.min + 2; n++) {
        const free = !reactionUnlock(need.id, { ...none, [need.stat]: n }).locked;
        if (wasFree) expect(free).toBe(true);
        wasFree = free;
      }
      expect(wasFree).toBe(true);
    }
    expect(reactionUnlock('lachen', { ...none, played: 2 })).toMatchObject({ locked: true, text: 'Noch 3 Partien' });
    expect(reactionUnlock('tanzen', { ...none, wins: 2 }).text).toBe('Noch 1 Sieg');
  });

  it('gespeicherte Räder mit gesperrten Reaktionen bleiben unverändert', () => {
    const wheel = ['tanzen', 'lachen', 'winken', 'jubeln', 'klatschen', 'daumen', 'staunen', 'herz'];
    expect(sanitizeWheel(wheel)).toEqual(wheel);
  });
});

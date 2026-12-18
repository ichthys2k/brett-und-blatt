import { describe, expect, it } from 'vitest';
import { EMOTES, emoteById, emotesAvailable, emoteDuration, EMOTES_BASIC, EMOTES_MORE } from '../src/emotes';
import { POINT_DISTANCE, POINT_MAX, POINT_SHOW_MS, PointMarks, pointTarget } from '../src/zeigen';

describe('Zeigegeste (#1870)', () => {
  it('liegt in Blickrichtung vor der Figur, auf der Oberkante des Bodens', () => {
    // Blickrichtung +z (yaw 0): Boden bei y = 4 (oberster fester Block), die Figur steht auf y = 5.
    const t = pointTarget([2, 5, 2], 0, (_x, y) => y <= 4);
    expect(t.x).toBeCloseTo(2);
    expect(t.z).toBeCloseTo(2 + POINT_DISTANCE);
    expect(t.y).toBe(5);
    const east = pointTarget([0, 5, 0], Math.PI / 2, () => false);
    expect(east.x).toBeCloseTo(POINT_DISTANCE);
    expect(east.y).toBe(5); // ohne Boden bleibt es auf Fußhöhe
  });

  it('Markierungen laufen ab, gelten je Person einmal und sind begrenzt', () => {
    const m = new PointMarks();
    m.add({ memberId: 'a', x: 1, y: 1, z: 1, at: 0 });
    m.add({ memberId: 'a', x: 2, y: 1, z: 2, at: 100 });
    expect(m.visible(200)).toHaveLength(1);
    expect(m.visible(200)[0]!.x).toBe(2);
    expect(m.visible(100 + POINT_SHOW_MS)).toHaveLength(0);
    m.add({ memberId: 'x', x: Number.NaN, y: 0, z: 0, at: 0 });
    expect(m.size).toBe(0);
    for (let i = 0; i < POINT_MAX + 4; i += 1) m.add({ memberId: `p${i}`, x: 0, y: 0, z: 0, at: 0 });
    expect(m.size).toBe(POINT_MAX);
  });
});

describe('Neue Emotes (#1870)', () => {
  it('hat Tanzen, Hinsetzen, Klatschen, Zeigen, Verbeugen und Streicheln, jeweils nur Kennungen mit Aktion', () => {
    for (const id of ['tanzen', 'sitzen', 'klatschen', 'zeigen', 'verbeugen', 'streicheln']) expect(emoteById(id)).not.toBeNull();
    expect(EMOTES_BASIC.length).toBeLessThanOrEqual(8);
    expect(EMOTES_MORE.length).toBeLessThanOrEqual(8);
    expect(EMOTES_BASIC.length + EMOTES_MORE.length).toBe(EMOTES.length);
    expect(emoteById('zeigen')?.marker).toBe(true);
    expect(emoteDuration(emoteById('tanzen')!)).toBeGreaterThan(emoteDuration(emoteById('winken')!));
  });

  it('Streicheln gibt es nur mit Passtier', () => {
    expect(emotesAvailable(false).some((e) => e.id === 'streicheln')).toBe(false);
    expect(emotesAvailable(true).some((e) => e.id === 'streicheln')).toBe(true);
  });

  it('jede Kennung passt in die Serverprüfung (kleine Buchstaben, bis 12 Zeichen)', () => {
    for (const e of EMOTES) expect(e.id).toMatch(/^[a-z]{1,12}$/);
  });
});

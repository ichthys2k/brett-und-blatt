import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AmbientSchedule, playLoop } from '../src/audio/ambience';
import { musicTracks, placeTracks, playlists } from '../src/audio/music';

const s = (seconds: number) => vi.advanceTimersByTime(seconds * 1000);

describe('Ambiente-Musik der Welt', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    const log: string[] = [];
    const schedule = new AmbientSchedule({ play: (place) => (log.push(place), true), stop: () => log.push('stop'), random: () => 0.5 });
    return { log, schedule };
  };

  it('spielt erst nach der Ankunft und dann lange nicht', () => {
    const { log, schedule } = setup();
    schedule.setPlace('stadt');
    s(59);
    expect(log).toEqual([]);
    s(2);
    expect(log).toEqual(['stadt']);
    schedule.ended();
    s(359);
    expect(log).toEqual(['stadt']);
    s(2);
    expect(log).toEqual(['stadt', 'stadt']);
  });

  it('beachtet einen kurzen Abstecher nicht', () => {
    const { log, schedule } = setup();
    schedule.setPlace('stadt');
    s(61);
    schedule.setPlace('wueste');
    s(10);
    schedule.setPlace('stadt');
    s(60);
    expect(log).toEqual(['stadt']);
  });

  it('blendet beim Ortswechsel aus und wartet mindestens eine Minute', () => {
    const { log, schedule } = setup();
    schedule.setPlace('stadt');
    s(61);
    schedule.setPlace('wueste');
    s(21);
    expect(log).toEqual(['stadt', 'stop']);
    s(58);
    expect(log).toHaveLength(2);
    s(3);
    expect(log).toEqual(['stadt', 'stop', 'wueste']);
  });

  it('schweigt, solange sie stumm ist, und ohne Ort', () => {
    const { log, schedule } = setup();
    schedule.setMuted(true);
    schedule.setPlace('stadt');
    s(600);
    expect(log).toEqual([]);
    schedule.setMuted(false);
    s(1);
    expect(log).toEqual(['stadt']);
    schedule.setPlace(null);
    s(600);
    expect(log).toEqual(['stadt', 'stop']);
  });

  it('spielt im Flug Stück an Stück, bis zur Landung', () => {
    const ends: (() => void)[] = [];
    let stops = 0;
    const land = playLoop((onEnd) => ends.push(onEnd), () => stops++);
    expect(ends).toHaveLength(1);
    ends[0]!();
    s(2);
    expect(ends).toHaveLength(2);
    land();
    ends[1]!();
    s(10);
    expect(ends).toHaveLength(2);
    expect(stops).toBe(1);
  });

  it('die Ortsstücke laufen nie in Partien', () => {
    for (const place of ['stadt', 'echaz-auen', 'wueste', 'greif']) {
      const tracks = placeTracks(place);
      expect(tracks.length, place).toBeGreaterThan(0);
      for (const track of tracks) expect(musicTracks).not.toContain(track);
    }
    expect(playlists.some((list) => list.place)).toBe(false);
  });
});

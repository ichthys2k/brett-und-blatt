import { describe, expect, it } from 'vitest';
import { ANNOUNCEMENTS, announcementFiles, createAnnouncer, type AnnouncementId } from '../src/announcer';

function stage() {
  const played: string[] = [];
  const timers: (() => void)[] = [];
  let time = 0;
  let on = true;
  const say = createAnnouncer({ play: async (file) => (played.push(file), 1), enabled: () => on, now: () => time, later: (fn) => timers.push(fn), random: () => 0 });
  const finish = async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    timers.shift()?.();
  };
  return { say, played, finish, pass: (ms: number) => (time += ms), off: () => (on = false) };
}

describe('Ansager', () => {
  it('spricht nacheinander, der wichtigere wartende Satz gewinnt', async () => {
    const s = stage();
    s.say('rastplatz');
    s.say('sturm');
    s.say('paketballon');
    expect(s.played).toEqual(['rastplatz_erreicht.mp3']);
    await s.finish();
    expect(s.played).toEqual(['rastplatz_erreicht.mp3', 'der_sturm_zieht_an.mp3']);
  });

  it('lässt Veraltetes fallen, Ergebnisse nicht', async () => {
    const s = stage();
    s.say('rastplatz');
    s.say('sturm');
    s.pass(10_000);
    await s.finish();
    expect(s.played).toHaveLength(1);
    s.say('paketballon');
    s.say('gewonnen');
    s.pass(10_000);
    await s.finish();
    expect(s.played.at(-1)).toBe('gewonnen.mp3');
  });

  it('wiederholt nicht sofort und schweigt ausgeschaltet', async () => {
    const s = stage();
    s.say('sturm');
    await s.finish();
    s.say('sturm');
    expect(s.played).toHaveLength(1);
    s.off();
    s.say('gewonnen');
    expect(s.played).toHaveLength(1);
  });

  it('nennt Fassungen mit Unterstrich und Ziffer', () => {
    expect(announcementFiles('gewonnen')).toEqual(['gewonnen.mp3', 'gewonnen_2.mp3', 'gewonnen_3.mp3']);
    expect(Object.keys(ANNOUNCEMENTS).flatMap((id) => announcementFiles(id as AnnouncementId))).toHaveLength(62);
  });
});

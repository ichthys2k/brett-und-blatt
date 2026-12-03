import { describe, expect, it } from 'vitest';
import { albumCount, albumHas, createHof, gardenAlbumHas, hofMarks, mergeHof, noteGardenAlbum, sanitizeHof, waterBalance } from '../src';

describe('Pflanzen-Album aus dem Klostergarten (#1015)', () => {
  it('trägt gezogene Pflanzen ein, ohne Wasser, Ernte oder Kreuzungen', () => {
    const s = noteGardenAlbum(createHof(), 'gerät', ['weizen', 'honigweizen', 'unsinn']);
    expect(albumHas(s, 'weizen')).toBe(true);
    expect(gardenAlbumHas(s, 'honigweizen')).toBe(true);
    expect(albumCount(s)).toBe(2);
    expect(waterBalance(s)).toBe(0);
    expect(s.devices['gerät']!.crossed).toBe(0);
    expect(s.devices['gerät']!.album).toBe(0);
  });

  it('nichts Neues ändert nichts', () => {
    const s = noteGardenAlbum(createHof(), 'g', ['salz']);
    expect(noteGardenAlbum(s, 'g', ['salz'])).toBe(s);
    expect(noteGardenAlbum(s, 'g', [])).toBe(s);
  });

  it('übersteht Abgleich und Bereinigung', () => {
    const a = noteGardenAlbum(createHof(), 'a', ['kuerbis']);
    const b = noteGardenAlbum(createHof(), 'a', ['aepfel']);
    const m = sanitizeHof(JSON.parse(JSON.stringify(mergeHof(a, b))));
    expect(gardenAlbumHas(m, 'kuerbis') && gardenAlbumHas(m, 'aepfel')).toBe(true);
  });

  it('zählt für das volle Album', () => {
    const all = ['weizen', 'honig', 'salz', 'aepfel', 'kuerbis', 'honigweizen', 'salzweizen', 'apfelweizen', 'kuerbisweizen', 'honigsalz', 'honigapfel', 'honigkuerbis', 'salzapfel', 'salzkuerbis', 'apfelkuerbis'];
    const s = noteGardenAlbum(createHof(), 'g', all);
    expect(albumCount(s)).toBe(15);
    expect(hofMarks(s, 1) & 0b1010).toBe(0b1010);
  });
});

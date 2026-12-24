import { describe, expect, it } from 'vitest';
import { formatBuildTime, isNewerBuild, parseBuildInfo, parseBuildMeta } from '../apps/web/src/lib/buildVersion';
import { isTableRoute, isTextEntry } from '../apps/web/src/lib/tableRoute';

describe('Aktualisierung (#175)', () => {
  it('schiebt das Neuladen auch in Welten, Stillarbeit, Lernrunden, Arbeitsblatt, Serie und beim Vorführen auf', () => {
    for (const hash of ['#/welt/kloetzchenland', '#/dorf', '#/mutschelbach/bauen', '#/minigolf', '#/rumpelpfad/AB', '#/spielwiese', '#/stillarbeit', '#/lernen/meine', '#/lernstoff/rechnen?u=1', '#/blatt?id=1', '#/serie/ABCD', '#/helfer/timer', '#/party', '#/lernstoff/blaetter?blatt=x&vorfuehren=1', '#/lernstoff/blaetter?ansicht=vorfuehren']) {
      expect(isTableRoute(hash), hash).toBe(true);
    }
    for (const hash of ['#/lernen', '#/lernstoff/stoffe', '#/lernstoff/blaetter', '#/weltkarte', '#/bibliothek']) expect(isTableRoute(hash), hash).toBe(false);
  });

  it('erkennt Routen, in denen eine Partie läuft', () => {
    for (const hash of ['#/partie', '#/raum/ABCD', '#/tisch/ABCD', '#/turnier/XYZ?helfer=1']) expect(isTableRoute(hash)).toBe(true);
  });
  it('lässt Menüs und Einstellungen zum Neuladen frei', () => {
    for (const hash of ['', '#/', '#/ton', '#/online', '#/neu/skat', '#/pass', '#/impressum', '#/partiebuch']) expect(isTableRoute(hash)).toBe(false);
  });
  it('meldet nur einen wirklich jüngeren Build (kein Hinweis bei gleichem oder älterem Stand)', () => {
    const own = { id: 'abc1234', time: 2000 };
    expect(isNewerBuild({ id: 'def5678', time: 3000 }, own)).toBe(true);
    expect(isNewerBuild({ id: 'abc1234', time: 2000 }, own)).toBe(false);
    expect(isNewerBuild({ id: 'old0000', time: 1000 }, own)).toBe(false);
    expect(isNewerBuild({ id: 'def5678', time: 2000 }, own)).toBe(false);
  });
  it('liest version.json streng', () => {
    expect(parseBuildInfo({ id: 'abc1234', time: 5 })).toEqual({ id: 'abc1234', time: 5 });
    for (const bad of [null, 'x', {}, { id: '', time: 1 }, { id: 'a', time: 'b' }, { id: 'a', time: Infinity }]) expect(parseBuildInfo(bad)).toBeNull();
  });
  it('zeigt den Build-Zeitpunkt in deutscher Zeit, auch über die Zeitumstellung (#1383)', () => {
    expect(formatBuildTime(Date.UTC(2026, 11, 5, 9, 39))).toBe('05.12.2026, 10:39 Uhr');
    expect(formatBuildTime(Date.UTC(2026, 6, 1, 22, 5))).toBe('02.07.2026, 00:05 Uhr');
    expect(formatBuildTime(0)).toBe('');
  });
  it('hält beim Tippen das stille Neuladen auf, nicht bei Schaltern und Reglern (#1383)', () => {
    for (const el of [{ tagName: 'TEXTAREA' }, { tagName: 'INPUT', type: 'text' }, { tagName: 'input', type: 'number' }, { tagName: 'INPUT', type: '' }, { tagName: 'DIV', isContentEditable: true }])
      expect(isTextEntry(el)).toBe(true);
    for (const el of [null, { tagName: 'INPUT', type: 'checkbox' }, { tagName: 'INPUT', type: 'range' }, { tagName: 'SELECT' }, { tagName: 'BUTTON' }]) expect(isTextEntry(el)).toBe(false);
  });
});

describe('Build-Angabe in index.html', () => {
  it('liest Kennung und Zeit, alles andere gilt als unbekannt', () => {
    expect(parseBuildMeta('abc1234,1800000000000')).toEqual({ id: 'abc1234', time: 1800000000000 });
    for (const content of [null, '', 'abc', 'abc,x', ',5']) expect(parseBuildMeta(content), String(content)).toBeNull();
  });
});

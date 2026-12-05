import { describe, expect, it } from 'vitest';
import { formatBuildTime, isNewerBuild, parseBuildInfo } from '../apps/web/src/lib/buildVersion';
import { isTableRoute, isTextEntry } from '../apps/web/src/lib/tableRoute';

describe('Aktualisierung (#175)', () => {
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

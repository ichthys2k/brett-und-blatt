/** VR-Taverne T4 (#911): Figuren, Bewegung der Avatare und Datenkanal. */
import { describe, expect, it } from 'vitest';
import { AVATAR_SCALE, BODY_LAG, followYaw, gaitFor, headTurn, pitchOf, wrap, yawOf } from '../apps/xr/src/avatar-rig';
import { BOT_FIGURE, FIGURES, PASS_FIGURE_ID, figureFor, figureModel, isAvatarChoice, isFigure, isPassFigure, resolvePassFigureSpec } from '../apps/xr/src/figures';
import { decodePacket, encodePacket } from '../apps/xr/src/presence';

interface Fs {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
}
const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');

const quatY = (a: number) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

describe('Figuren (T4)', () => {
  it('jede Figur hat Modell mit Skelett und Bewegungen sowie ein Vorschaubild', () => {
    const list = JSON.parse(fs.readFileSync('apps/xr/modelle.json', 'utf8')) as { datei: string; skelett?: boolean; animationen?: string[] }[];
    for (const id of [...FIGURES.map((f) => f.id), BOT_FIGURE]) {
      const entry = list.find((e) => e.datei === `${figureModel(id)}.glb`);
      expect(entry?.skelett, id).toBe(true);
      expect(entry?.animationen, id).toEqual(expect.arrayContaining(['idle', 'walk', 'sprint', 'sit']));
      expect(fs.existsSync(`apps/xr/public/figuren/${id}.webp`), id).toBe(true);
    }
  });

  it('feste Figur je Kennung, verschiedene Kennungen verteilen sich', () => {
    expect(figureFor('abc')).toBe(figureFor('abc'));
    const seen = new Set(Array.from({ length: 60 }, (_, i) => figureFor(`xr-${i}`)));
    expect(seen.size).toBeGreaterThan(8);
    expect(isFigure('knight')).toBe(true);
    expect(isFigure('robot')).toBe(true);
    expect(isFigure('<script>')).toBe(false);
  });

  it('optionale Pass-figur3d bleibt getrennt vom GLB-Katalog und hat Seed-Rückfall (W3 #1615)', () => {
    expect(PASS_FIGURE_ID).toBe('figur3d');
    expect(isPassFigure('figur3d')).toBe(true);
    expect(isPassFigure('knight')).toBe(false);
    expect(isAvatarChoice('figur3d')).toBe(true);
    expect(isAvatarChoice('knight')).toBe(true);
    expect(isAvatarChoice('<script>')).toBe(false);

    const parsed = resolvePassFigureSpec('xr-gast', 'haut:2;oben:pulli.3;tier:fuchs');
    expect(parsed.skin).toBe(2);
    const fallbackA = resolvePassFigureSpec('xr-gast', 'ungueltig');
    const fallbackB = resolvePassFigureSpec('xr-gast', null);
    expect(fallbackA).toEqual(fallbackB);
  });
});

describe('Bewegung der Avatare (T4)', () => {
  it('Rumpf folgt dem Kopf erst über der Schwelle, beim Gehen sofort', () => {
    expect(followYaw(0, BODY_LAG * 0.8, false, 0.5)).toBe(0);
    expect(followYaw(0, BODY_LAG + 0.4, false, 1)).toBeCloseTo(0.4, 9);
    expect(followYaw(0, 0.3, true, 0.5)).toBeCloseTo(0.3, 9);
    expect(wrap(3 * Math.PI)).toBeCloseTo(Math.PI, 9);
    // über die ±π-Grenze den kurzen Weg
    expect(followYaw(Math.PI - 0.1, -Math.PI + 0.1, true, 0.5)).toBeCloseTo(Math.PI + 0.1, 9);
  });

  it('Gangart mit Abstand zwischen den Schwellen', () => {
    expect(gaitFor(0.1, false, 'idle')).toBe('idle');
    expect(gaitFor(0.3, false, 'idle')).toBe('idle');
    expect(gaitFor(0.3, false, 'walk')).toBe('walk');
    expect(gaitFor(1.4, false, 'idle')).toBe('walk');
    expect(gaitFor(3, false, 'walk')).toBe('sprint');
    expect(gaitFor(2.2, false, 'sprint')).toBe('sprint');
    expect(gaitFor(3, true, 'sprint')).toBe('sit');
  });

  it('Drehung und Neigung aus dem Kopf, Kopf nur begrenzt beweglich', () => {
    expect(yawOf(quatY(0.7))).toBeCloseTo(0.7, 9);
    const up = { x: Math.sin(0.3 / 2), y: 0, z: 0, w: Math.cos(0.3 / 2) };
    expect(pitchOf(up)).toBeCloseTo(0.3, 9);
    const t = headTurn(2, 0, 1.2);
    expect(t.yaw).toBeCloseTo(BODY_LAG, 9);
    expect(t.pitch).toBeCloseTo(0.5, 9);
    expect(AVATAR_SCALE * 0.78).toBeGreaterThan(1.5);
    expect(AVATAR_SCALE * 0.78).toBeLessThan(1.9);
  });
});

describe('Datenkanal (T4)', () => {
  const base = { head: [0, 1.6, 0, 0, 0, 0, 1], left: null, right: null, held: null, pointLeft: false, pointRight: false, fingerLeft: null, fingerRight: null };
  it('Figur und Sitzen gehen mit, das Paket bleibt klein', () => {
    const text = encodePacket({ ...base, figure: 'female-c', seated: true });
    const back = decodePacket(text)!;
    expect(back.figure).toBe('female-c');
    expect(back.seated).toBe(true);
    expect(text.length).toBeLessThan(400);

    const passText = encodePacket({ ...base, figure: 'figur3d', seated: false });
    expect(decodePacket(passText)!.figure).toBe('figur3d');
  });
  it('ältere Pakete ohne Figur und unsinnige Figurnamen', () => {
    expect(decodePacket(encodePacket(base))!.figure).toBeNull();
    expect(decodePacket(JSON.stringify({ h: base.head, k: '"><img>' }))!.figure).toBeNull();
  });
});

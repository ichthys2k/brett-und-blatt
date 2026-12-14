import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FIGURE,
  FIGURE_BONES,
  FIGURE_CLIPS,
  FIGURE_PART_SLOTS,
  clampFigure,
  cleanPlayerFigure,
  figureFromSeed,
  figureUnlock,
  parsePlayerFigure,
  partnerLook,
  randomFigure,
  serializePlayerFigure,
  withFigureValue,
  type CrestProgress,
} from '../src';

const none: CrestProgress = { stamps: 0, trophies: 0, wins: 0, played: 0, tournamentWins: 0, categoriesComplete: 0 };
const all: CrestProgress = { stamps: 99, trophies: 99, wins: 99, played: 99, tournamentWins: 99, categoriesComplete: 9 };

describe('Spielfigur (#1579)', () => {
  it('schreibt die Vorgabe in fester Reihenfolge', () => {
    expect(serializePlayerFigure(DEFAULT_FIGURE)).toBe(
      'haut:1;haare:kurz.2;augen:gross;mund:laecheln;brille:keine.5;hut:keine.5;oben:tshirt.5;unten:hose.11;schuhe:turnschuh.0;extra:keine.0;tier:fuchs;fell:-1;muster:keins;thut:keine.6;tbrille:keine.5;thals:keine.0;raum:0;brauen:keine;statur:kind;ohren:rund',
    );
  });

  it('liest in beliebiger Reihenfolge und schreibt Normalform', () => {
    const text = 'raum:1;tier:hase;fell:4;hut:krone.2;haut:6;augen:sterne;haare:zoepfe.8;thals:fliege.3';
    const spec = parsePlayerFigure(text)!;
    expect(spec).toMatchObject({ skin: 6, eyes: 'sterne', inRoom: true, hat: { form: 'krone', color: 2 }, hair: { form: 'zoepfe', color: 8 } });
    expect(spec.pet).toMatchObject({ kind: 'hase', fur: 4, neck: { form: 'fliege', color: 3 } });
    const clean = cleanPlayerFigure(text)!;
    expect(parsePlayerFigure(clean)).toEqual(spec);
    expect(cleanPlayerFigure(clean)).toBe(clean);
  });

  it('liest Brauen und Statur und bleibt mit alten Beschreibungen verträglich', () => {
    const spec = parsePlayerFigure('haut:2;brauen:skeptisch;statur:gross;augen:laessig;mund:zahnluecke;oben:narrenwams.6;ohren:spitz;tier:drache')!;
    expect(spec).toMatchObject({ brows: 'skeptisch', build: 'gross', eyes: 'laessig', mouth: 'zahnluecke', ears: 'spitz', top: { form: 'narrenwams', color: 6 } });
    expect(spec.pet.kind).toBe('drache');
    expect(parsePlayerFigure('haut:2;brauen:boese;statur:riese')).toMatchObject({ brows: 'keine', build: 'kind' });
    expect(withFigureValue(DEFAULT_FIGURE, 'statur', 'gross', null).build).toBe('gross');
    expect(withFigureValue(DEFAULT_FIGURE, 'brauen', 'wild', null).brows).toBe('wild');
  });

  it('jede Form an jedem Platz ist stabil (Schreiben, Lesen, Schreiben)', () => {
    for (const slot of FIGURE_PART_SLOTS) {
      for (const form of slot.forms) {
        const spec = withFigureValue(DEFAULT_FIGURE, slot.key, form, slot.colors - 1);
        const text = serializePlayerFigure(spec);
        expect(text).toContain(`${slot.key}:${form}.${slot.colors - 1}`);
        expect(serializePlayerFigure(parsePlayerFigure(text)!)).toBe(text);
      }
    }
  });

  it('verwirft alles, was nicht erlaubt ist', () => {
    expect(parsePlayerFigure(null)).toBeNull();
    expect(parsePlayerFigure('')).toBeNull();
    expect(parsePlayerFigure('x'.repeat(400))).toBeNull();
    expect(parsePlayerFigure('keine figur')).toBeNull();
    const odd = parsePlayerFigure('haut:99;haare:<b>.3;augen:laser;hut:krone.77;tier:einhorn;fell:-5;muster:karo;raum:ja')!;
    expect(odd).toEqual({ ...DEFAULT_FIGURE, hair: { form: 'kurz', color: 3 }, hat: { form: 'krone', color: 5 } });
    expect(cleanPlayerFigure('haut:2')).toContain('haut:2;');
  });

  it('Freischalten: Aussehen immer frei, Zubehör mit dem Spielen', () => {
    for (const slot of ['haare', 'oben', 'unten', 'schuhe']) for (const form of FIGURE_PART_SLOTS.find((s) => s.key === slot)!.forms) {
      if (form === 'ruestung' || form === 'magierrobe') continue;
      expect(figureUnlock(slot, form, none).ok).toBe(true);
    }
    expect(figureUnlock('hut', 'krone', { ...none, trophies: 4 })).toEqual({ ok: false, hint: '5 Pokale (du hast 4)' });
    expect(figureUnlock('hut', 'krone', { ...none, trophies: 5 }).ok).toBe(true);
    // Das Tier hat dieselben Regeln für Hut und Brille.
    expect(figureUnlock('thut', 'krone', none).ok).toBe(false);
    expect(figureUnlock('tbrille', 'stern', { ...none, wins: 3 }).ok).toBe(true);
    const clamped = clampFigure(parsePlayerFigure('hut:krone.2;extra:umhang.3;thut:helm.1;brille:rund.4')!, none);
    expect(clamped).toMatchObject({ hat: { form: 'keine', color: 2 }, extra: { form: 'keine', color: 3 }, glasses: { form: 'rund', color: 4 } });
    expect(clamped.pet.hat.form).toBe('keine');
  });

  it('Partnerlook gibt dem Tier Hut, Brille und Schal des Kindes', () => {
    const spec = partnerLook(parsePlayerFigure('hut:zauberhut.6;brille:rund.5;extra:schal.1')!);
    expect(spec.pet).toMatchObject({ hat: { form: 'zauberhut', color: 6 }, glasses: { form: 'rund', color: 5 }, neck: { form: 'schal', color: 1 } });
  });

  it('Tierwechsel setzt das Fell auf die Farbe der Art', () => {
    const spec = withFigureValue(withFigureValue(DEFAULT_FIGURE, 'tier', null, 3), 'tier', 'baer', null);
    expect(spec.pet).toMatchObject({ kind: 'baer', fur: -1 });
  });

  it('Zufall: nur freie Teile, und gleicher Name gibt gleiche Figur', () => {
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 200; i++) {
      const spec = randomFigure(rng, none);
      expect(clampFigure(spec, none)).toEqual(spec);
      expect(parsePlayerFigure(serializePlayerFigure(spec))).toEqual(spec);
    }
    expect(randomFigure(rng, all)).toBeTruthy();
    expect(figureFromSeed('Bot Bruno')).toEqual(figureFromSeed('Bot Bruno'));
    expect(serializePlayerFigure(figureFromSeed('Bot Bruno'))).not.toBe(serializePlayerFigure(figureFromSeed('Bot Berta')));
  });

  it('Clips nutzen nur bekannte Gelenke und Zeitpunkte von 0 bis 1', () => {
    const ids = new Set<string>();
    for (const clip of FIGURE_CLIPS) {
      expect(ids.has(clip.id)).toBe(false);
      ids.add(clip.id);
      expect(clip.ms).toBeGreaterThan(0);
      for (const [bone, keys] of Object.entries(clip.tracks)) {
        expect(FIGURE_BONES).toContain(bone);
        expect(keys![0]!.at).toBe(0);
        expect(keys![keys!.length - 1]!.at).toBe(1);
        for (let i = 1; i < keys!.length; i++) expect(keys![i]!.at).toBeGreaterThanOrEqual(keys![i - 1]!.at);
      }
    }
    expect([...ids]).toEqual(expect.arrayContaining(['stehen', 'winken', 'huepfen', 'jubeln', 'laufen', 'staunen', 'heimlaufen']));
  });
});

/*
 * Kenney „Mini Characters“ als zweite Figur-Darstellung (#1851): Auflösung aus dem Figurtext, Schalter aus Adresse und
 * Speicher, Manifest (alle 16 Modelle, CC0), Abbildung der Klötzchen-Clips und Schnittstelle von `buildFigure3d`.
 */
import { DEFAULT_FIGURE, FIGURE_CLIPS, figureFromSeed, serializePlayerFigure } from '@brett-und-blatt/engine';
import { KENNEY_MANIFEST } from '@brett-und-blatt/kenney3d/light';
import { kenneyKitUrls } from '@brett-und-blatt/kenney3d/urls';
import { afterEach, describe, expect, it } from 'vitest';
import { buildFigure3d } from '../src/build';
import { KENNEY_FIGURE_HEIGHT, buildKenneyFigure, kenneyClipFor, type KenneyClip } from '../src/kenney';
import { KENNEY_FIGURE_IDS, figureStyle, kenneyFigureFor, parseFigureStyle, resolveFigureStyle, setFigureStyle } from '../src/light';

const KENNEY_CLIPS: readonly KenneyClip[] = ['idle', 'walk', 'sprint', 'sit', 'pick-up', 'emote-yes', 'emote-no', 'interact-right', 'interact-left'];

afterEach(() => setFigureStyle('kloetzchen'));

describe('Kenney-Figur: Auflösung aus dem Figurtext', () => {
  it('gleicher Text, gleiche Figur; alle 16 Modelle kommen vor', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i += 1) {
      const text = serializePlayerFigure(figureFromSeed(`kind-${i}`));
      const id = kenneyFigureFor(text);
      expect(kenneyFigureFor(text)).toBe(id);
      expect(KENNEY_FIGURE_IDS).toContain(id);
      seen.add(id);
    }
    expect(seen.size).toBe(16);
    expect(kenneyFigureFor(serializePlayerFigure(DEFAULT_FIGURE))).toBe(kenneyFigureFor(serializePlayerFigure(DEFAULT_FIGURE)));
  });

  it('die Liste hat genau die 16 Modelle des Pakets mini-characters (CC0, mit Adresse)', () => {
    const kit = KENNEY_MANIFEST.kits['mini-characters']!;
    expect(kit.license).toBe('CC0-1.0');
    expect([...KENNEY_FIGURE_IDS].sort()).toEqual(Object.keys(kit.models).sort());
    expect(new Set(KENNEY_FIGURE_IDS).size).toBe(16);
    for (const id of KENNEY_FIGURE_IDS) {
      expect(kenneyKitUrls('mini-characters')!.models[id], id).toBeTruthy();
      const box = kit.models[id]!;
      expect(box.max[1] - box.min[1], id).toBeGreaterThan(0.5);
      expect(box.max[1] - box.min[1], id).toBeLessThan(1);
    }
  });
});

describe('Kenney-Figur: Schalter', () => {
  it('Sticker ist Standard; Adresse (Suche, dann Hash) schlägt Speicher', () => {
    expect(resolveFigureStyle(undefined, null)).toBe('sticker');
    expect(resolveFigureStyle({ search: '', hash: '#/party' }, null)).toBe('sticker');
    expect(resolveFigureStyle({ search: '?figurstil=kenney', hash: '' }, null)).toBe('kenney');
    expect(resolveFigureStyle({ search: '', hash: '#/dorf?figurstil=kenney' }, null)).toBe('kenney');
    expect(resolveFigureStyle({ search: '', hash: '' }, 'kloetzchen2')).toBe('kloetzchen2');
    expect(resolveFigureStyle({ search: '?figurstil=kloetzchen', hash: '' }, 'anime')).toBe('kloetzchen');
    expect(resolveFigureStyle({ search: '?figurstil=unsinn', hash: '' }, 'knuffig')).toBe('knuffig');
  });

  it('gespeicherte frühere Stile fallen auf Sticker zurück', () => {
    for (const old of ['kenney', 'kloetzchen', 'comic', 'unsinn']) expect(resolveFigureStyle({ search: '', hash: '' }, old)).toBe('sticker');
  });

  it('parseFigureStyle kennt nur die drei Stile', () => {
    expect(parseFigureStyle('kenney')).toBe('kenney');
    expect(parseFigureStyle('Kloetzchen')).toBe('kloetzchen');
    expect(parseFigureStyle('klötzchen')).toBe('kloetzchen');
    expect(parseFigureStyle('kloetzchen2')).toBe('kloetzchen2');
    expect(parseFigureStyle('xyz')).toBeNull();
    expect(parseFigureStyle(null)).toBeNull();
  });
});

describe('Kenney-Figur: Zeichnen', () => {
  it('jeder Klötzchen-Clip der Engine hat eine gültige Bewegung des Modells', () => {
    for (const clip of FIGURE_CLIPS) expect(KENNEY_CLIPS, clip.id).toContain(kenneyClipFor(clip.id));
    expect(kenneyClipFor('gehen')).toBe('walk');
    expect(kenneyClipFor('laufen')).toBe('sprint');
    expect(kenneyClipFor('winken')).toBe('interact-right');
    expect(kenneyClipFor('gibt-es-nicht')).toBe('idle');
  });

  it('baut die Figur in Höhe der Klötzchen-Figur, ohne Tier, und freigeben schadet nicht', () => {
    for (const id of KENNEY_FIGURE_IDS) {
      const figure = buildKenneyFigure(DEFAULT_FIGURE, { model: id });
      expect(figure.person).toBeNull();
      expect(figure.pet).toBeNull();
      expect(figure.bounds.isEmpty()).toBe(false);
      expect(figure.bounds.max.y).toBeGreaterThan(KENNEY_FIGURE_HEIGHT * 0.8);
      expect(figure.bounds.max.y).toBeLessThan(KENNEY_FIGURE_HEIGHT * 1.15);
      expect(figure.pose('stehen', 0)).toBe(false);
      figure.dispose();
    }
  });

  it('buildFigure3d: Klötzchen ohne Angabe, Kenney mit Stil; das Tier allein bleibt Klötzchen', () => {
    const blocks = buildFigure3d(DEFAULT_FIGURE);
    expect(blocks.person).not.toBeNull();
    expect(blocks.root.name).toBe('spielfigur');
    blocks.dispose();

    const kenney = buildFigure3d(DEFAULT_FIGURE, { style: 'kenney' });
    expect(kenney.root.name).toBe('spielfigur-kenney');
    kenney.dispose();

    setFigureStyle('kenney');
    expect(figureStyle()).toBe('kenney');
    const byDefault = buildFigure3d(DEFAULT_FIGURE, { who: 'person' });
    expect(byDefault.root.name).toBe('spielfigur-kenney');
    byDefault.dispose();
    const pet = buildFigure3d(DEFAULT_FIGURE, { who: 'pet' });
    expect(pet.pet).not.toBeNull();
    pet.dispose();
    const forced = buildFigure3d(DEFAULT_FIGURE, { style: 'kloetzchen' });
    expect(forced.root.name).toBe('spielfigur');
    forced.dispose();
  });
});

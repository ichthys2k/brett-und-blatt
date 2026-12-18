import { describe, expect, it } from 'vitest';
import { DEFAULT_FIGURE, FIGURE_CATALOG, FIGURE_MOUNTS, FIGURE_MOUNT_KINDS, MAX_BOB_PX, MAX_LEAN_DEG, figureBlocks, figureClipFor, figureMount, mountPose } from '../src';

describe('Sitz- und Fahrzeug-Anker (#1585, Stufe B)', () => {
  it('jede Art zeigt auf einen Katalog-Clip, der für Kind und Tier abrufbar ist', () => {
    for (const kind of FIGURE_MOUNT_KINDS) {
      const { clip } = FIGURE_MOUNTS[kind];
      expect(FIGURE_CATALOG.some((entry) => entry.id === clip), kind).toBe(true);
      expect(figureClipFor(clip, 'person'), kind).toBeDefined();
      expect(figureClipFor(clip, 'pet'), kind).toBeDefined();
    }
  });

  it('der Anker existiert in den Bauplänen von Kind und Tier', () => {
    const person = figureBlocks(DEFAULT_FIGURE, 'person');
    const pet = figureBlocks(DEFAULT_FIGURE, 'pet')!;
    for (const kind of FIGURE_MOUNT_KINDS) {
      expect(person.anchors[FIGURE_MOUNTS[kind].anchor], kind).toBeDefined();
      expect(pet.anchors[FIGURE_MOUNTS[kind].anchor], kind).toBeDefined();
    }
  });

  it('Neigungsfaktor 0 bis 1, Versatz endlich, Beinhaltung bekannt', () => {
    for (const kind of FIGURE_MOUNT_KINDS) {
      const mount = FIGURE_MOUNTS[kind];
      expect(mount.lean).toBeGreaterThanOrEqual(0);
      expect(mount.lean).toBeLessThanOrEqual(1);
      expect(Number.isFinite(mount.offset.x) && Number.isFinite(mount.offset.y)).toBe(true);
      expect(['hang', 'bent', 'hidden']).toContain(mount.legs);
    }
  });

  it('unbekannte Art und leere Eingabe fallen auf den Sessel zurück', () => {
    expect(figureMount('quatsch')).toBe(FIGURE_MOUNTS.sessel);
    expect(figureMount(undefined, 'pet')).toBe(FIGURE_MOUNTS.sessel);
    expect(figureMount('toString')).toBe(FIGURE_MOUNTS.sessel);
    expect(figureMount('sattel')).toBe(FIGURE_MOUNTS.sattel);
  });

  it('mountPose klemmt und ist NaN-sicher', () => {
    expect(mountPose('sattel', 0)).toEqual({ lean: 0, dx: 0, dy: -0 });
    expect(mountPose('sattel', 5)).toEqual(mountPose('sattel', 1));
    expect(mountPose('sattel', -2)).toEqual(mountPose('sattel', 0));
    expect(mountPose('sattel', Number.NaN)).toEqual(mountPose('sattel', 0));
    expect(mountPose('sattel', Infinity)).toEqual(mountPose('sattel', 1));
    const full = mountPose('sattel', 1);
    expect(full.lean).toBeLessThanOrEqual(MAX_LEAN_DEG);
    expect(Math.abs(full.dy)).toBeLessThanOrEqual(MAX_BOB_PX);
    expect(mountPose('sessel', 1).lean).toBe(0);
  });

  it('ist deterministisch und wächst mit der Geschwindigkeit', () => {
    expect(mountPose('wagen', 0.4)).toEqual(mountPose('wagen', 0.4));
    expect(mountPose('wagen', 0.8).lean).toBeGreaterThan(mountPose('wagen', 0.4).lean);
  });
});

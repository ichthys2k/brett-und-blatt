import { BLOCK_AIR, BLOCK_SCHILD, DEFAULT_VOXEL_WORLD_BOUNDS, VoxelWorldGrid, getVoxelBlockDef, isSignBlock, isUsableBlock } from '@brett-und-blatt/welt3d/light';
import { worldEventAllowed } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { operateLabel, planBreakExtras, planPlacement, planUse } from '../src/formen';
import { ITEM_BLOCK, craft, createKreislaufState, dropsOf, hardnessOf, isMineable, toolGroupOf } from '../src/kreislauf';
import {
  SCHILD_GRUPPEN,
  SCHILD_MAX_TEXTE,
  SCHILD_TEXTE,
  isSchildMeta,
  nextSchildGruppeMeta,
  nextSchildMeta,
  schildLabel,
  schildMetaOf,
  schildText,
} from '../src/schilder';
import { appendDeltaToDoc, createStarterKloetzchenDoc, parseKloetzchenDoc, serializeKloetzchenDoc } from '../src/storage';

const Y = 24;

describe('Schilder aus festen Textbausteinen (3.W2)', () => {
  it('die Liste ist fest: eindeutig, kurz, höchstens 8 je Gruppe, höchstens 64 insgesamt, nie leer', () => {
    expect(SCHILD_TEXTE.length).toBeGreaterThan(20);
    expect(SCHILD_TEXTE.length).toBeLessThanOrEqual(SCHILD_MAX_TEXTE);
    expect(new Set(SCHILD_TEXTE).size).toBe(SCHILD_TEXTE.length);
    for (const g of SCHILD_GRUPPEN) expect(g.texte.length).toBeLessThanOrEqual(8);
    for (const t of SCHILD_TEXTE) {
      expect(t.trim()).toBe(t);
      expect(t.length).toBeGreaterThan(2);
      expect(t.length).toBeLessThanOrEqual(24);
      expect(t).not.toMatch(/https?:|www\.|@|\d/); // keine Adressen, keine Zahlen
    }
  });

  it('keine Drucksprache und nichts Persönliches in den Bausteinen (wie die Questtexte)', () => {
    const verboten = /\b(schnell|sofort|beeil|verpass|letzte chance|nur noch|countdown|gewinn|kauf|bezahl|preis|euro|tot|sterb|töte|kill|hass|dumm|doof)/i;
    for (const t of SCHILD_TEXTE) expect(t).not.toMatch(verboten);
  });

  it('Zustand 0 ist leer, n ist Baustein n − 1; alles außerhalb der Liste zeigt nie Text (nie Freitext)', () => {
    expect(schildText(0)).toBeNull();
    expect(schildText(1)).toBe(SCHILD_TEXTE[0]);
    expect(schildText(SCHILD_TEXTE.length)).toBe(SCHILD_TEXTE.at(-1));
    for (let meta = 0; meta <= 255; meta += 1) {
      const t = schildText(meta);
      if (meta === 0 || meta > SCHILD_TEXTE.length) expect(t).toBeNull();
      else expect(SCHILD_TEXTE).toContain(t);
    }
    expect(schildText(-1)).toBeNull();
    expect(schildText(1.5)).toBeNull();
    expect(schildText(Number.NaN)).toBeNull();
  });

  it('Text → Zustand nur für Bausteine; eigene Wörter gibt es nicht', () => {
    expect(schildMetaOf('Mein Haus')).toBe(SCHILD_TEXTE.indexOf('Mein Haus') + 1);
    expect(schildMetaOf('Hallo Kevin, komm vorbei')).toBeNull();
    expect(schildMetaOf('')).toBeNull();
    for (const t of SCHILD_TEXTE) expect(schildText(schildMetaOf(t)!)).toBe(t);
  });

  it('Weiterschalten läuft durch alle Bausteine, dann leer, dann von vorn; Ungültiges beginnt vorn', () => {
    const seen: number[] = [];
    let meta = 0;
    for (let i = 0; i <= SCHILD_TEXTE.length; i += 1) {
      meta = nextSchildMeta(meta);
      seen.push(meta);
    }
    expect(seen).toEqual([...Array.from({ length: SCHILD_TEXTE.length }, (_, i) => i + 1), 0]);
    expect(nextSchildMeta(200)).toBe(1);
    expect(nextSchildMeta(-3)).toBe(1);
    expect(isSchildMeta(0) && isSchildMeta(SCHILD_TEXTE.length)).toBe(true);
    expect(isSchildMeta(SCHILD_TEXTE.length + 1)).toBe(false);
  });

  it('Gruppensprung: von Gruppe zu Gruppe, nach der letzten leer', () => {
    let meta = 0;
    const firsts: string[] = [];
    for (let i = 0; i < SCHILD_GRUPPEN.length; i += 1) {
      meta = nextSchildGruppeMeta(meta);
      firsts.push(schildText(meta)!);
    }
    expect(firsts).toEqual(SCHILD_GRUPPEN.map((g) => g.texte[0]));
    expect(nextSchildGruppeMeta(meta)).toBe(0);
    expect(nextSchildGruppeMeta(3)).toBe(1 + SCHILD_GRUPPEN[0]!.texte.length);
  });

  it('der Block: setzbar, ganzer Block, beschriftbar, mit eigenem Fundstück und Rezept', () => {
    const def = getVoxelBlockDef(BLOCK_SCHILD);
    expect(def.key).toBe('schild');
    expect(def.placeable).toBe(true);
    expect(isSignBlock(BLOCK_SCHILD)).toBe(true);
    expect(isSignBlock(18)).toBe(false); // der Wegweiser im Dorf bleibt, wie er ist
    expect(isUsableBlock(BLOCK_SCHILD)).toBe(false); // kein Tür-Block
    expect(ITEM_BLOCK.schild).toBe(BLOCK_SCHILD);
    expect(isMineable(BLOCK_SCHILD)).toBe(true);
    expect(hardnessOf(BLOCK_SCHILD)).toBeGreaterThan(0);
    expect(toolGroupOf(BLOCK_SCHILD)).toBeNull();
    expect(dropsOf(BLOCK_SCHILD, [0, 0, 0])).toEqual([{ item: 'schild', count: 1 }]);
    const s = craft({ ...createKreislaufState(), beutel: { planken: 2, zweig: 1 } }, 'schild')!;
    expect(s.beutel).toMatchObject({ planken: 0, zweig: 0, schild: 2 });
  });

  it('Benutzen schaltet den Text weiter und setzt genau diese eine Zelle; der Zustand wird gespeichert', () => {
    const grid = new VoxelWorldGrid('schild', DEFAULT_VOXEL_WORLD_BOUNDS);
    const place = planPlacement(grid, [3, Y, 3], BLOCK_SCHILD, 0, null);
    expect(place).toEqual({ ok: true, cells: [{ x: 3, y: Y, z: 3, block: BLOCK_SCHILD, meta: 0 }] });
    grid.setBlock(3, Y, 3, BLOCK_SCHILD, 0);
    expect(operateLabel(grid, 3, Y, 3)).toBe('Schild: Text wählen');
    const use1 = planUse(grid, 3, Y, 3)!;
    expect(use1).toEqual({ ok: true, cells: [{ x: 3, y: Y, z: 3, block: BLOCK_SCHILD, meta: 1 }] });
    if (!use1.ok) throw new Error('abgelehnt');
    const deltas = use1.cells.flatMap((c) => {
      const r = grid.setBlock(c.x, c.y, c.z, c.block, c.meta);
      return r ? [r.delta] : [];
    });
    expect(deltas).toHaveLength(1);
    expect(grid.getMeta(3, Y, 3)).toBe(1);
    expect(operateLabel(grid, 3, Y, 3)).toBe(schildLabel(1));
    expect(operateLabel(grid, 3, Y, 3)).toContain(SCHILD_TEXTE[0]);
    // Speichern und Laden
    const doc = deltas.reduce((d, delta) => appendDeltaToDoc(d, delta), createStarterKloetzchenDoc());
    const back = parseKloetzchenDoc(serializeKloetzchenDoc(doc));
    expect(back.deltas).toEqual(deltas);
    const loaded = new VoxelWorldGrid('schild', DEFAULT_VOXEL_WORLD_BOUNDS, back.deltas);
    expect(schildText(loaded.getMeta(3, Y, 3))).toBe(SCHILD_TEXTE[0]);
    // Abbauen nimmt nur den Block; es gibt nichts Zweites mitzunehmen
    expect(planBreakExtras(grid, 3, Y, 3)).toEqual([]);
    grid.setBlock(3, Y, 3, BLOCK_AIR, 0);
    expect(grid.getMeta(3, Y, 3)).toBe(0);
  });

  it('der Server lässt nur Zustände bis 255 zu; was nicht in der Liste steht, bleibt ein leeres Schild', () => {
    const wire = (delta: unknown) => JSON.stringify({ k: 'e', s: 1, p: { type: 'delta', delta, by: 'm1' } });
    expect(worldEventAllowed(wire([0, 1, 0, 7, BLOCK_SCHILD, 5]), 'm1', null, true)).toBe(true);
    expect(worldEventAllowed(wire([0, 1, 0, 7, BLOCK_SCHILD, 256]), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(wire([0, 1, 0, 7, BLOCK_SCHILD, 'Hallo']), 'm1', null, true)).toBe(false);
    expect(schildText(255)).toBeNull();
  });
});

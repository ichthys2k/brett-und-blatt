import { bindingsFor, hudContractChecks } from '@brett-und-blatt/hud/light';
import {
  BLOCK_AIR,
  BLOCK_KISTE,
  BLOCK_PLANKS,
  BLOCK_STONE,
  BLOCK_TABLE,
  BLOCK_TREPPE_PLANKEN,
  BLOCK_TUER_HOLZ,
  BauVerlauf,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  META_TOP,
  VoxelWorldGrid,
  makeMeta,
  umkehrZellen,
  wendeBauZellenAn,
  type BauLeser,
  type VoxelDeltaTuple,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import {
  BauSitzung,
  bauSchutz,
  bauwerkzeugeEnabled,
  buildLevelOf,
  canFillWith,
  hasKloetzchenToolPermission,
  maxBlocksFor,
  nextBuildLevel,
  rightsOfLevel,
  selectionEdgeFor,
} from '../src/bauwerkzeuge';
import { KLOETZCHEN_HUD } from '../src/hud';
import {
  KLOETZCHEN_BAU_MAX,
  applyKloetzchenEvent,
  isValidKloetzchenEvent,
  isValidKloetzchenSnapshot,
  mergeKloetzchenSnapshot,
  snapshotFromKloetzchenDoc,
  type KloetzchenNetEvent,
} from '../src/net';
import { appendDeltaToDoc, createStarterKloetzchenDoc } from '../src/storage';

/** Freier Bauplatz hoch über dem Gelände (y = 24..31 ist überall Luft). */
const Y = 24;
function setup(full: (x: number, y: number, z: number) => boolean = () => false) {
  const grid = new VoxelWorldGrid('bauwerkzeuge-test', DEFAULT_VOXEL_WORLD_BOUNDS);
  const read: BauLeser = (x, y, z) => [grid.getBlock(x, y, z), grid.getMeta(x, y, z)];
  const deltas: VoxelDeltaTuple[] = [];
  const write = (x: number, y: number, z: number, block: number, meta: number) => {
    const res = grid.setBlock(x, y, z, block, meta);
    if (res) deltas.push(res.delta);
    return Boolean(res);
  };
  return { grid, read, write, deltas, schutz: bauSchutz(full) };
}

describe('Bauwerkzeuge im Klötzchenland (3.E, #1845)', () => {
  it('Schalter: standardmäßig an, aus mit ?bauen=0 oder gespeichert 0', () => {
    expect(bauwerkzeugeEnabled({ search: '', hash: '' }, null)).toBe(true);
    expect(bauwerkzeugeEnabled({ search: '?bauen=1', hash: '' }, null)).toBe(true);
    expect(bauwerkzeugeEnabled({ search: '', hash: '#/welt/kloetzchenland?bauen=1' }, null)).toBe(true);
    expect(bauwerkzeugeEnabled({ search: '', hash: '' }, '1')).toBe(true);
    expect(bauwerkzeugeEnabled({ search: '?bauen=0', hash: '' }, '1')).toBe(false);
  });

  it('Auswahl: zwei Ecken, im Raum höchstens 8 je Seite, allein 16', () => {
    expect(selectionEdgeFor(true)).toBe(8);
    expect(selectionEdgeFor(false)).toBe(16);
    expect(maxBlocksFor(true)).toBe(512);
    expect(maxBlocksFor(false)).toBe(4096);
    const s = new BauSitzung();
    expect(s.setzeEcke([0, Y, 0], BLOCK_STONE, true)).toContain('Ecke 1');
    expect(s.anzeige(true)).toEqual({ min: [0, Y, 0], max: [0, Y, 0] });
    expect(s.setzeEcke([20, Y + 2, -20], BLOCK_STONE, true)).toBe('Rahmen 8 × 3 × 8 (höchstens 8 je Seite).');
    expect(s.auswahl(true)).toEqual({ min: [0, Y, -7], max: [7, Y + 2, 0] });
    // Dritte Ecke beginnt neu.
    s.setzeEcke([3, Y, 3], 0, false);
    expect(s.auswahl(false)).toBeNull();
  });

  it('Füllen und Hülle mit Vorschau, kostenfrei, Spieltisch, Tür und volle Kiste bleiben', () => {
    const w = setup((x, y, z) => x === 2 && y === Y && z === 2);
    w.grid.setBlock(0, Y, 0, BLOCK_TABLE);
    w.grid.setBlock(1, Y, 0, BLOCK_TUER_HOLZ, makeMeta(0));
    w.grid.setBlock(2, Y, 2, BLOCK_KISTE);
    w.grid.setBlock(3, Y, 3, BLOCK_KISTE); // leere Kiste darf weg
    const s = new BauSitzung();
    s.setzeEcke([0, Y, 0], BLOCK_TABLE, false);
    s.setzeEcke([3, Y + 1, 3], BLOCK_AIR, false);
    s.werkzeug = 'fuellen';
    const plan = s.plane({ read: w.read, block: BLOCK_PLANKS, meta: 0, inRoom: false, schutz: w.schutz });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.vorhaben.zellen).toHaveLength(32 - 3);
    expect(plan.vorhaben.text).toBe('Füllt 29 Blöcke mit Planken.');
    expect(s.anzeige(false)).toEqual(plan.vorhaben.rahmen);
    s.werkzeug = 'huelle';
    const huelle = s.plane({ read: w.read, block: BLOCK_PLANKS, meta: 0, inRoom: false, schutz: w.schutz });
    // 4 × 2 × 4: jede Zelle liegt am Rand
    expect(huelle.ok && huelle.vorhaben.zellen.length).toBe(29);
    expect(canFillWith(BLOCK_TUER_HOLZ)).toBe(false);
    expect(canFillWith(BLOCK_KISTE)).toBe(false);
    expect(s.plane({ read: w.read, block: BLOCK_TUER_HOLZ, meta: 0, inRoom: false, schutz: w.schutz }).ok).toBe(false);
  });

  it('Leeren und Ersetzen (Art der ersten Ecke)', () => {
    const w = setup();
    for (let x = 0; x < 3; x += 1) w.grid.setBlock(x, Y, 0, x === 1 ? BLOCK_PLANKS : BLOCK_STONE);
    const s = new BauSitzung();
    s.setzeEcke([0, Y, 0], BLOCK_STONE, true);
    s.setzeEcke([2, Y, 0], BLOCK_STONE, true);
    s.werkzeug = 'ersetzen';
    const ersetzt = s.plane({ read: w.read, block: BLOCK_PLANKS, meta: 0, inRoom: true, schutz: w.schutz });
    expect(ersetzt.ok && ersetzt.vorhaben.text).toBe('Ersetzt 2 × Stein durch Planken.');
    s.werkzeug = 'leeren';
    const leer = s.plane({ read: w.read, block: BLOCK_PLANKS, meta: 0, inRoom: true, schutz: w.schutz });
    expect(leer.ok && leer.vorhaben.zellen.every((c) => c.block === BLOCK_AIR)).toBe(true);
    expect(leer.ok && leer.vorhaben.zellen).toHaveLength(3);
  });

  it('Kopieren, Drehen, Spiegeln und Einfügen nehmen den Zustand der Formblöcke mit', () => {
    const w = setup();
    w.grid.setBlock(0, Y, 0, BLOCK_STONE);
    w.grid.setBlock(1, Y, 0, BLOCK_TREPPE_PLANKEN, makeMeta(1, true));
    w.grid.setBlock(0, Y + 1, 0, BLOCK_TABLE); // Spieltisch wird nicht kopiert
    const s = new BauSitzung();
    s.setzeEcke([0, Y, 0], BLOCK_STONE, false);
    s.setzeEcke([1, Y + 1, 0], BLOCK_AIR, false);
    s.werkzeug = 'kopieren';
    const kopie = s.plane({ read: w.read, block: BLOCK_PLANKS, meta: 0, inRoom: false, schutz: w.schutz });
    expect(kopie.ok && kopie.vorhaben.text).toBe('Kopiert: 2 Blöcke.');
    expect(s.ablage?.bloecke).toHaveLength(2);
    expect(s.dreheAblage()).toBe('Kopie gedreht: 90°.');
    s.werkzeug = 'einfuegen';
    const einf = s.plane({ read: w.read, block: BLOCK_PLANKS, meta: 0, inRoom: false, schutz: w.schutz, ziel: [10, Y, 10] });
    expect(einf.ok).toBe(true);
    if (!einf.ok) return;
    const treppe = einf.vorhaben.zellen.find((c) => c.block === BLOCK_TREPPE_PLANKEN)!;
    expect(treppe.meta).toBe(makeMeta(2, true)); // Ost → Süd
    expect(einf.vorhaben.rahmen.max[2] - einf.vorhaben.rahmen.min[2]).toBe(1);
    expect(s.spiegeleAblage()).toBe('Kopie gespiegelt.');
    const gespiegelt = s.plane({ read: w.read, block: BLOCK_PLANKS, meta: 0, inRoom: false, schutz: w.schutz, ziel: [10, Y, 10] });
    // Gespiegelt wird links ↔ rechts in der Welt (x): die nach Süden steigende Treppe bleibt so.
    if (!gespiegelt.ok) throw new Error(gespiegelt.reason);
    expect(gespiegelt.vorhaben.zellen.find((c) => c.block === BLOCK_TREPPE_PLANKEN)!.meta).toBe(makeMeta(2, true));
    // Ungedreht wird aus der Treppe nach Osten eine nach Westen, und sie steht links vom Stein.
    s.viertel = 3;
    s.dreheAblage();
    expect(s.viertel).toBe(0);
    s.spiegeleAblage(); // die erste Spiegelung lief in z und änderte an dieser einreihigen Kopie nichts
    const ungedreht = s.plane({ read: w.read, block: BLOCK_PLANKS, meta: 0, inRoom: false, schutz: w.schutz, ziel: [10, Y, 10] });
    if (!ungedreht.ok) throw new Error(ungedreht.reason);
    const stair = ungedreht.vorhaben.zellen.find((c) => c.block === BLOCK_TREPPE_PLANKEN)!;
    const stone = ungedreht.vorhaben.zellen.find((c) => c.block === BLOCK_STONE)!;
    expect(stair.meta).toBe(makeMeta(3, true));
    expect(stair.x).toBeLessThan(stone.x);
    expect(META_TOP).toBe(4);
  });

  it('Rückgängig nimmt nur die eigenen, unberührten Blöcke zurück', () => {
    const w = setup();
    const verlauf = new BauVerlauf();
    const s = new BauSitzung();
    s.setzeEcke([0, Y, 0], BLOCK_AIR, true);
    s.setzeEcke([1, Y, 1], BLOCK_AIR, true);
    const plan = s.plane({ read: w.read, block: BLOCK_STONE, meta: 0, inRoom: true, schutz: w.schutz });
    if (!plan.ok) throw new Error(plan.reason);
    const done = wendeBauZellenAn(plan.vorhaben.zellen, w.read, w.write, { geschuetzt: w.schutz });
    verlauf.neu(done.geaendert);
    w.grid.setBlock(0, Y, 0, BLOCK_PLANKS); // jemand anderes
    const rueck = wendeBauZellenAn(umkehrZellen(verlauf.nimmRueckgaengig()!), w.read, w.write, { geschuetzt: w.schutz });
    expect(rueck).toMatchObject({ fremd: 1 });
    expect(w.grid.getBlock(0, Y, 0)).toBe(BLOCK_PLANKS);
    expect(w.grid.getBlock(1, Y, 1)).toBe(BLOCK_AIR);
  });

  it('Obergrenze: ein Vorgang über 512 Blöcke im Raum wird abgelehnt, allein bis 4096', () => {
    const w = setup();
    const s = new BauSitzung();
    s.ablage = { id: 'a', name: 'A', kategorie: 'eigene', groesse: [10, 1, 60], bloecke: Array.from({ length: 600 }, (_, i) => [i % 10, 0, Math.floor(i / 10), BLOCK_STONE] as const) };
    s.werkzeug = 'einfuegen';
    expect(s.plane({ read: w.read, block: BLOCK_STONE, meta: 0, inRoom: true, schutz: w.schutz, ziel: [0, Y, 0] })).toEqual({ ok: false, reason: 'Zu groß: höchstens 512 Blöcke auf einmal.' });
    expect(s.plane({ read: w.read, block: BLOCK_STONE, meta: 0, inRoom: false, schutz: w.schutz, ziel: [0, Y, 0] }).ok).toBe(true);
  });

  it('eine große Operation kommt als Stapel zu höchstens 64 vollständig bei einem Nachzügler an', () => {
    const w = setup();
    const s = new BauSitzung();
    s.setzeEcke([0, Y, 0], BLOCK_AIR, true);
    s.setzeEcke([7, Y + 7, 7], BLOCK_AIR, true);
    const plan = s.plane({ read: w.read, block: BLOCK_STONE, meta: 0, inRoom: true, schutz: w.schutz });
    if (!plan.ok) throw new Error(plan.reason);
    expect(plan.vorhaben.zellen).toHaveLength(512);
    wendeBauZellenAn(plan.vorhaben.zellen, w.read, w.write);
    let doc = createStarterKloetzchenDoc('bauwerkzeuge-test');
    for (let i = 0; i < w.deltas.length; i += KLOETZCHEN_BAU_MAX) {
      const ev: KloetzchenNetEvent = { type: 'bau', deltas: w.deltas.slice(i, i + KLOETZCHEN_BAU_MAX), by: 'gast', v: 2 };
      expect(isValidKloetzchenEvent(ev, 'gast', 'leitung', true)).toBe(true);
      doc = applyKloetzchenEvent(doc, ev, 'leitung');
    }
    const late = new VoxelWorldGrid('bauwerkzeuge-test', DEFAULT_VOXEL_WORLD_BOUNDS, doc.deltas);
    for (const c of plan.vorhaben.zellen) expect(late.getBlock(c.x, c.y, c.z)).toBe(BLOCK_STONE);
  });
});

describe('Bau-Rechte in drei Stufen (3.E, #1845)', () => {
  it('schauen → bauen → großbauen; ohne Schalter nur schauen ⇄ bauen', () => {
    expect(buildLevelOf({ allowGuestsBuild: false, guestTools: true })).toBe('schauen');
    expect(buildLevelOf({ allowGuestsBuild: true })).toBe('bauen');
    expect(buildLevelOf({ allowGuestsBuild: true, guestTools: true })).toBe('grossbauen');
    expect(nextBuildLevel('schauen', true)).toBe('bauen');
    expect(nextBuildLevel('bauen', true)).toBe('grossbauen');
    expect(nextBuildLevel('grossbauen', true)).toBe('schauen');
    expect(nextBuildLevel('bauen', false)).toBe('schauen');
    expect(rightsOfLevel('grossbauen')).toEqual({ allowGuestsBuild: true, guestTools: true });
  });

  it('Werkzeuge: allein und Raumleitung immer, Gäste standardmäßig nicht', () => {
    const doc = createStarterKloetzchenDoc('r');
    expect(doc.allowGuestsBuild).toBe(true);
    expect(hasKloetzchenToolPermission(doc, 'ich', null)).toBe(true);
    expect(hasKloetzchenToolPermission(doc, 'leitung', 'leitung')).toBe(true);
    expect(hasKloetzchenToolPermission(doc, 'gast', 'leitung')).toBe(false);
    expect(hasKloetzchenToolPermission({ allowGuestsBuild: true, guestTools: true }, 'gast', 'leitung')).toBe(true);
  });

  it('setRights trägt die Werkzeuge; Schnappschuss und Nachzügler übernehmen sie, ältere Stände setzen sie zurück', () => {
    let doc = createStarterKloetzchenDoc('r');
    const ev: KloetzchenNetEvent = { type: 'setRights', allowGuestsBuild: true, guestTools: true, by: 'leitung' };
    expect(isValidKloetzchenEvent(ev, 'leitung', 'leitung', true)).toBe(true);
    expect(isValidKloetzchenEvent(ev, 'gast', 'leitung', true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ev, guestTools: 'ja' }, 'leitung', 'leitung', true)).toBe(false);
    doc = applyKloetzchenEvent(doc, ev, 'leitung');
    expect(doc.guestTools).toBe(true);
    // Bauen hält das Recht fest.
    doc = appendDeltaToDoc(doc, [0, 1, 0, 0, BLOCK_STONE]);
    expect(doc.guestTools).toBe(true);
    const snap = snapshotFromKloetzchenDoc(doc);
    expect(snap.guestTools).toBe(true);
    expect(isValidKloetzchenSnapshot(snap)).toBe(true);
    expect(mergeKloetzchenSnapshot(createStarterKloetzchenDoc('r'), snap).guestTools).toBe(true);
    // Ein älterer Stand ohne Feld: nur noch „bauen“.
    doc = applyKloetzchenEvent(doc, { type: 'setRights', allowGuestsBuild: true, by: 'leitung' }, 'leitung');
    expect(doc.guestTools).toBeUndefined();
    expect(snapshotFromKloetzchenDoc(doc).guestTools).toBeUndefined();
  });
});

describe('HUD im Modus „Großbauen“ (3.E, #1845)', () => {
  for (const check of hudContractChecks(KLOETZCHEN_HUD, { world: 'kloetzchenland' })) it(check.name, check.run);

  it('Tastatur und Controller: keine Doppelbelegung, Setzen bleibt auf R und LT', () => {
    const key = bindingsFor(KLOETZCHEN_HUD, 'werkzeuge', 'keyboard');
    const pad = bindingsFor(KLOETZCHEN_HUD, 'werkzeuge', 'gamepad');
    expect(key.find((b) => b.input === 'key:KeyN')?.action).toBe('werkzeug');
    expect(key.find((b) => b.input === 'key:KeyL')?.action).toBe('ausfuehren');
    expect(key.find((b) => b.input === 'key:KeyU')?.action).toBe('rueckgaengig');
    expect(key.find((b) => b.input === 'key:KeyR')?.action).toBe('secondary');
    expect(pad.find((b) => b.input === 'pad:dpad-down')?.action).toBe('werkzeug');
    expect(pad.find((b) => b.input === 'pad:dpad-right')?.action).toBe('ausfuehren');
    expect(pad.find((b) => b.input === 'pad:dpad-left')?.action).toBe('rueckgaengig');
    expect(pad.find((b) => b.input === 'pad:b')?.action).toBe('aufheben');
    expect(pad.find((b) => b.input === 'pad:lt')?.action).toBe('secondary');
    for (const list of [key, pad]) {
      const inputs = list.map((b) => b.input);
      expect(new Set(inputs).size, inputs.join()).toBe(inputs.length);
    }
    // In Laufen und Bauen gilt die einheitliche Grundbelegung: Select Karte, LT Benutzen (Großbauen behält LT als Setzen).
    expect(bindingsFor(KLOETZCHEN_HUD, 'bauen', 'gamepad').find((b) => b.input === 'pad:dpad-left')?.action).toBe('drehen');
    expect(bindingsFor(KLOETZCHEN_HUD, 'laufen', 'gamepad').find((b) => b.input === 'pad:select')?.action).toBe('map');
    expect(bindingsFor(KLOETZCHEN_HUD, 'laufen', 'gamepad').find((b) => b.input === 'pad:lt')?.action).toBe('benutzen');
    expect(KLOETZCHEN_HUD.modes.find((m) => m.id === 'werkzeuge')?.touchActions).toEqual(['jump', 'secondary', 'use']);
  });
});

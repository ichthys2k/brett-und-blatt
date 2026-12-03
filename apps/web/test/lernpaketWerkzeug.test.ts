import { addClassPack, addClassTool, classSchoolView, classView, createClass, findClassTool, joinClass, pruneClassTools, removeClassTool, setLead, toolPackWindow, toolPutPack, classToolView, type ClassState } from '@brett-und-blatt/online';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
import { buildPack } from '../../cli/src/lernpaket-bauen';
import { parseAccess, parseArgs, parseWhen, randomText, sealBytes, shareId as cliShareId } from '../../cli/src/lernpaket-core.mjs';
import { importApkg } from '../src/lib/ankiPackage';
import { newClassTool } from '../src/lib/classTool';
import { openBytes, shareId } from '../src/lib/passShareCore';

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({ default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm') }));

const NOW = Date.UTC(2026, 11, 3, 8);
const LEAD = 'a'.repeat(32);
const KID = 'b'.repeat(32);
const HASH = 'c'.repeat(64);
const KEY = 'k'.repeat(43);

function classWithTool(): ClassState {
  const state = createClass('x', 'Klasse 6c', { token: LEAD, name: 'Lehrkraft' }, NOW) as ClassState;
  joinClass(state, { token: KID, name: 'Fuchs' }, NOW);
  expect(addClassTool(state, LEAD, { label: 'Schreibtisch', hash: HASH }, NOW)).toEqual({ ok: true });
  return state;
}

describe('Werkzeug-Zugang einer Klasse (#1145)', () => {
  it('nur die Leitung legt an; Mitglieder und Schule sehen nichts davon, die Leitung nie den Prüfwert', () => {
    const state = classWithTool();
    expect(addClassTool(state, KID, { label: 'x', hash: 'd'.repeat(64) }, NOW)).toHaveProperty('error');
    expect(addClassTool(state, LEAD, { label: 'x', hash: 'kurz' }, NOW)).toHaveProperty('error');
    expect(classView(state, KID, NOW).tools).toBeUndefined();
    expect(classView(state, LEAD, NOW).tools).toMatchObject([{ label: 'Schreibtisch', by: 'Lehrkraft' }]);
    expect(JSON.stringify([classView(state, LEAD, NOW), classSchoolView(state)])).not.toContain(HASH);
    for (const h of ['d', 'e']) expect(addClassTool(state, LEAD, { label: h, hash: h.repeat(64) }, NOW)).toEqual({ ok: true });
    expect(addClassTool(state, LEAD, { label: 'zu viel', hash: 'f'.repeat(64) }, NOW)).toHaveProperty('error');
  });

  it('legt Pakete mit Fenster ein, sieht keine Schlüssel und rührt fremde Pakete nicht an', () => {
    const state = classWithTool();
    const tool = findClassTool(state, HASH)!;
    addClassPack(state, LEAD, { name: 'Von Hand', key: 'h'.repeat(43) }, NOW);
    const added = toolPutPack(state, tool, { name: 'Brüche', key: KEY, until: NOW + 86_400_000 }, NOW);
    expect(added).toHaveProperty('id');
    const id = (added as { id: string }).id;
    const view = classToolView(state, tool, NOW);
    expect(view.packs.map((p) => [p.name, p.own, p.phase])).toEqual([['Von Hand', false, 'visible'], ['Brüche', true, 'visible']]);
    expect(JSON.stringify(view)).not.toContain(KEY);
    expect(classView(state, KID, NOW + 2 * 86_400_000).packs.map((p) => p.name)).toEqual(['Von Hand']);
    expect(toolPackWindow(state, tool, state.packs![0]!.id, { until: NOW + 1000 }, NOW)).toHaveProperty('error');
    expect(toolPutPack(state, tool, { name: 'Übernahme', key: 'h'.repeat(43) }, NOW)).toHaveProperty('error');
    expect(toolPackWindow(state, tool, id, { from: null, until: null }, NOW)).toEqual({ ok: true });
  });

  it('ein ungültiges Fenster legt gar nichts an', () => {
    const state = classWithTool();
    const tool = findClassTool(state, HASH)!;
    expect(toolPutPack(state, tool, { name: 'Alt', key: KEY, until: NOW - 1 }, NOW)).toHaveProperty('error');
    expect(state.packs ?? []).toHaveLength(0);
  });

  it('Widerruf und Verlust der Leitung beenden den Zugang endgültig', () => {
    const state = classWithTool();
    expect(removeClassTool(state, KID, state.tools![0]!.id)).toHaveProperty('error');
    const kid = state.members[KID]!;
    setLead(state, LEAD, kid.id, true);
    setLead(state, KID, state.members[LEAD]!.id, false);
    expect(findClassTool(state, HASH)).toBeNull();
    pruneClassTools(state);
    setLead(state, KID, state.members[LEAD]!.id, true);
    expect(findClassTool(state, HASH)).toBeNull();
  });
});

describe('Befehl lernpaket (#1145)', () => {
  it('der Zugangscode aus der Web-App passt zum Befehl', async () => {
    const tool = await newClassTool('🐶🐱🦊🐻🐸🐧');
    const access = parseAccess(` ${tool.access} `);
    expect(access.code).toBe('🐶🐱🦊🐻🐸🐧');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(access.secret));
    expect(Buffer.from(digest).toString('hex')).toBe(tool.hash);
    expect(() => parseAccess('quatsch')).toThrow(/Zugangscode/);
  });
  it('verschlüsselt so, dass die Web-App es öffnet', async () => {
    const key = randomText();
    expect(await cliShareId(key)).toBe(await shareId(key));
    const plain = new Uint8Array([80, 75, 3, 4, 5]);
    expect(await openBytes(key, await sealBytes(key, plain))).toEqual(plain);
  });
  it('liest Zeiten in Ortszeit; ein Tag als Ende zählt ganz', () => {
    expect(parseWhen('2026-12-11T08:00', 'until')).toBe(new Date(2026, 11, 11, 8).getTime());
    expect(parseWhen('2026-12-11', 'from')).toBe(new Date(2026, 11, 11).getTime());
    expect(parseWhen('2026-12-11', 'until')).toBe(new Date(2026, 11, 12).getTime());
    expect(() => parseWhen('2026-02-30', 'from')).toThrow();
    expect(() => parseWhen('morgen', 'from')).toThrow();
    expect(() => parseArgs(['hochladen', '--unsinn', 'x'])).toThrow();
  });
  it('baut aus geprüften Karten ein Anki-Paket und meldet Rechenfehler', async () => {
    const json = JSON.stringify({ pair: [{ vorderseite: '7 · 8', rueckseite: '54' }], cloze: [{ text: '{{c1::Berlin}} ist die Hauptstadt.', zusatz: '' }] });
    const pack = await buildPack(json, 'Probe');
    expect(pack.cards).toHaveLength(2);
    expect(pack.cards.filter((c) => c.warning)).toHaveLength(1);
    expect((await importApkg(pack.bytes)).collection.notes).toHaveLength(2);
  });
});

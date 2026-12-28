/// <reference types="vite/client" />
import { PRESSURE_WORDS } from '@brett-und-blatt/quests';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BINDINGS,
  HUD_PRESSURE_WORDS,
  INPUT_DEVICES,
  POUCH_MAX,
  addStacks,
  applyEnvelope,
  applyIntent,
  baseOf,
  beutelToContainer,
  bindingsFor,
  canCraft,
  containerToBeutel,
  countOf,
  craft,
  createContainer,
  createIntentSession,
  emptyInventoryBook,
  freeSpaceFor,
  half,
  hintFor,
  hudContractChecks,
  PAD_EXCEPTIONS,
  WORLD_SENDER,
  setHudSoundSink,
  type HudSound,
  padCoreProblems,
  padKeyRows,
  inputLabel,
  inventoryBalance,
  inventoryScope,
  isReservedInput,
  mergeInventoryBooks,
  mergeStacks,
  moveStack,
  quickTransfer,
  recordInventoryChange,
  removeItems,
  resolveHotbar,
  sameInventoryBook,
  sanitizeInventoryBook,
  sortContainer,
  splitStack,
  type Container,
  type Containers,
  type HudIntent,
  type HudSpec,
  type IntentEnvelope,
  type ItemStack,
  DEFAULT_LAYOUTS,
  HUD_MIN_TARGET,
  LAYOUT_PROBES,
  hudForm,
  layoutFor,
  layoutProblems,
  layoutShapeProblems,
  placeWidgets,
  HUD_PREFS_KEY,
  HUD_TV_SAFE,
  KEY_LEGEND_MAX,
  PAD_INPUTS,
  RADIAL_MIN_RADIUS,
  THUMB_RADIUS,
  hudSizeFactor,
  legendEntries,
  mirrorLayout,
  parseHudPrefs,
  radialLayout,
  thumbCluster,
  thumbProblems,
} from '../src/light';

const nodeFs = (
  globalThis as unknown as {
    process: {
      getBuiltinModule(name: 'node:fs'): {
        readdirSync(path: URL): string[];
        readFileSync(path: URL, encoding: 'utf8'): string;
      };
    };
  }
).process.getBuiltinModule('node:fs');

/** Probe im Stil eines Rollenspiels: Beutel mit festen Plätzen, Ausrüstung mit Filter, Leiste aus echten Plätzen. */
const spec: HudSpec = {
  world: 'probe',
  items: [
    { id: 'holz', name: 'Holz', category: 'stoffe', icon: { kind: 'swatch', color: '#9b6d3f' }, maxStack: 10 },
    { id: 'stein', name: 'Stein', category: 'stoffe', icon: { kind: 'swatch', color: '#8b9097' }, maxStack: 10 },
    { id: 'planken', name: 'Planken', category: 'stoffe', icon: { kind: 'swatch', color: '#c28f58' }, maxStack: 10 },
    { id: 'schaufel', name: 'Schaufel', category: 'werkzeug', icon: { kind: 'glyph', name: 'werkzeug' }, maxStack: 1, tags: ['werkzeug'], use: 'use' },
    { id: 'brief', name: 'Brief an Oma', category: 'auftrag', icon: { kind: 'glyph', name: 'brief-eingang' }, maxStack: 1, keep: true },
    { id: 'farbe', name: 'Farbe', category: 'stoffe', icon: { kind: 'swatch', color: '#c00' }, maxStack: 5 },
  ],
  categories: [
    { id: 'werkzeug', label: 'Werkzeug' },
    { id: 'stoffe', label: 'Stoffe' },
    { id: 'auftrag', label: 'Aufträge' },
  ],
  containers: [
    { id: 'beutel', label: 'Beutel', form: 'grid', size: 6, authority: 'local' },
    { id: 'ausruestung', label: 'Ausrüstung', form: 'grid', size: 2, accepts: ['werkzeug'], authority: 'local' },
    { id: 'vorrat', label: 'Vorrat', form: 'pouch', size: 0, authority: 'local' },
  ],
  hotbars: [
    {
      id: 'leiste',
      label: 'Leiste',
      slots: [
        { kind: 'real', ref: { container: 'beutel', index: 0 } },
        { kind: 'real', ref: { container: 'beutel', index: 1 } },
        { kind: 'item', item: 'holz' },
        { kind: 'action', action: 'bag' },
        null,
      ],
      counts: ['beutel', 'vorrat'],
      editable: true,
    },
  ],
  recipes: [{ id: 'planken', name: 'Planken', needs: [{ item: 'holz', count: 2 }], makes: [{ item: 'planken', count: 3 }] }],
  actions: [
    { id: 'use', label: 'Benutzen', verb: 'Benutzen', icon: { kind: 'glyph', name: 'hand' }, group: 'use', worldInput: 'primary' },
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use', worldInput: 'jump' },
    { id: 'bag', label: 'Beutel', verb: 'Beutel', icon: { kind: 'glyph', name: 'rucksack' }, group: 'inventory' },
  ],
  bindings: [],
  modes: [{ id: 'laufen', label: 'Laufen', hotbar: 'leiste', touchActions: ['use'], pointer: 'locked', crosshair: 'dot', dpad: 'move' }],
  widgets: ['hotbar', 'bagButton', 'touchActions', 'menuButton'],
  menu: { sections: ['back', 'layout'] },
  transfer: [
    { from: 'beutel', to: ['ausruestung', 'vorrat'] },
    { from: '*', to: ['beutel'] },
  ],
  allowDrop: true,
};
const defs = spec.items;
const me = { kind: 'player' as const, id: 'p0' };

function fresh(): Record<string, Container> {
  const out: Record<string, Container> = {};
  for (const d of spec.containers) out[d.id] = createContainer(d, me);
  return out;
}

function withSlots(containers: Record<string, Container>, id: string, slots: (ItemStack | null)[]): Record<string, Container> {
  const c = containers[id]!;
  const filled = c.form === 'grid' ? [...slots, ...Array.from({ length: c.slots.length - slots.length }, () => null)] : slots;
  return { ...containers, [id]: { ...c, slots: filled } };
}

const env = (intent: HudIntent, seq = 1, base: Record<string, number> = {}): IntentEnvelope => ({ seq, by: 'p0', base, intent });

describe('Behälter (Abschnitt 2.6)', () => {
  it('createContainer und freeSpaceFor', () => {
    const c = fresh();
    expect(c.beutel!.slots).toHaveLength(6);
    expect(c.vorrat!.slots).toEqual([]);
    expect(freeSpaceFor(c.beutel!, defs, 'holz')).toBe(60);
    expect(freeSpaceFor(c.ausruestung!, defs, 'holz')).toBe(0);
    expect(freeSpaceFor(c.ausruestung!, defs, 'schaufel')).toBe(2);
    expect(freeSpaceFor(c.vorrat!, defs, 'holz')).toBe(POUCH_MAX);
  });

  it('addStacks füllt erst angebrochene Stapel, dann leere Plätze, und gibt den Rest zurück', () => {
    const c = withSlots(fresh(), 'beutel', [null, { item: 'holz', count: 8 }]);
    const r = addStacks([c.beutel!], defs, [{ item: 'holz', count: 5 }]);
    expect(r.containers[0]!.slots.slice(0, 2)).toEqual([{ item: 'holz', count: 3 }, { item: 'holz', count: 10 }]);
    expect(r.rest).toEqual([]);
    expect(r.containers[0]!.rev).toBe(1);
    const big = addStacks([c.beutel!], defs, [{ item: 'stein', count: 70 }]);
    expect(big.rest).toEqual([{ item: 'stein', count: 20 }]);
    const all = addStacks([c.beutel!], defs, [{ item: 'stein', count: 70 }], { all: true });
    expect(all.containers[0]).toBe(c.beutel);
  });

  it('Stapel mit anderem Zustand verschmelzen nicht', () => {
    const c = withSlots(fresh(), 'beutel', [{ item: 'farbe', count: 1, state: { ton: 'rot' } }]);
    const r = addStacks([c.beutel!], defs, [{ item: 'farbe', count: 1, state: { ton: 'blau' } }, { item: 'farbe', count: 1, state: { ton: 'rot' } }]);
    expect(r.containers[0]!.slots.slice(0, 2)).toEqual([
      { item: 'farbe', count: 2, state: { ton: 'rot' } },
      { item: 'farbe', count: 1, state: { ton: 'blau' } },
    ]);
  });

  it('removeItems nimmt vom letzten Platz zuerst; null bei zu wenig', () => {
    const c = withSlots(fresh(), 'beutel', [{ item: 'holz', count: 4 }, null, { item: 'holz', count: 2 }]);
    const r = removeItems([c.beutel!], 'holz', 3)!;
    expect(r[0]!.slots.slice(0, 3)).toEqual([{ item: 'holz', count: 3 }, null, null]);
    expect(removeItems([c.beutel!], 'holz', 7)).toBeNull();
  });

  it('moveStack: ablegen, verschmelzen mit Rest, tauschen, Teilmenge auf fremde Art abgelehnt', () => {
    let c: Containers = withSlots(fresh(), 'beutel', [{ item: 'holz', count: 7 }, { item: 'holz', count: 6 }, { item: 'stein', count: 2 }]);
    const merge = moveStack(c, defs, { container: 'beutel', index: 0 }, { container: 'beutel', index: 1 });
    expect(merge.ok && merge.containers.beutel!.slots.slice(0, 2)).toEqual([{ item: 'holz', count: 3 }, { item: 'holz', count: 10 }]);
    const swap = moveStack(c, defs, { container: 'beutel', index: 0 }, { container: 'beutel', index: 2 });
    expect(swap.ok && swap.containers.beutel!.slots.slice(0, 3)).toEqual([{ item: 'stein', count: 2 }, { item: 'holz', count: 6 }, { item: 'holz', count: 7 }]);
    expect(moveStack(c, defs, { container: 'beutel', index: 0 }, { container: 'beutel', index: 2 }, 3)).toEqual({ ok: false, reason: 'full' });
    const place = moveStack(c, defs, { container: 'beutel', index: 0 }, { container: 'beutel', index: 5 }, 2);
    expect(place.ok && place.containers.beutel!.slots[5]).toEqual({ item: 'holz', count: 2 });
    expect(moveStack(c, defs, { container: 'beutel', index: 4 }, { container: 'beutel', index: 5 })).toEqual({ ok: false, reason: 'empty' });
    expect(moveStack(c, defs, { container: 'beutel', index: 0 }, { container: 'ausruestung', index: 0 })).toEqual({ ok: false, reason: 'filter' });
    c = withSlots(c, 'beutel', [{ item: 'schaufel', count: 1 }]);
    expect(moveStack(c, defs, { container: 'beutel', index: 0 }, { container: 'ausruestung', index: 1 }).ok).toBe(true);
  });

  it('maxStack 1 stapelt nie', () => {
    const c = withSlots(fresh(), 'beutel', [{ item: 'schaufel', count: 1 }, { item: 'schaufel', count: 1 }]);
    expect(moveStack(c, defs, { container: 'beutel', index: 0 }, { container: 'beutel', index: 1 })).toEqual({ ok: false, reason: 'full' });
  });

  it('Zählbeutel: nach Art, sortiert, ohne Lücken; aus dem Beutel in feste Plätze', () => {
    let c: Containers = withSlots(fresh(), 'vorrat', [{ item: 'planken', count: 3 }, { item: 'holz', count: 50 }]);
    c = { ...c, vorrat: sortContainer(c.vorrat!, defs, spec) };
    expect(c.vorrat!.slots.map((s) => s!.item)).toEqual(['holz', 'planken']);
    const out = moveStack(c, defs, { container: 'vorrat', index: 0 }, { container: 'beutel', index: 0 });
    // Aus dem Zählbeutel kommen höchstens maxStack Stück auf einen festen Platz; der Rest bleibt im Beutel.
    expect(out.ok && out.containers.beutel!.slots[0]).toEqual({ item: 'holz', count: 10 });
    expect(out.ok && countOf([out.containers.vorrat!], 'holz')).toBe(40);
    const back = moveStack(out.ok ? out.containers : c, defs, { container: 'beutel', index: 0 }, { container: 'vorrat', index: 99 });
    expect(back.ok && countOf([back.containers.vorrat!], 'holz')).toBe(50);
  });

  it('splitStack, half und mergeStacks', () => {
    expect(splitStack({ item: 'holz', count: 5 }, 2)).toEqual([{ item: 'holz', count: 3 }, { item: 'holz', count: 2 }]);
    expect(splitStack({ item: 'holz', count: 5 }, 5)).toBeNull();
    expect(half(5)).toBe(3);
    expect(mergeStacks({ item: 'holz', count: 8 }, { item: 'holz', count: 5 }, 10)).toEqual([{ item: 'holz', count: 10 }, { item: 'holz', count: 3 }]);
    expect(mergeStacks({ item: 'holz', count: 1 }, { item: 'stein', count: 1 }, 10)).toBeNull();
  });

  it('quickTransfer folgt spec.transfer; Rest bleibt liegen', () => {
    const c = withSlots(fresh(), 'beutel', [{ item: 'schaufel', count: 1 }, { item: 'holz', count: 9 }]);
    const tool = quickTransfer(c, defs, spec, { container: 'beutel', index: 0 });
    expect(tool.ok && tool.containers.ausruestung!.slots[0]).toEqual({ item: 'schaufel', count: 1 });
    const wood = quickTransfer(c, defs, spec, { container: 'beutel', index: 1 }, 4);
    expect(wood.ok && wood.containers.vorrat!.slots).toEqual([{ item: 'holz', count: 4 }]);
    expect(wood.ok && wood.containers.beutel!.slots[1]).toEqual({ item: 'holz', count: 5 });
    expect(quickTransfer(c, defs, { transfer: [] }, { container: 'beutel', index: 1 })).toEqual({ ok: false, reason: 'forbidden' });
  });

  it('Auftragsgegenstände (keep) bleiben beim Spieler und werden nie verbraucht', () => {
    const c = withSlots(fresh(), 'beutel', [{ item: 'brief', count: 1 }]);
    expect(applyIntent(c, defs, spec, env({ type: 'drop', from: { container: 'beutel', index: 0 }, count: 1 }))).toEqual({ ok: false, reason: 'kept' });
    expect(applyIntent(c, defs, spec, env({ type: 'consume', from: ['beutel'], item: 'brief', count: 1, reason: 'x' }))).toEqual({ ok: false, reason: 'kept' });
    const world: Containers = { ...c, truhe: { ...createContainer({ id: 'truhe', label: 'Truhe', form: 'grid', size: 2, authority: 'host' }, { kind: 'world' }) } };
    expect(moveStack(world, defs, { container: 'beutel', index: 0 }, { container: 'truhe', index: 0 })).toEqual({ ok: false, reason: 'kept' });
  });

  it('sortContainer verschmilzt und ordnet nach Kategorie, dann Reihenfolge', () => {
    const c = withSlots(fresh(), 'beutel', [{ item: 'stein', count: 3 }, null, { item: 'schaufel', count: 1 }, { item: 'stein', count: 9 }, { item: 'holz', count: 1 }]);
    expect(sortContainer(c.beutel!, defs, spec).slots).toEqual([
      { item: 'schaufel', count: 1 },
      { item: 'holz', count: 1 },
      { item: 'stein', count: 10 },
      { item: 'stein', count: 2 },
      null,
      null,
    ]);
  });
});

describe('Rezepte', () => {
  it('canCraft und craft: alles oder nichts', () => {
    const c = withSlots(fresh(), 'beutel', [{ item: 'holz', count: 4 }]);
    const r = spec.recipes![0]!;
    expect(canCraft(c, ['beutel'], r, 2)).toBe(true);
    expect(canCraft(c, ['beutel'], r, 3)).toBe(false);
    const ok = craft(c, defs, r, 2, ['beutel'], 'beutel');
    expect(ok.ok && countOf(ok.containers, 'planken')).toBe(6);
    expect(ok.ok && countOf(ok.containers, 'holz')).toBe(0);
    const full = withSlots(fresh(), 'ausruestung', []);
    expect(craft(full, defs, r, 1, ['beutel'], 'ausruestung')).toEqual({ ok: false, reason: 'missing' });
    const noRoom = withSlots(fresh(), 'beutel', [{ item: 'holz', count: 2 }, { item: 'stein', count: 10 }, { item: 'stein', count: 10 }, { item: 'stein', count: 10 }, { item: 'stein', count: 10 }, { item: 'stein', count: 10 }]);
    expect(craft(noRoom, defs, r, 1, ['beutel'], 'ausruestung')).toEqual({ ok: false, reason: 'full' });
    expect(craft(withSlots(fresh(), 'beutel', [{ item: 'holz', count: 2 }]), defs, { ...r, station: 'werkbank' }, 1, ['beutel'], 'beutel')).toEqual({ ok: false, reason: 'forbidden' });
  });
});

describe('Zugvorschläge (Abschnitt 2.5)', () => {
  it('grant, consume, craft und drop melden Ereignisse; rev zählt je Vorschlag um eins', () => {
    const c = fresh();
    const g = applyIntent(c, defs, spec, env({ type: 'grant', to: ['beutel'], stacks: [{ item: 'holz', count: 15 }], reason: 'fund' }));
    expect(g.ok && g.events).toEqual([{ kind: 'gained', item: 'holz', count: 15 }]);
    expect(g.ok && g.containers.beutel!.rev).toBe(1);
    const k = applyIntent(g.ok ? g.containers : c, defs, spec, env({ type: 'craft', recipe: 'planken', times: 2, from: ['beutel'], to: 'beutel' }));
    expect(k.ok && k.containers.beutel!.rev).toBe(2);
    expect(k.ok && k.events.at(-1)).toEqual({ kind: 'crafted', recipe: 'planken', times: 2 });
    expect(applyIntent(c, defs, spec, env({ type: 'consume', from: ['beutel'], item: 'holz', count: 1, reason: 'x' }))).toEqual({ ok: false, reason: 'missing' });
    expect(applyIntent(c, defs, spec, env({ type: 'cancelCraft', job: 1 }))).toEqual({ ok: false, reason: 'unknown' });
    expect(applyIntent(c, defs, { ...spec, allowDrop: false }, env({ type: 'drop', from: { container: 'beutel', index: 0 }, count: 1 }))).toEqual({ ok: false, reason: 'forbidden' });
  });

  it('veralteter Stand: passt der Vorschlag nicht mehr, heißt die Ablehnung stale', () => {
    const c = withSlots(fresh(), 'beutel', [{ item: 'holz', count: 1 }]);
    const base = baseOf(c);
    const after = applyIntent(c, defs, spec, env({ type: 'consume', from: ['beutel'], item: 'holz', count: 1, reason: 'x' }));
    expect(after.ok).toBe(true);
    const late = applyIntent(after.ok ? after.containers : c, defs, spec, env({ type: 'move', from: { container: 'beutel', index: 0 }, to: { container: 'beutel', index: 1 } }, 2, base));
    expect(late).toEqual({ ok: false, reason: 'stale' });
  });

  it('doppelte Umschläge wirken einmal', () => {
    const s0 = createIntentSession(fresh());
    const e = env({ type: 'grant', to: ['beutel'], stacks: [{ item: 'holz', count: 3 }], reason: 'fund' });
    const s1 = applyEnvelope(s0, defs, spec, e).session;
    const s2 = applyEnvelope(s1, defs, spec, e);
    expect(s2.result).toEqual({ ok: false, reason: 'stale' });
    expect(countOf(s2.session.containers, 'holz')).toBe(3);
  });
});

describe('Belegung und Leiste', () => {
  it('bindingsFor: Grundbelegung nur für geführte Aktionen; eigene Eingabe ersetzt die Grundbelegung', () => {
    const keys = bindingsFor(spec, 'laufen', 'keyboard');
    expect(keys.map((b) => b.input).sort()).toEqual(['key:Enter', 'key:KeyB', 'key:KeyF', 'key:Space']);
    const own = bindingsFor({ ...spec, bindings: [{ action: 'jump', device: 'keyboard', input: 'key:KeyF' }] }, 'laufen', 'keyboard');
    expect(own.filter((b) => b.input === 'key:KeyF').map((b) => b.action)).toEqual(['jump']);
  });

  it('hintFor liefert für jede Aktion und jedes Gerät einen Text', () => {
    for (const a of spec.actions) for (const d of INPUT_DEVICES) expect(hintFor(spec, a.id, d)).not.toBe('');
    expect(hintFor(spec, 'use', 'mouse')).toBe('Linksklick');
    expect(hintFor(spec, 'use', 'gamepad')).toBe('Drücke RT');
    expect(hintFor(spec, 'jump', 'keyboard')).toBe('Drücke Leertaste');
    expect(inputLabel('pad:dpad-up')).toBe('Steuerkreuz hoch');
  });

  it('Seite „Tasten“: Controller-Belegung der Welt aus der HudSpec, Ducken nur in Welten, die es kennen (#1964)', () => {
    const rows = padKeyRows({ ...spec, crouch: true }, spec.modes[0]!.id);
    const text = rows.map((r) => `${r.key}: ${r.verb}`);
    expect(text).toContain('Start: Weltmenü');
    expect(text).toContain('A: Springen');
    expect(text.some((t) => t.startsWith('B: Ducken'))).toBe(true);
    expect(padKeyRows(spec, spec.modes[0]!.id).find((r) => r.key === 'B')?.verb).toBe('Zurück (in Fenstern)');
    // Anlass-Aktionen laufen am Controller über LT.
    const withContext: HudSpec = { ...spec, actions: [...spec.actions.filter((a) => a.id !== 'secondary'), { id: 'secondary', label: 'Setzen', verb: 'Setzen', icon: { kind: 'glyph', name: 'mauer' }, group: 'build', worldInput: 'secondary' }, { id: 'benutzen', label: 'Benutzen', verb: 'Benutzen', icon: { kind: 'glyph', name: 'hand' }, group: 'use', prompt: true }, { id: 'tisch', label: 'Tischspiel öffnen', verb: 'Tischspiel', icon: { kind: 'glyph', name: 'wuerfel' }, group: 'social', prompt: true }] };
    expect(hintFor(withContext, 'tisch', 'gamepad')).toBe('Drücke LT, wenn „Tischspiel öffnen“ im Ereignisband steht');
    expect(bindingsFor(withContext, spec.modes[0]!.id, 'gamepad').filter((b) => b.input === 'pad:lt').map((b) => b.action)).toEqual(['benutzen']);
    // Ein Modus mit `noContext` behält LT als Sekundär.
    const noCtx: HudSpec = { ...withContext, modes: withContext.modes.map((m) => ({ ...m, noContext: true })) };
    expect(bindingsFor(noCtx, noCtx.modes[0]!.id, 'gamepad').filter((b) => b.input === 'pad:lt').map((b) => b.action)).toEqual(['secondary']);
  });

  it('Grundbelegung am Controller: Abweichungen brauchen einen Eintrag mit Begründung (#1964)', () => {
    const bad: HudSpec = { ...spec, bindings: [...spec.bindings, { action: 'use', device: 'gamepad', input: 'pad:b' }] };
    expect(padCoreProblems(bad).join()).toContain('B gehört in allen Welten');
    expect(padCoreProblems(bad, [{ world: bad.world, mode: bad.modes[0]!.id, input: 'pad:b', action: 'use', why: 'Test' }])).toEqual([]);
    for (const e of PAD_EXCEPTIONS) expect(e.why.length, `${e.world} ${e.input}`).toBeGreaterThan(20);
  });

  it('Grundbelegung: keine Eingabe doppelt, keine Plattform-Taste', () => {
    for (const d of INPUT_DEVICES) {
      const inputs = DEFAULT_BINDINGS.filter((b) => b.device === d).map((b) => `${b.input}|${b.gesture ?? 'press'}`);
      // LT trägt zwei Bindungen: Sekundär (Setzen) und die Kontexttaste „Benutzen“; `bindingsFor` lässt je Modus nur eine gelten.
      expect(new Set(inputs.filter((i) => !i.startsWith('pad:lt|'))).size, d).toBe(inputs.filter((i) => !i.startsWith('pad:lt|')).length);
    }
    expect(DEFAULT_BINDINGS.some((b) => isReservedInput(b.input))).toBe(false);
    expect(isReservedInput('key:Escape')).toBe(true);
    expect(isReservedInput('key:KeyI')).toBe(true);
    expect(isReservedInput('key:F5')).toBe(true);
    expect(isReservedInput('key:KeyB')).toBe(false);
  });

  it('resolveHotbar: echte, virtuelle und leere Plätze mit Vorleser-Text', () => {
    const c = withSlots(withSlots(fresh(), 'beutel', [{ item: 'holz', count: 2 }]), 'vorrat', [{ item: 'holz', count: 5 }]);
    const slots = resolveHotbar(spec.hotbars[0]!, c, defs, spec.actions);
    expect(slots.map((s) => s.speech)).toEqual(['Platz 1: Holz, 2 Stück', 'Platz 2: leer', 'Platz 3: Holz, 7 Stück', 'Platz 4: Beutel', 'Platz 5: leer']);
    expect(slots[1]!.disabled).toBe(true);
  });
});

describe('Brücke zum Zählbeutel', () => {
  it('beutelToContainer und containerToBeutel', () => {
    const c = beutelToContainer({ planken: 2, holz: 3, stein: 0, x: -1 }, defs);
    expect(c.slots).toEqual([{ item: 'holz', count: 3 }, { item: 'planken', count: 2 }]);
    expect(containerToBeutel(c)).toEqual({ holz: 3, planken: 2 });
    expect(containerToBeutel({ ...c, slots: [] }, { holz: 3 })).toEqual({ holz: 0 });
    expect(beutelToContainer({ holz: 1e9 }, defs).slots[0]!.count).toBe(POUCH_MAX);
  });
});

describe('Inventarbuch des Pass-Blocks „inventar“', () => {
  it('gemeinsame Kennungen liegen im Bereich „gemeinsam“, alles andere je Welt', () => {
    expect(inventoryScope('kloetzchenland', 'holz')).toBe('gemeinsam');
    expect(inventoryScope('kloetzchenland', 'fachwerk')).toBe('kloetzchenland');
  });

  it('Funde auf zwei Geräten gehen beim Zusammenführen nicht verloren; Zusammenführen ist kommutativ und idempotent', () => {
    let phone = recordInventoryChange(emptyInventoryBook(), 'kloetzchenland', 'handy', {}, { holz: 3, fachwerk: 2 });
    let tablet = recordInventoryChange(emptyInventoryBook(), 'kloetzchenland', 'tablet', {}, { holz: 1 });
    phone = recordInventoryChange(phone, 'kloetzchenland', 'handy', { holz: 3, fachwerk: 2 }, { holz: 1, fachwerk: 2 });
    const ab = mergeInventoryBooks(phone, tablet);
    expect(sameInventoryBook(ab, mergeInventoryBooks(tablet, phone))).toBe(true);
    expect(sameInventoryBook(mergeInventoryBooks(ab, ab), ab)).toBe(true);
    expect(sameInventoryBook(mergeInventoryBooks(ab, phone), ab)).toBe(true);
    expect(inventoryBalance(ab, 'kloetzchenland', ['holz', 'fachwerk', 'glas'])).toEqual({ holz: 2, fachwerk: 2 });
    // Eine andere Welt sieht das gemeinsame Holz, aber nicht das Fachwerk aus Klötzchenland.
    expect(inventoryBalance(ab, 'andere-welt', ['holz', 'fachwerk'])).toEqual({ holz: 2 });
    tablet = mergeInventoryBooks(tablet, ab);
    expect(inventoryBalance(tablet, 'kloetzchenland', ['holz'])).toEqual({ holz: 2 });
  });

  it('gleichzeitiger Verbrauch unter 0 wird beim nächsten Fund ausgeglichen', () => {
    const start = recordInventoryChange(emptyInventoryBook(), 'w', 'a', {}, { fachwerk: 1 });
    const a = recordInventoryChange(start, 'w', 'a', { fachwerk: 1 }, {});
    const b = recordInventoryChange(start, 'w', 'b', { fachwerk: 1 }, {});
    const both = mergeInventoryBooks(a, b);
    expect(inventoryBalance(both, 'w', ['fachwerk'])).toEqual({});
    const found = recordInventoryChange(both, 'w', 'a', {}, { fachwerk: 2 });
    expect(inventoryBalance(found, 'w', ['fachwerk'])).toEqual({ fachwerk: 2 });
  });

  it('sanitize verwirft Unbekanntes und bleibt bei gültigen Daten gleich', () => {
    const book = recordInventoryChange(emptyInventoryBook(), 'w', 'gabc123', {}, { holz: 4 });
    expect(sanitizeInventoryBook(JSON.parse(JSON.stringify(book)))).toEqual(book);
    expect(sanitizeInventoryBook({ v: 1, scopes: { 'Böse Welt': {}, w: { 'a b': { got: { holz: 1 } }, ok: { got: { holz: -3, 'X!': 2, stein: 2.7 }, used: 'x' } } } })).toEqual({
      v: 1,
      scopes: { w: { ok: { got: { stein: 2 }, used: {} } } },
    });
    expect(sanitizeInventoryBook('kaputt')).toEqual(emptyInventoryBook());
  });
});

describe('Vertragsprüfung', () => {
  for (const check of hudContractChecks(spec, { world: 'probe', steps: 800 })) it(check.name, check.run);

  it('meldet Verstöße', () => {
    const run = (s: HudSpec) => hudContractChecks(s).map((c) => {
      try {
        c.run();
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    }).filter(Boolean);
    expect(run({ ...spec, items: [...spec.items, { ...spec.items[0]!, id: 'holz' }] }).join()).toMatch(/doppelt/);
    expect(run({ ...spec, items: [{ ...spec.items[0]!, name: 'Holz \u{1F332}' }, ...spec.items.slice(1)] }).join()).toMatch(/Emoji/);
    expect(run({ ...spec, actions: [...spec.actions, { id: 'eilen', label: 'Beeil dich', verb: 'Los', icon: { kind: 'glyph', name: 'blitz' }, group: 'use' }] }).join()).toMatch(/Druckwort/);
    expect(run({ ...spec, items: [{ ...spec.items[0]!, name: 'Brennholz' }, ...spec.items.slice(1)] }).join()).toMatch(/gemeinsame Kennung/);
    expect(run({ ...spec, recipes: [...spec.recipes!, { id: 'zurueck', name: 'Zurück', needs: [{ item: 'planken', count: 1 }], makes: [{ item: 'holz', count: 1 }] }] }).join()).toMatch(/Rezeptkreis/);
    expect(run({ ...spec, hotbars: [{ ...spec.hotbars[0]!, slots: Array.from({ length: 10 }, () => null) }] }).join()).toMatch(/10 Plätze/);
    expect(run({ ...spec, bindings: [{ action: 'use', device: 'keyboard', input: 'key:Escape' }] }).join()).toMatch(/Plattform/);
    expect(run({ ...spec, bindings: [{ action: 'use', device: 'keyboard', input: 'key:KeyX' }, { action: 'jump', device: 'keyboard', input: 'key:KeyX' }] }).join()).toMatch(/doppelt belegt/);
    expect(run({ ...spec, modes: [{ ...spec.modes[0]!, touchActions: ['use', 'jump', 'bag', 'use'] }] }).join()).toMatch(/Daumenknöpfe/);
    expect(run({ ...spec, widgets: ['hotbar', 'touchActions'], hotbars: [{ ...spec.hotbars[0]!, slots: [null] }] }).join()).toMatch(/Beutel|bag/);
    expect(run({ ...spec, transfer: [{ from: 'beutel', to: ['beutel'] }] }).join()).toMatch(/auf sich selbst/);
  });

  it('Drucktext-Liste ist dieselbe wie bei den Quests', () => {
    expect([...HUD_PRESSURE_WORDS]).toEqual([...PRESSURE_WORDS]);
  });
});

describe('Aufstellung (Abschnitt 2.7, placeWidgets)', () => {
  it('hudForm wählt die Form nach Fenster und Zeiger', () => {
    expect(hudForm(390, 844, 'coarse')).toBe('phone-portrait');
    expect(hudForm(844, 390, 'coarse')).toBe('phone-landscape');
    expect(hudForm(1280, 800, 'fine')).toBe('desktop');
    expect(hudForm(1280, 800, 'fine', true)).toBe('xr');
  });

  it('alle Grundaufstellungen passen an allen Prüfgrößen bei 100 % und 200 % Schrift', () => {
    const widgets = ['hotbar', 'bagButton', 'modeButton', 'goal', 'feed', 'crosshair', 'touchMove', 'touchActions'] as const;
    for (const probe of LAYOUT_PROBES) {
      for (const fontScale of probe.fonts ?? [1, 2]) {
        const result = placeWidgets(layoutFor(undefined, probe.form), probe.width, probe.height, probe.safe, fontScale, { widgets: [...widgets], touch: probe.touch });
        const wanted = widgets.filter((w) => probe.touch || (w !== 'touchMove' && w !== 'touchActions'));
        expect(layoutProblems(result, probe.width, probe.height, probe.safe, wanted), `${probe.form} ${probe.width}×${probe.height} ${fontScale}`).toEqual([]);
      }
    }
    for (const layout of Object.values(DEFAULT_LAYOUTS)) expect(layoutShapeProblems(layout!)).toEqual([]);
  });

  it('die Leiste gibt zuerst Plätze ab, der Feed Zeilen; Ziele bleiben ab 44 px', () => {
    const narrow = placeWidgets(layoutFor(undefined, 'phone-portrait'), 320, 568, {}, 1.5, { widgets: ['hotbar', 'bagButton', 'modeButton', 'touchMove', 'touchActions', 'feed'], touch: true });
    const bar = narrow.rects.find((r) => r.widget === 'hotbar')!;
    expect(bar.slots).toBeLessThan(9);
    expect(bar.slots).toBeGreaterThanOrEqual(3);
    for (const r of narrow.rects) if (r.target) expect(r.targetSize).toBeGreaterThanOrEqual(HUD_MIN_TARGET);
    // Die Daumenknöpfe sind seit den größeren Kinder-Maßen 20 px höher, die Fläche hier auch.
    const low = placeWidgets(layoutFor(undefined, 'phone-portrait'), 360, 560, {}, 2, { widgets: ['goal', 'status', 'feed', 'hotbar', 'touchMove', 'touchActions'], touch: true });
    const lines = low.rects.find((r) => r.widget === 'feed')?.lines ?? 0;
    expect(lines).toBeGreaterThanOrEqual(1);
    expect(lines).toBeLessThan(3);
  });

  it('eine Leiste mit `wrap` bricht am Handy hochkant um und zeigt alle Plätze frei von den Daumenknöpfen', () => {
    for (const [width, height] of [[390, 844], [360, 640]] as const) {
      const widgets = ['hotbar', 'touchMove', 'touchActions'] as const;
      const result = placeWidgets(layoutFor(undefined, 'phone-portrait'), width, height, {}, 1, { widgets: [...widgets], hotbarSlots: 9, hotbarWrap: true, touch: true });
      const bar = result.rects.find((r) => r.widget === 'hotbar')!;
      expect([bar.slots, bar.columns]).toEqual([9, 6]);
      expect(bar.width).toBeLessThanOrEqual(width);
      expect(layoutProblems(result, width, height, {}, [...widgets])).toEqual([]);
    }
    // Passt eine Reihe nur über den Daumenknöpfen, rückt sie ganz dorthin, statt Plätze abzugeben.
    const wide = placeWidgets(layoutFor(undefined, 'phone-portrait'), 412, 915, {}, 1, { widgets: ['hotbar', 'touchMove', 'touchActions'], hotbarSlots: 7, hotbarWrap: true, touch: true });
    expect(wide.rects.find((r) => r.widget === 'hotbar')!.slots).toBe(7);
    // Quer bleibt alles beim Alten.
    const low = placeWidgets(layoutFor(undefined, 'phone-landscape'), 844, 390, {}, 1, { widgets: ['hotbar'], hotbarSlots: 9, hotbarWrap: true, touch: true });
    expect(low.rects[0]!.columns).toBeUndefined();
  });

  it('ohne Touch entfallen die Daumenzonen; zu kleine Fläche meldet fehlende Bausteine', () => {
    const desk = placeWidgets(layoutFor(undefined, 'desktop'), 1280, 800, {}, 1, { widgets: ['hotbar', 'touchMove'] });
    expect(desk.rects.map((r) => r.widget)).toEqual(['hotbar']);
    const tiny = placeWidgets(layoutFor(undefined, 'desktop'), 300, 120, {}, 1, { widgets: ['hotbar', 'goal', 'feed', 'bagButton'] });
    expect(tiny.missing.length).toBeGreaterThan(0);
    expect(layoutProblems(tiny, 300, 120, {}, ['hotbar', 'goal', 'feed', 'bagButton']).join()).toMatch(/kein Platz/);
  });

  it('HUD 8 schlägt bei einer Aufstellung an, die nicht passt', () => {
    const bad: HudSpec = {
      ...spec,
      widgets: [...spec.widgets, 'goal', 'feed', 'status'],
      layouts: [{ form: 'phone-portrait', places: [{ widget: 'hotbar', anchor: 'center', dx: 0, dy: 0 }, { widget: 'goal', anchor: 'center', dx: 0, dy: 0 }, { widget: 'feed', anchor: 'center', dx: 0, dy: 0 }] }],
    };
    const check = hudContractChecks(bad).find((c) => c.name.startsWith('HUD 8'))!;
    expect(() => check.run()).toThrow(/kein Platz|Versatz/);
    const shape: HudSpec = { ...spec, layouts: [{ form: 'desktop', places: [{ widget: 'hotbar', anchor: 'bottom-left', dx: 0.9, dy: 0 }] }] };
    expect(() => hudContractChecks(shape).find((c) => c.name.startsWith('HUD 8'))!.run()).toThrow(/Versatz/);
  });
});

describe('Handy und Controller (H2 #1805)', () => {
  it('Layout-Einstellung je Gerät: unbekannte Werte fallen auf mittel und rechts zurück', () => {
    expect(HUD_PREFS_KEY).toBe('brett-und-blatt:hud-layout');
    expect(parseHudPrefs(JSON.stringify({ size: 'gross', leftHanded: true }))).toEqual({ size: 'gross', leftHanded: true });
    expect(parseHudPrefs({ size: 'riesig', leftHanded: 'ja' })).toEqual({ size: 'mittel', leftHanded: false });
    expect(parseHudPrefs('kaputt')).toEqual({ size: 'mittel', leftHanded: false });
    expect(parseHudPrefs(null)).toEqual({ size: 'mittel', leftHanded: false });
    expect([hudSizeFactor('klein'), hudSizeFactor('mittel'), hudSizeFactor('gross')]).toEqual([0.85, 1, 1.2]);
  });

  it('Daumengruppe: höchstens drei Knöpfe ab 44 px, alle innerhalb von 200 px um die Ecke', () => {
    for (const factor of [0.85, 1, 1.2]) {
      for (const count of [1, 2, 3]) {
        const geo = thumbCluster(count, factor);
        expect(geo.buttons).toHaveLength(count);
        for (const b of geo.buttons) {
          expect(2 * b.r).toBeGreaterThanOrEqual(HUD_MIN_TARGET);
          expect(Math.hypot(b.cx, b.cy) + b.r).toBeLessThanOrEqual(THUMB_RADIUS);
        }
      }
    }
    expect(thumbCluster(5).buttons).toHaveLength(3);
  });

  it('Linkshänder spiegelt die Aufstellung, die Daumengruppe liegt dann links unten', () => {
    const layout = DEFAULT_LAYOUTS['phone-landscape']!;
    const mirrored = mirrorLayout(layout);
    expect(mirrored.places.find((pl) => pl.widget === 'touchActions')!.anchor).toBe('bottom-left');
    expect(mirrored.places.find((pl) => pl.widget === 'touchMove')!.anchor).toBe('bottom-right');
    expect(mirrorLayout(mirrored)).toEqual(layout);
    const widgets = ['hotbar', 'feed', 'touchMove', 'touchLook', 'touchActions', 'bagButton'] as const;
    const result = placeWidgets(layout, 844, 390, {}, 1, { widgets: [...widgets], touch: true, prefs: { size: 'mittel', leftHanded: true } });
    expect(result.mirrored).toBe(true);
    const cluster = result.rects.find((r) => r.widget === 'touchActions')!;
    expect(cluster.x).toBe(12);
    expect(thumbProblems(result, 844, 390, {}, 3)).toEqual([]);
  });

  it('Daumenzone meldet zu viele Knöpfe in der Ecke', () => {
    const crowded = { form: 'phone-portrait' as const, places: [...DEFAULT_LAYOUTS['phone-portrait']!.places.filter((pl) => pl.widget !== 'bagButton'), { widget: 'bagButton' as const, anchor: 'bottom-right' as const, dx: 0, dy: 0.42 }] };
    const result = placeWidgets(crowded, 390, 844, {}, 1, { widgets: ['touchMove', 'touchActions', 'bagButton'], touch: true });
    expect(thumbProblems(result, 390, 844, {}, 3).join()).toMatch(/Daumen/);
  });

  it('Fernseher: Rand mindestens 60 px, die Größe ändert dort nichts', () => {
    const widgets = ['hotbar', 'bagButton', 'goal', 'feed', 'keyLegend', 'crosshair'] as const;
    const result = placeWidgets(layoutFor(undefined, 'tv'), 1920, 1080, {}, 1, { widgets: [...widgets] });
    expect(result.missing).toEqual([]);
    for (const r of result.rects) {
      expect(r.x).toBeGreaterThanOrEqual(HUD_TV_SAFE);
      expect(r.y).toBeGreaterThanOrEqual(HUD_TV_SAFE);
      expect(r.x + r.width).toBeLessThanOrEqual(1920 - HUD_TV_SAFE);
      expect(r.y + r.height).toBeLessThanOrEqual(1080 - HUD_TV_SAFE);
    }
    const big = placeWidgets(layoutFor(undefined, 'tv'), 1920, 1080, {}, 1, { widgets: [...widgets], prefs: { size: 'gross', leftHanded: false } });
    expect(big.rects.find((r) => r.widget === 'hotbar')).toEqual(result.rects.find((r) => r.widget === 'hotbar'));
  });

  it('Radialmenü: vier bis acht Einträge im Kreis, Abstand ohne Überlappung', () => {
    for (const count of [4, 6, 8]) {
      const geo = radialLayout(count);
      expect(geo.points).toHaveLength(count);
      expect(geo.radius).toBeGreaterThanOrEqual(RADIAL_MIN_RADIUS);
      for (let i = 0; i < count; i++) {
        const a = geo.points[i]!;
        const b = geo.points[(i + 1) % count]!;
        const apart = Math.abs(a.x - b.x) >= geo.item.width || Math.abs(a.y - b.y) >= geo.item.height;
        expect(apart, `${count}: ${i}`).toBe(true);
      }
    }
    expect(radialLayout(12).points).toHaveLength(8);
  });

  it('Tastenleiste: höchstens fünf Einträge der zuletzt benutzten Eingabe, am Handy keine', () => {
    const probe: HudSpec = { ...spec, modes: [{ ...spec.modes[0]!, dpad: 'hud' }], actions: [...spec.actions, { id: 'mode', label: 'Modus', verb: 'Modus', icon: { kind: 'glyph', name: 'kreislauf' }, group: 'view' }] };
    const pad = legendEntries(probe, 'laufen', 'gamepad');
    expect(pad.length).toBeLessThanOrEqual(KEY_LEGEND_MAX);
    expect(pad.map((e) => `${e.key} ${e.verb}`)).toEqual(expect.arrayContaining(['A Springen', 'Y Beutel']));
    const keys = legendEntries(probe, 'laufen', 'keyboard');
    expect(keys[0]).toMatchObject({ key: 'WASD', verb: 'Laufen' });
    expect(keys.map((e) => e.key)).toContain('B');
    expect(legendEntries(probe, 'laufen', 'touch')).toEqual([]);
  });

  it('Steuerkreuz-Bindungen gelten nur bei dpad: hud; R3 gehört der Plattform (Zeiger)', () => {
    const withMode: HudSpec = { ...spec, actions: [...spec.actions, { id: 'mode', label: 'Modus', verb: 'Modus', icon: { kind: 'glyph', name: 'kreislauf' }, group: 'view' }] };
    expect(bindingsFor(withMode, 'laufen', 'gamepad').some((b) => b.input.startsWith('pad:dpad-'))).toBe(false);
    const hud: HudSpec = { ...withMode, modes: [{ ...withMode.modes[0]!, dpad: 'hud' }] };
    expect(bindingsFor(hud, 'laufen', 'gamepad').find((b) => b.input === 'pad:dpad-up')?.action).toBe('mode');
    expect(isReservedInput('pad:r3')).toBe(true);
    expect(isReservedInput('pad:l3')).toBe(false);
    expect(PAD_INPUTS[11]).toBe('pad:r3');
    expect(PAD_INPUTS[10]).toBe('pad:l3');
    expect(DEFAULT_BINDINGS.find((b) => b.action === 'radial' && b.device === 'keyboard')).toMatchObject({ input: 'key:KeyG' });
    expect(DEFAULT_BINDINGS.filter((b) => b.action === 'radial').every((b) => (b.gesture ?? 'press') === 'press')).toBe(true);
  });
});

describe('Lazy-Grenze (Leitplanke 10)', () => {
  it('@brett-und-blatt/hud/light importiert weder react noch three noch das DOM und hat kein Emoji', () => {
    const dir = new URL('../src/light/', import.meta.url);
    const files = nodeFs.readdirSync(dir).filter((name) => name.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const file of files) {
      const src = nodeFs.readFileSync(new URL(file, dir), 'utf8');
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');
      expect(src, file).not.toMatch(/from\s+['"](?:three|react|@react-three|@dimforge\/rapier)/);
      expect(code, file).not.toMatch(/\b(?:window|document|localStorage)\b/);
      expect(src, file).not.toMatch(/\p{Extended_Pictographic}/u);
      for (const [, dep] of src.matchAll(/from\s+['"](@brett-und-blatt\/[^'"/]+)/g)) expect(dep, file).toBe('@brett-und-blatt/engine');
    }
  });
});

describe('applyIntent und Klangsenke', () => {
  const c = withSlots(fresh(), 'beutel', [null, { item: 'holz', count: 5 }]);
  const quick: HudIntent = { type: 'quick', from: { container: 'beutel', index: 1 } };
  const kaputt: HudIntent = { type: 'move', from: { container: 'nirgends', index: 0 }, to: { container: 'beutel', index: 0 } };
  const aufnehmen = (): HudSound[] => {
    const got: HudSound[] = [];
    setHudSoundSink((x) => got.push(x));
    return got;
  };

  it('bleibt ohne Schalter `sound` stumm', () => {
    const got = aufnehmen();
    applyIntent(c, defs, spec, env(quick));
    applyIntent(c, defs, spec, env(kaputt));
    setHudSoundSink(null);
    expect(got).toEqual([]);
  });

  it('meldet Ablegen bei Erfolg und Ablehnen bei eigener Bedienung', () => {
    const got = aufnehmen();
    expect(applyIntent(c, defs, spec, env(quick), { sound: true }).ok).toBe(true);
    expect(applyIntent(c, defs, spec, env(kaputt, 2), { sound: true }).ok).toBe(false);
    setHudSoundSink(null);
    expect(got).toEqual(['move', 'denied']);
  });

  it('schweigt bei Weltlogik und bei Sortieren', () => {
    const got = aufnehmen();
    applyIntent(c, defs, spec, { seq: 1, by: WORLD_SENDER, base: {}, intent: kaputt }, { sound: true });
    applyIntent(c, defs, spec, env({ type: 'sort', container: 'beutel' }), { sound: true });
    setHudSoundSink(null);
    expect(got).toEqual([]);
  });
});

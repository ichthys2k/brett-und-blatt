import { describe, expect, it } from 'vitest';
import { DORF_ORTE } from '../../../packages/worlds/dorf/src/karte';
import { ortAuskunft } from '../src/lib/dorfMarkt';
import { classTables, clearPendingVillage, mayEnterVillage, readPendingVillage, rememberVillage, turnierLink, villageEntry, villageTools } from '../src/lib/klassendorf';
import { paths } from '../src/lib/router';

const room = (code: string, dorf = false) => ({ code, by: 'm1', name: 'Frau Meier', avatar: '🦊', at: 1, mine: false, ...(dorf ? { dorf: true as const } : {}) });
const view = (over: Record<string, unknown> = {}) => ({ me: 'm2', lead: false, rooms: [room('🐸🐸🐸🐸', true), room('🐶🐶🐶🐶')], ...over }) as never;

describe('Klassendorf (D5 #1906)', () => {
  it('trennt das Dorf von den Tischen der Klasse', () => {
    expect(villageEntry(view())?.code).toBe('🐸🐸🐸🐸');
    expect(classTables(view()).map((r) => r.code)).toEqual(['🐶🐶🐶🐶']);
    expect(villageEntry(null)).toBeNull();
    expect(classTables(undefined)).toEqual([]);
  });

  it('lässt nur Mitglieder der Klasse hinein, in deren Liste das Dorf steht', () => {
    expect(mayEnterVillage(view(), '🐸🐸🐸🐸')).toBe(true);
    expect(mayEnterVillage(view({ me: null }), '🐸🐸🐸🐸')).toBe(false); // Nicht-Mitglied
    expect(mayEnterVillage(view(), '🐱🐱🐱🐱')).toBe(false); // fremder Raum
    expect(mayEnterVillage(view(), '🐶🐶🐶🐶')).toBe(false); // ein Tisch ist kein Dorf
    expect(mayEnterVillage(null, '🐸🐸🐸🐸')).toBe(false);
    // Die Leitung, die es gerade anlegt, steht noch nicht in der Liste
    expect(mayEnterVillage(view({ rooms: [] }), '🐱🐱🐱🐱', { room: '🐱🐱🐱🐱', classCode: 'K' })).toBe(true);
    expect(mayEnterVillage(view({ me: null, rooms: [] }), '🐱🐱🐱🐱', { room: '🐱🐱🐱🐱', classCode: 'K' })).toBe(false);
  });

  it('Werkzeuge nur für die Leitung der Klasse, die zugleich Raumleitung ist', () => {
    expect(villageTools(view({ lead: true }), { hostId: 'm1' }, 'm1')).toEqual({ member: true, tools: true });
    expect(villageTools(view({ lead: true }), { hostId: 'm9' }, 'm1').tools).toBe(false); // nicht Raumleitung
    expect(villageTools(view({ lead: false }), { hostId: 'm1' }, 'm1').tools).toBe(false); // Kind
    expect(villageTools(view({ lead: true, me: null }), { hostId: 'm1' }, 'm1')).toEqual({ member: false, tools: false });
    expect(villageTools(null, null, null)).toEqual({ member: false, tools: false });
  });

  it('merkt sich den Raum der Leitung nur für die Sitzung', () => {
    const mem = new Map<string, string>();
    const st = { setItem: (k: string, v: string) => void mem.set(k, v), getItem: (k: string) => mem.get(k) ?? null, removeItem: (k: string) => void mem.delete(k) };
    expect(readPendingVillage(st)).toBeNull();
    rememberVillage({ room: '🐸🐸🐸🐸', classCode: 'KLASSE' }, st);
    expect(readPendingVillage(st)).toEqual({ room: '🐸🐸🐸🐸', classCode: 'KLASSE' });
    clearPendingVillage(st);
    expect(readPendingVillage(st)).toBeNull();
    mem.set('brett-und-blatt:klassendorf-offen', 'kaputt');
    expect(readPendingVillage(st)).toBeNull();
  });

  describe('Turnierbühne', () => {
    it('ist ein Ort im Dorf', () => {
      expect(DORF_ORTE.some((o) => o.id === 'turnierbuehne')).toBe(true);
    });
    it('führt nur die Leitung im Klassendorf in die Turnier-Oberfläche', () => {
      expect(ortAuskunft('turnierbuehne', [], { leitung: true })?.actions).toEqual([{ id: 'turnier', label: 'Turniere und Spieleabend' }]);
      expect(ortAuskunft('turnierbuehne', [], { leitung: false })?.actions).toEqual([]);
      expect(ortAuskunft('turnierbuehne', [], null)?.actions).toEqual([]); // öffentliches Dorf: nur Hinweis
      expect(ortAuskunft('turnierbuehne', [], null)?.text).toMatch(/Klassendorf/);
    });
    it('der Link geht nur an die Leitung', () => {
      expect(turnierLink({ member: true, tools: true })).toBe(paths.tournaments);
      expect(turnierLink({ member: true, tools: false })).toBeNull();
    });
  });
});

import { resolveWorldActionClip } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { emoteById } from '../src/emotes';
import {
  BAENKE,
  FEUER,
  FEUER_WAERME_RADIUS,
  PORTALE,
  PORTAL_ZIELE,
  SITZE,
  SITZ_REICHWEITE,
  STUEMPFE,
  TAFEL,
  TAFEL_REICHWEITE,
  istPortalId,
  nahBeiTafel,
  naechsterSitz,
  sitzAn,
  sollAufstehen,
  tafelAnsicht,
  tafelAnzahl,
  tafelText,
  waermeZeichen,
  type PersonLage,
} from '../src/platz';

describe('Sitzplätze (L5 #1872)', () => {
  it('hat Bänke mit zwei und Baumstümpfe mit einem Platz, alle mit eindeutiger Kennung', () => {
    expect(SITZE.filter((s) => s.art === 'bank')).toHaveLength(BAENKE.length * 2);
    expect(SITZE.filter((s) => s.art === 'stumpf')).toHaveLength(STUEMPFE.length);
    expect(new Set(SITZE.map((s) => s.id)).size).toBe(SITZE.length);
  });

  it('wählt den nächsten Sitz in Reichweite und überspringt besetzte', () => {
    const erster = SITZE[0]!;
    expect(naechsterSitz(erster.x, erster.z)?.id).toBe(erster.id);
    expect(naechsterSitz(erster.x + 0.05, erster.z)?.id).toBe(erster.id);
    const ohne = naechsterSitz(erster.x, erster.z, new Set([erster.id]));
    expect(ohne?.id).not.toBe(erster.id);
    expect(naechsterSitz(erster.x + 40, erster.z + 40)).toBeNull();
    expect(naechsterSitz(erster.x + SITZ_REICHWEITE + 0.5, erster.z, new Set(), SITZ_REICHWEITE, [erster])).toBeNull();
  });

  it('Sitze am Feuer blicken zum Feuer, die Bank am Markt zur Tafel', () => {
    for (const s of SITZE.filter((x) => x.amFeuer)) {
      const bis = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
      const zumFeuer = { x: FEUER.x - s.x, z: FEUER.z - s.z };
      const len = Math.hypot(zumFeuer.x, zumFeuer.z);
      expect(bis.x * (zumFeuer.x / len) + bis.z * (zumFeuer.z / len)).toBeGreaterThan(0.99);
    }
    const markt = SITZE.find((s) => s.id === 'bank-markt-1')!;
    expect(markt.amFeuer).toBe(false);
    const zurTafel = { x: TAFEL.x - markt.x, z: TAFEL.z - markt.z };
    const l = Math.hypot(zurTafel.x, zurTafel.z);
    expect(Math.sin(markt.yaw) * (zurTafel.x / l) + Math.cos(markt.yaw) * (zurTafel.z / l)).toBeGreaterThan(0.99);
  });

  it('die meisten Sitze liegen am Feuer (Wärme) und halten Abstand zur Flamme', () => {
    expect(SITZE.filter((s) => s.amFeuer).length).toBeGreaterThanOrEqual(7);
    expect(STUEMPFE.every((s) => Math.hypot(s.x - FEUER.x, s.z - FEUER.z) <= FEUER_WAERME_RADIUS)).toBe(true);
    for (const s of SITZE.filter((x) => x.amFeuer)) expect(Math.hypot(s.x - FEUER.x, s.z - FEUER.z)).toBeGreaterThan(1.5);
  });

  it('sitzAn erkennt nur genau besetzte Plätze', () => {
    const s = SITZE[3]!;
    expect(sitzAn(s.x, s.z)?.id).toBe(s.id);
    expect(sitzAn(s.x + 1, s.z)).toBeNull();
  });

  it('Aufstehen bei Bewegung oder Sprung, nicht bei Drift', () => {
    expect(sollAufstehen([0, 0], false)).toBe(false);
    expect(sollAufstehen([0.1, 0.1], false)).toBe(false);
    expect(sollAufstehen([0, 0.8], false)).toBe(true);
    expect(sollAufstehen([0, 0], true)).toBe(true);
  });

  it('nutzt die schon vorhandene Aktion „sitzen“ der Figur (kein neuer Clip)', () => {
    expect(emoteById('sitzen')?.action).toBe('sitzen');
    expect(resolveWorldActionClip('sitzen')).not.toBeNull();
  });
});

describe('Wärme am Feuer', () => {
  const am: PersonLage = { id: 'a', eigen: false, pos: [FEUER.x + 2, 10, FEUER.z], action: 'sitzen' };
  it('zeigt das Zeichen Sitzenden am Feuer', () => {
    expect(waermeZeichen([am], { ruhig: false, ausgeblendet: () => false })).toEqual([am]);
  });
  it('nicht für Stehende und nicht fern vom Feuer', () => {
    expect(waermeZeichen([{ ...am, action: null }], { ruhig: false, ausgeblendet: () => false })).toEqual([]);
    expect(waermeZeichen([{ ...am, pos: [FEUER.x + FEUER_WAERME_RADIUS + 1, 10, FEUER.z] }], { ruhig: false, ausgeblendet: () => false })).toEqual([]);
  });
  it('Ruhemodus und Ausblenden unterdrücken nur Fremde', () => {
    expect(waermeZeichen([am], { ruhig: true, ausgeblendet: () => false })).toEqual([]);
    expect(waermeZeichen([am], { ruhig: false, ausgeblendet: (id) => id === 'a' })).toEqual([]);
    const ich: PersonLage = { ...am, id: 'ich', eigen: true };
    expect(waermeZeichen([ich], { ruhig: true, ausgeblendet: () => true })).toEqual([ich]);
  });
  it('begrenzt die Zahl der Zeichen', () => {
    const viele = Array.from({ length: 20 }, (_, i) => ({ ...am, id: `p${i}` }));
    expect(waermeZeichen(viele, { ruhig: false, ausgeblendet: () => false, max: 5 })).toHaveLength(5);
  });
});

describe('Treffpunkt-Tafel', () => {
  it('bietet nur die festen Portale mit festen Zielen', () => {
    expect(PORTALE.map((p) => p.id)).toEqual(['rumpelpfad', 'bibliothek']);
    expect(PORTAL_ZIELE).toEqual({ rumpelpfad: '#/rumpelpfad', bibliothek: '#/bibliothek' });
    expect(istPortalId('rumpelpfad')).toBe(true);
    expect(istPortalId('https://example.org')).toBe(false);
    for (const p of PORTALE) expect(p.label).toMatch(/^[\p{L} ]+$/u);
  });

  it('zählt Personen im Umkreis ohne Ausgeblendete und ohne Namen', () => {
    const nah = [3, 8, 15].map((d, i) => ({ id: `f${i}`, pos: [TAFEL.x + d, 10, TAFEL.z] as const }));
    expect(tafelAnzahl([TAFEL.x, 10, TAFEL.z], nah)).toBe(1 + 2);
    expect(tafelAnzahl([TAFEL.x, 10, TAFEL.z], nah, (id) => id === 'f0')).toBe(2);
    expect(tafelAnzahl([TAFEL.x + 90, 10, TAFEL.z], [])).toBe(0);
  });

  it('sagt es in festen Sätzen (Einzahl, Mehrzahl) ohne Freitext', () => {
    expect(tafelText(0)).toBe('Treffpunkt: Du bist gerade allein hier.');
    expect(tafelText(1)).toBe('Treffpunkt: Du bist gerade allein hier.');
    expect(tafelText(4)).toBe('Treffpunkt: 4 Personen hier in der Nähe.');
    expect(tafelAnsicht(2).portale).toBe(PORTALE);
  });

  it('Reichweite der Knöpfe', () => {
    expect(nahBeiTafel(TAFEL.x, TAFEL.z + 2)).toBe(true);
    expect(nahBeiTafel(TAFEL.x, TAFEL.z + 6)).toBe(false);
  });

  it('Tafel und Sitze stehen nicht auf den Spieltischen (x = 13) und nicht auf dem Startpunkt', () => {
    for (const s of SITZE) {
      expect(Math.hypot(s.x - 13.5, s.z - 5.5)).toBeGreaterThan(1.2);
      expect(Math.hypot(s.x - 13.5, s.z - 8.5)).toBeGreaterThan(1.2);
      expect(Math.hypot(s.x - 13.5, s.z - 11.5)).toBeGreaterThan(1.2);
    }
    // Am Startpunkt (8,5 | 8,5) darf noch kein Hinweis aufpoppen (er läge sonst über der Touch-Steuerung).
    for (const s of SITZE) expect(Math.hypot(s.x - 8.5, s.z - 8.5)).toBeGreaterThan(SITZ_REICHWEITE + 0.4);
    expect(Math.hypot(TAFEL.x - 8.5, TAFEL.z - 8.5)).toBeGreaterThan(TAFEL_REICHWEITE + 0.4);
  });
});

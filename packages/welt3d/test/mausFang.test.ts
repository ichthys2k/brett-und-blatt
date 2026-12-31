import { describe, expect, it } from 'vitest';
import { FANG_TIMEOUT_MS, FANG_WIEDERHOLUNG_MS, MausFang } from '../src/input/mausFang';

function aufbau(verhalten: 'ok' | 'ablehnen' | 'still' = 'ok') {
  const canvas = { requestPointerLock: undefined as unknown as () => Promise<void> };
  const doc = { pointerLockElement: null as unknown, exitPointerLock: () => { doc.pointerLockElement = null; } };
  let anfragen = 0;
  canvas.requestPointerLock = () => {
    anfragen++;
    if (verhalten === 'ablehnen') return Promise.reject(new Error('SecurityError'));
    if (verhalten === 'ok') doc.pointerLockElement = canvas;
    return Promise.resolve();
  };
  const timers: { fn: () => void; ms: number; id: number }[] = [];
  let nextId = 1;
  const fang = new MausFang({
    doc,
    canvas: () => canvas,
    setTimer: (fn, ms) => {
      const t = { fn, ms, id: nextId++ };
      timers.push(t);
      return t.id;
    },
    clearTimer: (id) => {
      const i = timers.findIndex((t) => t.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
  });
  return { fang, doc, canvas, timers, anfragen: () => anfragen, setVerhalten: (v: typeof verhalten) => (verhalten = v) };
}
const mikro = () => new Promise((r) => setTimeout(r, 0));

describe('MausFang', () => {
  it('fängt und meldet gefangen nach pointerlockchange', () => {
    const t = aufbau();
    t.fang.fangen();
    expect(t.fang.zustand).toBe('angefragt');
    t.fang.lockGeaendert();
    expect(t.fang.zustand).toBe('gefangen');
    expect(t.timers).toHaveLength(0);
  });

  it('Verlust durch Esc führt zu bereit, Klick fängt neu und wird verbraucht', () => {
    const t = aufbau();
    t.fang.fangen();
    t.fang.lockGeaendert();
    t.doc.pointerLockElement = null; // Esc
    t.fang.lockGeaendert();
    expect(t.fang.zustand).toBe('bereit');
    expect(t.fang.klickAufsFeld()).toBe(true);
    t.fang.lockGeaendert();
    expect(t.fang.zustand).toBe('gefangen');
    expect(t.fang.klickAufsFeld()).toBe(false);
  });

  it('Knopf gibt immer frei, danach fängt ein Klick nicht von selbst', () => {
    const t = aufbau();
    t.fang.fangen();
    t.fang.lockGeaendert();
    t.fang.freigeben();
    expect(t.doc.pointerLockElement).toBeNull();
    expect(t.fang.zustand).toBe('frei');
    expect(t.fang.klickAufsFeld()).toBe(false);
  });

  it('wiederholt nach Browser-Cooldown einmal, dann Fehler mit Meldung', async () => {
    const t = aufbau('ablehnen');
    t.fang.fangen();
    await mikro();
    expect(t.fang.zustand).toBe('angefragt');
    expect(t.timers.some((x) => x.ms === FANG_WIEDERHOLUNG_MS)).toBe(true);
    t.timers.find((x) => x.ms === FANG_WIEDERHOLUNG_MS)!.fn();
    await mikro();
    expect(t.anfragen()).toBe(2);
    expect(t.fang.zustand).toBe('fehler');
    expect(t.fang.meldung).not.toBe('');
    // Klick versucht es erneut.
    t.setVerhalten('ok');
    expect(t.fang.klickAufsFeld()).toBe(true);
    t.fang.lockGeaendert();
    expect(t.fang.zustand).toBe('gefangen');
  });

  it('pointerlockerror und Zeitüberschreitung lassen die Anfrage nicht hängen', () => {
    const t = aufbau('still');
    t.fang.fangen();
    t.timers.find((x) => x.ms === FANG_TIMEOUT_MS)!.fn();
    expect(t.fang.zustand).toBe('angefragt'); // erster Fehlschlag: Wiederholung geplant
    t.timers.find((x) => x.ms === FANG_WIEDERHOLUNG_MS)!.fn();
    t.fang.fehlgeschlagen();
    expect(t.fang.zustand).toBe('fehler');
  });

  it('unterbrechen (Chat, Dialog, Fokusverlust) gibt die Maus frei und merkt bereit', () => {
    const t = aufbau();
    t.fang.fangen();
    t.fang.lockGeaendert();
    t.fang.unterbrechen();
    expect(t.doc.pointerLockElement).toBeNull();
    t.fang.lockGeaendert();
    expect(t.fang.zustand).toBe('bereit');
  });

  it('dispose gibt den Fang frei', () => {
    const t = aufbau();
    t.fang.fangen();
    t.fang.dispose();
    expect(t.doc.pointerLockElement).toBeNull();
  });

  it('bereitStellen wartet auf den ersten Klick ins Spiel', () => {
    const t = aufbau();
    t.fang.bereitStellen();
    expect(t.fang.zustand).toBe('bereit');
    expect(t.fang.klickAufsFeld()).toBe(true);
    expect(t.fang.zustand).toBe('angefragt');
  });

  it('ein Fenster gibt die Maus frei, danach kommt sie ohne Klick zurück (#2211)', () => {
    const t = aufbau();
    t.fang.fangen();
    t.fang.lockGeaendert();
    t.doc.exitPointerLock(); // Fenster geht auf
    t.fang.lockGeaendert(true);
    expect(t.fang.zustand).toBe('bereit');
    expect(t.fang.kehrtZurueck).toBe(true);
    t.fang.zurueckholen();
    t.fang.lockGeaendert();
    expect(t.fang.zustand).toBe('gefangen');
    expect(t.fang.kehrtZurueck).toBe(false);
  });

  it('nach Esc oder „Maus freigeben“ kommt sie nicht von selbst zurück', () => {
    const t = aufbau();
    t.fang.fangen();
    t.fang.lockGeaendert();
    t.doc.pointerLockElement = null;
    t.fang.lockGeaendert(false);
    t.fang.zurueckholen();
    expect(t.anfragen()).toBe(1);
    t.fang.fangen();
    t.fang.lockGeaendert();
    t.doc.exitPointerLock();
    t.fang.lockGeaendert(true);
    t.fang.freigeben(); // im Weltmenü abgewählt
    t.fang.zurueckholen();
    expect(t.anfragen()).toBe(2);
    expect(t.fang.zustand).toBe('frei');
  });

  it('Alt halten gibt frei, loslassen fängt wieder, auch wenn der Browser noch nichts gemeldet hat (#2577)', () => {
    const t = aufbau();
    t.fang.fangen();
    t.fang.lockGeaendert();
    expect(t.fang.halten()).toBe(true);
    t.fang.lockGeaendert(false);
    expect(t.fang.zustand).toBe('bereit');
    t.fang.loslassen();
    t.fang.lockGeaendert();
    expect(t.fang.zustand).toBe('gefangen');
    // Schnelles Antippen: losgelassen, bevor das Lösen gemeldet ist.
    t.fang.halten();
    t.fang.loslassen();
    t.fang.lockGeaendert(false);
    t.fang.lockGeaendert();
    expect(t.fang.zustand).toBe('gefangen');
    expect(t.anfragen()).toBe(3);
    // Mit offenem Fenster erst, wenn es zu ist.
    t.fang.halten();
    t.fang.lockGeaendert(false);
    t.fang.loslassen(true);
    expect(t.anfragen()).toBe(3);
    expect(t.fang.kehrtZurueck).toBe(true);
  });

  it('ohne gefangene Maus tut Alt nichts', () => {
    const t = aufbau();
    expect(t.fang.halten()).toBe(false);
    t.fang.loslassen();
    expect(t.anfragen()).toBe(0);
  });

  it('lehnt der Browser die Rückkehr ab, bleibt es ohne Meldung beim Klick ins Spiel', async () => {
    const t = aufbau();
    t.fang.fangen();
    t.fang.lockGeaendert();
    t.doc.exitPointerLock();
    t.fang.lockGeaendert(true);
    t.setVerhalten('ablehnen');
    t.fang.zurueckholen();
    await mikro();
    expect(t.fang.zustand).toBe('bereit');
    expect(t.fang.meldung).toBe('');
    expect(t.timers).toHaveLength(0);
  });
});

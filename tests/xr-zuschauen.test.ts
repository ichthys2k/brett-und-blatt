/** Zuschauen in der VR-Taverne (#1122): Zuschauerplatz, Heimweg, Leinwand im Turnier. */
import { describe, expect, it } from 'vitest';
import type { TournamentView } from '../packages/online/src';
import { BODY_RADIUS, SEAT_VIEW, blocked } from '../apps/xr/src/locomotion';
import { spectatorView } from '../apps/xr/src/seating';
import { SCREEN, SCREEN_ROWS, screenLines, type MatchInfo } from '../apps/xr/src/turnier-leinwand';
import { goHome, homeSpot, onGoHome, setHomeSpot } from '../apps/xr/src/ui-state';
import { FURNISHINGS, GAME_TABLE, ROOM, WINDOWS, insideRoom } from '../apps/xr/src/world';

const [cx, , cz] = GAME_TABLE.center;

describe('Zuschauerplatz', () => {
  it('steht hinter dem Tisch zwischen zwei Plätzen, nicht im Stuhl, frei und mit Blick auf den Tisch', () => {
    for (const count of [1, 2, 3, 4, 6]) {
      const v = spectatorView(count);
      const seatRadius = Math.hypot(SEAT_VIEW.x - cx, SEAT_VIEW.z - cz);
      expect(Math.hypot(v.x - cx, v.z - cz), `${count} Plätze`).toBeGreaterThan(seatRadius);
      // nicht dort, wo Platz 0 sitzt
      expect(Math.hypot(v.x - SEAT_VIEW.x, v.z - SEAT_VIEW.z)).toBeGreaterThan(0.3);
      expect(insideRoom([v.x, 0, v.z], 0.2)).toBe(true);
      expect(blocked(v.x, v.z, BODY_RADIUS)).toBe(false);
      // Blick zur Tischmitte und nach unten
      const fx = -Math.sin(v.yaw);
      const fz = -Math.cos(v.yaw);
      expect(fx * (cx - v.x) + fz * (cz - v.z)).toBeGreaterThan(0);
      expect(v.pitch).toBeLessThan(0);
    }
    // zwei Plätze: seitlich
    expect(Math.abs(spectatorView(2).x - cx)).toBeGreaterThan(0.8);
  });

  it('verteilt mehrere Zuschauer auf die Lücken, dann eine Reihe weiter hinten', () => {
    const a = spectatorView(2, 0);
    const b = spectatorView(2, 1);
    const c = spectatorView(2, 2);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1);
    expect(Math.hypot(c.x - cx, c.z - cz)).toBeGreaterThan(Math.hypot(a.x - cx, a.z - cz) - 0.01);
  });

  it('„zurück zum Platz“ führt Zuschauer zum Zuschauerplatz; bewegt wird man nur beim Wechsel der Rolle', () => {
    let calls = 0;
    const off = onGoHome(() => (calls += 1));
    setHomeSpot(spectatorView(2, 0));
    expect(calls).toBe(1);
    expect(homeSpot()).not.toBeNull();
    // Nur die Lücke ändert sich (jemand kommt dazu): kein Sprung.
    setHomeSpot(spectatorView(2, 1));
    expect(calls).toBe(1);
    goHome();
    expect(calls).toBe(2);
    // Platz bekommen: zurück an den eigenen Platz.
    setHomeSpot(null);
    expect(calls).toBe(3);
    setHomeSpot(null);
    expect(calls).toBe(3);
    off();
  });
});

const match: MatchInfo = { tournament: 'ABCD', label: 'Halbfinale', noShow: false };

describe('Turnier-Leinwand', () => {
  it('hängt an der vorderen Wand, im Raum und nicht vor Fenstern oder Möbeln', () => {
    expect(SCREEN.position[2]).toBeCloseTo(ROOM.halfZ - 0.03);
    expect(insideRoom(SCREEN.position, 0)).toBe(true);
    expect(SCREEN.position[1] + SCREEN.height / 2).toBeLessThan(ROOM.height);
    for (const w of WINDOWS.filter((w) => w.wall === 'vorn')) expect(Math.abs(w.center[0] - SCREEN.position[0]), 'Fenster').toBeGreaterThan((w.width + SCREEN.width) / 2);
    for (const f of FURNISHINGS) {
      const nearWall = f.position[2] > ROOM.halfZ - 0.6;
      if (nearWall) expect(Math.abs(f.position[0] - SCREEN.position[0]), f.model).toBeGreaterThan(SCREEN.width / 2);
    }
  });

  it('ohne Tabelle: Name, Partie, Serie und ein Hinweis', () => {
    const lines = screenLines({ ...match, series: { bestOf: 3, score: [1, 0], next: 1, done: false } }, 'Herbstpokal', null);
    expect(lines[0]).toBe('🏆 Herbstpokal');
    expect(lines[1]).toBe('Diese Partie: Halbfinale');
    expect(lines[2]).toBe('Serie: 1 : 0 (Best of 3)');
    expect(lines.at(-1)).toMatch(/nur Teilnehmende/);
  });

  const view = (over: Partial<TournamentView>): TournamentView =>
    ({
      settings: { name: 'Herbstpokal' },
      phase: 'running',
      players: Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, name: `Spieler ${i}` })),
      table: Array.from({ length: 9 }, (_, i) => ({ player: `p${i}`, points: 9 - i })),
      swissTable: [],
      groups: [],
      matches: [{ status: 'running' }, { status: 'done' }],
      podium: [],
      ...over,
    }) as unknown as TournamentView;

  it('mit Tabelle: laufende Partien und die ersten Plätze', () => {
    const lines = screenLines(match, null, view({}));
    expect(lines).toContain('Gerade laufen 1 Partie.');
    expect(lines).toContain('1. Spieler 0 – 9 Pkt.');
    expect(lines.filter((l) => /^\d+\. /.test(l))).toHaveLength(SCREEN_ROWS);
  });

  it('nach dem Ende: Siegerpodest', () => {
    const lines = screenLines(match, null, view({ phase: 'finished', podium: ['p2', 'p0', 'p1'] }));
    expect(lines.slice(-3)).toEqual(['🥇 Spieler 2', '🥈 Spieler 0', '🥉 Spieler 1']);
  });

  it('kürzt lange Namen', () => {
    expect(screenLines(match, 'X'.repeat(80), null)[0]!.length).toBeLessThanOrEqual(42);
  });
});

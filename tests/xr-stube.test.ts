/** Eigene Stube und Pass in der VR-App (#1123). */
import { describe, expect, it } from 'vitest';
import { PAIRING_CHECK_EMOJIS } from '../packages/online/src/pairing-crypto';
import { PLAYER_EMOJIS } from '../packages/ui/src/sync/player';
import { SHELF_STAMPS, SHELF_TROPHIES, STUBE_DOOR, STUBE_SHELF, decodeShowcase, encodeShowcase, shelfLines, showcaseOf, stubeStore } from '../apps/xr/src/stube';
import { SCREEN } from '../apps/xr/src/turnier-leinwand';
import { sanitizeVrPass } from '../apps/xr/src/vr-pass';
import { FURNISHINGS, ROOM, WINDOWS, insideRoom } from '../apps/xr/src/world';

const secret = 'B'.repeat(43);
const payload = {
  kind: 'vr-pass',
  v: 1,
  name: 'Anna',
  avatar: '🦊',
  presence: true,
  friends: [{ id: 'abcdefgh12', secret, side: 'a', name: 'Ben', avatar: '🐻', since: 1, changed: 1 }, { id: 'zzzzzzzz12', secret, side: 'b', name: 'Weg', avatar: '🙂', since: 1, changed: 2, deleted: true }],
  trophies: Array.from({ length: 40 }, (_, i) => ({ game: `Spiel ${i}`, emoji: '♞', at: Date.UTC(2026, 11, 2, 12), mode: 'online', ...(i === 0 ? { cert: 'turnier' } : {}) })),
  stamps: Array.from({ length: 50 }, (_, i) => ({ icon: '🥨', name: `Stempel ${i}` })),
};

describe('Pass in der VR-App', () => {
  it('nimmt nur Lese-Kopien an, ohne Gelöschtes und mit Obergrenzen', () => {
    const pass = sanitizeVrPass(payload)!;
    expect(pass.name).toBe('Anna');
    expect(pass.presence).toBe(true);
    expect(pass.friends.map((f) => f.name)).toEqual(['Ben']);
    expect(pass.trophies).toHaveLength(30);
    expect(pass.stamps).toHaveLength(40);
    expect(sanitizeVrPass({ ...payload, kind: 'pässe' })).toBeNull();
    expect(sanitizeVrPass(null)).toBeNull();
    expect(sanitizeVrPass({ ...payload, name: '<script>' })!.name).toBe('script');
  });

  it('Prüfbild der VR-App und der Web-App aus denselben 16 Bildern', () => {
    expect([...PAIRING_CHECK_EMOJIS]).toEqual([...PLAYER_EMOJIS]);
  });
});

describe('Stube', () => {
  it('Tür und Regal hängen an der vorderen Wand, frei von Fenster, Leinwand und Kisten', () => {
    for (const spot of [STUBE_DOOR, STUBE_SHELF]) {
      expect(spot.position[2]).toBeCloseTo(ROOM.halfZ - 0.03);
      expect(insideRoom(spot.position, 0)).toBe(true);
      for (const w of WINDOWS.filter((w) => w.wall === 'vorn')) expect(Math.abs(w.center[0] - spot.position[0])).toBeGreaterThan((w.width + spot.width) / 2);
    }
    expect(STUBE_DOOR.position[1] - STUBE_DOOR.height / 2).toBeGreaterThanOrEqual(-0.01);
    expect(Math.abs(STUBE_DOOR.position[0] - SCREEN.position[0])).toBeGreaterThan((STUBE_DOOR.width + SCREEN.width) / 2);
    for (const f of FURNISHINGS.filter((f) => f.position[2] > ROOM.halfZ - 0.8)) expect(Math.abs(f.position[0] - STUBE_DOOR.position[0]), f.model).toBeGreaterThan(STUBE_DOOR.width / 2 + 0.2);
  });

  it('Regal: Pokale und Stempel aus dem Pass, begrenzt; Nachricht hin und zurück', () => {
    const show = showcaseOf(sanitizeVrPass(payload)!);
    expect(show.trophies).toHaveLength(SHELF_TROPHIES);
    expect(show.stamps).toHaveLength(SHELF_STAMPS);
    expect(decodeShowcase(encodeShowcase(show))).toEqual(show);
    const lines = shelfLines(show);
    expect(lines[0]).toBe('🏆 Stube von 🦊 Anna');
    expect(lines).toContain('♞ Spiel 0 · Turnier · 2.12.');
    expect(lines).toContain('Stempel:');
    expect(shelfLines({ ...show, trophies: [], stamps: [] })).toContain('Noch keine Pokale – gewinnt zusammen eine Partie!');
  });

  it('verwirft fremde Nachrichten, die keine Stube sind oder zu groß', () => {
    expect(decodeShowcase('{"t":"z"}')).toBeNull();
    expect(decodeShowcase('kaputt')).toBeNull();
    expect(decodeShowcase(`{"t":"stube","s":{"name":"${'x'.repeat(9000)}"}}`)).toBeNull();
    expect(decodeShowcase('{"t":"stube","s":{"name":"<b>","trophies":[{"game":"x"}]}}')).toEqual({ name: 'b', avatar: '🙂', trophies: [], stamps: [] });
  });

  it('Speicher: eigenes Regal geht an Neue, fremde Regale kommen an', () => {
    const sent: { text: string; to?: string }[] = [];
    const send = (text: string, to?: string) => sent.push({ text, to });
    stubeStore.connect(send);
    const show = showcaseOf(sanitizeVrPass(payload)!);
    stubeStore.setOwn(show);
    expect(sent).toHaveLength(1);
    stubeStore.greet('m2');
    expect(sent[1]?.to).toBe('m2');
    expect(stubeStore.receive('m2', '{"t":"z","s":[]}')).toBe(false);
    expect(stubeStore.receive('m2', encodeShowcase({ ...show, name: 'Ben' }))).toBe(true);
    expect(stubeStore.remote.get('m2')?.name).toBe('Ben');
    stubeStore.setOwn(null);
    stubeStore.disconnect(send);
    expect(stubeStore.remote.size).toBe(0);
  });
});

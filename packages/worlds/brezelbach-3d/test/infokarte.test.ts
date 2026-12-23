import { describe, expect, it } from 'vitest';
import { infoCardLines, infoCardSpeech } from '@brett-und-blatt/hud/light';
import { villageInfoCard, shortReason, type InfoCardContext } from '../src/infokarte';
import type { PlacedBuilding } from '../src/village';

const base: InfoCardContext = {
  tool: 'build',
  hover: [4, 4],
  selectedTypeId: 'brunnen',
  movingItemId: null,
  rot: 0,
  items: [],
  mode: 'baukasse',
  stars: 10,
  unlockedIds: new Set(),
  area: undefined,
  canBuild: true,
};

describe('Infokarte von Mutschelland 3D (G4 #1969)', () => {
  it('zeigt ohne Feld unter dem Zeiger keine Karte', () => {
    expect(villageInfoCard({ ...base, hover: null })).toBeNull();
  });

  it('nennt beim Bauen Größe, Kosten und „Passt hier“', () => {
    const card = villageInfoCard(base)!;
    expect(card.title).toBe('Dorfbrunnen');
    expect(card.rows?.map((r) => r.label)).toEqual(['Größe', 'Kosten', 'Deine Sterne']);
    expect(card.blocked).toEqual([]);
    expect(infoCardSpeech(card)).toContain('Passt hier');
  });

  it('nennt fehlende Sterne und ein besetztes Feld als Sperrgründe', () => {
    const poor = villageInfoCard({ ...base, stars: 0 })!;
    expect(poor.blocked?.[0]).toMatch(/Es fehlen \d+ Sterne?\./);
    expect(infoCardSpeech(poor)).toContain('Geht nicht:');
    const taken = villageInfoCard({ ...base, items: [{ id: 'a', typeId: 'brunnen', gx: 4, gz: 4, rot: 0 }] })!;
    expect(taken.blocked).toContain('Das Feld ist schon belegt.');
  });

  it('im Kreativ-Modus ist alles frei; Gäste dürfen nur ansehen', () => {
    const free = villageInfoCard({ ...base, mode: 'kreativ', stars: 0 })!;
    expect(free.rows?.find((r) => r.label === 'Kosten')?.value).toBe('frei');
    const guest = villageInfoCard({ ...base, canBuild: false })!;
    expect(guest.blocked?.[0]).toMatch(/Tischleitung/);
  });

  it('zeigt beim Abreißen das Gebäude auf dem Feld, sonst nichts', () => {
    const items: PlacedBuilding[] = [{ id: 'a', typeId: 'brunnen', gx: 4, gz: 4, rot: 1 }];
    const card = villageInfoCard({ ...base, tool: 'remove', items })!;
    expect(card.title).toBe('Dorfbrunnen');
    expect(infoCardLines(card).ok).toMatch(/abreißen/);
    expect(villageInfoCard({ ...base, tool: 'remove', items, hover: [10, 10] })).toBeNull();
  });

  it('kürzt Meldungen der Bauregeln', () => {
    expect(shortReason('Feld ist bereits belegt')).toBe('Das Feld ist schon belegt.');
    expect(shortReason('Dieses Land ist noch nicht bebaubar – es wächst mit dem Stadtrecht.')).toBe('Dieses Land ist noch nicht bebaubar.');
  });
});

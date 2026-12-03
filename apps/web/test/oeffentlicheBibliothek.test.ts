import { addAiCards, ALL_BUB_NOTETYPES, emptyCollection } from '@brett-und-blatt/engine';
import { decidePublicPack, emptyPublicLibrary, markUploaded, operatorPublicPacks, ownPublicPacks, PUBLIC_LICENSE, PUBLIC_PENDING_PER_SCHOOL, PUBLIC_UPLOAD_MS, pruneUploads, publicListing, removePublicPack, submitPublicPack, type PublicLibraryState } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { previewOf } from '../src/lib/publicLibrary';

const NOW = Date.UTC(2026, 11, 3);
const WHO = { owner: 'a'.repeat(64), school: 'SCHULE' };
const input = { name: 'Brüche', subject: 'Mathematik', level: 'Klasse 6', topic: 'Bruchrechnung', author: 'Eule', kinds: ['pair', 'fremd'], cards: 12, license: PUBLIC_LICENSE };
const submit = (state: PublicLibraryState, change: Record<string, unknown> = {}, who = WHO) => submitPublicPack(state, { ...input, ...change }, who, NOW);

describe('Öffentliche Bibliothek (#1144)', () => {
  it('verlangt Lizenz, alle Angaben und saubere Wörter', () => {
    const state = emptyPublicLibrary();
    expect(submit(state, { license: '' })).toHaveProperty('error');
    for (const key of ['name', 'subject', 'level', 'topic', 'author']) expect(submit(state, { [key]: ' ' })).toHaveProperty('error');
    expect(submit(state, { author: 'Arschloch' })).toHaveProperty('error');
    expect(submit(state, { cards: 0 })).toHaveProperty('error');
    expect(state.packs).toHaveLength(0);
  });

  it('ist erst nach Datei und Freigabe öffentlich; die Liste verrät weder Besitz noch Schule', () => {
    const state = emptyPublicLibrary();
    const { id } = submit(state) as { id: string };
    expect(decidePublicPack(state, id, true, '', NOW)).toHaveProperty('error');
    expect(markUploaded(state, id, 'b'.repeat(64), 100, NOW)).toBe(false);
    expect(markUploaded(state, id, WHO.owner, 100, NOW)).toBe(true);
    expect(publicListing(state)).toHaveLength(0);
    expect(operatorPublicPacks(state)).toMatchObject([{ status: 'pending', school: 'SCHULE' }]);
    expect(decidePublicPack(state, id, true, '', NOW)).toEqual({ ok: true });
    expect(publicListing(state)).toMatchObject([{ name: 'Brüche', kinds: ['pair'], author: 'Eule' }]);
    expect(JSON.stringify(publicListing(state))).not.toMatch(/SCHULE|aaaa/);
    expect(removePublicPack(state, id, 'b'.repeat(64))).toBe(false);
    expect(removePublicPack(state, id, WHO.owner)).toBe(true);
  });

  it('Ablehnung mit Grund sieht nur die einreichende Person', () => {
    const state = emptyPublicLibrary();
    const { id } = submit(state) as { id: string };
    markUploaded(state, id, WHO.owner, 100, NOW);
    decidePublicPack(state, id, false, ' Lehrbuchtext ', NOW);
    expect(ownPublicPacks(state, WHO.owner)).toMatchObject([{ status: 'rejected', reason: 'Lehrbuchtext' }]);
    expect(publicListing(state)).toHaveLength(0);
    expect(operatorPublicPacks(state)).toHaveLength(0);
  });

  it('begrenzt wartende Einreichungen je Schule und räumt liegengebliebene weg', () => {
    const state = emptyPublicLibrary();
    for (let i = 0; i < PUBLIC_PENDING_PER_SCHOOL; i++) expect(submit(state, { name: `P${i}` })).toHaveProperty('id');
    expect(submit(state)).toHaveProperty('error');
    expect(submit(state, {}, { ...WHO, school: 'ANDERE' })).toHaveProperty('id');
    expect(pruneUploads(state, NOW + PUBLIC_UPLOAD_MS + 1)).toHaveLength(PUBLIC_PENDING_PER_SCHOOL + 1);
    expect(state.packs).toHaveLength(0);
  });

  it('die Vorschau zeigt reinen Text und stellt Auffälliges nach oben', () => {
    const empty = emptyCollection();
    const col = addAiCards({ ...empty, notetypes: [...empty.notetypes, ...ALL_BUB_NOTETYPES] }, 'x', [
      { kind: 'pair', fields: ['<b>Hund</b>', 'dog'] },
      { kind: 'pair', fields: ['du Arschloch', 'x'] },
      { kind: 'cloze', fields: ['{{c1::Berlin::Stadt}} ist groß.', ''] },
    ])!.col;
    const preview = previewOf({ collection: col, media: new Map([['a.png', new Uint8Array(1)], ['b.mp3', new Uint8Array(1)]]) });
    expect(preview.flagged).toBe(1);
    expect(preview.notes[0]!.flagged).toBe(true);
    expect(preview.notes[1]!.front).toBe('Hund');
    expect(preview.notes[2]!.front).toBe('[Berlin] ist groß.');
    expect([preview.media.length, preview.mediaCount]).toEqual([1, 2]);
  });
});

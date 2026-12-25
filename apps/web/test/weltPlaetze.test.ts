import { describe, expect, it } from 'vitest';
import { parseWorldSlotData } from '@brett-und-blatt/online';
import { parseKloetzchenDoc, serializeKloetzchenDoc, type KloetzchenDocument } from '../../../packages/worlds/kloetzchenland/src/storage';
import { KLOETZCHEN_STORAGE_KEY } from '../../../packages/worlds/kloetzchenland/src/storage';
import { KLOETZCHEN_LOCAL_KEY, docTextFromSlotData, localAllowGuestsBuild, slotDataFromDocText, worldBoxId } from '../src/lib/worldSlots';
import { SCOPED_KEYS } from '../src/lib/passes';

/* Welt-Plätze (#1850): lokale Klötzchenland-Welt → Platz → zurück, ohne dass ein Block verloren geht. */

function bigDoc(): KloetzchenDocument {
  const deltas: KloetzchenDocument['deltas'] = [];
  // Mehr als 2048 Änderungen, damit der Speicher ältere als Chunk-Abbilder zusammenfasst (v3).
  for (let i = 0; i < 3000; i += 1) deltas.push(i % 7 === 0 ? [i % 5, 0, Math.floor(i / 500), i % 4096, 3, 1] : [i % 5, 1, Math.floor(i / 500), i % 4096, 4]);
  return {
    v: 2,
    rev: 9,
    seed: 'kloetzchenland-1',
    allowGuestsBuild: false,
    gen: 2,
    kisten: { '3,9,4': [{ item: 'holz', count: 5 }] },
    tiere: { fed: {}, tamed: { a: { kind: 'schaf', owner: 'peer-geheim', follow: true, name: 0, at: [1, 2, 3] } } },
    deltas,
  } as KloetzchenDocument;
}

const cells = (doc: KloetzchenDocument) => new Map(doc.deltas.map((d) => [`${d[0]},${d[1]},${d[2]}:${d[3]}`, `${d[4]}:${d[5] ?? 0}`]));

describe('Welt-Plätze im Browser (#1850)', () => {
  it('nutzt denselben Speicherschlüssel wie Klötzchenland und reist mit dem Pass', () => {
    expect(KLOETZCHEN_LOCAL_KEY).toBe(KLOETZCHEN_STORAGE_KEY);
    expect(SCOPED_KEYS as readonly string[]).toContain('brett-und-blatt:welten-plaetze');
  });

  it('sichert alle Blöcke und Kisten, aber keine Tiere mit Besitzer, und lädt sie unverändert', () => {
    const doc = bigDoc();
    const text = serializeKloetzchenDoc(doc);
    const data = slotDataFromDocText(text);
    if (!data || 'error' in data) throw new Error('kein Platz');
    expect(JSON.stringify(data)).not.toContain('peer-geheim');
    const clean = parseWorldSlotData({ world: 'kloetzchenland', ...data });
    if ('error' in clean) throw new Error(clean.error);
    const back = parseKloetzchenDoc(docTextFromSlotData(clean, localAllowGuestsBuild(text)));
    expect(cells(back)).toEqual(cells(parseKloetzchenDoc(text)));
    expect(back.kisten).toEqual(doc.kisten);
    expect(back.gen).toBe(2);
    expect(back.allowGuestsBuild).toBe(false);
    expect(back.tiere).toBeUndefined();
  });

  it('nimmt den Spielmodus mit (#2230), ohne Angabe bleibt der Text wie bisher', () => {
    const plain = slotDataFromDocText(serializeKloetzchenDoc(bigDoc()));
    const on = slotDataFromDocText(serializeKloetzchenDoc({ ...bigDoc(), modus: 'ueberleben' }));
    if (!plain || 'error' in plain || !on || 'error' in on) throw new Error('kein Platz');
    expect(docTextFromSlotData({ world: 'kloetzchenland', ...plain })).not.toContain('modus');
    expect(parseKloetzchenDoc(docTextFromSlotData({ world: 'kloetzchenland', ...on })).modus).toBe('ueberleben');
  });

  it('nimmt Öfen und Werkbankstufen mit (#1802)', () => {
    const oefen = { '3,9,5': [{ id: 'job1', r: 'br-glas', n: 1, ready: 5000 }] };
    const data = slotDataFromDocText(serializeKloetzchenDoc({ ...bigDoc(), oefen, werkbaenke: { '1,9,1': 2 } }));
    if (!data || 'error' in data) throw new Error('kein Platz');
    const clean = parseWorldSlotData({ world: 'kloetzchenland', ...data });
    if ('error' in clean) throw new Error(clean.error);
    const back = parseKloetzchenDoc(docTextFromSlotData(clean));
    expect(back.oefen).toEqual(oefen);
    expect(back.werkbaenke).toEqual({ '1,9,1': 2 });
  });

  it('ohne Welt gibt es nichts zu sichern', () => {
    expect(slotDataFromDocText(null)).toBeNull();
    expect(slotDataFromDocText('kaputt')).toBeNull();
  });

  it('leitet aus dem Geheimnis eine feste Kennung ab, die es nicht verrät', async () => {
    const id = await worldBoxId('0123456789abcdef0123456789abcdef');
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(id).toBe(await worldBoxId('0123456789abcdef0123456789abcdef'));
    expect(id).not.toContain('0123456789abcdef');
  });
});

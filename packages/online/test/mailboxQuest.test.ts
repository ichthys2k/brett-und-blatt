import { describe, expect, it } from 'vitest';
import { ackQuestItems, addQuestConfirmation, addQuestOffer, applyQuestSetting, applyReport, emptyMailbox, makeRedeemCode, mailboxView, noteMac, parseMailboxPath, questConfirmSigned, questMac, questOfferSigned, questSettingSigned, QUEST_DOMAIN, QUEST_OPEN_MAX, sanitizeStand, verifyQuestConfirm, verifyQuestOffer, verifyQuestSetting, questWire } from '../src';

// Nur ein Testschlüssel – kein echter Schlüssel gehört ins Repo.
const KEY = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
const BOX = 'ab'.repeat(16);
const NOW = 1798000500 * 1000;

/** Von `scripts/hausauftraege/einloese_code.py --trocken` erzeugt: Testvektoren für Home Assistant (docs/spiele/quests-familie-startseite.md). */
const OFFER = { id: 'tisch-decken', vorlage: 'bestaetigt', soll: 1, titel: 'Tisch decken', text: 'Deckst du heute den Abendtisch?', von: 'Mama', belohnung: 'backzeit:10', koop: false, mac: '5287e11ca5a10077a8f04e104b6a8741' };
const OFFER_COOP = { id: 'familie-spielt', vorlage: 'partien', soll: 5, titel: 'Fünf Runden', text: '', von: '', belohnung: 'stempel:Goldstern', koop: true, mac: 'ceadc6d99c7520fab20ac3964627c561' };
const CONFIRM = { quest: 'tisch-decken', mac: '3d90bfff2c49e206acfbbc96a1913108' };
const SETTING_ON = { name: 'erst-aufgabe', wert: 1, zeit: 1798000000, mac: '6e57bdc4f118524e1a3a19e7e01f445f' };
const SETTING_OFF = { name: 'erst-aufgabe', wert: 0, zeit: 1798000100, mac: 'e4c73ef0f12ce1b116eaaa9a0d1f6cc3' };

describe('Quests von zu Hause: Unterschriften', () => {
  it('stimmen mit dem Referenzskript überein (Testvektoren)', async () => {
    expect(await verifyQuestOffer(OFFER, BOX, KEY)).toEqual({ id: 'tisch-decken', tpl: 'bestaetigt', n: 1, title: 'Tisch decken', text: 'Deckst du heute den Abendtisch?', from: 'Mama', reward: 'backzeit:10', coop: false });
    expect(await verifyQuestOffer(OFFER_COOP, BOX, KEY)).toMatchObject({ id: 'familie-spielt', coop: true, reward: 'stempel:Goldstern' });
    expect(await verifyQuestConfirm(CONFIRM, BOX, KEY)).toBe('tisch-decken');
    expect(await verifyQuestSetting(SETTING_ON, BOX, KEY, NOW)).toEqual({ name: 'erst-aufgabe', on: true, zeit: 1798000000 });
    expect(await verifyQuestSetting(SETTING_OFF, BOX, KEY, NOW)).toEqual({ name: 'erst-aufgabe', on: false, zeit: 1798000100 });
  });

  it('gelten nur für diesen Briefkasten und diesen Inhalt', async () => {
    const other = 'cd'.repeat(16);
    expect(await verifyQuestOffer(OFFER, other, KEY)).toBeNull();
    expect(await verifyQuestOffer({ ...OFFER, soll: 2 }, BOX, KEY)).toBeNull();
    expect(await verifyQuestOffer({ ...OFFER, belohnung: 'backzeit:15' }, BOX, KEY)).toBeNull();
    expect(await verifyQuestOffer({ ...OFFER, koop: true }, BOX, KEY)).toBeNull();
    expect(await verifyQuestConfirm(CONFIRM, other, KEY)).toBeNull();
    expect(await verifyQuestConfirm({ ...CONFIRM, quest: 'anderes-ding' }, BOX, KEY)).toBeNull();
    expect(await verifyQuestSetting(SETTING_ON, other, KEY, NOW)).toBeNull();
    expect(await verifyQuestSetting({ ...SETTING_ON, wert: 0 }, BOX, KEY, NOW)).toBeNull();
    // Falscher Schlüssel.
    expect(await verifyQuestOffer(OFFER, BOX, 'ff'.repeat(32))).toBeNull();
  });

  it('eine Gutschein- oder Lob-Unterschrift ist nie eine Quest-Unterschrift (eigene Domäne)', async () => {
    expect(QUEST_DOMAIN).toBe('brett-und-blatt:quest:');
    const code = await makeRedeemCode(KEY, 10, '0123456789abcdef');
    const gutscheinMac = code.split('.')[3]!;
    // Gutschein-Unterschrift über denselben Text, aber mit der Domäne der Gutscheine: ungleich.
    const signed = questConfirmSigned(BOX, 'tisch-decken');
    expect(await questMac(KEY, signed)).not.toBe(gutscheinMac);
    expect(await verifyQuestConfirm({ quest: 'tisch-decken', mac: gutscheinMac }, BOX, KEY)).toBeNull();
    // Ein Lob mit passender Zeichenfolge: auch das gilt nicht als Bestätigung.
    const lobMac = await noteMac(KEY, BOX, '0123456789abcdef', '', 'x');
    expect(await verifyQuestConfirm({ quest: 'tisch-decken', mac: lobMac }, BOX, KEY)).toBeNull();
    // Und umgekehrt: Eine Quest-Unterschrift ist kein Lob.
    expect(CONFIRM.mac).not.toBe(await noteMac(KEY, BOX, '0123456789abcdef', 'stern', ''));
  });

  it('lehnt falsche Form ab (Titel, Kennung, Soll, Belohnung, Steuerzeichen, Zeit)', async () => {
    const sign = (fields: typeof OFFER) => questMac(KEY, questOfferSigned(BOX, { id: fields.id, tpl: fields.vorlage, n: fields.soll, title: fields.titel, text: fields.text, from: fields.von, reward: fields.belohnung, coop: fields.koop }));
    const bad = async (patch: Partial<typeof OFFER>) => {
      const o = { ...OFFER, ...patch };
      return verifyQuestOffer({ ...o, mac: await sign(o) }, BOX, KEY);
    };
    expect(await bad({})).not.toBeNull();
    expect(await bad({ titel: '' })).toBeNull();
    expect(await bad({ titel: 'x'.repeat(41) })).toBeNull();
    expect(await bad({ text: 'y'.repeat(121) })).toBeNull();
    expect(await bad({ von: 'z'.repeat(25) })).toBeNull();
    expect(await bad({ titel: 'Zwei  Leerzeichen' })).toBeNull();
    expect(await bad({ titel: 'Zeile\nzwei' })).toBeNull();
    expect(await bad({ id: 'AB' })).toBeNull();
    expect(await bad({ id: 'Ungültig!' })).toBeNull();
    expect(await bad({ soll: 0 })).toBeNull();
    expect(await bad({ soll: 501 })).toBeNull();
    expect(await bad({ soll: 1.5 })).toBeNull();
    expect(await bad({ belohnung: 'backzeit:0' })).toBeNull();
    expect(await bad({ belohnung: 'backzeit:100' })).toBeNull();
    expect(await bad({ belohnung: 'gold:5' })).toBeNull();
    expect(await bad({ vorlage: 'Große Vorlage' })).toBeNull();
    expect(await verifyQuestOffer(null, BOX, KEY)).toBeNull();
    expect(await verifyQuestOffer({ ...OFFER, mac: 'zz' }, BOX, KEY)).toBeNull();
    // Einstellung: nur 0/1, nur bekannter Name, Zeit nicht weit in der Zukunft.
    const set = async (patch: Record<string, unknown>) => {
      const o = { name: 'erst-aufgabe', wert: 1, zeit: 1798000000, ...patch };
      return verifyQuestSetting({ ...o, mac: await questMac(KEY, questSettingSigned(BOX, String(o.name), o.wert === 1, Number(o.zeit))) }, BOX, KEY, NOW);
    };
    expect(await set({})).not.toBeNull();
    expect(await set({ name: 'alles-aus' })).toBeNull();
    expect(await set({ wert: 2 })).toBeNull();
    expect(await set({ zeit: NOW / 1000 + 3 * 86400 })).toBeNull();
    expect(await set({ zeit: 0 })).toBeNull();
  });
});

describe('Quests von zu Hause: Zustand im Briefkasten', () => {
  it('Angebote und Bestätigungen: neu, schon da, voll; quittieren löscht', async () => {
    let state = emptyMailbox(1);
    const offer = (await verifyQuestOffer(OFFER, BOX, KEY))!;
    const first = addQuestOffer(state, offer, 2);
    expect(first.outcome).toBe('ok');
    expect(addQuestOffer(first.state, offer, 3).outcome).toBe('again');
    state = first.state;
    expect(questWire(state.quests![0]!)).toEqual({ id: 'tisch-decken', vorlage: 'bestaetigt', soll: 1, titel: 'Tisch decken', text: 'Deckst du heute den Abendtisch?', von: 'Mama', belohnung: 'backzeit:10', koop: false });
    for (let i = 0; i < QUEST_OPEN_MAX; i++) state = addQuestOffer(state, { ...offer, id: `quest-${i + 100}` }, 4).state;
    expect(state.quests).toHaveLength(QUEST_OPEN_MAX);
    expect(addQuestOffer(state, { ...offer, id: 'noch-eine' }, 5).outcome).toBe('full');

    const confirmed = addQuestConfirmation(emptyMailbox(1), 'tisch-decken', 2);
    expect(confirmed.state.confirmed).toEqual(['tisch-decken']);
    expect(addQuestConfirmation(confirmed.state, 'tisch-decken', 3).outcome).toBe('again');

    const both = { ...state, confirmed: ['tisch-decken'] };
    expect(ackQuestItems(both, {})).toBeNull();
    const after = ackQuestItems(both, { quests: ['tisch-decken'], confirmed: ['tisch-decken'] })!;
    expect(after.confirmed).toBeUndefined();
    expect(after.quests).toHaveLength(QUEST_OPEN_MAX - 1);
  });

  it('der Elternschalter: nur Neueres überschreibt, Aufheben geht, nichts wird beim Quittieren gelöscht', () => {
    let state = emptyMailbox(1);
    const on = applyQuestSetting(state, 'erst-aufgabe', true, 100, 2);
    expect(on.state.settings?.erstAufgabe).toEqual({ on: true, zeit: 100 });
    // Eine ältere „Aus“-Nachricht (verspätet eingetroffen) ändert nichts.
    expect(applyQuestSetting(on.state, 'erst-aufgabe', false, 99, 3).outcome).toBe('again');
    expect(applyQuestSetting(on.state, 'erst-aufgabe', false, 100, 3).outcome).toBe('again');
    const off = applyQuestSetting(on.state, 'erst-aufgabe', false, 101, 4);
    expect(off.state.settings?.erstAufgabe).toEqual({ on: false, zeit: 101 });
    state = off.state;
    expect(ackQuestItems(state, { quests: ['x-y-z'] })).toBeNull();
    expect(state.settings?.erstAufgabe?.on).toBe(false);
  });

  it('Zähler: nur Kennung und Zahl, begrenzt; sie erscheinen in der Sicht', () => {
    expect(sanitizeStand([{ quest: 'tisch-decken', n: 1 }, { quest: 'tisch-decken', n: 3 }])).toEqual([{ quest: 'tisch-decken', n: 3 }]);
    expect(sanitizeStand([])).toBeNull();
    expect(sanitizeStand([{ quest: 'tisch-decken', n: -1 }])).toBeNull();
    expect(sanitizeStand([{ quest: 'tisch-decken', n: 501 }])).toBeNull();
    expect(sanitizeStand([{ quest: 'Name Hier', n: 1 }])).toBeNull();
    expect(sanitizeStand(Array.from({ length: 11 }, (_, i) => ({ quest: `quest-${i}0`, n: 1 })))).toBeNull();
    // Zusätzliche Felder (etwa ein Name) kommen nie an: nur quest und n werden übernommen.
    expect(sanitizeStand([{ quest: 'tisch-decken', n: 2, name: 'Anna', antwort: '42' }])).toEqual([{ quest: 'tisch-decken', n: 2 }]);
    const state = applyReport(emptyMailbox(1), { stand: [{ quest: 'tisch-decken', n: 2 }] }, 2)!;
    expect(mailboxView(state)).toEqual({ open: 0, stand: [{ quest: 'tisch-decken', n: 2 }] });
    expect(applyReport(state, { stand: [{ quest: 'tisch-decken', n: 2 }] }, 3)).toBeNull();
  });

  it('die Pfade für Quest, Bestätigung und Einstellung gibt es', () => {
    for (const action of ['quest', 'bestaetigen', 'einstellung']) expect(parseMailboxPath(`/briefkasten/${BOX}/${action}`)).toEqual({ id: BOX, action });
  });
});

import { describe, expect, it } from 'vitest';
import { buildExport, DROPPED_KEYS } from '../src/lib/passExportCore';
import { SCOPED_KEYS } from '../src/lib/passes';

const SECRETS = {
  token: 'a3f9c1d27b5e4f60a3f9c1d27b5e4f60',
  passKey: 'PASSKEY-9f8e7d6c5b4a39281716',
  childToken: 'c0ffee00c0ffee00c0ffee00c0ffee00',
  childSync: 'CHILDSYNC1234567',
  childKey: 'CHILDPASSKEY-112233445566',
  sync: 'ABCDEFGHJKMNPQRS',
  syncFormatted: 'ABCD-EFGH-JKMN-PQRS',
  player: '🐶🐱🦊🐻',
  lockAuth: 'lockauth-0123456789abcdef',
  apiKey: 'sk-test-1234567890abcdefghij',
  shareKey: 'shareKEY_abcdef123456',
  push: 'https://push.example.org/send/abcdefgh',
  p256dh: 'BPushPublicKey-0123456789',
  friendSecret: 'friend-secret-abcdefghij',
  voucher: 'GUTSCHEIN-ABCD-1234',
};
const PIN = '483920';

const entries: Record<string, string> = {
  'brett-und-blatt:geraet': JSON.stringify(SECRETS.token),
  'brett-und-blatt:passschluessel': JSON.stringify(SECRETS.passKey),
  'brett-und-blatt:spielercode': JSON.stringify(SECRETS.player),
  'brett-und-blatt:schloss': JSON.stringify({ auth: SECRETS.lockAuth, pin: PIN }),
  'brett-und-blatt:ki-schluessel': JSON.stringify({ apiKey: SECRETS.apiKey }),
  'brett-und-blatt:farbensortierer:sicherung': JSON.stringify({ code: SECRETS.sync, lastSync: 1 }),
  'brett-und-blatt:klassenausweise': JSON.stringify([{ name: 'Fremdkind', token: SECRETS.childToken, syncCode: SECRETS.childSync, passKey: SECRETS.childKey, pin: PIN }]),
  'brett-und-blatt:freunde': JSON.stringify([{ name: 'Mia', avatar: '🦊', since: 1, secret: SECRETS.friendSecret }]),
  'brett-und-blatt:gutscheine': JSON.stringify([SECRETS.voucher]),
  'brett-und-blatt:blatt-links': JSON.stringify({ a: `https://spiele.lipponer.de/#/blatt?k=${SECRETS.shareKey}` }),
  'brett-und-blatt:profil': JSON.stringify({ name: 'Ada', avatar: '🦉' }),
  // Ein unbekannter Eintrag mit geheimen Feldern und dem Geräte-Geheimnis im Freitext.
  'brett-und-blatt:spaeter-dazu': JSON.stringify({ endpoint: SECRETS.push, keys: { p256dh: SECRETS.p256dh }, token: 'x-other-token-000', note: `mein token ${SECRETS.token}` }),
};

describe('Datenexport', () => {
  const files = buildExport({
    now: 0,
    name: 'Ada',
    entries,
    extraSecrets: [SECRETS.sync, SECRETS.syncFormatted],
    anki: [{ name: 'Vokabeln', key: 'Haus', note: SECRETS.passKey }],
    files: { media: [], map: null },
    server: [
      { id: 'klassen', title: 'Klassen', data: [{ token: 'server-token-123456', text: `${SECRETS.passKey} ${SECRETS.syncFormatted}`, pin: PIN, syncCode: SECRETS.childSync }] },
      { id: 'geteilt', title: 'Geteilt', data: { [SECRETS.token]: SECRETS.childKey } },
    ],
  });
  const all = Object.entries(files)
    .map(([path, text]) => `${path}\n${text}`)
    .join('\n');

  it('enthält keine Geheimnisse', () => {
    for (const [name, secret] of Object.entries(SECRETS)) expect(all.includes(secret), name).toBe(false);
    for (const secret of [PIN, 'server-token-123456', 'x-other-token-000', 'Fremdkind']) expect(all.includes(secret), secret).toBe(false);
  });

  it('enthält die eigenen Angaben und die Übersicht', () => {
    expect(files['geraet/pass.json']).toContain('Ada');
    expect(files['geraet/pass.json']).toContain('Mia');
    expect(files['LIESMICH.html']).toContain('Bewusst nicht enthalten');
    expect(files['server/klassen.json']).toBeDefined();
    // Lernkarten behalten auch Felder, die „key“ heißen.
    expect(files['geraet/lernkarten.json']).toContain('Haus');
  });

  it('kennt jeden ausgelassenen Eintrag als Eintrag eines Passes', () => {
    for (const key of Object.keys(DROPPED_KEYS)) expect(SCOPED_KEYS as readonly string[]).toContain(`brett-und-blatt:${key}`);
  });
});

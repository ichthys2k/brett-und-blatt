import { describe, expect, it } from 'vitest';
import { ORG_MAX_ROOMS, ORG_ROOM_TTL_MS, announceOrgRoom, closeOrgRoom, ORG_INVITE_ATTEMPTS, ORG_INVITE_BLOCK_MS, ORG_INVITE_TTL_MS, ORG_LOG_MAX, ORG_MAX_MEMBERS, answerOffer, configureOrg, createInvite, createOrg, enrollOrgMember, leaveOrg, offerRoles, orgCapabilitiesOf, orgView, parseOrgCode, randomOrgCode, redeemInvite, removeOrgMember, revokeInvite, revokeRoles, rolesOf, type OrgState } from '../src/org';

const NOW = 1_000_000;
const A = 'kennung-betreiber-0001';
const B = 'kennung-leitung-000002';
const C = 'kennung-gast-0000003';
const D = 'kennung-gast-0000004';

function org(): OrgState {
  const state = createOrg('🦊🦊🦊🦊🦊🦊', { name: 'SV Beispiel', kind: 'verein' }, { token: A, name: 'Bea', avatar: '🦊' }, NOW);
  if (typeof state === 'string') throw new Error(state);
  return state;
}
const err = (r: unknown) => ('error' in (r as object) ? (r as { error: string }).error : null);
const invited = (state: OrgState, token: string, roles: string[], name = 'Gast') => {
  const made = createInvite(state, A, roles, NOW) as { code: string };
  expect(redeemInvite(state, { token, name }, made.code, NOW)).toEqual({ ok: true });
};

describe('Organisation (#227)', () => {
  it('Anlegen: Anleger wird Betreiber, Eingaben werden geprüft, Code lässt sich lesen', () => {
    const state = org();
    expect(rolesOf(state, A)).toEqual(['operator']);
    expect(orgCapabilitiesOf(state, A)).toContain('manageRoles');
    expect(typeof createOrg('x', { name: '', kind: 'verein' }, { token: A, name: 'Bea' }, NOW)).toBe('string');
    expect(typeof createOrg('x', { name: 'Test', kind: 'firma' }, { token: A, name: 'Bea' }, NOW)).toBe('string');
    const code = randomOrgCode((n) => 3 % n);
    expect(parseOrgCode(code)).toBe(code);
    expect(parseOrgCode(`https://x/#/org/${encodeURIComponent(code)}`)).toBe(code);
    expect(parseOrgCode('abc')).toBeNull();
  });

  it('Einmal-Einladung: Rolle kommt an, der Code gilt nur einmal', () => {
    const state = org();
    const made = createInvite(state, A, ['lead'], NOW) as { code: string; id: string };
    expect(made.code).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
    expect(redeemInvite(state, { token: B, name: 'Lea' }, made.code.toLowerCase(), NOW + 1)).toEqual({ ok: true });
    expect(rolesOf(state, B)).toEqual(['lead']);
    expect(err(redeemInvite(state, { token: C, name: 'Cem' }, made.code, NOW + 2))).toBeTruthy();
    expect(rolesOf(state, C)).toEqual([]);
  });

  it('Einladung läuft nach 24 Stunden ab, falsche Codes sperren zeitweise', () => {
    const state = org();
    const made = createInvite(state, A, ['referee'], NOW) as { code: string };
    expect(err(redeemInvite(state, { token: C, name: 'Cem' }, made.code, NOW + ORG_INVITE_TTL_MS + 1))).toBeTruthy();
    const other = org();
    const fresh = createInvite(other, A, ['referee'], NOW) as { code: string };
    for (let i = 0; i < ORG_INVITE_ATTEMPTS; i++) redeemInvite(other, { token: D, name: 'Dina' }, 'AAAAAAAA', NOW + 10);
    expect(err(redeemInvite(other, { token: D, name: 'Dina' }, fresh.code, NOW + 20))).toMatch(/Zu viele/);
    expect(redeemInvite(other, { token: D, name: 'Dina' }, fresh.code, NOW + 10 + ORG_INVITE_BLOCK_MS + 1)).toEqual({ ok: true });
  });

  it('Direkt eintragen (#816): Betreiber und Leitung ja, Gäste nein; ohne Rolle, nur einmal, mit Protokoll', () => {
    const state = org();
    invited(state, B, ['lead'], 'Lea');
    invited(state, C, [], 'Cem');
    expect(err(enrollOrgMember(state, C, { token: D, name: 'Dina' }, NOW))).toMatch(/darfst/);
    expect(err(enrollOrgMember(state, 'fremd-0000000001', { token: D, name: 'Dina' }, NOW))).toBeTruthy();
    expect(err(enrollOrgMember(state, A, { token: 'kurz', name: 'Dina' }, NOW))).toBeTruthy();
    expect(err(enrollOrgMember(state, A, { token: D, name: '' }, NOW))).toBeTruthy();
    expect(enrollOrgMember(state, B, { token: D, name: 'Dina', avatar: '🐸' }, NOW + 5)).toEqual({ ok: true, added: true });
    expect(rolesOf(state, D)).toEqual([]);
    expect(state.members[D]).toMatchObject({ name: 'Dina', avatar: '🐸', via: 'direct' });
    expect(state.log.at(-1)).toMatchObject({ action: 'join', by: state.members[B]!.id, subject: state.members[D]!.id });
    expect(enrollOrgMember(state, A, { token: D, name: 'Dina' }, NOW + 6)).toEqual({ ok: true, added: false });
    configureOrg(state, A, { leaderMayGrant: false }, NOW + 7);
    expect(err(enrollOrgMember(state, B, { token: 'kennung-neu-00000005', name: 'Emil' }, NOW + 8))).toMatch(/darfst/);
  });

  it('Vergabe nach Regeln: Leitung nur darunter, nicht bei abgeschalteter Vergabe', () => {
    const state = org();
    invited(state, B, ['lead'], 'Lea');
    expect(err(createInvite(state, B, ['lead'], NOW))).toBeTruthy();
    expect(err(createInvite(state, B, ['operator'], NOW))).toBeTruthy();
    expect(err(createInvite(state, B, ['referee'], NOW))).toBeNull();
    expect(configureOrg(state, A, { leaderMayGrant: false }, NOW)).toEqual({ ok: true });
    expect(err(createInvite(state, B, ['referee'], NOW))).toBeTruthy();
    expect(err(configureOrg(state, B, { name: 'Neu' }, NOW))).toBeTruthy();
    expect(err(createInvite(state, C, ['screen'], NOW))).toBeTruthy();
  });

  it('Direktes Angebot gilt erst nach Annahme, Ablehnen lässt nichts zurück', () => {
    const state = org();
    invited(state, C, []);
    const id = Object.values(state.members).find((m) => m.name === 'Gast')!.id;
    expect(offerRoles(state, A, id, ['referee', 'registration'], NOW)).toEqual({ ok: true });
    expect(rolesOf(state, C)).toEqual([]);
    expect(answerOffer(state, C, true, NOW)).toEqual({ ok: true });
    expect(rolesOf(state, C)).toEqual(['referee', 'registration']);
    expect(offerRoles(state, A, id, ['minutes'], NOW)).toEqual({ ok: true });
    answerOffer(state, C, false, NOW);
    expect(rolesOf(state, C)).toEqual(['referee', 'registration']);
    expect(err(offerRoles(state, C, id, ['screen'], NOW))).toBeTruthy();
  });

  it('Entzug: einzelne Rolle, letzter Betreiber bleibt, Fremde dürfen nichts', () => {
    const state = org();
    invited(state, C, ['referee', 'minutes']);
    const id = Object.values(state.members).find((m) => m.name === 'Gast')!.id;
    expect(revokeRoles(state, A, id, ['referee'], NOW)).toEqual({ ok: true });
    expect(rolesOf(state, C)).toEqual(['minutes']);
    const mine = state.members[A]!.id;
    expect(err(revokeRoles(state, A, mine, ['operator'], NOW))).toMatch(/mindestens einen Betreiber/);
    expect(err(revokeRoles(state, D, id, ['minutes'], NOW))).toBeTruthy();
  });

  it('Mitglieder entfernen und austreten: nur Betreiber entfernt, der letzte Betreiber geht nicht', () => {
    const state = org();
    invited(state, B, ['lead'], 'Lea');
    invited(state, C, ['referee']);
    const lea = state.members[B]!.id;
    const gast = state.members[C]!.id;
    expect(err(removeOrgMember(state, B, gast, NOW))).toBeTruthy();
    expect(removeOrgMember(state, A, gast, NOW)).toEqual({ ok: true });
    expect(state.members[C]).toBeUndefined();
    expect(err(removeOrgMember(state, A, state.members[A]!.id, NOW))).toBeTruthy();
    expect(err(leaveOrg(state, A, NOW))).toBeTruthy();
    expect(leaveOrg(state, B, NOW)).toEqual({ ok: true });
    expect(state.members[B]).toBeUndefined();
    expect(lea).toBeTruthy();
  });

  it('Sicht: Fremde sehen nichts, Mitglieder die Liste, Leitung Einladungen und Protokoll, nie Codes', () => {
    const state = org();
    invited(state, B, ['lead'], 'Lea');
    invited(state, C, ['referee']);
    const made = createInvite(state, A, ['screen'], NOW) as { code: string };
    const stranger = orgView(state, D, NOW);
    expect(stranger.me).toBeNull();
    expect(stranger.members).toEqual([]);
    const guest = orgView(state, C, NOW);
    expect(guest.members.length).toBe(3);
    expect(guest.invites).toEqual([]);
    expect(guest.log).toEqual([]);
    const lead = orgView(state, B, NOW);
    expect(lead.invites.length).toBe(1);
    expect(lead.log.length).toBeGreaterThan(0);
    expect(JSON.stringify(lead)).not.toContain(made.code);
    expect(JSON.stringify(lead)).not.toContain(A);
    expect(revokeInvite(state, A, lead.invites[0]!.id, NOW)).toEqual({ ok: true });
  });

  it('Obergrenze nach Art, Protokoll bleibt begrenzt, nicht freigegebene Organisation ist stumm', () => {
    expect(ORG_MAX_MEMBERS).toEqual({ verein: 200, schule: 200, klasse: 40 });
    const klasse = createOrg('k', { name: 'Klasse 5a', kind: 'klasse' }, { token: A, name: 'Bea' }, NOW) as OrgState;
    for (let i = 1; i < ORG_MAX_MEMBERS.klasse; i++) klasse.members[`kennung-schueler-${String(i).padStart(4, '0')}`] = { id: `s${i}`, name: 'S', avatar: '🦊', roles: [], offered: [], joinedAt: NOW, via: 'invite' };
    const made = createInvite(klasse, A, [], NOW) as { code: string };
    expect(err(redeemInvite(klasse, { token: C, name: 'Cem' }, made.code, NOW))).toMatch(/voll/);
    const state = org();
    for (let i = 0; i < ORG_LOG_MAX + 20; i++) configureOrg(state, A, { leaderMayGrant: true }, NOW + i);
    expect(state.log.length).toBe(ORG_LOG_MAX);
    const pending = createOrg('p', { name: 'Neu', kind: 'schule' }, { token: A, name: 'Bea' }, NOW, 'pending') as OrgState;
    expect(orgCapabilitiesOf(pending, A)).toEqual([]);
    expect(err(createInvite(pending, A, ['referee'], NOW))).toBeTruthy();
  });
});

describe('Klassen einer Schule (#741)', () => {
  const schule = () => {
    const state = createOrg('🐶🐶🐶🐶🐶🐶', { name: 'Musterschule', kind: 'schule' }, { token: A, name: 'Bea', avatar: '🦊' }, NOW) as OrgState;
    invited(state, C, ['teacher'], 'Frau Kunz');
    invited(state, D, [], 'Gast');
    return state;
  };

  it('Lehrkräfte beantragen, Betreiber und Leitung bestätigen oder lehnen ab, nur sie lösen', async () => {
    const { requestClass, decideClass, detachClass, dropClass, mayRequestClass } = await import('../src/org');
    const state = schule();
    expect(mayRequestClass(state, C)).toBe(true);
    expect(mayRequestClass(state, D)).toBe(false);
    expect(err(requestClass(state, D, '🐱🐱🐱🐱🐱🐱', '6b', NOW))).toBe('Nur Lehrkräfte dieser Schule können Klassen zuordnen.');
    expect(requestClass(state, C, '🐱🐱🐱🐱🐱🐱', '6b', NOW)).toEqual({ ok: true });
    const view = orgView(state, A, NOW);
    expect(view.classRequests?.map((r) => [r.name, r.byName])).toEqual([['6b', 'Frau Kunz']]);
    expect(orgView(state, C, NOW).classRequests).toBeUndefined();
    expect(err(decideClass(state, C, '🐱🐱🐱🐱🐱🐱', true, NOW))).toBe('Das dürfen nur Betreiber und Leitung der Schule.');
    expect(decideClass(state, A, '🐱🐱🐱🐱🐱🐱', true, NOW)).toMatchObject({ ok: true, className: '6b' });
    expect(orgView(state, A, NOW).classes).toEqual([{ code: '🐱🐱🐱🐱🐱🐱', name: '6b', at: NOW }]);
    expect(err(requestClass(state, C, '🐱🐱🐱🐱🐱🐱', '6b', NOW))).toBe('Die Klasse gehört schon zur Schule.');
    expect(err(detachClass(state, C, '🐱🐱🐱🐱🐱🐱'))).toBe('Das dürfen nur Betreiber und Leitung der Schule.');
    expect(detachClass(state, A, '🐱🐱🐱🐱🐱🐱')).toEqual({ ok: true });
    expect(orgView(state, A, NOW).classes).toEqual([]);
    requestClass(state, C, '🐸🐸🐸🐸🐸🐸', '7a', NOW);
    expect(decideClass(state, A, '🐸🐸🐸🐸🐸🐸', false, NOW)).toMatchObject({ ok: true });
    expect(orgView(state, A, NOW).classes).toEqual([]);
    requestClass(state, C, '🐸🐸🐸🐸🐸🐸', '7a', NOW);
    expect(dropClass(state, '🐸🐸🐸🐸🐸🐸')).toBe(true);
    expect(orgView(state, A, NOW).classRequests).toEqual([]);
  });

  it('nur Schulen nehmen Klassen an; ein Verein zeigt keine Klassenliste', async () => {
    const { mayRequestClass } = await import('../src/org');
    const verein = org();
    invited(verein, C, ['teacher']);
    expect(mayRequestClass(verein, C)).toBe(false);
    expect(orgView(verein, A, NOW).classes).toBeUndefined();
  });
});

describe('Schulgeräte und Schulsicht (#742, #744)', () => {
  it('öffentliche Klassenliste nur für aktive Schulen, Ansicht nur für die Schulleitung und nur für eigene Klassen', async () => {
    const { requestClass, decideClass, schoolClassList, maySeeSchoolClass } = await import('../src/org');
    const state = createOrg('🐶🐶🐶🐶🐶🐶', { name: 'Musterschule', kind: 'schule' }, { token: A, name: 'Bea', avatar: '🦊' }, NOW) as OrgState;
    invited(state, C, ['teacher'], 'Frau Kunz');
    requestClass(state, C, '🐱🐱🐱🐱🐱🐱', '6b', NOW);
    expect(schoolClassList(state)).toEqual({ name: 'Musterschule', classes: [] });
    decideClass(state, A, '🐱🐱🐱🐱🐱🐱', true, NOW);
    expect(schoolClassList(state)).toEqual({ name: 'Musterschule', classes: [{ code: '🐱🐱🐱🐱🐱🐱', name: '6b' }] });
    expect(JSON.stringify(schoolClassList(state))).not.toContain('kennung');
    expect(maySeeSchoolClass(state, A, '🐱🐱🐱🐱🐱🐱')).toBe(true);
    expect(maySeeSchoolClass(state, C, '🐱🐱🐱🐱🐱🐱')).toBe(false);
    expect(maySeeSchoolClass(state, A, '🐸🐸🐸🐸🐸🐸')).toBe(false);
    expect(schoolClassList(org())).toBeNull();
  });
});

describe('Paket-Bibliothek der Schule (#1056)', () => {
  const E = 'kennung-lehrkraft-005';
  const key = (c: string) => c.repeat(43);
  const schule = () => {
    const state = createOrg('🐻🐻🐻🐻🐻🐻', { name: 'Musterschule', kind: 'schule' }, { token: A, name: 'Bea', avatar: '🦊' }, NOW) as OrgState;
    invited(state, C, ['teacher'], 'Frau Kunz');
    invited(state, E, ['teacher'], 'Herr Lang');
    invited(state, D, [], 'Gast');
    return state;
  };

  it('Lehrkräfte stellen ein und sehen die Bibliothek samt Schlüssel; Gäste und Fremde nicht', async () => {
    const { addLibraryPack, mayUseLibrary } = await import('../src/org');
    const state = schule();
    expect(mayUseLibrary(state, C)).toBe(true);
    expect(mayUseLibrary(state, D)).toBe(false);
    expect(err(addLibraryPack(state, D, { name: 'Bio', key: key('a') }, NOW))).toBe('Nur Lehrkräfte dieser Schule können Pakete einstellen.');
    expect(err(addLibraryPack(state, C, { name: 'Bio', key: 'kurz' }, NOW))).toBe('Name oder Link des Pakets fehlt.');
    expect(addLibraryPack(state, C, { name: 'Photosynthese', key: key('a'), subject: 'Biologie', level: 'Klasse 7', cards: 15 }, NOW)).toEqual({ ok: true });
    expect(addLibraryPack(state, E, { name: 'Ablativ', key: key('b'), subject: 'Latein', cards: 20 }, NOW + 5)).toEqual({ ok: true });
    const seen = orgView(state, E, NOW).library!;
    expect(seen.map((p) => [p.name, p.subject, p.byName, p.mine])).toEqual([
      ['Ablativ', 'Latein', 'Herr Lang', true],
      ['Photosynthese', 'Biologie', 'Frau Kunz', false],
    ]);
    expect(seen[1]!.key).toBe(key('a'));
    expect(orgView(state, D, NOW).library).toBeUndefined();
    expect(orgView(state, 'fremd-geraet-00001', NOW).library).toBeUndefined();
  });

  it('derselbe Link ersetzt; zurückziehen darf nur, wer eingestellt hat, oder die Leitung', async () => {
    const { addLibraryPack, removeLibraryPack } = await import('../src/org');
    const state = schule();
    addLibraryPack(state, C, { name: 'Photosynthese', key: key('a'), cards: 15 }, NOW);
    expect(err(addLibraryPack(state, E, { name: 'Fremd', key: key('a') }, NOW))).toBe('Dieses Paket hat jemand anderes eingestellt.');
    expect(addLibraryPack(state, C, { name: 'Photosynthese 2', key: key('a'), cards: 18 }, NOW + 1)).toEqual({ ok: true });
    expect(state.library).toHaveLength(1);
    expect(state.library![0]).toMatchObject({ name: 'Photosynthese 2', cards: 18 });
    const id = state.library![0]!.id;
    expect(err(removeLibraryPack(state, E, id))).toBe('Zurückziehen kann nur, wer es eingestellt hat, oder die Leitung.');
    expect(removeLibraryPack(state, A, id)).toEqual({ ok: true });
    expect(state.library).toEqual([]);
  });

  it('ein Verein hat keine Bibliothek', async () => {
    const { addLibraryPack } = await import('../src/org');
    const verein = org();
    invited(verein, C, ['teacher']);
    expect(err(addLibraryPack(verein, C, { name: 'X', key: key('c') }, NOW))).toBe('Nur Lehrkräfte dieser Schule können Pakete einstellen.');
    expect(orgView(verein, A, NOW).library).toBeUndefined();
  });
});

describe('KI-Kontingent der Schule (#1055)', () => {
  it('Lehrkraft, Leitung und Betreiber einer aktiven Schule; Gäste und Vereine nicht', async () => {
    const { orgAiAllowance } = await import('../src/org');
    const schule = createOrg('🐯🐯🐯🐯🐯🐯', { name: 'Musterschule', kind: 'schule' }, { token: A, name: 'Bea', avatar: '🦊' }, NOW) as OrgState;
    invited(schule, C, ['teacher'], 'Frau Kunz');
    invited(schule, D, [], 'Gast');
    expect(orgAiAllowance(schule, C)).toEqual({ member: schule.members[C]!.id, school: 'Musterschule' });
    expect(orgAiAllowance(schule, A)).not.toBeNull();
    expect(orgAiAllowance(schule, D)).toBeNull();
    expect(orgAiAllowance({ ...schule, status: 'blocked' }, C)).toBeNull();
    const verein = org();
    invited(verein, C, ['teacher']);
    expect(orgAiAllowance(verein, C)).toBeNull();
  });
});

describe('Offene Räume des Vereins (#756)', () => {
  const ROOM = '🦊🦊🦊🦊';
  const room = (i: number) => ['🦊', '🐻', '🐶', '🐸', '🍎', '🚀', '🐢'][i]!.repeat(4);
  it('Mitglieder melden Räume und sehen die Liste; Fremde nicht', () => {
    const state = org();
    invited(state, C, []);
    expect(announceOrgRoom(state, C, ROOM, NOW)).toEqual({ ok: true });
    expect(orgView(state, A, NOW).rooms?.map((r) => [r.code, r.name, r.mine])).toEqual([[ROOM, 'Gast', false]]);
    expect(orgView(state, C, NOW).rooms?.[0]?.mine).toBe(true);
    expect(orgView(state, D, NOW).rooms).toBeUndefined();
    expect(err(announceOrgRoom(state, D, ROOM, NOW))).toMatch(/nicht in diesem Verein/);
    expect(err(announceOrgRoom(state, A, 'kaputt', NOW))).toMatch(/Tischcode/);
  });
  it('Räume verfallen nach sechs Stunden, höchstens fünf; Schließen: Eigener oder Leitung', () => {
    const state = org();
    invited(state, C, []);
    invited(state, D, []);
    for (let i = 0; i < 6; i++) announceOrgRoom(state, C, room(i), NOW + i);
    expect(orgView(state, A, NOW + 10).rooms).toHaveLength(ORG_MAX_ROOMS);
    expect(orgView(state, A, NOW + ORG_ROOM_TTL_MS + 100).rooms).toEqual([]);
    expect(err(closeOrgRoom(state, D, room(5)))).toMatch(/Leitung/);
    expect(closeOrgRoom(state, C, room(5))).toEqual({ ok: true });
    expect(closeOrgRoom(state, A, room(4))).toEqual({ ok: true });
    expect(err(closeOrgRoom(state, A, room(4)))).toMatch(/in der Liste nicht/);
  });
  it('Schulen und gesperrte Vereine haben keine Liste', () => {
    const school = createOrg('x', { name: 'Schule', kind: 'schule' }, { token: A, name: 'Bea' }, NOW) as OrgState;
    expect(err(announceOrgRoom(school, A, ROOM, NOW))).toMatch(/Nur Vereine/);
    const state = org();
    state.status = 'blocked';
    expect(err(announceOrgRoom(state, A, ROOM, NOW))).toBeTruthy();
  });
});

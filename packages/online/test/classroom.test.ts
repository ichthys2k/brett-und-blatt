import { describe, expect, it } from 'vitest';
import { CLASS_GOALS, CLASS_GOAL_MAX_DAY_SECONDS, CLASS_GOAL_MAX_STEP_SECONDS } from '../src/classgoal';
import { CLASS_COOP_SPEC_MAX, CLASS_COOP_TARGET_MAX, CLASS_MAX_COOP, addClassCoop, removeClassCoop, reportCoop, markSeen, clearSeen, classGoalSum, classGoalTarget, giveToGoal, hangMaibaumSign, CLASS_MAIBAUM_FULL, setClassGoal, CLASS_MAX_ROOMS, CLASS_ROOM_TTL_MS, announceClassRoom, closeClassRoom, CLASS_CODE_LENGTH, CLASS_MAX_MEMBERS, classSchoolView, classView, configureClass, createClass, decide, enrollMember, joinClass, leaveClass, parseClassCode, putCard, randomClassCode, removeMember, setLead, updateMember, type ClassState } from '../src/classroom';
import { classStamps, sanitizeCard, DEFAULT_CARD_SECTIONS } from '../src/classcard';

const T = (n: number) => `token-${String(n).padStart(8, '0')}`;
const person = (n: number, name = `Kind${n}`) => ({ token: T(n), name, avatar: '🦊' });
function fresh(): ClassState {
  const state = createClass('🐶🐱🦊🐻🐸🐧', 'Klasse 6b', person(0, 'Frau Meier'), 1);
  if (typeof state === 'string') throw new Error(state);
  return state;
}

describe('Klassencode', () => {
  it('hat sechs Emoji aus 16', () => {
    expect(Array.from(randomClassCode((n) => n - 1))).toHaveLength(CLASS_CODE_LENGTH);
    expect(parseClassCode('🐶🐱🦊🐻🐸🐧')).toBe('🐶🐱🦊🐻🐸🐧');
    expect(parseClassCode('🐶 🐱 🦊 🐻 🐸 🐧')).toBe('🐶🐱🦊🐻🐸🐧');
    expect(parseClassCode('🐶🐱🦊🐻🐸')).toBeNull();
    expect(parseClassCode('🐶🐱🦊🐻🐸🍇')).toBeNull();
  });
  it('liest den Code aus einem Link', () => {
    expect(parseClassCode(`https://x.de/#/klasse/${encodeURIComponent('🐶🐱🦊🐻🐸🐧')}`)).toBe('🐶🐱🦊🐻🐸🐧');
  });
});

describe('Klasse', () => {
  it('wird mit einer Leitung angelegt', () => {
    const state = fresh();
    const view = classView(state, T(0));
    expect(view.lead).toBe(true);
    expect(view.members).toHaveLength(1);
    expect(createClass('x', '', person(0), 1)).toEqual(expect.any(String));
    expect(createClass('x', 'ok', { token: 'kurz', name: 'A' }, 1)).toEqual(expect.any(String));
  });

  it('nimmt Beitritte sofort an, wenn nichts bestätigt werden muss', () => {
    const state = fresh();
    expect(joinClass(state, person(1), 2)).toEqual({ ok: true });
    expect(classView(state, T(1)).members).toHaveLength(2);
    expect(joinClass(state, person(1), 3)).toEqual({ ok: true });
    expect(Object.keys(state.members)).toHaveLength(2);
  });

  it('zeigt Fremden weder Mitglieder noch Geräte-Kennungen', () => {
    const state = fresh();
    const stranger = classView(state, T(99));
    expect(stranger.members).toEqual([]);
    expect(JSON.stringify(classView(state, T(0)))).not.toContain('token-');
  });

  it('lässt mit Bestätigung erst die Leitung zu', () => {
    const state = fresh();
    configureClass(state, T(0), { approval: true }, 2);
    joinClass(state, person(1), 3);
    expect(classView(state, T(1)).waiting).toBe(true);
    expect(classView(state, T(1)).pending).toEqual([]);
    const lead = classView(state, T(0));
    expect(lead.pending).toHaveLength(1);
    expect(decide(state, T(1), lead.pending[0]!.id, true, 4)).toEqual({ error: expect.any(String) });
    expect(decide(state, T(0), lead.pending[0]!.id, true, 4)).toEqual({ ok: true });
    expect(classView(state, T(1)).members).toHaveLength(2);
    expect(classView(state, T(1)).waiting).toBe(false);
  });

  it('kann Anfragen ablehnen', () => {
    const state = fresh();
    configureClass(state, T(0), { approval: true }, 2);
    joinClass(state, person(1), 3);
    const id = classView(state, T(0)).pending[0]!.id;
    decide(state, T(0), id, false, 4);
    expect(classView(state, T(1)).members).toEqual([]);
    expect(classView(state, T(0)).pending).toEqual([]);
  });

  it('schließt den Beitritt und begrenzt die Größe', () => {
    const state = fresh();
    configureClass(state, T(0), { open: false }, 2);
    expect(joinClass(state, person(1), 3)).toEqual({ error: expect.any(String) });
    configureClass(state, T(0), { open: true }, 3);
    for (let i = 1; i < CLASS_MAX_MEMBERS; i++) expect(joinClass(state, person(i), 4)).toEqual({ ok: true });
    expect(joinClass(state, person(500), 5)).toEqual({ error: expect.any(String) });
  });

  it('lässt nur die Leitung entfernen, umbenennen und ernennen', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    joinClass(state, person(2), 2);
    const id1 = classView(state, T(0)).members.find((m) => !m.lead)!.id;
    expect(removeMember(state, T(2), id1)).toEqual({ error: expect.any(String) });
    expect(configureClass(state, T(1), { name: 'Anders' }, 3)).toEqual({ error: expect.any(String) });
    expect(setLead(state, T(0), id1, true)).toEqual({ ok: true });
    expect(configureClass(state, T(1), { name: 'Klasse 7a' }, 3)).toEqual({ ok: true });
    expect(removeMember(state, T(1), classView(state, T(0)).members.find((m) => m.name === 'Kind2')!.id)).toEqual({ ok: true });
  });

  it('lässt die einzige Leitung nicht gehen, solange andere da sind', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(leaveClass(state, T(0))).toEqual({ error: expect.any(String) });
    expect(leaveClass(state, T(1))).toEqual({ ok: true });
    expect(leaveClass(state, T(0))).toEqual({ ok: true });
  });

  it('aktualisiert Name, Bild und Wappen eines Mitglieds', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(updateMember(state, T(1), { name: 'Neu', avatar: '🐻' }, 3)).toEqual({ ok: true });
    const me = classView(state, T(1)).members.find((m) => m.name === 'Neu');
    expect(me?.avatar).toBe('🐻');
    expect(updateMember(state, T(77), { name: 'X' }, 3)).toEqual({ error: expect.any(String) });
  });
});

describe('Mutschelbach für die Klasse (#856)', () => {
  it('ist erlaubt, bis die Leitung es abschaltet', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(classView(state, T(0)).brezelbach).toBe(true);
    expect(classView(state, T(99)).brezelbach).toBe(true);
    expect(configureClass(state, T(1), { brezelbach: false }, 3)).toEqual({ error: expect.any(String) });
    expect(classView(state, T(1)).brezelbach).toBe(true);
    expect(configureClass(state, T(0), { brezelbach: false }, 4)).toEqual({ ok: true });
    for (const who of [0, 1, 99]) expect(classView(state, T(who)).brezelbach).toBe(false);
    expect(classSchoolView(state).brezelbach).toBe(false);
    expect(configureClass(state, T(0), { brezelbach: 'ja' }, 5)).toEqual({ ok: true });
    expect(classView(state, T(1)).brezelbach).toBe(false);
    expect(configureClass(state, T(0), { brezelbach: true }, 6)).toEqual({ ok: true });
    expect(classView(state, T(1)).brezelbach).toBe(true);
  });
});

describe('Mutschelbach-Dorf auf der Klassenkarte (#858)', () => {
  const village = { rank: 1, residents: 5, stamps: 7 };

  it('ist standardmäßig aus; die Leitung schaltet es ein', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(classView(state, T(1)).sections.brezelbach).toBe(false);
    expect(putCard(state, T(1), { village }, 3)).toEqual({ ok: true });
    expect(classView(state, T(0)).members.find((m) => m.card)?.card?.village).toBeUndefined();
    expect(configureClass(state, T(0), { sections: { brezelbach: true } }, 4)).toEqual({ ok: true });
    expect(classView(state, T(1)).sections.brezelbach).toBe(true);
    expect(putCard(state, T(1), { village }, 5)).toEqual({ ok: true });
    expect(classView(state, T(0)).members.find((m) => m.card)?.card?.village).toEqual(village);
  });

  it('nimmt nur kleine ganze Zahlen an und sonst nichts vom Dorf', () => {
    const on = { ...DEFAULT_CARD_SECTIONS, brezelbach: true };
    expect(sanitizeCard({ village: { rank: 2, residents: 3, stamps: 4, name: 'Mia', earned: 1e30 } }, on, 1)?.village).toEqual({ rank: 2, residents: 3, stamps: 4 });
    for (const bad of [{ rank: 5, residents: 1, stamps: 1 }, { rank: -1, residents: 1, stamps: 1 }, { rank: 1.5, residents: 1, stamps: 1 }, { rank: 1, residents: 'x', stamps: 1 }, { rank: 1, residents: 1 }, 'dorf', null]) {
      expect(sanitizeCard({ village: bad }, on, 1)?.village).toBeUndefined();
    }
    expect(sanitizeCard({ village }, DEFAULT_CARD_SECTIONS, 1)?.village).toBeUndefined();
  });

  it('fällt aus den Karten, wenn Mutschelbach abgeschaltet wird, und bleibt dann aus', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    configureClass(state, T(0), { sections: { brezelbach: true } }, 3);
    putCard(state, T(1), { village }, 4);
    expect(state.members[T(1)]!.card?.village).toEqual(village);
    configureClass(state, T(0), { brezelbach: false }, 5);
    expect(state.members[T(1)]!.card?.village).toBeUndefined();
    putCard(state, T(1), { village }, 6);
    expect(state.members[T(1)]!.card?.village).toBeUndefined();
    expect(classView(state, T(1)).sections.brezelbach).toBe(false);
  });
});

describe('Jahreszeiten-Events in der Klasse (#886)', () => {
  it('sind erlaubt, bis die Leitung sie abschaltet; nur die Leitung darf', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(classView(state, T(1)).seasons).toBe(true);
    expect(classView(state, T(99)).seasons).toBe(true);
    expect(configureClass(state, T(1), { seasons: false }, 3)).toEqual({ error: expect.any(String) });
    expect(classView(state, T(1)).seasons).toBe(true);
    expect(configureClass(state, T(0), { seasons: false }, 4)).toEqual({ ok: true });
    for (const who of [0, 1, 99]) expect(classView(state, T(who)).seasons).toBe(false);
    // unabhängig vom Schalter für Brezelbach
    expect(classView(state, T(1)).brezelbach).toBe(true);
    expect(configureClass(state, T(0), { seasons: 'ja' }, 5)).toEqual({ ok: true });
    expect(classView(state, T(1)).seasons).toBe(false);
    expect(configureClass(state, T(0), { seasons: true }, 6)).toEqual({ ok: true });
    expect(classView(state, T(1)).seasons).toBe(true);
    // Weihnachtsgeschichte (#893): eigener Schalter, unabhängig von den Jahreszeiten
    for (const who of [0, 1, 99]) expect(classView(state, T(who)).story).toBe(true);
    expect(configureClass(state, T(1), { story: false }, 7)).toEqual({ error: expect.any(String) });
    expect(configureClass(state, T(0), { story: false }, 8)).toEqual({ ok: true });
    for (const who of [0, 1, 99]) expect(classView(state, T(who)).story).toBe(false);
    expect(classView(state, T(1)).seasons).toBe(true);
    expect(configureClass(state, T(0), { story: true }, 9)).toEqual({ ok: true });
    expect(classView(state, T(1)).story).toBe(true);
    // Figuren-Laden (#1603): eigener Schalter, nur die Leitung darf ihn ändern
    for (const who of [0, 1, 99]) expect(classView(state, T(who)).shop).toBe(true);
    expect(configureClass(state, T(1), { shop: false }, 10)).toEqual({ error: expect.any(String) });
    expect(configureClass(state, T(0), { shop: false }, 11)).toEqual({ ok: true });
    for (const who of [0, 1, 99]) expect(classView(state, T(who)).shop).toBe(false);
    expect(classView(state, T(1)).story).toBe(true);
  });

  it('Subtraktionsverfahren der Klasse (#1839): nur die Leitung stellt es ein, Mitglieder sehen es, ungültige Werte werden abgelehnt', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(classView(state, T(0)).subtraction).toBeUndefined();
    expect(configureClass(state, T(1), { subtraction: 'ergaenzen-erweitern' }, 20)).toEqual({ error: expect.any(String) });
    expect(state.subtraction).toBeUndefined();
    expect(configureClass(state, T(0), { subtraction: 'zauberei' }, 21)).toEqual({ error: expect.any(String) });
    expect(configureClass(state, T(0), { subtraction: 7 }, 21)).toEqual({ error: expect.any(String) });
    expect(state.subtraction).toBeUndefined();
    expect(configureClass(state, T(0), { subtraction: 'ergaenzen-erweitern' }, 22)).toEqual({ ok: true });
    expect(classView(state, T(0)).subtraction).toBe('ergaenzen-erweitern');
    expect(classView(state, T(1)).subtraction).toBe('ergaenzen-erweitern');
    // Fremde (ohne Mitgliedschaft) und die Sicht der Schule bekommen keine Vorgabe
    expect(classView(state, T(99)).subtraction).toBeUndefined();
    expect(classSchoolView(state).subtraction).toBeUndefined();
    // Andere Änderungen lassen die Vorgabe stehen; `null` nimmt sie zurück
    expect(configureClass(state, T(0), { shop: false }, 23)).toEqual({ ok: true });
    expect(classView(state, T(1)).subtraction).toBe('ergaenzen-erweitern');
    expect(configureClass(state, T(0), { subtraction: null }, 24)).toEqual({ ok: true });
    expect(classView(state, T(1)).subtraction).toBeUndefined();
  });
});

describe('Klassenziel von Mutschelbach (#857)', () => {
  const NOON = Date.UTC(2026, 10, 27, 12);
  const hof = CLASS_GOALS[0]!;

  function withGoal() {
    const state = fresh();
    joinClass(state, person(1), 2);
    joinClass(state, person(2), 2);
    expect(setClassGoal(state, T(0), hof.id, NOON)).toEqual({ ok: true });
    return state;
  }

  it('nur die Leitung wählt das Ziel; es gibt nur bekannte', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(classView(state, T(1)).goal).toBeUndefined();
    expect(setClassGoal(state, T(1), hof.id, NOON)).toEqual({ error: expect.any(String) });
    expect(setClassGoal(state, T(0), 'gibt-es-nicht', NOON)).toEqual({ error: expect.any(String) });
    expect(setClassGoal(state, T(0), hof.id, NOON)).toEqual({ ok: true });
    expect(classView(state, T(1)).goal).toEqual({ id: hof.id, sum: 0, target: hof.perMemberSeconds * 2, mine: 0 });
    expect(classView(state, T(99)).goal).toBeUndefined();
  });

  it('zählt die Beiträge zur Summe; jeder sieht nur den eigenen Anteil', () => {
    const state = withGoal();
    expect(giveToGoal(state, T(1), 600, NOON)).toEqual({ ok: true });
    expect(giveToGoal(state, T(2), 300, NOON)).toEqual({ ok: true });
    expect(giveToGoal(state, T(1), 60, NOON)).toEqual({ ok: true });
    expect(classGoalSum(state)).toBe(960);
    expect(classView(state, T(1)).goal).toMatchObject({ sum: 960, mine: 660 });
    expect(classView(state, T(2)).goal).toMatchObject({ sum: 960, mine: 300 });
    // keine Beiträge anderer in der Sicht
    expect(JSON.stringify(classView(state, T(1)))).not.toContain('"give"');
  });

  it('weist Ungültiges ab und begrenzt Beitrag und Tag', () => {
    const state = withGoal();
    for (const bad of [0, -5, 1.5, CLASS_GOAL_MAX_STEP_SECONDS + 1, '60', null, NaN]) expect(giveToGoal(state, T(1), bad, NOON)).toEqual({ error: expect.any(String) });
    expect(giveToGoal(state, T(99), 60, NOON)).toEqual({ error: expect.any(String) });
    for (let i = 0; i < 10; i += 1) giveToGoal(state, T(1), CLASS_GOAL_MAX_STEP_SECONDS, NOON);
    expect(state.members[T(1)]!.give).toBe(CLASS_GOAL_MAX_DAY_SECONDS);
    // am nächsten Tag geht es weiter
    giveToGoal(state, T(1), 100, NOON + 24 * 3600_000);
    expect(state.members[T(1)]!.give).toBe(CLASS_GOAL_MAX_DAY_SECONDS + 100);
  });

  it('ohne Ziel oder bei ausgeschaltetem Mutschelbach zählt nichts', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(giveToGoal(state, T(1), 60, NOON)).toEqual({ error: expect.any(String) });
    setClassGoal(state, T(0), hof.id, NOON);
    configureClass(state, T(0), { brezelbach: false }, NOON);
    expect(giveToGoal(state, T(1), 60, NOON)).toEqual({ error: expect.any(String) });
    expect(classView(state, T(1)).goal).toBeUndefined();
    configureClass(state, T(0), { brezelbach: true }, NOON);
    expect(giveToGoal(state, T(1), 60, NOON)).toEqual({ ok: true });
  });

  it('erreicht das Ziel einmal; danach zählt nichts, bis die Leitung ein neues wählt', () => {
    const state = withGoal();
    const target = classGoalTarget(state);
    let given = 0;
    for (let day = 0; given < target; day += 1) {
      for (const who of [1, 2, 0]) {
        giveToGoal(state, T(who), CLASS_GOAL_MAX_DAY_SECONDS > CLASS_GOAL_MAX_STEP_SECONDS ? CLASS_GOAL_MAX_STEP_SECONDS : CLASS_GOAL_MAX_DAY_SECONDS, NOON + day * 24 * 3600_000);
      }
      given = classGoalSum(state);
      if (day > 20) break;
    }
    expect(state.goal!.reachedAt).toBeGreaterThan(0);
    const sum = classGoalSum(state);
    giveToGoal(state, T(1), 60, NOON + 30 * 24 * 3600_000);
    expect(classGoalSum(state)).toBe(sum);
    expect(classView(state, T(1)).goal?.reachedAt).toBe(state.goal!.reachedAt);
    expect(setClassGoal(state, T(0), CLASS_GOALS[1]!.id, NOON + 40 * 24 * 3600_000)).toEqual({ ok: true });
    expect(classGoalSum(state)).toBe(0);
    expect(classView(state, T(1)).goal?.reachedAt).toBeUndefined();
  });

  it('beim Gehen oder Entfernen bleibt der Beitrag in der Summe, ohne Zuordnung', () => {
    const state = withGoal();
    giveToGoal(state, T(1), 600, NOON);
    giveToGoal(state, T(2), 300, NOON);
    expect(leaveClass(state, T(1))).toEqual({ ok: true });
    expect(classGoalSum(state)).toBe(900);
    const id2 = state.members[T(2)]!.id;
    expect(removeMember(state, T(0), id2)).toEqual({ ok: true });
    expect(classGoalSum(state)).toBe(900);
    expect(Object.values(state.members).every((m) => m.give === undefined)).toBe(true);
    expect(classView(state, T(0)).goal).toMatchObject({ sum: 900, mine: 0 });
  });
});

describe('Klassenkarten (#151)', () => {
  const full = {
    stamps: [{ gameId: 'chess', kinds: ['first', 'win', 'bogus'] }, { gameId: '<x>', kinds: ['win'] }],
    trophies: [{ gameId: 'chess', count: 3 }, { gameId: 'chess', count: -1 }],
    favorites: ['skat', '../x'],
    album: [{ gameId: 'drachenspiel', count: 7 }, { gameId: 'bad', count: -1 }],
    botRating: [{ gameId: 'chess', rating: 1250, games: 10, wins: 6 }, { gameId: 'bad', games: -5 }],
  };

  it('legt eine geprüfte Karte ab und zeigt sie nur Mitgliedern', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(putCard(state, T(1), full, 5)).toEqual({ ok: true });
    const card = classView(state, T(0)).members.find((m) => m.name === 'Kind1')?.card;
    expect(card?.stamps).toEqual([{ gameId: 'chess', kinds: ['first', 'win'] }]);
    expect(card?.trophies).toEqual([{ gameId: 'chess', count: 3 }]);
    expect(card?.favorites).toEqual(['skat']);
    expect(card?.album).toEqual([{ gameId: 'drachenspiel', count: 7 }]);
    expect(card?.botRating).toEqual([{ gameId: 'chess', rating: 1250, games: 10, wins: 6 }]);
    expect(classView(state, T(99)).members).toEqual([]);
    expect(putCard(state, T(99), full, 6)).toEqual({ error: expect.any(String) });
  });

  it('lässt weg, was die Leitung nicht zeigen will – auch nachträglich', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    putCard(state, T(1), full, 5);
    expect(configureClass(state, T(1), { sections: { trophies: false } }, 6)).toEqual({ error: expect.any(String) });
    expect(configureClass(state, T(0), { sections: { trophies: false, favorites: false, album: false, botRating: false } }, 6)).toEqual({ ok: true });
    const card = classView(state, T(0)).members.find((m) => m.name === 'Kind1')?.card;
    expect(card?.trophies).toBeUndefined();
    expect(card?.favorites).toBeUndefined();
    expect(card?.album).toBeUndefined();
    expect(card?.botRating).toBeUndefined();
    expect(card?.stamps).toBeDefined();
    putCard(state, T(1), full, 7);
    expect(classView(state, T(0)).members.find((m) => m.name === 'Kind1')?.card?.trophies).toBeUndefined();
  });

  it('berechnet Klassen-Stempel für Spiele, die alle aktuellen Mitglieder gespielt haben', () => {
    const card1 = sanitizeCard({ stamps: [{ gameId: 'chess', kinds: ['first', 'win'] }, { gameId: 'skat', kinds: ['first'] }] }, DEFAULT_CARD_SECTIONS, 1)!;
    const card2 = sanitizeCard({ stamps: [{ gameId: 'chess', kinds: ['first'] }, { gameId: 'checkers', kinds: ['first'] }] }, DEFAULT_CARD_SECTIONS, 1)!;
    const card3 = sanitizeCard({ stamps: [{ gameId: 'chess', kinds: ['first'] }] }, DEFAULT_CARD_SECTIONS, 1)!;

    // Mindestens 2 Mitglieder
    expect(classStamps([card1])).toEqual([]);
    // Schach haben beide Mitglieder gespielt
    expect(classStamps([card1, card2])).toEqual(['chess']);
    // Alle 3 Mitglieder haben Schach gespielt
    expect(classStamps([card1, card2, card3])).toEqual(['chess']);
    // Wenn ein Mitglied fehlt oder keinen Stempel hat: leer
    expect(classStamps([card1, card2, undefined])).toEqual([]);
    expect(classStamps([card1, card2, { at: 1, stamps: [] }])).toEqual([]);
  });

  it('steuert die Ranglisten-Option (Vorgabe aus)', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(classView(state, T(0)).leaderboard).toBe(false);
    expect(configureClass(state, T(1), { leaderboard: true }, 3)).toEqual({ error: expect.any(String) });
    expect(configureClass(state, T(0), { leaderboard: true }, 3)).toEqual({ ok: true });
    expect(classView(state, T(0)).leaderboard).toBe(true);
    expect(classView(state, T(1)).leaderboard).toBe(true);
    expect(configureClass(state, T(0), { leaderboard: false }, 4)).toEqual({ ok: true });
    expect(classView(state, T(1)).leaderboard).toBe(false);
  });

  it('liefert Rahmen nur aus, wenn die Leitung sie einschaltet (Vorgabe aus)', () => {
    const state = fresh();
    joinClass(state, { ...person(1), frame: 'efeu' }, 2);
    expect(classView(state, T(0)).frames).toBe(false);
    for (const t of [0, 1]) expect(classView(state, T(t)).members.some((m) => 'frame' in m)).toBe(false);
    expect(JSON.stringify(classView(state, T(0)))).not.toContain('efeu');
    expect(configureClass(state, T(1), { frames: true }, 3)).toEqual({ error: expect.any(String) });
    expect(classView(state, T(0)).frames).toBe(false);
    expect(configureClass(state, T(0), { frames: true }, 3)).toEqual({ ok: true });
    expect(classView(state, T(1)).frames).toBe(true);
    expect(classView(state, T(1)).members.find((m) => m.name === 'Kind1')?.frame).toBe('efeu');
    // Ändern und Entfernen des Rahmens; ungültige Formen werden verworfen.
    updateMember(state, T(1), { frame: 'Ungültig!' }, 4);
    expect(classView(state, T(0)).members.find((m) => m.name === 'Kind1')).not.toHaveProperty('frame');
    updateMember(state, T(1), { frame: 'sterne' }, 5);
    expect(classView(state, T(0)).members.find((m) => m.name === 'Kind1')?.frame).toBe('sterne');
    expect(configureClass(state, T(0), { frames: false }, 6)).toEqual({ ok: true });
    expect(JSON.stringify(classView(state, T(1)))).not.toContain('sterne');
  });

  it('enthält keine Geräte-Kennung', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    putCard(state, T(1), full, 5);
    expect(JSON.stringify(classView(state, T(0)))).not.toContain('token-');
  });
});

describe('Klassenausweise (#152): Eintragen durch die Leitung', () => {
  it('trägt ein Kind ein, auch bei geschlossenem Beitritt und mit Bestätigung', () => {
    const state = fresh();
    configureClass(state, T(0), { open: false, approval: true }, 2);
    expect(enrollMember(state, T(0), person(5, 'Mia'), 3)).toEqual({ ok: true });
    expect(classView(state, T(5)).members).toHaveLength(2);
    expect(enrollMember(state, T(0), person(5, 'Mia'), 4)).toEqual({ ok: true });
    expect(Object.keys(state.members)).toHaveLength(2);
  });
  it('lässt nur die Leitung eintragen und prüft die Angaben', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(enrollMember(state, T(1), person(5), 3)).toEqual({ error: expect.any(String) });
    expect(enrollMember(state, T(0), { token: 'kurz', name: 'A' }, 3)).toEqual({ error: expect.any(String) });
    expect(enrollMember(state, T(0), { token: T(6), name: '' }, 3)).toEqual({ error: expect.any(String) });
  });
});

import { addClassPack, clearProgress, markProgress, mayStoreProgress, removeClassPack, setLeadKey, CLASS_MAX_PACKS, PROGRESS_MAX_CHARS } from '../src';

describe('Pakete und Lernstand (#224)', () => {
  const key43 = 'k'.repeat(43);
  const pub = 'P'.repeat(87);
  const make = () => {
    const state = createClass('🍎🍌🍇🍊🍓🥝', 'Klasse 5a', { token: 'lead-token-1', name: 'Frau Muster', avatar: '🦊' }, 1000) as ClassState;
    joinClass(state, { token: 'kid-token-0001', name: 'Kind', avatar: '🐼' }, 2000);
    return state;
  };
  it('nur die Leitung legt Pakete in die Klasse; Mitglieder sehen sie samt Schlüssel, Fremde nicht', () => {
    const state = make();
    expect('error' in addClassPack(state, 'kid-token-0001', { name: 'Latein', key: key43 }, 3000)).toBe(true);
    expect('error' in addClassPack(state, 'lead-token-1', { name: 'Latein', key: 'zu kurz' }, 3000)).toBe(true);
    expect(addClassPack(state, 'lead-token-1', { name: 'Latein', key: key43 }, 3000)).toEqual({ ok: true });
    expect(classView(state, 'kid-token-0001').packs).toMatchObject([{ name: 'Latein', key: key43 }]);
    expect(classView(state, 'fremd-token-99').packs).toEqual([]);
    // derselbe Link: kein Doppelter
    addClassPack(state, 'lead-token-1', { name: 'Latein 2', key: key43 }, 4000);
    expect(state.packs).toHaveLength(1);
    expect(state.packs![0]!.name).toBe('Latein 2');
    const id = state.packs![0]!.id;
    expect('error' in removeClassPack(state, 'kid-token-0001', id)).toBe(true);
    expect(removeClassPack(state, 'lead-token-1', id)).toEqual({ ok: true });
    expect(state.packs).toEqual([]);
  });
  it('höchstens zwölf Pakete', () => {
    const state = make();
    for (let i = 0; i < CLASS_MAX_PACKS; i++) expect(addClassPack(state, 'lead-token-1', { name: `P${i}`, key: String(i).padStart(43, 'a') }, 3000)).toEqual({ ok: true });
    expect('error' in addClassPack(state, 'lead-token-1', { name: 'zu viel', key: 'z'.repeat(43) }, 3000)).toBe(true);
  });
  it('der Lernstand wird nur bei eingeschaltetem Lernstand abgelegt und nur für die Leitung sichtbar gemeldet', () => {
    const state = make();
    expect('error' in mayStoreProgress(state, 'kid-token-0001', 'abc')).toBe(true); // aus
    expect(setLeadKey(state, 'lead-token-1', pub)).toEqual({ ok: true });
    expect('error' in setLeadKey(state, 'kid-token-0001', pub)).toBe(true);
    expect('error' in setLeadKey(state, 'lead-token-1', 'kurz')).toBe(true);
    expect(configureClass(state, 'lead-token-1', { learning: true }, 3000)).toEqual({ ok: true });
    expect(mayStoreProgress(state, 'kid-token-0001', 'YWJj')).toEqual({ ok: true });
    expect('error' in mayStoreProgress(state, 'kid-token-0001', 'a'.repeat(PROGRESS_MAX_CHARS + 1))).toBe(true);
    expect('error' in mayStoreProgress(state, 'kid-token-0001', 'nicht gültig!')).toBe(true);
    expect('error' in mayStoreProgress(state, 'fremd-token-99', 'YWJj')).toBe(true);
    markProgress(state, 'kid-token-0001', 5000);
    // Mitglieder sehen die Schlüssel der Leitung, nur die Leitung sieht, wer abgelegt hat
    expect(classView(state, 'kid-token-0001').leadKeys).toEqual([{ id: state.members['lead-token-1']!.id, key: pub }]);
    expect(classView(state, 'lead-token-1').members.find((m) => !m.lead)?.progressAt).toBe(5000);
    expect(classView(state, 'kid-token-0001').members.find((m) => !m.lead)?.progressAt).toBeUndefined();
    // Ausschalten nimmt den Hinweis weg
    configureClass(state, 'lead-token-1', { learning: false }, 6000);
    expect(classView(state, 'lead-token-1').members.find((m) => !m.lead)?.progressAt).toBeUndefined();
    expect(classView(state, 'kid-token-0001').leadKeys).toEqual([]);
    clearProgress(state, 'kid-token-0001');
  });
});

import { CLASS_PACK_WINDOW_MAX_MS, classPackPhase, setClassPackWindow } from '../src';

describe('Zeitfenster der Klassenpakete (#1052)', () => {
  const key43 = 'k'.repeat(43);
  const DAY = 86_400_000;
  const NOW = 1_800_000_000_000;
  const make = () => {
    const state = createClass('🍎🍌🍇🍊🍓🥝', 'Klasse 5a', { token: 'lead-token-1', name: 'Frau Muster', avatar: '🦊' }, NOW - DAY) as ClassState;
    joinClass(state, { token: 'kid-token-0001', name: 'Kind', avatar: '🐼' }, NOW - DAY);
    addClassPack(state, 'lead-token-1', { name: 'Latein', key: key43 }, NOW);
    return { state, id: state.packs![0]!.id };
  };
  it('Phase: geplant vor dem Beginn, sichtbar im Fenster, abgelaufen ab dem Ende', () => {
    expect(classPackPhase({}, NOW)).toBe('visible');
    expect(classPackPhase({ from: NOW + 1 }, NOW)).toBe('planned');
    expect(classPackPhase({ from: NOW }, NOW)).toBe('visible');
    expect(classPackPhase({ until: NOW + 1 }, NOW)).toBe('visible');
    expect(classPackPhase({ until: NOW }, NOW)).toBe('ended');
    expect(classPackPhase({ from: NOW - 10, until: NOW - 5 }, NOW)).toBe('ended');
  });
  it('nur die Leitung setzt das Fenster, mit geprüften Daten', () => {
    const { state, id } = make();
    expect('error' in setClassPackWindow(state, 'kid-token-0001', id, { until: NOW + DAY }, NOW)).toBe(true);
    expect('error' in setClassPackWindow(state, 'lead-token-1', 'gibtsnicht', { until: NOW + DAY }, NOW)).toBe(true);
    expect('error' in setClassPackWindow(state, 'lead-token-1', id, { until: 'morgen' }, NOW)).toBe(true);
    expect('error' in setClassPackWindow(state, 'lead-token-1', id, { until: NOW - 1 }, NOW)).toBe(true);
    expect('error' in setClassPackWindow(state, 'lead-token-1', id, { from: NOW + 2 * DAY, until: NOW + DAY }, NOW)).toBe(true);
    expect('error' in setClassPackWindow(state, 'lead-token-1', id, { until: NOW + CLASS_PACK_WINDOW_MAX_MS + 1 }, NOW)).toBe(true);
    expect(setClassPackWindow(state, 'lead-token-1', id, { from: NOW + DAY, until: NOW + 7 * DAY }, NOW)).toEqual({ ok: true });
    expect(state.packs![0]).toMatchObject({ from: NOW + DAY, until: NOW + 7 * DAY });
    // null nimmt die Grenzen wieder weg
    expect(setClassPackWindow(state, 'lead-token-1', id, { from: null, until: null }, NOW)).toEqual({ ok: true });
    expect(state.packs![0]!.from).toBeUndefined();
    expect(state.packs![0]!.until).toBeUndefined();
  });
  it('Mitglieder sehen das Paket samt Schlüssel nur im Fenster, die Leitung immer', () => {
    const { state, id } = make();
    setClassPackWindow(state, 'lead-token-1', id, { from: NOW + DAY, until: NOW + 7 * DAY }, NOW);
    // vorher: nur die Leitung
    expect(classView(state, 'kid-token-0001', NOW).packs).toEqual([]);
    expect(classView(state, 'lead-token-1', NOW).packs).toMatchObject([{ id, key: key43, from: NOW + DAY, until: NOW + 7 * DAY }]);
    // im Fenster: alle Mitglieder, mit Ende zur Anzeige
    expect(classView(state, 'kid-token-0001', NOW + 2 * DAY).packs).toMatchObject([{ id, key: key43, until: NOW + 7 * DAY }]);
    // danach: wieder nur die Leitung; Fremde nie
    expect(classView(state, 'kid-token-0001', NOW + 7 * DAY).packs).toEqual([]);
    expect(classView(state, 'lead-token-1', NOW + 7 * DAY).packs).toHaveLength(1);
    expect(classView(state, 'fremd-token-99', NOW + 2 * DAY).packs).toEqual([]);
  });
  it('ohne Fenster bleibt alles wie bisher', () => {
    const { state } = make();
    const view = classView(state, 'kid-token-0001', NOW + 1000 * DAY).packs;
    expect(view).toHaveLength(1);
    expect(view[0]).not.toHaveProperty('from');
    expect(view[0]).not.toHaveProperty('until');
  });
});

import { DUE_MAX_CARDS, DUE_MIN_REPORTERS, DUE_REPORT_DAYS, aggregateDue, cleanDueReport, mayReportDue } from '../src';

describe('Fällige Karten der Klasse (#224)', () => {
  it('prüft die Meldung streng: nur Kennungen, keine Namen, keine Leerzeichen', () => {
    expect(cleanDueReport(['abc', 'x_y-1', 'abc'])).toEqual(['abc', 'x_y-1']);
    expect(cleanDueReport([])).toEqual([]);
    expect(cleanDueReport('abc')).toBeNull();
    expect(cleanDueReport(['mit Leerzeichen'])).toBeNull();
    expect(cleanDueReport([42])).toBeNull();
    expect(cleanDueReport(['a'.repeat(101)])).toBeNull();
    expect(cleanDueReport(Array.from({ length: DUE_MAX_CARDS + 1 }, (_, i) => `k${i}`))).toBeNull();
  });
  it('gemeldet wird nur bei eingeschaltetem Sammeln und von Mitgliedern', () => {
    const state = createClass('🍎🍌🍇🍊🍓🥝', 'K', { token: 'lead-token-1', name: 'L', avatar: '🦊' }, 1) as ClassState;
    joinClass(state, { token: 'kid-token-0001', name: 'Kind', avatar: '🐼' }, 2);
    expect('error' in mayReportDue(state, 'kid-token-0001')).toBe(true);
    expect(configureClass(state, 'lead-token-1', { dueCards: true }, 3)).toEqual({ ok: true });
    expect(classView(state, 'kid-token-0001').dueCards).toBe(true);
    expect(mayReportDue(state, 'kid-token-0001')).toEqual({ ok: true });
    expect('error' in mayReportDue(state, 'fremd-token-99')).toBe(true);
  });
  it('wertet erst ab drei Meldungen aus und zählt nur frische', () => {
    const now = 100 * 86_400_000;
    const report = (cards: string[], ageDays = 0) => ({ at: now - ageDays * 86_400_000, cards });
    expect(aggregateDue([report(['a']), report(['a', 'b'])], now)).toEqual({ reporters: 2, cards: [] });
    const three = aggregateDue([report(['a', 'b']), report(['a']), report(['a', 'c'], 1)], now);
    expect(three.reporters).toBe(DUE_MIN_REPORTERS);
    expect(three.cards).toEqual([{ card: 'a', n: 3 }, { card: 'b', n: 1 }, { card: 'c', n: 1 }]);
    // alte Meldungen fallen weg
    expect(aggregateDue([report(['a']), report(['a']), report(['a'], DUE_REPORT_DAYS)], now).cards).toEqual([]);
  });
});

describe('Klassen im Rollenmodell (#232)', () => {
  it('die dienstälteste Leitung ist Betreiber, weitere Leitungen Leitung, Schüler nichts', async () => {
    const { classRoles, createClass, joinClass, setLead } = await import('../src/classroom');
    const A = 'kennung-lehrkraft-0001';
    const B = 'kennung-lehrkraft-0002';
    const C = 'kennung-schueler-00003';
    const state = createClass('🦊🦊🦊🦊🦊🦊', 'Klasse 5a', { token: A, name: 'Frau Alt' }, 1000);
    if (typeof state === 'string') throw new Error(state);
    joinClass(state, { token: B, name: 'Herr Neu' }, 2000);
    joinClass(state, { token: C, name: 'Kind' }, 3000);
    expect(setLead(state, A, state.members[B]!.id, true)).toEqual({ ok: true });
    expect(classRoles(state, A)).toEqual(['operator']);
    expect(classRoles(state, B)).toEqual(['lead']);
    expect(classRoles(state, C)).toEqual([]);
    expect(classRoles(state, 'kennung-fremder-0000001')).toEqual([]);
  });
});

describe('Offene Räume der Klasse (#151)', () => {
  const ROOM = '🐶🐱🦊🐻';
  function withMember(): ClassState {
    const state = fresh();
    joinClass(state, person(1, 'Mia'), 2);
    joinClass(state, person(2, 'Ben'), 2);
    return state;
  }

  it('zeigt Mitgliedern den Raum mit dem Namen, der ihn geöffnet hat', () => {
    const state = withMember();
    expect(announceClassRoom(state, T(1), ROOM, 10)).toEqual({ ok: true });
    const view = classView(state, T(2), 11);
    expect(view.rooms).toEqual([expect.objectContaining({ code: ROOM, name: 'Mia', mine: false })]);
    expect(classView(state, T(1), 11).rooms[0]?.mine).toBe(true);
  });

  it('Klassendorf (D5 #1906): nur die Leitung öffnet es, höchstens eines, nur Mitglieder sehen es', () => {
    const state = withMember();
    const VILLAGE = '🐸🐸🐸🐸';
    expect(announceClassRoom(state, T(1), VILLAGE, 10, true)).toEqual({ error: expect.any(String) }); // Mia ist keine Leitung
    expect(announceClassRoom(state, T(99), VILLAGE, 10, true)).toEqual({ error: expect.any(String) }); // Fremde auch nicht
    expect(state.rooms).toBeUndefined();
    expect(announceClassRoom(state, T(0), VILLAGE, 10, true)).toEqual({ ok: true });
    announceClassRoom(state, T(1), ROOM, 11);
    expect(announceClassRoom(state, T(0), '🐧🐧🐧🐧', 12, true)).toEqual({ ok: true }); // ersetzt das alte Dorf
    const rooms = classView(state, T(2), 13).rooms;
    expect(rooms.filter((r) => r.dorf)).toEqual([expect.objectContaining({ code: '🐧🐧🐧🐧', name: 'Frau Meier', dorf: true })]);
    expect(rooms.find((r) => r.code === ROOM)?.dorf).toBeUndefined();
    expect(classView(state, T(99), 13).rooms).toEqual([]); // wer nicht in der Klasse ist, sieht den Zugang nicht
    // Schließen: die Leitung, nicht ein Kind
    expect(closeClassRoom(state, T(2), '🐧🐧🐧🐧')).toEqual({ error: expect.any(String) });
    expect(closeClassRoom(state, T(0), '🐧🐧🐧🐧')).toEqual({ ok: true });
    expect(classView(state, T(2), 14).rooms.some((r) => r.dorf)).toBe(false);
  });

  it('zeigt Fremden und Wartenden nichts', () => {
    const state = withMember();
    announceClassRoom(state, T(1), ROOM, 10);
    expect(classView(state, T(99), 11).rooms).toEqual([]);
  });

  it('lehnt Fremde und ungültige Raumcodes ab', () => {
    const state = withMember();
    expect(announceClassRoom(state, T(99), ROOM, 10)).toEqual({ error: expect.any(String) });
    expect(announceClassRoom(state, T(1), 'abc', 10)).toEqual({ error: expect.any(String) });
    expect(announceClassRoom(state, T(1), '🐶🐱🦊', 10)).toEqual({ error: expect.any(String) });
    expect(state.rooms).toBeUndefined();
  });

  it('meldet denselben Raum nicht doppelt, begrenzt die Liste und lässt alte verfallen', () => {
    const state = withMember();
    announceClassRoom(state, T(1), ROOM, 10);
    announceClassRoom(state, T(1), ROOM, 20);
    expect(classView(state, T(1), 21).rooms).toHaveLength(1);
    const codes = ['🐶🐶🐶🐶', '🐱🐱🐱🐱', '🦊🦊🦊🦊', '🐻🐻🐻🐻', '🐸🐸🐸🐸', '🐧🐧🐧🐧'];
    codes.forEach((code, i) => announceClassRoom(state, T(1), code, 100 + i));
    const tiere = ['🐶', '🐱', '🦊', '🐻'];
    for (let i = 0; i < CLASS_MAX_ROOMS; i++) announceClassRoom(state, T(1), `🐸🐧${tiere[i % 4]}${tiere[Math.floor(i / 4)]}`, 150 + i);
    expect(classView(state, T(1), 200).rooms).toHaveLength(CLASS_MAX_ROOMS);
    expect(classView(state, T(1), 200 + CLASS_ROOM_TTL_MS).rooms).toEqual([]);
  });

  it('erlaubt das Schließen dem Öffnenden und der Leitung, sonst niemandem', () => {
    const state = withMember();
    announceClassRoom(state, T(1), ROOM, 10);
    expect(closeClassRoom(state, T(2), ROOM)).toEqual({ error: expect.any(String) });
    expect(closeClassRoom(state, T(1), ROOM)).toEqual({ ok: true });
    announceClassRoom(state, T(1), ROOM, 30);
    expect(closeClassRoom(state, T(0), ROOM)).toEqual({ ok: true });
    expect(closeClassRoom(state, T(0), ROOM)).toEqual({ error: expect.any(String) });
  });

  it('lässt den Raum verschwinden, wenn das Mitglied die Klasse verlässt', () => {
    const state = withMember();
    announceClassRoom(state, T(1), ROOM, 10);
    leaveClass(state, T(1));
    expect(classView(state, T(2), 11).rooms).toEqual([]);
  });
});

describe('Klassen-Login (#733)', () => {
  it('nur die Leitung vergibt Anmeldekennungen, eindeutig in der Klasse', async () => {
    const { classLoginList, setMemberLogin } = await import('../src/classroom');
    const state = fresh();
    enrollMember(state, T(0), person(1, 'Mia'), 2);
    enrollMember(state, T(0), person(2, 'Ben'), 2);
    expect(setMemberLogin(state, T(1), T(1), '0123456789abcdef')).toEqual({ error: 'Das darf nur die Leitung.' });
    expect(setMemberLogin(state, T(0), T(1), 'zu-kurz')).toEqual({ error: 'Ungültige Anmeldekennung.' });
    expect(setMemberLogin(state, T(0), T(9), '0123456789abcdef')).toEqual({ error: 'Dieses Mitglied gibt es nicht.' });
    expect(setMemberLogin(state, T(0), T(1), '0123456789abcdef')).toEqual({ ok: true });
    expect(setMemberLogin(state, T(0), T(2), '0123456789abcdef')).toEqual({ error: 'Die Anmeldekennung ist schon vergeben.' });
    expect(setMemberLogin(state, T(0), T(2), 'fedcba9876543210')).toEqual({ ok: true });
    // Die Liste zeigt nur Mitglieder mit Kennung, sortiert, ohne Leitung und ohne Geräte-Kennungen.
    const list = classLoginList(state);
    expect(list).toEqual({ name: 'Klasse 6b', members: [{ login: 'fedcba9876543210', name: 'Ben', avatar: '🦊' }, { login: '0123456789abcdef', name: 'Mia', avatar: '🦊' }] });
    expect(JSON.stringify(list)).not.toContain('token-');
    // Die Ansicht der Mitglieder verrät die Kennung nicht.
    expect(JSON.stringify(classView(state, T(1)))).not.toContain('0123456789abcdef');
    expect(setMemberLogin(state, T(0), T(1), null)).toEqual({ ok: true });
    expect(classLoginList(state).members.map((m) => m.name)).toEqual(['Ben']);
  });
});

describe('Lehrkraft bestätigt Anmeldungen (#735)', () => {
  it('nimmt Wünsche nur für Kinder mit Anmeldekennung an, zeigt sie nur der Leitung, lässt sie ablaufen', async () => {
    const { askLogin, doneLogin, setMemberLogin, LOGIN_REQUEST_TTL_MS } = await import('../src/classroom');
    const state = fresh();
    enrollMember(state, T(0), person(1, 'Mia'), 2);
    setMemberLogin(state, T(0), T(1), '0123456789abcdef');
    expect(askLogin(state, 'ffffffffffffffff', 'ABCDEF', 10)).toEqual({ error: 'Dieses Kind gibt es in der Klasse nicht.' });
    expect(askLogin(state, '0123456789abcdef', 'abc', 10)).toEqual({ error: 'Ungültiger Code.' });
    expect(askLogin(state, '0123456789abcdef', 'ABCDEF', 10)).toEqual({ ok: true });
    // Ein weiterer Wunsch desselben Kindes verdrängt den echten nicht (SRV-A-11); derselbe Code erneuert nur.
    expect(askLogin(state, '0123456789abcdef', 'GHJKLM', 20)).toEqual({ ok: true });
    expect(askLogin(state, '0123456789abcdef', 'GHJKLM', 25)).toEqual({ ok: true });
    expect(classView(state, T(0), 30).loginRequests).toEqual([
      { login: '0123456789abcdef', name: 'Mia', avatar: '🦊', pairing: 'GHJKLM', at: 25 },
      { login: '0123456789abcdef', name: 'Mia', avatar: '🦊', pairing: 'ABCDEF', at: 10 },
    ]);
    expect(askLogin(state, '0123456789abcdef', 'NPQRST', 26)).toEqual({ ok: true });
    expect(askLogin(state, '0123456789abcdef', 'UVWXYZ', 27)).toEqual({ error: expect.stringMatching(/zu viele/) });
    expect(classView(state, T(1), 30).loginRequests).toBeUndefined();
    expect(classView(state, T(0), 30 + LOGIN_REQUEST_TTL_MS).loginRequests).toEqual([]);
    expect(doneLogin(state, T(1), '0123456789abcdef')).toEqual({ error: 'Das darf nur die Leitung.' });
    expect(doneLogin(state, T(0), '0123456789abcdef')).toEqual({ ok: true });
    expect(classView(state, T(0), 30).loginRequests).toEqual([]);
  });
});

describe('Schule der Klasse (#741)', () => {
  it('nur die Leitung sucht eine Schule, genau eine Schule, Ablehnung der einen lässt den Antrag der anderen stehen', async () => {
    const { applySchool, maySeekSchool, noteSchoolRequest } = await import('../src/classroom');
    const state = fresh();
    enrollMember(state, T(0), person(1, 'Mia'), 2);
    expect(maySeekSchool(state, T(1))).toEqual({ error: 'Das darf nur die Leitung.' });
    expect(maySeekSchool(state, T(0))).toEqual({ ok: true });
    noteSchoolRequest(state, { code: 'A', name: 'Schule A' }, 5);
    expect(classView(state, T(0)).schoolRequest).toEqual({ code: 'A', name: 'Schule A', at: 5 });
    expect(classView(state, T(1)).schoolRequest).toBeUndefined();
    noteSchoolRequest(state, { code: 'B', name: 'Schule B' }, 6);
    expect(applySchool(state, 'A', null)).toBe(true);
    expect(state.schoolRequest?.code).toBe('B');
    expect(applySchool(state, 'B', { code: 'B', name: 'Schule B' })).toBe(true);
    expect(classView(state, T(1)).school).toEqual({ code: 'B', name: 'Schule B' });
    expect(maySeekSchool(state, T(0))).toEqual({ error: 'Die Klasse gehört schon zur Schule „Schule B“.' });
    // Eine späte Zusage einer anderen Schule gilt nicht.
    expect(applySchool(state, 'A', { code: 'A', name: 'Schule A' })).toBe(false);
    expect(state.school?.code).toBe('B');
    expect(applySchool(state, 'B', null)).toBe(true);
    expect(state.school).toBeUndefined();
  });
});

describe('Sicht der Schulleitung (#742)', () => {
  it('zeigt Mitglieder und Karten, aber keine Pakete, Lernstände, Anmeldekennungen oder Geräte-Kennungen', async () => {
    const { classSchoolView, setMemberLogin, askLogin } = await import('../src/classroom');
    const state = fresh();
    enrollMember(state, T(0), person(1, 'Mia'), 2);
    setMemberLogin(state, T(0), T(1), '0123456789abcdef');
    askLogin(state, '0123456789abcdef', 'ABCDEF', 3);
    state.packs = [{ id: 'p1', name: 'Vokabeln', key: 'geheimer-schluessel', at: 1 }];
    state.learning = true;
    const view = classSchoolView(state);
    expect(view.members.map((m) => m.name).sort()).toEqual(['Frau Meier', 'Mia']);
    expect(view.me).toBeNull();
    expect(view.packs).toEqual([]);
    const text = JSON.stringify(view);
    for (const secret of ['token-', '0123456789abcdef', 'ABCDEF', 'geheimer-schluessel', 'Vokabeln']) expect(text).not.toContain(secret);
  });
});

describe('Klassen-Maibaum (#987)', () => {
  const MAY = Date.UTC(2027, 4, 10, 12);
  const JUNE = Date.UTC(2027, 5, 2, 12);
  const NEXT_MAY = Date.UTC(2028, 4, 3, 12);

  function twoMembers() {
    const state = fresh();
    joinClass(state, person(1), 2);
    joinClass(state, person(2), 2);
    return state;
  }

  it('hängt Zunftschilder an einen gemeinsamen Baum; doppelte zählen nicht', () => {
    const state = twoMembers();
    expect(classView(state, T(1)).maibaum).toBeUndefined();
    expect(hangMaibaumSign(state, T(1), 0, MAY)).toEqual({ ok: true });
    expect(hangMaibaumSign(state, T(2), 3, MAY)).toEqual({ ok: true });
    expect(hangMaibaumSign(state, T(2), 0, MAY)).toEqual({ ok: true });
    const tree = classView(state, T(1)).maibaum!;
    expect(tree).toMatchObject({ year: 2027, mask: 0b001001 });
    // wer welches Schild angehängt hat: das erste Schild einer Zunft zählt, im Namen der Klasse sichtbar
    expect(tree.hangers.map((h) => [h.guild, h.name])).toEqual([[0, classView(state, T(1)).members.find((m) => m.name !== undefined && state.members[T(1)]!.id === m.id)!.name], [3, state.members[T(2)]!.name]]);
    expect(classView(state, T(2)).maibaum).toEqual(tree);
  });

  it('der volle Baum hat alle sechs Schilder', () => {
    const state = twoMembers();
    for (let g = 0; g < 6; g++) hangMaibaumSign(state, T(1), g, MAY);
    expect(classView(state, T(1)).maibaum?.mask).toBe(CLASS_MAIBAUM_FULL);
  });

  it('nur im Mai nach der Uhr des Servers, nur für Mitglieder, nur gültige Zünfte', () => {
    const state = twoMembers();
    expect(hangMaibaumSign(state, T(1), 0, JUNE)).toEqual({ error: expect.any(String) });
    expect(hangMaibaumSign(state, T(99), 0, MAY)).toEqual({ error: expect.any(String) });
    for (const bad of [-1, 6, 1.5, '2', null, undefined]) expect(hangMaibaumSign(state, T(1), bad, MAY)).toEqual({ error: expect.any(String) });
    expect(classView(state, T(1)).maibaum).toBeUndefined();
  });

  it('ein neues Jahr beginnt mit leerem Baum; der alte bleibt bis dahin sichtbar', () => {
    const state = twoMembers();
    hangMaibaumSign(state, T(1), 2, MAY);
    expect(classView(state, T(1)).maibaum).toMatchObject({ year: 2027, mask: 0b000100 });
    hangMaibaumSign(state, T(2), 5, NEXT_MAY);
    expect(classView(state, T(1)).maibaum).toMatchObject({ year: 2028, mask: 0b100000 });
    expect(classView(state, T(1)).maibaum!.hangers.map((h) => h.guild)).toEqual([5]);
  });

  it('abgeschaltetes Mutschelbach: kein Schild, kein Baum in der Sicht', () => {
    const state = twoMembers();
    hangMaibaumSign(state, T(1), 1, MAY);
    expect(configureClass(state, T(0), { brezelbach: false }, MAY)).toEqual({ ok: true });
    expect(hangMaibaumSign(state, T(1), 2, MAY)).toEqual({ error: expect.any(String) });
    expect(classView(state, T(1)).maibaum).toBeUndefined();
  });

  it('Namen sehen nur Mitglieder der Klasse; fremde und Wartende sehen nichts vom Baum', () => {
    const state = twoMembers();
    hangMaibaumSign(state, T(1), 4, MAY);
    expect(classView(state, T(2)).maibaum!.hangers).toEqual([{ guild: 4, name: state.members[T(1)]!.name, avatar: state.members[T(1)]!.avatar }]);
    expect(classView(state, T(99)).maibaum).toBeUndefined();
    // nie die geheime Anmeldung (Token) in der Sicht
    expect(JSON.stringify(classView(state, T(2)))).not.toContain(T(1));
  });

  it('wer geht, lässt sein Schild hängen, aber ohne Namen', () => {
    const state = twoMembers();
    hangMaibaumSign(state, T(1), 1, MAY);
    hangMaibaumSign(state, T(2), 2, MAY);
    expect(leaveClass(state, T(1))).toEqual({ ok: true });
    const tree = classView(state, T(2)).maibaum!;
    expect(tree.mask).toBe(0b000110);
    expect(tree.hangers.map((h) => h.guild)).toEqual([2]);
  });
});

import { CLASS_AI_PER_WEEK_MAX, classAiAllowance } from '../src';

describe('KI-Anfragen für Schüler (#1057)', () => {
  const make = () => {
    const state = createClass('🍎🍌🍇🍊🍓🥝', 'Klasse 5a', { token: 'lead-token-1', name: 'Frau Muster', avatar: '🦊' }, 1000) as ClassState;
    joinClass(state, { token: 'kid-token-0001', name: 'Kind', avatar: '🐼' }, 2000);
    return state;
  };
  it('aus, bis die Leitung 1–3 freigibt; die Leitung selbst nutzt die Schule', () => {
    const state = make();
    expect(classView(state, 'kid-token-0001').aiPerWeek).toBe(0);
    expect(classAiAllowance(state, 'kid-token-0001')).toBeNull();
    expect('error' in configureClass(state, 'kid-token-0001', { aiPerWeek: 2 }, 3000)).toBe(true);
    expect('error' in configureClass(state, 'lead-token-1', { aiPerWeek: CLASS_AI_PER_WEEK_MAX + 1 }, 3000)).toBe(true);
    expect('error' in configureClass(state, 'lead-token-1', { aiPerWeek: 1.5 }, 3000)).toBe(true);
    expect(configureClass(state, 'lead-token-1', { aiPerWeek: 2 }, 3000)).toEqual({ ok: true });
    expect(classView(state, 'kid-token-0001').aiPerWeek).toBe(2);
    expect(classAiAllowance(state, 'kid-token-0001')).toEqual({ member: state.members['kid-token-0001']!.id, perWeek: 2 });
    expect(classAiAllowance(state, 'lead-token-1')).toBeNull();
    expect(classAiAllowance(state, 'fremd-token-99')).toBeNull();
    expect(configureClass(state, 'lead-token-1', { aiPerWeek: 0 }, 4000)).toEqual({ ok: true });
    expect(state.aiPerWeek).toBeUndefined();
  });
});

// ---------------------------------------------------------------- Klassenausweise der Leitungen (#743)
import { PASSES_MAX_RECIPIENTS, applySchool, isBlockedLead, mayReadPasses, passEnvelopeRecipients, passRecipients, storePasses, tokenOfMember } from '../src/classroom';

describe('Klassenausweise der Leitungen (#743)', () => {
  const KEY = (n: number) => `${String.fromCharCode(65 + n)}`.repeat(87);
  const b64 = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const idOf = (state: ClassState, n: number) => state.members[T(n)]!.id;
  /** Eine Klasse mit Leitung 0, Leitung 1 (Schlüssel) und Kind 2. */
  function team(): ClassState {
    const state = fresh();
    joinClass(state, person(1), 2);
    joinClass(state, person(2), 3);
    expect(setLead(state, T(0), idOf(state, 1), true)).toEqual({ ok: true });
    setLeadKeyFor(state, 0);
    setLeadKeyFor(state, 1);
    return state;
  }
  function setLeadKeyFor(state: ClassState, n: number) {
    state.members[T(n)]!.key = KEY(n);
  }
  /** Ein Block mit der äußeren Hülle des echten Verfahrens, nur für diese Empfänger. */
  const blobFor = (ids: string[]) => b64({ v: 1, i: 'x', c: 'y', to: Object.fromEntries(ids.map((id) => [id, { e: 'a', i: 'b', w: 'c' }])) });

  it('Mit Schule: nur Lehrkräfte der Schule werden Mitleitung; ohne Schule jede', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(setLead(state, T(0), idOf(state, 1), true)).toEqual({ ok: true });
    setLead(state, T(0), idOf(state, 1), false);
    expect(applySchool(state, 'org', { code: 'org', name: 'Schule' })).toBe(true);
    expect(setLead(state, T(0), idOf(state, 1), true)).toEqual({ error: expect.stringMatching(/Lehrkräfte der Schule/) });
    expect(setLead(state, T(0), idOf(state, 1), true, true)).toEqual({ ok: true });
    expect(state.members[T(1)]!.viaSchool).toBe(true);
    expect(tokenOfMember(state, idOf(state, 1))).toBe(T(1));
  });

  it('Eine gesperrte Mitleitung verliert alle Leitungsrechte, nicht nur die Ausweise (SRV-A-7)', () => {
    const state = team();
    const [a, b] = [idOf(state, 0), idOf(state, 1)];
    expect(isBlockedLead(state, T(1), [b])).toBe(true);
    expect(isBlockedLead(state, T(0), [b])).toBe(false);
    expect(isBlockedLead(state, T(2), [b])).toBe(false);
    expect(isBlockedLead(state, 'kurz', [a])).toBe(false);
  });

  it('Empfänger sind Leitungen mit Schlüssel, höchstens sechs, ohne Gesperrte', () => {
    const state = team();
    expect(passRecipients(state).map((r) => r.id)).toEqual([idOf(state, 0), idOf(state, 1)]);
    expect(passRecipients(state, [idOf(state, 1)]).map((r) => r.id)).toEqual([idOf(state, 0)]);
    const many = fresh();
    for (let i = 1; i < 9; i++) {
      joinClass(many, person(i), 10 + i);
      setLead(many, T(0), idOf(many, i), true);
      setLeadKeyFor(many, i);
    }
    setLeadKeyFor(many, 0);
    expect(passRecipients(many)).toHaveLength(PASSES_MAX_RECIPIENTS);
  });

  it('Nur Leitungen lesen und schreiben; der Block muss genau für alle Leitungen eingepackt sein', () => {
    const state = team();
    const [a, b, kid] = [idOf(state, 0), idOf(state, 1), idOf(state, 2)];
    expect(mayReadPasses(state, T(2))).toEqual({ error: expect.any(String) });
    expect(mayReadPasses(state, 'fremd-token-99')).toEqual({ error: expect.any(String) });
    expect(storePasses(state, T(2), blobFor([a, b]), 0, [], 5)).toEqual({ error: expect.any(String) });
    expect(storePasses(state, T(0), blobFor([a]), 0, [], 5)).toEqual({ error: expect.stringMatching(/nicht für alle/) });
    expect(storePasses(state, T(0), blobFor([a, b, kid]), 0, [], 5)).toEqual({ error: expect.stringMatching(/nicht für alle/) });
    expect(storePasses(state, T(0), 'kein base64!', 0, [], 5)).toEqual({ error: expect.any(String) });
    expect(storePasses(state, T(0), blobFor([a, b]), 0, [], 5)).toEqual({ ok: true });
    expect(classView(state, T(0)).passes).toMatchObject({ v: 1, missing: [], stale: false });
    // Mitglieder sehen nichts davon.
    expect(JSON.stringify(classView(state, T(2)))).not.toContain('passes');
  });

  it('Gleichzeitiges Schreiben: veralteter Stand wird abgelehnt', () => {
    const state = team();
    const ids = [idOf(state, 0), idOf(state, 1)];
    expect(storePasses(state, T(0), blobFor(ids), 0, [], 5)).toEqual({ ok: true });
    expect(storePasses(state, T(1), blobFor(ids), 0, [], 6)).toEqual({ error: 'stale' });
    expect(storePasses(state, T(1), blobFor(ids), 1, [], 6)).toEqual({ ok: true });
    expect(state.passes?.v).toBe(2);
  });

  it('Eine neue Leitung steht unter „fehlt“, bis der Block neu abgelegt ist', () => {
    const state = team();
    storePasses(state, T(0), blobFor([idOf(state, 0), idOf(state, 1)]), 0, [], 5);
    expect(setLead(state, T(0), idOf(state, 2), true)).toEqual({ ok: true });
    expect(classView(state, T(0)).passes).toMatchObject({ missing: [], waitingKey: [idOf(state, 2)] });
    setLeadKeyFor(state, 2);
    expect(classView(state, T(0)).passes?.missing).toEqual([idOf(state, 2)]);
  });

  it('Entziehen oder Austritt einer Leitung löscht den Block; die Gesperrte bekommt keinen', () => {
    const state = team();
    const ids = [idOf(state, 0), idOf(state, 1)];
    storePasses(state, T(0), blobFor(ids), 0, [], 5);
    expect(setLead(state, T(0), idOf(state, 1), false)).toEqual({ ok: true });
    expect(state.passes).toBeUndefined();
    expect(state.members[T(1)]!.key).toBeUndefined();
    expect(classView(state, T(0)).passes).toMatchObject({ v: 0, stale: true, recipients: [{ id: idOf(state, 0) }] });
    expect(storePasses(state, T(0), blobFor([idOf(state, 0)]), 0, [], 6)).toEqual({ ok: true });
    expect(state.passesStale).toBeUndefined();
    // Austritt
    setLead(state, T(0), idOf(state, 2), true);
    setLeadKeyFor(state, 2);
    storePasses(state, T(0), blobFor([idOf(state, 0), idOf(state, 2)]), 1, [], 7);
    expect(leaveClass(state, T(2))).toEqual({ ok: true });
    expect(state.passes).toBeUndefined();
    // Gesperrt (Rolle in der Schule verloren)
    const blocked = [idOf(state, 0)];
    expect(mayReadPasses(state, T(0), blocked)).toEqual({ error: expect.stringMatching(/ruht/) });
  });

  it('liest die Empfänger aus der Hülle und lehnt Schrott ab', () => {
    expect(passEnvelopeRecipients(blobFor(['aabbccdd']))).toEqual(['aabbccdd']);
    expect(passEnvelopeRecipients(b64({ v: 2, i: 'x', c: 'y', to: {} }))).toBeNull();
    expect(passEnvelopeRecipients(b64({ v: 1, i: 'x', c: 'y', to: { 'kein-id': {} } }))).toBeNull();
    expect(passEnvelopeRecipients('!!')).toBeNull();
  });
});

import { addClassTask, removeClassTask, CLASS_MAX_TASKS, CLASS_TASK_GRACE_MS } from '../src';

describe('Aufgaben der Klasse (#798)', () => {
  const day = 86_400_000;
  const make = () => {
    const state = createClass('🍎🍌🍇🍊🍓🥝', 'Klasse 6c', { token: 'lead-token-1', name: 'Frau Muster', avatar: '🦊' }, 1000) as ClassState;
    joinClass(state, { token: 'kid-token-0001', name: 'Kind', avatar: '🐼' }, 2000);
    addClassPack(state, 'lead-token-1', { name: 'Römer', key: 'k'.repeat(43) }, 3000);
    return { state, pack: state.packs![0]!.id };
  };
  it('nur die Leitung stellt Aufgaben; Mitglieder sehen sie nach Frist aufsteigend, Fremde nicht', () => {
    const { state, pack } = make();
    const now = 10_000;
    expect('error' in addClassTask(state, 'kid-token-0001', { pack, game: 'treasure-ladder', due: now + day }, now)).toBe(true);
    expect(addClassTask(state, 'lead-token-1', { pack, game: 'treasure-ladder', due: now + 3 * day, note: 'Stufe 10' }, now)).toEqual({ ok: true });
    expect(addClassTask(state, 'lead-token-1', { pack, game: 'quiz-battleship', due: now + day }, now)).toEqual({ ok: true });
    expect(classView(state, 'kid-token-0001', now).tasks.map((t) => t.game)).toEqual(['quiz-battleship', 'treasure-ladder']);
    expect(classView(state, 'fremd-token-99', now).tasks).toEqual([]);
  });
  it('prüft Paket, Spiel und Frist', () => {
    const { state, pack } = make();
    const now = 10_000;
    expect('error' in addClassTask(state, 'lead-token-1', { pack: 'nix', game: 'uno', due: now + day }, now)).toBe(true);
    expect('error' in addClassTask(state, 'lead-token-1', { pack, game: '../x', due: now + day }, now)).toBe(true);
    expect('error' in addClassTask(state, 'lead-token-1', { pack, game: 'uno', due: now - 1 }, now)).toBe(true);
    expect('error' in addClassTask(state, 'lead-token-1', { pack, game: 'uno', due: now + 400 * day }, now)).toBe(true);
  });
  it('abgelaufene Aufgaben bleiben eine Woche, die Leitung sieht alle; höchstens zehn; Paket weg, Aufgabe weg', () => {
    const { state, pack } = make();
    const now = 10_000;
    addClassTask(state, 'lead-token-1', { pack, game: 'uno', due: now + day }, now);
    const later = now + day + CLASS_TASK_GRACE_MS + 1;
    expect(classView(state, 'kid-token-0001', now + day + 1).tasks).toHaveLength(1);
    expect(classView(state, 'kid-token-0001', later).tasks).toEqual([]);
    expect(classView(state, 'lead-token-1', later).tasks).toHaveLength(1);
    // abgelaufene zählen nicht zum Limit
    for (let i = 0; i < CLASS_MAX_TASKS - 1; i++) expect(addClassTask(state, 'lead-token-1', { pack, game: 'uno', due: later + day }, later)).toEqual({ ok: true });
    expect(addClassTask(state, 'lead-token-1', { pack, game: 'uno', due: later + day }, later)).toEqual({ ok: true });
    expect('error' in addClassTask(state, 'lead-token-1', { pack, game: 'uno', due: later + day }, later)).toBe(true);
    const id = state.tasks![0]!.id;
    expect('error' in removeClassTask(state, 'kid-token-0001', id)).toBe(true);
    expect(removeClassTask(state, 'lead-token-1', id)).toEqual({ ok: true });
    removeClassPack(state, 'lead-token-1', pack);
    expect(state.tasks).toEqual([]);
  });
});

describe('Aufgabenpaket der Klasse (#1901)', () => {
  const day = 86_400_000;
  const make = () => {
    const state = createClass('🍎🍌🍇🍊🍓🥝', 'Klasse 6c', { token: 'lead-token-1', name: 'Frau Muster', avatar: '🦊' }, 1000) as ClassState;
    joinClass(state, { token: 'kid-token-0001', name: 'Kind', avatar: '🐼' }, 2000);
    addClassPack(state, 'lead-token-1', { name: 'Brüche', key: 'k'.repeat(43) }, 3000);
    return { state, pack: state.packs![0]!.id };
  };
  it('speichert Freischaltung, Anzahl, Niveau und Hinweissperre; Kinder sehen sie', () => {
    const { state, pack } = make();
    const now = 10_000;
    expect(addClassTask(state, 'lead-token-1', { pack, game: 'treasure-ladder', due: now + 5 * day, from: now + day, count: 20, level: 'm', hints: false }, now)).toEqual({ ok: true });
    const task = classView(state, 'kid-token-0001', now).tasks[0]!;
    expect(task).toMatchObject({ from: now + day, count: 20, level: 'm', hints: false });
  });
  it('ohne Angaben bleibt es eine einfache Aufgabe', () => {
    const { state, pack } = make();
    addClassTask(state, 'lead-token-1', { pack, game: 'uno', due: 10_000 + day }, 10_000);
    expect(Object.keys(state.tasks![0]!).sort()).toEqual(['at', 'due', 'game', 'id', 'pack']);
  });
  it('lehnt ungültige Angaben ab', () => {
    const { state, pack } = make();
    const now = 10_000;
    const due = now + 3 * day;
    for (const bad of [{ from: due }, { from: 'morgen' }, { count: 0 }, { count: 201 }, { count: 2.5 }, { level: 'x' }]) {
      expect('error' in addClassTask(state, 'lead-token-1', { pack, game: 'uno', due, ...bad }, now)).toBe(true);
    }
    expect(state.tasks ?? []).toEqual([]);
  });
});

describe('Passtiere der Klasse (#1771)', () => {
  const seenState = () => {
    const state = fresh();
    joinClass(state, person(1, 'Anna'), 2);
    joinClass(state, { ...person(2, 'Ben'), avatar: '🐰' }, 3);
    return state;
  };

  it('merkt Tier und Anmeldezeit und zeigt sie nur der Leitung, nur mit Schalter', () => {
    const state = seenState();
    expect(markSeen(state, T(1), 'fuchs.-1.punkte', 100)).toEqual({ ok: true });
    expect(markSeen(state, T(2), 'hase.3.streifen', 200)).toEqual({ ok: true });
    const lead = classView(state, T(0), 300, [], true);
    expect(lead.members.filter((m) => m.pet).map((m) => [m.pet, m.seenAt])).toEqual([['fuchs.-1.punkte', 100], ['hase.3.streifen', 200]]);
    expect(JSON.stringify(classView(state, T(1), 300, [], true))).not.toContain('seenAt');
    // Schalter aus: nichts in der Sicht, auch nicht für die Leitung.
    expect(JSON.stringify(classView(state, T(0), 300))).not.toMatch(/seenAt|fuchs\.-1/);
  });

  it('nimmt nur streng geprüfte Tiertexte an und speichert sonst nur die Zeit', () => {
    const state = seenState();
    for (const bad of ['', 'keins.-1.keins', 'fuchs.99.punkte', 'fuchs.1.irgendwas', 'Anna', 42, null, 'fuchs.1.punkte.x', '<b>.1.keins']) {
      markSeen(state, T(1), bad, 5);
      expect(state.members[T(1)]!.pet).toBeUndefined();
      expect(state.members[T(1)]!.seenAt).toBe(5);
    }
    expect(markSeen(state, T(99), 'fuchs.1.punkte', 5)).toEqual({ error: expect.any(String) });
  });

  it('wird mit dem Mitglied gelöscht und lässt sich ganz vergessen', () => {
    const state = seenState();
    markSeen(state, T(1), 'fuchs.1.punkte', 5);
    markSeen(state, T(2), 'hase.1.punkte', 6);
    leaveClass(state, T(1));
    expect(JSON.stringify(state)).not.toContain('fuchs.1');
    expect(clearSeen(state)).toBe(true);
    expect(JSON.stringify(state)).not.toMatch(/seenAt|hase\.1/);
    expect(clearSeen(state)).toBe(false);
  });
});

describe('Gemeinsame Quests der Klasse (Q6, #1658)', () => {
  const spec = '1q~eyJpIjoiYWJjIn0';
  function withCoop(): ClassState {
    const state = fresh();
    expect(joinClass(state, person(1), 2)).toEqual({ ok: true });
    expect(joinClass(state, person(2), 3)).toEqual({ ok: true });
    expect(addClassCoop(state, T(0), { id: 'pause-123', spec, target: 20 }, 4)).toEqual({ ok: true });
    return state;
  }

  it('nur die Leitung legt an und nimmt weg, mit festen Grenzen', () => {
    const state = fresh();
    joinClass(state, person(1), 2);
    expect(addClassCoop(state, T(1), { id: 'pause-123', spec, target: 20 }, 3)).toEqual({ error: 'Das darf nur die Leitung.' });
    for (const bad of [{ id: 'X', spec, target: 5 }, { id: 'ok-id', spec: 'mit Leerzeichen', target: 5 }, { id: 'ok-id', spec: 'a'.repeat(CLASS_COOP_SPEC_MAX + 1), target: 5 }, { id: 'ok-id', spec, target: 0 }, { id: 'ok-id', spec, target: CLASS_COOP_TARGET_MAX + 1 }, { id: 'ok-id', spec, target: 1.5 }]) {
      expect(addClassCoop(state, T(0), bad, 3)).toHaveProperty('error');
    }
    expect(addClassCoop(state, T(0), { id: 'ok-id', spec, target: 5 }, 3)).toEqual({ ok: true });
    expect(addClassCoop(state, T(0), { id: 'ok-id', spec, target: 5 }, 3)).toHaveProperty('error');
    for (let i = 1; i < CLASS_MAX_COOP; i++) expect(addClassCoop(state, T(0), { id: `quest-${i}`, spec, target: 5 }, 3)).toEqual({ ok: true });
    expect(addClassCoop(state, T(0), { id: 'zu-viel', spec, target: 5 }, 3)).toHaveProperty('error');
    expect(removeClassCoop(state, T(1), 'ok-id')).toEqual({ error: 'Das darf nur die Leitung.' });
    expect(removeClassCoop(state, T(0), 'ok-id')).toEqual({ ok: true });
    expect(state.coop).toHaveLength(CLASS_MAX_COOP - 1);
  });

  it('zeigt Mitgliedern nur die Summe, nie einen Beitrag je Kind', () => {
    const state = withCoop();
    expect(reportCoop(state, T(1), 'pause-123', 4, 5)).toEqual({ ok: true });
    expect(reportCoop(state, T(2), 'pause-123', 6, 6)).toEqual({ ok: true });
    for (const who of [T(0), T(1), T(2)]) {
      const view = classView(state, who);
      expect(view.coop).toEqual([{ id: 'pause-123', spec, target: 20, sum: 10 }]);
    }
    const json = JSON.stringify(classView(state, T(0)));
    expect(json).not.toContain('"coop":{');
    expect(classView(state, T(99)).coop).toBeUndefined();
    expect(Object.keys(classView(state, T(1)).coop![0]!).sort()).toEqual(['id', 'spec', 'sum', 'target']);
  });

  it('behält je Mitglied das Maximum: Wiederholen und alte Zahlen schaden nie', () => {
    const state = withCoop();
    reportCoop(state, T(1), 'pause-123', 5, 5);
    reportCoop(state, T(1), 'pause-123', 5, 6);
    reportCoop(state, T(1), 'pause-123', 2, 7);
    expect(classView(state, T(1)).coop![0]!.sum).toBe(5);
    reportCoop(state, T(1), 'pause-123', 9, 8);
    expect(classView(state, T(1)).coop![0]!.sum).toBe(9);
  });

  it('prüft Meldungen: kein Mitglied, Leitung, unbekannte Quest, ungültige Zahl', () => {
    const state = withCoop();
    expect(reportCoop(state, T(99), 'pause-123', 1, 5)).toHaveProperty('error');
    expect(reportCoop(state, T(0), 'pause-123', 1, 5)).toHaveProperty('error');
    expect(reportCoop(state, T(1), 'gibt-es-nicht', 1, 5)).toHaveProperty('error');
    for (const n of [-1, 1.5, '3', null, CLASS_COOP_TARGET_MAX + 1]) expect(reportCoop(state, T(1), 'pause-123', n, 5)).toHaveProperty('error');
    expect(classView(state, T(1)).coop![0]!.sum).toBe(0);
  });

  it('deckelt einen Beitrag am Soll und merkt, wann es geschafft ist', () => {
    const state = withCoop();
    reportCoop(state, T(1), 'pause-123', 400, 5);
    expect(classView(state, T(1)).coop![0]).toMatchObject({ sum: 20, reachedAt: 5 });
    reportCoop(state, T(2), 'pause-123', 3, 9);
    expect(classView(state, T(2)).coop![0]).toMatchObject({ sum: 20, reachedAt: 5 });
  });

  it('lässt Beiträge gehender Mitglieder in der Summe, ohne Zuordnung', () => {
    const state = withCoop();
    reportCoop(state, T(1), 'pause-123', 7, 5);
    reportCoop(state, T(2), 'pause-123', 3, 5);
    expect(leaveClass(state, T(1))).toEqual({ ok: true });
    expect(classView(state, T(2)).coop![0]!.sum).toBe(10);
    const id = Object.values(state.members).find((m) => m.name === 'Kind2')!.id;
    expect(removeMember(state, T(0), id)).toEqual({ ok: true });
    expect(classView(state, T(0)).coop![0]!.sum).toBe(10);
    expect(JSON.stringify(state)).toContain('"left":10');
  });

  it('entfernt mit der Quest auch die Beiträge', () => {
    const state = withCoop();
    reportCoop(state, T(1), 'pause-123', 7, 5);
    removeClassCoop(state, T(0), 'pause-123');
    expect(state.coop).toBeUndefined();
    expect(state.members[T(1)]!.coop).toBeUndefined();
    expect(classView(state, T(1)).coop).toBeUndefined();
  });
});

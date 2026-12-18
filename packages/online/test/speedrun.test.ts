import { describe, expect, it } from 'vitest';
import { configureClass, createClass, joinClass, leaveClass, removeMember, type ClassState } from '../src/classroom';
import { ALL_FEATURES, NO_FEATURES, classFeatureBlocked, featuresFromEnv } from '../src/features';
import { RUN_BOARD_SIZE, checkpointsMatch, RUN_START_MAX_AGE_MS, SPEEDRUN_LEVELS, checkRunSubmission, mayUseRuns, recordRun, runBoard, summarizeReplay, type RunStore } from '../src/speedrun';

/* Klassen-Bestenliste der Speedruns (#1765, M6): Plausibilität, Sichtbarkeit nur in der Klasse, Schalter. */

const T = (n: number) => `token-${String(n).padStart(8, '0')}`;
const varint = (n: number): number[] => {
  const out: number[] = [];
  let v = n;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
  return out;
};
const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Baut eine gültige Aufzeichnung im Format von `runLight.ts` (ohne dessen Code zu laden). */
function replay(level: string, steps: number, lead = 20, profile = 0, runs = 5): string {
  const body: number[] = [0x42, 0x52, 1, profile, level.length, ...[...level].map((c) => c.charCodeAt(0)), ...varint(steps), ...varint(lead)];
  let left = steps;
  for (let i = 0; i < runs; i += 1) {
    const n = i === runs - 1 ? left : Math.floor(steps / runs);
    left -= n;
    const packed = 16 + (i % 5) + (16 << 6) + (16 << 12) + ((i & 1) << 18);
    body.push(...varint(n), packed & 255, (packed >> 8) & 255, (packed >> 16) & 255);
  }
  return b64(body);
}

const LEVEL = 'bewegungslabor-precise';
const rule = SPEEDRUN_LEVELS[LEVEL]!;
function submission(ms: number, over: Record<string, unknown> = {}): Record<string, unknown> {
  const steps = Math.round((ms * 3) / 50);
  return { level: LEVEL, ms, respawns: 1, checkpoints: [...rule.checkpoints], replay: replay(LEVEL, steps + 20, 20), ...over };
}

function klasse(): ClassState {
  const state = createClass('🐶🐱🦊🐻🐸🐧', 'Klasse 6b', { token: T(0), name: 'Frau Meier', avatar: '🦊' }, 1);
  if (typeof state === 'string') throw new Error(state);
  for (let n = 1; n <= 12; n += 1) joinClass(state, { token: T(n), name: `Kind${n}`, avatar: '🐸' }, 2);
  configureClass(state, T(0), { leaderboard: true }, 3);
  return state;
}

describe('Aufzeichnung lesen (summarizeReplay)', () => {
  it('liest Kopf und Lauflängen und lehnt Fehler ab', () => {
    expect(summarizeReplay(replay(LEVEL, 2000))).toMatchObject({ level: LEVEL, profile: 'precise', steps: 2000, lead: 20, runs: 5 });
    expect(summarizeReplay(replay('x', 100, 5, 1))?.profile).toBe('soft');
    expect(summarizeReplay('')).toBeNull();
    expect(summarizeReplay(42)).toBeNull();
    expect(summarizeReplay(replay(LEVEL, 2000).slice(0, -8))).toBeNull();
    expect(summarizeReplay('A'.repeat(40_000))).toBeNull();
    expect(summarizeReplay(`${replay(LEVEL, 2000)}!`)).toBeNull();
  });
});

describe('Plausibilität (checkRunSubmission)', () => {
  const now = 10_000_000;
  const started = (ms: number) => now - ms - 500;

  it('nimmt eine glaubwürdige Zeit an', () => {
    const r = checkRunSubmission(submission(45_000), started(45_000), now);
    expect(r).toMatchObject({ ok: true, run: { ms: 45_000, level: LEVEL, suspicious: false } });
  });

  it('markiert Zeiten unter der Verdachtsgrenze, lehnt unter der Mindestzeit ab', () => {
    expect(checkRunSubmission(submission(rule.fastMs - 1000), started(rule.fastMs), now)).toMatchObject({ ok: true, run: { suspicious: true } });
    expect(checkRunSubmission(submission(rule.minMs - 1), started(rule.minMs), now)).toHaveProperty('error');
    expect(checkRunSubmission(submission(5_000), started(5_000), now)).toHaveProperty('error');
  });

  it('lehnt unbekannte Strecke, falsche Zahlen, fehlende oder vertauschte Checkpoints ab', () => {
    const s = started(45_000);
    expect(checkRunSubmission(submission(45_000, { level: 'gibt-es-nicht' }), s, now)).toHaveProperty('error');
    expect(checkRunSubmission(submission(45_000, { level: '../x' }), s, now)).toHaveProperty('error');
    expect(checkRunSubmission(submission(45_000.5), s, now)).toHaveProperty('error');
    expect(checkRunSubmission(submission(rule.maxMs + 1), s, now)).toHaveProperty('error');
    expect(checkRunSubmission(submission(45_000, { checkpoints: rule.checkpoints.slice(1) }), s, now)).toHaveProperty('error');
    expect(checkRunSubmission(submission(45_000, { checkpoints: [...rule.checkpoints].reverse() }), s, now)).toHaveProperty('error');
    expect(checkRunSubmission(submission(45_000, { respawns: -1 }), s, now)).toHaveProperty('error');
  });

  it('prüft, dass Länge, Kennung und Profil der Aufzeichnung zur Zeit passen', () => {
    const s = started(45_000);
    const steps = Math.round((45_000 * 3) / 50);
    expect(checkRunSubmission(submission(45_000, { replay: replay(LEVEL, steps + 20 + 10, 20) }), s, now)).toHaveProperty('error'); // zu lang
    expect(checkRunSubmission(submission(45_000, { replay: replay(LEVEL, steps - 100 + 20, 20) }), s, now)).toHaveProperty('error'); // zu kurz
    expect(checkRunSubmission(submission(45_000, { replay: replay('bewegungslabor-soft', steps + 20, 20) }), s, now)).toHaveProperty('error'); // andere Kennung
    expect(checkRunSubmission(submission(45_000, { replay: replay(LEVEL, steps + 20, 20, 1) }), s, now)).toHaveProperty('error'); // Profil weich
    expect(checkRunSubmission(submission(45_000, { replay: replay(LEVEL, steps + 20, 20, 0, 2) }), s, now)).toHaveProperty('error'); // keine Eingaben
    expect(checkRunSubmission(submission(45_000, { replay: 'quatsch' }), s, now)).toHaveProperty('error');
  });

  it('verlangt einen gemeldeten Start und genug Serverzeit seit dem Start', () => {
    expect(checkRunSubmission(submission(45_000), null, now)).toHaveProperty('error');
    expect(checkRunSubmission(submission(45_000), now - RUN_START_MAX_AGE_MS - 1, now)).toHaveProperty('error');
    // Start erst vor 10 s gemeldet, behauptet aber 45 s Laufzeit.
    expect(checkRunSubmission(submission(45_000), now - 10_000, now)).toHaveProperty('error');
  });
});

describe('Bestenliste nur in der Klasse', () => {
  const run = (ms: number, suspicious = false) => ({ level: LEVEL, ms, respawns: 0, replay: 'r', steps: 1, suspicious });

  it('Schalter aus heißt abgelehnt; an erlaubt nur die drei Aktionen', () => {
    for (const action of ['runStart', 'runSubmit', 'runBoard']) {
      expect(classFeatureBlocked({ action }, {}, (f) => NO_FEATURES.has(f))).toBe('speedrun-liste');
      expect(classFeatureBlocked({ action }, {}, (f) => ALL_FEATURES.has(f))).toBeNull();
    }
    expect(featuresFromEnv('').has('speedrun-liste')).toBe(false);
    expect(featuresFromEnv('speedrun-liste').has('speedrun-liste')).toBe(true);
  });

  it('nur Mitglieder dürfen melden und lesen, und nur mit eingeschalteter Rangliste der Leitung', () => {
    const state = klasse();
    expect(mayUseRuns(state, T(1))).toEqual({ ok: true });
    expect(mayUseRuns(state, T(99))).toHaveProperty('error');
    expect(mayUseRuns(state, undefined)).toHaveProperty('error');
    expect(mayUseRuns(state, 'token-wartend')).toHaveProperty('error');
    configureClass(state, T(0), { leaderboard: false }, 4);
    expect(mayUseRuns(state, T(1))).toHaveProperty('error');
  });

  it('zeigt die besten zehn mit Namen der Klassenkarte, nie Geräte-Kennungen, und den eigenen Platz', () => {
    const state = klasse();
    const store: RunStore = {};
    for (let n = 1; n <= 12; n += 1) recordRun(store, T(n), run(40_000 + n * 1000), 100 + n);
    const board = runBoard(state, store, LEVEL, T(12));
    expect(board.entries).toHaveLength(RUN_BOARD_SIZE);
    expect(board.entries[0]).toMatchObject({ rank: 1, name: 'Kind1', ms: 41_000, me: false });
    expect(board.mine).toEqual({ ms: 52_000, rank: 12 });
    const text = JSON.stringify(board);
    expect(text).not.toContain('token-');
    expect(text).not.toContain('replay');
    expect(Object.keys(board)).toEqual(['level', 'entries', 'mine']);
  });

  it('behält nur die bessere Zeit', () => {
    const store: RunStore = {};
    expect(recordRun(store, T(1), run(50_000), 1)).toBe(true);
    expect(recordRun(store, T(1), run(60_000), 2)).toBe(false);
    expect(recordRun(store, T(1), run(48_000), 3)).toBe(true);
    expect(store[T(1)]?.ms).toBe(48_000);
  });

  it('Verdächtiges sehen nur das Kind selbst und die Leitung', () => {
    const state = klasse();
    const store: RunStore = {};
    recordRun(store, T(1), run(26_000, true), 1);
    recordRun(store, T(2), run(50_000), 2);
    expect(runBoard(state, store, LEVEL, T(3)).entries.map((e) => e.name)).toEqual(['Kind2']);
    expect(runBoard(state, store, LEVEL, T(1)).entries.map((e) => e.name)).toEqual(['Kind1', 'Kind2']);
    const lead = runBoard(state, store, LEVEL, T(0));
    expect(lead.entries[0]).toMatchObject({ name: 'Kind1', suspicious: true });
  });

  it('wer die Klasse verlässt oder entfernt wird, steht nicht mehr in der Liste', () => {
    const state = klasse();
    const store: RunStore = {};
    recordRun(store, T(1), run(41_000), 1);
    recordRun(store, T(2), run(42_000), 2);
    leaveClass(state, T(1));
    expect(runBoard(state, store, LEVEL, T(3)).entries.map((e) => e.name)).toEqual(['Kind2']);
    removeMember(state, T(0), Object.values(state.members).find((m) => m.name === 'Kind2')!.id);
    expect(runBoard(state, store, LEVEL, T(3)).entries).toEqual([]);
  });

  it('eine andere Klasse hat eine eigene Liste: Mitglied einer fremden Klasse kommt nicht an die Zeiten', () => {
    const a = klasse();
    const store: RunStore = {};
    recordRun(store, T(1), run(41_000), 1);
    const b = createClass('🐻🐸🐧🐶🐱🦊', 'Klasse 7a', { token: T(50), name: 'Herr Schulz', avatar: '🦊' }, 1);
    if (typeof b === 'string') throw new Error(b);
    configureClass(b, T(50), { leaderboard: true }, 2);
    // Der Speicher gehört je Klasse zum eigenen Durable Object; selbst mit fremdem Speicher zeigt die Sicht nur eigene Mitglieder.
    expect(runBoard(b, store, LEVEL, T(50)).entries).toEqual([]);
    expect(mayUseRuns(a, T(50))).toHaveProperty('error');
  });
});

describe('Strecken der Welten (#1824)', () => {
  it('jede Strecke hat ein gültiges Format, ein echtes Zeitfenster und eine Aufzeichnung, die angenommen wird', () => {
    const now = 2_000_000;
    for (const [id, level] of Object.entries(SPEEDRUN_LEVELS)) {
      expect(id, id).toMatch(/^[a-z0-9][a-z0-9-]{0,39}$/);
      expect(level.minMs, id).toBeGreaterThan(0);
      expect(level.fastMs, id).toBeGreaterThan(level.minMs);
      expect(level.maxMs, id).toBeGreaterThan(level.fastMs);
      const ms = level.fastMs + 1_000;
      const steps = Math.round((ms * 3) / 50);
      const body = { level: id, ms, respawns: 0, checkpoints: [...level.checkpoints], replay: replay(id, steps + 20, 20, level.profile === 'soft' ? 1 : 0) };
      const res = checkRunSubmission(body, now - ms, now);
      expect(res, id).toHaveProperty('ok', true);
      expect(checkRunSubmission({ ...body, ms: level.minMs - 1 }, now - ms, now), id).toHaveProperty('error');
    }
  });

  it('Abkürzungen: nur Strecken mit maxSkip dürfen Fahnen auslassen, die letzte bleibt Pflicht', () => {
    const brezel = SPEEDRUN_LEVELS['gipfel-brezelgipfel-precise']!;
    expect(brezel.maxSkip).toBe(1);
    expect(checkpointsMatch(brezel, ['bg-cp-1', 'bg-cp-2'])).toBe(true);
    expect(checkpointsMatch(brezel, ['bg-cp-2'])).toBe(true);
    expect(checkpointsMatch(brezel, ['bg-cp-1'])).toBe(false);
    expect(checkpointsMatch(brezel, ['bg-cp-2', 'bg-cp-1'])).toBe(false);
    expect(checkpointsMatch(brezel, [])).toBe(false);
    const bruecke = SPEEDRUN_LEVELS['gipfel-brueckenschlucht-precise']!;
    expect(checkpointsMatch(bruecke, ['bs-cp-2-flag'])).toBe(false);
    const mp = SPEEDRUN_LEVELS['gipfel-meisterpfad-precise']!;
    expect(checkpointsMatch(mp, mp.checkpoints.slice(1))).toBe(false);
    // Je Schritt höchstens `maxSkip`: zwei Auslassungen hintereinander gehen auch mit Abkürzung nicht.
    expect(checkpointsMatch({ checkpoints: ['a', 'b', 'c', 'd'], maxSkip: 1 }, ['a', 'c', 'd'])).toBe(true);
    expect(checkpointsMatch({ checkpoints: ['a', 'b', 'c', 'd'], maxSkip: 1 }, ['a', 'd'])).toBe(false);
  });
});

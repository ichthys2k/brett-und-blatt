import { contentPackCollection, learnItemsOf, readContentPack } from '@brett-und-blatt/engine';
import { ROOM_EMOJIS } from '@brett-und-blatt/online';
import {
  emptyWorldInput,
  worldContractChecks,
  type WorldInput,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import {
  GIPFEL_COURSES,
  GIPFEL_COURSE_ORDER,
  appendGhostSample,
  applyGipfelEvent,
  buildCourseSensors,
  buildCourseStaticColliders,
  buildRiddlePool,
  createGipfelSharedProgress,
  courseBookKey,
  finishGhostRun,
  finishName,
  mayApplyGipfelEvent,
  medalsOf,
  getGipfelCourse,
  isBetterGhostRun,
  isValidGipfelEvent,
  isValidGipfelSnapshot,
  mergeGipfelSnapshot,
  meta,
  parseGhostRun,
  parseWorldRoomInput,
  pickRiddle,
  riddlesFromLearnItems,
  sampleGhostPose,
  serializeGhostRun,
  snapshotFromSharedProgress,
  worldModule,
} from '../src/index';

describe('Gipfelhüpfer Vertragsprüfungen (worldContractChecks)', () => {
  for (const check of worldContractChecks(worldModule, {
    seatCounts: [1, 2, 8],
    extraOptions: [
      { course: 'wiesenpfad', riddles: '1' },
      { course: 'wolkenstiege', riddles: '1', camera: 'third' },
      { course: 'meisterpfad', riddles: '0', camera: 'side25d' },
    ],
  })) {
    it(check.name, check.run);
  }
});

describe('Gipfelhüpfer Kurse', () => {
  it('prüft Reihenfolge, Kollisionskörper und Sensoren aller Kurse', () => {
    expect(GIPFEL_COURSE_ORDER).toEqual(['wiesenpfad', 'brueckenschlucht', 'wolkenstiege', 'brezelgipfel', 'meisterpfad', 'huepfhain', 'kenneypfad', 'dorfplatz', 'schalterpfad', 'fluchtraum', 'muehlental', 'kullerturm', 'gipfelsturm']);

    for (const id of GIPFEL_COURSE_ORDER) {
      const course = getGipfelCourse(id);
      expect(course.id).toBe(id);

      const colliders = buildCourseStaticColliders(course);
      expect(colliders.length).toBe(course.blocks.length + course.bridges.length + (course.ramps?.length ?? 0) + (course.extraColliders?.length ?? 0) + (course.spiral ? 1 : 0));

      const sensors = buildCourseSensors(course, { riddlesEnabled: true });
      expect(sensors.some((s) => s.kind === 'goal')).toBe(true);
      expect(sensors.some((s) => s.kind === 'hazard')).toBe(true);
      expect(sensors.some((s) => s.kind === 'checkpoint')).toBe(true);
      expect(sensors.some((s) => s.kind === 'spring')).toBe(true);
      expect(sensors.some((s) => s.kind === 'collectible')).toBe(true);
    }

    expect(GIPFEL_COURSES.wolkenstiege.riddleGates.length).toBeGreaterThan(0);
    expect(GIPFEL_COURSES.wolkenstiege.coopSwitches.length).toBeGreaterThan(0);
    expect(GIPFEL_COURSES.brezelgipfel.riddleGates.length).toBeGreaterThan(0);
    expect(GIPFEL_COURSES.brezelgipfel.coopSwitches.length).toBeGreaterThan(0);
  });

  it('fällt bei unbekannter Kurs-ID sicher auf wiesenpfad zurück', () => {
    expect(getGipfelCourse('unbekannt').id).toBe('wiesenpfad');
  });
});

describe('Gipfelhüpfer Geist-Bestzeit, Rätseltore & WorldNet', () => {
  it('zeichnet Geist-Stützstellen im 100-ms-Raster auf, interpoliert weich und übersteht JSON-Roundtrip', () => {
    const samples: ReturnType<typeof appendGhostSample> = [];
    appendGhostSample(samples, 0, [0, 0, 0], 0, 'stehen');
    appendGhostSample(samples, 40, [0.5, 0, 0], 0.2, 'gehen'); // unter 100 ms → übersprungen
    expect(samples).toHaveLength(1);
    appendGhostSample(samples, 100, [1.0, 0.2, 0], Math.PI / 2, 'laufen');
    appendGhostSample(samples, 250, [2.5, 1.0, 0], Math.PI / 2, 'springen');

    const run = finishGhostRun('wiesenpfad', samples, 320, 4, [3.0, 1.2, 0], Math.PI / 2);
    expect(run.durationMs).toBe(320);
    expect(run.samples).toHaveLength(4);

    const mid = sampleGhostPose(run, 50);
    expect(mid).not.toBeNull();
    expect(mid!.pos[0]).toBeCloseTo(0.5, 2);
    expect(mid!.finished).toBe(false);

    const end = sampleGhostPose(run, 500);
    expect(end!.finished).toBe(true);
    expect(end!.pos[0]).toBeCloseTo(3.0, 2);

    const parsed = parseGhostRun(serializeGhostRun(run));
    expect(parsed).toEqual(run);
    expect(parseGhostRun('ungueltig')).toBeNull();

    expect(isBetterGhostRun({ durationMs: 300, stars: 3 }, run)).toBe(true);
    expect(isBetterGhostRun({ durationMs: 320, stars: 5 }, run)).toBe(true);
    expect(isBetterGhostRun({ durationMs: 340, stars: 5 }, run)).toBe(false);
  });

  it('baut Rätseltor-Aufgaben aus eingebautem Pool sowie aus Lernen-Hub-Inhalten', () => {
    const pool = buildRiddlePool([], 'test-seed');
    expect(pool.length).toBeGreaterThanOrEqual(16);
    const r = pickRiddle(pool, 'ws-gate-1', 0, 'wolkenstiege');
    expect(r.options).toHaveLength(4);
    expect(r.correctIndex).toBeGreaterThanOrEqual(0);
    expect(r.correctIndex).toBeLessThan(4);

    const pack = readContentPack(
      [
        '#separator:tab',
        '#html:true',
        '#notetype:Einfach',
        '#deck:Brett & Blatt::Test::Tiere',
        '#columns:guid\tVorderseite\tRückseite',
        '#guid column:1',
        '#bub paket:{"id":"test-tiere","name":"Test-Tiere","license":"CC-BY-SA-4.0"}',
        'test:1\tHund\tder Hund',
        'test:2\tKatze\tdie Katze',
        'test:3\tMaus\tdie Maus',
        'test:4\tVogel\tder Vogel',
        'test:5\tFisch\tder Fisch',
      ].join('\n'),
      'test/tiere',
    );
    const learnItems = learnItemsOf(contentPackCollection(pack));
    const hubRiddles = riddlesFromLearnItems(learnItems, 'hub-seed');
    expect(hubRiddles.length).toBeGreaterThanOrEqual(4);
    for (const hr of hubRiddles) {
      expect(hr.options).toHaveLength(4);
      expect(hr.correctIndex).toBeGreaterThanOrEqual(0);
      expect(hr.correctIndex).toBeLessThan(4);
    }
  });

  it('validiert Multiplayer-Events, Snapshots und Welt-Raumlinks idempotent', () => {
    expect(isValidGipfelEvent({ type: 'star', courseId: 'wiesenpfad', starId: 'wp-star-1', by: 'm1' })).toBe(true);
    expect(isValidGipfelEvent({ type: 'star', courseId: 'wiesenpfad', starId: 'falsch', by: 'm1' })).toBe(false);
    expect(isValidGipfelEvent({ type: 'gate', courseId: 'wolkenstiege', gateId: 'ws-gate-1', by: 'm1' })).toBe(true);
    expect(
      isValidGipfelEvent({ type: 'switch', courseId: 'wolkenstiege', switchId: 'ws-switch-1', active: true, by: 'm1' }),
    ).toBe(true);

    const progress = createGipfelSharedProgress('wolkenstiege');
    expect(applyGipfelEvent(progress, { type: 'star', courseId: 'wolkenstiege', starId: 'ws-star-1', by: 'p1' })).toBe(true);
    expect(applyGipfelEvent(progress, { type: 'star', courseId: 'wolkenstiege', starId: 'ws-star-1', by: 'p2' })).toBe(false);
    expect(applyGipfelEvent(progress, { type: 'gate', courseId: 'wolkenstiege', gateId: 'ws-gate-1', by: 'p1' })).toBe(true);
    expect(
      applyGipfelEvent(progress, { type: 'finish', courseId: 'wolkenstiege', timeMs: 12_500, stars: 4, by: 'p1' }),
    ).toBe(true);

    const snap = snapshotFromSharedProgress(progress, 3);
    expect(isValidGipfelSnapshot(snap)).toBe(true);

    const peer = createGipfelSharedProgress('wiesenpfad');
    expect(mergeGipfelSnapshot(peer, snap)).toBe(true);
    expect(peer.courseId).toBe('wolkenstiege');
    expect(peer.unlockedGates.has('ws-gate-1')).toBe(true);
    expect(peer.finishes).toEqual([{ by: 'p1', timeMs: 12_500, stars: 4 }]);

    const sampleCode = ROOM_EMOJIS.slice(0, 4).join('');
    expect(parseWorldRoomInput(`#/welt/gipfelhuepfer/${sampleCode}?fallback=1`)).toBe(sampleCode);
    expect(parseWorldRoomInput('ABCD')).toBeNull();
  });

  it('nimmt Meldungen nur vom Absender selbst an, Kurswechsel und Neubeginn nur von der Raumleitung', () => {
    const finish = { type: 'finish', courseId: 'wiesenpfad', timeMs: 9_000, stars: 2, by: 'm1' } as const;
    expect(mayApplyGipfelEvent('m1', finish, 'host')).toBe(true);
    expect(mayApplyGipfelEvent('m2', finish, 'host')).toBe(false);
    expect(mayApplyGipfelEvent('m2', { type: 'star', courseId: 'wiesenpfad', starId: 'wp-star-1', by: 'm1' }, 'host')).toBe(false);
    for (const type of ['course', 'reset'] as const) {
      expect(mayApplyGipfelEvent('host', { type, courseId: 'dorfplatz', by: 'host' }, 'host'), type).toBe(true);
      expect(mayApplyGipfelEvent('m1', { type, courseId: 'dorfplatz', by: 'm1' }, 'host'), type).toBe(false);
      expect(mayApplyGipfelEvent('m1', { type, courseId: 'dorfplatz', by: 'host' }, 'host'), type).toBe(false);
      expect(mayApplyGipfelEvent('m1', { type, courseId: 'dorfplatz', by: 'm1' }, null), type).toBe(false);
    }
    expect(mayApplyGipfelEvent('m1', null, 'host')).toBe(false);
  });

  it('übernimmt nie einen mitgeschickten Namen: Angezeigt wird der aus der Mitgliederliste', () => {
    const progress = createGipfelSharedProgress('wiesenpfad');
    // Ältere Fassungen schicken noch `name`: Der Zieleinlauf gilt, der Name fällt weg.
    const old = { type: 'finish', courseId: 'wiesenpfad', timeMs: 9_000, stars: 2, by: 'm1', name: { boese: true } };
    expect(isValidGipfelEvent(old)).toBe(true);
    if (isValidGipfelEvent(old)) applyGipfelEvent(progress, old);
    expect(progress.finishes).toEqual([{ by: 'm1', timeMs: 9_000, stars: 2 }]);
    const snap = { ...snapshotFromSharedProgress(progress, 1), finishes: [{ by: 'm1', timeMs: 9_000, stars: 2, name: 'Freitext' }] };
    expect(isValidGipfelSnapshot(snap)).toBe(true);
    const peer = createGipfelSharedProgress('wiesenpfad');
    mergeGipfelSnapshot(peer, snap);
    expect(peer.finishes).toEqual([{ by: 'm1', timeMs: 9_000, stars: 2 }]);
    expect(finishName('m1', [{ id: 'm1', name: 'Mia' }])).toBe('Mia');
    expect(finishName('weg', [{ id: 'm1', name: 'Mia' }])).toBe('Hüpfer');
    expect(finishName('m1', undefined)).toBe('Hüpfer');
  });

  it('lehnt unmögliche Zieleinläufe im Abgleich ab', () => {
    const base = snapshotFromSharedProgress(createGipfelSharedProgress('wiesenpfad'), 1);
    const run = { by: 'm1', timeMs: 9_000, stars: 2 };
    expect(isValidGipfelSnapshot({ ...base, finishes: [run] })).toBe(true);
    for (const bad of [{ ...run, timeMs: 3_600_001 }, { ...run, timeMs: -1 }, { ...run, stars: 99 }, { ...run, stars: 1.5 }, { ...run, by: 7 }]) {
      expect(isValidGipfelSnapshot({ ...base, finishes: [bad] })).toBe(false);
    }
    expect(isValidGipfelSnapshot({ ...base, finishes: [run, { ...run, timeMs: 8_000 }] })).toBe(false);
  });

  it('Medaillen: im Ziel, alle Sterne, unter der Richtzeit', () => {
    const c = GIPFEL_COURSES.wiesenpfad;
    expect(medalsOf(c, { ms: null, stars: 5 })).toEqual({ goal: false, stars: false, time: false });
    expect(medalsOf(c, { ms: c.parMs + 1, stars: c.stars.length })).toEqual({ goal: true, stars: true, time: false });
    expect(medalsOf(c, { ms: c.parMs, stars: 0 })).toEqual({ goal: true, stars: false, time: true });
    expect(courseBookKey(c)).toBe('gipfel-wiesenpfad');
  });

  it('simuliert Bewegung, Sprung, Kinder-Rücksprung ohne Schaden und remote Events deterministisch', () => {
    let state = worldModule.setup(2, { course: 'wiesenpfad', riddles: '1', camera: 'side25d' }, 'sim-1');
    expect(meta.id).toBe('gipfelhuepfer');
    expect(state.players).toHaveLength(2);

    const startX = state.players[0]!.motion.pos[0];
    for (let i = 0; i < 30; i += 1) {
      const inputs = new Map<string, WorldInput>([
        ['p0', { ...emptyWorldInput(), move: [1, 0], jumpHeld: i < 5, jumpPressed: i === 0 }],
      ]);
      state = worldModule.step(state, inputs, 1 / 60).state;
    }
    expect(state.players[0]!.motion.pos[0]).toBeGreaterThan(startX + 1.0);

    // Prüfe kinderfreundlichen Fall-Rücksprung über die Kante nach links
    let respawned = false;
    for (let i = 0; i < 240; i += 1) {
      const inputs = new Map<string, WorldInput>([['p0', { ...emptyWorldInput(), move: [-1, 0] }]]);
      const res = worldModule.step(state, inputs, 1 / 60);
      state = res.state;
      if (res.events.some((e) => e.type === 'respawn')) {
        respawned = true;
        break;
      }
    }
    expect(respawned).toBe(true);
    expect(state.players[0]!.respawnCount).toBe(1);
    expect(state.players[0]!.motion.pos[1]).toBeGreaterThan(-1);

    const synced = worldModule.applyRemoteEvent!(state, {
      type: 'star',
      courseId: 'wiesenpfad',
      starId: 'wp-star-1',
      by: 'p1',
    });
    expect(synced.collectedStars).toContain('wp-star-1');
    const ctx = worldModule.contextOf(synced, 'p0');
    expect(ctx.worldId).toBe('gipfelhuepfer');
    expect(ctx.nearbyObjects.some((o) => o.kind === 'goal')).toBe(true);
  });
});

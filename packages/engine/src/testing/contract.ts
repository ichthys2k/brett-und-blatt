import { inlineBotRunner, computeBotMove } from '../bots/runner';
import { canonicalJson, sameValue } from '../canonical';
import { describeMoves, isLegalMove, replay, resolveOptions, settleSystemMoves } from '../module-helpers';
import { Rng } from '../random';
import { LocalSession } from '../session';
import type { Actor, AnyGameModule, Options, SeatId } from '../types';

export interface ContractOptions {
  /** Welche Spielerzahlen geprüft werden (Standard: Minimum und Maximum). */
  seatCounts?: number[];
  /** Zufallspartien insgesamt (verteilt auf Spielerzahlen und Varianten, je Kombination mindestens zwei). */
  randomGames?: number;
  /** Bot-gegen-Bot-Partien je Bot und Stufe. */
  botGames?: number;
  /** Partien, die länger dauern, gelten als Fehler. */
  maxMoves?: number;
  /**
   * Geheimnis-Prüfung nach so vielen Zügen beenden (Standard: höchstens 2000). Sie sieht alle
   * paar Züge in jede Sicht – bei sehr langen Partien (Echtzeit) sonst minutenlang.
   */
  secretMoves?: number;
  /** Bot-Partien nach so vielen Zügen abbrechen (für Spiele mit langsamen Bots oder sehr langen Partien). */
  botMoveLimit?: number;
  seed?: string;
  /** Weitere Optionen, mit denen alles ebenso geprüft wird, z. B. eigener Lernstoff in der verborgenen Option `lern` (#793). */
  extraOptionSets?: Options[];
  /**
   * Spiele, bei denen `playerView(sampleHidden(Sicht))` die Sicht nicht genau wiederherstellt
   * (z. B. weil die Stichprobe öffentliche Kartenrückseiten neu würfelt), mit kurzer Begründung.
   */
  sampleHiddenApproximate?: string;
  /** Eigene Prüfung, dass eine Sicht nichts verrät; gibt eine Fehlermeldung oder null zurück. */
  checkView?: (state: unknown, view: unknown, seat: SeatId) => string | null;
}

export interface ContractCheck {
  name: string;
  run: () => void | Promise<void>;
}

/**
 * Die Prüfungen, die jedes Spielmodul bestehen muss. Verwendung in einem Test:
 *
 *   for (const check of gameContractChecks(gameModule)) test(check.name, check.run);
 */
export function gameContractChecks(module: AnyGameModule, options: ContractOptions = {}): ContractCheck[] {
  const seatCounts = options.seatCounts ?? [...new Set([module.info.players.min, module.info.players.max])];
  const randomGames = options.randomGames ?? 40;
  const botGames = options.botGames ?? 1;
  const maxMoves = options.maxMoves ?? 2_000;
  const seed = options.seed ?? 'vertrag';
  const optionSets = [...allOptionSets(module), ...(options.extraOptionSets ?? []).map((extra) => resolveOptions(module, extra))];
  // Viele Spielerzahlen und Varianten: dann je Kombination weniger Partien, mindestens aber zwei.
  const combos = seatCounts.length * optionSets.length;
  const gamesPerSetup = Math.max(2, Math.ceil(randomGames / combos));

  const forEachSetup = (fn: (seats: number, opts: Options, label: string) => void) => {
    for (const seats of seatCounts) {
      for (const opts of optionSets) fn(seats, opts, `${seats} Spieler, ${canonicalJson(opts)}`);
    }
  };

  return [
    {
      name: 'Metadaten, Optionen und Zeitvorgaben sind vollständig',
      run() {
        const { info } = module;
        assert(info.id.length > 0 && info.name.length > 0, 'id und name fehlen');
        assert(info.players.min >= 1 && info.players.min <= info.players.max, 'Spielerzahl ungültig');
        assert(module.bots.length > 0, 'Jedes Spiel braucht mindestens einen Bot');
        assert(info.howToPlay.length > 0 && info.howToPlay.every((line) => line.trim().length > 0), 'Jedes Spiel braucht eine kurze Anleitung (howToPlay)');
        for (const spec of module.options) {
          assert(spec.choices.some((c) => c.value === spec.default), `Option ${spec.id}: Standard ist keine Auswahl`);
        }
        for (const preset of ['relaxed', 'normal', 'fast'] as const) {
          assert(module.timePresets[preset] !== undefined, `Zeitvorgabe ${preset} fehlt`);
        }
      },
    },
    {
      name: 'Zufallspartien enden regelgerecht und verändern alte Spielstände nicht',
      run() {
        forEachSetup((seats, opts, label) => {
          for (let g = 0; g < gamesPerSetup; g++) {
            playRandomGame(module, seats, opts, `${seed}/${label}/${g}`, maxMoves, options.checkView);
          }
        });
      },
    },
    {
      name: 'Gleicher Seed und gleiche Züge ergeben denselben Spielstand',
      run() {
        forEachSetup((seats, opts, label) => {
          for (let g = 0; g < Math.min(gamesPerSetup, 3); g++) {
            const gameSeed = `${seed}/wiederholung/${label}/${g}`;
            const { state, log } = playRandomGame(module, seats, opts, gameSeed, maxMoves);
            const again = replay(module, seats, opts, gameSeed, log);
            assert(sameValue(state, again), `${label}: Wiederholung weicht ab`);
            assert(sameValue(module.setup(seats, opts, gameSeed), module.setup(seats, opts, gameSeed)), `${label}: setup ist nicht wiederholbar`);
          }
        });
      },
    },
    {
      name: 'Sichten verraten keinen Zufallszustand und verbergen, was verdeckt ist',
      run() {
        forEachSetup((seats, opts, label) => {
          for (let g = 0; g < Math.min(gamesPerSetup, 2); g++) {
            checkSecrets(module, seats, opts, `${seed}/geheim/${label}/${g}`, options.secretMoves ?? Math.min(maxMoves, 2_000), (options.sampleHiddenApproximate ?? module.sampleHiddenApproximate) !== undefined);
          }
        });
      },
    },
    ...(module.describeMove
      ? [
          {
            name: 'Zugtexte sind vorhanden und je Zugliste eindeutig',
            run() {
              forEachSetup((seats, opts, label) => {
                checkMoveLabels(module, seats, opts, `${seed}/zugtexte/${label}`, maxMoves);
              });
            },
          },
        ]
      : []),
    {
      name: 'Jeder Bot spielt auf jeder Stufe ganze Partien mit erlaubten Zügen',
      run() {
        // Bots auf den Standardeinstellungen; die Varianten prüfen schon die Zufallspartien.
        const seats = module.info.players.min;
        const opts = resolveOptions(module);
        const label = `${seats} Spieler`;
        for (const bot of module.bots) {
          for (const level of bot.levels) {
            {
              for (let g = 0; g < botGames; g++) {
                const gameSeed = `${seed}/bot/${bot.id}/${level}/${label}/${g}`;
                let state = settleSystemMoves(module, module.setup(seats, opts, gameSeed));
                for (let step = 0; !module.result(state); step++) {
                  if (options.botMoveLimit !== undefined && step >= options.botMoveLimit) break;
                  assert(step < maxMoves, `${bot.id}/${level} ${label}: Partie endet nicht`);
                  const actor = firstSeat(module.currentPlayers(state));
                  assert(actor !== null, `${label}: niemand am Zug`);
                  const move = computeBotMove(module, {
                    gameId: module.info.id,
                    botId: bot.id,
                    level,
                    seat: actor,
                    view: module.playerView(state, actor),
                    seed: `${gameSeed}/${step}`,
                    timeBudgetMs: 10,
                  });
                  assert(isLegalMove(module, state, actor, move), `${bot.id}/${level} ${label}: unerlaubter Zug ${canonicalJson(move)}`);
                  state = settleSystemMoves(module, module.applyMove(state, actor, move).state);
                }
              }
            }
          }
        }
      },
    },
    {
      name: 'Partien mit ständigem Zeitablauf laufen sauber durch',
      async run() {
        const seats = module.info.players.min;
        let time = 0;
        const session = new LocalSession(
          module,
          {
            gameId: module.info.id,
            seats: Array.from({ length: seats }, (_, i) => ({ kind: 'human' as const, name: `Platz ${i + 1}` })),
            options: resolveOptions(module),
            seed: `${seed}/zeitablauf`,
            time: { kind: 'perMove', moveMs: 1_000 },
          },
          { botRunner: inlineBotRunner([module], { timeBudgetMs: 10 }), now: () => time },
        );
        for (let round = 0; !session.result; round++) {
          assert(round < maxMoves * 3, 'Partie mit Zeitablauf endet nicht');
          time += 1_001;
          session.tick();
          await flush();
        }
        session.dispose();
      },
    },
  ];
}

/** So viele aufgelistete Züge je Schritt prüft `playRandomGame` gegen `isLegal`. */
const LEGAL_SAMPLE = 20;

/** Spielt eine Partie mit zufälligen erlaubten Zügen und prüft dabei die Grundregeln der Schnittstelle. */
export function playRandomGame(
  module: AnyGameModule,
  seats: number,
  options: Options,
  seed: string,
  maxMoves = 2_000,
  checkView?: ContractOptions['checkView'],
): { state: unknown; log: { actor: Actor; move: unknown }[] } {
  const rng = Rng.fromSeed(seed, 'testzüge');
  const log: { actor: Actor; move: unknown }[] = [];
  let state = deepFreeze(module.setup(seats, options, seed));
  assertJson(state, 'Spielstand nach setup');

  for (let step = 0; ; step++) {
    assert(step <= maxMoves, `Partie endet nicht nach ${maxMoves} Zügen`);
    if (module.result(state)) break;
    const actors = module.currentPlayers(state);
    assert(actors.length > 0, 'Kein Ergebnis, aber niemand am Zug');
    // Alle Sichten am Anfang und danach reihum je eine – das prüft jede Sicht, ohne jeden Zug zu verteuern.
    const viewSeats = step === 0 ? [...Array(seats).keys()] : [step % seats];
    for (const seat of viewSeats) {
      const view = module.playerView(state, seat);
      assertJson(view, 'Sicht');
      const problem = checkView?.(state, view, seat);
      assert(!problem, problem ?? '');
    }
    const actor = rng.pick(actors);
    const moves = module.legalMoves(state, actor);
    assert(moves.length > 0, `${String(actor)} ist am Zug, hat aber keine erlaubten Züge`);
    const move = actor === 'system' ? moves[0] : rng.pick(moves);
    // Ein eigenes `isLegal` ist online die Schranke: Es muss jeden aufgelisteten Zug erlauben (PKG-3). Stichprobe:
    // der gewählte Zug immer, alle zehn Schritte bis zu 20 aufgelistete.
    if (module.isLegal && actor !== 'system') {
      const sample = step % 10 === 0 ? [move, ...moves.slice(0, LEGAL_SAMPLE)] : [move];
      for (const listed of sample) {
        assert(isLegalMove(module, state, actor, listed), `Schritt ${step}: legalMoves listet ${canonicalJson(listed)} für ${String(actor)}, isLegal lehnt ihn ab`);
      }
    }
    const next = module.applyMove(state, actor, move);
    assert(Array.isArray(next.events), 'applyMove muss events liefern');
    assertJson(next.state, 'Spielstand');
    log.push({ actor, move });
    state = deepFreeze(next.state);
  }

  const result = module.result(state);
  if (result?.kind === 'win') {
    assert(result.winners.every((w) => Number.isInteger(w) && w >= 0 && w < seats), 'Ungültige Gewinner');
  }
  return { state, log };
}

/**
 * Spielt eine Zufallspartie und prüft bei jedem Zug die Zugtexte (#335): Jeder erlaubte Zug
 * bekommt aus der Sicht des ziehenden Platzes einen nicht leeren Text, keine zwei sind gleich.
 */
export function checkMoveLabels(module: AnyGameModule, seats: number, options: Options, seed: string, maxMoves = 2_000): void {
  const rng = Rng.fromSeed(seed, 'zugtexte');
  let state = settleSystemMoves(module, module.setup(seats, options, seed));
  for (let step = 0; step <= maxMoves && !module.result(state); step++) {
    const actors = module.currentPlayers(state);
    if (actors.length === 0) break;
    for (const seat of actors) {
      if (seat === 'system') continue;
      const moves = module.legalMoves(state, seat);
      const labels = describeMoves(module, module.playerView(state, seat), moves)!;
      const seen = new Map<string, unknown>();
      labels.forEach((text, i) => {
        assert(typeof text === 'string' && text.trim().length > 0, `Schritt ${step}: leerer Zugtext für ${canonicalJson(moves[i])}`);
        assert(!seen.has(text), `Schritt ${step}: Zugtext „${text}“ doppelt (${canonicalJson(seen.get(text))} und ${canonicalJson(moves[i])})`);
        seen.set(text, moves[i]);
      });
    }
    const actor = rng.pick(actors);
    const moves = module.legalMoves(state, actor);
    if (moves.length === 0) break;
    state = settleSystemMoves(module, module.applyMove(state, actor, actor === 'system' ? moves[0] : rng.pick(moves)).state);
  }
}

/**
 * Spielt eine Zufallspartie und prüft unterwegs jede Sicht:
 * - Kein Zufallszustand (`rng`, `seed` …) gelangt in eine Sicht – sonst ließe sich online die Zukunft ausrechnen.
 * - Bei verdeckten Spielen unterscheidet sich die Sicht irgendwann vom vollständigen Stand.
 * - `sampleHidden` liefert einen Stand, aus dem dieselbe Sicht entsteht (sonst planen Bots mit falschen Annahmen).
 */
export function checkSecrets(
  module: AnyGameModule,
  seats: number,
  options: Options,
  seed: string,
  maxMoves = 2_000,
  approximateSample = false,
): void {
  const rng = Rng.fromSeed(seed, 'geheim');
  let state = module.setup(seats, options, seed);
  // Nur Spiele mit verdeckter Information müssen beweisen, dass sie etwas verbergen; bei allen anderen
  // kostet der Vergleich ganzer Stände nur Zeit (Vierer-Schach lief damit über die 120-s-Grenze).
  const mustHide = module.info.hiddenInformation === true && seats >= 2;
  let hidSomething = !mustHide;
  for (let step = 0; step <= maxMoves; step++) {
    if (module.result(state)) break;
    if (step % 5 === 0) {
      const viewers: (SeatId | 'spectator')[] = [...Array(seats).keys(), 'spectator'];
      for (const viewer of viewers) {
        const view = module.playerView(state, viewer);
        const leak = findRandomState(view);
        assert(leak === null, `Sicht von ${String(viewer)} enthält Zufallszustand (${leak}) – online ließe sich die Zukunft vorhersagen`);
        // Genullte Zufallszustände zählen nicht als Verbergen, sonst bestünde jedes Spiel mit `rng` die Prüfung (PKG-2).
        if (!hidSomething && !sameValue(withoutRandomState(view), withoutRandomState(state))) hidSomething = true;
        if (module.sampleHidden && viewer !== 'spectator' && !approximateSample && module.info.hiddenInformation) {
          const sampled = module.sampleHidden(view, viewer, Rng.fromSeed(`${seed}/${step}`, 'stichprobe'));
          const again = module.playerView(sampled, viewer);
          assert(sameValue(again, view), `Schritt ${step}, Platz ${viewer}: playerView(sampleHidden(Sicht)) weicht ab bei ${firstDifference(view, again)}`);
        }
      }
    } else if (!hidSomething) {
      // Bis sich etwas Verborgenes zeigt, jede Sicht vergleichen: Manches ist nur kurz verdeckt (Würfel unter dem Becher).
      for (const viewer of [...Array(seats).keys(), 'spectator' as const]) {
        if (!sameValue(withoutRandomState(module.playerView(state, viewer)), withoutRandomState(state))) hidSomething = true;
      }
    }
    const actors = module.currentPlayers(state);
    if (actors.length === 0) break;
    const actor = rng.pick(actors);
    const moves = module.legalMoves(state, actor);
    if (moves.length === 0) break;
    state = module.applyMove(state, actor, actor === 'system' ? moves[0] : rng.pick(moves)).state;
  }
  // Allein gespielt (Solitaire) gibt es niemanden, vor dem etwas zu verbergen wäre.
  if (mustHide) {
    assert(hidSomething, 'hiddenInformation ist gesetzt, aber keine Sicht verbirgt etwas – playerView gibt den ganzen Stand weiter');
  }
}

const RANDOM_KEYS = /^(rng|rngs|rngState|seed|dealRng|shuffleSeed)$/i;

/** Kopie ohne Zufallszustände (Schlüssel wie `rng`, `seed`), auch verschachtelt. */
function withoutRandomState(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(withoutRandomState);
  return Object.fromEntries(Object.entries(value).filter(([key]) => !RANDOM_KEYS.test(key)).map(([key, entry]) => [key, withoutRandomState(entry)]));
}

/** Findet einen Zufallszustand in einer Sicht: ein Feld wie `rng` mit Inhalt (genullte Zustände sind erlaubt). */
function findRandomState(value: unknown, path = 'Sicht'): string | null {
  if (value === null || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length && i < 200; i++) {
      const found = findRandomState(value[i], `${path}[${i}]`);
      if (found) return found;
    }
    return null;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (RANDOM_KEYS.test(key) && entry !== null && entry !== undefined && entry !== '') {
      if (!allZero(entry)) return `${path}.${key}`;
    }
    const found = findRandomState(entry, `${path}.${key}`);
    if (found) return found;
  }
  return null;
}

/** Genullter Zufallszustand: nur Nullen, auch verschachtelt (z. B. `{ deal: [0, 0, 0, 0], shop: [0, 0, 0, 0] }`). */
function allZero(value: unknown): boolean {
  if (value === 0) return true;
  if (Array.isArray(value)) return value.every(allZero);
  if (value !== null && typeof value === 'object') return Object.values(value).every(allZero);
  return false;
}

/** Pfad der ersten Abweichung zweier JSON-Werte, für lesbare Fehlermeldungen. */
function firstDifference(a: unknown, b: unknown, path = 'Sicht'): string {
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = (a as Record<string, unknown>)[key];
      const y = (b as Record<string, unknown>)[key];
      if (!sameValue(x, y)) return firstDifference(x, y, `${path}.${key}`);
    }
  }
  return `${path}: ${canonicalJson(a).slice(0, 60)} ≠ ${canonicalJson(b).slice(0, 60)}`;
}

/** Voreinstellung plus jede andere Auswahl jeder Option einzeln. */
function allOptionSets(module: AnyGameModule): Options[] {
  const defaults = resolveOptions(module);
  const sets: Options[] = [defaults];
  for (const spec of module.options) {
    for (const choice of spec.choices) {
      if (choice.value !== spec.default) sets.push({ ...defaults, [spec.id]: choice.value });
    }
  }
  return sets;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function assertJson(value: unknown, what: string): void {
  const problem = jsonProblem(value, what);
  assert(problem === null, `${problem} – Spielstände und Sichten müssen reines JSON sein`);
}

/** Findet Werte, die JSON nicht verlustfrei speichert (undefined, Funktionen, Map, Set, Klassen, NaN …). */
function jsonProblem(value: unknown, path: string): string | null {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? null : `${path} ist ${value}`;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const problem = jsonProblem(value[i], `${path}[${i}]`);
      if (problem) return problem;
    }
    return null;
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return `${path} ist kein einfaches Objekt`;
    for (const [key, entry] of Object.entries(value)) {
      const problem = jsonProblem(entry, `${path}.${key}`);
      if (problem) return problem;
    }
    return null;
  }
  return `${path} ist ${typeof value}`;
}

/** Friert ein Objekt tief ein: Jeder Versuch, es zu verändern, wirft dann einen Fehler. */
function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

function firstSeat(actors: Actor[]): SeatId | null {
  for (const actor of actors) if (actor !== 'system') return actor;
  return null;
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

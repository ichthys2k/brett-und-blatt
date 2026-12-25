import { sameValue } from './canonical';
import { mathToPlain } from './anki/math';
import type { Actor, AnyGameModule, Options, OptionSpec, Result, SeatId, TimePresets } from './types';

/** Die Voreinstellungen aller Optionen, ergänzt um die übergebenen Werte. */
export function resolveOptions(module: AnyGameModule, options: Options = {}): Options {
  const resolved: Options = {};
  for (const spec of module.options) {
    const value = options[spec.id];
    resolved[spec.id] = value !== undefined && (spec.choices.some((c) => c.value === value) || matchesPattern(spec, value)) ? value : spec.default;
  }
  return resolved;
}

/** Optionen einer Partie, die schon Züge hat: Was ihr fehlt, kommt aus `savedOptions` statt aus dem Standard. */
export function optionsForLog(module: AnyGameModule, options: Options, moves: number): Options {
  return resolveOptions(module, moves > 0 ? { ...module.savedOptions, ...options } : options);
}

/** Die Optionen, wie sie online an die Clients gehen: geheime Optionen (`OptionSpec.redact`) nur in ihrer verkürzten Form. */
export function publicOptions(module: AnyGameModule | undefined, options: Options): Options {
  if (!module || !module.options.some((spec) => spec.redact)) return options;
  const out: Options = { ...options };
  for (const spec of module.options) {
    const value = out[spec.id];
    if (spec.redact && typeof value === 'string' && value !== '' && value !== spec.default) out[spec.id] = spec.redact(value);
  }
  return out;
}

/** Die Zeitvorgaben eines Spiels für diese Optionen (manche Spiele brauchen auf großen Brettern mehr Zeit). */
export function timePresetsOf(module: AnyGameModule, options: Options = {}): TimePresets {
  return module.timePresetsFor?.(resolveOptions(module, options)) ?? module.timePresets;
}

function matchesPattern(spec: OptionSpec, value: string): boolean {
  return spec.pattern !== undefined && typeof value === 'string' && value.length <= (spec.maxLength ?? 256) && new RegExp(`^(?:${spec.pattern})$`).test(value) && (spec.validate?.(value) ?? true);
}

export function seatActors(actors: Actor[]): SeatId[] {
  return actors.filter((a): a is SeatId => a !== 'system');
}

/**
 * Zugtypen, die ein Platz auch außer der Reihe ins Spiel rufen darf: „Mau!“/„Eins!“ (callMau/callUno),
 * „Gesagt!“ in „Verboten!“ (buzz) und die Glocke in der Obstglocke (ring). Ob der Zug gerade
 * passt, prüft das Spiel mit `isLegal`. Dazu die Antworten der Quiz-Hülle (`quizAnswer`, `quizTyped`, #2216): Man darf vorarbeiten,
 * während andere ziehen. `ghost`: Tipp der Ausgeschiedenen bei „Wölfe im Schafspelz“ (#2346).
 */
export const SELF_CALL_MOVE_TYPES: readonly string[] = ['callMau', 'callUno', 'buzz', 'ring', 'quizAnswer', 'quizTyped', 'ghost'];

/** Ist das ein Zug, der außer der Reihe gerufen werden darf (`SELF_CALL_MOVE_TYPES`)? */
export function isSelfCallMove(move: unknown): boolean {
  const { type, move: inner } = (move ?? {}) as { type?: unknown; move?: { type?: unknown } | null };
  // Die Quiz-Hülle packt Züge in `{ type: 'play', move }`: Ein Zuruf bleibt auch dort ein Zuruf.
  if (type === 'play' && inner && typeof inner === 'object') return typeof inner.type === 'string' && SELF_CALL_MOVE_TYPES.includes(inner.type);
  return typeof type === 'string' && SELF_CALL_MOVE_TYPES.includes(type);
}

/**
 * Züge, die nur ein Bot schicken darf: `quizBot` (Quiz-Hülle, Turmbau, Enten-Rallye), `learnBot` (Drachenspiel) und `chargeBot`
 * (Auflade-Baustein) lassen die Regeln würfeln, ob der Bot die Antwort weiß; `botClaim` (Wer hat …?) meldet einen Bot für alle Karten
 * seines Platzes; `botWait` ist sein Wartezug. Von Menschen nimmt `submit` sie nicht an (SPL-2-2, PKG-1).
 * `quizTimeout` und `quizSkip` (Quiz-Hülle, #2216) kommen nur von der Spielleitung bei Zeitablauf, sonst ließe sich die Frage überspringen.
 * Ein neuer Zug dieser Art gehört hierher (`test/session.test.ts` prüft die Zugtypen der Spiele mit „Bot“ im Namen gegen die Liste).
 */
export const BOT_ONLY_MOVE_TYPES: readonly string[] = ['quizBot', 'quizTimeout', 'quizSkip', 'botWait', 'learnBot', 'chargeBot', 'botClaim'];

/** Ist das ein Zug, den nur ein Bot schicken darf (`BOT_ONLY_MOVE_TYPES`)? */
export function isBotOnlyMove(move: unknown): boolean {
  const { type, move: inner } = (move ?? {}) as { type?: unknown; move?: unknown };
  const botOnly = (t: unknown): boolean => typeof t === 'string' && BOT_ONLY_MOVE_TYPES.includes(t);
  // Die Quiz-Hülle packt Züge in `{ type: 'play', move }`: Ein Bot-Zug des Grundspiels bleibt auch verpackt einer.
  if (type === 'play' && inner !== null && typeof inner === 'object') return botOnly((inner as { type?: unknown }).type);
  return botOnly(type);
}

/**
 * Ist der Zug erlaubt? Ein Zug vom Netz ist beliebiges JSON (null, fehlende Felder); wirft `isLegal` oder `legalMoves`
 * dabei, gilt der Zug als nicht erlaubt, statt den Aufrufer (z. B. den Raum) zu sprengen (SPL-1-6, SPL-2-4).
 */
export function isLegalMove<S, M>(module: { legalMoves(s: S, a: Actor): M[]; isLegal?(s: S, a: Actor, m: M): boolean }, state: S, actor: Actor, move: M): boolean {
  try {
    if (module.isLegal) return Boolean(module.isLegal(state, actor, move));
    return module.legalMoves(state, actor).some((m) => sameValue(m, move));
  } catch {
    return false;
  }
}

/**
 * Führt anstehende Systemzüge aus (z. B. Würfeln). Die Spielleitung nimmt
 * jeweils den ersten erlaubten Systemzug – Zufall steckt im Spielstand.
 */
export function settleSystemMoves<S, M>(
  module: { currentPlayers(s: S): Actor[]; legalMoves(s: S, a: Actor): M[]; applyMove(s: S, a: Actor, m: M): { state: S }; result(s: S): Result | null },
  state: S,
  onMove?: (move: M, next: S) => void,
): S {
  let current = state;
  for (let guard = 0; guard < 10_000; guard++) {
    if (module.result(current) || !module.currentPlayers(current).includes('system')) return current;
    const move = module.legalMoves(current, 'system')[0];
    if (move === undefined) throw new Error('Die Spielleitung ist am Zug, hat aber keinen Systemzug.');
    current = module.applyMove(current, 'system', move).state;
    onMove?.(move, current);
  }
  throw new Error('Zu viele Systemzüge hintereinander.');
}

/** Rechnet einen Spielstand aus Startwert und Zugliste neu aus. */
export function replay<S, M>(
  module: AnyGameModule,
  seats: number,
  options: Options,
  seed: string,
  entries: { actor: Actor; move: M }[],
): S {
  let state = module.setup(seats, optionsForLog(module, options, entries.length), seed) as S;
  for (const entry of entries) {
    state = module.applyMove(state, entry.actor, entry.move).state as S;
  }
  return state;
}

/**
 * Zugtexte (#335) zu einer Liste erlaubter Züge – null, wenn das Spiel keine beschreibt.
 * Die Texte entstehen nur aus der Sicht des ziehenden Platzes. Formeln aus Lernstoff (`\(\frac{3}{4}\)`) werden lesbar (`3/4`, #1181).
 */
export function describeMoves<V, M>(module: { describeMove?(view: V, move: M): string }, view: V, moves: readonly M[]): string[] | null {
  if (!module.describeMove) return null;
  return moves.map((move) => mathToPlain(module.describeMove!(view, move)));
}

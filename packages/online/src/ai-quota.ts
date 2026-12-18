/*
 * Kontingente und Monatsbudget für den Plattform-Schlüssel der KI-Erstellung (#1055, Schüler #1057; Vorhaben #1051).
 * Reine Logik ohne Anbieterbindung; der Spieleserver hält den Stand in einem einzigen Durable Object (`AiBudget`).
 *
 * Entscheidungen Cornelius (30.11.2026): Anthropic mit Claude Haiku, höchstens 5 € im Monat für alle zusammen (seit 3.12.2026: 10 €, #1146), je Lehrkraft
 * 20 Anfragen im Monat, Schüler bekommen von ihrer Lehrkraft 0–3 Anfragen je Woche. Ist das Budget erreicht, geht nur noch
 * der eigene Schlüssel. Kosten werden in Millionstel US-Dollar gezählt (die Preise des Anbieters sind in Dollar).
 */

/** Voreinstellungen; der Server kann sie über Variablen überschreiben (`AI_BUDGET_USD_CENTS`, `AI_TEACHER_MONTHLY`). */
export const AI_DEFAULT_BUDGET_MICROS = 11_000_000; // 11 US-Dollar ≈ 10 €
export const AI_DEFAULT_TEACHER_MONTHLY = 20;
export const AI_STUDENT_WEEKLY_MAX = 3;
/** Plattform-Modell und seine Preise je Token (Millionstel Dollar): 0,10 $ Eingabe und 0,50 $ Ausgabe je Million Token. */
export const AI_PLATFORM_MODEL = 'claude-haiku-5-5';
export const AI_PRICE_MICROS = { input: 0.1, output: 0.5 } as const;
/** Ab so vielen Eingabe-Token gilt beim Plattform-Modell die Langkontext-Stufe (fünffacher Preis, SRV-A-10). */
export const AI_LONG_CONTEXT_TOKENS = 100_000;
export const AI_LONG_CONTEXT_FACTOR = 5;
/** Vorab verbuchte Höchstkosten je Anfrage (16 000 Ausgabe-Token plus Eingabe mit Foto), damit gleichzeitige Anfragen das Budget nicht überziehen (SRV-A-10). */
export const AI_RESERVE_MICROS = 20_000;

export interface AiQuotaState {
  /** Monat in UTC, z. B. `2026-11`; mit einem neuen Monat beginnt alles von vorn. */
  month: string;
  spentMicros: number;
  /** Anfragen im Monat je Lehrkraft (`t:<Schule>:<Mitglied>`). */
  monthly: Record<string, number>;
  /** Woche (Montag, UTC) und Anfragen je Schüler (`s:<Klasse>:<Mitglied>`). */
  week: string;
  weekly: Record<string, number>;
}

export type AiWho = { key: string; limit: number; period: 'month' | 'week' };
export type AiCheck = 'ok' | 'limit' | 'budget';

export const monthKey = (now: number): string => new Date(now).toISOString().slice(0, 7);

/** Montag der Woche (UTC) als `YYYY-MM-DD`. */
export function weekKey(now: number): string {
  const d = new Date(now);
  const day = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10);
}

export const emptyAiQuota = (now: number): AiQuotaState => ({ month: monthKey(now), spentMicros: 0, monthly: {}, week: weekKey(now), weekly: {} });

/** Neuer Monat bzw. neue Woche: Zähler zurücksetzen. Gibt den (ggf. neuen) Stand zurück. */
export function rollAiQuota(state: AiQuotaState | null | undefined, now: number): AiQuotaState {
  let next = state ?? emptyAiQuota(now);
  if (next.month !== monthKey(now)) next = { ...next, month: monthKey(now), spentMicros: 0, monthly: {} };
  if (next.week !== weekKey(now)) next = { ...next, week: weekKey(now), weekly: {} };
  return next;
}

export const usedBy = (state: AiQuotaState, who: Pick<AiWho, 'key' | 'period'>): number => (who.period === 'month' ? state.monthly[who.key] : state.weekly[who.key]) ?? 0;

/** Darf diese Person jetzt eine Anfrage stellen? Erst das Budget, dann die eigene Grenze. */
export function checkAiQuota(state: AiQuotaState, who: AiWho, budgetMicros: number): AiCheck {
  if (state.spentMicros >= budgetMicros) return 'budget';
  if (who.limit <= 0 || usedBy(state, who) >= who.limit) return 'limit';
  return 'ok';
}

/** Kosten einer Antwort aus den Token-Zahlen des Anbieters (aufgerundet). */
export const aiCostMicros = (usage: { input_tokens?: number | null; output_tokens?: number | null; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }): number => {
  const input = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
  const factor = input > AI_LONG_CONTEXT_TOKENS ? AI_LONG_CONTEXT_FACTOR : 1;
  return Math.ceil((input * AI_PRICE_MICROS.input + (usage.output_tokens ?? 0) * AI_PRICE_MICROS.output) * factor);
};

/** Verbucht eine erfolgreiche Anfrage. */
export function recordAiUse(state: AiQuotaState, who: Pick<AiWho, 'key' | 'period'>, costMicros: number): AiQuotaState {
  const count = usedBy(state, who) + 1;
  return {
    ...state,
    spentMicros: state.spentMicros + Math.max(0, Math.round(costMicros)),
    ...(who.period === 'month' ? { monthly: { ...state.monthly, [who.key]: count } } : { weekly: { ...state.weekly, [who.key]: count } }),
  };
}

/** Budget aus der Variable in Cent (ungültig oder fehlend: Voreinstellung). */
export function budgetFromEnv(cents: string | undefined): number {
  const n = Number(cents);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10_000) : AI_DEFAULT_BUDGET_MICROS;
}
/**
 * Freigabeliste für den Testbetrieb (1.12.2026): `AI_ALLOWED_ORGS` nennt Schul- und Klassencodes (die Emoji-Codes), durch Komma
 * getrennt. Gesetzt gilt die Plattform-KI nur für diese Codes; fehlt die Variable oder ist sie leer, gilt sie für alle.
 */
/** Codes sind Emojis (Schulen, Klassen) oder Buchstaben; Leerzeichen, Bindestriche und unsichtbare Emoji-Zeichen zählen nicht. */
export const normalizeAiCode = (code: string): string => code.normalize('NFC').toUpperCase().replace(/[\s\-\uFE0E\uFE0F\u200D]/g, '');
export function allowedOrgsFromEnv(value: string | undefined): Set<string> | null {
  const codes = (value ?? '').split(/[,;]+/).map(normalizeAiCode).filter((c) => c.length > 0);
  return codes.length > 0 ? new Set(codes) : null;
}
export const aiCodeAllowed = (allowed: Set<string> | null, code: string): boolean => allowed === null || allowed.has(normalizeAiCode(code));

export function teacherLimitFromEnv(value: string | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 1000 ? n : AI_DEFAULT_TEACHER_MONTHLY;
}

import { describe, expect, it } from 'vitest';
import { AI_DEFAULT_BUDGET_MICROS, aiCodeAllowed, aiCostMicros, allowedOrgsFromEnv, budgetFromEnv, checkAiQuota, emptyAiQuota, monthKey, recordAiUse, rollAiQuota, teacherLimitFromEnv, weekKey } from '../src/ai-quota';

describe('Kontingente der Plattform-KI (#1055, #1057)', () => {
  const NOW = Date.UTC(2026, 10, 30, 10); // Mo, 30.11.2026
  const teacher = { key: 't:schule:anna', limit: 20, period: 'month' as const };
  const student = { key: 's:klasse:ben', limit: 3, period: 'week' as const };

  it('Monat und Woche in UTC, Woche beginnt am Montag', () => {
    expect(monthKey(NOW)).toBe('2026-11');
    expect(weekKey(NOW)).toBe('2026-11-30');
    expect(weekKey(Date.UTC(2026, 11, 6, 23))).toBe('2026-11-30'); // Sonntag
    expect(weekKey(Date.UTC(2026, 11, 7))).toBe('2026-12-07');
  });

  it('Lehrkraft: 20 im Monat, dann Schluss; neuer Monat beginnt von vorn', () => {
    let s = emptyAiQuota(NOW);
    for (let i = 0; i < 20; i++) {
      expect(checkAiQuota(s, teacher, AI_DEFAULT_BUDGET_MICROS)).toBe('ok');
      s = recordAiUse(s, teacher, 1000);
    }
    expect(checkAiQuota(s, teacher, AI_DEFAULT_BUDGET_MICROS)).toBe('limit');
    expect(s.spentMicros).toBe(20_000);
    s = rollAiQuota(s, Date.UTC(2026, 11, 1));
    expect(checkAiQuota(s, teacher, AI_DEFAULT_BUDGET_MICROS)).toBe('ok');
    expect(s.spentMicros).toBe(0);
  });

  it('Schüler: Wochengrenze, 0 heißt aus', () => {
    let s = emptyAiQuota(NOW);
    for (let i = 0; i < 3; i++) s = recordAiUse(s, student, 10);
    expect(checkAiQuota(s, student, AI_DEFAULT_BUDGET_MICROS)).toBe('limit');
    expect(checkAiQuota(rollAiQuota(s, Date.UTC(2026, 11, 7)), student, AI_DEFAULT_BUDGET_MICROS)).toBe('ok');
    expect(checkAiQuota(emptyAiQuota(NOW), { ...student, limit: 0 }, AI_DEFAULT_BUDGET_MICROS)).toBe('limit');
  });

  it('das Monatsbudget gilt für alle zusammen und geht vor', () => {
    const s = recordAiUse(emptyAiQuota(NOW), { key: 'x', period: 'month' }, AI_DEFAULT_BUDGET_MICROS);
    expect(checkAiQuota(s, teacher, AI_DEFAULT_BUDGET_MICROS)).toBe('budget');
    expect(checkAiQuota(s, student, AI_DEFAULT_BUDGET_MICROS)).toBe('budget');
  });

  it('Kosten nach Haiku-Preisen, Einstellungen aus Variablen', () => {
    // 2000 Eingabe- und 3000 Ausgabe-Token: 0,0002 $ + 0,0015 $ = 1700 Millionstel
    expect(aiCostMicros({ input_tokens: 2000, output_tokens: 3000 })).toBe(1700);
    expect(aiCostMicros({})).toBe(0);
    // Ab 100 000 Eingabe-Token gilt die Langkontext-Stufe (SRV-A-10).
    expect(aiCostMicros({ input_tokens: 100_000, output_tokens: 0 })).toBe(10_000);
    expect(aiCostMicros({ input_tokens: 100_001, output_tokens: 0 })).toBe(50_001);
    expect(budgetFromEnv('550')).toBe(5_500_000);
    expect(budgetFromEnv(undefined)).toBe(AI_DEFAULT_BUDGET_MICROS);
    expect(AI_DEFAULT_BUDGET_MICROS).toBe(budgetFromEnv('1100')); // 10 € (#1146)
    expect(budgetFromEnv('kaputt')).toBe(AI_DEFAULT_BUDGET_MICROS);
    expect(teacherLimitFromEnv('50')).toBe(50);
    expect(teacherLimitFromEnv('-1')).toBe(20);
  });

  it('Freigabeliste: gesetzt nur diese Codes, leer oder fehlend alle', () => {
    expect(allowedOrgsFromEnv(undefined)).toBeNull();
    expect(allowedOrgsFromEnv('  ')).toBeNull();
    const allowed = allowedOrgsFromEnv('abcd-ef, KLASSE7 ;x y, 🦊🍀☀\uFE0F🎲🐢🌙');
    expect(aiCodeAllowed(allowed, 'ABCDEF')).toBe(true);
    expect(aiCodeAllowed(allowed, 'ab cd ef')).toBe(true);
    expect(aiCodeAllowed(allowed, 'klasse7')).toBe(true);
    expect(aiCodeAllowed(allowed, 'XY')).toBe(true);
    expect(aiCodeAllowed(allowed, '🦊🍀☀🎲🐢🌙')).toBe(true);
    expect(aiCodeAllowed(allowed, '🦊 🍀 ☀️ 🎲 🐢 🌙')).toBe(true);
    expect(aiCodeAllowed(allowed, '🦊🍀☀🎲🐢🐸')).toBe(false);
    expect(aiCodeAllowed(allowed, 'ANDERE')).toBe(false);
    expect(aiCodeAllowed(null, 'ANDERE')).toBe(true);
  });
});

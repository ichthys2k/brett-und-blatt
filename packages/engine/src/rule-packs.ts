/*
 * Regelpakete (#2358): Schnellwahl über die vorhandenen Spieloptionen, ohne neue Regeln. Ein Paket setzt alle Optionen aus
 * `rules` (was es nicht nennt, auf den Standard); Plaketten zeigen, wo eine Partie vom Standard abweicht.
 */
import { resolveOptions } from './module-helpers';
import type { AnyGameModule, Options, OptionSpec } from './types';

export interface RulePack {
  id: 'turnier' | 'kuechentisch' | 'einsteiger';
  label: string;
  options: Options;
}

export interface RulePacks {
  /** Die Optionen, die ein Paket umstellt. */
  rules: string[];
  /** Weitere Optionen mit Plakette, die kein Paket anfasst (z. B. die Spielvariante). */
  badgesAlso?: string[];
  packs: RulePack[];
}

const specsOf = (module: AnyGameModule, ids: readonly string[]): OptionSpec[] => ids.flatMap((id) => module.options.filter((o) => o.id === id));

/** Was beim Wählen eines Pakets zu setzen ist: nur die Werte, die sich gegenüber `options` ändern. */
export function rulePackChanges(module: AnyGameModule, options: Options, pack: RulePack | null): Options {
  const current = resolveOptions(module, options);
  return Object.fromEntries(
    specsOf(module, module.rulePacks?.rules ?? []).flatMap((spec) => {
      const value = pack?.options[spec.id] ?? spec.default;
      return current[spec.id] === value ? [] : [[spec.id, value]];
    }),
  );
}

/** Welches Paket gerade gilt: das erste passende, sonst `standard` (alles Standard) oder `eigene`. */
export function activeRulePack(module: AnyGameModule, options: Options): RulePack['id'] | 'standard' | 'eigene' {
  const pack = module.rulePacks?.packs.find((p) => Object.keys(rulePackChanges(module, options, p)).length === 0);
  if (pack) return pack.id;
  return Object.keys(rulePackChanges(module, options, null)).length === 0 ? 'standard' : 'eigene';
}

/** Plaketten der vom Standard abweichenden Regeln, z. B. „7er stapeln: Aus“. */
export function ruleBadges(module: AnyGameModule, options: Options): string[] {
  if (!module.rulePacks) return [];
  const current = resolveOptions(module, options);
  return specsOf(module, [...(module.rulePacks.badgesAlso ?? []), ...module.rulePacks.rules]).flatMap((spec) => {
    const value = current[spec.id];
    const visible = !spec.when || Object.entries(spec.when).every(([id, values]) => values.includes(current[id] ?? ''));
    if (!visible || value === undefined || value === spec.default) return [];
    const choice = spec.choices.find((c) => c.value === value)?.label ?? value;
    return [`${spec.label}: ${choice.replace(/\s*\(.*\)$/, '')}`];
  });
}

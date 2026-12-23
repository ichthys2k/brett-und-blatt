import { activeRulePack, rulePackChanges, SERIES_ROUND_CHOICES, type AnyGameModule, type Options } from '@brett-und-blatt/engine';
import { KnsChoiceRow } from '@brett-und-blatt/ui';
import { t } from '../i18n';

/* Zeilen für Aufbau und Lobby (#2358): Rundenzahl und Regelpaket. */

export function RoundsRow({ value, onChange }: { value: number; onChange: (rounds: number) => void }) {
  return (
    <KnsChoiceRow
      label={t('series.rounds')}
      value={String(value)}
      onChange={(next) => onChange(Number(next))}
      choices={SERIES_ROUND_CHOICES.map((n) => ({ value: String(n), label: n === 1 ? t('series.one') : t('series.n', { n }) }))}
    />
  );
}

/** Schnellwahl über die vorhandenen Regeln; `onApply` bekommt nur die Optionen, die sich ändern. */
export function RulePackRow({ module, options, onApply }: { module: AnyGameModule; options: Options; onApply: (changes: Options) => void }) {
  const packs = module.rulePacks?.packs;
  if (!packs) return null;
  const active = activeRulePack(module, options);
  // „Standard“ nur, wenn kein Paket selbst der Standard ist; „Eigene Auswahl“ nur, solange nichts passt.
  const hasDefaultPack = packs.some((pack) => Object.keys(pack.options).length === 0);
  const choices = [
    ...(hasDefaultPack ? [] : [{ value: 'standard', label: t('rulePack.standard') }]),
    ...packs.map((pack) => ({ value: pack.id as string, label: pack.label })),
    ...(active === 'eigene' ? [{ value: 'eigene', label: t('rulePack.eigene') }] : []),
  ];
  return (
    <KnsChoiceRow
      label={t('rulePack.label')}
      hint={t('rulePack.hint')}
      value={active}
      onChange={(next) => {
        if (next !== 'eigene') onApply(rulePackChanges(module, options, packs.find((pack) => pack.id === next) ?? null));
      }}
      choices={choices}
    />
  );
}

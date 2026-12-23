import type { OptionSpec } from '@brett-und-blatt/engine';

/**
 * Die auf der Spielseite gewählten Optionen für den neuen Raum: alles, was vom Standard abweicht und der Server annimmt
 * (eine Auswahl oder ein verborgener Inhalt wie eine eigene Tafel). Freigabe-Optionen setzt nur der Server.
 */
export function roomOptions(specs: readonly OptionSpec[], options: Record<string, string>, serverOnly: Record<string, unknown> = {}): Record<string, string> {
  return Object.fromEntries(
    specs.flatMap((spec) => {
      const value = options[spec.id];
      const fits = value !== undefined && (spec.hidden ? value !== '' : spec.choices.some((choice) => choice.value === value));
      return fits && value !== spec.default && serverOnly[spec.id] === undefined ? [[spec.id, String(value)]] : [];
    }),
  );
}

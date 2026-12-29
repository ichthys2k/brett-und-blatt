/**
 * Startzähler 3-2-1 für Tempospiele (#2313): Er steht in den Regeln, damit auch online niemand früher loslegt. Solange
 * gezählt wird, ist nur die Spielleitung am Zug (Systemzug `count` im Sekundentakt); Bots werden erst danach gefragt.
 *
 * Der Takt bleibt fest (`GameModule.systemKeepsPace: countingIn`): Auf langsamen Geräten kommt jede Zahl etwas spät, ohne
 * festen Takt summierte sich das und aus drei Sekunden wurden zehn.
 *
 * Der Stand steht als `countdown` im Spielstand: fehlt das Feld, zählt die Partie nicht (ältere Spielstände); 0 heißt
 * fertig gezählt, eine neue Runde stellt ihn wieder auf `START_COUNT`.
 */
import type { OptionSpec, Options } from './types';

export const START_COUNT = 3;
export const START_TICK_MS = 1_000;

/**
 * Verborgene Option: Neue Partien zählen an. Spiele nennen dazu `savedOptions: { countdown: 'off' }`, damit die Zuglisten
 * gespeicherter Partien aufgehen.
 */
export const startCountdownOption: OptionSpec = {
  id: 'countdown',
  label: 'Startzähler',
  choices: [
    { value: 'on', label: '3 – 2 – 1' },
    { value: 'off', label: 'Aus' },
  ],
  default: 'on',
  hidden: true,
};

/** Das Feld für `setup`. */
export function startCountdown(options: Options): { countdown?: number } {
  return options.countdown === 'on' ? { countdown: START_COUNT } : {};
}

/** Wird gerade angezählt? */
export function countingIn(state: { countdown?: number }): boolean {
  return (state.countdown ?? 0) > 0;
}

/**
 * Spielregeln, Regelpaket und Rundenzahl (#2358) in der Lobby, für das Fenster über dem Tisch und die Leiste.
 * Reine Rechnung ohne three.js, Test `tests/xr-rundenende.test.ts`.
 *
 * Nicht angeboten: verborgene Optionen, solche mit eigener Oberfläche (`customUi`, z. B. Lernstoff) und
 * solche, die man tippen müsste (`words`, Freitext) – dafür ist die Web-App da.
 */
import { SERIES_ROUND_CHOICES, activeRulePack, ruleBadges, rulePackChanges, type AnyGameModule, type Options, type OptionSpec } from '@brett-und-blatt/engine';
import type { ClientMessage, RoomMessage } from '@brett-und-blatt/online';
import type { PanelBlock, PanelBtn } from './panel-extra';

type Send = (message: ClientMessage) => void;

export const OPTION_PAGE = 4;

const valueOf = (spec: OptionSpec, options: Options): string => options[spec.id] ?? spec.default;

const visible = (spec: OptionSpec, module: AnyGameModule, options: Options): boolean =>
  !spec.when || Object.entries(spec.when).every(([id, values]) => values.includes(options[id] ?? module.options.find((o) => o.id === id)?.default ?? ''));

const offered = (spec: OptionSpec): boolean => !spec.hidden && !spec.customUi && !spec.words && spec.choices.length > 0;

/** Die Optionen, die man in der Brille sehen und umschalten kann. */
export function vrOptions(module: AnyGameModule, options: Options): OptionSpec[] {
  return module.options.filter((spec) => offered(spec) && visible(spec, module, options));
}

/** Gibt es Einstellungen, für die man die Web-App braucht? */
export function hasWebOnlyOptions(module: AnyGameModule): boolean {
  return module.options.some((spec) => !spec.hidden && (spec.customUi || Boolean(spec.words)));
}

/** Ohne die Erläuterung in Klammern, damit die Zeile auf den Knopf passt. */
const choiceLabel = (spec: OptionSpec, value: string): string => (spec.choices.find((c) => c.value === value)?.label ?? value).replace(/\s*\(.*\)$/, '');

function nextValue(spec: OptionSpec, value: string): string {
  const at = spec.choices.findIndex((c) => c.value === value);
  return spec.choices[(at + 1) % spec.choices.length]!.value;
}

export const roundsText = (rounds: number): string => (rounds > 1 ? `${rounds} Runden` : 'Eine Partie');

/** Lohnt sich die Seite „Optionen“ überhaupt? */
export function hasSettings(module: AnyGameModule, options: Options, match: boolean): boolean {
  return vrOptions(module, options).length > 0 || Boolean(module.info.series && !match);
}

/** Kurze Zusammenfassung für alle am Tisch: Rundenzahl und abweichende Regeln. */
export function settingsSummary(module: AnyGameModule | null, room: RoomMessage): string[] {
  const out: string[] = [];
  if ((room.lobby.rounds ?? 1) > 1) out.push(`🔁 Rundenserie: ${roundsText(room.lobby.rounds!)}`);
  const badges = module ? ruleBadges(module, room.lobby.options) : [];
  if (badges.length) out.push(badges.join(' · '));
  return out;
}

/** Seite „Optionen“ der Raumleitung: antippen schaltet auf den nächsten Wert. */
export function optionsBlock(module: AnyGameModule, room: RoomMessage, page: number, setPage: (page: number) => void, send: Send): PanelBlock {
  const options = room.lobby.options;
  const lines = [`⚙ Optionen für ${module.info.name}`];
  const rows: PanelBtn[][] = [];
  if (module.info.series && !room.match) {
    const rounds = room.lobby.rounds ?? 1;
    const next = SERIES_ROUND_CHOICES[(SERIES_ROUND_CHOICES.indexOf(rounds as 1 | 3 | 5) + 1) % SERIES_ROUND_CHOICES.length]!;
    rows.push([{ label: `🔁 Runden: ${roundsText(rounds)}`, press: () => send({ type: 'setRounds', rounds: next }), active: rounds > 1 }]);
  }
  const specs = vrOptions(module, options);
  const packs = module.rulePacks?.packs;
  if (packs) {
    const active = activeRulePack(module, options);
    const at = packs.findIndex((p) => p.id === active);
    // Reihum durch die Pakete; hinter dem letzten steht wieder der Standard.
    const next = at < 0 ? packs[0]! : (packs[at + 1] ?? (packs.some((p) => Object.keys(p.options).length === 0) ? packs[0]! : null));
    const name = at >= 0 ? packs[at]!.label : active === 'standard' ? 'Standard' : 'Eigene Auswahl';
    rows.push([
      {
        label: `📦 Paket: ${name}`,
        press: () => {
          for (const [id, value] of Object.entries(rulePackChanges(module, options, next))) send({ type: 'setOption', id, value });
        },
        active: at >= 0,
      },
    ]);
  }
  const pages = Math.max(1, Math.ceil(specs.length / OPTION_PAGE));
  const current = Math.min(Math.max(0, page), pages - 1);
  for (const spec of specs.slice(current * OPTION_PAGE, (current + 1) * OPTION_PAGE)) {
    const value = valueOf(spec, options);
    // Eigene und getippte Antworten gehen nur an privaten Tischen (der Server lehnt sie sonst ab).
    const locked = Boolean(spec.privateOnly && room.noOwnTexts && value === spec.default);
    rows.push([
      {
        label: locked ? `${spec.label}: nur an privaten Tischen` : `${spec.label}: ${choiceLabel(spec, value)}`,
        press: () => send({ type: 'setOption', id: spec.id, value: spec.privateOnly && room.noOwnTexts ? spec.default : nextValue(spec, value) }),
        active: value !== spec.default,
        disabled: locked,
      },
    ]);
  }
  if (pages > 1) {
    rows.push([
      { label: '▲ davor', press: () => setPage((current - 1 + pages) % pages) },
      { label: `Seite ${current + 1}/${pages}`, press: () => {}, disabled: true },
      { label: 'danach ▼', press: () => setPage((current + 1) % pages) },
    ]);
  }
  if (hasWebOnlyOptions(module)) lines.push('Lernstoff und eigene Texte: nur in der Web-App.');
  if (specs.length) lines.push('Antippen schaltet weiter.');
  return { lines, rows };
}

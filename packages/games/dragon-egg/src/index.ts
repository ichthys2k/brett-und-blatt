import { describeRunMove, describeTowerMove, isTower, type RunMove, type RunView, type TowerMove, type TowerView } from '@brett-und-blatt/abenteuer';
import { isChargeMove, learnOptionSpec, RECHARGE_MIN_ITEMS, type GameModule } from '@brett-und-blatt/engine';
import { dragonEggBot } from './bots';
import { meta } from './meta';
import {
  applyMove, currentPlayers, isLegal, legalMoves, MAX_SAVE_LENGTH, playerView, result, resumedRun, sampleHidden, setup, timeoutMove, WEEK_PATTERN,
  type DragonEggMove, type DragonEggRunView, type DragonEggState, type DragonEggView,
} from './rules';

export type { DragonEggMove, DragonEggState, DragonEggView } from './rules';

export const gameModule: GameModule<DragonEggState, DragonEggMove, DragonEggView> = {
  info: meta,
  options: [
    {
      id: 'path',
      label: 'Abenteuer',
      description: 'Im Turm der Eule ist jede Karte eine Rechnung, die du selbst ausrechnest (Klasse 1 bis 13, jede Person wählt ihre; ab Klasse 7 Gleichungen, ab Klasse 11 Analysis und Vektoren). Er wird nicht gespeichert.',
      choices: [
        { value: '', label: 'Weg zum Drachenei' },
        { value: 'tower', label: 'Turm der Eule (Mathe)' },
      ],
      default: '',
    },
    {
      id: 'resume',
      label: 'Gespeicherter Lauf',
      choices: [
        { value: '', label: 'Fortsetzen, falls möglich' },
        { value: 'new', label: 'Neuer Lauf' },
      ],
      default: '',
      // Die Oberfläche setzt den gespeicherten Lauf ein; er gilt nur für diesen Start, nicht für Neustart und Revanche.
      hidden: true,
      once: true,
      pattern: '\\{[\\s\\S]*\\}',
      maxLength: MAX_SAVE_LENGTH,
      validate: (value) => resumedRun(value) !== null,
    },
    {
      id: 'tatendrang',
      label: 'Tatendrang',
      description: 'Mit Aufgaben beginnt jede Runde mit einem Tatendrang weniger. Bis zu zwei Aufgaben laden nach: leicht +1, knifflig oder gezeichnet +2. Gilt für neue Läufe. Wähle dazu ein Thema bei „Eigener Lernstoff“, sonst bleibt alles wie immer.',
      choices: [
        { value: '', label: 'Wie immer' },
        { value: 'aufgaben', label: 'Durch Aufgaben laden' },
      ],
      default: '',
      when: { path: [''] },
    },
    { ...learnOptionSpec(['choice'], RECHARGE_MIN_ITEMS), id: 'stoff', when: { path: [''], tatendrang: ['aufgaben'] } },
    {
      id: 'week',
      label: 'Weg',
      choices: [
        { value: '', label: 'Eigener Weg' },
        { value: 'now', label: 'Wochenweg' },
      ],
      default: '',
      // Nur auf diesem Gerät: Die Oberfläche ersetzt `now` beim Start durch die laufende Kalenderwoche.
      hidden: true,
      pattern: WEEK_PATTERN,
    },
  ],
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 90_000 },
    fast: { kind: 'perMove', moveMs: 45_000 },
  },
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  playerView,
  result,
  describeMove: (view, move) => {
    if (isTower(view)) return describeTowerMove(view as TowerView, view.seat, move as TowerMove);
    if (!isChargeMove(move)) return describeRunMove(view as RunView, view.seat, move as RunMove);
    const open = (view as DragonEggRunView).charge?.seats[(view as DragonEggRunView).seat]?.current;
    if (move.type === 'charge') return { leicht: 'Leichte Aufgabe (+1 Tatendrang)', knifflig: 'Knifflige Aufgabe (+2 Tatendrang)', zeichnen: 'Zeichenaufgabe (+2 Tatendrang)' }[move.level];
    if (move.type === 'chargeAnswer') return `Antwort ${move.option + 1}: ${open?.options[move.option] ?? ''}`;
    return move.type === 'chargeTyped' ? 'Antwort abgeben' : 'Aufgabe lösen';
  },
  sampleHidden,
  timeoutMove,
  bots: [dragonEggBot],
};

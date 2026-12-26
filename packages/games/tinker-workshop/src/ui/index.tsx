import type { GameUi } from '@brett-und-blatt/ui';
import type { TinkerMove, TinkerState } from '../rules';
import { lessonSets } from '../lessons';
import { Board } from './Board';
import { SetupLock } from './SetupLock';
import './styles.css';

export const gameUi: GameUi<TinkerState, TinkerMove> = {
  Board,
  SetupExtra: SetupLock,
  lessons: lessonSets,
  SeatSymbol: ({ className = '' }) => <span className={className} aria-hidden="true">⚙️</span>,
  seatLabel: () => 'Werkmeister',
  keys: [
    { keys: 'Esc', label: 'Angefangene Bahn verwerfen' },
    { keys: 'Entf', label: 'Feld abreißen' },
    { keys: 'Strg + Z', label: 'Zurück' },
  ],
};

/** Zugverlauf einer lokalen Partie (#2338): aus Seed und Zugliste nachgerechnet, also auch nach dem Neuladen da. */
import { type Actor, type AnyGameModule, type GameInfo, mathToPlain, optionsForLog, REPLAY_MAX_STEPS, type ReplayData, type SeatId } from '@brett-und-blatt/engine';

export interface HistoryEntry {
  /** Stand nach diesem Zug (für das Nachspielen; Systemzüge zählen mit, stehen aber nicht in der Liste). */
  step: number;
  seat: SeatId;
  /** Zugtext oder null, wenn der Zug nicht für diese Sicht bestimmt ist oder keinen Text hat. */
  text: string | null;
}

type Info = Pick<GameInfo, 'hiddenInformation' | 'privateViews'>;

/** Alle sehen alles: Dann darf jeder Zug im Verlauf stehen und jede frühere Stellung angesehen werden. */
export function isOpenGame(info: Info): boolean {
  return !info.hiddenInformation && !info.privateViews;
}

/** Hat das Spiel Zugtexte und – bei Verdecktem – gesagt, welche Züge öffentlich sind? */
export function hasHistory(module: AnyGameModule, info: Info): boolean {
  return Boolean(module.describeMove) && (isOpenGame(info) || Boolean(module.publicMove));
}

/**
 * Die Züge der Partie als Text, jeweils aus der Sicht zur Zeit des Zugs. Bei Spielen mit Verdecktem steht ein fremder Zug
 * nur da, wenn er für alle sichtbar war (`publicMove`); die eigenen Züge sieht nur `viewer` selbst.
 */
export function moveHistory(module: AnyGameModule, info: Info, data: ReplayData, viewer: SeatId | 'spectator'): HistoryEntry[] {
  if (!hasHistory(module, info) || data.log.length > REPLAY_MAX_STEPS) return [];
  const open = isOpenGame(info);
  const entries: HistoryEntry[] = [];
  let state = module.setup(data.seats, optionsForLog(module, data.options, data.log.length), data.seed) as unknown;
  data.log.forEach(({ actor, move }, index) => {
    if (actor !== 'system') entries.push({ step: index + 1, seat: actor, text: text(module, state, actor, move, open, viewer) });
    state = module.applyMove(state, actor, move).state;
  });
  return entries;
}

function text(module: AnyGameModule, state: unknown, actor: Exclude<Actor, 'system'>, move: unknown, open: boolean, viewer: SeatId | 'spectator'): string | null {
  const own = actor === viewer;
  if (!open && !own && !module.publicMove?.(move)) return null;
  try {
    const described = module.describeMove!(module.playerView(state, actor), move) as string | undefined;
    if (!described) return null;
    // Die Nummer gleicher Karten („(2)“) verriete anderen, dass noch eine davon auf der Hand liegt.
    return mathToPlain(open || own ? described : described.replace(/ \(\d\.?\)/g, ''));
  } catch {
    return null;
  }
}

/**
 * Tischbeschreibung (Tisch-Baukasten S3e, #966): die Kette als Schlange (Spinner-Äste und Mexican-Train-Reihen
 * darunter), die eigenen Steine als Bank vor dem Platz, der Vorrat als Zahl. Legen = Stein auf die Kette setzen;
 * kann er an mehrere Enden, folgt die Wahl als Knopf mit dem Zugtext („[3|5] links anlegen“). Ziehen und Passen:
 * Knöpfe.
 */
import { routeActions, type Route, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { learnText, stonesOf, type ChainStone, type DominoMove, type DominoState } from './rules';

const SIZE = 0.06;
const PER_ROW = 8;

export function table(view: DominoState, moves: readonly DominoMove[], seat: number | null): TableSpec {
  const points: [number, number][] = [];
  const objects: TableObject[] = [];
  const stone = (id: string, c: ChainStone, at: [number, number]) => {
    points.push(at);
    const mark = view.lastPlayed?.stone === c.stone ? { mark: 'last' as const } : {};
    objects.push(
      view.learn
        ? { kind: 'tile', id, spot: { zone: 'kette', at: points.length - 1 }, label: `${learnText(view.learn, c.left)} | ${learnText(view.learn, c.right)}`, background: '#fbf5e6', ...mark }
        : { kind: 'tile', id, spot: { zone: 'kette', at: points.length - 1 }, shape: 'domino', halves: [c.left, c.right], ...(c.left === c.right ? { across: true } : {}), label: `${c.left}|${c.right}`, background: '#fbf5e6', ...mark },
    );
  };
  // Hauptkette: Schlange in Reihen, abwechselnd von links und von rechts.
  const chainAt = (k: number): [number, number] => {
    const row = Math.floor(k / PER_ROW);
    const col = k % PER_ROW;
    return [((row % 2 === 0 ? col : PER_ROW - 1 - col) - (PER_ROW - 1) / 2) * SIZE * 1.05, (row - 1) * SIZE * 0.62 - 0.05];
  };
  view.chain.forEach((c, k) => stone(`kette-${c.stone}`, c, chainAt(k)));
  // Spinner-Äste: senkrecht über und unter dem Spinner.
  const spinner = view.spinnerIndex !== null ? chainAt(view.spinnerIndex) : null;
  if (spinner) {
    view.upBranch.forEach((c, k) => stone(`kette-${c.stone}`, c, [spinner[0], spinner[1] - (k + 1) * SIZE * 0.55]));
    view.downBranch.forEach((c, k) => stone(`kette-${c.stone}`, c, [spinner[0], spinner[1] + (k + 1) * SIZE * 0.55]));
  }
  // Mexican Train: gemeinsamer Zug und persönliche Züge als gerade Reihen darunter.
  const trains: ChainStone[][] = [...(view.mexicanTrain ? [view.mexicanTrain] : []), ...(view.playerTrains ?? [])];
  trains.forEach((train, row) => train.forEach((c, k) => stone(`zug-${c.stone}`, c, [(k - 3) * SIZE * 1.05, 0.1 + row * SIZE * 0.6])));
  // Ablegeplatz: ein Punkt in der Mitte der Kette.
  points.push([0, -0.05]);
  const dropAt = points.length - 1;
  const zones: Zone[] = [{ kind: 'points', id: 'kette', points, lines: [], plate: [0, 0], cell: SIZE }];
  const hand = seat === null ? [] : (view.hands[seat] ?? []).flatMap((s) => (s === null ? [] : [s]));
  if (seat !== null) {
    zones.push({ kind: 'bench', id: 'bank', owner: seat, count: hand.length });
    const stones = stonesOf(view);
    hand.forEach((s, i) => {
      const [a, b] = stones[s]!;
      objects.push(
        view.learn
          ? { kind: 'tile', id: `hand-${s}`, spot: { zone: 'bank', at: i }, label: `${learnText(view.learn, a)} | ${learnText(view.learn, b)}`, background: '#fbf5e6' }
          : { kind: 'tile', id: `hand-${s}`, spot: { zone: 'bank', at: i }, shape: 'domino', halves: [a, b], label: `${a}|${b}`, background: '#fbf5e6' },
      );
    });
  }
  const routes: Route[] = [];
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null)
    moves.forEach((m, i) => {
      const from = m.type === 'play' ? hand.indexOf(m.stone) : -1;
      if (m.type === 'play' && from >= 0) return void routes.push({ path: [{ zone: 'bank', at: from }, { zone: 'kette', at: dropAt }], move: i, label: describeMove(view, m) });
      actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
      buttons.push(describeMove(view, m));
    });
  const { actions: moveActions, choices } = routeActions(routes);
  if (choices) zones.push(choices);
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  return { zones, objects, actions: [...moveActions, ...actions], seating: { count: view.seats, me: seat }, hint: `Vorrat: ${view.boneyard.length} Steine` };
}

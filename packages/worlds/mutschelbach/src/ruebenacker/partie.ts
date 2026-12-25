/*
 * Eine Partie auf dem Rübenhügel: die unveränderten Regeln und der Bot von Rübenacker, dazu, was die Bühne zum
 * Zeichnen braucht. Alles bleibt auf dem Gerät. Reine Logik.
 */
import { Rng } from '@brett-und-blatt/engine';
import { MEADOW, gameModule, targetOf, turnipBot, type TurnipMove, type TurnipState, type Variant } from '@brett-und-blatt/game-turnip-patch';

export interface Aufstellung {
  plaetze: number;
  /** So viele Plätze spielen Menschen (reihum an diesem Gerät), der Rest sind Bots. */
  menschen: number;
  variant: Variant;
}

export const FARBEN = [
  { name: 'Rot', farbe: '#d2473b' },
  { name: 'Blau', farbe: '#3b73c4' },
  { name: 'Gelb', farbe: '#e0b02e' },
  { name: 'Grün', farbe: '#4f9d4a' },
] as const;

/** Ein Schritt eines Hasen: Hüpfer von Feld zu Feld; `fall` = er rutscht ins Loch und kommt bei `ziel` heraus. */
export interface Lauf {
  seat: number;
  hare: number;
  felder: number[];
  fall?: number;
}

export interface Partie {
  stand: TurnipState;
  menschen: number;
  /** Zählt die Züge; Bühne und Uhr der Bots hängen daran. */
  zug: number;
  /** Bewegungen des letzten Zugs. */
  laeufe: Lauf[];
  /** Was zuletzt geschah, als Satz. */
  meldung: string;
}

export function neuePartie(a: Aufstellung, seed: string): Partie {
  const stand = gameModule.setup(a.plaetze, { variant: a.variant, hares: '3', fallTurn: 'out', fall: 'fence', goal: 'first' }, seed);
  return { stand, menschen: a.menschen, zug: 0, laeufe: [], meldung: 'Los geht’s: Zieh eine Karte.' };
}

export const dran = (p: Partie): number => p.stand.turn;
export const vorbei = (p: Partie): boolean => gameModule.result(p.stand) !== null;
export const mensch = (p: Partie): boolean => dran(p) < p.menschen;
export const zuege = (p: Partie): TurnipMove[] => (vorbei(p) ? [] : gameModule.legalMoves(p.stand, dran(p)));

export function platzName(p: Pick<Partie, 'menschen'>, seat: number): string {
  if (p.menschen === 1) return seat === 0 ? 'Du' : `Bot ${FARBEN[seat]!.name}`;
  return seat < p.menschen ? `Spieler ${FARBEN[seat]!.name}` : `Bot ${FARBEN[seat]!.name}`;
}

export const botZug = (p: Partie, seed: string): TurnipMove => turnipBot.chooseMove({ view: gameModule.playerView(p.stand, dran(p)), seat: dran(p), level: 'medium', rng: Rng.fromSeed(seed) } as Parameters<typeof turnipBot.chooseMove>[0]);

export function ziehe(p: Partie, move: TurnipMove): Partie {
  const seat = dran(p);
  const vor = p.stand;
  const { state, events } = gameModule.applyMove(vor, seat, move);
  const wer = platzName(p, seat);
  const laeufe: Lauf[] = [];
  let meldung = '';
  if (move.type === 'hop') {
    const von = vor.hares[seat]![move.hare]!;
    const hin = targetOf(vor, von, vor.card!);
    const ende = state.hares[seat]![move.hare]!;
    const felder = [von];
    for (let f = von + 1; f <= hin; f += 1) felder.push(f);
    laeufe.push({ seat, hare: move.hare, felder, ...(ende !== hin ? { fall: ende } : {}) });
    meldung = ende !== hin ? `${wer}: Der Hase ist ins Loch gehüpft!` : `${wer}: ein Hase hüpft${von === MEADOW ? ' los' : ''}.`;
  } else {
    let gefallen = 0;
    vor.hares.forEach((list, s) =>
      list.forEach((von, hare) => {
        const nach = state.hares[s]![hare]!;
        if (nach !== von) {
          laeufe.push({ seat: s, hare, felder: [von], fall: nach });
          gefallen += 1;
        }
      }),
    );
    const karte = events.find((e) => e.type === 'drawn')?.card as number | string | undefined;
    const pech = gefallen === 0 ? 'Alle Hasen stehen sicher.' : gefallen === 1 ? 'Ein Hase fällt!' : `${gefallen} Hasen fallen!`;
    if (karte === 'turn') meldung = `${wer}: Rübe drehen! ${pech}`;
    else if (karte === 'mole') meldung = `${wer}: Der Maulwurf kommt! ${pech}`;
    else meldung = `${wer}: ${karte} ${karte === 1 ? 'Feld' : 'Felder'}.`;
  }
  const ergebnis = gameModule.result(state);
  if (ergebnis) meldung = ergebnis.kind === 'win' ? `${platzName(p, ergebnis.winners[0]!)} ${ergebnis.winners[0] === 0 && p.menschen === 1 ? 'hast' : 'hat'} die Rübe erreicht!` : 'Alle Hasen sind im Bau: unentschieden.';
  return { ...p, stand: state, zug: p.zug + 1, laeufe, meldung };
}

/** Dauer eines Hüpfers und eines Sturzes auf der Bühne. */
export const HUEPF_MS = 420;
export const FALL_MS = 900;

/** So lange bewegt sich nach diesem Zug noch etwas. */
export function dauerMs(p: Partie): number {
  return Math.max(0, ...p.laeufe.map((l) => (l.felder.length - 1) * HUEPF_MS + (l.fall === undefined ? 0 : FALL_MS)));
}

/*
 * Partien für den Spielerpass (Belohnungen in VR, Weg A): Am Ende jeder Online-Partie, in der man selbst auf einem Platz
 * saß, legt die VR-App einen Eintrag ab (höchstens 50, höchstens 7 Tage, nur auf diesem Gerät). Die Web-App holt die
 * Liste über den Kopplungsweg ab („Partien aus der Brille holen“) und bucht sie. Ob sie angekommen ist, lässt sich über
 * den Kopplungsweg nicht sicher erfahren: Die Einträge bleiben deshalb, bis sie ablaufen; doppelt bucht die Web-App nicht.
 */
import { baseGameId } from '@brett-und-blatt/engine';
import { seriesRoundsDone } from '@brett-und-blatt/game-skat/series';
import { parsePairingCode, type GameMessage } from '@brett-und-blatt/online';
import { generatePairingKeys, pairingCheck, pairingKey, sealEnvelope } from '@brett-und-blatt/online/pairing-crypto';
import { parseVrLink, sanitizeVrGames, VR_GAMES_DEVICE, type VrGame, type VrGamesPayload } from '@brett-und-blatt/online/vr-games';

const STORE = 'brett-und-blatt-xr:partien';
/** So viele Sitzungen merkt sich die Brille als „hier aufgegeben“. */
const RESIGNED_MAX = 50;

interface Store {
  link: string | null;
  games: VrGame[];
  /** Sitzungen, in denen auf dieser Brille aufgegeben wurde. */
  resigned: string[];
}

const empty = (): Store => ({ link: null, games: [], resigned: [] });

const listeners = new Set<() => void>();
export const subscribeVrGames = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

function load(now = Date.now()): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<Store> | null;
    if (!raw) return empty();
    return { link: parseVrLink(raw.link), games: sanitizeVrGames(raw.games, now), resigned: (Array.isArray(raw.resigned) ? raw.resigned : []).filter((id) => typeof id === 'string').slice(-RESIGNED_MAX) };
  } catch {
    return empty();
  }
}

function save(store: Store): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(store));
  } catch {
    // Speicher gesperrt.
  }
  listeners.forEach((fn) => fn());
}

export const loadVrGames = (now = Date.now()): VrGame[] => load(now).games;
export const vrGamesCount = (): number => loadVrGames().length;

/** Wie viele Partien warten, die zu einer anderen Verbindungsnummer gehören als `link`? */
export function otherLinkCount(link: string): number {
  const store = load();
  return store.link && store.link !== link ? store.games.length : 0;
}

export function clearVrGames(): void {
  save(empty());
}

export function markVrResigned(sessionId: string): void {
  const store = load();
  save({ ...store, resigned: [...store.resigned.filter((id) => id !== sessionId), sessionId].slice(-RESIGNED_MAX) });
}

export const vrSessionId = (code: string, round: number): string => `${code}/${round}`;

/** Was die VR-App über die laufende Partie weiß. */
export interface GameWatch {
  id: string;
  startedAt: number;
  /** Lief die Partie, als wir sie sahen, und ist noch nicht abgelegt? */
  open: boolean;
}

/**
 * Beobachtet die `game`-Nachrichten. Einen Eintrag gibt es nur, wenn die Partie hier erst lief und dann zu Ende ging –
 * wer in einen schon beendeten Raum kommt (auch nach Neuladen), legt nichts ab. Zuschauer ebenfalls nicht.
 */
export function watchGame(watch: GameWatch | null, code: string, game: GameMessage, tournament: boolean, now = Date.now()): { watch: GameWatch; entry: VrGame | null } {
  const id = vrSessionId(code, game.round);
  const current: GameWatch = watch?.id === id ? watch : { id, startedAt: now, open: !game.result };
  if (!game.result || !current.open) return { watch: current, entry: null };
  const done = { ...current, open: false };
  const seat = game.yourSeat;
  if (seat === null || game.seats[seat]?.kind !== 'human') return { watch: done, entry: null };
  let roundsDone: number | undefined;
  if (baseGameId(game.gameId) === 'skat') {
    try {
      roundsDone = seriesRoundsDone(game.view);
    } catch {
      roundsDone = undefined;
    }
  }
  const entry: VrGame = {
    sessionId: id,
    gameId: game.gameId,
    endedAt: now,
    durationMs: Math.max(0, now - current.startedAt),
    seat,
    seats: game.seats.map((s) => ({ kind: s.kind, name: s.name, ...(s.avatar ? { avatar: s.avatar } : {}), ...(s.kind === 'bot' && s.level ? { level: s.level } : {}) })),
    result: game.result,
    ...(tournament ? { tournament: true as const } : {}),
    ...(roundsDone !== undefined ? { roundsDone } : {}),
  };
  return { watch: done, entry };
}

/** Legt einen Eintrag ab (unter der Verbindungsnummer des Passes); derselbe Raum mit derselben Runde nie zweimal. */
export function recordVrGame(link: string, entry: VrGame, now = Date.now()): void {
  const store = load(now);
  // Eine andere Nummer kommt nur nach bestätigtem Neukoppeln vor; alte Einträge gehören dann einem anderen Pass.
  const games = store.link && store.link !== link ? [] : store.games;
  if (games.some((g) => g.sessionId === entry.sessionId)) return;
  const resigned = store.resigned.includes(entry.sessionId);
  save({ ...store, link, games: sanitizeVrGames([{ ...entry, ...(resigned ? { resigned: true } : {}) }, ...games], now) });
}

export class VrGamesError extends Error {}

/**
 * Schickt die Liste an die Web-App: Code nachschlagen, beitreten, Prüfbild zeigen (`confirm` wartet auf „stimmt“),
 * verschlüsselt ablegen. Liefert, wie viele Partien unterwegs sind.
 */
export async function sendVrGames(server: string, input: string, link: string, confirm: (emojis: string[]) => Promise<boolean>, signal?: AbortSignal): Promise<number> {
  const code = parsePairingCode(input);
  if (!code) throw new VrGamesError('Das ist kein gültiger Code.');
  const store = load();
  if (store.link !== link || store.games.length === 0) throw new VrGamesError('Hier liegt keine Partie für diesen Pass.');
  const post = (path: string, body: unknown) => fetch(`${server}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  const looked = await fetch(`${server}/kopplung/${code}`, { signal }).catch(() => null);
  if (!looked || looked.status === 404) throw new VrGamesError('Diesen Code gibt es nicht (mehr). Lass dir in der Web-App einen neuen zeigen.');
  if (looked.status === 429) throw new VrGamesError('Zu viele Versuche. Bitte später noch einmal.');
  const info = (await looked.json().catch(() => ({}))) as { key?: string; role?: string; device?: string; joined?: boolean };
  if (!info.key || info.device !== VR_GAMES_DEVICE || info.role !== 'receive') throw new VrGamesError('Das ist kein Code zum Abholen. In der Web-App: Online → Freunde → „Partien aus der Brille holen“.');
  if (info.joined) throw new VrGamesError('Mit diesem Code ist schon ein anderes Gerät verbunden.');
  const keys = await generatePairingKeys();
  const joined = await post(`/kopplung/${code}/beitreten`, { key: keys.publicKey, device: 'VR-Brille' });
  const token = ((await joined.json().catch(() => ({}))) as { token?: string }).token;
  if (!joined.ok || !token) throw new VrGamesError('Verbinden hat nicht geklappt. Bitte noch einmal.');
  if (!(await confirm(await pairingCheck(code, info.key, keys.publicKey)))) {
    await post(`/kopplung/${code}/abbrechen`, { token }).catch(() => undefined);
    throw new VrGamesError('Abgebrochen. Nichts wurde geschickt.');
  }
  const key = await pairingKey(keys, info.key, code, info.key, keys.publicKey);
  const payload: VrGamesPayload = { kind: 'vr-games', v: 1, link, games: store.games };
  const sent = await post(`/kopplung/${code}/umschlag`, { token, envelope: await sealEnvelope(key, payload) });
  if (!sent.ok) throw new VrGamesError(sent.status === 404 ? 'Der Code ist abgelaufen.' : 'Senden hat nicht geklappt.');
  return store.games.length;
}

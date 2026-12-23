import { LocalSession, prefillLog, randomSeed, type SessionConfig } from '@brett-und-blatt/engine';
import { CARD_SET_GAMES, catalogOptionFor, loadActiveCatalog } from './activeCardSet';
import { createBotRunner } from './botRunner';
import { loadGame, type LoadedGame } from './registry';
import { storage } from './storage';

export interface ActiveGame {
  game: LoadedGame;
  session: LocalSession;
  /** Zuschauen (#720): nur Bots, sichtbares Tempo; der Tisch zeigt die Sicht von Platz 1. */
  demo?: boolean;
}

export interface StartOptions {
  /** So viele zufällige Züge vorspielen (#717, Sofortstart mit `?vorspielen=<n>`, etwa für Bildschirmfotos). */
  prefill?: number;
  /** Zuschauen (#720, `?zuschauen=1`): Bots ziehen mit Bedenkpause, damit man der Partie folgen kann. */
  demo?: boolean;
}

/** Bedenkpause der Bots beim Zuschauen. */
const DEMO_BOT_PAUSE = { minMs: 500, maxMs: 900 };
/** Beim Zuschauen warten Bots mit eigener Bedenkpause (Bingo-Spielleitung, Enten-Rallye …) höchstens so lange. */
const DEMO_BOT_DELAY_CAP_MS = 1200;

let active: ActiveGame | null = null;
let botRunner: ReturnType<typeof createBotRunner> | null = null;

function runner() {
  botRunner ??= createBotRunner();
  return botRunner;
}

export function getActiveGame(): ActiveGame | null {
  return active;
}

export async function startGame(config: SessionConfig, { prefill = 0, demo = false }: StartOptions = {}): Promise<ActiveGame> {
  const game = await loadGame(config.gameId);
  // Eigenes Kartenset (#270, #277): Werte aus dem aktiven Anki-Paket gelten für diese Partie,
  // auch für die Bots. Neustart und Fortsetzen übernehmen sie mit den Optionen.
  if (CARD_SET_GAMES[config.gameId] && !config.options.customCardCatalog) {
    const catalog = await catalogOptionFor(config.gameId, await loadActiveCatalog());
    if (catalog) config = { ...config, options: { ...config.options, customCardCatalog: catalog } };
  }
  // Jeder Versuch eines festen Blatts (#2369) ist eine eigene Partie: eigene Kennung, wieder ohne Hilfe.
  if (config.sheet) {
    const { assisted: _assisted, ...rest } = config;
    config = { ...rest, attempt: randomSeed().slice(0, 8) };
  }
  active?.session.dispose();
  const log = prefill > 0 ? prefillLog(game.module, config, prefill) : [];
  const session = new LocalSession(game.module, config, { botRunner: runner(), ...(demo ? { botPauseMs: DEMO_BOT_PAUSE, botDelayCapMs: DEMO_BOT_DELAY_CAP_MS } : {}) }, log);
  active = demo ? { game, session, demo } : { game, session };
  // Eine Vorführung (Zuschauen, Vorspielen, Bildschirmfotos) darf die unterbrochene echte Partie nicht überschreiben (WEB-L-5).
  if (!demo && prefill === 0) saveProgress(session);
  return active;
}

/** Setzt die laufende Partie fort – aus dem Speicher, falls die Seite neu geladen wurde. */
export async function resumeGame(): Promise<ActiveGame | null> {
  if (active && !active.session.result) return active;
  const snapshot = storage.loadActive();
  if (!snapshot) return null;
  try {
    const game = await loadGame(snapshot.config.gameId);
    const session = LocalSession.restore(game.module, snapshot, { botRunner: runner() });
    active = { game, session };
    return active;
  } catch {
    storage.clearActive();
    return null;
  }
}

export function discardGame(): void {
  active?.session.dispose();
  active = null;
  storage.clearActive();
}

/** Nach jedem Zug: laufende Partien merken, beendete vergessen. */
export function saveProgress(session: LocalSession): void {
  if (session.result) storage.clearActive();
  else storage.saveActive(session.snapshot());
}

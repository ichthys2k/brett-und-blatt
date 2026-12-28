/*
 * Verbindung zu einem gemeinsamen Abbauberg (#2577, Schalter `abbauberge`): hält den Berg auf dem Gerät aktuell, schickt Stiche und
 * verbindet sich nach einem Abbruch neu. Der Schlüssel entsteht aus der zufälligen Kennung des Werkorts und verfällt mit ihm;
 * jeder Berg bekommt einen anderen, damit sich Konten nicht zuordnen lassen.
 */
import { MINE_WORLD, sharedMine } from '@brett-und-blatt/world-mutschelbach/abbauberge';
import { RemoteMine, type FromMine, type MineNews, type ToMine } from '@brett-und-blatt/abbauberg';
import type { HeightField } from '@brett-und-blatt/gelaende';
import type { SharedPit, SharedStroke } from '@brett-und-blatt/graben';
import { GAME_SERVER } from './server';

/** Kommt so lange keine Antwort auf einen Stich, gilt die Leitung als tot. */
const ANSWER_MS = 8_000;
const RETRY_MAX_MS = 20_000;

export async function mineKey(worksite: string, mine: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`abbauberg|${mine}|${worksite}`));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** `outdated`: Der Server kennt eine andere Landschaft als diese Seite. */
export type MineLinkState = 'connecting' | 'open' | 'lost' | 'outdated';

export interface MineLinkEvents {
  onNews(news: MineNews): void;
  onState(state: MineLinkState): void;
}

export class MineLink {
  readonly mine: RemoteMine;
  readonly pit: SharedPit;
  private socket: WebSocket | null = null;
  private greeted = false;
  private tries = 0;
  private timer: number | undefined;
  private answer: number | undefined;
  private live = false;
  /** Zählt jedes Öffnen und Schließen, damit ein spät errechneter Schlüssel nichts mehr öffnet. */
  private turn = 0;

  constructor(private readonly id: string, base: HeightField, private readonly events: MineLinkEvents) {
    this.mine = new RemoteMine(sharedMine(id)!, base);
    const { mine } = this;
    this.pit = {
      region: mine.region,
      get waiting() {
        return mine.waiting;
      },
      above: (i, j) => mine.above(i, j),
      top: (i, j) => mine.top(i, j),
      cm: (i, j) => mine.cm(i, j),
      surface: (i, j) => mine.surface(i, j),
      revision: (tx, tz) => mine.revision(tx, tz),
      covers: (tx, tz) => mine.covers(tx, tz),
      dig: (stroke) => this.dig(stroke),
    };
  }

  open(worksite: string): void {
    this.close();
    this.live = true;
    const turn = this.turn;
    this.events.onState('connecting');
    void mineKey(worksite, this.id).then((key) => {
      if (turn === this.turn) this.connect(key);
    });
  }

  close(): void {
    this.turn++;
    this.live = false;
    this.greeted = false;
    window.clearTimeout(this.timer);
    window.clearTimeout(this.answer);
    this.socket?.close();
    this.socket = null;
  }

  private dig(stroke: SharedStroke): boolean {
    if (!this.greeted) return false;
    const message = this.mine.dig(stroke);
    if (message) this.send(message);
    return message !== null;
  }

  private send(message: ToMine): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
    window.clearTimeout(this.answer);
    // Der offene Stich geht nach dem Neuverbinden mit derselben Nummer hinaus und zählt genau einmal.
    this.answer = window.setTimeout(() => this.socket?.close(), ANSWER_MS);
  }

  private connect(key: string): void {
    if (!this.live || !GAME_SERVER) return;
    const socket = new WebSocket(`${GAME_SERVER.replace(/^http/, 'ws')}/abbauberge/${this.id}`);
    this.socket = socket;
    socket.onopen = () => this.send({ t: 'hallo', key });
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket || typeof data !== 'string') return;
      let message: FromMine;
      try {
        message = JSON.parse(data) as FromMine;
      } catch {
        return;
      }
      if (message.t !== 'boden') window.clearTimeout(this.answer);
      if (message.t === 'berg') {
        if (message.stamp.ground !== MINE_WORLD.ground) {
          this.close();
          return this.events.onState('outdated');
        }
        this.greeted = true;
        this.tries = 0;
        this.events.onState('open');
      }
      const { send, ...news } = this.mine.receive(message);
      if (news.account || news.refused) this.events.onNews(news);
      if (send) this.send(send);
    };
    socket.onclose = () => {
      if (this.socket !== socket || !this.live) return;
      this.socket = null;
      this.greeted = false;
      window.clearTimeout(this.answer);
      this.events.onState('lost');
      this.timer = window.setTimeout(() => this.connect(key), Math.min(RETRY_MAX_MS, 500 * 2 ** this.tries++) * (0.75 + Math.random() * 0.5));
    };
  }
}

/** Löscht die Konten eines Werkorts an allen Bergen; geht auch bei ausgeschaltetem Schalter. */
export async function forgetMines(worksite: string, mines: readonly string[]): Promise<void> {
  await Promise.allSettled(mines.map(async (mine) => {
    const body = JSON.stringify({ action: 'forget', key: await mineKey(worksite, mine) });
    await fetch(`${GAME_SERVER}/abbauberge/${mine}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  }));
}

import { useCallback, useEffect, useRef } from 'react';
import type { ClientMessage } from '@brett-und-blatt/online';
import { FIGURE_COLORS } from '@brett-und-blatt/engine';
import { WorldItemsFx, prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { WorldItemsView, getVoxelBlockDef, type Vec3, type ItemEntry, type ItemViewer, type WorldItemsMessage } from '@brett-und-blatt/welt3d/light';
import { BeuteZettel, BEUTE_KEY, BEUTE_SWITCH_KEY, EigeneBeute, beuteEnabled, fundFaellt, fundStelle, settleAwaiting } from '../beute';
import { groundModel } from '../bodenmodelle';
import { ITEM_BLOCK, ITEM_KEYS, ITEM_NAMES, collectDrops, type Drop, type ItemKey, type KreislaufState } from '../kreislauf';
import { setzKlangOf } from '../weltklaenge';
import type { MiningFx } from './miningFx';

/*
 * Anbindung der liegenden Beute: im Raum bucht der Server (`worldItemSpawn`, `worldItemPickup`), allein `EigeneBeute` im
 * Browser. Bild, Aufheben und Zielen sind in beiden Fällen dieselben (`WorldBeute.tsx`).
 */

/** Was die Bühne von der liegenden Beute kennt. */
export interface ItemsBridge {
  view: WorldItemsView;
  fx: WorldItemsFx;
  viewer: () => ItemViewer;
  /** Abgebautes fällt an dieser Stelle zu Boden. */
  drop: (drops: readonly Drop[], pos: Vec3) => void;
  /** Fund eines aufgelösten Wesens; `false`, wenn er direkt in den Beutel gehört (im Raum zu weit weg). */
  find: (drops: readonly Drop[], pos: Vec3, feet: Vec3) => boolean;
  /** Vorgang an die buchende Stelle (Server oder `EigeneBeute`). */
  send: (message: ClientMessage) => void;
  /** Gemeldete Beute, deren Erscheinen noch aussteht (Rückfall: nach 3 s direkt in den Beutel). */
  awaiting: { item: string; count: number; at: number }[];
  onBooked: (item: string, count: number) => void;
  /** Allein: alles Liegende in den Beutel (Verlassen, Welt zurücksetzen); im Raum ohne Wirkung. */
  collectAll: () => void;
  /** Gegenstand im Blick, den „Benutzen“ aufhebt. */
  aimed: ItemEntry | null;
}

/** Pause, nach der die Tonleiter beim Aufsammeln wieder unten beginnt (ms). */
const FOLGE_MS = 1500;

/** Zählt Funde in rascher Folge und gibt je Fund die Abspielgeschwindigkeit (Tonhöhe): jeder einen Halbton höher, höchstens eine Sexte. */
export function fundTonleiter(): (now: number) => number {
  let stufe = 0;
  let last = -Infinity;
  return (now) => {
    stufe = now - last <= FOLGE_MS ? Math.min(stufe + 1, 9) : 0;
    last = now;
    return 2 ** (stufe / 12);
  };
}

/** „3× Holz: aufheben“ für das Ereignisband. */
export function aimedLabel(entry: ItemEntry | null | undefined): string | null {
  if (!entry) return null;
  return `${entry.data.count}× ${ITEM_NAMES[entry.data.item as ItemKey] ?? 'Fund'}: aufheben`;
}

const foundText = (drops: readonly Drop[]): string => {
  const sums = new Map<ItemKey, number>();
  for (const d of drops) sums.set(d.item, (sums.get(d.item) ?? 0) + d.count);
  return [...sums].map(([item, n]) => `${n}× ${ITEM_NAMES[item]}`).join(', ');
};

interface Connection {
  send: (message: ClientMessage) => void;
  onWorldItems?(listener: (message: WorldItemsMessage) => void): () => void;
}

interface Options {
  kreislauf: { stateRef: { current: KreislaufState }; onChange: (next: KreislaufState) => void; fx: MiningFx; items?: ItemsBridge | null } | null;
  /** In einem Raum (auch solange die Verbindung noch fehlt)? */
  room: boolean;
  connection: Connection | null | undefined;
  viewer: () => ItemViewer;
  ownColor: string;
  onSound?: ((name: 'stein-setzen' | 'block-setzen', opts?: { volume?: number; rate?: number }) => void) | undefined;
  onNotice: (text: string, kind: 'success' | 'info') => void;
}

export function useBeute({ kreislauf, room, connection, viewer, ownColor, onSound, onNotice }: Options): void {
  const live = useRef({ viewer, ownColor, onSound, onNotice });
  live.current = { viewer, ownColor, onSound, onNotice };

  const book = useCallback(
    (drops: readonly Drop[]) => {
      if (kreislauf) kreislauf.onChange(collectDrops(kreislauf.stateRef.current, drops));
    },
    [kreislauf],
  );

  useEffect(() => {
    if (!kreislauf) return undefined;
    const zettel = new BeuteZettel();
    // Rest eines abgebrochenen Besuchs (Absturz, Akku leer): zuerst in den Beutel, auch wenn es jetzt in einen Raum geht.
    const rest = zettel.take(null, book);
    if (rest.length > 0) live.current.onNotice(`Vom letzten Mal im Beutel: ${foundText(rest)}`, 'info');
    const solo = !room && beuteEnabled(window.location, readSwitch());
    if (!solo && !connection?.onWorldItems) return undefined;

    const calm = prefersReducedMotion();
    const view = new WorldItemsView();
    view.calm = calm;
    const fx = new WorldItemsFx({
      modelOf: groundModel,
      ownerColorOf: (id) => {
        if (id === live.current.viewer().id) return live.current.ownColor;
        let h = 0;
        for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
        return FIGURE_COLORS[h % FIGURE_COLORS.length] ?? null;
      },
      calm,
    });
    const hoehe = fundTonleiter();
    const tell = (drops: readonly Drop[]) => {
      if (drops.length === 0) return;
      // Aufheben klingt nach dem Material (Stein oder weich).
      const block = ITEM_BLOCK[drops[0]!.item];
      live.current.onSound?.(setzKlangOf(block === undefined ? null : getVoxelBlockDef(block).key), { volume: 0.5, rate: hoehe(performance.now()) });
      live.current.onNotice(`Gefunden: ${foundText(drops)}`, 'success');
    };
    const base = {
      view,
      fx,
      viewer: () => live.current.viewer(),
      awaiting: [],
      onBooked: (item: string, count: number) => {
        if (!(ITEM_KEYS as readonly string[]).includes(item) || count < 1) return;
        const drops = [{ item: item as ItemKey, count }];
        book(drops);
        tell(drops);
      },
      aimed: null,
    };
    kreislauf.fx.group.add(fx.group);
    const stop = solo ? runAlone() : runInRoom(connection!);
    return () => {
      stop();
      kreislauf.items = null;
      kreislauf.fx.group.remove(fx.group);
      fx.dispose();
      view.clear();
    };

    function runInRoom(conn: Connection): () => void {
      const spawn = (drops: readonly Drop[], pos: Vec3, src: 'mine' | 'find') => {
        for (const d of drops) bridge.awaiting.push({ item: d.item, count: d.count, at: performance.now() });
        conn.send({ type: 'worldItemSpawn', items: drops.map((d, i) => ({ item: d.item, count: d.count, pos: src === 'find' ? fundStelle(pos, live.current.viewer().id, i) : [...pos], src })) });
      };
      const bridge: ItemsBridge = {
        ...base,
        send: (m) => conn.send(m),
        drop: (drops, pos) => spawn(drops, pos, 'mine'),
        find: (drops, pos, feet) => {
          if (!fundFaellt(true, feet, pos)) return false;
          spawn(drops, pos, 'find');
          return true;
        },
        collectAll: () => undefined,
      };
      kreislauf!.items = bridge;
      const off = conn.onWorldItems!((message) => {
        const self = live.current.viewer().id;
        view.selfId = self;
        const known = new Map(view.list().map((e) => [e.data.id, e.data.count]));
        const out = view.receive(message, performance.now());
        for (const it of message.appear ?? []) if (it.ownerId === self) bridge.awaiting = settleAwaiting(bridge.awaiting, it.item, it.count - (known.get(it.id) ?? 0));
        for (const b of out.booked) bridge.onBooked(b.item, b.count);
      });
      return () => {
        off();
        // Beute, die noch nicht erschien, nicht verlieren.
        for (const a of bridge.awaiting) bridge.onBooked(a.item, a.count);
      };
    }

    function runAlone(): () => void {
      const own = new EigeneBeute(Math.random().toString(36).slice(2, 10), zettel, book);
      const collectAll = () => view.receive(own.collectAll(performance.now()).message, performance.now());
      const drop = (drops: readonly Drop[], pos: Vec3) => void view.receive(own.spawn(drops, pos, performance.now()), performance.now());
      kreislauf!.items = {
        ...base,
        viewer: () => ({ id: 'lokal', group: null, publicWorld: false }),
        drop,
        find: (drops, pos) => {
          drops.forEach((d, i) => drop([d], fundStelle(pos, 'lokal', i)));
          return true;
        },
        send: (m) => {
          if (m.type !== 'worldItemPickup') return;
          const { message, drops } = own.pickup(m.id, m.op, performance.now());
          view.receive(message, performance.now());
          tell(drops);
        },
        collectAll,
      };
      const onStorage = (e: StorageEvent) => {
        if (e.key === null || e.key === BEUTE_KEY) view.receive(own.sync(performance.now()), performance.now());
      };
      // Tab schließen, Neuladen, andere Seite: gleich in den Beutel (gelingt das nicht, hilft der Zettel beim nächsten Besuch).
      window.addEventListener('pagehide', collectAll);
      window.addEventListener('storage', onStorage);
      return () => {
        window.removeEventListener('pagehide', collectAll);
        window.removeEventListener('storage', onStorage);
        collectAll();
      };
    }
  }, [kreislauf, room, connection, book]);
}

function readSwitch(): string | null {
  try {
    return window.localStorage.getItem(BEUTE_SWITCH_KEY);
  } catch {
    return null;
  }
}

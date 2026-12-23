/**
 * Zeiger am Spieltisch (`tableFocus`): sendet die eigene Stelle gedrosselt und hält die Zeiger der anderen, bis sie
 * nach etwa drei Sekunden ohne Nachricht verfallen. Anzeige je Gerät abschaltbar.
 */
import type { TableFocus } from '@brett-und-blatt/engine';
import type { TableMarker } from '@brett-und-blatt/tisch3d';
import { useEffect, useRef, useState } from 'react';

/** Verbindung zum Raum; nur in Online-Partien. */
export interface TablePointers {
  /** Eigener Platz; `null` sendet nichts. */
  seat: number | null;
  /** Plätze, deren Zeiger nicht gezeigt werden (gemeldet oder stumm geschaltet). */
  hidden: readonly number[];
  send: (focus: TableFocus | null) => void;
  subscribe: (listener: (message: { seat: number; zone: string | null; at: number | null }) => void) => () => void;
}

const SHOW_KEY = 'brett-und-blatt:zeiger';
/** Mindestabstand zweier Sendungen (höchstens 5 je Sekunde; der Raum reicht bis zu 8 weiter). */
const SEND_GAP_MS = 200;
/** Solange man auf derselben Stelle bleibt, erneut melden, damit der Zeiger nicht verfällt. */
const REPEAT_MS = 1500;
export const POINTER_TTL_MS = 3000;

function loadShow(): boolean {
  try {
    return localStorage.getItem(SHOW_KEY) !== 'aus';
  } catch {
    return true;
  }
}

export function useTablePointers(pointers: TablePointers | undefined, own: TableFocus | null) {
  const [show, setShow] = useState(loadShow);
  const [markers, setMarkers] = useState<TableMarker[]>([]);
  const link = useRef(pointers);
  link.current = pointers;
  const sent = useRef({ key: '', at: 0 });
  const online = Boolean(pointers);
  const sending = pointers !== undefined && pointers.seat !== null;
  const key = own ? `${own.zone}:${own.at}` : '';

  useEffect(() => {
    if (!sending) return;
    let timer: number | undefined;
    const push = () => {
      sent.current = { key, at: Date.now() };
      link.current?.send(own);
      if (own) timer = window.setTimeout(push, REPEAT_MS);
    };
    // Schon „nichts“ gemeldet und weiter nichts: nichts zu tun.
    if (key === '' && sent.current.key === '') return;
    timer = window.setTimeout(push, Math.max(0, sent.current.at + SEND_GAP_MS - Date.now()));
    return () => window.clearTimeout(timer);
    // `own` steckt in `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sending, key]);
  // Beim Verlassen des 3D-Tischs den Zeiger wegräumen.
  useEffect(
    () => () => {
      if (sent.current.key) link.current?.send(null);
      sent.current = { key: '', at: 0 };
    },
    [],
  );

  useEffect(() => {
    if (!online || !show) return;
    const timers = new Map<number, number>();
    const drop = (seat: number) => setMarkers((list) => list.filter((m) => m.seat !== seat));
    const stop = link.current!.subscribe(({ seat, zone, at }) => {
      window.clearTimeout(timers.get(seat));
      if (zone === null) return drop(seat);
      setMarkers((list) => [...list.filter((m) => m.seat !== seat), { seat, zone, at }]);
      timers.set(seat, window.setTimeout(() => drop(seat), POINTER_TTL_MS));
    });
    return () => {
      stop();
      timers.forEach((t) => window.clearTimeout(t));
      setMarkers([]);
    };
  }, [online, show]);

  const toggle = () =>
    setShow((on) => {
      try {
        localStorage.setItem(SHOW_KEY, on ? 'aus' : 'an');
      } catch {
        // Ohne Speicher gilt die Wahl bis zum Neuladen.
      }
      return !on;
    });
  return { show, toggle, markers: show ? markers.filter((m) => m.seat !== pointers?.seat && !pointers?.hidden.includes(m.seat)) : [] };
}

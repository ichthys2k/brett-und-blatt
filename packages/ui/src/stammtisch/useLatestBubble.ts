import { useRef } from 'react';

/**
 * Sprechblasen überdecken sich, wenn Nachbarn gleichzeitig reden. Dieser Hook nennt den Platz mit der jüngsten Zeile:
 * Nur dessen Blase wird gezeigt; verschwindet sie, kommt die davor wieder zum Vorschein. Eine geänderte Zeile desselben
 * Platzes zählt als neu.
 */
export function useLatestBubble(said: Readonly<Record<number, string | undefined>> | undefined): number | null {
  const order = useRef<{ seat: number; text: string }[]>([]);
  const talking = said ?? {};
  order.current = order.current.filter((e) => talking[e.seat] !== undefined && talking[e.seat] === e.text);
  for (const [seat, text] of Object.entries(talking)) {
    if (text && !order.current.some((e) => e.seat === Number(seat))) order.current.push({ seat: Number(seat), text });
  }
  return order.current.length > 0 ? order.current[order.current.length - 1]!.seat : null;
}

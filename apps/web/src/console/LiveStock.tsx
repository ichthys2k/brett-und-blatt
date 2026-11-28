import { formatPretzelsLive, formatRate, liveStock, liveValue, type BrezelbachState, type LiveStock as Stock } from '@brett-und-blatt/brezelbach';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { heldPretzels } from '../lib/rewardFx';

/** Bildwechsel der Zahl: etwa 30 Mal je Sekunde sieht flüssig aus und kostet fast nichts. */
const FRAME_MS = 33;
/** Bei „weniger Bewegung“ nur einmal je Sekunde. */
const REDUCED_MS = 1000;

/*
 * Der Vorrat wächst flüssig (#850), ohne dass React etwas neu zeichnet: Der Stand wird nur bei Änderungen zu einer Geraden
 * (`liveStock`: Vorrat jetzt + Ertrag je Sekunde) verdichtet, ein `requestAnimationFrame`-Takt schreibt den Wert dieser
 * Geraden direkt in einen Textknoten – und auch nur, wenn sich der Text ändert. Hinter einem Tab oder bei ausgeschaltetem
 * Bildschirm steht der Takt von selbst; ohne Ertrag tut er nichts. Rechenaufwand je Bild: eine Multiplikation und eine
 * Zahlenformatierung, unabhängig von der Größe der Zahl.
 */
export function LiveStockText({ state, device, className, view = 'stock' }: { state: BrezelbachState; device: string; className?: string; view?: 'stock' | 'rate' }) {
  // Vorrat (wächst fließend) oder Ertrag je Sekunde (ändert sich nur mit dem Stand und am Ende eines Zunfttags).
  // Frisch gebuchte Belohnungen (`rewardFx`) zeigt der Vorrat erst, wenn ihre Brezeln in der Kopfzeile angekommen sind.
  const show = (stock: Stock, now: number) => (view === 'rate' ? formatRate(stock.rate) : formatPretzelsLive(liveValue(stock, now) - heldPretzels()));
  const ref = useRef<HTMLSpanElement>(null);
  const stateRef = useRef(state);
  const stock = useRef<Stock | null>(null);
  const shown = useRef({ stock: null as Stock | null, text: '' });
  const lastHeld = useRef(heldPretzels());

  // Neuer Stand (Klick, Kauf, Abgleich): Gerade neu legen und sofort zeigen.
  useLayoutEffect(() => {
    stateRef.current = state;
    const now = Date.now();
    stock.current = liveStock(state, device, now);
    const text = show(stock.current, now);
    if (ref.current) ref.current.textContent = text;
    shown.current = { stock: stock.current, text };
    lastHeld.current = heldPretzels();
  }, [state, device, view]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const interval = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? REDUCED_MS : FRAME_MS;
    let frame = 0;
    let last = 0;
    const step = (time: number) => {
      frame = window.requestAnimationFrame(step);
      if (time - last < interval) return;
      last = time;
      const now = Date.now();
      let current = stock.current;
      // Der Ertrag ändert sich (Zunfttag zu Ende, Obergrenze der Abwesenheit): Gerade neu legen.
      if (!current || now >= current.until) {
        current = liveStock(stateRef.current, device, now);
        stock.current = current;
      }
      // Ohne Ertrag, mit unverändertem Stand und ohne Bewegung bei den zurückgehaltenen Belohnungen gibt es nichts zu tun.
      const held = heldPretzels();
      if (current.rate === 0 && shown.current.stock === current && held === lastHeld.current) return;
      lastHeld.current = held;
      const text = show(current, now);
      if (text !== shown.current.text && ref.current) {
        ref.current.textContent = text;
        shown.current = { stock: current, text };
      } else {
        shown.current.stock = current;
      }
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [device, view]); // eslint-disable-line react-hooks/exhaustive-deps

  return <span ref={ref} className={className} />;
}

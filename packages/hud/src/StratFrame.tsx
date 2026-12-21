import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { stratForm, type StratFormKind } from './light';

/*
 * Rahmen der Strategie-Spiele: legt die Bausteine in feste Ecken (Desktop mit durchgehender Fußleiste, Handy quer,
 * Handy hoch) mit Rand für Kerben. Freie Fläche reicht Zeiger und Finger ans Spiel durch.
 */
export interface StratFrameProps {
  form: StratFormKind;
  top?: ReactNode;
  topLeft?: ReactNode;
  topRight?: ReactNode;
  alerts?: ReactNode;
  map?: ReactNode;
  center?: ReactNode;
  commands?: ReactNode;
  touchLeft?: ReactNode;
  touchRight?: ReactNode;
  /** Überlagerungen in der Mitte (Zurufe, Ergebnis). */
  children?: ReactNode;
  /** Desktop: `bar` = eine zusammenhängende Fußleiste (Standard), `floating` = einzelne Felder. */
  footer?: 'bar' | 'floating';
}

export function StratFrame({ form, top, topLeft, topRight, alerts, map, center, commands, touchLeft, touchRight, children, footer = 'bar' }: StratFrameProps) {
  const slot = (name: string, content: ReactNode) => (content ? <div className={`hud-strat-slot hud-strat-${name}`} data-strat-slot={name}>{content}</div> : null);
  const bottom = (
    <>
      {slot('map', map)}
      {slot('center', center)}
      {slot('commands', commands)}
    </>
  );
  return (
    <div className={`hud-strat hud-strat-${form}`} data-hud-strat={form}>
      {slot('topleft', topLeft)}
      {slot('top', top)}
      {slot('topright', topRight)}
      {slot('alerts', alerts)}
      {slot('touchleft', touchLeft)}
      {slot('touchright', touchRight)}
      {form === 'desktop' && footer === 'bar' && (map || center || commands) ? <div className="hud-strat-footer bub-game-panel">{bottom}</div> : bottom}
      {children ? <div className="hud-strat-overlay">{children}</div> : null}
    </div>
  );
}

/** Aufstellung aus der Größe des Spielbehälters; ohne `ResizeObserver` gilt Desktop. */
export function useStratForm(ref: RefObject<HTMLElement | null>): StratFormKind {
  const [form, setForm] = useState<StratFormKind>('desktop');
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setForm(stratForm(el.clientWidth, el.clientHeight));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return form;
}

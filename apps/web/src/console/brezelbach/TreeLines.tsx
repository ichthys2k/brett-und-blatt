import { DISCOVERIES, discoveryStatus, hasDiscovery, type BrezelbachState, type Branch } from '@brett-und-blatt/brezelbach';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

interface Line {
  /** Pfad im Koordinatensystem des Astes (Pixel). */
  d: string;
  done: boolean;
  key: string;
}

/** Breite der Rinne links im Ast, in der die Linien laufen (Pixel). */
export const TREE_GUTTER = 30;

/**
 * Die Linien des Entdeckungsbaums (#954): von jeder Voraussetzung zur Entdeckung, die sie verlangt, in einer Rinne links
 * neben den Zeilen. Erledigte Verbindungen sind kräftig, offene blass. Gemessen wird aus den echten Zeilen
 * (`data-kns-id="discovery:<id>"`), neu bei jeder Größenänderung und jedem Stand. Reiner Schmuck, für Vorlesegeräte versteckt:
 * die Voraussetzungen stehen auch als Text in jeder Zeile.
 */
export function TreeLines({ branch, state, containerRef }: { branch: Branch; state: BrezelbachState; containerRef: RefObject<HTMLElement | null> }) {
  const [box, setBox] = useState<{ width: number; height: number; lines: Line[] }>({ width: TREE_GUTTER, height: 0, lines: [] });
  const stateKey = DISCOVERIES.filter((d) => d.branch === branch)
    .map((d) => (hasDiscovery(state, d.id) ? '1' : discoveryStatus(state, d.id)?.ready ? 'r' : '0'))
    .join('');
  const last = useRef('');
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const root = el.getBoundingClientRect();
      const rows = new Map<string, { top: number; mid: number }>();
      for (const d of DISCOVERIES) {
        if (d.branch !== branch) continue;
        const li = el.querySelector<HTMLElement>(`[data-kns-id="discovery:${d.id}"]`)?.closest('li');
        if (!li) continue;
        const r = li.getBoundingClientRect();
        rows.set(d.id, { top: r.top - root.top, mid: r.top - root.top + r.height / 2 });
      }
      const lines: Line[] = [];
      let lane = 0;
      for (const d of DISCOVERIES) {
        if (d.branch !== branch) continue;
        const to = rows.get(d.id);
        if (!to) continue;
        for (const req of d.requires) {
          const from = rows.get(req);
          if (!from) continue;
          const x = 6 + (lane % 4) * 6;
          lane += 1;
          lines.push({
            key: `${req}>${d.id}`,
            done: hasDiscovery(state, req),
            d: `M ${TREE_GUTTER - 2} ${from.mid} H ${x} V ${to.mid} H ${TREE_GUTTER - 2}`,
          });
        }
      }
      const sig = `${Math.round(root.height)}:${lines.map((l) => l.d).join('|')}:${stateKey}`;
      if (sig === last.current) return;
      last.current = sig;
      setBox({ width: TREE_GUTTER, height: root.height, lines });
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [branch, containerRef, stateKey, state]);
  return (
    <svg className="bzb-tree-lines" width={box.width} height={box.height} viewBox={`0 0 ${box.width} ${Math.max(1, box.height)}`} aria-hidden="true" focusable="false">
      {box.lines.map((l) => (
        <path key={l.key} d={l.d} className={l.done ? 'bzb-tree-line bzb-tree-line-done' : 'bzb-tree-line'} />
      ))}
    </svg>
  );
}

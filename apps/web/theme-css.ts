/**
 * Macht aus jeder Regel unter `@media (prefers-color-scheme: dark)` zwei: eine, die wie bisher dem Gerät folgt
 * (außer „Hell“ ist gewählt), und eine für die gewählte Helligkeit „Dunkel“ (`data-theme` an `<html>`, siehe
 * `src/lib/look.ts`). `:where` lässt die Gewichtung der Selektoren unverändert.
 */
const QUERY = /^\(\s*prefers-color-scheme\s*:\s*dark\s*\)$/;
const AUTO = ":where(:root:not([data-theme='light']))";
const DARK = ":where(:root[data-theme='dark'])";

export function scopeSelector(selector: string, scope: typeof AUTO | typeof DARK): string {
  const root = /^(:root|html)(?![\w-])/.exec(selector);
  if (!root) return `${scope} ${selector}`;
  return `${root[0]}${scope.replace(':root', '')}${selector.slice(root[0].length)}`;
}

export const scopeFor = { auto: AUTO, dark: DARK } as const;

// Nur so viel von PostCSS, wie hier gebraucht wird (kein eigenes Paket nötig).
/* eslint-disable @typescript-eslint/no-explicit-any */
export function themeCss() {
  return {
    postcssPlugin: 'brett-und-blatt:theme',
    OnceExit(root: any, { rule }: any) {
      const queries: any[] = [];
      root.walkAtRules('media', (at: any) => {
        if (QUERY.test(at.params.trim())) queries.push(at);
      });
      for (const at of queries) {
        const forced = at.clone();
        if (at.parent?.type === 'rule') {
          // Verschachtelt (so schreibt Tailwind seine `dark:`-Klassen): die Angaben in eine Unterregel packen.
          for (const [media, scope] of [[at, AUTO], [forced, DARK]] as const) {
            const inner = rule({ selector: `${scope} &` });
            inner.append(media.nodes);
            media.append(inner);
          }
        } else {
          for (const [media, scope] of [[at, AUTO], [forced, DARK]] as const) {
            media.walkRules((r: any) => {
              if (r.parent?.type === 'atrule' && /keyframes$/.test(r.parent.name)) return;
              r.selectors = r.selectors.map((s: string) => scopeSelector(s, scope));
            });
          }
        }
        at.after(forced.nodes ?? []);
      }
    },
  };
}

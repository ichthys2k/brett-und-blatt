import { hasMath, mathToPlain, splitMath } from '@brett-und-blatt/engine';
import { createElement, useEffect, useState, type ReactNode } from 'react';

/*
 * Formeln im Lernstoff (#1181): `\(…\)` im Text und `\[…\]` abgesetzt, wie in Anki. Gesetzt wird mit KaTeX aus dem eigenen Paket, erst
 * geladen, wenn eine Formel vorkommt (Schriften und Stil kommen mit). Kein Fremdhost, `trust` aus: \href, \url, \includegraphics sind
 * nicht erlaubt. Bis KaTeX da ist – oder wenn eine Formel abgelehnt wird – steht der lesbare Ersatz aus `mathToPlain` (z. B. `3/4`).
 */

type Katex = typeof import('katex').default;
let katex: Katex | null = null;
let loading: Promise<Katex> | null = null;
const waiting = new Set<() => void>();

/** Lädt KaTeX einmal (mit Stil); weitere Aufrufe teilen sich das Laden. */
export function loadKatex(): Promise<Katex> {
  if (katex) return Promise.resolve(katex);
  return (loading ??= (async () => {
    const [{ default: k }] = await Promise.all([import('katex'), import('katex/dist/katex.min.css')]);
    katex = k;
    for (const done of waiting) done();
    waiting.clear();
    return k;
  })().catch((error: unknown) => {
    loading = null;
    throw error;
  }));
}

/**
 * Eine Formel als HTML; `null`, wenn KaTeX noch fehlt oder die Formel ablehnt. Auch im Text in voller Größe (`\displaystyle`):
 * Im Spiel sollen Brüche gut lesbar sein, nicht klein wie in einem Fließtext.
 */
export function renderTex(tex: string, display = false): string | null {
  if (!katex) return null;
  // Gesetzte Formeln merken: Spiele zeichnen bei jedem Uhr-Tick neu (PKG-10).
  const key = `${display ? 'd' : 'i'}${tex}`;
  const hit = texCache.get(key);
  if (hit !== undefined) return hit;
  const html = renderTexNow(tex, display);
  if (html !== null) {
    if (texCache.size >= TEX_CACHE_MAX) texCache.delete(texCache.keys().next().value as string);
    texCache.set(key, html);
  }
  return html;
}

const TEX_CACHE_MAX = 500;
const texCache = new Map<string, string>();

function renderTexNow(tex: string, display: boolean): string | null {
  if (!katex) return null;
  try {
    return katex.renderToString(display ? tex : `\\displaystyle ${tex}`, { displayMode: display, throwOnError: true, trust: false, strict: 'ignore', output: 'htmlAndMathml', maxExpand: 1000, maxSize: 20 });
  } catch {
    return null;
  }
}

/** `true`, sobald KaTeX geladen ist; stößt das Laden an, wenn `needed`. */
export function useKatex(needed: boolean): boolean {
  const [ready, setReady] = useState(() => katex !== null);
  useEffect(() => {
    if (!needed || katex) {
      if (katex && !ready) setReady(true);
      return;
    }
    let alive = true;
    const done = () => alive && setReady(true);
    waiting.add(done);
    void loadKatex().catch(() => undefined);
    return () => {
      alive = false;
      waiting.delete(done);
    };
  }, [needed, ready]);
  return ready;
}

export interface MathTextProps {
  /** Klartext mit Formeln in `\(…\)` bzw. `\[…\]` (kein HTML). */
  text: string;
  className?: string;
  /** Umgebendes Element, Standard `span`. */
  as?: 'span' | 'div' | 'p' | 'strong' | 'em' | 'li' | 'label';
}

/**
 * Lernstoff anzeigen: gewöhnlicher Text bleibt React-Text, nur die Formeln werden von KaTeX gesetzt. Für Bildschirmleser bringt KaTeX
 * MathML mit; ohne Formel ist das Ergebnis ein schlichter Text-Knoten im Element.
 */
export function MathText({ text, className, as = 'span' }: MathTextProps): ReactNode {
  const math = hasMath(text);
  const ready = useKatex(math);
  // Hervorgehobene Stelle eines Satzes (#2006): `【Wort】` als Markierung.
  if (!math && text.includes('【')) return createElement(as, { className }, ...text.split(/(【[^】]*】)/).map((part, i) => (part.startsWith('【') ? createElement('mark', { key: i, className: 'bub-sz-mark' }, part.slice(1, -1)) : part)));
  if (!math) return className || as !== 'span' ? createElement(as, { className }, text) : text;
  const children = splitMath(text).map((part, i) => {
    if ('text' in part) return part.text;
    const html = ready ? renderTex(part.tex, part.display) : null;
    if (html === null) return createElement('span', { key: i, className: 'bub-math-plain' }, mathToPlain(`\\(${part.tex}\\)`));
    return createElement(part.display ? 'div' : 'span', { key: i, className: 'bub-math', dangerouslySetInnerHTML: { __html: html } });
  });
  return createElement(as, { className }, ...children);
}

/** Kurzform für die vielen Stellen, an denen ein Spiel einen Lernstoff-Text ausgibt: `math(frage)` statt `{frage}`. */
export const math = (text: string | null | undefined): ReactNode => (text ? createElement(MathText, { text }) : (text ?? null));

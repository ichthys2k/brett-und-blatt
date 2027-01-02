/**
 * Formeln auf den Karten am 3D-Tisch: KaTeX setzt den Text unsichtbar in die Seite, dann werden Zeichen, Bruchstriche
 * und Wurzelzeichen an genau diesen Stellen auf eine Fläche gemalt. (Ein SVG mit eingebettetem HTML sperrt Safari
 * für die 3D-Grafik, deshalb nicht so.)
 */
import { splitMath } from '@brett-und-blatt/engine';
import { setTableFormulaPainter } from '@brett-und-blatt/tisch3d';
import { loadKatex, renderTex } from '@brett-und-blatt/ui';

const done = new Map<string, HTMLCanvasElement>();
const pending = new Map<string, Set<() => void>>();
const failed = new Set<string>();

/** Höchstens so groß wird die Schrift auf der Karte (px bei 512 px Kartenbreite). */
const MAX_FONT = 150;
const MIN_FONT = 22;

function build(text: string, width: number, color: string): HTMLDivElement {
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `position:fixed;left:0;top:0;width:${width}px;opacity:0;pointer-events:none;z-index:-1;text-align:center;line-height:1.25;font-family:Georgia,'Noto Serif',serif;font-weight:700;overflow-wrap:break-word;color:${color}`;
  for (const part of splitMath(text)) {
    if ('text' in part) {
      box.append(part.text);
      continue;
    }
    const html = renderTex(part.tex, part.display);
    const span = document.createElement(part.display ? 'div' : 'span');
    if (html === null) span.textContent = part.tex;
    else span.innerHTML = html;
    box.append(span);
  }
  for (const display of box.querySelectorAll<HTMLElement>('.katex-display')) display.style.margin = '0';
  // Eine Formel bleibt in einer Zeile; passt sie nicht, wird die Schrift kleiner.
  for (const formula of box.querySelectorAll<HTMLElement>('.katex, .katex .base')) formula.style.whiteSpace = 'nowrap';
  for (const formula of box.querySelectorAll<HTMLElement>('.katex')) {
    formula.style.display = 'inline-block';
    formula.style.color = color;
  }
  return box;
}

/** Größte Schrift, bei der nichts über die Fläche hinausragt. */
function fit(box: HTMLDivElement, height: number): void {
  for (let size = MAX_FONT; ; size -= 6) {
    box.style.fontSize = `${size}px`;
    if ((box.scrollWidth <= box.clientWidth + 1 && box.scrollHeight <= height) || size <= MIN_FONT) return;
  }
}

/** Ein SVG von KaTeX (Wurzel, Pfeil, große Klammer) als Pfade, beschnitten wie im Browser. */
function paintSvg(ctx: CanvasRenderingContext2D, svg: SVGSVGElement, origin: DOMRect) {
  const rect = svg.getBoundingClientRect();
  const clip = (svg.parentElement ?? svg).getBoundingClientRect();
  const view = svg.viewBox.baseVal;
  if (!view || !view.width || !view.height) return;
  const aspect = svg.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet';
  let sx = rect.width / view.width;
  let sy = rect.height / view.height;
  if (aspect !== 'none') sx = sy = aspect.includes('slice') ? Math.max(sx, sy) : Math.min(sx, sy);
  const align = (part: string, free: number) => (part === 'Min' ? 0 : part === 'Max' ? free : free / 2);
  const x = rect.left + align(/x(Min|Mid|Max)/.exec(aspect)?.[1] ?? 'Mid', rect.width - view.width * sx);
  const y = rect.top + align(/Y(Min|Mid|Max)/.exec(aspect)?.[1] ?? 'Mid', rect.height - view.height * sy);
  ctx.save();
  ctx.beginPath();
  ctx.rect(clip.left - origin.left, Math.min(clip.top, rect.top) - origin.top, clip.width, Math.max(clip.height, rect.height));
  ctx.clip();
  ctx.translate(x - origin.left - view.x * sx, y - origin.top - view.y * sy);
  ctx.scale(sx, sy);
  for (const path of svg.querySelectorAll('path')) ctx.fill(new Path2D(path.getAttribute('d') ?? ''));
  ctx.restore();
}

function paint(box: HTMLDivElement, width: number, height: number, color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const origin = box.getBoundingClientRect();
  // Senkrecht in die Mitte der Fläche.
  ctx.translate(0, Math.max(0, (height - origin.height) / 2));
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  const walk = (node: Node) => {
    if (node instanceof Text) {
      const style = getComputedStyle(node.parentElement!);
      ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const range = document.createRange();
      // Wort für Wort, damit umbrochene Zeilen stimmen.
      for (const word of node.data.matchAll(/\S+/g)) {
        const draw = (from: number, text: string) => {
          range.setStart(node, from);
          range.setEnd(node, from + text.length);
          const rects = range.getClientRects();
          // Ein überlanges Wort ist mitten im Wort umbrochen: dann Zeichen für Zeichen.
          if (rects.length > 1 && text.length > 1) {
            let at = from;
            for (const char of text) {
              draw(at, char);
              at += char.length;
            }
            return;
          }
          const rect = rects[0];
          if (rect && rect.width > 0) ctx.fillText(text, rect.left - origin.left, rect.top - origin.top + ctx.measureText(text).fontBoundingBoxAscent);
        };
        draw(word.index, word[0]);
      }
      return;
    }
    if (!(node instanceof Element) || node.classList.contains('katex-mathml')) return;
    if (node instanceof SVGSVGElement) return paintSvg(ctx, node, origin);
    // Bruchstriche, Überstriche und Rahmen sind Ränder.
    const style = getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    const line = (w: string, kind: string, x: number, y: number, lw: number, lh: number) => {
      if (kind !== 'none' && parseFloat(w) > 0) ctx.fillRect(x - origin.left, y - origin.top, Math.max(lw, 2), Math.max(lh, 2));
    };
    const [t, b, l, r] = [style.borderTopWidth, style.borderBottomWidth, style.borderLeftWidth, style.borderRightWidth];
    line(t, style.borderTopStyle, rect.left, rect.top, rect.width, parseFloat(t));
    line(b, style.borderBottomStyle, rect.left, rect.bottom - parseFloat(b), rect.width, parseFloat(b));
    line(l, style.borderLeftStyle, rect.left, rect.top, parseFloat(l), rect.height);
    line(r, style.borderRightStyle, rect.right - parseFloat(r), rect.top, parseFloat(r), rect.height);
    node.childNodes.forEach(walk);
  };
  box.childNodes.forEach(walk);
  return canvas;
}

async function typeset(text: string, width: number, height: number, color: string): Promise<HTMLCanvasElement> {
  await loadKatex();
  const box = build(text, width, color);
  document.body.append(box);
  try {
    // Erstes Vermessen stößt die Formelschriften an, danach stimmen die Maße.
    fit(box, height);
    await document.fonts.ready;
    fit(box, height);
    await document.fonts.ready;
    return paint(box, width, height, color);
  } finally {
    box.remove();
  }
}

setTableFormulaPainter((text, width, height, color, onReady) => {
  const key = JSON.stringify([text, width, height, color]);
  const hit = done.get(key);
  if (hit) return hit;
  if (failed.has(key)) return null;
  let waiting = pending.get(key);
  if (!waiting) {
    pending.set(key, (waiting = new Set()));
    void typeset(text, width, height, color).then(
      (canvas) => {
        if (done.size > 200) done.clear();
        done.set(key, canvas);
        for (const fn of pending.get(key) ?? []) fn();
        pending.delete(key);
      },
      () => {
        failed.add(key);
        pending.delete(key);
      },
    );
  }
  waiting.add(onReady);
  return null;
});

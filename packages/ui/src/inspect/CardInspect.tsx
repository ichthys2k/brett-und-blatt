import { PaintedIcon } from '../icons/painted';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { useInputIntent } from '../input/InputContext';
import { inspectPosition } from './inspectPosition';
import { math } from '../math/MathText';
import { mathToPlain } from '@brett-und-blatt/engine';

/*
 * Großansicht für Karten, Plättchen und Porträts (#418): Bild, Name, Regeltext, Schlüsselwörter, Werte.
 * - Maus: nach kurzem Verweilen schwebt die Ansicht neben dem Element (nur mit feinem Zeiger und ab
 *   900 px Fensterbreite), Rechtsklick öffnet sie als Fenster.
 * - Finger: lange drücken öffnet das Fenster; der Klick danach wird geschluckt.
 * - Tastatur: Fokus zeigt die schwebende Ansicht, Taste „i“ öffnet das Fenster, Escape schließt. Liegt
 *   der Mauszeiger über einem Element mit Großansicht, öffnet „i“ dieses (das innerste unter dem Zeiger),
 *   sonst das fokussierte (#557).
 * Ein Provider zeichnet für alle Elemente darunter genau eine Ansicht.
 */

export interface InspectImage {
  /** Kleine Fassung, die sofort gezeigt wird. */
  src: string;
  /** Größere Fassung (#419); wird im Hintergrund geladen und dann eingetauscht. */
  largeSrc?: string;
  /** Breite durch Höhe, Standard 3/4. */
  aspect?: number;
  /** Rundes Medaillon (Avatare, Hofaufträge). */
  round?: boolean;
}

export interface InspectKeyword {
  emoji?: string;
  /** Gemaltes Zeichen statt des Emoji (#1518). */
  art?: string;
  name: string;
  text: string;
}

export interface InspectStat {
  label: string;
  value: string;
  tone?: 'cost' | 'attack' | 'health' | 'default';
  /** Gegenüber dem Grundwert verstärkt (`up`) oder geschwächt (`down`). */
  change?: 'up' | 'down';
}

export interface InspectContent {
  title: string;
  /** Kleine Zeile unter dem Titel, z. B. „Vögel · selten“. */
  subtitle?: string;
  image?: InspectImage;
  /** Rückfall, wenn es kein Bild gibt oder es nicht lädt. */
  emoji?: string;
  /** Regeltext, eine Zeile je Eintrag. */
  lines?: string[];
  keywords?: InspectKeyword[];
  /** Spruch, kursiv in Anführungszeichen. */
  quote?: string;
  stats?: InspectStat[];
  footer?: ReactNode;
  /**
   * Eigene Darstellung des ganzen Inhalts (z. B. die Karte im Rahmen des Spiels, #437). Ersetzt Bild,
   * Titel, Werte und Text der Standardansicht; die übrigen Felder bleiben die Beschreibung (Titel als
   * Name des Fensters, Tests, Spiele ohne eigene Darstellung). Nur aus der Sicht, nichts Verdecktes.
   */
  body?: ReactNode;
  /**
   * Nur mit `body`: ohne Fensterrahmen und ohne Knopf „Schließen“ – die eigene Darstellung steht frei auf dem
   * abgedunkelten Grund, Antippen schließt sie (Drachenspiel-Karte, 15.11.2026). Escape und Tippen daneben auch.
   */
  bare?: boolean;
}

/** Inhalt oder eine Funktion, die ihn erst beim Ansehen baut (spart Arbeit bei vielen Karten). */
export type InspectSource = InspectContent | (() => InspectContent | undefined) | undefined;

export type InspectExtraProps = HTMLAttributes<HTMLElement> & { [data: `data-${string}`]: string | undefined };

export interface InspectOptions {
  /** `false`: kein Aufpoppen beim Überfahren (lange drücken, Rechtsklick und „i“ bleiben). */
  hover?: boolean;
  /** Wird aufgerufen, bevor das Fenster aufgeht (z. B. ein begonnenes Ziehen abbrechen). */
  onOpen?: () => void;
}

export interface InspectApi {
  /** Eigenschaften für ein Element, das angesehen werden kann; `extra` wird zuerst aufgerufen. Kein Hook. */
  props: (source: InspectSource, extra?: InspectExtraProps, options?: InspectOptions) => InspectExtraProps;
  /** Fenster von Hand öffnen; `from` bekommt beim Schließen den Fokus zurück. */
  open: (content: InspectContent, from?: HTMLElement | null) => void;
  close: () => void;
  /** Öffnet das Fenster des Elements unter dem Mauszeiger (Taste „i“); `false`, wenn keins darunter liegt. */
  openHovered: () => boolean;
}

export const INSPECT_HOVER_DELAY_MS = 300;
/** Ereignis am Fenster, wenn das Fenster der Großansicht aufgeht. */
export const INSPECT_OPEN_EVENT = 'bub-inspect-open';
export const INSPECT_PRESS_MS = 450;
const MOVE_TOLERANCE_PX = 8;
/** Unterhalb dieser Fensterbreite gibt es nur das Fenster, keine schwebende Ansicht. */
export const INSPECT_FLOAT_MIN_WIDTH = 900;

const NOOP_API: InspectApi = {
  props: (_source, extra = {}) => extra,
  open: () => undefined,
  close: () => undefined,
  openHovered: () => false,
};

const InspectContext = createContext<InspectApi | null>(null);

const resolveSource = (source: InspectSource): InspectContent | undefined => (typeof source === 'function' ? source() : source);

function floatAllowed(): boolean {
  return typeof window !== 'undefined' && window.innerWidth >= INSPECT_FLOAT_MIN_WIDTH;
}

function finePointer(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false);
}

/** Die Großansicht der Elemente darunter. Mehrere Provider dürfen ineinander liegen; der innerste gilt. */
export function CardInspectProvider({ children }: { children: ReactNode }) {
  const [float, setFloat] = useState<{ content: InspectContent; rect: DOMRect } | null>(null);
  const [dialog, setDialog] = useState<{ content: InspectContent; from: HTMLElement | null } | null>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const stopPress = useRef<(() => void) | null>(null);
  /** Fokus kehrt nach dem Schließen zurück: dann nicht gleich wieder schweben. */
  const quietFocus = useRef(false);
  /** Elemente mit Großansicht unter dem Mauszeiger, das innerste zuletzt (für die Taste „i“, #557). */
  const hovered = useRef<{ el: HTMLElement; source: InspectSource; options: InspectOptions }[]>([]);

  const api = useMemo<InspectApi>(() => {
    const hideFloat = () => {
      window.clearTimeout(hoverTimer.current);
      setFloat(null);
    };
    const openWith = (content: InspectContent | undefined, from: HTMLElement | null, options?: InspectOptions) => {
      if (!content) return;
      hideFloat();
      options?.onOpen?.();
      // Ein laufender Druck zum Ziehen (usePointerDrag) bricht ab, sonst spielte das Loslassen die Karte aus.
      window.dispatchEvent(new CustomEvent(INSPECT_OPEN_EVENT));
      setDialog({ content, from });
    };
    const showFloat = (source: InspectSource, el: HTMLElement, delay: number) => {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = window.setTimeout(() => {
        if (!el.isConnected) return;
        const content = resolveSource(source);
        if (content) setFloat({ content, rect: el.getBoundingClientRect() });
      }, delay);
    };
    const startPress = (event: ReactPointerEvent<HTMLElement>, source: InspectSource, options?: InspectOptions) => {
      stopPress.current?.();
      const el = event.currentTarget;
      const { clientX, clientY, pointerId } = event;
      const mine = (e: PointerEvent) => e.pointerId === pointerId;
      const stop = () => {
        window.clearTimeout(timer);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onEnd);
        window.removeEventListener('pointercancel', onEnd);
        stopPress.current = null;
      };
      const onMove = (e: PointerEvent) => {
        if (mine(e) && Math.hypot(e.clientX - clientX, e.clientY - clientY) > MOVE_TOLERANCE_PX) stop();
      };
      const onEnd = (e: PointerEvent) => {
        if (mine(e)) stop();
      };
      const timer = window.setTimeout(() => {
        stop();
        // Der Klick nach dem Loslassen darf die Karte nicht ausspielen.
        const swallow = (click: MouseEvent) => {
          click.stopPropagation();
          click.preventDefault();
        };
        window.addEventListener('click', swallow, true);
        const release = (e: PointerEvent) => {
          if (!mine(e)) return;
          window.removeEventListener('pointerup', release);
          window.removeEventListener('pointercancel', release);
          window.setTimeout(() => window.removeEventListener('click', swallow, true), 50);
        };
        window.addEventListener('pointerup', release);
        window.addEventListener('pointercancel', release);
        openWith(resolveSource(source), el, options);
      }, INSPECT_PRESS_MS);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onEnd);
      window.addEventListener('pointercancel', onEnd);
      stopPress.current = stop;
    };

    return {
      props(source, extra = {}, options = {}) {
        if (!source) return extra;
        return {
          ...extra,
          onPointerEnter: (e) => {
            extra.onPointerEnter?.(e);
            if (e.pointerType === 'mouse') {
              hovered.current = hovered.current.filter((h) => h.el !== e.currentTarget);
              hovered.current.push({ el: e.currentTarget, source, options });
            }
            // e.buttons ≠ 0: Es wird gerade etwas gezogen, dann stört die Ansicht nur.
            if (e.pointerType === 'mouse' && e.buttons === 0 && options.hover !== false && finePointer() && floatAllowed()) showFloat(source, e.currentTarget, INSPECT_HOVER_DELAY_MS);
          },
          onPointerLeave: (e) => {
            extra.onPointerLeave?.(e);
            hovered.current = hovered.current.filter((h) => h.el !== e.currentTarget);
            hideFloat();
          },
          onPointerDown: (e) => {
            extra.onPointerDown?.(e);
            hideFloat();
            if (e.pointerType !== 'mouse' && e.button === 0) startPress(e, source, options);
          },
          onContextMenu: (e) => {
            extra.onContextMenu?.(e);
            if (e.defaultPrevented) return;
            e.preventDefault();
            stopPress.current?.();
            openWith(resolveSource(source), e.currentTarget, options);
          },
          onFocus: (e) => {
            extra.onFocus?.(e);
            if (quietFocus.current) return;
            if (options.hover !== false && floatAllowed() && e.currentTarget.matches(':focus-visible')) showFloat(source, e.currentTarget, 0);
          },
          onBlur: (e) => {
            extra.onBlur?.(e);
            hideFloat();
          },
          onKeyDown: (e) => {
            extra.onKeyDown?.(e);
            if (e.defaultPrevented || e.key !== 'i' || e.altKey || e.ctrlKey || e.metaKey) return;
            e.preventDefault();
            openWith(resolveSource(source), e.currentTarget, options);
          },
        };
      },
      open: (content, from = null) => openWith(content, from),
      close: () => setDialog(null),
      /** Taste „i“ über einem Element unter dem Mauszeiger: öffnet dessen Großansicht. */
      openHovered: () => {
        const entry = [...hovered.current].reverse().find((h) => h.el.isConnected);
        if (!entry) return false;
        const content = resolveSource(entry.source);
        if (!content) return false;
        openWith(content, entry.el, entry.options);
        return true;
      },
    };
  }, []);

  // Taste „i“: Der Mauszeiger gewinnt vor dem Fokus. Aufgefangen vor den Elementen, damit nicht zusätzlich
  // die fokussierte Karte aufgeht; Eingabefelder bleiben unberührt.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'i' || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const target = e.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /^(input|textarea|select)$/i.test(target.tagName))) return;
      if (api.openHovered()) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [api]);

  useEffect(() => {
    const off = () => {
      window.clearTimeout(hoverTimer.current);
      setFloat(null);
    };
    window.addEventListener('scroll', off, true);
    window.addEventListener('blur', off);
    window.addEventListener('pointerdown', off, true);
    return () => {
      window.removeEventListener('scroll', off, true);
      window.removeEventListener('blur', off);
      window.removeEventListener('pointerdown', off, true);
      window.clearTimeout(hoverTimer.current);
      stopPress.current?.();
    };
  }, []);

  const closeDialog = () => {
    const from = dialog?.from;
    setDialog(null);
    if (from?.isConnected) {
      quietFocus.current = true;
      from.focus({ preventScroll: true });
      window.setTimeout(() => (quietFocus.current = false), 0);
    }
  };

  useInputIntent((intent, source) => {
    if (intent === 'cancel' && dialog) {
      closeDialog();
      return true;
    }
    if (intent === 'inspect' && source === 'gamepad' && !dialog) {
      const active = document.activeElement;
      if (active instanceof HTMLElement) {
        active.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', bubbles: true, cancelable: true }));
        return true;
      }
    }
    return false;
  }, 18);

  const portal = typeof document !== 'undefined';
  return (
    <InspectContext.Provider value={api}>
      {children}
      {portal && float && !dialog && createPortal(<InspectFloat content={float.content} rect={float.rect} />, document.fullscreenElement ?? document.body)}
      {portal && dialog && createPortal(<InspectDialog content={dialog.content} onClose={closeDialog} />, document.fullscreenElement ?? document.body)}
    </InspectContext.Provider>
  );
}

/** Die Großansicht des nächsten Providers; ohne Provider tut sie nichts. */
export function useInspect(): InspectApi {
  return useContext(InspectContext) ?? NOOP_API;
}

/** Eigenschaften für ein einzelnes Element (Hook). In Listen `useInspect().props(…)` verwenden. */
export function useInspectProps(source: InspectSource, extra?: InspectExtraProps, options?: InspectOptions): InspectExtraProps {
  return useInspect().props(source, extra, options);
}

function InspectFloat({ content, rect }: { content: InspectContent; rect: DOMRect }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => {
      // Maße ohne die Einblend-Skalierung (offset… statt getBoundingClientRect).
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      const spot = inspectPosition(rect, { width, height }, { width: window.innerWidth, height: window.innerHeight });
      el.style.left = `${spot.left}px`;
      el.style.top = `${spot.top}px`;
      el.dataset.side = spot.side;
      el.style.visibility = 'visible';
    };
    place();
    // Lädt das Bild nach, ändert sich die Höhe: neu ausrichten.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [rect, content]);
  return (
    <div ref={ref} className={`bub-inspect-float ${content.body && content.bare ? 'bub-inspect-bare' : ''}`} role="tooltip" style={{ visibility: 'hidden' }}>
      <InspectBody content={content} />
    </div>
  );
}

function InspectDialog({ content, onClose }: { content: InspectContent; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const bare = Boolean(content.body && content.bare);
  // Nur ein Tippen, das auf der Karte beginnt, schließt sie – nicht das Loslassen nach langem Drücken.
  const downInside = useRef(false);
  useEffect(() => {
    (closeRef.current ?? panelRef.current)?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      className="bub-inspect-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`bub-inspect-panel ${bare ? 'bub-inspect-bare' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={mathToPlain(content.title)}
        tabIndex={bare ? -1 : undefined}
        title={bare ? 'Antippen schließt' : undefined}
        onPointerDown={bare ? () => (downInside.current = true) : undefined}
        onClick={
          bare
            ? () => {
                if (downInside.current) onClose();
                downInside.current = false;
              }
            : undefined
        }
      >
        <InspectBody content={content} onClose={bare ? undefined : onClose} closeRef={closeRef} />
      </div>
    </div>
  );
}

/** Der Inhalt der Großansicht, schwebend wie im Fenster. Ohne DOM darstellbar (Tests). */
export function InspectBody({ content, onClose, closeRef }: { content: InspectContent; onClose?: () => void; closeRef?: RefObject<HTMLButtonElement | null> }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [content.image?.src]);
  const showArt = Boolean(content.image) && !broken;
  if (content.body) {
    return (
      <div className="bub-inspect-body bub-inspect-custom">
        {content.body}
        {onClose && (
          <button ref={closeRef} type="button" className="bub-inspect-close" onClick={onClose}>
            Schließen
          </button>
        )}
      </div>
    );
  }
  return (
    <div className={`bub-inspect-body ${showArt ? 'bub-inspect-has-art' : ''}`}>
      {showArt && content.image ? (
        <InspectArt key={`${content.image.src}|${content.image.largeSrc ?? ''}`} image={content.image} onBroken={() => setBroken(true)} />
      ) : content.emoji ? (
        <span className="bub-inspect-emoji" aria-hidden="true">
          {content.emoji}
        </span>
      ) : null}
      <div className="bub-inspect-info">
        <strong className="bub-inspect-title">{math(content.title)}</strong>
        {content.subtitle && <span className="bub-inspect-subtitle">{content.subtitle}</span>}
        {content.stats && content.stats.length > 0 && (
          <ul className="bub-inspect-stats">
            {content.stats.map((stat) => (
              <li key={stat.label} className="bub-inspect-stat" data-tone={stat.tone ?? 'default'} data-change={stat.change} aria-label={`${stat.label}: ${stat.value}`}>
                <span className="bub-inspect-stat-label" aria-hidden="true">
                  {stat.label}
                </span>
                <span className="bub-inspect-stat-value" aria-hidden="true">
                  {stat.value}
                </span>
              </li>
            ))}
          </ul>
        )}
        {content.lines && content.lines.length > 0 && (
          <div className="bub-inspect-lines">
            {content.lines.map((line, index) => (
              <p key={index}>{math(line)}</p>
            ))}
          </div>
        )}
        {content.keywords && content.keywords.length > 0 && (
          <ul className="bub-inspect-keywords">
            {content.keywords.map((keyword) => (
              <li key={keyword.name}>
                <strong>
                  {keyword.art ? (
                    <>
                      <PaintedIcon name={keyword.art} />{' '}
                    </>
                  ) : keyword.emoji ? (
                    `${keyword.emoji} `
                  ) : (
                    ''
                  )}
                  {keyword.name}:
                </strong>{' '}
                {keyword.text}
              </li>
            ))}
          </ul>
        )}
        {content.quote && <p className="bub-inspect-quote">„{content.quote}“</p>}
        {content.footer}
        {onClose && (
          <button ref={closeRef} type="button" className="bub-inspect-close" onClick={onClose}>
            Schließen
          </button>
        )}
      </div>
    </div>
  );
}

/** Bild der Großansicht: erst die kleine Fassung, nach dem Laden die große; nie breiter als die Datei. */
function InspectArt({ image, onBroken }: { image: InspectImage; onBroken: () => void }) {
  const [src, setSrc] = useState(image.src);
  const [natural, setNatural] = useState<number | null>(null);
  // Ein anderes Bild bekommt einen neuen Baustein (key in InspectBody); hier wird nur die große Fassung vorgeladen.
  useEffect(() => {
    if (!image.largeSrc || typeof Image === 'undefined') return;
    let active = true;
    const large = new Image();
    large.onload = () => {
      if (active) setSrc(image.largeSrc!);
    };
    // Fehlt die große Fassung, bleibt still die kleine stehen.
    large.src = image.largeSrc;
    return () => {
      active = false;
    };
  }, [image.src, image.largeSrc]);
  const style = { '--bub-inspect-aspect': String(image.aspect ?? 3 / 4), ...(natural ? { maxWidth: `${natural}px` } : {}) } as CSSProperties;
  return (
    <img
      className={`bub-inspect-art ${image.round ? 'bub-inspect-art-round' : ''}`}
      src={src}
      alt=""
      decoding="async"
      draggable={false}
      style={style}
      // Liegt das Bild schon im Zwischenspeicher, kommt onLoad vor dem Anhängen des Handlers: dann hier messen.
      ref={(img) => {
        if (img?.complete && img.naturalWidth && natural !== img.naturalWidth) setNatural(img.naturalWidth);
      }}
      onLoad={(event) => setNatural(event.currentTarget.naturalWidth || null)}
      onError={() => (src === image.src ? onBroken() : setSrc(image.src))}
    />
  );
}

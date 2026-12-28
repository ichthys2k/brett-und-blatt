import { CardInspectProvider } from '@brett-und-blatt/ui';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { hudForm, layoutFor, placeWidgets, type HudForm, type HudInsets, type HudPrefs, type HudSpec, type HudWidgetKind, type InputDevice, type PlacedWidget } from './light';
import { useHudPrefs } from './prefsStore';

/*
 * Wurzel des HUD (H1 #1804, Abschnitt 5): legt die Zonen nach `placeWidgets` über die Bühne, stellt die Großansicht
 * (`CardInspectProvider`) und einen Ansage-Bereich (`aria-live="polite"`, höchstens eine Ansage je 500 ms). Die Bausteine
 * bekommen fertige Daten von der Welt; die Wurzel liest den Weltzustand nie und rendert nur bei Größenwechsel neu.
 *
 * H2 (#1805): Die Layout-Einstellung des Geräts (Größe, Linkshänder; `useHudPrefs`) fließt in die Aufstellung, am Fernseher
 * gilt die Aufstellung `tv` (Rand 60 px). `onPlaced` meldet der Welt die Zonen der Touch-Steuerung (Sticks, Daumengruppe),
 * damit `WorldTouchControls` genau dort liegt und nichts vom HUD überdeckt. Die Tastenleiste entfällt bei Fingerbedienung.
 */

export interface HudContextValue {
  form: HudForm;
  /** Zuletzt benutzte Eingabe (Hinweise und Tastenzeichen folgen ihr, Abschnitt 4.3). */
  device: InputDevice;
  /** Lage der Bausteine; fehlt ein Baustein, hatte er keinen Platz. */
  rects: Partial<Record<HudWidgetKind, PlacedWidget>>;
  /** Linkshänder-Aufstellung (gespiegelt). */
  mirrored: boolean;
  /** Größenfaktor der Touch-Steuerung (klein 0,85, mittel 1, groß 1,2). */
  factor: number;
  announce: (text: string) => void;
  /** Ablage für Fenster der Bausteine (Weltmenü, Leuteband; G1 #1966): neben den Zonen, damit Zeiger und Vollbild wirken. */
  portal?: HTMLElement | null;
  /** Die HUD-Beschreibung der Welt und der aktuelle Modus (das Weltmenü erzeugt daraus die Seite „Tasten“, #1964). */
  spec?: HudSpec;
  mode?: string;
}

const HudContext = createContext<HudContextValue>({ form: 'desktop', device: 'mouse', rects: {}, mirrored: false, factor: 1, announce: () => undefined });

/** Was die Welt für ihre Touch-Steuerung braucht (`HudRootProps.onPlaced`). */
export interface HudPlacement {
  form: HudForm;
  mirrored: boolean;
  factor: number;
  prefs: HudPrefs;
  rects: Partial<Record<HudWidgetKind, PlacedWidget>>;
  /** Größe der Bühne, in deren Maßen `rects` liegen (für eigene Knöpfe der Welt, die freien Platz suchen). */
  size?: { width: number; height: number };
}

export function useHud(): HudContextValue {
  return useContext(HudContext);
}

/** Abstand zwischen zwei Ansagen (Abschnitt 4.3). */
export const HUD_ANNOUNCE_GAP_MS = 500;

function readFontScale(): number {
  if (typeof window === 'undefined') return 1;
  const px = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(px) && px > 0 ? px / 16 : 1;
}

function coarsePointer(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);
}

/**
 * Zuletzt benutzte Eingabe als `InputDevice`: `data-input-mode` an `<html>` (Zeiger, Tastatur, Controller aus
 * `packages/ui/src/input`) und die Art des letzten Zeigers (Finger oder Maus).
 */
export function useInputDevice(): InputDevice {
  const [device, setDevice] = useState<InputDevice>(() => (coarsePointer() ? 'touch' : 'mouse'));
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let pointer: 'touch' | 'mouse' = coarsePointer() ? 'touch' : 'mouse';
    const fromMode = () => {
      const mode = document.documentElement.dataset.inputMode;
      setDevice(mode === 'gamepad' ? 'gamepad' : mode === 'keyboard' ? 'keyboard' : pointer);
    };
    const onPointer = (event: PointerEvent) => {
      pointer = event.pointerType === 'touch' || event.pointerType === 'pen' ? 'touch' : 'mouse';
      setDevice(pointer);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      setDevice('keyboard');
    };
    fromMode();
    const observer = new MutationObserver(fromMode);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-input-mode'] });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      observer.disconnect();
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  return device;
}

/** Ansagen mit Mindestabstand: die letzte gewinnt, nichts geht in einer Flut unter. */
function useAnnouncer(): { text: string; announce: (text: string) => void } {
  const [text, setText] = useState('');
  const last = useRef(0);
  const pending = useRef<string | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  const announce = useCallback((next: string) => {
    if (!next) return;
    const now = Date.now();
    const wait = last.current + HUD_ANNOUNCE_GAP_MS - now;
    if (wait <= 0) {
      last.current = now;
      setText(next);
      return;
    }
    pending.current = next;
    if (timer.current !== null) return;
    timer.current = window.setTimeout(() => {
      timer.current = null;
      last.current = Date.now();
      if (pending.current) setText(pending.current);
      pending.current = null;
    }, wait);
  }, []);
  return { text, announce };
}

export interface HudRootProps {
  spec: HudSpec;
  /** Kennung des aktuellen Modus (`HudSpec.modes`). */
  mode: string;
  /** Inhalt je Baustein; nur Bausteine aus `spec.widgets` werden gesetzt. */
  widgets: Partial<Record<HudWidgetKind, ReactNode>>;
  /** Touch-Steuerung der Welt sichtbar: Daumenzonen bleiben frei. */
  touch: boolean;
  /** Sicherheitsrand zusätzlich zu 12 px (z. B. Aussparungen des Geräts). */
  safe?: Partial<HudInsets>;
  /** Daumenknöpfe der Touch-Gruppe (1–3; Standard: `touchActions` des Modus). */
  touchButtons?: number;
  /** Lage der Bausteine nach jeder neuen Aufstellung (Touch-Zonen für `WorldTouchControls`). */
  onPlaced?: (placement: HudPlacement) => void;
  /** Fenster (z. B. `ContainerWindow`); liegen über den Zonen. */
  children?: ReactNode;
  className?: string;
}

export function HudRoot({ spec, mode, widgets, touch, safe, touchButtons, onPlaced, children, className = '' }: HudRootProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, fontScale: 1 });
  const device = useInputDevice();
  const [prefs] = useHudPrefs();
  const { text, announce } = useAnnouncer();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const next = { width: Math.round(el.clientWidth), height: Math.round(el.clientHeight), fontScale: readFontScale() };
      setSize((prev) => (prev.width === next.width && prev.height === next.height && prev.fontScale === next.fontScale ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const hotbar = useMemo(() => {
    const id = spec.modes.find((m) => m.id === mode)?.hotbar;
    return spec.hotbars.find((h) => h.id === id);
  }, [spec, mode]);
  const hotbarSlots = hotbar?.slots.length ?? 9;
  const hotbarWrap = hotbar?.wrap ?? false;
  // Befehlskarte des Modus (H4): Befehle der vollsten Seite und Seitenzahl bestimmen ihre Größe.
  const card = useMemo(() => {
    const id = spec.modes.find((m) => m.id === mode)?.commandCard;
    const def = spec.commandCards?.find((c) => c.id === id) ?? spec.commandCards?.[0];
    return def ? { slots: Math.max(1, ...def.pages.map((p) => p.commands.length)), pages: def.pages.length } : null;
  }, [spec, mode]);
  const buttons = touchButtons ?? Math.max(1, spec.modes.find((m) => m.id === mode)?.touchActions?.length ?? 3);
  // Bei Fingerbedienung keine Tastenleiste (Abschnitt 4.3): ihr Platz bleibt frei.
  const shownWidgets = useMemo(() => (touch || device === 'touch' ? spec.widgets.filter((w) => w !== 'keyLegend') : spec.widgets), [spec.widgets, touch, device]);

  const pointer = device === 'touch' || coarsePointer() ? 'coarse' : device === 'gamepad' ? 'none' : 'fine';
  const form = hudForm(size.width, size.height, pointer);
  const placed = useMemo(() => {
    if (size.width === 0 || size.height === 0) return null;
    return placeWidgets(layoutFor(spec, form), size.width, size.height, safe ?? {}, size.fontScale, {
      widgets: shownWidgets,
      hotbarSlots,
      hotbarWrap,
      touch,
      prefs,
      touchButtons: buttons,
      statusBars: spec.statusBars ?? 1,
      ...(spec.minimapCaption ? { minimapCaption: spec.minimapCaption } : {}),
      ...(card ? { commandSlots: card.slots, commandPages: card.pages } : {}),
    });
  }, [spec, form, size, safe, hotbarSlots, hotbarWrap, touch, shownWidgets, prefs, buttons, card]);

  const rects = useMemo(() => {
    const out: Partial<Record<HudWidgetKind, PlacedWidget>> = {};
    for (const r of placed?.rects ?? []) out[r.widget] = r;
    return out;
  }, [placed]);

  const mirrored = placed?.mirrored ?? false;
  const factor = placed?.factor ?? 1;
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  const value = useMemo<HudContextValue>(() => ({ form, device, rects, mirrored, factor, announce, portal, spec, mode }), [form, device, rects, mirrored, factor, announce, portal, spec, mode]);

  const placedRef = useRef(onPlaced);
  placedRef.current = onPlaced;
  useEffect(() => {
    if (placed) placedRef.current?.({ form: placed.form, mirrored: placed.mirrored, factor: placed.factor, prefs, rects, size: { width: size.width, height: size.height } });
  }, [placed, prefs, rects, size.width, size.height]);

  return (
    <HudContext.Provider value={value}>
      <CardInspectProvider>
        <div ref={ref} className={`hud-root ${className}`.trim()} data-hud-form={form} data-hud-device={device} data-hud-mode={mode} data-hud-touch={touch || device === 'touch' ? '1' : undefined} data-hud-mirrored={mirrored ? '1' : undefined}>
          {(Object.keys(widgets) as HudWidgetKind[]).map((kind) => {
            const rect = rects[kind];
            const content = widgets[kind];
            // Leuteband ohne freien Platz (sehr niedrige Bühne): oben rechts über den übrigen Zonen statt gar nicht (G1 #1966).
            if (!rect && kind === 'people' && content && placed && shownWidgets.includes(kind)) {
              return (
                <div key={kind} className="hud-zone hud-zone-people hud-zone-over" data-hud-zone={kind}>
                  {content}
                </div>
              );
            }
            // Laufleiste ohne freien Platz (844 × 300): oben in der Mitte über den übrigen Zonen (G3 #1968).
            if (!rect && kind === 'run' && content && placed && shownWidgets.includes(kind)) {
              return (
                <div key={kind} className="hud-zone hud-zone-run hud-zone-run-over" data-hud-zone={kind}>
                  {content}
                </div>
              );
            }
            // Infokarte ohne freien Platz (kleinste Bühnen): schmal über dem unteren Drittel in der Mitte, ohne Eingabe (G4 #1969).
            if (!rect && kind === 'info' && content && placed && shownWidgets.includes(kind)) {
              return (
                <div key={kind} className="hud-zone hud-zone-info hud-zone-info-over" data-hud-zone={kind}>
                  {content}
                </div>
              );
            }
            // Questanzeige ohne freien Platz (G5 #1970, nur Welten mit `softWidgets`): schmal unter der Kopfreihe, ohne Eingabe.
            if (!rect && kind === 'goal' && content && placed && shownWidgets.includes(kind) && spec.softWidgets?.includes('goal')) {
              return (
                <div key={kind} className="hud-zone hud-zone-goal hud-zone-goal-over" data-hud-zone={kind}>
                  {content}
                </div>
              );
            }
            if (!rect || !content || !shownWidgets.includes(kind)) return null;
            const style: CSSProperties = { left: rect.x, top: rect.y, width: rect.width, height: rect.height };
            if (rect.slotSize) (style as Record<string, string | number>)['--hud-slot'] = `${rect.slotSize}px`;
            return (
              <div key={kind} className={`hud-zone hud-zone-${kind}`} data-hud-zone={kind} data-hud-grow={kind === 'feed' && rect.y > size.height / 2 ? 'up' : undefined} style={style}>
                {content}
              </div>
            );
          })}
          <div className="hud-sr" aria-live="polite" role="status">
            {text}
          </div>
        </div>
        <div ref={setPortal} className="hud-portal" />
        {children}
      </CardInspectProvider>
    </HudContext.Provider>
  );
}

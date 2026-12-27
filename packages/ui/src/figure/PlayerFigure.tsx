import { applyGait, figureClipFor, figureMount, sampleFigureClip, settlePose, SETTLE_MS, type FigureBone, type FigureClip, type FigureGait, type FigureKey, type FigurePose, type FigureSpec } from '@brett-und-blatt/engine';
import { useEffect, type CSSProperties, useId, useMemo, useRef } from 'react';
import { FIGURE_VIEWS, figureSvg, type FigureView } from './figureSvg';
import { figureReduced } from './calm';
import { gazeOffset, GAZE_MAX } from './gaze';
import { paperClip } from './paperMotion';
import { usePaperTurn } from './usePaperTurn';
import { useFigureIdle } from './useFigureIdle';

/*
 * Spielfigur als Bild (#1579): Kind und Tierbegleiter aus der Beschreibung der Engine, mit Bewegungen (Clips) über die
 * Web Animations API. Jedes Spiel nutzt diese Komponente und sagt nur, welcher Clip laufen soll; dieselben Clips gelten
 * für Kind und Tier. Bei „Bewegung reduzieren“ stehen beide still, außer `force` ist gesetzt.
 */

export interface PlayerFigureProps {
  spec: FigureSpec;
  /** Ausschnitt, Vorgabe Kind und Tier. */
  view?: FigureView;
  /** Breite in px oder CSS-Wert; die Höhe folgt dem Ausschnitt. */
  size?: number | string;
  /** Clip, z. B. `jubeln`; `stehen` läuft als ruhige Schleife. Ein neuer Wert spielt neu ab. */
  clip?: string;
  /** Zählt hoch, um denselben Clip noch einmal abzuspielen. */
  play?: number;
  /** Sitz- oder Fahrzeugart (`sessel`, `sattel`, `boot`, `wagen`, `schulter`, #1585): Ohne ausdrücklichen `clip` spielt die Figur deren Bewegung (`mountedClip`). */
  mount?: string;
  /** Clip endlos wiederholen, z. B. `laufen`, solange die Figur unterwegs ist (#1583). */
  loop?: boolean;
  /** Leerlauf (#1583): Steht die Figur (`clip` = `stehen`), spielt sie ab und zu eine kleine Bewegung. */
  idle?: boolean;
  /** Wer sich bewegt: beide (Vorgabe), nur das Kind oder nur das Tier. */
  who?: 'both' | 'person' | 'pet';
  /** Kind bzw. Tier zeichnen (Vorgabe beide). */
  person?: boolean;
  pet?: boolean;
  /** Abspielgeschwindigkeit (#1585, Stufe B, Tänze im Takt): Vorgabe 1, geklemmt auf 0,5 bis 2, unbrauchbare Werte zählen als 1. */
  rate?: number;
  /** Gangart (#1585, Stufe B, aus `figureGait`): wirkt nur bei Geh- und Lauf-Clips, die als Schleife (`loop`) laufen. */
  gait?: FigureGait;
  /** Auch bei „Bewegung reduzieren“ abspielen (nur auf ausdrücklichen Knopfdruck). */
  force?: boolean;
  label?: string;
  className?: string;
  /** Rückansicht: Die Figur geht vom Betrachter weg. */
  back?: boolean;
  /** Wohin die Figur gewandt ist; −1 spiegelt sie. Ein Wechsel (auch von `back`) klappt die Papierfigur um. */
  facing?: -1 | 1;
  /** Blickrichtung (#1585): -1…1, x nach rechts, y nach unten; die Augen gleiten ein paar Einheiten dorthin. */
  gaze?: { x: number; y: number };
  /** Meldet das Ende eines nicht endlosen Clips. */
  onDone?: () => void;
  /** Meldet die Ereignisse des Clips (z. B. `los`, `landen`, `fuss`) zur richtigen Zeit, für Spielregel und Klang. */
  onEvent?: (name: string) => void;
}

const reduced = figureReduced;

/** Geschwindigkeit des Clips: 0,5 bis 2, bei NaN, 0 oder Negativem 1. */
export function clampFigureRate(rate: number | undefined): number {
  if (rate === undefined || !Number.isFinite(rate) || rate <= 0) return 1;
  return Math.min(2, Math.max(0.5, rate));
}

/** Pause zwischen zwei Lidschlägen (ms) und Dauer des Lidschlags. */
export const BLINK_PAUSE: readonly [number, number] = [3000, 6000];
export const BLINK_MS = 120;

/** Schlüsselbilder eines Gelenks für `Element.animate`. */
export function clipKeyframes(keys: readonly FigureKey[]): Keyframe[] {
  return keys.map((key) => ({
    offset: key.at,
    transform: `translate(${key.x ?? 0}px, ${key.y ?? 0}px) rotate(${key.rot ?? 0}deg) scale(${key.sx ?? 1}, ${key.sy ?? 1})`,
  }));
}

/** Sichtbarkeit als Stufen: an von `from` bis `to`, sonst aus (mit kurzem Ein- und Ausblenden). */
export function showKeyframes(from: number, to: number, rise = 0): Keyframe[] {
  const fade = Math.min(0.04, (to - from) / 4);
  const at = (offset: number, opacity: number, y = 0): Keyframe => ({ offset: Math.min(1, Math.max(0, offset)), opacity, transform: `translate(0px, ${y}px)` });
  const frames = [at(0, from <= 0 ? 1 : 0), at(from, from <= 0 ? 1 : 0), at(from + fade, 1), at(to - fade, 1, -rise), at(to, to >= 1 ? 1 : 0, -rise), at(1, to >= 1 ? 1 : 0, -rise)];
  return frames.filter((frame, i) => i === 0 || (frame.offset as number) >= (frames[i - 1]!.offset as number));
}

/** Name des Clips: Ohne ausdrücklichen Clip (`stehen` ist die Vorgabe) gibt eine Sitz-/Fahrzeugart ihre Bewegung vor. */
export function mountedClip(clip: string, mount: string | undefined, who: 'both' | 'person' | 'pet' = 'both'): string {
  if (mount === undefined || clip !== 'stehen') return clip;
  return figureMount(mount, who === 'pet' ? 'pet' : 'person').clip;
}

/** Der Clip, wie er läuft: als Schleife, wenn `loop` gesetzt ist; die Gangart wirkt nur dann und nur bei Geh-/Lauf-Clips. */
export function playedClip(name: string, loop: boolean, gait?: FigureGait): FigureClip | undefined {
  const named = figureClipFor(name);
  if (!named || !loop) return named;
  const looped = { ...named, loops: Infinity };
  return gait ? applyGait(looped, gait) : looped;
}

/** Anzahl der Zwischenbilder des Nachschwingens. */
const SETTLE_STEPS = 8;
const GROUND: FigurePose = { phase: 0, done: true, bones: {}, face: null, fx: [], hold: null };
const NEAR_REST = 0.05;

/**
 * Nachschwingen (#1585, Stufe B): Schlüsselbilder je Gelenk von der letzten Pose eines einmaligen Clips federnd in die
 * Grundhaltung (`settlePose`, `SETTLE_MS`). Gelenke, die der Clip in Ruhe verlassen hat, fehlen; ohne Auslenkung (Schleife,
 * Clip endet in Ruhe) bleibt die Liste leer.
 */
export function settleTracks(clip: FigureClip): Partial<Record<FigureBone, Keyframe[]>> {
  if (!Number.isFinite(clip.ms * clip.loops)) return {};
  const last = sampleFigureClip(clip, clip.ms * clip.loops);
  const steps = Array.from({ length: SETTLE_STEPS + 1 }, (_, i) => ({ at: i / SETTLE_STEPS, pose: settlePose(last, GROUND, (SETTLE_MS * i) / SETTLE_STEPS) }));
  const tracks: Partial<Record<FigureBone, Keyframe[]>> = {};
  for (const [bone, value] of Object.entries(last.bones) as [FigureBone, NonNullable<FigurePose['bones'][FigureBone]>][]) {
    if (Math.abs(value.rot) + Math.abs(value.x) + Math.abs(value.y) + Math.abs(value.sx - 1) * 10 + Math.abs(value.sy - 1) * 10 < NEAR_REST) continue;
    tracks[bone] = clipKeyframes(steps.map(({ at, pose }) => ({ at, ...pose.bones[bone] })));
  }
  return tracks;
}

/** Spielt das Nachschwingen auf den Gelenk-Gruppen unter `root`; gibt die laufenden Animationen zurück. */
export function settleFigure(root: Element, clip: FigureClip, who: 'both' | 'person' | 'pet' = 'both'): Animation[] {
  const running: Animation[] = [];
  const parts: ['person' | 'pet', FigureClip][] = [];
  if (who !== 'pet') parts.push(['person', clip]);
  if (who !== 'person') parts.push(['pet', figureClipFor(clip.id, 'pet') ?? clip]);
  for (const [owner, played] of parts) {
    for (const [bone, frames] of Object.entries(settleTracks(played))) {
      for (const element of root.querySelectorAll(`[data-who="${owner}"][data-bone="${bone}"]`)) {
        if (animatable(element)) running.push(element.animate(frames, { duration: SETTLE_MS, easing: 'linear' }));
      }
    }
  }
  return running;
}

const animatable = (element: Element): element is Element & { animate: Element['animate'] } => typeof (element as Element & { animate?: unknown }).animate === 'function';

/**
 * Spielt einen Clip auf allen Gelenk-Gruppen unter `root`; gibt die laufenden Animationen zurück. Das Tier spielt den
 * Ersatz des Clips (`FigureClip.pet`), Gesichter, Effekte und Gegenstände gibt es nur beim Kind.
 */
export function playFigureClip(root: Element, clip: FigureClip, who: 'both' | 'person' | 'pet' = 'both'): Animation[] {
  const running: Animation[] = [];
  const timing = { duration: clip.ms, iterations: clip.loops };
  const parts: ['person' | 'pet', FigureClip][] = [];
  if (who !== 'pet') parts.push(['person', clip]);
  if (who !== 'person') parts.push(['pet', figureClipFor(clip.id, 'pet') ?? clip]);
  for (const [owner, played] of parts) {
    for (const [bone, keys] of Object.entries(paperClip(played).tracks)) {
      if (!keys) continue;
      for (const element of root.querySelectorAll(`[data-who="${owner}"][data-bone="${bone}"]`)) {
        if (animatable(element)) running.push(element.animate(clipKeyframes(keys), { duration: played.ms, iterations: played.loops, easing: 'ease-in-out' }));
      }
    }
  }
  if (who === 'pet') return running;
  const show = (selector: string, from: number, to: number, rise = 0) => {
    for (const element of root.querySelectorAll(selector)) if (animatable(element)) running.push(element.animate(showKeyframes(from, to, rise), { ...timing, easing: 'linear' }));
  };
  const faces = [...(clip.face ?? [])].sort((a, b) => a.from - b.from);
  for (const face of faces) show(`[data-face="${face.face}"]`, face.from, face.to);
  if (faces.length > 0) {
    // Das eigene Gesicht verschwindet, solange ein Clip-Gesicht zu sehen ist (eine Animation für alle Fenster).
    const frames: Keyframe[] = [{ offset: 0, opacity: faces[0]!.from <= 0 ? 0 : 1 }];
    for (const face of faces) {
      const fade = Math.min(0.04, (face.to - face.from) / 4);
      frames.push({ offset: face.from, opacity: face.from <= 0 ? 0 : 1 }, { offset: Math.min(1, face.from + fade), opacity: 0 }, { offset: Math.max(0, face.to - fade), opacity: 0 }, { offset: face.to, opacity: face.to >= 1 ? 0 : 1 });
    }
    frames.push({ offset: 1, opacity: faces[faces.length - 1]!.to >= 1 ? 0 : 1 });
    const ordered = frames.filter((frame, i) => i === 0 || (frame.offset as number) >= (frames[i - 1]!.offset as number));
    for (const element of root.querySelectorAll('[data-face="normal"]')) if (animatable(element)) running.push(element.animate(ordered, { ...timing, easing: 'linear' }));
  }
  for (const fx of clip.fx ?? []) show(`[data-fx="${fx.fx}"]`, fx.at, Math.min(1, fx.at + (fx.len ?? 0.3)), 8);
  if (clip.hold) show(`[data-hold="${clip.hold.item}"]`, clip.hold.from, clip.hold.to);
  return running;
}

/** Ruft `onEvent` zu den Ereignissen des Clips auf, je Durchlauf; gibt eine Funktion zum Abbrechen zurück. */
export function scheduleFigureEvents(clip: FigureClip, onEvent: (name: string) => void): () => void {
  const timers: ReturnType<typeof setTimeout>[] = [];
  const events = clip.events ?? [];
  if (events.length === 0) return () => undefined;
  const loops = Number.isFinite(clip.loops) ? clip.loops : 1;
  const plan = (start: number) => {
    for (let loop = 0; loop < loops; loop++) for (const event of events) timers.push(setTimeout(() => onEvent(event.name), start + (loop + event.at) * clip.ms));
  };
  plan(0);
  // Schleifen: jeden Durchlauf neu planen.
  const interval = Number.isFinite(clip.loops) ? undefined : setInterval(() => plan(0), clip.ms);
  return () => {
    for (const timer of timers) clearTimeout(timer);
    if (interval) clearInterval(interval);
  };
}

export function PlayerFigure({ spec, view = 'all', size = 160, clip: wantedClip = 'stehen', mount, play: replay = 0, loop = false, idle = false, who = 'both', person, pet, force, rate, gait, label, className, gaze, back = false, facing = 1, onDone, onEvent }: PlayerFigureProps) {
  const wanted = mountedClip(wantedClip, mount, who);
  const idling = useFigureIdle({ active: idle && wanted === 'stehen', who: who === 'pet' ? 'pet' : 'person' });
  const idleNow = idle && wanted === 'stehen';
  const clip = idleNow ? idling.clip : wanted;
  const play = idleNow ? idling.play : replay;
  const ref = useRef<SVGSVGElement>(null);
  const idPrefix = `fig${useId().replace(/[^a-z0-9]/gi, '')}`;
  // Klein dargestellt wird der Stanzrand breiter, sonst verschwindet er.
  const rim = typeof size === 'number' ? Math.min(1.6, Math.max(1, 90 / size)) : 1;
  const shown = usePaperTurn(ref, back, facing, force);
  const markup = useMemo(() => figureSvg(spec, { person, pet, idPrefix, rim, back: shown.back }), [spec, person, pet, idPrefix, rim, shown.back]);
  const done = useRef(onDone);
  done.current = idleNow ? idling.onDone : onDone;
  const event = useRef(onEvent);
  event.current = onEvent;
  const speed = clampFigureRate(rate);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const runningRef = useRef<Animation[]>([]);
  // Läuft ein Clip schon, ändert eine neue Geschwindigkeit nur das Tempo, ohne neu zu starten.
  useEffect(() => {
    for (const animation of runningRef.current) animation.playbackRate = speed;
  }, [speed]);
  useEffect(() => {
    const root = ref.current;
    const found = playedClip(clip, loop, gait);
    if (!root || !found || (reduced() && !force)) return;
    const running = playFigureClip(root, found, who);
    runningRef.current = running;
    const start = speedRef.current;
    if (start !== 1) for (const animation of running) animation.playbackRate = start;
    const stopEvents = scheduleFigureEvents(start === 1 ? found : { ...found, ms: found.ms / start }, (name) => event.current?.(name));
    let cancelled = false;
    let settling: Animation[] = [];
    if (Number.isFinite(found.loops) && running[0]) {
      running[0].finished.then(
        () => {
          if (cancelled) return;
          if (!reduced()) settling = settleFigure(root, found, who);
          done.current?.();
        },
        () => undefined,
      );
    }
    return () => {
      cancelled = true;
      for (const animation of settling) animation.cancel();
      stopEvents();
      runningRef.current = [];
      for (const animation of running) animation.cancel();
    };
  }, [markup, clip, play, loop, who, force, gait]);
  // Blinzeln: Eine ruhende Figur schließt alle 3–6 s kurz die Augen (das Gesicht `zu` blendet über das normale ein).
  const resting = idle && clip === 'stehen' && !shown.back;
  useEffect(() => {
    const root = ref.current;
    if (!root || !resting || reduced()) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        const shut = [...root.querySelectorAll('[data-face="zu"]')].filter(animatable);
        const open = [...root.querySelectorAll('[data-face="normal"]')].filter(animatable);
        const blink = (elements: Element[], from: number, to: number) => elements.forEach((element) => element.animate([{ opacity: from }, { opacity: from }, { opacity: to }, { opacity: to }, { opacity: from }], { duration: BLINK_MS, easing: 'linear' }));
        blink(shut, 0, 1);
        blink(open, 1, 0);
        // Das Tier hat kein zweites Gesicht: Seine Augen werden kurz zu Strichen.
        for (const element of root.querySelectorAll('[data-eyes="pet"]')) if (animatable(element)) element.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.1)' }, { transform: 'scaleY(.1)' }, { transform: 'scaleY(1)' }], { duration: BLINK_MS, easing: 'linear' });
        next();
      }, BLINK_PAUSE[0] + Math.random() * (BLINK_PAUSE[1] - BLINK_PAUSE[0]));
    };
    next();
    return () => clearTimeout(timer);
  }, [markup, resting]);
  // Blick zum Ziel: CSS-Variablen am Bild, die eigene Gruppe `data-gaze` um die Augen verschiebt sich per CSS-Transform
  // (kein Konflikt mit Blinzeln und Clips, kein Neuzeichnen). Bei „Weniger Bewegung“ ohne Gleiten.
  const look = gazeOffset(gaze && shown.facing < 0 ? { x: -gaze.x, y: gaze.y } : gaze, 1);
  const gazeStyle = gaze
    ? ({ '--gaze-x': look.x, '--gaze-y': look.y, '--gaze-person': GAZE_MAX.person, '--gaze-pet': GAZE_MAX.pet, '--gaze-ms': reduced() ? '0ms' : '150ms' } as CSSProperties)
    : undefined;
  const box = FIGURE_VIEWS[view];
  const [, , w, h] = box.split(' ').map(Number);
  return (
    <svg
      ref={ref}
      className={className}
      viewBox={box}
      width={size}
      // Nahansichten (Kopf, Körper, Füße) zeigen nur ihren Ausschnitt; in den anderen darf ein Sprung hinausragen.
      style={{ ...gazeStyle, transform: shown.facing < 0 ? 'scaleX(-1)' : undefined, aspectRatio: `${w} / ${h}`, height: 'auto', overflow: ['head', 'face', 'body', 'feet', 'petHead'].includes(view) ? 'hidden' : 'visible' }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      // Nur aus der geprüften Beschreibung erzeugt (Formen aus Positivlisten, Farben aus festen Paletten).
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

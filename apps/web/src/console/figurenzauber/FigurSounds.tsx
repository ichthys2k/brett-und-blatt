/*
 * Spielt die Klänge aus `sounds.ts` ab und zeigt zu jedem, der einen Ort hat, einen Hinweis am Bildschirmrand (Richtung und
 * Text), damit es auch ohne Ton geht. Lautstärke und „Ton aus“ kommen vom gemeinsamen `sound`; beim Verlassen verstummt
 * alles, bei verborgenem Reiter auch.
 */
import type { CharacterMotionState } from '@brett-und-blatt/physik3d';
import { liftUp, type FzMap, type FzView, type Vec3 } from '@brett-und-blatt/world-figurenzauber';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { RoomConnection } from '../../lib/online';
import { sound } from '../../lib/sound';
import { FIGUR_SOUNDS, GLIDE_LOOP, SOUNDS, cueEvent, directionName, distanceName, effectEvent, hear, sector, timeEvent, timedOpen, viewEvents, walkEvent, type FigurEvent, type SoundKind, type Walker } from './sounds';

const TICK_MS = 100;
const HINT_MS = 2600;
const STEP_HINT_MS = 900;
const MAX_HINTS = 4;
/** Höchstens so viele Figuren hört man zugleich gehen. */
const MAX_WALKERS = 3;

export interface Hint {
  key: string;
  kind: SoundKind;
  at: Vec3;
  until: number;
}

export interface FigurSoundsProps {
  connection: RoomConnection;
  view: FzView | null;
  map: FzMap;
  offsetRef: RefObject<number>;
  /** Wo man steht und wohin die Kamera schaut. */
  poseRef: RefObject<{ pos: readonly number[] }>;
  cameraRef: RefObject<{ yaw: number }>;
  physicsRef: RefObject<CharacterMotionState | null>;
  remotes: RefObject<Map<string, { clip: string; ref: RefObject<{ pos: readonly number[] }> }>>;
  onNotice: (text: string) => void;
}

export function useFigurSounds(props: FigurSoundsProps): Hint[] {
  const latest = useRef(props);
  latest.current = props;
  const [hints, setHints] = useState<Hint[]>([]);
  const abort = useRef<AbortController | null>(null);
  const own = useRef(false);
  const counter = useRef(0);

  const play = useCallback((event: FigurEvent, source?: string, mine = false) => {
    const { poseRef, cameraRef, onNotice } = latest.current;
    const { kind, at, delay = 0 } = event;
    const def = SOUNDS[kind];
    const signal = abort.current?.signal;
    let volume = 0.8;
    let pan = 0;
    if (at) {
      const [x = 0, y = 0, z = 0] = poseRef.current.pos;
      const h = hear(kind, at, [x, y, z], cameraRef.current.yaw);
      if (h.volume <= 0) return;
      volume = h.volume;
      pan = h.pan;
      // Was man selbst tut, braucht keinen Richtungshinweis.
      if (!mine && !(kind === 'seal' && h.dist < 3)) {
        const key = source ?? `${kind}-${(counter.current += 1)}`;
        const hint: Hint = { key, kind, at, until: Date.now() + delay * 1000 + (kind === 'step' ? STEP_HINT_MS : HINT_MS) };
        // Schritte weichen allem anderen.
        setHints((list) => [...list.filter((o) => o.key !== key), hint].sort((a, b) => Number(a.kind === 'step') - Number(b.kind === 'step')).slice(-MAX_HINTS * 2));
      }
    } else if (def.text) onNotice(def.text);
    def.sounds.forEach((name, i) => sound.play(name, { volume, pan, delay: delay + i * 0.15, signal }));
  }, []);

  const { connection, view, map } = props;

  useEffect(() => {
    const controller = new AbortController();
    abort.current = controller;
    sound.preload([...FIGUR_SOUNDS, GLIDE_LOOP]);
    const off = connection.onFigur((m) => {
      if (m.result) {
        const { act, ok } = m.result;
        if (!ok) play({ kind: 'rejected' });
        else if (act === 'pickup') play({ kind: 'pickup' });
        // Die Antwort kommt vor der Wirkung: Die nächste ist die eigene.
        else if (act === 'touch' || act === 'card' || act === 'lantern') own.current = true;
      }
      if (m.effect) {
        play(effectEvent(m.effect), undefined, own.current);
        own.current = false;
      }
      if (m.cue) play(cueEvent(m.cue));
    });
    const hush = () => {
      if (document.hidden) sound.setLoop(GLIDE_LOOP, 0);
    };
    document.addEventListener('visibilitychange', hush);
    return () => {
      off();
      controller.abort();
      sound.setLoop(GLIDE_LOOP, 0);
      document.removeEventListener('visibilitychange', hush);
    };
  }, [connection, play]);

  const previous = useRef<FzView | null>(null);
  useEffect(() => {
    if (!view) return;
    for (const event of viewEvents(previous.current, view, map)) play(event);
    previous.current = view;
  }, [view, map, play]);

  useEffect(() => {
    const walkers = new Map<string, Walker>();
    let left: number | null = null;
    const lifts = new Map<string, boolean>();
    const gates = new Map<string, boolean>();
    let flew = false;
    const timer = window.setInterval(() => {
      const { view: v, remotes, poseRef, physicsRef, offsetRef } = latest.current;
      const now = Date.now();
      setHints((list) => (list.some((h) => h.until <= now) ? list.filter((h) => h.until > now) : list.length ? [...list] : list));

      const running = !!v && v.phase !== 'waiting';
      const next = v?.phase === 'play' && v.until ? v.until - (now + offsetRef.current) : null;
      const warning = next === null ? null : timeEvent(left, next);
      left = next;
      if (warning) play(warning);

      // Der Aufzug ist beim Anfahren zu hören.
      for (const l of latest.current.map.lifts ?? []) {
        const up = liftUp(l.periodMs, v?.dark, now + offsetRef.current);
        if (lifts.get(l.id) !== undefined && lifts.get(l.id) !== up) play({ kind: 'lift', at: [l.box.x, l.box.y, l.box.z] });
        lifts.set(l.id, up);
      }

      // Das Fallgatter rasselt bei jeder Fahrt, hinauf wie hinunter.
      for (const d of latest.current.map.doors ?? []) {
        if (!d.timer) continue;
        const open = timedOpen(d.timer, now + offsetRef.current);
        if (gates.get(d.id) !== undefined && gates.get(d.id) !== open && v?.phase === 'play') play({ kind: 'portcullis', at: [d.box.x, d.box.y, d.box.z] });
        gates.set(d.id, open);
      }

      const glide = physicsRef.current?.glide;
      const flying = !document.hidden && glide?.mode === 'glide' && !(running && v.you.state !== 'alive');
      // Der eigene Schirm knallt auf, ohne Hinweistext.
      if (flying && !flew) sound.play('fz-gleitschirm', { volume: 0.6, signal: abort.current?.signal });
      flew = flying;
      sound.setLoop(GLIDE_LOOP, flying ? 0.35 : 0);

      const alive = running ? new Set(v.players.filter((p) => p.state === 'alive').map((p) => p.id)) : null;
      const [x = 0, , z = 0] = poseRef.current.pos;
      const steps: { id: string; pos: Vec3; kind: 'step' | 'glide' }[] = [];
      for (const [id, r] of remotes.current) {
        if (id === v?.you.id || (alive && !alive.has(id))) {
          walkers.delete(id);
          continue;
        }
        const [px = 0, py = 0, pz = 0] = r.ref.current.pos;
        const kind = walkEvent(walkers, id, [px, py, pz], r.clip);
        if (kind) steps.push({ id, pos: [px, py, pz], kind });
      }
      steps.sort((a, b) => Math.hypot(a.pos[0] - x, a.pos[2] - z) - Math.hypot(b.pos[0] - x, b.pos[2] - z));
      for (const s of steps.slice(0, MAX_WALKERS)) play({ kind: s.kind, at: s.pos }, `${s.kind}-${s.id}`);
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [play]);

  return hints;
}

/** Richtungsanzeiger am Bildschirmrand, in Achteln zur Blickrichtung. */
export function Hinweise({ hints, poseRef, cameraRef }: { hints: readonly Hint[] } & Pick<FigurSoundsProps, 'poseRef' | 'cameraRef'>) {
  const [x = 0, y = 0, z = 0] = poseRef.current.pos;
  const used = new Map<number, number>();
  const shown: { hint: Hint; at: number; row: number; text: string }[] = [];
  // Neueres zuerst, Schritte zuletzt; je Richtung nur ein Schritt-Hinweis.
  for (const hint of [...hints].reverse().sort((a, b) => Number(a.kind === 'step') - Number(b.kind === 'step'))) {
    if (shown.length >= MAX_HINTS) break;
    const h = hear(hint.kind, hint.at, [x, y, z], cameraRef.current.yaw);
    const at = sector(h.angle);
    if (hint.kind === 'step' && shown.some((s) => s.hint.kind === 'step' && s.at === at)) continue;
    const row = used.get(at) ?? 0;
    used.set(at, row + 1);
    shown.push({ hint, at, row, text: `${SOUNDS[hint.kind].text} · ${directionName(h.angle)}, ${distanceName(h.dist)}` });
  }
  return (
    <div className="fzb-hints" role="status" aria-live="polite">
      {shown.map(({ hint, at, row, text }) => {
        const angle = (at * Math.PI) / 4;
        return (
          <div
            key={hint.key}
            className={hint.kind === 'step' ? 'fzb-hint fzb-hint-quiet' : 'fzb-hint'}
            data-fzb-hint={hint.kind}
            aria-hidden={hint.kind === 'step' || undefined}
            // Seitlich mit der Außenkante verankert, damit auf schmalen Geräten nichts abgeschnitten wird.
            style={{ left: `${50 + Math.sin(angle) * 46}%`, top: `${48 - Math.cos(angle) * 26}%`, marginTop: `${row * 2.2}rem`, transform: `translate(${-50 - Math.sin(angle) * 50}%, -50%)` }}
          >
            <span className="fzb-hint-arrow" style={{ transform: `rotate(${at * 45}deg)` }} aria-hidden="true">
              ▲
            </span>
            {text}
          </div>
        );
      })}
    </div>
  );
}

/*
 * Eigene Stube (#1123): Eine Tür im Schankraum führt in einen eigenen **privaten** Raum (eigener Code, auf diesem
 * Gerät gemerkt). Dort steht ein Pokalregal mit den Pokalen und Stempeln aus dem gekoppelten Pass. Freunde kommen per
 * Raumcode oder klopfen an (#1120). Wer zu Besuch ist, bekommt das Regal der Gastgeberin über den verlässlichen
 * Datenkanal („ereignis“, #1121) – nur Spielname, Bild, Datum und Stempel, nichts Geheimes.
 *
 * Hier: Lage von Tür und Regal, Nachricht und Zeilen als reine Rechnung, dazu ein kleiner Speicher.
 */
import { ROOM, type Vec3 } from './world';
import type { VrPass } from './vr-pass';

/** Tür an der vorderen Wand zwischen Leinwand und Kisten; Blick in den Raum (−z). */
export const STUBE_DOOR = { position: [2.65, 1.05, ROOM.halfZ - 0.03] as Vec3, yaw: Math.PI, width: 0.9, height: 2.1 };
/** Pokalregal in der Stube: an der vorderen Wand neben dem Fenster (wie die Turnier-Leinwand, die es dort nicht gibt). */
export const STUBE_SHELF = { position: [0.9, 1.6, ROOM.halfZ - 0.03] as Vec3, yaw: Math.PI, width: 1.6, height: 1.2 };
/** So viele Pokale und Stempel zeigt das Regal. */
export const SHELF_TROPHIES = 8;
export const SHELF_STAMPS = 12;

export interface Showcase {
  name: string;
  avatar: string;
  trophies: { game: string; emoji: string; at: number; cert?: string }[];
  stamps: { icon: string; name: string }[];
}

/** Was das Regal aus dem Pass zeigt. */
export function showcaseOf(pass: VrPass): Showcase {
  return {
    name: pass.name,
    avatar: pass.avatar,
    trophies: pass.trophies.slice(0, SHELF_TROPHIES).map((t) => ({ game: t.game, emoji: t.emoji, at: t.at, ...(t.cert ? { cert: t.cert } : {}) })),
    stamps: pass.stamps.slice(0, SHELF_STAMPS),
  };
}

export const encodeShowcase = (s: Showcase): string => JSON.stringify({ t: 'stube', s });

const clean = (v: unknown, max: number, fallback: string) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max) || fallback : fallback);

/** Fremde Nachricht prüfen; null, wenn es keine Stube ist oder sie nicht passt. */
export function decodeShowcase(text: string): Showcase | null {
  if (text.length > 8000) return null;
  let data: { t?: unknown; s?: Record<string, unknown> };
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || data.t !== 'stube' || !data.s || typeof data.s !== 'object') return null;
  const s = data.s;
  const trophies = (Array.isArray(s.trophies) ? s.trophies : []).slice(0, SHELF_TROPHIES).flatMap((t) => {
    const x = t as Record<string, unknown>;
    return x && typeof x.at === 'number' && Number.isFinite(x.at) ? [{ game: clean(x.game, 40, 'Spiel'), emoji: clean(x.emoji, 8, '🏆'), at: x.at, ...(x.cert === 'turnier' || x.cert === 'schwer' ? { cert: x.cert } : {}) }] : [];
  });
  const stamps = (Array.isArray(s.stamps) ? s.stamps : []).slice(0, SHELF_STAMPS).flatMap((x) => {
    const y = x as Record<string, unknown>;
    return y && typeof y.name === 'string' ? [{ icon: clean(y.icon, 8, '⭐'), name: clean(y.name, 40, 'Stempel') }] : [];
  });
  return { name: clean(s.name, 24, 'Gast'), avatar: clean(s.avatar, 8, '🙂'), trophies, stamps };
}

/** Kurzes Datum „2.12.“. */
const day = (at: number) => {
  const d = new Date(at);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
};

/** Zeilen des Regals (Überschrift zuerst). */
export function shelfLines(s: Showcase): string[] {
  const lines = [`🏆 Stube von ${s.avatar} ${s.name}`];
  if (s.trophies.length === 0) lines.push('', 'Noch keine Pokale – gewinnt zusammen eine Partie!');
  else lines.push('', ...s.trophies.map((t) => `${t.emoji} ${t.game}${t.cert === 'turnier' ? ' · Turnier' : t.cert === 'schwer' ? ' · schwerer Bot' : ''} · ${day(t.at)}`));
  if (s.stamps.length > 0) {
    lines.push('', 'Stempel:');
    for (let i = 0; i < s.stamps.length; i += 6) lines.push(s.stamps.slice(i, i + 6).map((x) => x.icon).join(' '));
  }
  return lines;
}

// ---------------------------------------------------------------------------
// Speicher: eigene Stube (Code) und das Regal, das man gerade sieht

const KEY = 'brett-und-blatt-xr:stube';

export interface OwnStube {
  code: string;
  /** Raum, aus dem man durch die Tür gekommen ist (die Tür in der Stube führt dorthin zurück). */
  back?: string;
}

export function loadOwnStube(): OwnStube | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as OwnStube | null;
    return v && typeof v.code === 'string' ? { code: v.code, ...(typeof v.back === 'string' ? { back: v.back } : {}) } : null;
  } catch {
    return null;
  }
}

export function saveOwnStube(stube: OwnStube): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(stube));
  } catch {
    // Speicher gesperrt.
  }
}

type Listener = () => void;

/** Regal im aktuellen Raum: das eigene (in der eigenen Stube) oder das der Gastgeberin (zu Besuch). */
class StubeStore {
  /** Eigenes Regal, solange man in der eigenen Stube ist; geht an alle, die dazukommen. */
  own: Showcase | null = null;
  /** Regale anderer (Absender → Regal); gezeigt wird das der Raumleitung. */
  readonly remote = new Map<string, Showcase>();
  private send: ((text: string, to?: string) => void) | null = null;
  private listeners = new Set<Listener>();

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  connect(send: (text: string, to?: string) => void): void {
    this.send = send;
    if (this.own) send(encodeShowcase(this.own));
  }
  disconnect(send: (text: string, to?: string) => void): void {
    if (this.send !== send) return;
    this.send = null;
    this.remote.clear();
    this.emit();
  }

  /** In der eigenen Stube: Regal setzen und allen zeigen; null beim Verlassen. */
  setOwn(showcase: Showcase | null): void {
    const before = JSON.stringify(this.own);
    this.own = showcase;
    if (showcase && JSON.stringify(showcase) !== before) this.send?.(encodeShowcase(showcase));
    this.emit();
  }

  /** Jemand ist neu verbunden: ihm das eigene Regal zeigen. */
  greet(peer: string): void {
    if (this.own) this.send?.(encodeShowcase(this.own), peer);
  }

  /** Fremde Nachricht; true, wenn sie ein Regal war (dann nicht weiter verteilen). */
  receive(from: string, text: string): boolean {
    if (!text.startsWith('{"t":"stube"')) return false;
    const showcase = decodeShowcase(text);
    if (showcase) {
      this.remote.set(from, showcase);
      this.emit();
    }
    return true;
  }
}

export const stubeStore = new StubeStore();

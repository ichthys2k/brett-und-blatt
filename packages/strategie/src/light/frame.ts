/*
 * Rahmen fürs Netz: Der Host rechnet, alle anderen sehen nur Rahmen. Ein Rahmen trägt jede sichtbare Figur in 12 Byte
 * (100 Figuren ≈ 1,6 KB als base64), dazu packbare Bodenraster. `ActorView` glättet zwischen zwei Rahmen.
 */
import type { TeamId } from './map';

export const FLAG_MOVING = 1;
/** Nass: auf dem Heimweg oder beim Trocknen, nicht wählbar und kein Ziel. */
export const FLAG_WET = 2;
/** Arbeitet, zielt oder wirkt gerade. */
export const FLAG_ACTING = 4;
export const FLAG_SHIELD = 8;
export const FLAG_SLOWED = 16;
/** Gebäude oder festes Ding. */
export const FLAG_BUILDING = 32;
/** Noch im Bau; `extra` ist dann der Fortschritt in Prozent. */
export const FLAG_UNBUILT = 64;
/** Nur aus der Erinnerung gezeigt (liegt gerade im Nebel). */
export const FLAG_REMEMBERED = 128;

export interface ActorRow {
  id: number;
  /** Nummer in der Artenliste des Spiels. */
  kind: number;
  team: TeamId;
  x: number;
  z: number;
  yaw: number;
  /** Trockenheit bzw. Farbkraft 0–1. */
  dry: number;
  flags: number;
  /** Je Art: Traglast, Baufortschritt, Stufe … (0–255). */
  extra: number;
}

const BYTES = 12;
const clampInt = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(v) ? v : 0)));

export function bytesToText(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(s);
}

export function textToBytes(text: string): Uint8Array | null {
  try {
    const s = atob(text);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function packActors(rows: readonly ActorRow[]): string {
  const buf = new Uint8Array(rows.length * BYTES);
  const view = new DataView(buf.buffer);
  rows.forEach((r, i) => {
    const o = i * BYTES;
    view.setUint16(o, clampInt(r.id, 0, 65535));
    view.setUint8(o + 2, clampInt(r.kind, 0, 255));
    view.setUint8(o + 3, r.team);
    view.setInt16(o + 4, clampInt(r.x * 200, -32768, 32767));
    view.setInt16(o + 6, clampInt(r.z * 200, -32768, 32767));
    view.setInt8(o + 8, clampInt((r.yaw / Math.PI) * 127, -127, 127));
    // Aufrunden: Wer noch einen Rest Trockenheit hat, zeigt nie einen leeren Balken.
    view.setUint8(o + 9, clampInt(Math.ceil(Math.max(0, Math.min(1, r.dry)) * 255), 0, 255));
    view.setUint8(o + 10, r.flags & 255);
    view.setUint8(o + 11, clampInt(r.extra, 0, 255));
  });
  return bytesToText(buf);
}

/** Höchstzahl Figuren je Rahmen (Schutz vor kaputten Nachrichten). */
export const MAX_ACTORS = 400;

export function unpackActors(text: unknown): ActorRow[] | null {
  if (typeof text !== 'string' || text.length > 8000) return null;
  const buf = textToBytes(text);
  if (!buf || buf.length % BYTES !== 0 || buf.length / BYTES > MAX_ACTORS) return null;
  const view = new DataView(buf.buffer);
  const out: ActorRow[] = [];
  for (let o = 0; o < buf.length; o += BYTES) {
    const team = view.getUint8(o + 3);
    if (team > 2) return null;
    out.push({
      id: view.getUint16(o),
      kind: view.getUint8(o + 2),
      team: team as TeamId,
      x: view.getInt16(o + 4) / 200,
      z: view.getInt16(o + 6) / 200,
      yaw: (view.getInt8(o + 8) / 127) * Math.PI,
      dry: view.getUint8(o + 9) / 255,
      flags: view.getUint8(o + 10),
      extra: view.getUint8(o + 11),
    });
  }
  return out;
}

/** Packt ein Raster mit Werten 0–3 (Boden, Sicht) in zwei Bit je Feld. */
export function packGrid(grid: Uint8Array): string {
  const out = new Uint8Array(Math.ceil(grid.length / 4));
  for (let i = 0; i < grid.length; i += 1) out[i >> 2]! |= (grid[i]! & 3) << ((i & 3) * 2);
  return bytesToText(out);
}

/** Entpackt in ein vorhandenes Raster; `false` bei falscher Länge. */
export function unpackGrid(text: unknown, into: Uint8Array): boolean {
  if (typeof text !== 'string' || text.length > 8000) return false;
  const buf = textToBytes(text);
  if (!buf || buf.length !== Math.ceil(into.length / 4)) return false;
  for (let i = 0; i < into.length; i += 1) into[i] = (buf[i >> 2]! >> ((i & 3) * 2)) & 3;
  return true;
}

/** Eine Figur, wie Bühne, Karte und Auswahl sie sehen (geglättet, jedes Bild an Ort und Stelle fortgeschrieben). */
export interface ActorView extends ActorRow {
  /** Ziel der Glättung: letzte gemeldete Lage. */
  tx: number;
  tz: number;
  tyaw: number;
  /** Rest-Zeit der Glättung in Sekunden. */
  left: number;
  /** Zeitpunkt (ms) des ersten Auftauchens und der letzten Änderung der Trockenheit (für Aufblitzen). */
  bornMs: number;
  hitMs: number;
  /** Bild-Uhr fürs Watscheln, wächst nur beim Gehen. */
  walk: number;
}

const SNAP = 6;

export class ActorBook {
  readonly byId = new Map<number, ActorView>();
  /** Stabile Liste fürs Zeichnen; dieselbe Reihenfolge wie im letzten Rahmen. */
  list: ActorView[] = [];
  private lastMs = 0;
  private gap = 0.12;

  /** `now` in Millisekunden. Neue Figuren erscheinen am gemeldeten Ort, fehlende verschwinden. */
  apply(rows: readonly ActorRow[], now: number): void {
    if (this.lastMs > 0) {
      const g = (now - this.lastMs) / 1000;
      if (g > 0.005 && g < 1.5) this.gap = this.gap * 0.8 + g * 0.2;
    }
    this.lastMs = now;
    const seen = new Set<number>();
    const next: ActorView[] = [];
    for (const r of rows) {
      seen.add(r.id);
      const old = this.byId.get(r.id);
      if (!old) {
        const v: ActorView = { ...r, tx: r.x, tz: r.z, tyaw: r.yaw, left: 0, bornMs: now, hitMs: 0, walk: (r.id * 0.37) % 6 };
        this.byId.set(r.id, v);
        next.push(v);
        continue;
      }
      if (r.dry < old.dry - 0.004) old.hitMs = now;
      old.kind = r.kind;
      old.team = r.team;
      old.dry = r.dry;
      old.flags = r.flags;
      old.extra = r.extra;
      old.tx = r.x;
      old.tz = r.z;
      old.tyaw = r.yaw;
      if (Math.abs(old.x - r.x) + Math.abs(old.z - r.z) > SNAP) {
        old.x = r.x;
        old.z = r.z;
        old.left = 0;
      } else old.left = this.gap * 1.2;
      next.push(old);
    }
    for (const id of [...this.byId.keys()]) if (!seen.has(id)) this.byId.delete(id);
    this.list = next;
  }

  /** Schreibt die Anzeige um `dt` Sekunden fort. */
  advance(dt: number): void {
    for (const v of this.list) {
      if (v.left > 0) {
        const k = Math.min(1, dt / v.left);
        v.x += (v.tx - v.x) * k;
        v.z += (v.tz - v.z) * k;
        v.left -= dt;
      }
      let d = v.tyaw - v.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      v.yaw += d * Math.min(1, dt * 14);
      if (v.flags & FLAG_MOVING) v.walk += dt;
    }
  }

  clear(): void {
    this.byId.clear();
    this.list = [];
    this.lastMs = 0;
  }
}

/** Ort mit dem meisten Trubel: Figuren beider Teams dicht beieinander zählen mehr als viele eigene (Vorschaubilder, Zuschauen). */
export function busiestSpot(list: readonly ActorRow[], radius = 9): [number, number] | null {
  let best: [number, number] | null = null;
  let top = -1;
  const units = list.filter((a) => a.team !== 0 && !(a.flags & (FLAG_BUILDING | FLAG_WET)));
  for (const a of units) {
    let own = 0;
    let foe = 0;
    for (const b of units) if (Math.hypot(a.x - b.x, a.z - b.z) <= radius) {
      if (b.team === a.team) own += 1;
      else foe += 1;
    }
    const score = own + foe + 4 * Math.min(own, foe);
    if (score > top) {
      top = score;
      best = [a.x, a.z];
    }
  }
  return best;
}

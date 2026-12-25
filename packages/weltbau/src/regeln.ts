import { hasKenneyModel, type KenneyRotY, type KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { winkel } from './raster';
import { istTageszeit, istWetter, istWirkArt, wirkRadius, WIRKUNGEN_MAX, type Wirkung } from './atmosphaere';
import { AUFTRAEGE_MAX, pruefeAuftrag, type WeltAuftrag } from './auftraege';
import { pruefeWesen, WESEN_MAX, type Wesen } from './wesen';
import { flaechenSchluessel, istArt, type Flaeche } from './flaechen';
import { gelaendeLesen } from './gelaende';
import { ALT_MAX, altBauZellen } from './grund';
import { WELT_SEED } from '@brett-und-blatt/world-mutschelbach/grund';
import { LIMITS, leeresBau, type BasisBlocker, type BauGruppe, type BauTeil, type BewegtTeil, type Skala, type WeltBau } from './types';

/*
 * Prüfung und Lesen des Dokuments. Alles, was von außen kommt (Speicher, Datei, Link), geht durch `lesen`: unbekannte
 * Modelle, unsinnige Zahlen und zu viele Teile werden verworfen, nie ausgeführt. Rein, ohne DOM.
 */

function zahl(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function vec(v: unknown): KenneyVec3 | null {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const [x, y, z] = [zahl(v[0]), zahl(v[1]), zahl(v[2])];
  if (x === null || y === null || z === null) return null;
  if (Math.hypot(x, z) > LIMITS.radius || y < LIMITS.yMin || y > LIMITS.yMax) return null;
  return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000, Math.round(z * 1000) / 1000];
}

function rot(v: unknown): KenneyRotY {
  const n = zahl(v);
  if (n === null) return 0;
  return winkel(n);
}

function skala(v: unknown): Skala | undefined | null {
  if (v === undefined) return undefined;
  const lim = (n: number) => n >= LIMITS.scaleMin && n <= LIMITS.scaleMax;
  const n = zahl(v);
  if (n !== null) return lim(n) ? n : null;
  const w = vec3Roh(v);
  return w && w.every(lim) ? w : null;
}

function vec3Roh(v: unknown): KenneyVec3 | null {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const [x, y, z] = [zahl(v[0]), zahl(v[1]), zahl(v[2])];
  return x === null || y === null || z === null ? null : [x, y, z];
}

function text(v: unknown, max = 60): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= max ? v : null;
}

const KENNUNG = /^[A-Za-z0-9:#_-]{1,40}$/;
function kennung(v: unknown): string | null {
  return typeof v === 'string' && KENNUNG.test(v) ? v : null;
}

export interface Gelesen {
  doc: WeltBau;
  /** Anzahl verworfener Einträge (zur Anzeige „n Einträge konnten nicht gelesen werden“). */
  verworfen: number;
}

/** Liest ein Dokument aus beliebigen Daten. Fehlerhaftes ergibt ein leeres Dokument oder weniger Einträge, nie einen Fehler. */
export function lesen(daten: unknown, welt: string, basis: string, hatModell: (kit: string, model: string) => boolean = (kit, model) => hasKenneyModel({ kit, model })): Gelesen {
  const leer = { doc: leeresBau(welt, basis), verworfen: 0 };
  if (typeof daten !== 'object' || daten === null) return leer;
  const o = daten as Record<string, unknown>;
  if (o.v !== 1 || o.welt !== welt) return leer;
  const doc = leeresBau(welt, typeof o.basis === 'string' && o.basis.length <= 60 ? o.basis : basis);
  let verworfen = 0;
  const ids = new Set<string>();

  const neu = Array.isArray(o.neu) ? o.neu : [];
  for (const raw of neu.slice(0, LIMITS.neu + 1)) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const id = kennung(r.id);
    const kit = text(r.kit);
    const model = text(r.model);
    const pos = vec(r.pos);
    const sc = skala(r.scale);
    if (!id || ids.has(id) || !kit || !model || !pos || sc === null || !hatModell(kit, model) || doc.neu.length >= LIMITS.neu) {
      verworfen += 1;
      continue;
    }
    ids.add(id);
    const t: BauTeil = { id, kit, model, pos, rotY: rot(r.rotY) };
    if (sc !== undefined) t.scale = sc;
    if (r.solid === true) t.solid = true;
    const g = kennung(r.gruppe);
    if (g) t.gruppe = g;
    doc.neu.push(t);
  }

  const weg = Array.isArray(o.weg) ? o.weg : [];
  const wegSet = new Set<string>();
  for (const raw of weg.slice(0, LIMITS.weg + 1)) {
    const id = kennung(raw);
    if (id && !wegSet.has(id) && wegSet.size < LIMITS.weg) wegSet.add(id);
    else verworfen += 1;
  }
  doc.weg = [...wegSet];

  const bewegt = Array.isArray(o.bewegt) ? o.bewegt : [];
  const bSet = new Set<string>();
  for (const raw of bewegt.slice(0, LIMITS.bewegt + 1)) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const id = kennung(r.id);
    if (!id || bSet.has(id) || doc.bewegt.length >= LIMITS.bewegt) {
      verworfen += 1;
      continue;
    }
    const b: BewegtTeil = { id };
    if (r.pos !== undefined) {
      const p = vec(r.pos);
      if (!p) {
        verworfen += 1;
        continue;
      }
      b.pos = p;
    }
    if (r.rotY !== undefined) b.rotY = rot(r.rotY);
    if (r.kit !== undefined || r.model !== undefined) {
      const kit = text(r.kit);
      const model = text(r.model);
      if (!kit || !model || !hatModell(kit, model)) {
        verworfen += 1;
        continue;
      }
      b.kit = kit;
      b.model = model;
    }
    if (r.scale !== undefined) {
      const sc = skala(r.scale);
      if (sc === null || sc === undefined) {
        verworfen += 1;
        continue;
      }
      b.scale = sc;
    }
    if (typeof r.solid === 'boolean') b.solid = r.solid;
    bSet.add(id);
    doc.bewegt.push(b);
  }

  const gruppen = Array.isArray(o.gruppen) ? o.gruppen : [];
  const gSet = new Set<string>();
  for (const raw of gruppen.slice(0, LIMITS.gruppen + 1)) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const id = kennung(r.id);
    const name = text(r.name, 40);
    const teile = Array.isArray(r.teile) ? r.teile.map(kennung).filter((x): x is string => x !== null).slice(0, LIMITS.gruppeTeile) : [];
    if (!id || !name || gSet.has(id) || teile.length === 0 || doc.gruppen.length >= LIMITS.gruppen) {
      verworfen += 1;
      continue;
    }
    gSet.add(id);
    const g: BauGruppe = { id, name, teile };
    doc.gruppen.push(g);
  }
  const flaechen = Array.isArray(o.flaechen) ? o.flaechen : [];
  const zellen = new Map<string, Flaeche>();
  for (const raw of flaechen.slice(0, LIMITS.flaechen + 1)) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const c = Array.isArray(r.c) && r.c.length === 2 && r.c.every((n) => Number.isInteger(n) && Math.abs(n as number) <= 999) ? (r.c as [number, number]) : null;
    const d = r.d === 1 || r.d === 2 || r.d === 3 ? r.d : null;
    const s = Number.isInteger(r.s) && (r.s as number) >= 0 && (r.s as number) <= 255 ? (r.s as number) : null;
    if (!c || !istArt(r.a) || d === null || s === null || zellen.size >= LIMITS.flaechen) {
      verworfen += 1;
      continue;
    }
    zellen.set(flaechenSchluessel(c), { c: [c[0], c[1]], a: r.a, d, s });
  }
  if (zellen.size > 0) doc.flaechen = [...zellen.values()];
  if (o.stimmung !== undefined) {
    const s = (o.stimmung ?? {}) as Record<string, unknown>;
    if (istTageszeit(s.zeit) && istWetter(s.wetter)) doc.stimmung = { zeit: s.zeit, wetter: s.wetter };
    else verworfen += 1;
  }
  const wirkungen = new Map<string, Wirkung>();
  for (const raw of (Array.isArray(o.wirkungen) ? o.wirkungen : []).slice(0, WIRKUNGEN_MAX + 1)) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const id = kennung(r.id);
    const p = vec(r.p);
    if (!id || !p || !istWirkArt(r.a) || typeof r.r !== 'number' || !Number.isFinite(r.r) || wirkungen.size >= WIRKUNGEN_MAX) {
      verworfen += 1;
      continue;
    }
    wirkungen.set(id, { id, a: r.a, p: [p[0], p[1], p[2]], r: wirkRadius(r.a, r.r) });
  }
  if (wirkungen.size > 0) doc.wirkungen = [...wirkungen.values()];
  const wesen = new Map<string, Wesen>();
  for (const raw of (Array.isArray(o.wesen) ? o.wesen : []).slice(0, WESEN_MAX + 1)) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const id = kennung(r.id);
    const p = vec(r.p);
    const w = id && p ? pruefeWesen(id, r.a, p, r.r, r.n, r.s) : null;
    if (!w || wesen.size >= WESEN_MAX) {
      verworfen += 1;
      continue;
    }
    wesen.set(w.id, w);
  }
  if (wesen.size > 0) doc.wesen = [...wesen.values()];
  const auftraege = new Map<string, WeltAuftrag>();
  for (const raw of (Array.isArray(o.auftraege) ? o.auftraege : []).slice(0, AUFTRAEGE_MAX + 1)) {
    const q = pruefeAuftrag(raw, istWirkArt);
    if (!q || auftraege.size >= AUFTRAEGE_MAX) {
      verworfen += 1;
      continue;
    }
    auftraege.set(q.id, q);
  }
  if (auftraege.size > 0) doc.auftraege = [...auftraege.values()];
  const g = gelaendeLesen(o.gelaende, LIMITS.radius);
  if (g.doc) doc.gelaende = g.doc;
  verworfen += g.verworfen;
  const zellPaare = (raw: unknown): [number, number][] => {
    const m = new Map<string, [number, number]>();
    for (const c of Array.isArray(raw) ? raw.slice(0, ALT_MAX) : []) {
      if (Array.isArray(c) && c.length === 2 && c.every((n) => Number.isInteger(n) && Math.abs(n as number) <= 999)) m.set(String(c), [c[0] as number, c[1] as number]);
      else verworfen += 1;
    }
    return [...m.values()];
  };
  // Älteres Dokument: einmal festhalten, wo der alte Boden bleiben muss (erst die Echaz, dann der Klimakranz).
  const alt = o.grund === 2 ? zellPaare(o.alt) : welt === 'mutschelbach' ? altBauZellen(doc, WELT_SEED) : [];
  if (alt.length > 0) doc.alt = alt;
  const kranz = o.kranz === 1 ? zellPaare(o.altKranz) : welt === 'mutschelbach' ? altBauZellen(doc, WELT_SEED, 'kranz') : [];
  if (kranz.length > 0) doc.altKranz = kranz;
  return { doc, verworfen };
}

/**
 * Text zum Speichern; höchstens `LIMITS.zeichen` Zeichen, sonst `null` (Oberfläche warnt). Der Bestandsschutz (`alt`,
 * `grund`) zählt nicht mit, damit ein volles älteres Dokument speicherbar bleibt.
 */
export function schreiben(doc: WeltBau): string | null {
  const { alt: _alt, grund: _grund, altKranz: _altKranz, kranz: _kranz, ...rest } = doc;
  return JSON.stringify(rest).length <= LIMITS.zeichen ? JSON.stringify(doc) : null;
}

export function lesenAusText(textInhalt: string, welt: string, basis: string): Gelesen {
  if (textInhalt.length > LIMITS.zeichen + 2 * LIMITS.altZeichen) return { doc: leeresBau(welt, basis), verworfen: 0 };
  try {
    return lesen(JSON.parse(textInhalt) as unknown, welt, basis);
  } catch {
    return { doc: leeresBau(welt, basis), verworfen: 0 };
  }
}

export interface Rechteck {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  name: string;
}

export interface Hinweis {
  art: 'hart' | 'weich';
  text: string;
}

export interface PlatzKontext {
  /** Bauverbotszonen mit Namen (Tore, Wahrzeichen, Spawn …): nur Hinweis, keine Sperre. */
  sperren: readonly Rechteck[];
  blocker: readonly BasisBlocker[];
  radius?: number;
}

/** Hinweise zu einer geplanten Grundfläche (`x0..x1`, `z0..z1` in Metern). Hart = nicht setzen, weich = nur warnen. */
export function platzHinweise(flaeche: { x0: number; z0: number; x1: number; z1: number }, fest: boolean, ctx: PlatzKontext): Hinweis[] {
  const out: Hinweis[] = [];
  const r = ctx.radius ?? LIMITS.radius;
  const ecken = [
    [flaeche.x0, flaeche.z0],
    [flaeche.x1, flaeche.z1],
  ] as const;
  if (ecken.some(([x, z]) => Math.hypot(x, z) > r)) out.push({ art: 'hart', text: 'Außerhalb der Welt.' });
  const schnitt = (a: { x0: number; z0: number; x1: number; z1: number }) => a.x0 < flaeche.x1 && a.x1 > flaeche.x0 && a.z0 < flaeche.z1 && a.z1 > flaeche.z0;
  if (fest) {
    for (const s of ctx.sperren) if (schnitt(s)) out.push({ art: 'weich', text: `Liegt im Bereich „${s.name}“ und kann den Weg versperren.` });
    const ueberlappt = ctx.blocker.some((b) => {
      const ix = Math.min(b.x1, flaeche.x1) - Math.max(b.x0, flaeche.x0);
      const iz = Math.min(b.z1, flaeche.z1) - Math.max(b.z0, flaeche.z0);
      return ix > 0.2 && iz > 0.2;
    });
    if (ueberlappt) out.push({ art: 'weich', text: 'Überschneidet ein festes Teil.' });
  }
  return out;
}

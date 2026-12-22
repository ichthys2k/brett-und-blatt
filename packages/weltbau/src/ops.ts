import type { KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { neueGruppenKennung, neueKennung } from './kennung';
import { drehePunkt } from './raster';
import { LIMITS, type AufgeloestesTeil, type BauGruppe, type BauTeil, type BewegtTeil, type Skala, type TeilSpec, type WeltBau } from './types';

/*
 * Bearbeiten als reine Funktionen auf dem unveränderlichen Dokument. Teile aus dem Dokument werden direkt geändert,
 * erzeugte Teile bekommen einen Eintrag in `bewegt` (oder `weg`). So lässt sich jede Änderung rückgängig machen.
 */

export interface Aenderung {
  pos?: KenneyVec3;
  rotY?: KenneyRotY;
  kit?: string;
  model?: string;
  scale?: Skala;
  solid?: boolean;
}

function y3(p: KenneyVec3): KenneyVec3 {
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return [r(p[0]), r(p[1]), r(p[2])];
}

/** Ändert ein Teil (aus dem Dokument oder erzeugt). Mehrere Änderungen auf einmal: `aendernViele`. */
export function aendern(doc: WeltBau, teil: Pick<AufgeloestesTeil, 'id' | 'neuImDokument'>, a: Aenderung): WeltBau {
  return aendernViele(doc, [[teil, a]]);
}

export function aendernViele(doc: WeltBau, liste: ReadonlyArray<readonly [Pick<AufgeloestesTeil, 'id' | 'neuImDokument'>, Aenderung]>): WeltBau {
  const neu = [...doc.neu];
  const bewegt = [...doc.bewegt];
  for (const [teil, a] of liste) {
    const clean: Aenderung = { ...a };
    if (clean.pos) clean.pos = y3(clean.pos);
    if (teil.neuImDokument) {
      const i = neu.findIndex((t) => t.id === teil.id);
      if (i < 0) continue;
      const alt = neu[i]!;
      const next: BauTeil = { ...alt };
      if (clean.pos) next.pos = clean.pos;
      if (clean.rotY !== undefined) next.rotY = clean.rotY;
      if (clean.kit !== undefined) next.kit = clean.kit;
      if (clean.model !== undefined) next.model = clean.model;
      if (clean.scale !== undefined) next.scale = clean.scale;
      if (clean.solid !== undefined) next.solid = clean.solid;
      neu[i] = next;
    } else {
      const i = bewegt.findIndex((b) => b.id === teil.id);
      if (i >= 0) bewegt[i] = { ...bewegt[i]!, ...clean };
      else bewegt.push({ id: teil.id, ...clean });
    }
  }
  return { ...doc, neu, bewegt: bewegt.slice(0, LIMITS.bewegt) };
}

export interface Gesetzt {
  doc: WeltBau;
  ids: string[];
  /** true, wenn wegen der Obergrenze nichts oder nur ein Teil gesetzt wurde. */
  voll: boolean;
}

/** Fügt Teile hinzu; mit `gruppeName` entsteht eine Gruppe (Haus, Vorlage). */
export function setzen(doc: WeltBau, specs: readonly TeilSpec[], gruppeName?: string): Gesetzt {
  const platz = Math.max(0, LIMITS.neu - doc.neu.length);
  const nehmen = specs.slice(0, platz);
  const gruppeId = gruppeName && nehmen.length > 0 ? neueGruppenKennung(doc) : undefined;
  const neu = [...doc.neu];
  const ids: string[] = [];
  for (const s of nehmen) {
    const id = neueKennung({ neu, gruppen: doc.gruppen, praefix: doc.praefix });
    const t: BauTeil = { id, kit: s.kit, model: s.model, pos: y3(s.pos), rotY: s.rotY };
    if (s.scale !== undefined) t.scale = s.scale;
    if (s.solid) t.solid = true;
    if (gruppeId) t.gruppe = gruppeId;
    neu.push(t);
    ids.push(id);
  }
  const gruppen = gruppeId && doc.gruppen.length < LIMITS.gruppen ? [...doc.gruppen, { id: gruppeId, name: gruppeName!.slice(0, 40), teile: ids.slice(0, LIMITS.gruppeTeile) }] : doc.gruppen;
  return { doc: { ...doc, neu, gruppen }, ids, voll: nehmen.length < specs.length };
}

function ohneKennungen(doc: WeltBau, ids: ReadonlySet<string>): BauGruppe[] {
  return doc.gruppen.map((g) => ({ ...g, teile: g.teile.filter((id) => !ids.has(id)) })).filter((g) => g.teile.length > 0);
}

/** Entfernt Teile: eigene aus dem Dokument, erzeugte über `weg`. */
export function entfernen(doc: WeltBau, sel: readonly Pick<AufgeloestesTeil, 'id' | 'neuImDokument'>[]): WeltBau {
  if (sel.length === 0) return doc;
  const ids = new Set(sel.map((t) => t.id));
  const eigene = new Set(sel.filter((t) => t.neuImDokument).map((t) => t.id));
  const weg = new Set(doc.weg);
  for (const t of sel) if (!t.neuImDokument) weg.add(t.id);
  return {
    ...doc,
    neu: doc.neu.filter((t) => !eigene.has(t.id)),
    weg: [...weg].slice(0, LIMITS.weg),
    bewegt: doc.bewegt.filter((b) => !ids.has(b.id)),
    gruppen: ohneKennungen(doc, ids),
  };
}

export function verschieben(doc: WeltBau, sel: readonly AufgeloestesTeil[], dx: number, dy: number, dz: number): WeltBau {
  if (sel.length === 0 || (dx === 0 && dy === 0 && dz === 0)) return doc;
  return aendernViele(doc, sel.map((t) => [t, { pos: [t.pos[0] + dx, t.pos[1] + dy, t.pos[2] + dz] as KenneyVec3 }] as const));
}

/** Mittelpunkt der Auswahl im Grundriss (Mitte der Positionen). */
export function mitte(sel: readonly AufgeloestesTeil[]): [number, number] {
  if (sel.length === 0) return [0, 0];
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const t of sel) {
    x0 = Math.min(x0, t.pos[0]);
    x1 = Math.max(x1, t.pos[0]);
    z0 = Math.min(z0, t.pos[2]);
    z1 = Math.max(z1, t.pos[2]);
  }
  return [(x0 + x1) / 2, (z0 + z1) / 2];
}

/** Dreht die Auswahl um 90° um ihre Mitte (Positionen und Drehung der Teile). */
export function drehenAuswahl(doc: WeltBau, sel: readonly AufgeloestesTeil[], richtung: 1 | -1 = 1, um?: readonly [number, number]): WeltBau {
  if (sel.length === 0) return doc;
  const [cx, cz] = um ?? mitte(sel);
  return aendernViele(
    doc,
    sel.map((t) => {
      const [x, z] = drehePunkt(t.pos[0], t.pos[2], cx, cz, richtung);
      const rotY = ((((t.rotY ?? 0) + 90 * richtung) % 360) + 360) % 360;
      return [t, { pos: [x, t.pos[1], z] as KenneyVec3, rotY: rotY as KenneyRotY }] as const;
    }),
  );
}

function skalaMal(s: Skala | undefined, f: number): Skala {
  const lim = (v: number) => Math.min(LIMITS.scaleMax, Math.max(LIMITS.scaleMin, Math.round(v * 1000) / 1000));
  if (s === undefined) return lim(f);
  return typeof s === 'number' ? lim(s * f) : [lim(s[0] * f), lim(s[1] * f), lim(s[2] * f)];
}

export function skalieren(doc: WeltBau, sel: readonly AufgeloestesTeil[], faktor: number): WeltBau {
  if (sel.length === 0 || faktor <= 0) return doc;
  return aendernViele(doc, sel.map((t) => [t, { scale: skalaMal(t.scale, faktor) }] as const));
}

export function ersetzenModell(doc: WeltBau, sel: readonly AufgeloestesTeil[], kit: string, model: string): WeltBau {
  if (sel.length === 0) return doc;
  return aendernViele(doc, sel.map((t) => [t, { kit, model }] as const));
}

/** Kopiert die Auswahl (erzeugte wie eigene Teile) mit Versatz; die Kopien sind neue Teile des Dokuments. */
export function duplizieren(doc: WeltBau, sel: readonly AufgeloestesTeil[], dx: number, dz: number): Gesetzt {
  const specs: TeilSpec[] = sel.map((t) => {
    const s: TeilSpec = { kit: t.kit, model: t.model, pos: [t.pos[0] + dx, t.pos[1], t.pos[2] + dz], rotY: t.rotY ?? 0 };
    if (t.scale !== undefined) s.scale = t.scale;
    if (t.solid) s.solid = true;
    return s;
  });
  return setzen(doc, specs);
}

/** Fasst vorhandene Teile zu einer Gruppe zusammen (ersetzt frühere Gruppenzugehörigkeit). */
export function gruppieren(doc: WeltBau, sel: readonly Pick<AufgeloestesTeil, 'id' | 'neuImDokument'>[], name: string): WeltBau {
  if (sel.length < 2 || doc.gruppen.length >= LIMITS.gruppen) return doc;
  const ids = new Set(sel.map((t) => t.id));
  const id = neueGruppenKennung(doc);
  const neu = doc.neu.map((t) => (ids.has(t.id) ? { ...t, gruppe: id } : t));
  const gruppen = [...ohneKennungen(doc, ids), { id, name: name.slice(0, 40) || 'Gruppe', teile: [...ids].slice(0, LIMITS.gruppeTeile) }];
  return { ...doc, neu, gruppen };
}

export function aufloesen(doc: WeltBau, gruppeId: string): WeltBau {
  const neu = doc.neu.map((t) => {
    if (t.gruppe !== gruppeId) return t;
    const rest = { ...t };
    delete rest.gruppe;
    return rest;
  });
  return { ...doc, gruppen: doc.gruppen.filter((g) => g.id !== gruppeId), neu };
}

/** Erzeugte Bauwerke: alle Teile mit gleicher Herkunft gehören zusammen (Bürgerhaus, Burg, Kirche, Torturm). */
const BAUWERKE = /^(haus-\d+|haus-neu-[a-z0-9-]+|fuell-haus-[a-z0-9-]+|gasthaus|schachturm|achalm|marienkirche|tuebinger-tor|nordtor|gartentor)$/;

export function istBauwerk(from: string): boolean {
  return BAUWERKE.test(from);
}

/** Alle Mitglieder der Gruppe, zu der `teil` gehört (eigene Gruppe oder erzeugtes Bauwerk), sonst nur das Teil. */
export function gruppeVon(doc: WeltBau, teile: readonly AufgeloestesTeil[], teil: AufgeloestesTeil): AufgeloestesTeil[] {
  const g = doc.gruppen.find((x) => x.teile.includes(teil.id));
  if (g) {
    const set = new Set(g.teile);
    return teile.filter((t) => set.has(t.id));
  }
  if (!teil.neuImDokument && istBauwerk(teil.from)) return teile.filter((t) => !t.neuImDokument && t.from === teil.from);
  return [teil];
}

/** Stellt erzeugte Teile wieder her (nimmt `weg` und `bewegt` zurück). Teile aus dem Dokument bleiben, wie sie sind. */
export function zuruecksetzen(doc: WeltBau, ids: readonly string[]): WeltBau {
  const set = new Set(ids);
  return { ...doc, weg: doc.weg.filter((i) => !set.has(i)), bewegt: doc.bewegt.filter((b: BewegtTeil) => !set.has(b.id)) };
}

export function allesZuruecksetzen(doc: WeltBau): WeltBau {
  return { ...doc, neu: [], weg: [], bewegt: [], gruppen: [] };
}

import { geberVon } from '@brett-und-blatt/figur3d/geber';
import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, SRGBColorSpace, Vector3, type Group, type Mesh } from 'three';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { aktiveStellen, fuhre, GEBER, ladung, mengeText, stammLaenge, stammReihe, type AuftragsBau, type Lage } from '../auftraege';
import type { AuftragsBestimmung, AuftragsSack } from '../auftragsDaten';
import { RASTPLAETZE } from '../parcours';
import { WASSER_Y } from '../relief';
import type { Welt } from '../welt';
import type { Stelle } from '../geschichtsort';
import { istHandgriff } from '../handgriffe';
import { klotzFigur } from './figurenKloetze';
import { GeberFigur3D } from './GeberFigur3D';
import { HandgriffBewegt, handgriffBild } from './Handgriffe';
import { netz, type Teil } from './netz';
import { Zeichen } from './Zeichen';

/*
 * Die Aufträge in der Stadt (#2452) zum Ansehen: je Auftrag **ein** Netz (Figur, Dinge, Ziele), ein Netz für alle
 * Aufschriften (zur Kamera gedreht), eines für das Getragene und höchstens ein Zeichen. Dinge und Ziele stehen nur da, solange die Tat offen ist.
 */

const NAH = 75;

type Schrift = { text: string; x: number; y: number; z: number; breite: number };

const kiste = (w: number, h: number, d: number, farbe: string, x: number, y: number, z: number): Teil => [new BoxGeometry(w, h, d), farbe, [x, y, z]];

/** Ein Stamm längs der x-Achse mit hellen Schnittflächen, mit denen er genau `laenge` misst. */
function stammTeile(laenge: number, p: Stelle, rinde = '#8a5a2e'): Teil[] {
  const ende = laenge / 2 - 0.01;
  return [
    [new CylinderGeometry(0.17, 0.17, laenge - 0.04, 8), rinde, [p.x, p.y + 0.2, p.z], [0, 0, Math.PI / 2]],
    ...[-ende, ende].map((dx): Teil => [new CylinderGeometry(0.15, 0.15, 0.02, 8), '#e6c898', [p.x + dx, p.y + 0.2, p.z], [0, 0, Math.PI / 2]]),
  ];
}

/** Ein Ding, so wie es liegt oder getragen wird; `p` ist sein Fußpunkt, `laenge` zählt nur beim Stamm. */
function ding(look: 'sack' | 'kiste' | 'brief' | 'stamm', p: Stelle, laenge = stammLaenge(4)): Teil[] {
  if (look === 'stamm') return stammTeile(laenge, p);
  if (look === 'sack') {
    return [
      [new SphereGeometry(0.34, 8, 6), '#e6d8b4', [p.x, p.y + 0.34, p.z], undefined, [1, 1.15, 0.8]],
      [new CylinderGeometry(0.1, 0.14, 0.18, 8), '#cdb98a', [p.x, p.y + 0.76, p.z]],
    ];
  }
  if (look === 'kiste') return [kiste(0.62, 0.46, 0.62, '#b9853f', p.x, p.y + 0.23, p.z), kiste(0.68, 0.08, 0.68, '#8a5a2e', p.x, p.y + 0.48, p.z), kiste(0.66, 0.06, 0.66, '#8a5a2e', p.x, p.y + 0.05, p.z)];
  return [kiste(0.56, 0.36, 0.05, '#fbf6e6', p.x, p.y + 0.2, p.z), kiste(0.4, 0.04, 0.07, '#c0392b', p.x, p.y + 0.3, p.z), kiste(0.11, 0.11, 0.07, '#d8a531', p.x + 0.17, p.y + 0.3, p.z)];
}

function stand(p: Stelle): Teil[] {
  return [
    kiste(1.6, 0.1, 0.8, '#a5713a', p.x, p.y + 0.75, p.z),
    ...[-0.72, 0.72].flatMap((dx) => [kiste(0.1, 0.75, 0.6, '#7a4a24', p.x + dx, p.y + 0.37, p.z), kiste(0.08, 1.2, 0.08, '#7a4a24', p.x + dx, p.y + 1.35, p.z - 0.3)]),
    kiste(1.75, 0.12, 0.9, '#3f7fb5', p.x, p.y + 1.98, p.z - 0.1),
  ];
}

function karren(p: Stelle): Teil[] {
  return [
    kiste(1.8, 0.12, 1.1, '#a5713a', p.x, p.y + 0.55, p.z),
    ...[-0.6, 0.6].map((dz): Teil => kiste(1.8, 0.25, 0.08, '#7a4a24', p.x, p.y + 0.72, p.z + dz * 0.9)),
    ...[-0.62, 0.62].map((dz): Teil => [new CylinderGeometry(0.42, 0.42, 0.1, 12), '#4a2d14', [p.x - 0.2, p.y + 0.42, p.z + dz], [Math.PI / 2, 0, 0]]),
    kiste(0.9, 0.08, 0.08, '#7a4a24', p.x + 1.3, p.y + 0.55, p.z),
  ];
}

const briefkasten = (p: Stelle): Teil[] => [kiste(0.12, 0.9, 0.12, '#4a4a52', p.x, p.y + 0.45, p.z), kiste(0.55, 0.45, 0.4, '#e8b923', p.x, p.y + 1.1, p.z), kiste(0.6, 0.08, 0.45, '#b8901a', p.x, p.y + 1.36, p.z), kiste(0.3, 0.05, 0.42, '#20140c', p.x, p.y + 1.2, p.z)];

/** Ein senkrechtes Schild an zwei Pfosten; die Aufschrift kommt als Textnetz dazu. */
const tafelchen = (p: Stelle): Teil[] => [kiste(0.1, 1.3, 0.1, '#7a4a24', p.x, p.y + 0.65, p.z), kiste(0.55, 0.06, 0.06, '#7a4a24', p.x, p.y + 1.3, p.z)];

const stange = (p: Stelle, fahne: string): Teil[] => [kiste(0.08, 1.8, 0.08, '#f4ead0', p.x, p.y + 0.9, p.z), kiste(0.45, 0.3, 0.04, fahne, p.x + 0.26, p.y + 1.62, p.z)];

/** Die Abdrücke einer Spur auf hellem Sand; groß genug, um sie von oben zu erkennen. */
function spurTeile(bild: AuftragsBestimmung['bild'], p: Stelle): Teil[] {
  const teile: Teil[] = [kiste(1.9, 0.06, 1.9, '#d9c08a', p.x, p.y + 0.03, p.z)];
  const dunkel = '#3a2a1a';
  const fleck = (x: number, z: number, w: number, d: number) => teile.push(kiste(w, 0.04, d, dunkel, p.x + x, p.y + 0.08, p.z + z));
  const oval = (x: number, z: number, rx: number, rz: number) => teile.push([new CylinderGeometry(1, 1, 0.04, 10), dunkel, [p.x + x, p.y + 0.08, p.z + z], undefined, [rx, 1, rz]]);
  // Versteinerungen liegen auf Stein statt auf Sand.
  if (bild === 'ammonit' || bild === 'belemnit' || bild === 'seelilie') return fossilTeile(bild, p);
  // Vorne ist −z (die Spur läuft vom Weg weg).
  if (bild === 'reh' || bild === 'sau') {
    const b = bild === 'sau' ? 0.13 : 0.07;
    for (const [x, z] of [[-0.3, 0.35], [0.3, -0.35]] as const) {
      for (const seite of [-1, 1]) {
        oval(x + seite * (b + 0.02), z, b, 0.22);
        fleck(x + seite * b * 0.7, z - 0.25, b * 0.6, 0.1);
        if (bild === 'sau') oval(x + seite * 0.34, z + 0.3, 0.06, 0.08);
      }
    }
  } else if (bild === 'fuchs' || bild === 'dachs') {
    const zehen = bild === 'fuchs' ? [[-0.17, -0.03], [-0.07, -0.19], [0.07, -0.19], [0.17, -0.03]] : [[-0.3, -0.08], [-0.16, -0.2], [0, -0.25], [0.16, -0.2], [0.3, -0.08]];
    const orte: readonly (readonly [number, number])[] = bild === 'fuchs' ? [[0, 0.55], [0, -0.35]] : [[-0.22, 0.45], [0.22, -0.3]];
    for (const [x, z] of orte) {
      oval(x, z + 0.14, bild === 'dachs' ? 0.27 : 0.12, bild === 'dachs' ? 0.13 : 0.14);
      for (const [dx, dz] of zehen) {
        oval(x + dx!, z + dz!, 0.06, 0.08);
        fleck(x + dx!, z + dz! - (bild === 'dachs' ? 0.17 : 0.11), 0.025, bild === 'dachs' ? 0.14 : 0.06);
      }
    }
  } else if (bild === 'hase') {
    for (const x of [-0.3, 0.3]) oval(x, -0.4, 0.14, 0.34);
    oval(0, 0.2, 0.1, 0.12);
    oval(0.06, 0.58, 0.1, 0.12);
  }
  return teile;
}

/** Ein großes Schaustück einer Versteinerung auf einer Steinplatte. */
function fossilTeile(bild: 'ammonit' | 'belemnit' | 'seelilie', p: Stelle): Teil[] {
  const teile: Teil[] = [kiste(1.9, 0.14, 1.9, NEUE_LANDSCHAFT ? '#b98a6a' : '#d8d2c0', p.x, p.y + 0.07, p.z)];
  const stein = '#6b5a48';
  const oben = p.y + 0.18;
  if (bild === 'ammonit') {
    // Eine flache Spirale aus immer kleineren Kammern.
    for (let i = 0; i < 26; i += 1) {
      const w = i * 0.45;
      const r = 0.68 - i * 0.024;
      teile.push([new SphereGeometry(Math.max(0.05, 0.19 - i * 0.0055), 7, 5), i % 2 ? '#8a7358' : stein, [p.x + Math.cos(w) * r, oben, p.z + Math.sin(w) * r], undefined, [1, 0.45, 1]]);
    }
  } else if (bild === 'belemnit') {
    // Gerade, glatt und spitz wie eine Patrone.
    teile.push([new CylinderGeometry(0.12, 0.12, 0.9, 10), stein, [p.x - 0.2, oben, p.z], [0, 0, Math.PI / 2]], [new CylinderGeometry(0.001, 0.12, 0.45, 10), stein, [p.x + 0.48, oben, p.z], [0, 0, -Math.PI / 2]]);
  } else {
    // Ein gegliederter Stiel mit einer Krone aus Armen.
    for (let i = 0; i < 9; i += 1) teile.push([new CylinderGeometry(0.09, 0.09, 0.08, 8), i % 2 ? '#8a7358' : stein, [p.x + Math.sin(i * 0.5) * 0.08, oben, p.z + 0.75 - i * 0.11]]);
    for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) teile.push([new BoxGeometry(0.06, 0.06, 0.55), stein, [p.x + Math.sin(a) * 0.28, oben, p.z - 0.3 - Math.cos(a) * 0.24], [0, -a, 0]]);
  }
  return teile;
}

/** Eine helle Tafel über Kopfhöhe mit zwei Latten im angegebenen Winkel, von beiden Seiten lesbar. */
function winkelTeile(grad: number, p: Stelle): Teil[] {
  // Scheitel so, dass die Latten auf der Tafel Platz haben.
  const x = p.x + (grad > 90 ? 0 : -0.5);
  const y = p.y + 1.85;
  const latten = [-0.07, 0.07].flatMap((dz) =>
    [0, (grad * Math.PI) / 180].map((w): Teil => [new BoxGeometry(0.85, 0.12, 0.06).translate(0.42, 0, 0).rotateZ(w), '#7a3c12', [x, y, p.z + dz]]),
  );
  return [kiste(0.12, 1.5, 0.08, '#7a4a24', p.x, p.y + 0.75, p.z), kiste(1.9, 1.35, 0.07, '#fbf1d6', p.x, p.y + 2.2, p.z), ...latten, ...[-0.09, 0.09].map((dz): Teil => [new CylinderGeometry(0.1, 0.1, 0.05, 10), '#3f7fb5', [x, y, p.z + dz], [Math.PI / 2, 0, 0]])];
}

/** Ein Beet: Erde, dann Keimling oder reife Pflanze. */
function beetTeile(pflanze: string, stand: 0 | 1 | 2 | 3, p: Stelle): Teil[] {
  const teile: Teil[] = [kiste(1.5, 0.12, 1.5, '#5a3a22', p.x, p.y + 0.06, p.z)];
  const farbe = pflanze === 'Möhren' ? '#e8892b' : pflanze === 'Salat' ? '#86c25a' : pflanze === 'Kartoffeln' ? '#c2a064' : '#b06fa0';
  if (stand === 3) return teile;
  for (let i = 0; i < 9; i += 1) {
    const x = p.x + ((i % 3) - 1) * 0.42;
    const z = p.z + (Math.floor(i / 3) - 1) * 0.42;
    if (stand === 1) teile.push(kiste(0.06, 0.16, 0.06, '#86c25a', x, p.y + 0.2, z));
    if (stand === 2) teile.push(kiste(0.2, 0.2, 0.2, farbe, x, p.y + 0.22, z), kiste(0.08, 0.2, 0.08, '#4a8a3a', x, p.y + 0.42, z));
  }
  return teile;
}

/** Ablage hinter der Stelle, auf der man steht, damit die Figur nicht darin steht. */
const dahinter = (p: Stelle): Stelle => ({ x: p.x, y: p.y, z: p.z - 0.55 });

/** Die Figuren sind mit Blick nach −x gebaut: Wer nördlich vom Brunnen steht, blickt nach Süden, sonst nach Norden. */
const geberDrehung = (daten: AuftragsBau['daten']) => (daten.geber.platz[1] < 0 ? Math.PI / 2 : -Math.PI / 2);

function bauen(bau: AuftragsBau, erledigt: ReadonlySet<string> | null, lage: Lage, klotz: boolean): { teile: Teil[]; schriften: Schrift[] } {
  const { daten, stationen, funde } = bau;
  const g = stationen[GEBER]!;
  const teile: Teil[] = klotz || !geberVon(daten.geber.name) ? [...klotzFigur(daten.geber.figur, g, geberDrehung(daten))] : [];
  const schriften: Schrift[] = [];
  if (!erledigt) return { teile, schriften };
  const m = daten.mechanik;
  if (istHandgriff(m)) {
    const bild = handgriffBild(bau, m, erledigt, lage);
    return { teile: [...teile, ...bild.teile], schriften: bild.schriften };
  }
  if (m.art === 'extern') {
    if (m.buchstaben) {
      // Die Buchstaben schweben an den Rastplätzen des Glockenlaufs.
      m.teile.forEach((teil, i) => {
        if (erledigt.has(teil)) return;
        const [x, y, z] = RASTPLAETZE[i + 1]!.pos;
        schriften.push({ text: m.buchstaben![i]!, x, y: y + 2.2, z, breite: 0.9 });
      });
      // Dieselben Buchstaben zu ebener Erde, je auf einem Täfelchen.
      for (const b of m.boden ?? []) {
        if (erledigt.has(b.teil)) continue;
        const p = dahinter(stationen[b.id]!);
        teile.push(...tafelchen(p));
        schriften.push({ text: m.buchstaben[m.teile.indexOf(b.teil)]!, x: p.x, y: p.y + 1.6, z: p.z, breite: 1.5 });
      }
    }
    return { teile, schriften };
  }
  if (m.art === 'bestimmen') {
    for (const f of m.funde) {
      const p = dahinter(dahinter(stationen[f.id]!));
      teile.push(...(f.bild.startsWith('winkel') ? winkelTeile(Number(f.bild.slice(6)), p) : spurTeile(f.bild, p)));
      if (erledigt.has(f.teil)) teile.push(...stange({ x: p.x + 0.9, y: p.y, z: p.z }, '#ffcf33'));
    }
    return { teile, schriften };
  }
  if (m.art === 'reihenfolge') {
    for (const o of m.stationen) {
      const p = dahinter(stationen[o.id]!);
      teile.push(...tafelchen(p));
      if (erledigt.has(o.teil)) teile.push(...stange({ x: p.x - 1.7, y: p.y, z: p.z }, '#ffcf33'));
      schriften.push({ text: o.schild!, x: p.x, y: p.y + 1.65, z: p.z, breite: 2.2 });
    }
    return { teile, schriften };
  }
  if (m.art === 'messen') {
    m.strecken.forEach((st, i) => {
      const [a, b] = [dahinter(stationen[`${st.teil}a`]!), dahinter(stationen[`${st.teil}b`]!)];
      const farbe = erledigt.has(st.teil) ? '#3f8f5a' : lage.strecke === st.teil ? '#ffcf33' : '#c0392b';
      teile.push(...stange(a, farbe), ...stange(b, farbe));
      schriften.push({ text: `${i + 1} Start`, x: a.x, y: a.y + 2.15, z: a.z, breite: 1.4 }, { text: `${i + 1} Ziel`, x: b.x, y: b.y + 2.15, z: b.z, breite: 1.4 });
    });
    return { teile, schriften };
  }
  if (m.art === 'ernte') {
    for (const b of m.beete) {
      const p = dahinter(dahinter(stationen[b.id]!));
      teile.push(...beetTeile(b.pflanze, erledigt.has(b.teil) ? 3 : (lage.beete?.[b.id] ?? 0), p));
      schriften.push({ text: b.pflanze, x: p.x, y: p.y + 1, z: p.z - 0.6, breite: 1.3 });
    }
    const w = dahinter(dahinter(stationen[m.waage.id]!));
    teile.push(...stand(w), kiste(0.7, 0.08, 0.5, '#b0b6bd', w.x, w.y + 0.88, w.z), kiste(0.1, 0.5, 0.1, '#6d747c', w.x + 0.55, w.y + 1.05, w.z));
    m.beete.filter((b) => erledigt.has(b.teil)).forEach((_, i) => teile.push(kiste(0.22, 0.22, 0.22, '#c9853a', w.x - 0.42 + i * 0.26, w.y + 1.03, w.z)));
    return { teile, schriften };
  }
  if (m.art === 'suchen') {
    for (const f of m.funde) {
      const p = funde[f.id]!;
      if (f.art === 'ballen') {
        for (let i = 0; i < 9; i += 1) {
          const x = p.x + ((i % 3) - 1) * 0.2 + (i > 5 ? 0.06 : 0);
          const z = p.z + (Math.floor(i / 3) - 1) * 0.2;
          teile.push([new SphereGeometry(0.15, 6, 5), '#b9d6c9', [x, p.y + 0.03, z], undefined, [1, 0.6, 1]], kiste(0.07, 0.07, 0.07, '#141414', x, p.y + 0.13, z));
        }
      } else {
        for (let i = 0; i < 12; i += 1) {
          const x = p.x - 0.8 + i * 0.145;
          const z = p.z + Math.sin(i * 1.1) * 0.22;
          teile.push(kiste(0.17, 0.05, 0.08, '#b9d6c9', x, p.y + 0.04, z), kiste(0.05, 0.05, 0.05, '#141414', x, p.y + 0.08, z));
        }
      }
      // Schilfhalme zeigen die Stelle von Weitem.
      for (let i = 0; i < 4; i += 1) teile.push(kiste(0.06, 0.8 + (i % 2) * 0.3, 0.06, '#6f8a35', p.x - 0.9 + i * 0.12, p.y + 0.3, p.z + 0.35 - (i % 2) * 0.2));
      // Gezähltes trägt ein Fähnchen.
      if (f.teil && erledigt.has(f.teil)) teile.push(kiste(0.05, 0.9, 0.05, '#7a4a24', p.x + 0.45, p.y + 0.45, p.z), kiste(0.3, 0.2, 0.03, '#ffcf33', p.x + 0.6, p.y + 0.8, p.z));
    }
    return { teile, schriften };
  }
  for (const d of m.dinge) {
    const steht = stationen[d.id]!;
    const p = dahinter(steht);
    const look = m.look;
    const weg = lage.traegt === d.id || lage.karren.includes(d.id) || erledigt.has(d.id);
    const laenge = look === 'stamm' ? stammLaenge((d as AuftragsSack).wert) : undefined;
    // Ein Brett als Unterlage zeigt auch den leeren Platz.
    teile.push(kiste(laenge ? laenge + 0.15 : 0.85, 0.05, 0.8, '#8a7a5a', p.x, p.y + 0.02, p.z));
    if (weg) continue;
    teile.push(...ding(look, p, laenge));
    if (d.schild && m.art === 'laden') schriften.push({ text: d.schild, x: p.x, y: p.y + (look === 'stamm' ? 0.75 : 1.15), z: p.z, breite: 0.9 });
    if (d.schild && m.art === 'sortieren' && m.look === 'kiste') schriften.push({ text: d.schild, x: p.x, y: p.y + 0.85, z: p.z, breite: 1.15 });
  }
  if (m.art === 'laden') {
    const p = dahinter(dahinter(stationen[m.ziel.id]!));
    const f = fuhre(daten, erledigt);
    if (m.look === 'sack') {
      teile.push(...karren(p));
      lage.karren.forEach((_, i) => teile.push(...ding('sack', { x: p.x - 0.55 + (i % 3) * 0.55, y: p.y + 0.6 + Math.floor(i / 3) * 0.55, z: p.z })));
    } else {
      // Dammstück: zwei Pfosten im Abstand der gesuchten Länge, dazwischen die Stämme Ende an Ende.
      const soll = f?.wert ?? 8;
      const breite = stammLaenge(soll);
      for (const dx of [-1, 1]) teile.push(kiste(0.16, 0.9, 0.16, '#5a3517', p.x + dx * (breite / 2 + 0.09), p.y + 0.45, p.z));
      teile.push(kiste(breite + 0.34, 0.06, 0.7, '#8a7a5a', p.x, p.y + 0.03, p.z));
      const werte = lage.karren.map((id) => (m.dinge.find((d) => d.id === id) as AuftragsSack).wert);
      // Zwei Rindentöne im Wechsel, damit man die Stücke zählen kann.
      stammReihe(werte, soll).forEach((s, i) => teile.push(...stammTeile(s.laenge, { x: p.x + s.x, y: p.y, z: p.z }, i % 2 ? '#6f4320' : '#9a6a38')));
    }
    if (f) schriften.push({ text: m.einheit === 'kg' ? `${ladung(daten, lage)} von ${f.wert === 100 ? '0,1 t' : `${f.wert} kg`}` : `${mengeText('m8', ladung(daten, lage))} / ${mengeText('m8', f.wert)}`, x: p.x, y: p.y + 2.2, z: p.z, breite: 2.2 });
    return { teile, schriften };
  }
  for (const z of m.ziele) {
    if (m.ziellook === 'briefkasten') {
      teile.push(...briefkasten(dahinter(stationen[z.id]!)));
      continue;
    }
    const p = dahinter(dahinter(stationen[z.id]!));
    teile.push(...stand(p));
    m.dinge.filter((d) => d.ziel === z.id && erledigt.has(d.id)).forEach((_, i) => teile.push(...ding('kiste', { x: p.x - 0.36 + i * 0.72, y: p.y + 0.8, z: p.z })));
    if (z.schild) schriften.push({ text: z.schild, x: p.x, y: p.y + 2.3, z: p.z, breite: 1.7 });
  }
  return { teile, schriften };
}

/** Die Ecken zweier Dreiecke: waagrecht und senkrecht als Anteil der Breite bzw. Höhe. */
const ECKEN = [[-0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5], [0.5, 0.5]] as const;

/** Dreht alle Aufschriften um die Hochachse zur Kamera (`winkel`); wenige Punkte, ein Zeichenaufruf. */
function ausrichten(geo: BufferGeometry, schriften: readonly Schrift[], winkel: number): void {
  const pos = geo.getAttribute('position') as BufferAttribute;
  const c = Math.cos(winkel);
  const s = Math.sin(winkel);
  let i = 0;
  for (const t of schriften) {
    for (const [u, v] of ECKEN) pos.setXYZ(i++, t.x + u * t.breite * c, t.y + (v * t.breite) / 4, t.z - u * t.breite * s);
  }
  pos.needsUpdate = true;
}

/** Alle Aufschriften als ein Netz mit einem Atlas. */
function schriftNetz(schriften: readonly Schrift[]): { geo: BufferGeometry; textur: CanvasTexture } {
  const bild = document.createElement('canvas');
  bild.width = 256;
  const zeile = 64;
  bild.height = schriften.length * zeile;
  const g = bild.getContext('2d')!;
  const uv: number[] = [];
  schriften.forEach((s, i) => {
    g.fillStyle = '#2a1c12';
    g.fillRect(0, i * zeile + 2, 256, zeile - 4);
    g.fillStyle = '#fff4d8';
    g.font = '700 38px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s.text, 128, i * zeile + zeile / 2 + 2, 240);
    for (const [u, v] of ECKEN) uv.push(u + 0.5, 1 - ((i + 0.5 - v) * zeile) / bild.height);
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(schriften.length * ECKEN.length * 3), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  ausrichten(geo, schriften, 0);
  geo.computeBoundingSphere();
  const textur = new CanvasTexture(bild);
  textur.colorSpace = SRGBColorSpace;
  return { geo, textur };
}

export function AuftragZeichnung({
  bau,
  erledigt,
  lage,
  zeichen,
  figur,
  vr,
  welt,
}: {
  bau: AuftragsBau;
  /** Erledigte Teile, solange die Tat offen ist; sonst `null`. */
  erledigt: readonly string[] | null;
  lage: Lage;
  /** Ein Zeichen über der Person (nächstes Gespräch). */
  zeichen: boolean;
  figur: RefObject<{ pos: readonly [number, number, number] }>;
  vr: boolean;
  welt: Welt;
}) {
  // Frei ist, wo weder etwas steht noch Wasser ist.
  const boden = useCallback(
    (x: number, z: number) => {
      const y = welt.relief.y(x, z);
      return welt.kollision.blockedAt(x, z, 0.5, y) || y < WASSER_Y + 0.05 ? null : y;
    },
    [welt],
  );
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  useEffect(() => () => material.dispose(), [material]);
  const wer = geberVon(bau.daten.geber.name);
  const inhalt = useMemo(() => bauen(bau, erledigt ? new Set(erledigt) : null, lage, vr), [bau, erledigt, lage, vr]);
  const geo = useMemo(() => netz(inhalt.teile), [inhalt]);
  useEffect(() => () => geo.dispose(), [geo]);
  const schrift = useMemo(() => (inhalt.schriften.length ? schriftNetz(inhalt.schriften) : null), [inhalt]);
  const schriftStoff = useMemo(() => (schrift ? new MeshBasicMaterial({ map: schrift.textur, side: DoubleSide }) : null), [schrift]);
  useEffect(
    () => () => {
      schrift?.geo.dispose();
      schrift?.textur.dispose();
      schriftStoff?.dispose();
    },
    [schrift, schriftStoff],
  );
  const m = bau.daten.mechanik;
  const last = useMemo(() => {
    if (!lage.traegt || (m.art !== 'laden' && m.art !== 'sortieren')) return null;
    const getragenes = m.art === 'laden' && m.look === 'stamm' ? m.dinge.find((d) => d.id === lage.traegt) : undefined;
    return netz(ding(m.look, { x: 0, y: 0, z: 0 }, getragenes && stammLaenge((getragenes as AuftragsSack).wert)));
  }, [lage.traegt, m]);
  useEffect(() => () => last?.dispose(), [last]);
  const getragen = useRef<Mesh>(null);
  const alles = useRef<Group>(null);
  const [auge] = useState(() => new Vector3());
  const [richtung] = useState(() => new Vector3());
  const blick = useRef<{ geo: BufferGeometry | null; winkel: number }>({ geo: null, winkel: 0 });
    // Sichtbar, sobald eine der Stellen nah ist (bei der Echaz liegen sie weit auseinander).
  const mitten = useMemo(
    () => [...Object.values(bau.stationen), ...(bau.daten.mechanik.art === 'extern' && bau.daten.mechanik.buchstaben ? RASTPLAETZE.map((r) => ({ x: r.pos[0], z: r.pos[2] })) : [])],
    [bau],
  );
  useFrame(({ camera }) => {
    camera.getWorldPosition(auge);
    if (alles.current) alles.current.visible = mitten.some((p) => Math.hypot(auge.x - p.x, auge.z - p.z) < NAH);
    if (schrift) {
      // Zur Kamera gedreht, damit man die Wörter von jeder Seite liest.
      camera.getWorldDirection(richtung);
      const winkel = Math.atan2(-richtung.x, -richtung.z);
      if (blick.current.geo !== schrift.geo || Math.abs(winkel - blick.current.winkel) > 0.03) {
        blick.current = { geo: schrift.geo, winkel };
        ausrichten(schrift.geo, inhalt.schriften, winkel);
      }
    }
    // Das Getragene schwebt über dem Kopf.
    const [x, y, z] = figur.current.pos;
    getragen.current?.position.set(x, y + 1.75, z);
  });
  // Beim Beladen führt das Zeichen auch zum Karren, solange man einen Sack trägt. Gesuchtes bekommt keines.
  const ueber = zeichen ? GEBER : m.art === 'laden' && lage.traegt ? m.ziel.id : null;
  const stellen = useMemo(() => (ueber && !(vr && ueber !== GEBER) ? [{ ...bau.stationen[ueber]!, id: ueber, hoehe: 2.5 }] : []), [ueber, bau, vr]);
  return (
    <>
      <group ref={alles}>
        <mesh geometry={geo} material={material} />
        {schrift && schriftStoff && <mesh geometry={schrift.geo} material={schriftStoff} />}
        <Zeichen stellen={stellen} />
        {erledigt && istHandgriff(m) && <HandgriffBewegt bau={bau} m={m} erledigt={new Set(erledigt)} lage={lage} figur={figur} stoff={material} />}
      </group>
      {!vr && wer && <GeberFigur3D wer={wer} {...bau.stationen[GEBER]!} drehung={geberDrehung(bau.daten)} boden={boden} />}
      {last && <mesh ref={getragen} geometry={last} material={material} />}
    </>
  );
}

/** Stellen, die gerade etwas anbieten (ohne die Person). */
export const auftragAktiv = (bau: AuftragsBau, erledigt: readonly string[] | null, lage: Lage): string[] => (erledigt ? aktiveStellen(bau.daten, new Set(erledigt), lage) : []);

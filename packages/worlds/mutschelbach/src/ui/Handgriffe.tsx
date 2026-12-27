/*
 * Die Handgriffe der zweiten Welle (#2452) zum Ansehen: die stehenden Teile gehen in das Netz des Auftrags, dazu je Art
 * höchstens ein bewegtes Netz (fliegendes Säckchen, mitlaufendes Schaf, Licht).
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, CylinderGeometry, MeshBasicMaterial, SphereGeometry, TorusGeometry, type MeshStandardMaterial, type Mesh } from 'three';
import type { AuftragsBau, Lage } from '../auftraege';
import type { Stelle } from '../geschichtsort';
import { gewaehlterKorb, gramm, HAND_HOEHE, KORB_HOEHE, KORB_ORTE, SPIEGEL_VERSATZ, stellung, strahl, waagestand, wurfBahn, waagerunde, wurfrunde, zellenOrt, type Handgriff } from '../handgriffe';
import { netz, type Teil } from './netz';
import { istLernhandgriff } from '../handgriffe2';
import { LernBewegt, lernBild } from './Handgriffe2';
import { istBerghandgriff } from '../handgriffe3';
import { bergBild } from './Handgriffe3';

export type Schrift = { text: string; x: number; y: number; z: number; breite: number };

const kiste = (w: number, h: number, d: number, farbe: string, x: number, y: number, z: number, dreh?: readonly [number, number, number]): Teil => [new BoxGeometry(w, h, d), farbe, [x, y, z], dreh];

const pfosten = (x: number, y: number, z: number, hoehe: number, farbe = '#7a4a24'): Teil => kiste(0.1, hoehe, 0.1, farbe, x, y + hoehe / 2, z);

/** Ablage hinter der Stelle, auf der man steht. */
const dahinter = (p: Stelle, weit = 1.1): Stelle => ({ x: p.x, y: p.y, z: p.z - weit });

const saeckchen = (x: number, y: number, z: number): Teil[] => [
  [new SphereGeometry(0.17, 8, 6), '#c0392b', [x, y, z], undefined, [1, 0.8, 1]],
  kiste(0.1, 0.08, 0.1, '#e8b923', x, y + 0.15, z),
];

function schaf(p: Stelle): Teil[] {
  return [
    ...[-0.2, 0.2].flatMap((dx) => [-0.14, 0.14].map((dz): Teil => kiste(0.09, 0.25, 0.09, '#3a2f2a', p.x + dx, p.y + 0.12, p.z + dz))),
    [new SphereGeometry(0.34, 8, 6), '#f4f1e8', [p.x, p.y + 0.48, p.z], undefined, [1.25, 0.9, 1]],
    kiste(0.24, 0.26, 0.24, '#3a2f2a', p.x - 0.45, p.y + 0.66, p.z),
    ...[-0.14, 0.14].map((dz): Teil => kiste(0.07, 0.05, 0.14, '#3a2f2a', p.x - 0.42, p.y + 0.76, p.z + dz)),
  ];
}

export interface HandgriffBild {
  teile: Teil[];
  schriften: Schrift[];
}

export function handgriffBild(bau: AuftragsBau, m: Handgriff, erledigt: ReadonlySet<string>, lage: Lage): HandgriffBild {
  const { stationen, funde } = bau;
  const teile: Teil[] = [];
  const schriften: Schrift[] = [];
  const schreib = (text: string, p: Stelle, hoehe: number, breite: number) => schriften.push({ text, x: p.x, y: p.y + hoehe, z: p.z, breite });
  if (istLernhandgriff(m)) return lernBild(bau, m, erledigt, lage);
  if (istBerghandgriff(m)) return bergBild(bau, m, erledigt, lage);
  switch (m.art) {
    case 'werfen': {
      const p = stationen[m.linie.id]!;
      const r = wurfrunde(m, erledigt);
      teile.push(kiste(3.4, 0.04, 0.16, '#fbf6e6', p.x, p.y + 0.03, p.z - 0.6));
      KORB_ORTE.forEach(([dx, dz], i) => {
        const k = { x: p.x + dx, y: p.y, z: p.z + dz };
        teile.push([new CylinderGeometry(0.42, 0.32, KORB_HOEHE, 10, 1, true), '#b9853f', [k.x, k.y + KORB_HOEHE / 2, k.z]], [new TorusGeometry(0.42, 0.05, 5, 14), '#7a4a24', [k.x, k.y + KORB_HOEHE, k.z], [Math.PI / 2, 0, 0]]);
        if (r && gewaehlterKorb(lage) === i) teile.push([new TorusGeometry(0.66, 0.08, 5, 20), '#ffcf33', [k.x, k.y + 0.08, k.z], [Math.PI / 2, 0, 0]]);
        if (r) schreib(String(r.koerbe[i]).replace('.', ','), k, 1.35, 1.6);
      });
      if (r) {
        teile.push(...saeckchen(p.x + 0.55, p.y + 0.85, p.z - 0.6), pfosten(p.x + 0.55, p.y, p.z - 0.6, 0.72));
        schreib(r.rechnung, { ...p, z: p.z - 5.6 }, 2.35, 2.8);
      }
      // Jedes getroffene Säckchen liegt als Andenken neben der Linie.
      m.runden.filter((x) => erledigt.has(x.teil)).forEach((_, i) => teile.push(...saeckchen(p.x - 2.1 - (i % 3) * 0.3, p.y + 0.15 + Math.floor(i / 3) * 0.26, p.z - 0.8)));
      return { teile, schriften };
    }
    case 'angeln': {
      const p = stationen[m.stelle.id]!;
      const w = funde[m.stelle.id]!;
      const am = lage.fisch !== undefined && lage.fisch !== null;
      // Eimer mit den gefangenen Primzahlen.
      teile.push([new CylinderGeometry(0.3, 0.24, 0.45, 10), '#3f7fb5', [p.x + 0.9, p.y + 0.23, p.z]]);
      const gefangen = m.fische.filter((f) => f.teil && erledigt.has(f.teil));
      gefangen.forEach((_, i) => teile.push(kiste(0.1, 0.3, 0.05, '#e8892b', p.x + 0.75 + (i % 3) * 0.14, p.y + 0.55, p.z - 0.08 + Math.floor(i / 3) * 0.14)));
      // Rute, Schnur und Schwimmer.
      teile.push(kiste(0.06, 0.06, 1.8, '#7a4a24', p.x - 0.5, p.y + 1.15, p.z + 0.3, [-0.45, 0, 0]));
      teile.push(kiste(0.02, 0.02, Math.max(0.4, w.z - p.z - 1.1), '#e8e8e8', p.x - 0.5, (p.y + 1.55 + w.y) / 2, (p.z + 1.1 + w.z) / 2, [Math.atan2(p.y + 1.55 - w.y, w.z - p.z - 1.1), 0, 0]));
      teile.push([new SphereGeometry(0.12, 8, 6), '#c0392b', [p.x - 0.5, w.y + (am ? -0.02 : 0.1), w.z]]);
      // Schilf zeigt die Stelle von Weitem.
      for (let i = 0; i < 5; i += 1) teile.push(kiste(0.06, 0.8 + (i % 2) * 0.3, 0.06, '#6f8a35', p.x - 1.5 + i * 0.13, p.y + 0.35, p.z + 0.6 - (i % 2) * 0.2));
      if (am) {
        const f = m.fische[lage.fisch!]!;
        const h = { x: p.x - 1.2, y: p.y + 2.1, z: p.z + 0.6 };
        teile.push([new SphereGeometry(0.28, 8, 6), '#e8892b', [h.x, h.y, h.z], undefined, [1.5, 0.8, 0.45]], kiste(0.22, 0.32, 0.05, '#d9772c', h.x + 0.5, h.y, h.z), kiste(0.06, 0.06, 0.3, '#141414', h.x - 0.25, h.y + 0.07, h.z));
        schreib(String(f.zahl), h, 0.65, 1.8);
      }
      schreib(`Eimer: ${gefangen.length}`, { x: p.x + 1.1, y: p.y, z: p.z }, 1.15, 1.3);
      return { teile, schriften };
    }
    case 'wiegen': {
      const p = dahinter(stationen[m.waage.id]!, 2);
      const stand = waagestand(m, erledigt, lage);
      // Die schwerere Seite geht nach unten; links ist im Westen.
      const neigung = stand ? Math.max(-1, Math.min(1, (stand.links - stand.rechts) / 250)) * 0.24 : 0;
      teile.push(kiste(1.2, 0.14, 0.7, '#6d747c', p.x, p.y + 0.07, p.z), kiste(0.16, 1.5, 0.16, '#6d747c', p.x, p.y + 0.8, p.z), kiste(3, 0.1, 0.14, '#d8a531', p.x, p.y + 1.55, p.z, [0, 0, neigung]));
      for (const seite of [-1, 1]) {
        const x = p.x + seite * 1.4 * Math.cos(neigung);
        const y = p.y + 1.55 + seite * 1.4 * Math.sin(neigung) - 0.7;
        teile.push(kiste(0.04, 0.7, 0.04, '#4a4a52', x, y + 0.35, p.z), kiste(1.15, 0.07, 0.8, '#b0b6bd', x, y, p.z));
        const r = waagerunde(m, erledigt);
        if (!r) continue;
        if (seite < 0) {
          for (let i = 0; i < r.pakete; i += 1) teile.push(kiste(0.24, 0.24, 0.24, '#b9853f', x - 0.4 + (i % 4) * 0.27, y + 0.16, p.z), kiste(0.25, 0.05, 0.25, '#c0392b', x - 0.4 + (i % 4) * 0.27, y + 0.18, p.z));
          if (r.dazu) {
            teile.push([new CylinderGeometry(0.11, 0.13, 0.2, 8), '#4a4a52', [x, y + 0.14, p.z + 0.27]]);
            schriften.push({ text: gramm(r.dazu), x, y: y + 0.75, z: p.z, breite: 0.9 });
          }
        } else {
          (lage.gewichte ?? []).forEach((g, i) => {
            const h = 0.12 + g / 2500;
            teile.push([new CylinderGeometry(h * 0.55, h * 0.65, h, 8), '#4a4a52', [x - 0.42 + (i % 4) * 0.28, y + 0.04 + h / 2 + Math.floor(i / 4) * 0.3, p.z]]);
          });
          schriften.push({ text: gramm(stand!.rechts), x, y: y + 0.85, z: p.z, breite: 1.1 });
        }
      }
      return { teile, schriften };
    }
    case 'trittsteine': {
      for (const s of m.steine) {
        const p = stationen[s.teil]!;
        const an = erledigt.has(s.teil);
        teile.push([new CylinderGeometry(0.85, 0.95, 0.12, 9), an ? '#ffcf33' : '#9a9a92', [p.x, p.y + 0.06, p.z]]);
        schreib(s.schild, p, 2.1, 1.3);
      }
      return { teile, schriften };
    }
    case 'spiegel': {
      const q = funde.quelle!;
      const ursprung = [q.x - (m.quelle[0] - 1) * m.zelle, q.z - (m.quelle[1] - 1) * m.zelle] as const;
      const lampe = dahinter({ x: q.x - 0.5, y: q.y, z: q.z }, SPIEGEL_VERSATZ);
      teile.push(pfosten(lampe.x, lampe.y, lampe.z, 0.95), kiste(0.55, 0.45, 0.45, '#ffcf33', lampe.x, lampe.y + 1.1, lampe.z), kiste(0.65, 0.08, 0.55, '#4a4a52', lampe.x, lampe.y + 1.37, lampe.z));
      for (const f of m.fenster) {
        const p = dahinter(funde[f.teil]!, SPIEGEL_VERSATZ);
        const farbe = f.teil === 'rot' ? '#d9534a' : f.teil === 'blau' ? '#4a86d9' : '#e8c223';
        const an = erledigt.has(f.teil);
        teile.push(pfosten(p.x, p.y, p.z, 0.8), kiste(0.5, 0.55, 0.5, an ? farbe : '#5a5a5e', p.x, p.y + 1.1, p.z), kiste(0.62, 0.1, 0.62, farbe, p.x, p.y + 1.43, p.z), kiste(0.62, 0.1, 0.62, farbe, p.x, p.y + 0.8, p.z));
        if (an) teile.push([new SphereGeometry(0.2, 8, 6), '#fff4b0', [p.x, p.y + 1.75, p.z]]);
      }
      for (const s of m.spiegel) {
        const [x, z] = zellenOrt(ursprung, m.zelle, s.zelle);
        const p = dahinter({ x, y: stationen[s.id]!.y, z }, SPIEGEL_VERSATZ);
        const dreh = stellung(m, s.id, lage.gedreht) === '/' ? Math.PI / 4 : -Math.PI / 4;
        teile.push(pfosten(p.x, p.y, p.z, 0.65), kiste(1.05, 0.75, 0.07, '#bfe6f2', p.x, p.y + 1.05, p.z, [0, dreh, 0]), kiste(1.15, 0.09, 0.13, '#7a4a24', p.x, p.y + 0.66, p.z, [0, dreh, 0]));
      }
      return { teile, schriften };
    }
    case 'huetten': {
      for (const g of m.gatter) {
        const p = dahinter(stationen[g.id]!, 1.6);
        for (let i = -2; i <= 2; i += 1) teile.push(pfosten(p.x + i * 0.9, p.y, p.z - 1.3, 0.7));
        for (const dx of [-1.8, 1.8]) teile.push(pfosten(p.x + dx, p.y, p.z, 0.7), kiste(0.08, 0.1, 1.4, '#a5713a', p.x + dx, p.y + 0.55, p.z - 0.65));
        teile.push(kiste(3.6, 0.1, 0.08, '#a5713a', p.x, p.y + 0.55, p.z - 1.3));
        schriften.push({ text: `durch ${g.teiler}`, x: p.x, y: p.y + 1.7, z: p.z - 1.2, breite: 2 });
        m.tiere
          .filter((t) => erledigt.has(t.teil) && t.zahl % g.teiler === 0)
          .forEach((t, i) => {
            const s = { x: p.x - 0.9 + i * 1.6, y: p.y, z: p.z - 0.6 };
            teile.push(...schaf(s));
            schreib(String(t.zahl), s, 1.2, 0.7);
          });
      }
      for (const t of m.tiere) {
        if (erledigt.has(t.teil) || lage.traegt === t.teil) continue;
        const p = dahinter(stationen[t.teil]!, 0.6);
        teile.push(...schaf(p));
        schreib(String(t.zahl), p, 1.25, 0.8);
      }
      return { teile, schriften };
    }
  }
}

/** Das Bewegte: fliegendes Säckchen, mitlaufendes Schaf, Lichtstrahl. */
export function HandgriffBewegt({ bau, m, erledigt, lage, figur, stoff }: { bau: AuftragsBau; m: Handgriff; erledigt: ReadonlySet<string>; lage: Lage; figur: RefObject<{ pos: readonly [number, number, number] }>; stoff: MeshStandardMaterial }) {
  if (istBerghandgriff(m)) return null;
  if (istLernhandgriff(m)) return <LernBewegt bau={bau} m={m} erledigt={erledigt} lage={lage} stoff={stoff} />;
  if (m.art === 'werfen') return <Wurf key={lage.wurf?.lauf ?? 0} bau={bau} m={m} lage={lage} stoff={stoff} />;
  if (m.art === 'spiegel') return <Licht bau={bau} m={m} gedreht={lage.gedreht} />;
  if (m.art === 'huetten' && lage.traegt && !erledigt.has(lage.traegt)) return <Folgt key={lage.traegt} start={bau.stationen[lage.traegt]!} figur={figur} stoff={stoff} />;
  return null;
}

/** Sekunden je Flug. */
const FLUG_S = 0.9;

function Wurf({ bau, m, lage, stoff }: { bau: AuftragsBau; m: Extract<Handgriff, { art: 'werfen' }>; lage: Lage; stoff: MeshStandardMaterial }) {
  const mesh = useRef<Mesh>(null);
  const zeit = useRef(0);
  const geo = useMemo(() => netz(saeckchen(0, 0, 0)), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const bahn = useMemo(() => {
    if (!lage.wurf) return null;
    const p = bau.stationen[m.linie.id]!;
    const [dx, dz] = KORB_ORTE[lage.wurf.korb]!;
    const hin = wurfBahn([p.x, p.y + HAND_HOEHE, p.z - 0.4], [p.x + dx, p.y + KORB_HOEHE, p.z + dz]);
    // Daneben gehört es nie: Ein falscher Korb gibt das Säckchen in hohem Bogen zurück.
    return lage.wurf.treffer ? hin : [...hin, ...[...hin].reverse()];
  }, [bau, m, lage.wurf]);
  useFrame((_, dt) => {
    if (!mesh.current) return;
    zeit.current += dt;
    const anteil = bahn ? zeit.current / (lage.wurf!.treffer ? FLUG_S : FLUG_S * 2) : 1;
    mesh.current.visible = anteil < 1;
    if (!bahn || anteil >= 1) return;
    mesh.current.position.set(...bahn[Math.min(bahn.length - 1, Math.floor(anteil * bahn.length))]!);
  });
  return <mesh ref={mesh} geometry={geo} material={stoff} visible={false} />;
}

function Licht({ bau, m, gedreht }: { bau: AuftragsBau; m: Extract<Handgriff, { art: 'spiegel' }>; gedreht: readonly string[] | undefined }) {
  const stoff = useMemo(() => new MeshBasicMaterial({ color: '#ffe766' }), []);
  useEffect(() => () => stoff.dispose(), [stoff]);
  const geo = useMemo(() => {
    const q = bau.funde.quelle!;
    const ursprung = [q.x - (m.quelle[0] - 1) * m.zelle, q.z - (m.quelle[1] - 1) * m.zelle] as const;
    const punkte = strahl(m, gedreht).weg.map((z) => zellenOrt(ursprung, m.zelle, z));
    return netz(
      punkte.slice(1).map(([x, z], i): Teil => {
        const [ax, az] = punkte[i]!;
        return [new BoxGeometry(Math.abs(x - ax) + 0.1, 0.09, Math.abs(z - az) + 0.1), '#ffe766', [(x + ax) / 2, q.y + 1.08, (z + az) / 2 - SPIEGEL_VERSATZ]];
      }),
    );
  }, [bau, m, gedreht]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={stoff} />;
}

/** Ein Schaf, das hinterhertrottet; seine Zahl steht unter dem Ortsnamen. */
function Folgt({ start, figur, stoff }: { start: Stelle; figur: RefObject<{ pos: readonly [number, number, number] }>; stoff: MeshStandardMaterial }) {
  const mesh = useRef<Mesh>(null);
  const ort = useRef<[number, number]>([start.x, start.z]);
  const geo = useMemo(() => netz(schaf({ x: 0, y: 0, z: 0 })), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(({ clock }, dt) => {
    const [x, y, z] = figur.current.pos;
    const [sx, sz] = ort.current;
    const d = Math.hypot(x - sx, z - sz);
    if (d > 1.3) {
      // Nach einer Schnellreise springt es hinterher, sonst läuft es mit.
      const weg = d > 25 ? d - 1.3 : Math.min(d - 1.3, dt * (2 + d * 2));
      ort.current = [sx + ((x - sx) / d) * weg, sz + ((z - sz) / d) * weg];
    }
    mesh.current?.position.set(ort.current[0], y + (d > 1.35 ? Math.abs(Math.sin(clock.elapsedTime * 9)) * 0.08 : 0), ort.current[1]);
    if (mesh.current && d > 0.2) mesh.current.rotation.y = Math.atan2(z - ort.current[1], -(x - ort.current[0]));
  });
  return <mesh ref={mesh} geometry={geo} material={stoff} />;
}

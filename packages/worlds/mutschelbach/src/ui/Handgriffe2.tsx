/*
 * Die Handgriffe der dritten Welle (#2452) zum Ansehen: stehende Teile ins Netz des Auftrags, dazu je Art höchstens ein
 * bewegtes Netz (wachsende Blume, schwingende Glocke).
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, type Mesh, type MeshStandardMaterial } from 'three';
import type { AuftragsBau, Lage } from '../auftraege';
import type { Stelle } from '../geschichtsort';
import { felder, feldName, glockenId, laufend, satzrunde, satzText, steinId, uhrRunde, uhrstand, zeitText, type Lernhandgriff } from '../handgriffe2';
import type { Blumentopf } from '../auftragsDaten';
import { netz, type Teil } from './netz';
import type { HandgriffBild, Schrift } from './Handgriffe';

const kiste = (w: number, h: number, d: number, farbe: string, x: number, y: number, z: number, dreh?: readonly [number, number, number]): Teil => [new BoxGeometry(w, h, d), farbe, [x, y, z], dreh];

/** Ablage hinter der Stelle, auf der man steht. */
const dahinter = (p: Stelle, weit = 1.1): Stelle => ({ x: p.x, y: p.y, z: p.z - weit });

/** Eine Blume ab Topfrand; `hoehe` des Stängels, `blatt` seine Blattfarbe, `haengt`: Die Blätter zeigen nach unten. */
function blume(p: Stelle, hoehe: number, dick: number, blatt: string, haengt: boolean, bluete: boolean): Teil[] {
  const teile: Teil[] = [kiste(dick, hoehe, dick, blatt === '#d8d9a0' ? '#d8d9a0' : '#4a8a3a', p.x, p.y + hoehe / 2, p.z)];
  for (const [seite, h] of [[-1, 0.35], [1, 0.55], [-1, 0.75]] as const) {
    teile.push(kiste(0.3, 0.06, 0.16, blatt, p.x + seite * 0.16, p.y + hoehe * h - (haengt ? 0.08 : 0), p.z, [0, 0, seite * (haengt ? -0.8 : 0.35)]));
  }
  if (bluete) teile.push([new SphereGeometry(0.16, 8, 6), '#e8628a', [p.x, p.y + hoehe + 0.12, p.z]], [new SphereGeometry(0.08, 6, 5), '#ffcf33', [p.x, p.y + hoehe + 0.2, p.z + 0.11]]);
  return teile;
}

function topf(p: Stelle, t: Blumentopf, geheilt: boolean): Teil[] {
  const y = p.y + 0.5;
  const teile: Teil[] = [
    [new CylinderGeometry(0.34, 0.25, 0.5, 10), '#b5603a', [p.x, p.y + 0.25, p.z]],
    [new CylinderGeometry(0.3, 0.3, 0.04, 10), t.zustand === 'trocken' && !geheilt ? '#c2a878' : '#4a3020', [p.x, y, p.z]],
  ];
  const oben = { x: p.x, y, z: p.z };
  if (geheilt) return teile; // die erholte Blume wächst als eigenes, bewegtes Netz
  if (t.zustand === 'trocken') teile.push(...blume(oben, 0.6, 0.07, '#9a9a3f', true, false));
  if (t.zustand === 'gelb') teile.push(...blume(oben, 0.7, 0.07, '#e0c93a', false, false));
  if (t.zustand === 'nass') {
    teile.push(...blume(oben, 0.65, 0.07, '#7a8a3a', true, false), [new CylinderGeometry(0.48, 0.48, 0.1, 12), '#4a86d9', [p.x, p.y + 0.05, p.z]]);
  }
  if (t.zustand === 'dunkel') {
    // Der blasse Keimling lugt unter dem schief stehenden Eimer hervor.
    teile.push(...blume(oben, 1.05, 0.04, '#d8d9a0', false, false));
    teile.push([new CylinderGeometry(0.36, 0.46, 0.55, 10, 1, true), '#8a8f96', [p.x + 0.16, y + 0.52, p.z], [0, 0, -0.18]], [new CylinderGeometry(0.36, 0.36, 0.05, 10), '#8a8f96', [p.x + 0.21, y + 0.8, p.z], [0, 0, -0.18]]);
  }
  return teile;
}

const glocke = (p: Stelle): Teil[] => [
  ...[-0.62, 0.62].map((dx) => kiste(0.12, 2.1, 0.12, '#7a4a24', p.x + dx, p.y + 1.05, p.z)),
  kiste(1.5, 0.14, 0.18, '#7a4a24', p.x, p.y + 2.15, p.z),
];

const glockenKoerper = (farbe: string): Teil[] => [
  [new CylinderGeometry(0.18, 0.4, 0.55, 12), farbe, [0, -0.36, 0]],
  [new SphereGeometry(0.19, 10, 8), farbe, [0, -0.09, 0]],
  [new SphereGeometry(0.1, 8, 6), '#4a2d14', [0, -0.68, 0]],
];

function zeiger(p: Stelle, winkel: number, lang: number, dick: number, farbe: string, vorn: number): Teil {
  return [new BoxGeometry(dick, lang, 0.05).translate(0, lang / 2 - 0.06, 0).rotateZ(-winkel), farbe, [p.x, p.y, p.z + vorn]];
}

export function lernBild(bau: AuftragsBau, m: Lernhandgriff, erledigt: ReadonlySet<string>, lage: Lage): HandgriffBild {
  const { stationen } = bau;
  const teile: Teil[] = [];
  const schriften: Schrift[] = [];
  const schreib = (text: string, p: Stelle, hoehe: number, breite: number) => schriften.push({ text, x: p.x, y: p.y + hoehe, z: p.z, breite });
  switch (m.art) {
    case 'pflegen':
      m.toepfe.forEach((t, i) => {
        const p = dahinter(stationen[t.teil]!, 0.8);
        teile.push(...topf(p, t, erledigt.has(t.teil)));
        schreib(String(i + 1), { ...p, x: p.x - 0.65 }, 0.45, 0.6);
      });
      return { teile, schriften };
    case 'satz': {
      const r = satzrunde(m, erledigt);
      m.glocken.forEach((_, i) => {
        const p = dahinter(stationen[glockenId(i)]!);
        teile.push(...glocke(p));
        if (r) schreib(r.woerter[i]!, p, 2.55, 1.9);
      });
      if (r) {
        const [a, b] = [stationen[glockenId(0)]!, stationen[glockenId(3)]!];
        const satz = satzText(r, lage.gelaeutet ?? []);
        schriften.push({ text: satz || `Satz ${m.runden.indexOf(r) + 1}`, x: (a.x + b.x) / 2, y: a.y + 3.5, z: a.z - 1.2, breite: satz ? 7 : 2.4 });
      }
      return { teile, schriften };
    }
    case 'weg': {
      const l = laufend(m, erledigt);
      const punkt = l?.punkte[lage.schritt ?? 0];
      for (let r = 0; r < m.zeilen; r += 1) {
        for (let c = 0; c < m.spalten; c += 1) {
          const p = stationen[steinId([c, r])]!;
          const hier = punkt && punkt.feld[0] === c && punkt.feld[1] === r;
          teile.push([new CylinderGeometry(0.8, 0.9, 0.08, 8), hier ? '#ffcf33' : '#a7a49a', [p.x, p.y + 0.04, p.z]]);
          if (hier) {
            // Der Pfeil zeigt in die Blickrichtung des Weges.
            const w = -punkt.blick * (Math.PI / 2);
            teile.push(
              [new BoxGeometry(0.18, 0.06, 0.8).translate(0, 0, -0.35).rotateY(w), '#c0392b', [p.x, p.y + 0.12, p.z]],
              [new CylinderGeometry(0.32, 0.32, 0.06, 3).rotateY(Math.PI).translate(0, 0, -0.82).rotateY(w), '#c0392b', [p.x, p.y + 0.12, p.z]],
            );
          }
        }
      }
      // Die Ziele stehen an den Enden ihrer Strecken.
      let von = { feld: m.start, blick: m.blick as number };
      for (const s of m.strecken) {
        const ende = laufend({ ...m, start: von.feld, blick: von.blick as 0, strecken: [s] }, new Set())!.punkte.at(-1)!;
        von = ende;
        const p = stationen[steinId(ende.feld)]!;
        const q = { x: p.x + 1.3, y: p.y, z: p.z - 1.3 };
        teile.push(kiste(0.12, 1.8, 0.12, '#7a4a24', q.x, q.y + 0.9, q.z), kiste(0.55, 0.4, 0.4, erledigt.has(s.teil) ? '#3f8f5a' : '#c0392b', q.x, q.y + 1.7, q.z));
        schreib(s.ziel.toUpperCase(), q, 2.3, 1.8);
      }
      return { teile, schriften };
    }
    case 'graben': {
      const gegraben = new Set(lage.gegraben ?? []);
      for (const z of felder(m)) {
        const p = stationen[feldName(z)]!;
        const fund = m.schaetze.some((s) => erledigt.has(s.teil) && feldName(s.feld) === feldName(z));
        teile.push(kiste(m.weite - 0.25, 0.04, m.weite - 0.25, (z[0] + z[1]) % 2 ? '#d9c08a' : '#c9ab72', p.x, p.y + 0.02, p.z));
        if (fund) teile.push(kiste(0.6, 0.35, 0.4, '#8a5a2e', p.x + 0.8, p.y + 0.22, p.z - 0.8), kiste(0.62, 0.12, 0.42, '#d8a531', p.x + 0.8, p.y + 0.45, p.z - 0.8));
        else if (gegraben.has(feldName(z))) teile.push([new CylinderGeometry(0.4, 0.4, 0.05, 10), '#4a3020', [p.x, p.y + 0.06, p.z]], [new SphereGeometry(0.25, 8, 6), '#7a5a3a', [p.x + 0.55, p.y + 0.05, p.z + 0.2], undefined, [1, 0.6, 1]]);
      }
      // Beschriftung am Rand: Buchstaben im Süden, Zahlen im Westen, Norden als Fahne.
      for (let i = 0; i < m.groesse; i += 1) {
        const unten = stationen[feldName([i, m.groesse - 1])]!;
        const links = stationen[feldName([0, i])]!;
        schreib('ABCDEFGH'[i]!, { ...unten, z: unten.z + m.weite * 0.75 }, 0.6, 1.2);
        schreib(String(i + 1), { ...links, x: links.x - m.weite * 0.75 }, 0.6, 1.2);
      }
      const mitte = stationen[feldName([Math.floor(m.groesse / 2), 0])]!;
      const n = { x: mitte.x, y: mitte.y, z: mitte.z - m.weite };
      teile.push(kiste(0.12, 2.2, 0.12, '#f4ead0', n.x, n.y + 1.1, n.z), kiste(0.8, 0.5, 0.05, '#c0392b', n.x + 0.45, n.y + 1.95, n.z));
      schreib('N', n, 2.8, 1.3);
      return { teile, schriften };
    }
    case 'trennen': {
      const p = dahinter(stationen[m.tisch.id]!, 1.7);
      const fertig = (t: string) => erledigt.has(t);
      teile.push(kiste(3.6, 0.12, 1.2, '#a5713a', p.x, p.y + 0.8, p.z), ...[-1.7, 1.7].flatMap((dx) => [-0.5, 0.5].map((dz) => kiste(0.12, 0.8, 0.12, '#7a4a24', p.x + dx, p.y + 0.4, p.z + dz))));
      // Das Becherglas in der Mitte mit dem, was noch drin ist.
      const oben = p.y + 0.86;
      teile.push([new CylinderGeometry(0.42, 0.42, 0.6, 12, 1, true), '#cfe8ef', [p.x, oben + 0.3, p.z]]);
      if (!fertig('filtern')) teile.push([new CylinderGeometry(0.38, 0.38, 0.18, 12), '#d9c08a', [p.x, oben + 0.09, p.z]]);
      if (fertig('wasser') && !fertig('eindampfen')) teile.push([new CylinderGeometry(0.39, 0.39, 0.1, 12), '#4a86d9', [p.x, oben + 0.26, p.z]]);
      if (!fertig('sieben')) for (const dx of [-0.18, 0.05, 0.2]) teile.push([new SphereGeometry(0.1, 6, 5), '#77706c', [p.x + dx, oben + 0.38, p.z + dx * 0.6]]);
      if (!fertig('magnet')) for (let i = 0; i < 6; i += 1) teile.push(kiste(0.05, 0.05, 0.16, '#3a3a42', p.x - 0.22 + i * 0.09, oben + 0.34, p.z + (i % 2 ? 0.16 : -0.14), [0, i, 0]));
      // Die Häufchen: jedes Herausgeholte liegt für sich.
      const haufen = (dx: number, farbe: string, name: string) => {
        teile.push([new SphereGeometry(0.24, 8, 6), farbe, [p.x + dx, oben, p.z], undefined, [1, 0.6, 1]]);
        schriften.push({ text: name, x: p.x + dx, y: p.y + 1.55, z: p.z, breite: 0.85 });
      };
      if (fertig('sieben')) haufen(-1.45, '#77706c', 'Steine');
      if (fertig('magnet')) haufen(-0.8, '#3a3a42', 'Eisen');
      if (fertig('filtern')) haufen(0.8, '#d9c08a', 'Sand');
      if (fertig('eindampfen')) haufen(1.45, '#f7f4ec', 'Salz');
      return { teile, schriften };
    }
    case 'uhr': {
      const p = dahinter(stationen[m.turm.id]!, 1.8);
      const mitte = { x: p.x, y: p.y + 2.7, z: p.z };
      const { stunde, minute } = uhrstand(lage);
      teile.push(kiste(0.45, 1.8, 0.35, '#7a4a24', p.x, p.y + 0.9, p.z));
      teile.push([new CylinderGeometry(1.1, 1.1, 0.14, 24), '#fbf1d6', [mitte.x, mitte.y, mitte.z], [Math.PI / 2, 0, 0]], [new TorusGeometry(1.1, 0.09, 8, 28), '#7a4a24', [mitte.x, mitte.y, mitte.z + 0.05]]);
      for (let i = 0; i < 12; i += 1) {
        const w = (i * Math.PI) / 6;
        teile.push(kiste(i % 3 ? 0.06 : 0.1, i % 3 ? 0.14 : 0.24, 0.04, '#20140c', mitte.x + Math.sin(w) * 0.88, mitte.y + Math.cos(w) * 0.88, mitte.z + 0.09, [0, 0, -w]));
      }
      teile.push(zeiger(mitte, ((stunde % 12) + minute / 60) * (Math.PI / 6), 0.55, 0.14, '#c0392b', 0.12), zeiger(mitte, (minute * Math.PI) / 30, 0.85, 0.08, '#20140c', 0.16), [new SphereGeometry(0.1, 8, 6), '#d8a531', [mitte.x, mitte.y, mitte.z + 0.18]]);
      const z = uhrRunde(m, erledigt);
      if (z) schriften.push({ text: z.englisch, x: p.x, y: mitte.y + 1.75, z: p.z, breite: 4 });
      schriften.push({ text: zeitText(stunde, minute), x: p.x, y: p.y + 1.2, z: p.z + 0.4, breite: 1.6 });
      return { teile, schriften };
    }
  }
}

/** Das Bewegte: erholte Blumen wachsen, geläutete Glocken schwingen. */
export function LernBewegt({ bau, m, erledigt, lage, stoff }: { bau: AuftragsBau; m: Lernhandgriff; erledigt: ReadonlySet<string>; lage: Lage; stoff: MeshStandardMaterial }) {
  if (m.art === 'pflegen') {
    return (
      <>
        {m.toepfe
          .filter((t) => erledigt.has(t.teil))
          .map((t) => (
            <Waechst key={t.teil} p={dahinter(bau.stationen[t.teil]!, 0.8)} stoff={stoff} />
          ))}
      </>
    );
  }
  if (m.art === 'satz') {
    return (
      <>
        {m.glocken.map((_, i) => (
          <Schwingt key={i} p={dahinter(bau.stationen[glockenId(i)]!)} an={!!lage.gelaeutet?.includes(glockenId(i))} stoff={stoff} />
        ))}
      </>
    );
  }
  return null;
}

function Waechst({ p, stoff }: { p: Stelle; stoff: MeshStandardMaterial }) {
  const mesh = useRef<Mesh>(null);
  const zeit = useRef(0);
  const geo = useMemo(() => netz(blume({ x: 0, y: 0, z: 0 }, 1, 0.08, '#5cae46', false, true)), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((_, dt) => {
    zeit.current = Math.min(3, zeit.current + dt);
    const s = 0.4 + 0.2 * zeit.current;
    mesh.current?.scale.set(s, s, s);
  });
  return <mesh ref={mesh} geometry={geo} material={stoff} position={[p.x, p.y + 0.5, p.z]} />;
}

function Schwingt({ p, an, stoff }: { p: Stelle; an: boolean; stoff: MeshStandardMaterial }) {
  const mesh = useRef<Mesh>(null);
  const zeit = useRef(10);
  const geo = useMemo(() => netz(glockenKoerper(an ? '#ffcf33' : '#b8903a')), [an]);
  useEffect(() => () => geo.dispose(), [geo]);
  // Frisch geläutet: kurz ausschwingen.
  useEffect(() => {
    if (an) zeit.current = 0;
  }, [an]);
  useFrame((_, dt) => {
    zeit.current += dt;
    if (mesh.current) mesh.current.rotation.z = zeit.current < 2 ? Math.sin(zeit.current * 9) * 0.5 * (1 - zeit.current / 2) : 0;
  });
  return <mesh ref={mesh} geometry={geo} material={stoff} position={[p.x, p.y + 2.1, p.z]} />;
}

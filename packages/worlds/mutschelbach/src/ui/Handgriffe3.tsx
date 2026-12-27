/* Die Berg-Handgriffe (#2452) zum Ansehen: Steinmännchen, Fernrohr mit Windrose, Messstellen mit Thermometer. */
import { BoxGeometry, CylinderGeometry, SphereGeometry } from 'three';
import type { AuftragsBau, Lage } from '../auftraege';
import type { Stelle } from '../geschichtsort';
import { fernrohrRichtung, grad, peilrunde, stapelrunde, steinStation, type Berghandgriff } from '../handgriffe3';
import type { HandgriffBild, Schrift } from './Handgriffe';
import type { Teil } from './netz';

const kiste = (w: number, h: number, d: number, farbe: string, x: number, y: number, z: number, dreh?: readonly [number, number, number]): Teil => [new BoxGeometry(w, h, d), farbe, [x, y, z], dreh];

/** Ablage hinter der Stelle, auf der man steht. */
const dahinter = (p: Stelle, weit = 1.1): Stelle => ({ x: p.x, y: p.y, z: p.z - weit });

/** Ein flacher Stein mit `breite` Metern, seine Unterkante bei `y`. */
const stein = (x: number, y: number, z: number, breite: number, farbe = '#9a978c'): Teil => [new SphereGeometry(breite / 2, 7, 5), farbe, [x, y + breite * 0.16, z], undefined, [1, 0.32, 0.85]];

/** Die Breiten eines fertigen Männchens von unten nach oben. */
const BREITEN = [0.9, 0.72, 0.56, 0.42];
const FARBEN = ['#8f8c80', '#a5a296', '#98958a', '#b0ada0'];

function maennchen(p: Stelle, breiten: readonly number[]): Teil[] {
  let y = p.y;
  return breiten.map((b, i) => {
    const teil = stein(p.x, y, p.z, b, FARBEN[i % FARBEN.length]);
    y += b * 0.28;
    return teil;
  });
}

export function bergBild(bau: AuftragsBau, m: Berghandgriff, erledigt: ReadonlySet<string>, lage: Lage): HandgriffBild {
  const { stationen } = bau;
  const teile: Teil[] = [];
  const schriften: Schrift[] = [];
  const schreib = (text: string, p: Stelle, hoehe: number, breite: number) => schriften.push({ text, x: p.x, y: p.y + hoehe, z: p.z, breite });
  switch (m.art) {
    case 'stapeln': {
      const r = stapelrunde(m, erledigt);
      const gestapelt = lage.gestapelt ?? [];
      // Alle Steine sehen gleich aus: Die Breite steht nur auf dem Schild.
      m.bloecke.forEach((_, i) => {
        const p = dahinter(stationen[steinStation(i)]!, 0.8);
        teile.push(kiste(0.9, 0.05, 0.8, '#6f7a55', p.x, p.y + 0.02, p.z));
        if (!r || gestapelt.includes(i)) return;
        teile.push(stein(p.x, p.y + 0.03, p.z, 0.62));
        schreib(r.steine[i]!.text, p, 0.9, 1.2);
      });
      const t = dahinter(stationen[m.turm.id]!, 1.2);
      teile.push(...maennchen(t, gestapelt.map((_, i) => BREITEN[i]!)));
      // Fertige Männchen bleiben daneben stehen.
      m.runden.filter((x) => erledigt.has(x.teil)).forEach((_, i) => teile.push(...maennchen({ x: t.x + 1.3 + i * 1.1, y: t.y, z: t.z - 0.4 }, BREITEN)));
      return { teile, schriften };
    }
    case 'peilen': {
      const p = dahinter(stationen[m.fernrohr.id]!);
      const nr = fernrohrRichtung(lage);
      // Norden ist −z: Von oben gesehen dreht sich das Rohr im Uhrzeigersinn.
      const w = -nr * (Math.PI / 4);
      teile.push(kiste(0.14, 1.2, 0.14, '#4a4a52', p.x, p.y + 0.6, p.z), [new CylinderGeometry(0.4, 0.5, 0.08, 10), '#4a4a52', [p.x, p.y + 0.04, p.z]]);
      teile.push([new CylinderGeometry(0.11, 0.16, 1.1, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.25).rotateY(w), '#c9902f', [p.x, p.y + 1.3, p.z]]);
      // Die Windrose am Boden: Norden ist rot.
      for (let i = 0; i < 8; i += 1) {
        const lang = i % 2 ? 0.6 : 1;
        teile.push([new BoxGeometry(0.08, 0.04, lang).translate(0, 0, -0.35 - lang / 2).rotateY(-i * (Math.PI / 4)), i === 0 ? '#c0392b' : '#fbf1d6', [p.x, p.y + 0.08, p.z]]);
      }
      schreib('N', { ...p, z: p.z - 1.7 }, 0.45, 0.6);
      const r = peilrunde(m, erledigt);
      if (r) schreib(`Blick ${erledigt.size + 1} von ${m.runden.length}`, p, 2.3, 2);
      return { teile, schriften };
    }
    case 'thermo': {
      for (const posten of m.posten) {
        const steht = stationen[posten.teil]!;
        const p = dahinter(steht);
        const fertig = erledigt.has(posten.teil);
        const wert = fertig ? posten.grad : grad(lage);
        const saeule = Math.max(0.05, Math.min(1.3, (wert + 5) * 0.045));
        teile.push(kiste(0.12, 2.1, 0.12, '#7a4a24', p.x, p.y + 1.05, p.z - 0.08), kiste(0.55, 1.55, 0.06, '#fbf6e6', p.x, p.y + 1.45, p.z));
        teile.push(kiste(0.1, saeule, 0.04, '#c0392b', p.x, p.y + 0.8 + saeule / 2, p.z + 0.05), [new SphereGeometry(0.11, 8, 6), '#c0392b', [p.x, p.y + 0.8, p.z + 0.05]]);
        schreib(`${posten.hoehe} m`, p, 2.6, 1.3);
        schreib(`${wert} °C`, { ...p, x: p.x + 0.75 }, 1.35, 1);
      }
      return { teile, schriften };
    }
  }
}

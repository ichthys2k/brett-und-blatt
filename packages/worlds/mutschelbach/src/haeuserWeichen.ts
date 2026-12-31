/*
 * Wohnhäuser weichen Bauplätzen (#2577, „Fabrik überall“): Wo ein Platz liegt, stehen in Stadt und Dörfern keine Häuser, weder
 * zum Sehen noch im Weg. Nur abgeleitet: Die erzeugte Welt bleibt unberührt, ohne Platz steht alles wieder da. Kirche, Mauern,
 * Tore, Rathaus und andere Wahrzeichen bleiben stehen. Rein, ohne three und DOM.
 */
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { schneiden, type Grundflaeche } from './fremdbauten';
import type { Blocker, WeltTeil } from './spec';
import { mitBlockern, type Welt } from './welt';

/** `from` der Wohnhäuser samt Garten: Stadtviertel, Füllung, Brettgasse, Kleinstädte und Dörfer. */
const WOHNHAUS = /^(haus-|fuell-haus-|gasthaus$|brettgasse-haeuser$)|-haus-\d+$/;
/** So nah gehören zwei Teile gleicher Herkunft zum selben Haus (Meter). */
const FUGE = 0.3;

interface Haus extends Grundflaeche {
  from: string;
  teile: number[];
}

const haeuserVon = new WeakMap<Welt, Haus[]>();
const gemerkt = new WeakMap<Welt, { schluessel: string; welt: Welt }>();

const beruehren = (a: Grundflaeche, b: Grundflaeche): boolean => schneiden({ x0: a.x0 - FUGE, z0: a.z0 - FUGE, x1: a.x1 + FUGE, z1: a.z1 + FUGE }, b);

/**
 * Die einzelnen Häuser: Teile gleicher Herkunft, die sich berühren. Die Herkunft allein reicht nicht, die Brettgasse teilt eine
 * für alle Häuser und ein Gartengrundstück heißt wie das nächste Haus.
 */
function haeuser(welt: Welt): Haus[] {
  let liste = haeuserVon.get(welt);
  if (liste) return liste;
  const jeHerkunft = new Map<string, Haus[]>();
  welt.teile.forEach((teil: WeltTeil, i) => {
    const from = teil.from ?? '';
    if (!WOHNHAUS.test(from)) return;
    const { min, max } = placementBox(teil);
    const neu: Haus = { from, x0: min[0], z0: min[2], x1: max[0], z1: max[2], teile: [i] };
    let rest = jeHerkunft.get(from) ?? [];
    // Ein Teil kann zwei Gruppen verbinden; mit jeder Vergrößerung wird erneut gesucht.
    for (let nah = rest.filter((h) => beruehren(h, neu)); nah.length > 0; nah = rest.filter((h) => beruehren(h, neu))) {
      for (const h of nah) {
        neu.x0 = Math.min(neu.x0, h.x0);
        neu.z0 = Math.min(neu.z0, h.z0);
        neu.x1 = Math.max(neu.x1, h.x1);
        neu.z1 = Math.max(neu.z1, h.z1);
        neu.teile.push(...h.teile);
      }
      rest = rest.filter((h) => !nah.includes(h));
    }
    jeHerkunft.set(from, [...rest, neu]);
  });
  liste = [...jeHerkunft.values()].flat();
  haeuserVon.set(welt, liste);
  return liste;
}

/**
 * Die Welt ohne die Häuser, die eine der Flächen berühren. Trifft keines, kommt `welt` selbst zurück, und solange dieselben
 * Häuser weichen, dasselbe Ergebnis: Bühne und Physik bauen nur neu, wenn sich wirklich etwas ändert.
 */
export function ohneHaeuser(welt: Welt, flaechen: readonly Grundflaeche[]): Welt {
  const weg = flaechen.length ? haeuser(welt).filter((h) => flaechen.some((f) => schneiden(f, h))) : [];
  if (weg.length === 0) return welt;
  const teile = new Set(weg.flatMap((h) => h.teile));
  const schluessel = [...teile].sort((a, b) => a - b).join();
  const alt = gemerkt.get(welt);
  if (alt?.schluessel === schluessel) return alt.welt;
  const fest = (b: Blocker) => !weg.some((h) => h.from === b.from && schneiden(h, b));
  const neu = mitBlockern({ ...welt, teile: welt.teile.filter((_, i) => !teile.has(i)) }, welt.blocker.filter(fest));
  gemerkt.set(welt, { schluessel, welt: neu });
  return neu;
}

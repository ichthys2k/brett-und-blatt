import { ankunftMerken } from './mutschelbachPortale';
import { paths } from './router';
import { LOBBY_WORLD_ID } from './worlds';

/*
 * Der Weg zum Graben und zurück (#2577), reine Logik mit sessionStorage: Gegraben wird nur für sich allein. Wer Mats in der Stadt
 * anspricht, verlässt sie dafür und kommt über „Zurück“ wieder bei ihm an, in der Klassenstadt im selben Raum.
 */

export const GRABEN_HEIMWEG_KEY = 'brett-und-blatt:graben-heimweg';
/** Mats am Gartentor (`orte.ts` der Welt). */
export const GRABEN_ORT = 'ort-graben';

/** Steht hier die Welt zum Graben? */
export const amGraben = (hash: string): boolean => {
  const query = new URLSearchParams(hash.split('?')[1] ?? '');
  // Auch im Fabrikspiel (`aufbau=1`) wird am eigenen Grabplatz gegraben.
  return query.get('graben') === '1' || query.get('aufbau') === '1';
};

/** Der gemeinsame Berg, an dem man hier gräbt. */
const bergHier = (hash: string): string | null => new URLSearchParams(hash.split('?')[1] ?? '').get('abbauberg');

/** Die gemeinsame Stadt, in der man hier baut: `offen`, ein Klassencode oder `freunde-<Kennung>`. */
const stadtHier = (hash: string): string | null => new URLSearchParams(hash.split('?')[1] ?? '').get('stadtwelt');

/** Hängt an, was beim Neuladen nicht verloren gehen soll: `stadt=alt` (die alte Stadt) und auf Wunsch `allein=1`. */
export function mitWahl(ziel: string, hash: string, mitAllein = false): string {
  const von = new URLSearchParams(hash.split('?')[1] ?? '');
  const nach = new URLSearchParams(ziel.split('?')[1] ?? '');
  const dazu = [
    ...(von.get('stadt') === 'alt' && !nach.has('stadt') ? ['stadt=alt'] : []),
    ...(mitAllein && von.get('allein') === '1' && !nach.has('allein') ? ['allein=1'] : []),
  ];
  return dazu.length ? `${ziel}${ziel.includes('?') ? '&' : '?'}${dazu.join('&')}` : ziel;
}

/** Adresse der Welt als Rückweg, etwa von einem Spieltisch: ohne Suchteil (bis auf `mitWahl`), aber beim Graben wieder dorthin. */
export function weltAdresse(hash: string): string {
  const stadt = stadtHier(hash);
  if (stadt) return mitWahl(paths.cityWorld(stadt), hash);
  const berg = bergHier(hash);
  const ziel = `${hash.split('?')[0] || paths.menu}${berg ? `?abbauberg=${berg}` : amGraben(hash) ? '?graben=1' : ''}`;
  return mitWahl(ziel, hash, !berg && !amGraben(hash));
}

/** Merkt die Stadt und nennt die Adresse zum Graben. `room`: Code eines privaten Raums; die öffentliche Stadt weist den Platz neu zu. */
export function zumGraben(room: string | undefined, hash: string): string {
  const allein = new URLSearchParams(hash.split('?')[1] ?? '').get('allein') === '1';
  try {
    const heim = room ? paths.worldRoom(LOBBY_WORLD_ID, room) : allein ? paths.worldAlone(LOBBY_WORLD_ID) : paths.world(LOBBY_WORLD_ID);
    globalThis.sessionStorage?.setItem(GRABEN_HEIMWEG_KEY, mitWahl(heim, hash));
  } catch {
    /* ohne Speicher führt „Zurück“ ins Menü */
  }
  return mitWahl(paths.worldDig, hash);
}

/** Wohin „Zurück“ beim Graben führt; `null`, wenn man nicht über Mats kam. Merkt die Ankunft bei ihm. */
export function vomGraben(hash: string): string | null {
  if (stadtHier(hash)?.startsWith('freunde-')) return paths.friendWorlds;
  // Vom Berg geht es zuerst an den eigenen Grabplatz.
  if (bergHier(hash)) return mitWahl(paths.worldDig, hash);
  if (!amGraben(hash)) return null;
  try {
    const ziel = globalThis.sessionStorage?.getItem(GRABEN_HEIMWEG_KEY) ?? null;
    if (!ziel?.startsWith(paths.world(LOBBY_WORLD_ID))) return null;
    globalThis.sessionStorage.removeItem(GRABEN_HEIMWEG_KEY);
    ankunftMerken(GRABEN_ORT);
    return ziel;
  } catch {
    return null;
  }
}

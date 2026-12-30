/*
 * Arbeitsfaden des Echazwerks: rechnet die Fabrik in echtem Tempo, sichert sie auf dem Gerät und schickt der Bühne nur, was
 * sie gerade zeigt. Ruht, solange niemand zusieht, und holt die Zeit danach nach: nach dem Laden, nach dem Verstecken und nach dem
 * Ruhezustand des Geräts, immer auf demselben Weg (`holeNach`).
 */
import { TICKS_PER_SECOND, siteOf, type Site } from '@brett-und-blatt/fabrik';
import { helferAus } from '@brett-und-blatt/fabrik-gelaende/echazwerk/bauplan';
import { MELDEN_AB_MS, gesicherteZeit, takteZwischen } from '@brett-und-blatt/fabrik-gelaende/echazwerk/abwesenheit';
import { Ort, leereFabrik, neueFabrik } from '@brett-und-blatt/fabrik-gelaende/echazwerk/ort';
import { BAHNSTUFE, ENINGEN, PFULLINGEN, SPEC, stufenSpec } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';
import type { AnWerk, Platz, VomWerk } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { DATENBANK, ladeStand, schreibeStand } from './speicher';
import { FAHRT_TAKTE, HAEUSER, START_BRETTER, Stufe, ZUG_LADUNG } from './stufe';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<AnWerk>) => void) | null;
  postMessage: (m: VomWerk, transfer?: Transferable[]) => void;
};

const TAKT_MS = 50;
/** Etwas unter einer Minute: Mehr darf ein Abbruch nicht kosten. */
const SICHERN_MS = 50_000;
/** Rechenzeit fürs Nachholen. */
const NACHHOLEN_MS = 2000;
/** Eine Lücke ab dieser Länge zwischen zwei Runden wird nachgeholt; kürzere sind nur ein Stocken. */
const LUECKE_MS = 5000;

let ort: Ort | null = null;
let platz: Platz = 'echazwerk';
/** Nur in den Spielstufen. */
let stufe: Stufe | null = null;
let sicht: ReadonlySet<number> = new Set();
let ruhe = false;
/** Nur wer die Fabrik als Einziger offen hat, sichert sie. */
let darfSichern = false;
/** Der gesicherte Stand ist beschädigt. Nur wer den Platz ausdrücklich leert, überschreibt ihn. */
let kaputt = false;
/** Uhrzeit, bis zu der die Fabrik gerechnet ist. */
let gerechnetBis = 0;
let soll = 0;
let zuletzt = 0;
let runde = 0;
let gesichertAm = 0;

/** Hält den Stand, bis die Seite endet. Ohne Web Locks gilt das Fenster als einziges. */
function alleinAmStand(name: string): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    void navigator.locks.request(name, { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      return lock ? new Promise<void>(() => {}) : undefined;
    });
  });
}

const dbName = (): string => DATENBANK[platz === 'gross' ? 'echazwerk' : platz];

const frisch = (): Ort => new Ort(neueFabrik(platz));

/** In Pfullingen stehen das Ziel und der Esel; dort wird gezählt. */
const pfullingen = (): Site => siteOf(ort!.factory, PFULLINGEN)!;
/** So viele Bretter liegen in Eningen bereit. */
const eroeffneEningen = (): void => ort?.eroeffne(stufenSpec(BAHNSTUFE, ENINGEN), START_BRETTER);

async function hole(): Promise<Ort> {
  gerechnetBis = Date.now();
  if (platz === 'stufe') stufe = new Stufe();
  if (platz === 'gross') return frisch();
  darfSichern = await alleinAmStand(dbName());
  if (!darfSichern) scope.postMessage({ art: 'hinweis', hinweis: 'fremd' });
  try {
    const stand = await ladeStand(dbName());
    if (!stand) return frisch();
    const { stufe: gemerkt, zeit, ...fabrik } = stand;
    // Die Regeln der Fabrik hängen an der gemerkten Stufe.
    const nummer = Stufe.epocheIn(gemerkt);
    const geladen = stufe ? Ort.laden(fabrik, stufenSpec(nummer), stufenSpec(nummer, ENINGEN)) : Ort.laden(fabrik, SPEC);
    if (geladen instanceof Ort) {
      if (stufe) {
        stufe = Stufe.laden(gemerkt, geladen.site);
        geladen.rest = helferAus(gemerkt);
        if (stufe.epoche >= BAHNSTUFE) {
          geladen.eroeffne(stufenSpec(nummer, ENINGEN), START_BRETTER);
          geladen.wechsle(ENINGEN);
          geladen.rest = helferAus(gemerkt, 'helfer2');
          geladen.wechsle(stufe.ort);
        }
      }
      gerechnetBis = gesicherteZeit(zeit, gerechnetBis);
      return geladen;
    }
    // Nie überschreiben, was sich nicht lesen ließ.
    kaputt = darfSichern && geladen === 'kaputt';
    darfSichern = false;
    scope.postMessage({ art: 'hinweis', hinweis: geladen });
  } catch {
    darfSichern = false;
    scope.postMessage({ art: 'hinweis', hinweis: 'speicher' });
  }
  return frisch();
}

function schickeStufe(): void {
  if (ort && stufe) scope.postMessage({ art: 'stufe', stufe: { ...stufe.stand(ort.site, ort.factory.sites), helfer: [...ort.rest] } });
}

function schickeBau(): void {
  if (!ort) return;
  scope.postMessage({ art: 'bau', bau: ort.bau() });
  schickeLauf();
  scope.postMessage({ art: 'puls', puls: ort.puls() });
  schickeStufe();
}

function schickeLauf(): void {
  if (!ort) return;
  if (sicht.size === 0) return scope.postMessage({ art: 'uhr', takt: ort.site.tick });
  const lauf = ort.lauf(sicht);
  scope.postMessage({ art: 'lauf', lauf }, [lauf.zeilen.buffer]);
}

async function sichern(): Promise<void> {
  if (!ort || !darfSichern) return;
  gesichertAm = performance.now();
  const takt = ort.site.tick;
  try {
    await schreibeStand(dbName(), { ...ort.sichern(), zeit: String(gerechnetBis), ...(stufe ? { stufe: stufe.sichern(ort.restVon(PFULLINGEN), ort.restVon(ENINGEN)) } : {}) });
    scope.postMessage({ art: 'gesichert', takt });
  } catch {
    scope.postMessage({ art: 'hinweis', hinweis: 'speicher' });
  }
}

/** Zurück und Vor haben nichts zu erzählen. */
function ohneSatz(grund: string | null | undefined): string | null | undefined {
  if (ort) ort.satz = null;
  return grund;
}

/** Nach einem Umbau: neues Bild und sichern, oder der Grund, warum er nicht ging. */
function umgebaut(grund: string | null | undefined): void {
  if (grund === undefined) return;
  if (grund !== null) return scope.postMessage({ art: 'abgelehnt', grund });
  schickeBau();
  if (ort?.satz) scope.postMessage({ art: 'meldung', text: ort.satz });
  void sichern();
}

/** Rechnet die Zeit seit der letzten Runde nach, wenn eine Lücke klafft. `true`, wenn etwas geschah. */
function holeNach(): boolean {
  const jetzt = Date.now();
  const ms = jetzt - gerechnetBis;
  const takte = takteZwischen(gerechnetBis, jetzt);
  gerechnetBis = jetzt;
  if (!ort || ms < LUECKE_MS || takte === 0) return false;
  const start = performance.now();
  try {
    const geschehen = ort.nachholen(takte, () => (performance.now() - start) / NACHHOLEN_MS);
    stufe?.ueberspringe(pfullingen());
    if (ms >= MELDEN_AB_MS && ort.site.buildings.size > 0) {
      scope.postMessage({ art: 'rueckkehr', rueckkehr: { ms, ...geschehen, zielOffen: stufe !== null && !stufe.geschafft } });
    }
  } catch (fehler) {
    // Der Stand ist noch der von vorher; es fehlt nur die Zeit.
    console.warn('Echazwerk: Nachholen ging nicht', fehler);
  }
  soll = ort.site.tick;
  zuletzt = performance.now();
  return true;
}

/** Der Bauhelfer baut weiter, sobald es geht, und sagt Bescheid. */
function helfe(): void {
  if (!ort) return;
  const { gebaut, weg } = ort.helfe();
  if (gebaut === 0 && weg === 0) return;
  schickeBau();
  const da = gebaut === 1 ? 'ein Haus' : `${gebaut} Häuser`;
  const text = gebaut ? `Der Bauhelfer hat ${da} dazugebaut.` : 'Wo der Bauhelfer bauen wollte, steht jetzt etwas anderes.';
  scope.postMessage({ art: 'meldung', text: ort.rest.length === 0 && gebaut ? `${text} Alles fertig!` : text });
  void sichern();
}

function weiter(): void {
  if (!ort || ruhe) return;
  if (holeNach()) {
    schickeBau();
    void sichern();
  }
  const jetzt = performance.now();
  const vergangen = jetzt - zuletzt;
  zuletzt = jetzt;
  // Kommt das Gerät nicht nach, läuft die Fabrik langsamer, statt sich aufzuschaukeln.
  soll = Math.min(soll + (vergangen / 1000) * TICKS_PER_SECOND, ort.site.tick + TICKS_PER_SECOND);
  ort.rechne(Math.floor(soll));
  runde++;
  if (runde % 10 === 0) helfe();
  if (stufe?.eselSchritt(pfullingen())) schickeStufe();
  if (stufe?.zaehle(pfullingen())) {
    if (stufe.neuesHaus) scope.postMessage({ art: 'meldung', text: `Haus ${stufe.neuesHaus} von ${HAEUSER} ist fertig!` });
    // Ein Siegel oder geschafft: sofort zeigen und merken.
    schickeStufe();
    void sichern();
  }
  if (runde % 2 === 0) schickeLauf();
  if (runde % 10 === 0) {
    scope.postMessage({ art: 'puls', puls: ort.puls() });
    schickeStufe();
  }
  if (jetzt - gesichertAm > SICHERN_MS) void sichern();
}

scope.onmessage = ({ data }) => {
  switch (data.art) {
    case 'start':
      platz = data.platz;
      void hole().then((geholt) => {
        ort = geholt;
        soll = ort.site.tick;
        zuletzt = gesichertAm = performance.now();
        if (!ruhe) holeNach();
        schickeBau();
        void sichern();
        setInterval(weiter, TAKT_MS);
      });
      return;
    case 'sicht':
      sicht = new Set(data.stuecke);
      return schickeLauf();
    case 'baue':
      return umgebaut(ort?.baue(data.zug));
    case 'zurueck':
      return umgebaut(ohneSatz(ort?.nimmZurueck()));
    case 'vor':
      return umgebaut(ohneSatz(ort?.wiederhole()));
    case 'sichern':
      return void sichern();
    case 'hand': {
      if (!ort || !stufe) return;
      scope.postMessage({ art: 'meldung', text: stufe.trage(ort.site, data.feld) });
      schickeStufe();
      return void sichern();
    }
    case 'saege':
    case 'esel': {
      if (!ort || !stufe || stufe.epoche < 2) return;
      const text = data.art === 'saege' ? stufe.saege(ort.site)
        : ort.site.id === PFULLINGEN ? stufe.eselWeg(ort.site, data.von, data.nach) : 'Der Esel bleibt in Pfullingen.';
      scope.postMessage({ art: 'meldung', text });
      schickeStufe();
      return void sichern();
    }
    case 'zunft':
      if (!ort || !stufe) return;
      stufe.waehle(data.key);
      schickeStufe();
      return void sichern();
    case 'abbestellen':
      if (!ort) return;
      ort.bestelleAb();
      schickeStufe();
      return void sichern();
    case 'weiter':
      if (!ort || !stufe?.weiter(pfullingen())) return;
      const nummer = stufe.epoche;
      ort.setzeSpec((id) => stufenSpec(nummer, id));
      if (nummer >= BAHNSTUFE) eroeffneEningen();
      schickeBau();
      return void sichern();
    case 'ort': {
      if (!ort || !stufe || stufe.epoche < BAHNSTUFE || !siteOf(ort.factory, data.ort)) return;
      stufe.reise(ort.site, data.ort);
      ort.wechsle(data.ort);
      schickeBau();
      return void sichern();
    }
    case 'gueter': {
      if (!ort || !stufe || stufe.epoche < BAHNSTUFE) return;
      const nach = ort.site.id === PFULLINGEN ? ENINGEN : PFULLINGEN;
      if (!ort.gueter(nach, data.ware, ZUG_LADUNG, FAHRT_TAKTE)) return;
      schickeStufe();
      return void sichern();
    }
    case 'neu': {
      if (!ort) return;
      // Neu anfangen räumt ab, die erreichte Stufe bleibt.
      const nummer = stufe?.epoche ?? 1;
      if (stufe) stufe = stufe.vonVorn();
      ort = new Ort(stufe ? leereFabrik(stufenSpec(nummer), nummer >= 2 ? START_BRETTER : 0) : leereFabrik(), ort.bau().fassung);
      if (stufe && nummer >= BAHNSTUFE) {
        eroeffneEningen();
        ort.wechsle(stufe.ort);
      }
      if (kaputt) {
        kaputt = false;
        darfSichern = true;
        scope.postMessage({ art: 'hinweis', hinweis: null });
      }
      soll = 0;
      schickeBau();
      return void sichern();
    }
    case 'ruhe':
      ruhe = data.an;
      zuletzt = performance.now();
  }
};

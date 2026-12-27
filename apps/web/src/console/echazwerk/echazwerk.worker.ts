/*
 * Arbeitsfaden des Echazwerks: rechnet die Fabrik in echtem Tempo, sichert sie auf dem Gerät und schickt der Bühne nur, was
 * sie gerade zeigt. Ruht, solange niemand zusieht; vergangene Zeit wird in dieser Probe nicht nachgeholt.
 */
import { TICKS_PER_SECOND } from '@brett-und-blatt/fabrik';
import { Ort, neueFabrik } from './ort';
import type { AnWerk, Platz, VomWerk } from './protokoll';
import { DB_PROBE, DB_STUFE, ladeStand, schreibeStand } from './speicher';
import { Stufe } from './stufe';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<AnWerk>) => void) | null;
  postMessage: (m: VomWerk, transfer?: Transferable[]) => void;
};

const TAKT_MS = 50;
const SICHERN_MS = 60_000;

let ort: Ort | null = null;
let platz: Platz = 'echazwerk';
/** Nur in der ersten Spielstufe. */
let stufe: Stufe | null = null;
let sicht: ReadonlySet<number> = new Set();
let ruhe = false;
/** Nur wer die Fabrik als Einziger offen hat, sichert sie. */
let darfSichern = false;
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

const dbName = (): string => (platz === 'stufe' ? DB_STUFE : DB_PROBE);

function frisch(fassung = 0): Ort {
  return new Ort(neueFabrik(platz), fassung);
}

async function hole(): Promise<Ort> {
  if (platz === 'stufe') stufe = new Stufe();
  if (platz === 'gross') return frisch();
  darfSichern = await alleinAmStand(dbName());
  if (!darfSichern) scope.postMessage({ art: 'hinweis', hinweis: 'fremd' });
  try {
    const stand = await ladeStand(dbName());
    if (!stand) return frisch();
    const { stufe: gemerkt, ...fabrik } = stand;
    const geladen = Ort.laden(fabrik);
    if (geladen instanceof Ort) {
      if (stufe) stufe = Stufe.laden(gemerkt, geladen.site);
      return geladen;
    }
    // Nie überschreiben, was sich nicht lesen ließ.
    darfSichern = false;
    scope.postMessage({ art: 'hinweis', hinweis: geladen });
  } catch {
    darfSichern = false;
    scope.postMessage({ art: 'hinweis', hinweis: 'speicher' });
  }
  return frisch();
}

function schickeStufe(): void {
  if (ort && stufe) scope.postMessage({ art: 'stufe', stufe: stufe.stand(ort.site) });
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
    await schreibeStand(dbName(), stufe ? { ...ort.sichern(), stufe: stufe.sichern() } : ort.sichern());
    scope.postMessage({ art: 'gesichert', takt });
  } catch {
    scope.postMessage({ art: 'hinweis', hinweis: 'speicher' });
  }
}

/** Nach einem Umbau: neues Bild und sichern, oder der Grund, warum er nicht ging. */
function umgebaut(grund: string | null | undefined): void {
  if (grund === undefined) return;
  if (grund !== null) return scope.postMessage({ art: 'abgelehnt', grund });
  schickeBau();
  void sichern();
}

function weiter(): void {
  const jetzt = performance.now();
  const vergangen = jetzt - zuletzt;
  zuletzt = jetzt;
  if (!ort || ruhe) return;
  // Kommt das Gerät nicht nach, läuft die Fabrik langsamer, statt sich aufzuschaukeln.
  soll = Math.min(soll + (vergangen / 1000) * TICKS_PER_SECOND, ort.site.tick + TICKS_PER_SECOND);
  ort.rechne(Math.floor(soll));
  runde++;
  if (stufe?.zaehle(ort.site)) {
    // Gerade geschafft: sofort zeigen und merken.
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
      return umgebaut(ort?.nimmZurueck());
    case 'vor':
      return umgebaut(ort?.wiederhole());
    case 'sichern':
      return void sichern();
    case 'hand': {
      if (!ort || !stufe) return;
      scope.postMessage({ art: 'meldung', text: stufe.trage(ort.site, data.feld) });
      schickeStufe();
      return void sichern();
    }
    case 'neu':
      if (!ort || !stufe) return;
      stufe = new Stufe();
      ort = frisch(ort.bau().fassung);
      soll = 0;
      schickeBau();
      return void sichern();
    case 'ruhe':
      ruhe = data.an;
      zuletzt = performance.now();
  }
};

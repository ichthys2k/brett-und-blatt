import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEVICE_ONLY_KEYS, LATE_SCOPED_KEYS, SCOPED_KEYS, SCOPED_PREFIXES } from '../src/lib/passes';
import { SYNCED_KEYS } from '../src/lib/settingsBlock';

/*
 * Wächter: Jeder Schlüssel `brett-und-blatt:…` im Quelltext gehört entweder zum Pass (`SCOPED_KEYS` in `passes.ts`, wandert beim
 * Passwechsel mit) oder steht hier mit Grund. Neuer Schlüssel? Was einer Person gehört, kommt in `SCOPED_KEYS`; hierher nur, was für alle
 * am Gerät gilt. `*` steht für einen eingesetzten Teil (`${…}`). Wer einen Schlüssel von hier in `SCOPED_KEYS` umzieht, trägt ihn auch in
 * `LATE_SCOPED_KEYS` ein, damit vorhandene Werte beim aktiven Pass bleiben.
 */
const DEVICE_KEYS: Record<string, readonly string[]> = {
  'Zuletzt offener Platz im Echazwerk; die Fabriken selbst liegen je Gerät in IndexedDB': ['echazwerk-platz'],
  'Bekanntes Gerät bei der Anmeldung mit Spielname: gilt für das Gerät, egal welcher Pass gerade aktiv ist': ['spielgeraet:*'],
  'Verwaltung der Pässe selbst': ['baureset', 'vor-trennung:', 'paesse', 'pass-aktiv', 'pass:', 'pass:*:*', 'pass-pin-versuche', 'passwahl-start', 'passwahl-gefragt', 'sicherung-bekannt', 'karte-loeschen', 'preis-medien-loeschen', 'werkort-loeschen', 'berg-loeschen', 'berg-kennungen-loeschen'],
  'Kennung des Geräts in Zählern, die nur wachsen: muss für alle Pässe gleich bleiben': ['zaehler-geraet', 'farbensortierer:geraet', 'rechnen-kennung'],
  'Ton, Bild und Leistung dieses Geräts': ['ton', 'vibration', 'helligkeit', 'grafik', 'grafik-stufe', 'grafik-bildrate', 'vollbild', 'nacht-heller', 'brett-3d:*', 'brett-3d-ausgefallen:*', 'ort-3d', 'tisch-3d-figuren:*', 'tafelrunde-3d', 'buehne-darstellung', 'figurenstil', 'figurstil', 'texturpaket', 'icon-satz', 'brettstil', 'brezelbach-goldton'],
  'Eingabe und Anordnung auf diesem Bildschirm': ['eingabe', 'maus', 'maus-umkehren', 'mausfang', 'zeiger', 'hud-layout', 'welt-vr-gehen', 'vr-karte', 'handansicht', 'brett-ausblenden', 'zug-bestaetigen', 'einziger-zug', 'vormerken', 'antwortwerkzeug', 'maulwurf-leuchtfelder', '*-sortierung', 'color-and-shape-sortierung', 'dominoes-sortierung', 'market-stalls-sortierung', 'mau-mau-sortierung', 'ten-stages-sortierung', 'uno-sortierung', 'karte-ansicht', 'karte-filter', 'kloetzchenland:anheften', 'kloetzchenland:leiste', 'kloetzchenland:plaetze', 'mutschelbach:plaetze', 'farbenland-rand', 'arena-einstellungen', 'wettschlingen-modus', 'brezelbach-menge', 'lernfilter', 'lernzuordnung', 'helfer:*'],
  'Kulisse und Schmuck dieses Geräts': ['party-kulisse', 'kulisse-wahl', 'kulisse-wahl-spiele', 'kulisse-entwurf', 'schach-zeitreise', 'feste-aus', 'begleiter-am-tisch', 'ladebild'],
  'Schutz und Mitteilungen: gelten für das Gerät, egal wer spielt': ['sprache-erlaubt', 'ruhemodus', 'dorf:schutzblase', 'welt:namen', 'push'],
  'Schon gezeigte Hinweise': ['starthilfe-fabrik:*', 'neuigkeiten-gesehen', 'ausrufer-neu', 'arena-tipps', 'farbenland-tipps', 'tafelrunde-einstieg', 'brezelbach-ausrufe', 'stammtisch-faeden'],
  'Klassen: Was die Leitung für eine Klasse festlegt (nach Klassencode, gilt nur für Pässe in dieser Klasse) und Klassen dieses Geräts': ['klassen-schalter', 'klassen-jahreszeiten', 'klassen-weihnachtsgeschichte', 'klassen-figurenladen', 'klassen-subtraktion', 'klassen-maibaum', 'geraet-klassen', 'klasse-in-kinderpaessen', 'stillarbeit'],
  'Archiv gemeinsamer Quests: zeigt nur, was der aktive Pass selbst geschafft hat': ['klassen-koop-alt'],
  'Laufende Partien an diesem Gerät (auch mehrere Pässe an einem Tisch), nach Kennung der Partie': ['laufende-partie', 'aufgegeben', 'verbucht', 'notizen'],
  'Nur im laufenden Reiter (sessionStorage), je Raum': ['ausgeblendet:*'],
  'Welten dieses Geräts und Buchführung gegen doppelte Ausgabe': ['welt:kloetzchenland:v1', 'welt:kloetzchenland:kiste', 'welt:kloetzchenland:funde', 'welt:kloetzchenland:kreis-anteile', 'welt:kloetzchenland:tausch-anteile', 'welt:kloetzchenland:ofen-anteile', 'welt:dorf:v1', 'welt:brezelbach-3d:v1', 'welt:truhe', 'welt-besitz', 'welt-beiseite:', 'welt-tiere:', 'kloetzchenland:kreislauf', 'dorf:ort', 'weltbau:2:*', 'weltbau:vorlagen', 'weltbau:teilen:*', 'baustelle', 'bahn:*'],
  'Geplante, noch nicht gebaute Gleise neben einer Fabrik: liegen wie die gebauten (`bahn:*`) beim Gerät, nennen Plätze dieser Fabrik und gehen mit ihr weg (`factoryStore.ts`); nie im Pass': ['bahnplan:*'],
  'Spielstände, Bestzeiten und Sammlungen, die immer je Gerät galten: Sie sind keinem Pass zuzuordnen, ein Umzug nähme sie den übrigen Pässen weg': ['bestzeiten', 'lauf:*', 'glockenlauf-geist-2', 'schlitten-geist', 'glockenlauf-mutscheln', 'minigolf-park-best', 'turmplatz-best', 'turmbau-rekord:*:*', 'kloetzchenland:mut', 'stadtauftraege', 'sammelbuch', 'dragon-egg:buch', 'stammtisch-siege', 'stammtisch-raum', 'brezelstand', 'faltwerkstatt', 'module', 'raetsel', 'raetsel-lauf', 'fehler', 'rechnen-erledigt'],
  'Selbst Angelegtes und Merklisten, die immer je Gerät galten: Nach einem Umzug fände der andere Pass sein Eigenes nicht mehr': ['eigene-quests', 'offline-turniere', 'turniervorlagen', 'serien', 'org-antraege', 'org-antraege-gesehen', 'rechnen-entwurf', 'ausgeblendet', 'bilder-zuletzt', 'zettel'],
  'Nur diese Sitzung (sessionStorage)': ['party-stimme', 'raum-einladungen', 'raum-spiel', 'konto-vorgang', 'nachladefehler', 'lernhub-stapel', 'lernwahl', 'preis-tafelwahl', 'stadt-ankunft', 'stadt-standort', 'welt-rueckweg', 'figurenzauber-karte:*', 'graben-heimweg', 'tueftel-herkunft', 'hinweise-gesperrt', 'fehlermeldungen', 'pass-geloescht', 'poker-buehne'],
  'Neben einer Fabrik, nach deren Kennung (gehört damit zum Pass, `factoryStore.ts`): wann Boden verändert wurde, fürs Zuwachsen der Erde': ['fabrik:gruen:', 'fabrik:gruen:*'],
  '„Vorleser prüfen“ (nur Betreiber-Geräte): Markier-Schlüssel und Vorgemerktes, für alle Pässe am Gerät': ['vorleser-pruefung', 'vorleser-markiert'],
  'Letzter Lauf des Benchmarks: misst das Gerät, ohne Namen oder Pass': ['benchmark'],
  'Prüf- und Rückschalter': ['angeln', 'bauen', 'bauwerkzeuge', 'beute', 'formen', 'gross', 'katalog', 'kenneybrezelbach', 'kenneydorf', 'kenneyklotz', 'kenneykulisse', 'kreislauf', 'landschaften', 'licht', 'orte', 'parcours', 'platz', 'tag', 'tiere', 'tische', 'ueberleben', 'umgebung', 'wasser', 'weltklaenge', 'werkzeug', 'wetter', 'zaehmen'],
  'Klassenstufe der eingebauten Rätsel: bewusst nur auf dem Gerät gemerkt, nicht im Pass': ['klassenstufe'],
  'Stufe der Aufgaben in den Geschichten: Einstellung dieses Geräts, nicht im Pass und nie verschickt': ['geschichten-stufe'],
  'Früherer Schlüssel, wird beim Start gelöscht': ['oberflaeche', 'oberflaeche-hinweis'],
  'Kein Speicherschlüssel, sondern Vorspann einer Unterschrift': ['backzeit:', 'lob:', 'quest:', 'wertmarke:', 'sitzung:'],
  'Kein Speicherschlüssel, sondern Sperre (Web Lock), damit nur ein Fenster die Grube sichert': ['graben:*'],
  'Kein Speicherschlüssel, sondern Sperre (Web Lock), damit nur ein Fenster den Werkort eines Passes sichert': ['werkort:*'],
  'Kein Speicherschlüssel, sondern Sperre (Web Lock), damit nur ein Fenster die Fabrik im Gelände sichert': ['fabrik-gelaende:*'],
  'Unverlinkte Probewiese `#/graben`: Zäune, Äcker, Saat und Tiere zum Ausprobieren, ohne Bezug zu einem Pass': ['graben-farm', 'graben-saat', 'graben-tiere'],
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const PREFIX = 'brett-und-blatt:';

function sources(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'test') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) sources(path, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(path);
  }
  return out;
}

/** Alle Schlüssel im Quelltext (ohne Kommentarzeilen) mit einer Fundstelle; eingesetzte Teile als `*`. */
function keysInSource(): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of [...sources(join(ROOT, 'apps/web/src')), ...sources(join(ROOT, 'packages'))])
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (/^\s*(\*|\/\/|\/\*)/.test(line)) continue;
      for (const match of line.matchAll(/['"`](brett-und-blatt:(?:[^'"`$]|\$\{[^}]*\})+)/g)) {
        const key = match[1]!.replace(/\$\{[^}]*\}/g, '*');
        if (!found.has(key)) found.set(key, file.slice(ROOT.length + 1));
      }
    }
  return found;
}

const isScoped = (key: string) => (SCOPED_KEYS as readonly string[]).includes(key) || SCOPED_PREFIXES.some((prefix) => key.startsWith(prefix));
const device = Object.values(DEVICE_KEYS).flat().map((key) => PREFIX + key);

describe('Schlüssel im Gerätespeicher', () => {
  const found = keysInSource();

  it('jeder gehört zum Pass oder steht mit Grund in der Geräte-Liste', () => {
    expect(found.size).toBeGreaterThan(200);
    expect([...found].filter(([key]) => !isScoped(key) && !device.includes(key)).map(([key, file]) => `${key} (${file})`)).toEqual([]);
  });

  it('die Geräte-Liste nennt nichts doppelt, nichts Passbezogenes und nichts, was es nicht mehr gibt', () => {
    expect(new Set(device).size).toBe(device.length);
    expect(device.filter(isScoped)).toEqual([]);
    expect(device.filter((key) => !found.has(key))).toEqual([]);
  });

  it('was mit dem Pass abgeglichen wird, ist je Pass', () => {
    expect(Object.values(SYNCED_KEYS).filter((key) => !isScoped(key))).toEqual([]);
  });

  it('kein Schlüssel steht doppelt in der Pass-Liste; später dazugekommene verlassen das Gerät nur über den Abgleich', () => {
    expect(new Set(SCOPED_KEYS).size).toBe(SCOPED_KEYS.length);
    const synced = Object.values(SYNCED_KEYS);
    expect(LATE_SCOPED_KEYS.filter((key) => synced.includes(key) === DEVICE_ONLY_KEYS.includes(key))).toEqual([]);
  });
});

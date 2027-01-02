import type { ReactNode } from 'react';
import { t } from '../i18n';
import { useFeature } from '../lib/features';
import { PUSH_PUBLIC_KEY } from '../lib/push';
import { paths } from '../lib/router';

/* Texte von Impressum und Datenschutz (#652), eine Quelle für die Konsole (`console/rest/ConsoleRest.tsx`); seit #696 hier statt in `screens/Legal.tsx`. */

/** Die Anbieterangaben stehen hier im Impressum und gleich im Impressum des Blogs auf lipponer.de (bei Änderungen beide nachziehen). */
const IMPRESSUM_URL = 'https://lipponer.de/blog/impressum/';
const SOURCE_URL = 'https://github.com/ichthys2k/brett-und-blatt';
const GITHUB_PRIVACY_URL = 'https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement';
const CLOUDFLARE_PRIVACY_URL = 'https://www.cloudflare.com/de-de/privacypolicy/';

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="font-medium text-accent underline" href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

/** Der Text des Impressums; eine Quelle für die klassische Seite und die Konsole (#652). */
export function ImprintText() {
  return (
    <>
      <p>Brett &amp; Blatt ist ein privates, nicht-kommerzielles Open-Source-Projekt von Cornelius Lipponer aus Reutlingen.</p>
      <h2>Angaben gemäß § 5 DDG</h2>
      <p>
        Cornelius Lipponer
        <br />
        Söderblomstraße 21
        <br />
        72762 Reutlingen
      </p>
      <p>
        <strong>Vertreten durch:</strong>
        <br />
        Cornelius Lipponer
      </p>
      <h2>Kontakt</h2>
      <p>
        Telefon: <a className="font-medium text-accent underline" href="tel:+4917670036452">0176-70036452</a>
        <br />
        E-Mail: <a className="font-medium text-accent underline" href="mailto:impressum@thecrazygerman.de">impressum@thecrazygerman.de</a>
      </p>
      <h2>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</h2>
      <p>
        Cornelius Lipponer
        <br />
        Söderblomstraße 21
        <br />
        72762 Reutlingen
      </p>
      <h2>Verbraucherstreitbeilegung</h2>
      <p>
        Ich nehme nicht an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teil und bin dazu auch nicht verpflichtet.
      </p>
      <p>
        Dieselben Angaben stehen im <ExternalLink href={IMPRESSUM_URL}>Impressum auf lipponer.de</ExternalLink>.
      </p>
      <h2>Quellcode und Lizenzen</h2>
      <p>
        Der Quellcode ist öffentlich: <ExternalLink href={SOURCE_URL}>github.com/ichthys2k/brett-und-blatt</ExternalLink>. Er steht unter der GNU Affero
        General Public License 3.0, Grafiken, Sounds und andere Inhalte stehen unter der Lizenz CC BY-SA 4.0, soweit nicht anders angegeben.
      </p>
      <p>
        Die Soundeffekte hat Cornelius Lipponer mit ElevenLabs erstellt. Sie sind von der freien Lizenz ausgenommen (alle Rechte vorbehalten) und liegen
        nicht im öffentlichen Quellcode.
      </p>
      <p>Die Musik hat Cornelius Lipponer mit Suno erstellt; sie steht unter CC BY-SA 4.0.</p>
      <p>
        Ein Teil der Quizfragen im Kompendium stammt aus der{' '}
        <ExternalLink href="https://opentdb.com">Open Trivia Database (opentdb.com)</ExternalLink>, Lizenz CC BY-SA 4.0, übersetzt und bearbeitet.
      </p>
      <p>
        Der Umriss des Stausees Glems in der 3D-Welt ist aus Kartendaten von{' '}
        <ExternalLink href="https://www.openstreetmap.org/copyright">© OpenStreetMap-Mitwirkende</ExternalLink> abgeleitet, Lizenz Open Database License
        (ODbL).
      </p>
      <h2>Hinweise und Fehler</h2>
      <p>Fehler und Ideen kannst du als „Issue“ auf GitHub melden oder per E-Mail schicken (Adresse siehe Impressum).</p>
      <p>
        <a className="font-medium text-accent underline" href={paths.privacy}>
          {t('legal.privacy')}
        </a>
      </p>
    </>
  );
}

export function PushPrivacy() {
  return (
    <>
      <h2>Hinweise aufs Gerät (Web Push)</h2>
      <p>
        Auf Wunsch schickt der Spieleserver dir eine Meldung aufs Gerät, auch wenn die App geschlossen ist: wenn eine Turnierpartie von dir aufgerufen wird,
        eine Frist bald abläuft, ein Turnier beginnt oder endet oder du in einer Fernpartie am Zug bist. Das ist freiwillig und für das Spielen nicht nötig. Es
        passiert nur, wenn du ausdrücklich „Hinweise einschalten“ wählst und dein Browser es zusätzlich erlaubt; nie beim bloßen Öffnen einer Seite.
      </p>
      <p>
        Auch am Schwarzen Brett („Wer hat Lust?“) gibt es diese Hinweise, ebenfalls nur auf ausdrücklichen Wunsch: wenn jemand auf deinem Zettel „Bin dabei“ sagt, ein
        Vorschlag auf deine Zusage wartet oder dein Raum steht. Dort speichert der Spieleserver das Abo unter einer aus deiner Geräte-Kennung abgeleiteten
        Kurzkennung (nicht unter der Kennung selbst) und vergisst es spätestens nach drei Stunden; mit einem Abo bleibt dein Zettel hängen, auch wenn du die Seite schließt,
        bis er nach 30 Minuten (mit Verlängern später) abläuft. Die Meldung nennt weder Namen noch Spielnamen.
      </p>
      <p>
        Gegen Missbrauch begrenzt der Spieleserver, wie viele Zettel am Schwarzen Brett von demselben Anschluss stehen können (höchstens fünf). Dafür merkt er sich zu
        jedem Zettel nur einen gekürzten Hash deiner Absenderadresse, aus dem sich die Adresse nicht zurückrechnen lässt. Der Hash wird mit dem Zettel gespeichert,
        mit ihm gelöscht (spätestens nach dem Ablauf) und für nichts anderes verwendet.
      </p>
      <p>
        Zwei Verbindungen zwischen Schwarzem Brett und Party sind freiwillig: Nach einem Treffer fragt das Brett, ob die Gruppe als Party zusammenbleiben will. Dafür legt
        der Server eine leere Party an und schickt ihren Code nur an die Beteiligten; wer nicht beitritt, hat keine Party und es wird nichts weiter gespeichert, die leere
        Party wird nach kurzer Zeit gelöscht. Hängt die Leitung einer Party sie als Zettel „Party sucht Mitglieder“ an, ist deren Code für alle sichtbar, solange der
        Zettel hängt (30 Minuten); die Party bleibt danach dauerhaft ohne Sprache. Dasselbe gilt für
        Partys, die das Brett nach einem Treffer anlegt. Bei allen anderen Partys läuft der Ton nie über den Server.
      </p>
      <p>Dafür speichert der Spieleserver beim jeweiligen Turnier oder Raum (Rechenzentren in der EU):</p>
      <ul>
        <li>die Adresse („Endpunkt“) des Push-Dienstes deines Browsers und zwei Schlüssel, mit denen die Meldung nur für dein Gerät lesbar verschlüsselt wird,</li>
        <li>deine Geräte-Kennung und den Zeitpunkt der Anmeldung,</li>
        <li>zum Schutz vor zu vielen Meldungen die Zeitpunkte der zuletzt gesendeten Meldungen (höchstens eine je Art und 30 Minuten) und welche Meldungen schon gesendet wurden.</li>
      </ul>
      <p>
        Die Meldung enthält nur die Art („Du bist am Zug“) und den Link zum Turnier oder Raum, keine Namen und keine Spielinhalte. Sie läuft über den Push-Dienst
        deines Browser-Herstellers (Google, Apple, Mozilla oder Microsoft); dort können Daten in Länder außerhalb der EU gelangen, und es gelten deren
        Datenschutzbestimmungen. Der Inhalt ist Ende-zu-Ende verschlüsselt, der Push-Dienst sieht nur Endpunkt, Größe und Zeitpunkt.
      </p>
      <p>
        Die Daten bleiben, bis du die Hinweise ausschaltest, bis der Push-Dienst das Abo als ungültig meldet oder bis das Turnier (30 Tage nach seinem Ende, Ligen
        nach einem Jahr) bzw. der Raum (Fernpartien 3 Tage nach der letzten Aktivität) gelöscht wird. Widerrufen kannst du jederzeit: in der App mit „Hinweise sind an –
        ausschalten“ (in einem Turnier, in einer Fernpartie oder unter „Einstellungen“) und in den Einstellungen deines Browsers. Auf deinem Gerät merkt sich die App nur,
        dass du Hinweise wünschst (Local Storage); das Abo selbst verwaltet dein Browser.
      </p>
      <p>
        Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die du mit dem Einschalten erteilst und jederzeit mit Wirkung für die Zukunft widerrufen
        kannst. Ein Hinweis ist keine Zustellgarantie; Spielregeln und Fristen hängen nie davon ab, dass eine Meldung ankam.
      </p>
    </>
  );
}

/** Der Text der Datenschutzerklärung; eine Quelle für die klassische Seite und die Konsole (#652). */
export function PrivacyText() {
  const pushHints = useFeature('push-hinweise');
  const friendPush = useFeature('freunde-mitteilung');
  return (
    <>
      <p className="rounded-xl border border-line bg-surface p-4">
        <strong>Kurz gesagt:</strong> Brett &amp; Blatt braucht kein Konto, setzt keine Cookies, verwendet keine Tracker und zeigt keine Werbung.
        Spielstände und Einstellungen liegen auf deinem Gerät. An den Spieleserver bei Cloudflare geht etwas, wenn die App ihn braucht: zum Beispiel beim
        Online-Spielen, Sichern und Abgleichen, Teilen, in Klassen und Turnieren, beim Vorlesen und bei einer technischen Fehlermeldung. Andere Anbieter
        kommen nur bei Funktionen dazu, die du selbst wählst, etwa die Anmeldung mit Google oder Microsoft, das Erzeugen von Lernkarten mit KI oder Hinweise
        aufs Gerät; für Sprache und VR werden Verbindungs-Server von Cloudflare (STUN, TURN) genutzt. Ein Raum wird spätestens 24 Stunden nach der letzten
        Aktivität gelöscht, eine Fernpartie nach drei Tagen. Unter „Ich → Pass → Meine Daten“ kannst du deine Daten herunterladen und deinen Pass löschen.
      </p>

      <h2>Verantwortlich</h2>
      <p>
        Cornelius Lipponer, Reutlingen. Anschrift und Kontaktdaten stehen im Impressum dieser Seite.
      </p>

      <h2>Bereitstellung der Seite durch GitHub Pages</h2>
      <p>
        Die Seite wird über GitHub Pages ausgeliefert. Anbieter ist GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA. Beim Aufruf
        verarbeitet GitHub technisch notwendige Daten, insbesondere deine IP-Adresse, Datum und Uhrzeit, die aufgerufene Datei und Angaben zu Browser und
        Betriebssystem. Das dient der Auslieferung der Seite und der Sicherheit des Dienstes. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; das
        berechtigte Interesse liegt in einer sicheren und zuverlässigen Bereitstellung.
      </p>
      <p>
        Dabei können Daten in die USA übermittelt werden. GitHub ist nach dem EU-US Data Privacy Framework zertifiziert. Wie lange GitHub diese Daten
        speichert, bestimmt GitHub; Näheres steht in der <ExternalLink href={GITHUB_PRIVACY_URL}>Datenschutzerklärung von GitHub</ExternalLink>. Ich selbst
        erhalte keine Zugriffsprotokolle und keine IP-Adressen.
      </p>

      <h2>Online-Partien über Cloudflare</h2>
      <p>
        Wer online spielt, verbindet sich mit dem Spieleserver von Brett &amp; Blatt. Er läuft bei Cloudflare, Inc., 101 Townsend St., San Francisco,
        CA 94107, USA. Eine Verbindung dorthin entsteht, wenn die App den Server braucht, für die unten beschriebenen Funktionen. Außerdem fragt sie auf manchen
        Seiten ab, welche Funktionen freigeschaltet sind (dabei gehen die Codes deiner Klassen und Schulen mit), und holt vorgelesene Texte als Tondatei.
      </p>
      <p>Für einen Raum verarbeitet der Server:</p>
      <ul>
        <li>den Raumcode, die gewählten Spiele, Plätze und Einstellungen,</li>
        <li>deinen Spitznamen und dein Emoji-Bild, die alle im Raum sehen,</li>
        <li>eine zufällige Geräte-Kennung, mit der du nach einem Verbindungsabbruch auf deinen Platz zurückkommst; sie verrät nicht, wer du bist,</li>
        <li>die Spielzüge und den Spielstand, die Uhren sowie Emoji-Reaktionen und vorgefertigte Schnellnachrichten. Einen freien Chat gibt es nicht.</li>
      </ul>
      <p>
        Die Räume werden in Rechenzentren in der EU gespeichert. Ein Raum wird mit allen Daten spätestens 24 Stunden nach der letzten Aktivität gelöscht.
        Eine Ausnahme sind Fernpartien, bei denen man viele Stunden Zeit für einen Zug hat: Sie werden drei Tage nach der letzten Aktivität gelöscht.
        Reaktionen und Schnellnachrichten werden nur weitergeleitet und nicht gespeichert. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO, denn ohne diese
        Daten kann die gewünschte Online-Partie nicht stattfinden.
      </p>
      <p>
        <strong>Sicherung (Narrenhof, Drachenspiel):</strong> Wenn du einen Rettungscode anlegst, verschlüsselt dein Browser je Spiel deinen Stand
        (im Narrenhof Glöckchen, Freischaltungen und Hofchronik, im Drachenspiel deine eigenen Decks und deinen Solo-Fortschritt) mit einem Schlüssel aus diesem Code und legt nur den verschlüsselten Block unter einer daraus abgeleiteten,
        zufälligen Kennung auf dem Spieleserver in der EU ab; ohne den Code kann niemand ihn lesen, auch ich nicht. Name, E-Mail-Adresse oder ein Konto
        braucht es dafür nicht, ein Passkey bleibt bei dir und deinem Passkey-Speicher. Die Sicherung wird gelöscht, wenn sie 400 Tage lang nicht abgerufen
        wurde. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Spielerausweis:</strong> Wenn du einen Spielercode anlegst oder den Ausweis in deine Sicherung legst, verschlüsselt dein Browser deine
        Geräte-Kennung, deinen Spitznamen und dein Emoji-Bild und legt sie auf dieselbe Weise und mit derselben Löschfrist auf dem Spieleserver ab. So
        erkennt dich ein Raum auch auf einem anderen Gerät wieder. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Partiebuch:</strong> Jede beendete Partie trägt dein Gerät im Partiebuch deines Passes ein: Spiel, Zeitpunkt, Dauer, Spielart, Ergebnis und die Mitspieler
        mit Spitzname, Bild und Bot-Stufe (keine Kennungen), dazu Zähler je Spiel. Das Buch liegt zunächst nur auf deinem Gerät. Legst du den Ausweis in deine
        Sicherung oder schützt ihn mit PIN, wird es auf dieselbe Weise verschlüsselt auf dem Spieleserver abgelegt, gelesen werden kann es nur mit deinem Passschlüssel.
        Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Profilbild:</strong> Als Profilbild wählst du „Mein Tier“ oder „Meine Figur“. Wählst du „Meine Figur“, geht die Beschreibung deiner Figur mit Tierbegleiter (nur
        feste Bausteine, kein Foto, kein eigener Text) in Online-Räumen und in der Party an den Spieleserver und ist für die anderen darin sichtbar; er speichert sie so lange wie
        den Raum bzw. die Party. Wählst du „Mein Tier“, ist dein Tier dein Bild; deine Figur sehen die anderen dann nur, wenn du „Am Tisch zeigen“ eingeschaltet hast. Deine Wahl
        liegt auf deinem Gerät und reist mit deinen Einstellungen in die verschlüsselte Sicherung. Ein früher gestaltetes Spielerwappen bleibt dort gespeichert, wird aber nicht
        mehr angezeigt. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Freunde:</strong> Verbindest du dich mit jemandem über einen Freundescode, legen eure Geräte auf dem Spieleserver in der EU verschlüsselte Notizen ab
        (Spitzname, Bild und, wenn du das einschaltest, wo du gerade bist), die nur ihr beide lesen könnt. Lädst du an einen Tisch ein, stehen darin zusätzlich
        Tischcode, Spiel und Zeit. Die Einladung gilt 15 Minuten, eigenen Text kannst du nicht mitschicken. Notizen, die 120 Tage lang niemand ändert, werden
        gelöscht.
      </p>
      {friendPush && (
        <p>
          <strong>Mitteilung bei Einladungen von Freunden.</strong> Wenn du das an deinem Gerät einschaltest (Standard aus), kann dir dein Gerät auch bei
          geschlossener App melden: „Jemand aus deinen Freunden lädt dich an einen Tisch ein“. Dafür legt dein Browser ein Push-Abo an (eine Adresse bei
          seinem Anbieter, z. B. Google, Mozilla, Apple oder Microsoft, und zwei Schlüssel). Der Spieleserver in der EU speichert dieses Abo je Freundschaft
          unter einer zufällig wirkenden Kennung, die nur dein Gerät und das deines Freundes ableiten können, dazu den Zeitpunkt. Namen, Bild, Tisch oder
          Spiel speichert er dafür nicht, und die Mitteilung enthält sie nicht. Schaltest du es aus oder entfernst du den Freund, wird das Abo gelöscht;
          sonst spätestens rund 30 Tage, nachdem du die App zuletzt geöffnet hast. Die Mitteilung läuft über den Push-Dienst deines Browsers, auch
          außerhalb der EU.
        </p>
      )}
      <p>
        <strong>Pass teilen:</strong> Wenn du „Link erstellen“ wählst, verschlüsselt dein Browser einen Schnappschuss (Spitzname, Bild und die Teile, die du ankreuzt) mit einem Zufallsschlüssel,
        der nur im Link hinter dem „#“ steht und nie an den Server geht. Der Spieleserver in der EU speichert nur die verschlüsselten Daten unter einer aus dem Schlüssel abgeleiteten Kennung und den
        Prüfwert eines Schreibgeheimnisses, das auf deinem Gerät bleibt. Mit „Teilen beenden“ wird alles gelöscht; ohne Abruf löscht der Server den Schnappschuss nach einem Jahr. Wer den Link hat,
        kann den Schnappschuss lesen. Das Bild („Als Bild“) entsteht auf deinem Gerät. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Eigene Pakete:</strong> Deine Pakete (Paare aus zwei Feldern, z. B. Vokabeln) liegen in deinem Pass und reisen mit der verschlüsselten Sicherung auf deine Geräte. Wählst du „Link erstellen“, verschlüsselt dein Browser das
        Paket mit einem Zufallsschlüssel, der nur im Link hinter dem „#“ steht; der Spieleserver in der EU speichert nur die verschlüsselten Daten und den Prüfwert eines Schreibgeheimnisses, das auf deinem Gerät bleibt. „Teilen beenden“ löscht sie,
        ohne Abruf löscht der Server sie nach einem Jahr. Es gibt keine öffentliche Liste. Wer den Link hat, kann das Paket lesen. Spielst du eine Partie mit einem eigenen Paket, gehen dessen Paare (höchstens 18) mit der Partie an die Mitspielenden. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Anki-Pakete teilen:</strong> Importierte Anki-Pakete liegen auf deinem Gerät (im Browser-Speicher) und gehen nicht an den Server. Wählst du „Link erstellen“, verpackt dein Browser das Paket mit seinen Bildern und Tönen (ohne deinen Lernstand),
        verschlüsselt es mit einem Zufallsschlüssel, der nur im Link hinter dem „#“ steht, und legt es als eine Datei im Speicherdienst Cloudflare R2 (Rechtsraum EU) ab. Der Spieleserver speichert dazu nur den Prüfwert eines
        Schreibgeheimnisses, das auf deinem Gerät bleibt, die Größe und den Zeitpunkt des letzten Abrufs; Cloudflare sieht nur verschlüsselte Daten. „Teilen beenden“ löscht alles; ohne Abruf löscht der Server das Paket nach einem Jahr.
        Es gibt keine öffentliche Liste. Wer den Link hat, kann das Paket lesen. Teile nur Pakete, die du teilen darfst. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Bau aus dem Welt-Editor teilen:</strong> Teilst du deinen Bau per Link, verschlüsselt dein Browser ihn mit einem Zufallsschlüssel, der nur im Link
        steht, und legt ihn wie ein geteiltes Paket in Cloudflare R2 (Rechtsraum EU) ab; der Spieleserver speichert dazu den Prüfwert eines
        Schreibgeheimnisses, die Größe und den Zeitpunkt des letzten Abrufs. Wer den Link hat, kann den Bau ansehen und laden. Ersetzen oder löschen kann ihn
        nur das Gerät, das ihn geteilt hat; ohne Abruf löscht der Server ihn nach einem Jahr. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Arbeitsblätter am Gerät:</strong> Gibt eine Lehrkraft ein Arbeitsblatt an Kinder weiter, verschlüsselt ihr Browser den Blattinhalt samt Lösungen mit einem Zufallsschlüssel, der nur im Link steht; der Spieleserver in der EU speichert nur
        die verschlüsselten Daten, den Prüfwert eines Schreibgeheimnisses, die Größe und den Zeitpunkt des letzten Abrufs. „Nicht mehr teilen“ löscht sie, ohne Abruf löscht der Server sie nach einem Jahr. Die Antworten, die beim Lösen eingegeben werden, bleiben
        ausschließlich im Speicher dieses Geräts: Sie gehen weder an den Server noch an die Lehrkraft und reisen nicht mit dem Spielerpass. „Antworten löschen“ entfernt sie. Eine Ausnahme ist das Abgeben eines Blatts der Klasse (nächster Absatz).
      </p>
      <p>
        <strong>Arbeitsblätter und Unterrichtsstunden:</strong> Deine Arbeitsblätter und Unterrichtsstunden liegen in deinem Pass. Legst du den Ausweis in deine Sicherung oder schützt ihn mit PIN, reisen sie in deinem Browser verschlüsselt auf deine
        anderen Geräte; der Spieleserver in der EU speichert nur unlesbare Daten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Antworten an die Klassenleitung abgeben:</strong> Gibt die Leitung ein Arbeitsblatt an ihre Klasse, kannst du deine Antworten abgeben. Das ist freiwillig: Erst nach deiner Zustimmung und nur mit dem Knopf „Abgeben“ geht etwas vom Gerät. Die Leitung sieht dann unter deinem Namen in der Klasse je Aufgabe deine Antwort und ob
        sie richtig ist, dazu je Aufgabe, wie viele Abgaben richtig sind; Zeiten, Versuche, Noten und Notizen auf den Schreibflächen gehen nicht mit. Dein Gerät verschlüsselt die Antworten so, dass nur die Leitung sie öffnen kann. Der Spieleserver in der EU speichert diese unlesbaren Daten, deine zufällige Kennung in der Klasse, das Blatt, den Zeitpunkt und die Größe; Titel und Linkschlüssel
        des Blatts liegen in der Klasse, er könnte das Blatt selbst also lesen. Du kannst die Abgabe zurückziehen. Sie wird auch gelöscht, wenn du die Klasse verlässt oder entfernt wirst, wenn die Leitung das Blatt zurücknimmt oder die Klasse auflöst, und spätestens nach 90 Tagen. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), bei Kindern unter 16 Jahren die der Eltern (Art. 8 DSGVO).
      </p>
      <p>
        <strong>Klassen:</strong> Legst du eine Klasse an oder trittst bei, speichert der Spieleserver in der EU den Namen der Klasse, die Geräte-Kennung jedes Mitglieds (zum Ausweisen, sie wird nie anderen
        Mitgliedern gezeigt) sowie Spitzname und Bild. Alle Mitglieder sehen Spitzname und Bild der anderen Mitglieder (ein früher eingetragenes Wappen bleibt beim Server gespeichert, bis du die Klasse verlässt, wird aber nicht mehr angezeigt); Fremde ohne Mitgliedschaft sehen nur den
        Namen der Klasse. Dazu legt dein Gerät eine „Klassenkarte“ ab (und führt sie nach Partieende nach): je nach Einstellung der Leitung und deiner eigenen Wahl deine Stempel, die Zahl deiner Pokale je Spiel, deine Lieblingsspiele, deinen Album-Fortschritt (nur die Zahl der Funde je Spiel) und deine Bot-Wertung (aggregierte Elo-Leistungszahl, Zahl der Partien und Siege gegen Bots; nie Codes, Kennungen oder Lernstände einzelner Karten); du kannst jeden Teil abwählen. Schaltet die Leitung die Rangliste ein, können Mitglieder die Bot-Wertung und Pokale je Spiel in einer Übersicht vergleichen. Öffnet ein Mitglied einen Raum für die Klasse, merkt sich der Server den Raumcode und wer ihn geöffnet hat für sechs Stunden und zeigt ihn nur Mitgliedern der Klasse; der Raum selbst ist nicht öffentlich. Mehrere Leitungen teilen die Klassenausweise: Dafür legt eine Leitung einen verschlüsselten Block ab (nur Zeitpunkt, Kurzkennungen der Empfänger und unlesbare Daten), den nur die Leitungen der Klasse mit ihrem Schlüssel öffnen können; gehört die Klasse zu einer Schule, prüft der Server vor dem Ernennen und beim Abruf, dass die Mitleitung dort Lehrkraft ist. Wird eine Leitung entzogen oder geht sie, löscht der Server den Block sofort; was die Person schon in ihrem Pass hat, bleibt dort. Die Leitung kann Mitglieder entfernen und die Klasse auflösen; du kannst jederzeit gehen. Eine Klasse ohne Aktivität wird nach einem Jahr gelöscht. Legt die Leitung Klassenausweise an, entstehen dabei auf dem Spieleserver Ausweise für die Kinder (nur Spitzname und ein Tierbild als Platzhalter) mit Spielercode und Start-PIN; die zugehörigen Codes
        speichert die Leitung verschlüsselt in ihrem eigenen Pass, um vergessene PINs zurückzusetzen. Für die Anmeldung an Klassengeräten
        (Gesicht antippen, vier Bilder eingeben) vergibt die Leitung je Kind eine zufällige Anmeldekennung; der Spieleserver zeigt jedem, der den
        Klassencode kennt, eine Liste mit Spitzname, Bild und Anmeldekennung der Kinder und speichert je Kind ein Schloss wie beim Spielercode
        (Prüfwert der vier Bilder mit dem Pfeffer, Zähler der Fehlversuche, im Browser verschlüsselter Ausweis). Das Gerät merkt sich die Klassen,
        an denen es angemeldet wurde, nur lokal. Bei Schulklassen ist die Schule
        für die Teilnahme der Kinder verantwortlich. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Klassentiere auf der Stillarbeits-Wiese:</strong> Bist du Mitglied einer Klasse, schickt dein Gerät dem Spieleserver dein Passtier (nur Art, Fell
        und Muster) und damit auch den Zeitpunkt deiner letzten Anmeldung: beim Beitritt und danach, während du die App benutzt, in Abständen (etwa alle 30 Minuten) oder wenn sich das Tier ändert.
        Gespeichert wird bei deiner Mitgliedschaft nur der letzte Stand. Nur die Leitung der Klasse bekommt beides zu deinem Eintrag; die Wiese selbst zeigt die
        zwölf zuletzt angemeldeten Tiere ohne Namen. Gelöscht wird es, wenn du die Klasse verlässt oder entfernt wirst und wenn die Klasse gelöscht wird.
        Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Gemeinsame Quests in der Klasse:</strong> Gibt die Leitung der Klasse eine gemeinsame Aufgabe, speichert der Spieleserver die Aufgabe mit ihrem
        Text, das Ziel und je Mitglied nur eine Zahl, wie viel es beigetragen hat. Angezeigt wird allen nur die Summe. Verlässt du die Klasse, bleibt dein
        Beitrag ohne Zuordnung in der Summe. Nimmt die Leitung die Aufgabe weg oder wird die Klasse gelöscht, werden die Zahlen gelöscht. Rechtsgrundlage ist
        Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Lernkarten mit KI erzeugen:</strong> Unter „Lernen → Erstellen“ kannst du Karten von einer KI schreiben lassen. Dafür trägst du einen eigenen
        Schlüssel bei Anthropic, Google oder OpenAI ein. Er liegt im Speicher dieses Browsers bei deinem Spielerpass; mit „Im Spielerpass mitnehmen“ (Standard) wandert er wie die übrigen Pass-Daten Ende-zu-Ende verschlüsselt auf deine anderen Geräte – der Spieleserver speichert dann nur unlesbare Daten.
        Beim Erzeugen schickt dein Browser Thema, Klassenstufe, Lernart, Anzahl und ein gewähltes Foto (Tafelbild, Arbeitsblatt) direkt an den gewählten Anbieter; das Foto wird vorher auf deinem Gerät verkleinert und ohne Metadaten (Ort, Gerät, Aufnahmezeit) neu gespeichert (Anthropic PBC, Google LLC bzw. OpenAI,
        jeweils USA); Brett &amp; Blatt sieht davon nichts. Für diese Übermittlung und die Abrechnung gelten die Bedingungen und die Datenschutzerklärung
        deines Kontos beim Anbieter. Lehrkräfte einer Schule und Schüler, denen ihre Lehrkraft das erlaubt, können stattdessen den Weg „Brett &amp; Blatt“
        wählen: Dann gehen Thema, Klassenstufe, Lernart, Anzahl und bei Lehrkräften ein gewähltes Foto über den Spieleserver in der EU an Anthropic PBC (USA,
        Modell Claude Haiku), der Server leitet sie nur weiter und speichert sie nicht. Er zählt dabei je Lehrkraft die Anfragen im Monat, je Schüler die
        Anfragen in der Woche (zu deiner Kennung in Schule bzw. Klasse) und die Kosten im Monat; mit dem neuen Monat bzw. der neuen Woche beginnt die Zählung neu. Gib dort keine Namen oder anderen Daten von Schülerinnen und Schülern ein und fotografiere keine Gesichter. „Schlüssel löschen“ entfernt ihn – bei mitgenommenem Schlüssel auch auf den anderen Geräten des Passes.
      </p>
      <p>
        <strong>Bibliothek der Schule:</strong> Lehrkräfte einer Schule können eigene Anki-Pakete in die Bibliothek ihrer Schule stellen. Dafür speichert der
        Spieleserver in der EU bei der Schule Name, Fach, Stufe und Kartenzahl des Pakets, wer es eingestellt hat (Spielername) und den Linkschlüssel, mit dem
        das Paket (verschlüsselt in Cloudflare R2, EU) geöffnet wird. Er zeigt das nur Lehrkräften, Leitung und Betreibern derselben Schule und könnte das Paket
        mit dem Schlüssel lesen. Wer ein Paket einstellt, kann es jederzeit zurückziehen; Kopien, die andere schon geholt haben, bleiben bei ihnen.
      </p>
      <p>
        <strong>Öffentliche Lernpakete-Bibliothek:</strong> Lehrkräfte einer bestätigten Schule können eigene Anki-Pakete unter CC BY-SA 4.0 einreichen. Anders als sonst liegt ein solches Paket unverschlüsselt in Cloudflare R2; nach der Freigabe durch den Betreiber kann
        jede Person es ohne Anmeldung ansehen und herunterladen. Gespeichert werden dazu Name, Fach, Klassenstufe, Thema, der gewählte Spitzname als Urheberangabe, Lernarten, Kartenzahl, Größe, Zeitpunkte, der Code der Schule (nicht öffentlich) und ein Prüfwert der
        Geräte-Kennung, damit nur du dein Paket zurückziehen kannst. Ein Jahr nach der Freigabe entfernt der Server Spitzname und Schulcode von dem Paket; das Paket bleibt, und du kannst es weiter zurückziehen.
        Abgelehnte und zurückgezogene Dateien werden gelöscht; Kopien, die andere schon geholt haben, bleiben bei ihnen. Meldungen zu Inhalten oder Rechten bitte an die Kontaktadresse im Impressum.
      </p>
      <p>
        <strong>Pakete und Lernstand in der Klasse:</strong> Die Leitung kann Anki-Pakete in die Klasse legen. Dafür speichert der Spieleserver in der EU den Namen des Pakets und den Linkschlüssel, mit dem das Paket (verschlüsselt in Cloudflare R2, EU) geöffnet wird; er gibt den
        Schlüssel nur an Mitglieder der Klasse weiter und könnte das Paket damit lesen. Legt die Leitung ein Zeitfenster fest, speichert der Server dazu den ersten und den letzten Tag; außerhalb davon gibt er das Paket nicht heraus. Schon übernommene Kopien bleiben auf den Geräten. Schaltet die Leitung „Lernstand“ ein, erscheint für jedes Mitglied zuerst ein Hinweis, und erst nach der Zustimmung (bei Kindern: der Eltern) legt das Gerät den Lernstand
        der Pakete dieser Klasse ab: die Kennungen der Karten, wie oft sie wiederholt und vergessen wurden, die Art des Lernstands, Zahl und Zeitpunkt der Antworten der letzten Tage und die Lerntage in Folge, nichts anderes aus deinem Pass (keine Partien, keine Notizen).
        Der Stand wird auf deinem Gerät mit einem Schlüssel verschlüsselt, den nur die Leitung öffnen kann; der Spieleserver speichert nur diese unlesbaren Daten und den Zeitpunkt der Ablage. Du kannst die Zustimmung jederzeit widerrufen oder die Klasse verlassen; dann wird der
        abgelegte Stand gelöscht. Schaltet die Leitung den Lernstand aus oder löst sie die Klasse auf, wird er ebenfalls gelöscht; eine Klasse ohne Aktivität wird nach einem Jahr gelöscht. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), bei Kindern unter 16 Jahren
        die der Eltern (Art. 8 DSGVO). Schaltet die Leitung „Fällige Karten der Klasse“ ein, kann dein Gerät nach deiner Zustimmung anonym melden, welche Karten der Klassenpakete bei dir fällig sind (nur die Kennungen der Karten, ohne Namen und Zahlen). Der Spieleserver speichert die
        Meldung je Gerät, damit eine neue die alte ersetzt, zeigt der Leitung aber nur eine Liste der in der Klasse am häufigsten fälligen Karten, und erst ab drei Meldungen. Du kannst die Zustimmung jederzeit widerrufen; dann wird deine Meldung gelöscht.
      </p>
      <p>
        <strong>Werkzeug-Zugang einer Klasse:</strong> Die Leitung kann für ein Programm auf ihrem Rechner einen Zugang erzeugen, der nur Pakete in diese Klasse legen und deren Zeitfenster setzen darf. Der Spieleserver speichert dazu einen Namen,
        einen Prüfwert des Zugangscodes, wer ihn angelegt hat, wann er angelegt und zuletzt genutzt wurde. Jede Leitung kann ihn widerrufen; gibt die anlegende Person die Leitung ab, erlischt er.
      </p>
      <p>
        <strong>Mutschelland in der Klasse:</strong> Die Leitung kann Mutschelland für die Klasse abschalten. Ein gemeinsames Klassenziel zählt nur eine Summe der Backzeit, die Mitglieder beitragen;
        der Spieleserver speichert dafür je Klasse die Summe und je Mitglied einen Beitragszähler (ohne Namen, Spielstand oder Mutschelzahl). Wer die Klasse verlässt, dessen Zähler wird gelöscht, die Summe bleibt.
        Beim Klassen-Maibaum merkt sich der Spieleserver je Klasse, welche der sechs Zunftschilder hängen und welches Mitglied sie angehängt hat; die Namen sehen nur die Mitglieder derselben Klasse, und wer die Klasse verlässt, dessen Schild bleibt ohne Namen hängen.
        Schaltet die Leitung den Karten-Abschnitt „Mutschelland“ ein, enthält deine Klassenkarte zusätzlich die Stufe deines Dorfs, die Zahl deiner Bewohner und Stempel und die Gesamtzahl der Mutscheln, die du je gebacken hast (daran ordnet die Klasse die Dörfer, wenn die Leitung die Rangliste zeigt); du kannst diesen Teil abwählen.
      </p>
      <p>
        <strong>Backzeit-Gutscheine:</strong> Wer einen Gutschein für Mutschelland einlöst (Link <code>#/einloesen/…</code>), schickt den Gutschein-Code und einen zufälligen
        Quittungs-Wert an den Spieleserver. Der Server prüft, ob der Gutschein echt ist, und speichert dauerhaft nur die Kennung des Gutscheins, den Zeitpunkt und
        einen Hashwert des Quittungs-Werts, damit jeder Gutschein nur einmal gilt. Name, Pass, Gerät oder Mutschelland-Stand erfährt der Server dabei nicht. Wie bei
        jeder Anfrage verarbeitet Cloudflare dabei technisch die IP-Adresse; die Bremse gegen Fehlversuche merkt sich einen daraus abgeleiteten Absender für kurze
        Zeit. Noch nicht eingelöste Gutscheine bleiben nur in deinem Browser.
      </p>
      {/* Backzeit-Briefkasten (docs/spiele/hausauftraege-backzeit.md, Abschnitt 9) – freigegeben von Cornelius am 13.12.2026. */}
      <p>
        <strong>Backzeit-Briefkasten:</strong> Verbindest du deinen Pass per QR-Code mit dem Briefkasten von zu Hause (Link <code>#/verbinden/…</code>), erzeugt dein
        Browser einen zufälligen Geräte-Schlüssel. Der Spieleserver in der EU speichert je Briefkasten nur dessen Kennung (eine Zufallszahl aus der Hausautomation
        deiner Familie), einen Hashwert des Geräte-Schlüssels, die noch nicht abgeholten Gutschein-Codes und ungefähr den Tag des letzten Zugriffs. Solange die App
        offen ist, fragt sie den Briefkasten alle paar Minuten ab. Name, Pass, Gerät oder Mutschelland-Stand erfährt der Server dabei nicht. Eingelöste Gutscheine
        verschwinden aus dem Briefkasten; mit „Verbindung lösen“ löschst du ihn, und nach 13 Monaten ohne Zugriff löscht der Server ihn von selbst. Wie bei jeder
        Anfrage verarbeitet Cloudflare technisch die IP-Adresse. Die Verbindung selbst bleibt nur in deinem Browser.
      </p>
      {/* Briefkasten aus der Rettungskarte (ebd., Abschnitt 9.7) – freigegeben von Cornelius am 13.12.2026. */}
      <p>
        <strong>Briefkasten über die Rettungskarte:</strong> Deine Eltern können stattdessen deine Rettungskarte in ihrer Hausautomation scannen. Deren Browser
        rechnet aus dem Rettungscode eine Briefkasten-Kennung aus; gespeichert wird zu Hause und beim Spieleserver nur diese Kennung, nie der Rettungscode,
        und aus der Kennung lässt sich der Code nicht zurückrechnen. Hast du einen Rettungscode und Mutschelland schon benutzt, rechnet dein Browser dieselbe
        Kennung aus und fragt höchstens alle 30 Minuten beim Spieleserver nach, ob es diesen Briefkasten gibt. Gibt es ihn nicht, speichert der Server dabei
        nichts. Gibt es ihn, holt jedes Gerät mit deinem Pass die Gutscheine ab, und der Server merkt sich zusätzlich einen Hashwert des daraus abgeleiteten
        Schlüssels. „Auf diesem Gerät nicht mehr abholen“ schaltet das nur auf diesem Gerät ab; den Briefkasten selbst schalten deine Eltern ab.
      </p>
      {/* Passbild, Dorfstand und Lob über den Briefkasten (#1575–#1578, Schalter `briefkasten-pass`) – von Cornelius freigegeben am 14.12.2026; der Satz zum Aussehen des Tierbegleiters ist ein Entwurf zur Freigabe durch Cornelius. */}
      <p>
        <strong>Passbild, Dorfstand und Lob über den Briefkasten:</strong> Ist dein Pass mit einem Briefkasten von zu Hause verbunden, schickt dein Browser auch dein Passbild dorthin (nur das Tier-Emoji, nie deinen Namen) und das Aussehen deines Tierbegleiters, damit er zu Hause genauso aussieht: Art des Tieres, Fellfarbe, Muster und Zubehör wie Hut, Brille oder Schal als kurzer Text, nichts von dir selbst.
        Spielst du Mutschelland, kommen zwei Zahlen deines Dorfs dazu: Mutscheln im Vorrat und Mutscheln pro Minute. Das geschieht nur bei offener App: nach einer Änderung
        höchstens alle 5 Minuten, ohne Änderung alle 30 Minuten. Der Spieleserver in der EU speichert beim Briefkasten jeweils nur den letzten Stand und
        dessen Uhrzeit. Die Hausautomation deiner Familie kann ihn mit der Briefkasten-Kennung lesen und auf dem Familienbildschirm zeigen. Deine Eltern
        können dir aus ihrer Hausautomation ein Lob schicken: einen kurzen Text (höchstens 140 Zeichen) und/oder einen Stempel. Die Hausautomation
        unterschreibt es, damit niemand sonst etwas einwerfen kann. Das Lob liegt beim Spieleserver, bis deine App es abgeholt hat, und wird dann dort
        gelöscht. In deinem Pass bleibt es und reist verschlüsselt mit dem Pass auf deine anderen Geräte. Ohne Briefkasten wird nichts davon geschickt. Mit
        „Verbindung lösen“ löschst du beim Server auch Passbild, Aussehen des Tierbegleiters, Dorfstand und noch nicht abgeholtes Lob; einen Briefkasten über die Rettungskarte schalten
        deine Eltern ab. Nach 13 Monaten ohne Zugriff löscht der Server alles von selbst.
      </p>
      {/* Quests von zu Hause (#1655), docs/datenschutz-quest-familie.md – von Cornelius am 2.1.2027 freigegeben. */}
      <p>
        <strong>Quests von zu Hause:</strong> Über einen verbundenen Briefkasten können Eltern aus ihrer Hausautomation eine Aufgabe schicken (Titel, kurzer Text
        und auf Wunsch ein Absender), sie als erledigt bestätigen und „erst die Aufgabe, dann das Spiel“ ein- oder ausschalten (Standard: aus). Die
        Hausautomation unterschreibt jede Nachricht. In Titel und Text gehören keine Namen von Kindern, Adressen oder Telefonnummern. Aufgaben und
        Bestätigungen liegen beim Spieleserver, bis deine App sie abgeholt hat. Deine App meldet zurück nur je Aufgabe von zu Hause ihre Kennung und wie viele
        Schritte geschafft sind – keinen Namen des Kindes, keine Spielstände und keine Ergebnisse. Diese Zahlen und der Schalter bleiben im Briefkasten, bis sie geändert werden oder der Briefkasten gelöscht wird (spätestens
        nach 13 Monaten ohne Zugriff). Auf dem Gerät liegen die Aufgaben und der Schalter beim Pass; in die Sicherung für andere Geräte kommen sie
        nicht. Wird die Verbindung gelöst („Verbindung lösen“, das kann auch das Kind), ist der Schalter sofort aus und es werden keine Zahlen mehr gemeldet. Rechtsgrundlage ist die Einwilligung der Eltern, die die Funktion einrichten (Art. 6 Abs. 1 lit. a, Art. 8 DSGVO).
      </p>
      {/* Echtzeit-3D-Welten und serverseitige Weltspeicherung (#1611, #1621, Welt-Plätze #1850, Schalter `welten-speichern`) – freigegeben von Cornelius am 19.12.2026. */}
      <p>
        <strong>Echtzeit-3D-Welten (Gipfelhüpfer, Mutschelland 3D, Klötzchenland):</strong> Alle 3D-Welten laufen im Browser auf deinem Gerät; eigene Dörfer,
        Bauwerke und Bestzeiten werden standardmäßig ausschließlich lokal im Browser gespeichert (localStorage). Spielst du gemeinsam in einem Online-Raum,
        werden Positionen, Figuren und Bau-Änderungen während der laufenden Runde direkt zwischen den Mitspielern (WebRTC) oder als Ausweichweg über den
        Spieleserver ausgetauscht und nach Ende des Raums nicht dauerhaft auf dem Server gespeichert. Hat dein Pass einen Geräte-Abgleich, legt der Spieleserver in der EU
        den Stand deiner Klötzchenland-Welt beim Spielen von selbst auf einem Welt-Platz ab, damit du sie auf anderen Geräten wieder öffnen kannst: bis zu zehn
        Plätze je Pass. Ohne Geräte-Abgleich und für die bis zu drei Klassenwelten deiner Klasse wird nur gesichert, wenn du das ausdrücklich tust.
        Gespeichert werden nur, welche Welt es ist, ihr Startwert, die geänderten Blöcke und der Inhalt der Kisten, dazu der Zeitpunkt des Sicherns –
        keine Namen, keine Chat-Nachrichten, kein Verlauf und nicht, wer was gebaut hat. Deine Plätze findet der Server nur über eine Kennung, die dein
        Browser aus einem zufälligen Geheimnis deines Passes berechnet; Klassenwelten sehen und laden nur Mitglieder der Klasse; überschreiben oder löschen kann sie nur die Leitung der Klasse. Es gibt keine öffentliche
        Liste fremder Welten. Du kannst einen Platz oder alle deine Server-Welten jederzeit löschen, die Leitung einer Klasse ihre Klassenwelten; wird
        eine Klasse aufgelöst, sind ihre Welten mit gelöscht. Plätze, die 400 Tage lang niemand öffnet oder sichert, löscht der Server von selbst.
        Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (das Sichern und Mitnehmen deiner Welt).
      </p>
      {/* Geteilte Welten (#1850, Schalter `welten-teilen`) – freigegeben von Cornelius am 28.12.2026. */}
      <p>
        <strong>Gemeinsame Welten:</strong> Du kannst eine Klötzchenland-Welt freigeben und andere mit einem Link einladen. Wer den Link annimmt, kann darin
        bauen, auch wenn du nicht da bist. Dafür speichern wir auf unserem Server die Welt, den Namen, den jede Person selbst gewählt hat, und
        einen Prüfwert ihres Schlüssels. Die Namen und die Welt sehen nur die Eingeladenen. Wir speichern nicht, wer welchen Block gebaut hat, und es gibt
        keinen Chat. Nur du lädst ein und kannst jemanden herausnehmen; was gebaut wurde, bleibt. Du kannst jederzeit gehen. Beendest du die Freigabe, wird
        die gemeinsame Welt gelöscht. Nach 400 Tagen ohne Zugriff löschen wir sie selbst.
      </p>
      {/* Gruppen im Aufbauspiel (#2577), gelöscht am 30.12.2026 – Satz freigegeben von Cornelius am 30.12.2026, wortgleich mit docs/datenschutz-aufbau-gruppen.md. */}
      <p>
        Gruppen im Aufbauspiel gibt es nicht mehr. Ihre Stände sind gelöscht, technische Sicherungen bei Cloudflare spätestens nach 30 Tagen.
      </p>
      {/* Gemeinsame Stadt (#2577, Schalter `stadtwelt`) – freigegeben von Cornelius am 30.12.2026, wortgleich mit docs/datenschutz-stadtwelt.md. */}
      <p>
        <strong>Gemeinsam bauen in der Stadt:</strong>
        {' '}
        Bauen und graben alle an derselben Stadt, speichert der Spieleserver in der EU diesen gemeinsamen Stand: was gegraben und gebaut ist, was im
        gemeinsamen Lager liegt und was du im Beutel hast. Damit niemand auf Dauer etwas kaputt machen kann, hält der Server außerdem rund 30 Tage
        lang fest, wer wann an welcher Stelle etwas verändert hat. In deiner <strong>Klassenstadt</strong> steht dabei deine Kennung in der Klasse.
        Dieses Protokoll sehen nur die Leitung und die Mitleitung deiner Klasse; der Betreiber könnte es technisch einsehen. Die Leitung kann damit
        Änderungen zurücknehmen und jemanden für eine Zeit vom Bauen ausschließen. In der <strong>öffentlichen Stadt</strong> stehen dort eine
        zufällige Kennung und der Name, den du selbst gewählt hast; das sieht nur der Betreiber. Zu jedem Bauwerk merkt sich die öffentliche Stadt
        die Kennung, damit nur du es abreißen kannst. Gibst du in der Stadt einen Auftrag zum Abtragen oder Aufschütten, speichert der Spieleserver den Auftrag (wo, wie hoch, wie dringend) und die Erde, die dabei anfällt, und merkt sich dazu deine Kennung. Was Arbeiter für deinen Auftrag am Boden ändern, steht im Protokoll wie deine eigenen Änderungen. Die anderen sehen den Auftrag, aber nicht, von wem er ist. Anhalten und abbrechen können ihn in der Klassenstadt alle, in der öffentlichen Stadt nur du und der Betreiber. Die Kennung am Auftrag wird gelöscht, wenn er fertig oder abgebrochen ist, spätestens zusammen mit deinem Beutel. Die Geräte der anderen bekommen deine Kennung nicht, sondern nur eine Ersatznummer, die bei jedem Gerät anders ist und nach dem Besuch
        nicht weiter gilt. Unter dieser Nummer rechnen sie mit, was du baust und im Beutel hast; angezeigt wird ihnen dein Beutel nicht. Seid
        ihr nur wenige, können sie trotzdem erraten, was von dir ist.
        Setzt du eine Baustelle oder planst du ein Gleis, speichert der Spieleserver sie, bis gebaut ist oder jemand sie abbricht. In der{' '}
        <strong>öffentlichen Stadt</strong> merkt sich der Server dazu deine Kennung, damit nur du und der Betreiber sie abbrechen oder das
        geplante Gleis bauen können und die Träger nur dein Material holen. In der Klassenstadt steht daran keine Kennung, und alle dürfen sie
        abbrechen oder bauen. Die Kennung an Baustelle oder Planung wird gelöscht, sobald gebaut oder abgebrochen ist, spätestens zusammen mit
        deinem Beutel; dann verschwinden auch deine offenen Baustellen und Planungen. Wer etwas gesetzt, geplant, gebaut oder abgebrochen hat
        und wann, steht wie alles andere rund 30 Tage im Protokoll.
        Texte, Bilder oder Sprache werden nicht gespeichert, und das Protokoll dient nicht zur
        Bewertung. Verlässt du die Klasse, wird dein Beutel sofort gelöscht, deine Einträge im Protokoll nach rund 30 Tagen. Wird die Klasse
        aufgelöst, verschwindet ihre ganze Stadt. In der öffentlichen Stadt kannst du Beutel und Namen jederzeit löschen, sonst verschwindet der
        Name rund 30 und der Beutel rund 90 Tage nach deinem letzten Besuch; auch hier bleibt das Protokoll rund 30 Tage. Was du gebaut hast, bleibt
        ohne deine Kennung stehen. In den technischen Sicherungen des Anbieters Cloudflare bleibt Gelöschtes höchstens 30 weitere Tage.
      </p>
      {/* Private Welt mit Freunden (#2577, Schalter `freundeswelt`) – freigegeben von Cornelius am 30.12.2026, wortgleich mit docs/datenschutz-freundeswelt.md. */}
      <p>
        <strong>Private Welt mit Freunden.</strong>
        {' '}
        Baust du mit Freunden in einer privaten Welt (bis zu acht Personen, hinein kommt man nur mit einem Einladungslink), speichert der
        Spieleserver in der EU euren gemeinsamen Stand: den Namen, den du im Spiel gewählt hast, was gegraben und gebaut ist, was im gemeinsamen
        Lager liegt und was du im Beutel hast. Damit niemand auf Dauer etwas kaputt machen kann, hält der Server außerdem rund 30 Tage lang fest,
        wer wann an welcher Stelle etwas verändert hat. Sehen können den Stand und die Namen nur die Personen in der Welt, das Protokoll nur die
        Person, die sie leitet; der Betreiber könnte beides technisch einsehen. Wer leitet, kann damit Änderungen zurücknehmen, jemanden für eine
        Zeit vom Bauen ausschließen und Personen herausnehmen. Die Geräte der anderen bekommen zu dem, was du baust und im Beutel hast, nur eine Ersatznummer, die bei jedem Gerät anders ist und nach
        dem Besuch nicht weiter gilt. In der Mitgliederliste steht neben deinem Namen eine andere Nummer, sodass sich beides nicht über die
        Nummern verbinden lässt. Seid ihr nur wenige, können die anderen trotzdem erraten, was von dir ist.
        Setzt ihr eine Baustelle oder plant ihr ein Gleis, speichert der Spieleserver sie, bis gebaut ist oder jemand sie abbricht. Daran steht
        keine Kennung, und alle in der Welt dürfen sie abbrechen oder bauen. Wer etwas gesetzt, geplant, gebaut oder abgebrochen hat und wann,
        steht wie alles andere rund 30 Tage im Protokoll.
        Texte, Bilder oder Sprache werden nicht gespeichert. Verlässt du die Welt oder wirst
        du herausgenommen, werden dein Name und dein Beutel sofort gelöscht, deine Einträge im Protokoll nach rund 30 Tagen; was du gebaut hast,
        bleibt stehen. Geht die letzte Person oder kommt 400 Tage niemand, wird die ganze Welt gelöscht. In den technischen Sicherungen des
        Anbieters Cloudflare bleibt Gelöschtes höchstens 30 weitere Tage.
      </p>
      {/* Gemeinsame Abbauberge (#2577, Schalter `abbauberge`) – freigegeben von Cornelius am 28.12.2026. */}
      <p>
        <strong>Gemeinsame Abbauberge:</strong> Gräbst du an einem Berg in der Stadt, speichert der Spieleserver in der EU, wie der Berg aussieht, und unter einem zufälligen Schlüssel deines Geräts,
        wie viel von welchem Stoff du dort insgesamt gegraben hast und wann zuletzt. So kommt nach einem Verbindungsabbruch alles genau einmal in deinem
        Beutel an. Einen Namen speichert der Berg nicht. Wer gerade in derselben
        Stadt ist, sieht wie überall dort deine Figur und den Namen, den du selbst gewählt hast. Du kannst den Eintrag jederzeit löschen, sonst verschwindet er 90
        Tage nach dem letzten Stich. In den technischen Sicherungen des Anbieters Cloudflare bleibt Gelöschtes höchstens 30 weitere Tage.
      </p>
      <p>
        <strong>Spielname und vier Bilder:</strong> Richtest du diese Anmeldung ein, rechnet dein Browser aus Spielname und Bildern zwei Werte aus; die
        Bilder selbst verlassen dein Gerät nie. Der Spieleserver in der EU speichert unter einer aus dem Spielnamen berechneten Kennung einen Prüfwert, einen
        Zufallsanteil und, im Browser verschlüsselt, deine Geräte-Kennung, deinen Namen, dein Bild und die Schlüssel zu den Bereichen deines Passes, die du zum
        Spielen brauchst (nicht zu Klassenausweisen, KI-Schlüsseln, geteilten Paketen oder Unterrichtsmaterial). Dazu zählt er falsche Versuche und merkt sich
        höchstens zehn Geräte, die sich schon richtig angemeldet haben (nur Prüfwert, Fehlerzahl und Zeitpunkt). Nach zehn falschen Eingaben muss man warten,
        höchstens 15 Minuten. Wer deinen Spielnamen und deine Bilder kennt, kann als du spielen. Mit der Rettungskarte kannst du unter „Geräte &amp; Sicherheit“ jederzeit neue Bilder holen oder die Anmeldung
        abschalten; beim Abschalten wird der Eintrag auf dem Server gelöscht. Ein mit den Bildern angemeldetes Gerät fragt beim Start und
        zwischendurch nach, ob die Anmeldung noch gilt. Nach dem Abschalten oder nach neuen Bildern sichert es seinen Stand und meldet sich ab, sobald
        es die App online öffnet: Anmeldung, Name und Freunde werden dort entfernt, Spielstände bleiben auf dem Gerät. Das hilft nicht gegen jemanden,
        der die Schlüssel absichtlich aus einem Gerät kopiert hat. Auch „Pass überall
        löschen“ auf dem Gerät, auf dem du die Anmeldung eingerichtet hast, entfernt sie. Ungenutzt verfällt sie nach 400 Tagen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b und f DSGVO.
      </p>
      <p>
        <strong>PIN oder Passwort (Schloss):</strong> Wenn du deinen Ausweis mit PIN oder Passwort schützt, rechnet dein Browser aus Spielercode und
        PIN bzw. Passwort zwei Werte aus. Die PIN selbst verlässt dein Gerät nie. Der Spieleserver in der EU speichert nur einen Prüfwert, den er mit einem
        geheimen Schlüssel des Betreibers (dem „Pfeffer“, der nicht im Speicher liegt) bildet, einen mit demselben Schlüssel verschlüsselten Zufallsanteil,
        den im Browser verschlüsselten Ausweis und einen Zähler der Fehlversuche mit der Zeit der letzten Sperre. Nach fünf falschen Eingaben muss man
        warten, ab zehn verdoppelt sich die Wartezeit mit jedem Fehler bis höchstens sieben Tage; die Rettungskarte (Rettungscode) setzt ihn sofort zurück. Zusätzlich zählt der Server, wie oft von einer
        IP-Adresse aus nicht vorhandene Codes oder falsche PINs versucht werden, und speichert diesen Zähler je Adresse höchstens 24 Stunden nach dem letzten gezählten Versuch. Das Schloss wird gelöscht,
        wenn es 400 Tage lang nicht abgerufen wurde. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b und f DSGVO (Schutz vor Missbrauch).
      </p>
      <p>
        <strong>Pässe auf ein anderes Gerät übertragen (QR-Code oder Kurzcode):</strong> Beim Verbinden zweier Geräte speichert der Spieleserver in der
        EU für höchstens drei Minuten einen Kurzcode, je Gerät einen öffentlichen Einmal-Schlüssel, einen kurzen Gerätenamen (Browser und System, z. B.
        „Edge · Windows“) und die übertragenen Pässe als verschlüsselten Umschlag. Den Schlüssel zum Öffnen haben nur die beiden Geräte; der Server kann
        den Inhalt nicht lesen. Sobald das empfangende Gerät den Umschlag abholt oder der Vorgang abgebrochen wird, ist alles gelöscht. Anfragen an nicht
        vorhandene Codes zählt der Server je Absender, um Durchprobieren zu verhindern. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (die gewünschte
        Übertragung).
      </p>
      <p>
        <strong>Anmeldung mit Google oder Microsoft (freiwillig):</strong> Du kannst ein Google- oder Microsoft-Konto (auch ein Schul- oder Arbeitskonto) mit
        deinem Pass verknüpfen und dich damit auf einem neuen Gerät anmelden. Dabei leitet dich der Spieleserver zum Anbieter weiter (Google Ireland Limited,
        Gordon House, Barrow Street, Dublin 4, Irland, bzw. Microsoft Ireland Operations Limited, One Microsoft Place, Dublin 18, Irland; die Anbieter können
        Daten in die USA übermitteln). Angefordert wird nur die Anmeldung („openid“), keine E-Mail-Adresse und kein Name. Der Spieleserver erhält vom
        Anbieter die feste Kennung deines Kontos, bildet daraus mit dem geheimen Schlüssel des Betreibers (dem „Pfeffer“) einen Prüfwert und verwirft die
        Kennung wieder. Gespeichert werden der Prüfwert, ein mit dem Pfeffer verschlüsselter Zufallsanteil, der im Browser verschlüsselte Inhalt (dein Pass mit
        Passschlüssel) und, wenn du „Konto + PIN“ wählst, ein Prüfwert deiner PIN samt Zähler der Fehlversuche. <strong>Wichtig:</strong> Bei „nur Konto“
        könnte, wer dein Konto übernimmt oder wer den Spieleserver samt Pfeffer betreibt, den Pass öffnen; bei „Konto + PIN“ nicht. Die Verknüpfung kannst du
        jederzeit im Pass lösen, dann wird das Schloss gelöscht; es verfällt sonst nach 400 Tagen ohne Abruf. Der Prüfwert ist ein Pseudonym und zählt als
        personenbezogenes Datum. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO) durch die Verknüpfung. Kinder unter 16 Jahren brauchen
        dafür das Einverständnis ihrer Eltern; Schulen entscheiden selbst, ob Schülerkonten Apps von außen anmelden dürfen. Ohne Verknüpfung wird nichts an
        Google oder Microsoft übermittelt. Scheitert eine Anmeldung, reicht der Spieleserver nur den kurzen Fehlercode des Anbieters an deinen Browser
        weiter, damit er dir eine passende Meldung zeigen kann; gespeichert wird davon nichts. Nach der ersten Anmeldung auf einem Gerät fragt der Pass einmal,
        ob du ein Konto verknüpfen möchtest; ob und wann er wieder fragen darf, merkt sich nur dein Gerät.
      </p>
      <p>
        <strong>Party:</strong> Gründest du eine Party oder trittst ihr bei, speichert der Spieleserver in der EU den Party-Code, deinen Spitznamen, dein Bild und
        deine Figur, eine zufällige Kennung deines Geräts für diese Party, wer die Leitung hat und was gerade gespielt wird. Die anderen in der Party sehen
        Spitzname, Bild und Figur. Die Party wird gelöscht, wenn 15 Minuten lang niemand verbunden ist. Sprache läuft direkt zwischen den Geräten (siehe
        Sprachchat) und wird nicht gespeichert. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Turniere:</strong> Wenn du ein Turnier anlegst, dich einschreibst oder die Turnierseite öffnest, speichert der Spieleserver in der EU den
        Namen des Turniers, deine Geräte-Kennung, deinen Spitznamen und dein Emoji-Bild sowie Paarungen und Ergebnisse. Alle Eingeschriebenen sehen
        Spitznamen, Bilder und Ergebnisse, die Geräte-Kennung sieht niemand. Ein Turnier, in dem nie gespielt wurde oder das nicht beendet und nicht
        weitergeführt wird, wird nach 7 Tagen gelöscht (bei längeren Rundenfristen nach einer Rundenfrist). Ein beendetes Turnier mit Ergebnissen wird
        30 Tage nach seinem Ende gelöscht, eine Liga mit Ergebnissen oder ein auf Wunsch länger aufbewahrtes Turnier nach einem Jahr. Zum Aufräumen führt
        der Server eine Liste aller Turniere (Name, Spitzname der Leitung, Zahl der Teilnehmer, Zeitpunkt), auch der nicht öffentlichen, die nur der Betreiber
        einsehen kann; mit dem Turnier verschwindet auch der Eintrag. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        <strong>Serien:</strong> Legt die Leitung eine Serie an und ordnet ihr Turniere zu, speichert der Spieleserver in der EU den Namen der Serie, die
        Geräte-Kennung der Leitung und von jedem beendeten Turnier Name, Spitznamen der Teilnehmer, Platzierungen und Ergebnisse der Partien sowie
        je Teilnehmer eine daraus abgeleitete Kurzform der Geräte-Kennung (ein Pseudonym, mit dem derselbe Mensch über mehrere Turniere erkannt wird; die
        Kennung selbst ist daraus nicht zu lesen). Wer die Adresse der Serie kennt, sieht Spitznamen, Platzierungen, Punkte und Elo-Zahlen. Die Serie wird ein Jahr
        nach der letzten Aktivität gelöscht; die Leitung kann sie jederzeit löschen oder verlängern. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b und f DSGVO.
      </p>
      <p>
        <strong>Verein oder Schule (Organisationen):</strong> Stellst du einen Antrag auf eine Gruppe oder bist du Mitglied einer, speichert der Spieleserver in der EU
        deine Geräte-Kennung, deinen Spitznamen, dein Tierbild, den Namen und die Art der Gruppe, deine Rollen darin
        (etwa Leitung, Schiedsrichter oder Anmeldung) und ein Protokoll, wer wann welche Rolle vergeben, angenommen, abgelehnt oder entzogen hat (nur die
        öffentlichen Kurzkennungen und Spitznamen, keine Geräte-Kennungen). Bei einem Antrag kommen der Zweck, den du angibst, der Zeitpunkt und zur Begrenzung der Anträge ein Prüfwert deines Anschlusses hinzu; der
        Betreiber der Seite sieht ihn ohne deine Geräte-Kennung und gibt die Gruppe frei oder lehnt ab. Entschiedene Anträge werden 30 Tage nach der
        Entscheidung gelöscht, unentschiedene nach 90 Tagen. Einladungs-Codes
        gelten einen Tag und nur einmal. Mitglieder sehen die Mitgliederliste mit Rollen; Einladungen und Protokoll sehen nur Betreiber und Leitung. Ordnet die Leitung ein
        Turnier oder eine Serie der Gruppe zu, gelten die Rollen dort, und der Server fragt sie bei der Gruppe ab. Eine Klasse zählt dabei als Gruppe: Ihre Leitung hat die
        Rolle der Leitung. Das Gerät merkt sich, dass es einen Antrag gestellt hat, nur in seinem Speicher. Eine Gruppe ohne Aktivität wird nach einem Jahr gelöscht; du
        kannst jederzeit austreten, der Betreiber der Gruppe kann Mitglieder entfernen, und der Betreiber der Seite kann eine Gruppe sperren oder auflösen. Ordnet eine
        Lehrkraft ihre Klasse einer Schule zu, speichert der Spieleserver in der Schule den Code und Namen der Klasse und wer den Antrag gestellt hat (Kurzkennung),
        in der Klasse Code und Namen der Schule; Betreiber und Leitung der Schule sehen die Liste ihrer Klassen und Anträge, bestätigen, lehnen ab oder lösen die
        Zuordnung. Öffnet ein Vereinsmitglied einen Raum für den Verein, merkt sich der Server den Raumcode und wer ihn geöffnet hat (Kurzkennung) für sechs Stunden und zeigt ihn nur Mitgliedern des Vereins; der Raum selbst ist nicht öffentlich. Betreiber und Leitung der Schule können eine zugeordnete Klasse ansehen: Mitglieder mit Spitzname und Bild sowie die Stempelwand
        (nicht Pakete, Lernstände oder Kennungen). Wer den Code der Schule kennt, sieht die Namen ihrer Klassen (für Schulgeräte, die alle Klassen der Schule
        kennen); das Gerät merkt sich die Schule nur lokal. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b und f DSGVO.
      </p>
      <p>
        Beim Verbindungsaufbau verarbeitet Cloudflare außerdem technisch notwendige Daten wie deine IP-Adresse, Datum und Uhrzeit sowie Angaben zum
        Browser, um die Verbindung herzustellen und den Dienst vor Angriffen zu schützen (Art. 6 Abs. 1 lit. f DSGVO). Dabei können Daten in die USA
        übermittelt werden. Cloudflare ist nach dem EU-US Data Privacy Framework zertifiziert. Wie lange Cloudflare diese Daten speichert, bestimmt
        Cloudflare; Näheres steht in der <ExternalLink href={CLOUDFLARE_PRIVACY_URL}>Datenschutzerklärung von Cloudflare</ExternalLink>. Ich selbst
        werte keine Zugriffsprotokolle aus. Gegen Durchprobieren und Missbrauch zählt der Spieleserver bestimmte Vorgänge je IP-Adresse (etwa falsche Codes
        und neu angelegte Daten); diese Zähler werden höchstens 24 Stunden nach dem letzten gezählten Vorgang gelöscht.
      </p>

      {PUSH_PUBLIC_KEY && pushHints && <PushPrivacy />}

      <h2>Sprachchat in privaten Räumen</h2>
      <p>
        In privaten Räumen (nur wer den Raumcode hat) kannst du mit den anderen sprechen – in der Web-App wie in der VR-App –, sobald die Raumleitung den
        Sprachchat für ihren Raum eingeschaltet hat. Eine Altersabfrage gibt es nicht; die Raumleitung trägt die Verantwortung für ihre Gruppe. Das Mikrofon geht erst an, wenn
        du ausdrücklich „Mitsprechen“ wählst und es im Browser erlaubst; du kannst dich jederzeit stumm schalten, aussteigen oder einzelne Mitspieler für dich
        stumm schalten. Die Stimme läuft direkt zwischen den Geräten (WebRTC) und wird weder auf dem Spieleserver noch sonst irgendwo aufgezeichnet oder
        gespeichert. Der Spieleserver vermittelt nur den Verbindungsaufbau und weiß, wer gerade mitspricht. Dabei erfahren die Geräte im Sprachchat
        gegenseitig ihre IP-Adressen. Für den Verbindungsaufbau wird der STUN-Server von Cloudflare genutzt, in schwierigen Netzen gegebenenfalls ein
        TURN-Server von Cloudflare, der die verschlüsselten Daten nur durchleitet. Wer eine Person „meldet“, schaltet sie für alle im Raum stumm, bis die
        Raumleitung sie wieder freigibt. Der Raum merkt sich dafür nur, wer stumm ist, und das nur, solange es den Raum gibt; wer gemeldet hat und was
        gesagt wurde, wird weder gespeichert noch weitergegeben. In öffentlichen Räumen gibt es keinen Sprachchat. Rechtsgrundlage ist Art. 6
        Abs. 1 lit. a DSGVO (deine Einwilligung durch das Einschalten des Mikrofons), die du jederzeit durch Aussteigen widerrufen kannst.
      </p>
      {/* Sprache in Welt-Räumen (#1873): in der Klassenstadt seit 25.12.2026 an (Schalter `klassenstadt-sprache`), in den übrigen privaten Welt-Räumen (`weltsprache`) weiter aus. */}
      <p>
        <strong>Sprache in 3D-Welten:</strong> In der Klassenstadt (dem festen Raum einer Klasse, nur für ihre Mitglieder) gibt es Sprache. In den übrigen
        privaten Welt-Räumen (Klötzchenland, Rumpelpfad u. a., nur mit Raumcode) kann die Raumleitung Sprache erst erlauben, sobald diese Funktion
        freigeschaltet ist; bis dahin gibt es sie dort nicht. Du hörst nur Figuren in deiner Nähe (etwa 8
        Blöcke, höchstens 8 Stimmen), und das Mikrofon sendet nur, solange du die Sprechtaste gedrückt hältst. Über dem Kopf der Sprechenden erscheint ein
        Lautsprecher-Zeichen. Die Stimme läuft direkt zwischen den Geräten, wird nirgends aufgezeichnet oder gespeichert und der Spieleserver speichert nichts
        davon. In der Personenkarte kannst du jede Person für dich stumm schalten oder melden (gemeldete Personen sind stumm). In öffentlichen Welten (auch in der
        Stadt Mutschelbach) und in der Taverne gibt es keine Sprache. Weil wir das Alter nicht prüfen können, ist Sprache auf einem Gerät erst eingeschaltet, wenn Eltern oder die
        Lehrkraft das unter „Pass, Geräte &amp; Sicherheit“ ausdrücklich erlauben (Standard: aus).
      </p>

      {/* Bestenliste der Speedruns in der Klasse (#1765, Schalter `speedrun-liste`) – Text von Cornelius am 21.12.2026 freigegeben; der Schalter ist in Produktion aus. */}
      <p>
        <strong>Bestenliste der Speedruns in der Klasse (nur nach Freischaltung):</strong> In den Lauf-Strecken der 3D-Welten misst die App deine Zeit. Nur wenn
        diese Funktion freigeschaltet ist <em>und</em> die Leitung deiner Klasse die Rangliste eingeschaltet hat (Standard: aus), kann deine beste Zeit je Strecke
        in der Bestenliste deiner Klasse erscheinen. Wer nicht in einer Klasse ist oder wessen Klasse die Rangliste nicht eingeschaltet hat, schickt nie etwas ab.
        Gesendet werden Strecke, Zeit, Zahl der Rücksprünge, eine Startmeldung und die Aufzeichnung deiner Eingaben während des Laufs (Richtung, Sprung, Hecht,
        Leiter als Zahlenfolge, ohne Ton, Bild, Text und Mitspieler); sie dient nur dazu, die Zeit zu prüfen. Gezeigt werden die besten zehn je Strecke und dein eigener
        Platz mit dem Namen und dem Bild deiner Klassenkarte, nur den Mitgliedern deiner Klasse, nie klassenübergreifend oder öffentlich. Sehr schnelle Zeiten sieht
        zunächst nur die Leitung. Gespeichert wird je Strecke und Gerät nur die Bestzeit im Speicher deiner Klasse auf dem Spieleserver. Verlässt du die Klasse,
        werden deine Zeiten gelöscht; löst die Leitung die Klasse auf oder schaltet sie die Rangliste aus, wird nichts mehr angenommen oder gezeigt. Deine Bestzeiten
        auf dem eigenen Gerät bleiben bei dir.
      </p>

      <h2>VR-App (vr.spiele.lipponer.de)</h2>
      <p>
        Die VR-App für die Meta Quest nutzt denselben Spieleserver wie diese Seite; dafür gilt das oben Gesagte. Sie wird von Cloudflare Pages ausgeliefert, wobei
        Cloudflare wie oben technisch notwendige Daten wie deine IP-Adresse verarbeitet. Sitzen mehrere Leute mit Brille im selben Raum, schicken sich die Brillen
        Kopf- und Handpositionen direkt zu (WebRTC), damit ihr euch als Figuren seht. Dabei erfahren die Brillen gegenseitig ihre IP-Adressen; der Spieleserver
        vermittelt nur den Verbindungsaufbau und speichert weder Positionen noch Adressen. Kommt keine direkte Verbindung zustande, geht höchstens einmal je
        Sekunde nur die Kopfposition über den Spieleserver an die anderen Brillen, ohne gespeichert zu werden. Für den Verbindungsaufbau wird der STUN-Server von
        Cloudflare genutzt, bei schwierigen Netzen gegebenenfalls ein TURN-Server von Cloudflare, der die Daten nur durchleitet. Wer am Handy oder Rechner
        spielt, sendet keine Positionen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>

      <h2>Öffentliche Taverne in der VR-App</h2>
      <p>
        In der öffentlichen Taverne begegnest du Fremden (höchstens 16 je Taverne). Alle dort sehen den Namen, den du gewählt hast (bitte einen Spitznamen, keinen
        vollen echten Namen). Sprachchat gibt es dort nicht. Die Positionen laufen ausschließlich über den TURN-Server von Cloudflare, der die
        verschlüsselten Daten nur durchleitet; so erfahren die anderen Geräte deine IP-Adresse nicht. Du kannst andere für dich ausblenden oder melden. Melden zwei
        Gäste dieselbe Person, ist sie für zehn Minuten für alle ausgeblendet. Der Spieleserver merkt sich dafür nur, wer wen gemeldet hat, und das nur, solange
        die Taverne besteht; einen Grund oder Inhalte speichert er nicht. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>

      <h2>Gemeinsame Baustelle in Mutschelbach</h2>
      <p>
        Wer einen persönlichen Einladungslink bekommt, baut live an der öffentlichen Stadt Mutschelbach mit, mit festen Bauteilen und Gelände. Einen Chat oder freie Texte gibt es dabei nicht. <strong>Alle Besucher sehen das Gebaute sofort.</strong> Deshalb gehören keine
        Namen, Zahlen oder Zeichen in die Stadt, an denen man jemanden erkennt. Ohne Einladung kann niemand bauen. Wer die Stadt nur besucht, schickt keinen Namen an die Baustelle.
      </p>
      <p>Beim Bauen wird übertragen:</p>
      <ul>
        <li>
          <strong>Deine Bauschritte.</strong> Sie werden gespeichert, sie sind die Stadt.
        </li>
        <li>
          <strong>Der Name deines Spielerpasses</strong> und die Stelle, auf die du zeigst. Beides sehen nur die anderen Bauenden, solange du verbunden bist. Es wird nicht gespeichert.
        </li>
      </ul>
      <p>Gespeichert wird:</p>
      <ul>
        <li>das Gebaute in der Stadt, bis es entfernt wird,</li>
        <li>je Einladung ein Kürzel, das der Betreiber vergibt, ein Prüfwert des Links und das Datum, bis der Betreiber die Einladung löscht,</li>
        <li>welche Einladung wann was geändert hat, 30 Tage lang,</li>
        <li>Sicherungen der Stadt ohne Angaben zu Personen, 14 Tage lang,</li>
        <li>der Einladungslink auf deinem Gerät, bis du „Baustelle verlassen“ wählst oder die Browserdaten löschst.</li>
      </ul>
      <p>
        Abgelaufenes wird einmal am Tag gelöscht. Gespeichert wird beim Spieleserver von Brett &amp; Blatt bei Cloudflare, im Rechtsraum EU. Damit sich Unfug zurücknehmen lässt, kann der Betreiber alles rückgängig machen, was eine Einladung in einem Zeitraum gebaut
        hat, einen Link sperren, das Bauen anhalten oder einen früheren Stand wiederherstellen.
      </p>
      <p>
        Mitbauen ist freiwillig. Kinder brauchen die Zustimmung ihrer Eltern. Wer nicht mehr mitmachen möchte, wählt „Baustelle verlassen“ und kann verlangen, dass seine Einladung gelöscht und sein Gebautes aus den letzten 30 Tagen entfernt wird. Verantwortlich ist die im
        Impressum genannte Person.
      </p>

      {/* Von Cornelius am 25.12.2026 freigegeben (ohne öffentliche Fehlerliste); derselbe Wortlaut in docs/datenschutz-fehlermeldungen.md. */}
      <h2>Technische Fehlermeldungen</h2>
      <p>
        Stürzt in der App etwas ab, schickt sie eine kurze Meldung an den Spieleserver, damit der Fehler behoben werden kann. Die Meldung enthält nur: die Art
        des Fehlers und den technischen Fehlertext (höchstens 200 Zeichen), den Namen der betroffenen Programmdatei, die Art der Seite (zum Beispiel „Raum“ oder
        „Partie“), die Version der App und die grobe Geräteart (Handy, Tablet, Rechner, Fernseher oder VR-Brille).
      </p>
      <p>
        Nicht enthalten sind dein Name, dein Pass, eine Geräte-Kennung, Codes von Räumen, Klassen oder Pässen, Spielstände und Eingaben. Bevor die Meldung dein
        Gerät verlässt, entfernt die App aus dem Fehlertext alles, was wie ein Name, ein Code, eine E-Mail- oder Internetadresse oder eine längere Nummer
        aussieht; der Server prüft das noch einmal.
      </p>
      <p>
        Der Spieleserver zählt nur, wie oft ein Fehler vorkommt, und löscht diese Zähler nach 30 Tagen. Deine IP-Adresse wird dabei nicht zusammen mit der
        Meldung gespeichert; sie dient wie bei allen Anfragen nur kurz dazu, zu viele Meldungen von einem Anschluss zu bremsen. Neue und häufige Fehler stehen
        mit dem bereinigten Text zusätzlich im technischen Protokoll des Servers, ohne Bezug zu dir; veröffentlicht werden sie nicht.
        Damit dein Gerät denselben Fehler nicht mehrfach meldet, merkt es sich die letzten Meldungen, bis du den Tab schließt. Rechtsgrundlage ist das
        berechtigte Interesse, Fehler zu finden und die App stabil zu halten (Art. 6 Abs. 1 lit. f DSGVO).
      </p>

      {/* Derselbe Wortlaut in docs/benchmark.md; geht nur mit Cornelius' Ja live. */}
      <h2>Leistungstest</h2>
      <p>
        Auf der Seite „Benchmark“ kannst du messen, wie gut die App auf deinem Gerät läuft. Nur wenn du den Test dort startest, schickt die App am Ende die
        Messwerte an den Spieleserver: Bildraten, Lade- und Rechenzeiten, Werte der 3D-Grafik, Browser, Gerätemodell, Grafikchip, Bildschirmgröße, Zahl der
        Prozessorkerne, ungefährer Arbeitsspeicher, Version der App, Zeitpunkt und ein zufälliges Kennzeichen des Laufs. Dein Name, dein Pass, eine
        Geräte-Kennung und deine IP-Adresse werden nicht mit gespeichert. Die Liste der Läufe ist offen abrufbar; gespeichert werden höchstens 300 Läufe für
        höchstens 90 Tage.
      </p>

      <h2>Speicherung auf deinem Gerät</h2>
      <p>Damit du eine Partie fortsetzen kannst, speichert die App im Speicher deines Browsers (Local Storage):</p>
      <ul>
        <li>die laufende Partie mit Spielernamen, Einstellungen und Zügen,</li>
        <li>die zuletzt gewählten Einstellungen je Spiel,</li>
        <li>ob der Ton an ist und wie laut, welche Playlist du je Spiel gewählt hast und welche Musikstücke du markiert oder ausgeschlossen hast,</li>
        <li>für Online-Partien deinen Spitznamen, dein Emoji-Bild und die zufällige Geräte-Kennung, dazu die zuletzt gewählten Bilder,</li>
        <li>in der Fabrik deine gebauten Anlagen, Gleise und gespeicherten Bahnplanungen,</li>
        <li>im Narrenhof deinen Spielfortschritt, im Drachenspiel deine eigenen Decks und deinen Solo-Fortschritt und, falls angelegt, deinen Rettungscode.</li>
      </ul>
      <p>
        Diese Daten verlassen dein Gerät nur für die Funktionen, die oben beschrieben sind, etwa wenn du einen Online-Raum betrittst oder eine Sicherung anlegst. Du kannst sie jederzeit löschen: mit „Verwerfen“ bei der laufenden Partie, mit „Nur von diesem Gerät entfernen“ beim Pass oder über die Einstellungen
        deines Browsers („Websitedaten löschen“). Die Speicherung ist für die von dir gewünschte Funktion unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG).
      </p>
      <p>
        Damit die App auch ohne Internet funktioniert, legt sie außerdem ihre eigenen Programmdateien im Zwischenspeicher deines Browsers ab (Service
        Worker). Darin sind keine persönlichen Daten enthalten.
      </p>
      <p>
        Bei Partien auf deinem Gerät rechnen die Computergegner vollständig dort, und es werden keine Spielzüge an einen Server geschickt. In Online-Partien
        rechnen Computergegner auf dem Spieleserver.
      </p>

      <h2>Stufen und Titel</h2>
      <p>
        Im Spielerpass zeigt die App eine Stufe mit Titel (von „Gast“ bis „Hofrat“). Sie wird ausschließlich auf deinem Gerät aus dem Partiebuch deines
        Passes berechnet (gewertete Partien, Lerntage, Stempel). Es gibt dafür keine Ranglisten und keine Spielränge, und es wird nichts an einen Server
        gemeldet. Gespeichert ist nur, welche Stufe du zuletzt gesehen hast und ob du die Anzeige abgeschaltet hast (beides im Local Storage und, wenn du
        eine Sicherung anlegst, verschlüsselt im Block „Einstellungen“ deines Passes). Die Titel-Texte selbst werden nie gespeichert oder gesendet; sie
        entstehen bei jeder Anzeige neu aus den Zahlen.
      </p>
      <p>
        <strong>Was geteilt wird:</strong> Stufe und Titel verlassen dein Gerät nie von allein. Beim „Pass teilen“ gelangen sie nur in den Schnappschuss, wenn
        du sie ausdrücklich ankreuzt (Vorgabe: aus). In Online-Räumen sieht niemand deine
        Stufe oder deinen Titel. Nie gespeichert oder gesendet werden Spielstände, Züge oder Ergebnisse aus dem Partiebuch im Zuge
        dieser Funktion.
      </p>
      <p>
        <strong>Ausschalten:</strong> Mit dem Schalter „Belohnungen nicht anzeigen“ auf der ersten Seite des Stickerbuchs („Ich → Pass → Stickerbuch“) blendest du Stufe, Titel und alle
        Hinweise darauf aus. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
      </p>

      <h2>Daten mitnehmen und Pass löschen</h2>
      <p>
        <strong>Meine Daten herunterladen</strong> (unter „Ich → Pass → Meine Daten“): Du bekommst eine ZIP-Datei mit einer lesbaren Übersicht, den Daten dieses
        Passes auf diesem Gerät und dem, was dein Gerät dazu vom Spieleserver abrufen kann. Zugangscodes, PINs, Schlüssel und Daten anderer Menschen sind nicht
        darin. Eigene Bilder, Töne und Videos stehen nur als Liste darin. Spielstände und Welten, die für alle am Gerät gelten, gehören zu keinem Pass und fehlen.
      </p>
      <p>
        <strong>Nur von diesem Gerät entfernen</strong> löscht den Pass auf diesem Gerät. Auf dem Server und auf anderen Geräten bleibt alles erhalten. Hat ein
        Pass keine Rettungskarte und liegt auf keinem anderen Gerät, ist er danach weg.
      </p>
      <p>
        <strong>Pass überall löschen</strong> löscht vom Server und von diesem Gerät: die verschlüsselten Sicherungen und das PIN-Schloss, Freundschaften,
        Mitgliedschaften in Klassen, Schulen und Vereinen, Anträge auf Gruppen, gespeicherte Welten, den Briefkasten von zu Hause, eigene Pakete in der
        öffentlichen Bibliothek, geteilte Links, die dieses Gerät verwalten kann, und den Eintrag in der öffentlichen Rangliste. In den Turnieren und Serien,
        die dieses Gerät kennt, wird dein Name ersetzt. Vorher zeigt die App, was passiert. Leitest du allein eine Klasse oder Gruppe mit anderen Mitgliedern
        oder ein laufendes Turnier, musst du das zuerst klären. Ist der Server nicht erreichbar, laufen die offenen Schritte später weiter. Eine Verknüpfung mit
        Google oder Microsoft und ein Passkey-Schloss löst du vorher dort selbst, weil du dich dafür noch einmal ausweisen musst; ohne frische Anmeldung bleiben
        sie bestehen und verfallen nach 400 Tagen ohne Nutzung.
      </p>
      <p>Das bleibt nach dem Löschen:</p>
      <ul>
        <li>Ergebnisse in Turnieren und Serien unter „Gelöschter Pass“,</li>
        <li>dein Name und Bild in der Freundesliste auf den Geräten deiner Freunde, bis sie den Eintrag entfernen,</li>
        <li>gemeinsame Summen, etwa Klassenziele, gemeinsame Quests und Schilder am Maibaum, ohne deinen Namen,</li>
        <li>Pakete, die du in die Bibliothek einer Schule gestellt hast, und das an der gemeinsamen Baustelle Gebaute,</li>
        <li>zu eingelösten Gutscheinen die Kennung, der Zeitpunkt und ein Hashwert,</li>
        <li>Kopien, die andere schon haben (heruntergeladene Pakete, Fotos, Ausdrucke),</li>
        <li>
          bei einem Klassenausweis, den die Lehrkraft angelegt hat und den du selbst löschst: das Anmeldeschloss für die Klassengeräte (es verfällt nach 400 Tagen
          ohne Nutzung) und die Codes, die die Lehrkraft in ihrem Pass hat,
        </li>
        <li>an Stelle jeder gelöschten Sicherung ein leerer Vermerk, damit kein zweites Gerät sie wieder hochlädt; er verfällt nach 400 Tagen ohne Zugriff,</li>
        <li>offene Online-Räume, bis sie verfallen (spätestens drei Tage nach der letzten Aktivität).</li>
      </ul>
      <p>
        Was auf anderen Geräten liegt, bleibt dort, bis du es dort entfernst; beim nächsten Abgleich erfährt das Gerät, dass der Pass gelöscht wurde.
      </p>
      <p>
        <strong>Sicherungen des Anbieters:</strong> Cloudflare hält für die Datenspeicher des Spieleservers einen Verlauf von 30 Tagen vor. So lange kann
        Gelöschtes technisch wiederhergestellt werden. Spule ich nach einem Fehler einen Stand zurück, führe ich bekannte Löschungen danach erneut aus.
      </p>
      <p>
        <strong>Weitere Fristen:</strong> Ein Eintrag in der öffentlichen Rangliste (nur nach Freischaltung) wird 365 Tage nach der letzten Meldung gelöscht.
      </p>
      <p>
        <strong>Du kommst nicht mehr an deinen Pass?</strong> Schreib an die E-Mail-Adresse im Impressum; Kinder bitten dafür ihre Eltern. Sicherungen kann ich
        nur finden und löschen, wenn du mir den Spielercode oder den Rettungscode nennst, denn sie sind verschlüsselt und tragen keinen Namen. Ohne Code werden
        sie nach 400 Tagen ohne Nutzung gelöscht. Einen Eintrag in einer Klasse kann auch deren Leitung entfernen.
      </p>

      <h2>Namen beim Spielen</h2>
      <p>
        Namen für Spielerinnen und Spieler sind freiwillig und bleiben auf dem Gerät. Online sehen alle im Raum deinen Spitznamen; bitte keinen echten
        vollen Namen verwenden. Gerade in der Schule genügen Spitznamen oder Fantasienamen.
      </p>

      <h2>Links zu anderen Seiten</h2>
      <p>
        Links, etwa zum Quellcode auf GitHub oder zum Impressum auf lipponer.de, führen zu anderen Angeboten. Erst wenn du sie anklickst, gelten dort deren
        Datenschutzbestimmungen.
      </p>

      <h2>Deine Rechte</h2>
      <p>
        Du hast das Recht auf Auskunft, Berichtigung, Löschung und Einschränkung der Verarbeitung, auf Datenübertragbarkeit und auf Widerspruch gegen die
        Verarbeitung (Art. 15 bis 21 DSGVO). Dafür genügt eine Nachricht an die Adresse im Impressum; ich antworte innerhalb eines Monats. Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim Landesbeauftragten
        für den Datenschutz und die Informationsfreiheit Baden-Württemberg.
      </p>

      <h2>Änderungen</h2>
      <p>
        Wenn neue Funktionen hinzukommen, wird diese Erklärung vorher ergänzt. Stand: Dezember 2026.
      </p>
    </>
  );
}

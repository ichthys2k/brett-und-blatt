# Datenschutz: Quests von zu Hause und „erst Aufgabe, dann spielen“

**Entwurf, von Cornelius freizugeben.** Stand 19.12.2026 (Issue #1655). Dieser Text ist für Eltern geschrieben, die den Familienbildschirm mit Brett & Blatt verbinden. Er wird erst veröffentlicht (Elternbereich, Datenschutzseite), wenn Cornelius ihn freigibt. Die Funktion ist optional und geht ohne eigenen Schalter in `FREIGABEN` live (Entscheidung vom 19.12.2026); sie hängt am schon freigegebenen Schalter `briefkasten-pass`.

## Worum es geht

Wenn ihr den Brett-&-Blatt-Pass eures Kindes mit eurem Familienbildschirm verbunden habt (Backzeit-Briefkasten), könnt ihr zwei Dinge zusätzlich nutzen:

1. **Eine Aufgabe von zu Hause:** Ihr schickt eine kleine Aufgabe („Tisch decken“, „Fünf Runden spielen“). Sie erscheint im Quest-Buch des Kindes als „Von zu Hause“. Ihr bestätigt sie, wenn sie erledigt ist; das Kind bekommt ein Lob und eine feste Belohnung (ein Stempel oder 5 bis 15 Minuten Backzeit).
2. **„Erst die Aufgabe, dann das Spiel“:** Wenn ihr das einschaltet, sieht euer Kind beim Start eines Spiels zuerst einen freundlichen Hinweis auf die offene Aufgabe. Ihr könnt es jederzeit ausschalten.

Beides ist freiwillig und standardmäßig aus. Es gibt nie eine Strafe: Nichts wird gelöscht, nichts verfällt, und Lernspiele, das Quest-Buch und Lernen bleiben immer offen.

## Was an den Briefkasten geht

Der Briefkasten ist ein kleines Postfach auf dem Spieleserver von Brett & Blatt, das nur eine zufällige Kennung trägt (kein Name, kein Konto).

**Von euch zum Briefkasten** (unterschrieben mit einem Schlüssel, den nur euer Home Assistant und der Server kennen, so kann niemand sonst Aufgaben einwerfen):

- die Aufgabe: eine Kennung, Titel und Text, die ihr selbst schreibt (höchstens 40 und 120 Zeichen), ein Soll, die Belohnung und optional euer Name nach „Von zu Hause“. **Schreibt keine Namen von Kindern, Adressen oder Telefonnummern in Titel und Text**; die App lehnt solche Aufgaben ab, aber der Text liegt bis zum Abholen im Briefkasten;
- die Bestätigung „erledigt“ (nur die Kennung der Aufgabe);
- der Schalter „erst Aufgabe, dann spielen“ (an oder aus, mit einem Zeitpunkt).

**Von der App zum Briefkasten** (nur, wenn das Kind mit eurem Familienbildschirm verbunden ist):

- **nur Zahlen:** je Aufgabe von zu Hause die Kennung der Aufgabe und wie viele Schritte geschafft sind (z. B. „familie-spielt: 3“). Höchstens zehn Aufgaben.

**Was nie an den Briefkasten geht:** der Name des Kindes, Antworten, Spielstände, welche Spiele gespielt wurden, Ergebnisse, Zeiten, Standort oder Geräte. Auch die Aufgaben selbst, die ihr nicht geschickt habt, und die Aufgaben der Schule bleiben auf dem Gerät. Der Familienbildschirm erfährt nur die Zahl je Aufgabe, die ihr selbst vergeben habt.

## Wo etwas gespeichert wird und wie lange

- **Im Briefkasten (Spieleserver):** unabgeholte Aufgaben und Bestätigungen (höchstens zehn), der letzte Zustand des Schalters und die zuletzt gemeldeten Zahlen. Abgeholte Aufgaben und Bestätigungen löscht der Server, sobald die App sie quittiert hat. Der Schalter und die Zahlen bleiben, bis ihr sie ändert, die Verbindung gelöst wird oder der Briefkasten nach 13 Monaten ohne Zugriff von selbst gelöscht wird.
- **Auf dem Gerät des Kindes:** die Aufgaben von zu Hause und der Schalter (nur in diesem Browser, nicht im verschlüsselten Pass auf anderen Geräten); der Fortschritt steht wie bei allen Quests im Quest-Stand des Passes.
- **Bei euch (Home Assistant):** was ihr dort einrichtet und speichert, liegt bei euch.

## Löschen und Aufheben

- **Schalter aufheben:** im Familienrat „Erst die Aufgabe, dann das Spiel“ ausschalten. Er gilt dann beim nächsten Abholen (wenige Minuten bei offener App) nicht mehr.
- **Verbindung lösen:** Löst euer Kind (oder ihr) in Brett & Blatt die Verbindung („Gutschein einlösen“ → „Verbindung lösen“), ist der Schalter sofort aus, und es werden keine Zahlen mehr gemeldet. Der Briefkasten mit seinen Inhalten wird dabei gelöscht (bei der Rettungskarte: ihr schaltet ihn im Familienrat ab).
- **Eine Aufgabe zurücknehmen:** Bestätigte oder geschaffte Aufgaben bleiben im Buch (nichts wird abgezogen); eine noch nicht abgeholte Aufgabe könnt ihr durch Lösen der Verbindung loswerden.
- **Alles löschen:** „Nur von diesem Gerät entfernen“ löscht den Pass samt Aufgaben und Schalter nur auf diesem Gerät; der Briefkasten auf dem Server bleibt. Ihn löschen „Verbindung lösen“, „Pass überall löschen“ (auch den Briefkasten über die Rettungskarte) oder, nach 13 Monaten ohne Zugriff, der Server selbst. Cloudflare hält für die Datenspeicher des Servers 30 Tage Verlauf vor.

## Wer kann etwas sehen oder setzen

- Aufgaben und den Schalter setzt nur, wer den Schlüssel eures Home Assistant hat. Das Kind kann sie nicht fälschen, aber es kann die Verbindung lösen (damit ist der Schalter aus) – das ist gewollt, damit das Kind nie in einem Zustand ohne Ausweg ist.
- Die Zahlen liest nur, wer die Kennung des Briefkastens kennt (euer Familienbildschirm). Aus der Kennung lassen sich weder Name noch Rettungscode zurückrechnen.
- Brett & Blatt wertet die Zahlen nicht aus und gibt sie nicht weiter.

## Rechtsgrundlage und Verantwortliche

Die Funktion läuft nur, wenn Erziehungsberechtigte sie einrichten (Einwilligung). Verantwortlich ist, wer in `docs/betreiber.md` und im Impressum von Brett & Blatt genannt ist. Für den Einsatz in Schulklassen gilt: Die Funktion ist für das Zuhause gedacht; der Elternschalter wirkt auch dann, wenn das Kind in der Schule dasselbe Gerät benutzt (Entscheidung vom 19.12.2026), ohne dass die Schule etwas davon erfährt.

## Offene Punkte für die Freigabe

- Ob dieser Text in `apps/web/src/components/LegalTexts.tsx` (Datenschutzseite) oder nur im Elternbereich der Startseite erscheinen soll.
- Ob die Funktion in der Jugendschutz-Prüfliste (`docs/jugendschutz.md`) einen eigenen Abschnitt braucht (Entwurf dort steht).

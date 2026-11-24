import { AVATARS, type Avatar } from '@brett-und-blatt/online';

/**
 * Steckbriefe der Tavernengäste für die Porträtgalerie (#801): eindeutiger Name (auch für Vorlesehilfen), Regal nach
 * Lebensraum und ein Satz zum Charakter. `Record<Avatar, …>` sorgt dafür, dass ein neuer Avatar ohne Steckbrief die
 * Typprüfung bricht; `apps/web/test/avatarGuests.test.ts` prüft eindeutige Namen und Sätze.
 */

export type ShelfId = 'hof' | 'wald' | 'ferne' | 'wasser' | 'federn';

export interface AvatarGuest {
  name: string;
  shelf: ShelfId;
  tale: string;
}

/** Regale in der Reihenfolge der Galerie. */
export const GUEST_SHELVES: readonly { id: ShelfId; title: string }[] = [
  { id: 'hof', title: 'Hof & Haus' },
  { id: 'wald', title: 'Wald & Wiese' },
  { id: 'ferne', title: 'Ferne Länder' },
  { id: 'wasser', title: 'Am und im Wasser' },
  { id: 'federn', title: 'Federn und Fabel' },
];

export const AVATAR_GUESTS: Record<Avatar, AvatarGuest> = {
  '🦊': { name: 'Fuchs', shelf: 'wald', tale: 'Kennt jede Abkürzung zum Stammtisch und zählt beim Skat heimlich mit.' },
  '🐶': { name: 'Jagdhund', shelf: 'hof', tale: 'Hat eine feine Nase für den nächsten Stich.' },
  '🐱': { name: 'Roter Kater', shelf: 'hof', tale: 'Schnurrt beim Mischen und lässt sich nie in die Karten schauen.' },
  '🐭': { name: 'Hausmaus', shelf: 'wald', tale: 'Klein, leise und immer schon da, wenn die Partie beginnt.' },
  '🐹': { name: 'Hamster', shelf: 'wald', tale: 'Stopft sich die Backen voll mit Punkten für schlechte Zeiten.' },
  '🐰': { name: 'Kaninchen', shelf: 'hof', tale: 'Hoppelt flink über jedes Spielbrett und landet auf dem besten Feld.' },
  '🐻': { name: 'Bär', shelf: 'wald', tale: 'Brummt gemütlich und gewinnt, wenn keiner damit rechnet.' },
  '🐼': { name: 'Panda', shelf: 'ferne', tale: 'Spielt schwarz und weiß gleich gern und bleibt dabei die Ruhe selbst.' },
  '🐨': { name: 'Koala', shelf: 'ferne', tale: 'Hält sich an seiner Lieblingskarte fest und lässt sie nie los.' },
  '🐯': { name: 'Tiger', shelf: 'ferne', tale: 'Schleicht sich leise an die Führung heran.' },
  '🦁': { name: 'Löwe', shelf: 'ferne', tale: 'Sitzt am Kopf der Tafel und lässt allen anderen den Vortritt.' },
  '🐮': { name: 'Braune Kuh', shelf: 'hof', tale: 'Käut jede Regel zweimal wieder, bevor sie zieht.' },
  '🐷': { name: 'Ferkel', shelf: 'hof', tale: 'Hat beim Würfeln meistens Schwein.' },
  '🐵': { name: 'Affe', shelf: 'ferne', tale: 'Macht jeden Spaß mit und jeden Trick nach.' },
  '🐆': { name: 'Leopard', shelf: 'ferne', tale: 'Der Schnellste am Tisch, wenn es um Tempo geht.' },
  '🦓': { name: 'Zebra', shelf: 'ferne', tale: 'Denkt in Streifen: erst ein schwarzer Zug, dann ein weißer.' },
  '🐘': { name: 'Elefant', shelf: 'ferne', tale: 'Vergisst keine Karte, die schon gespielt wurde.' },
  '🦛': { name: 'Nilpferd', shelf: 'ferne', tale: 'Taucht ab, wartet und schnappt dann zu.' },
  '🦏': { name: 'Nashorn', shelf: 'ferne', tale: 'Geht stur geradeaus und kommt trotzdem ans Ziel.' },
  '🐪': { name: 'Dromedar', shelf: 'ferne', tale: 'Hält auch die längste Partie ohne Pause durch.' },
  '🦒': { name: 'Giraffe', shelf: 'ferne', tale: 'Sieht über jedes Brett hinweg und behält den Überblick.' },
  '🦘': { name: 'Känguru', shelf: 'ferne', tale: 'Trägt immer ein paar Ersatzwürfel im Beutel.' },
  '🐑': { name: 'Schaf', shelf: 'hof', tale: 'Zählt Punkte statt Schäfchen und schläft trotzdem gut.' },
  '🦙': { name: 'Lama', shelf: 'hof', tale: 'Lässt sich nie hetzen, auch nicht von der Schachuhr.' },
  '🐐': { name: 'Ziege', shelf: 'hof', tale: 'Klettert auf jede Rangliste und meckert nur im Spaß.' },
  '🦌': { name: 'Hirsch', shelf: 'wald', tale: 'Trägt sein Geweih wie eine Krone und spielt ganz bescheiden.' },
  '🦨': { name: 'Stinktier', shelf: 'wald', tale: 'Hat am Tisch erstaunlich viele Freunde, solange keiner schummelt.' },
  '🦡': { name: 'Dachs', shelf: 'wald', tale: 'Gräbt sich durch jedes Regelheft, bis kein Zweifel mehr übrig ist.' },
  '🦦': { name: 'Otter', shelf: 'wasser', tale: 'Lacht beim Verlieren am lautesten.' },
  '🦥': { name: 'Faultier', shelf: 'ferne', tale: 'Denkt drei Züge voraus, aber sehr langsam.' },
  '🐿️': { name: 'Eichhörnchen', shelf: 'wald', tale: 'Hortet Siegpunkte für den Winter.' },
  '🐅': { name: 'Königstiger', shelf: 'ferne', tale: 'Trägt den grünen Umhang nur zu besonderen Turnieren.' },
  '🦍': { name: 'Gorilla', shelf: 'ferne', tale: 'Ein sanfter Riese, der beim Mikado die ruhigste Hand hat.' },
  '🦧': { name: 'Orang-Utan', shelf: 'ferne', tale: 'Hat lange Arme und reicht trotzdem jedem die Karten zuerst.' },
  '🐫': { name: 'Trampeltier', shelf: 'ferne', tale: 'Hat zwei Höcker voller guter Ideen.' },
  '🐃': { name: 'Wasserbüffel', shelf: 'ferne', tale: 'Kühlt sich nach jeder hitzigen Partie im Fluss ab.' },
  '🐂': { name: 'Ochse', shelf: 'hof', tale: 'Zieht jedes Spiel geduldig bis zum letzten Zug.' },
  '🐄': { name: 'Schwarzbunte Kuh', shelf: 'hof', tale: 'Bringt jeden Morgen frische Milch und gute Laune an den Tisch.' },
  '🐎': { name: 'Pferd', shelf: 'hof', tale: 'Springt beim Schach am liebsten um die Ecke.' },
  '🐖': { name: 'Hausschwein', shelf: 'hof', tale: 'Wühlt so lange im Stapel, bis die richtige Karte auftaucht.' },
  '🐏': { name: 'Widder', shelf: 'hof', tale: 'Geht mit dem Kopf durch die Wand und mit Herz durchs Spiel.' },
  '🐕': { name: 'Hofhund', shelf: 'hof', tale: 'Bringt jeden Würfel zurück, auch die, die keiner geworfen hat.' },
  '🐩': { name: 'Pudel', shelf: 'hof', tale: 'Frisch frisiert und bereit für die Siegerehrung.' },
  '🦮': { name: 'Führhund', shelf: 'hof', tale: 'Zeigt Neulingen geduldig den Weg durch die Regeln.' },
  '🐕‍🦺': { name: 'Assistenzhund', shelf: 'hof', tale: 'Hilft gern beim Aufbauen und räumt hinterher ordentlich auf.' },
  '🐈': { name: 'Graue Katze', shelf: 'hof', tale: 'Landet immer auf den Pfoten, auch nach einem schlechten Wurf.' },
  '🐈‍⬛': { name: 'Schwarze Katze', shelf: 'hof', tale: 'Bringt kein Pech, nur ein Pokerface.' },
  '🐇': { name: 'Feldhase', shelf: 'wald', tale: 'Schlägt Haken, bis keiner mehr weiß, wo er hinwill.' },
  '🦝': { name: 'Waschbär', shelf: 'wald', tale: 'Wäscht vor jeder Partie die Spielsteine, damit alles glänzt.' },
  '🐁': { name: 'Weiße Maus', shelf: 'wald', tale: 'Knabbert am liebsten an kniffligen Rätseln.' },
  '🐀': { name: 'Ratte', shelf: 'wald', tale: 'Kennt jeden Gang im Labyrinth auswendig.' },
  '🦆': { name: 'Ente', shelf: 'hof', tale: 'Watschelt zu jedem Rennen und kommt quakend ins Ziel.' },
  '🐓': { name: 'Hahn', shelf: 'hof', tale: 'Kräht, sobald die erste Partie des Tages beginnt.' },
  '🦃': { name: 'Truthahn', shelf: 'hof', tale: 'Plustert sich auf, wenn er einen guten Zug gefunden hat.' },
  '🦚': { name: 'Pfau', shelf: 'federn', tale: 'Spielt nur Blätter, die man vorzeigen kann.' },
  '🦜': { name: 'Papagei', shelf: 'federn', tale: 'Sagt jede Regel auf, die er einmal gehört hat.' },
  '🦢': { name: 'Schwan', shelf: 'wasser', tale: 'Gleitet elegant durch jede Runde, unter Wasser paddelt er wie verrückt.' },
  '🦩': { name: 'Flamingo', shelf: 'federn', tale: 'Steht beim Warten auf einem Bein und wird nie ungeduldig.' },
  '🕊️': { name: 'Taube', shelf: 'federn', tale: 'Bringt nach jedem Streit am Tisch den Frieden zurück.' },
  '🐸': { name: 'Frosch', shelf: 'wald', tale: 'Springt von Seerose zu Seerose und von Feld zu Feld.' },
  '🐢': { name: 'Schildkröte', shelf: 'wasser', tale: 'Gewinnt das Wettrennen, irgendwann.' },
  '🐙': { name: 'Krake', shelf: 'wasser', tale: 'Hält acht Karten gleichzeitig und verliert trotzdem nie den Überblick.' },
  '🦑': { name: 'Tintenfisch', shelf: 'wasser', tale: 'Schreibt mit eigener Tinte die Punkte auf.' },
  '🦐': { name: 'Garnele', shelf: 'wasser', tale: 'Klein, aber mit großem Appetit auf Siege.' },
  '🦀': { name: 'Krabbe', shelf: 'wasser', tale: 'Zieht seitwärts und überrascht damit alle.' },
  '🐡': { name: 'Kugelfisch', shelf: 'wasser', tale: 'Bläst sich auf, wenn er gewinnt, und lacht dann über sich selbst.' },
  '🐠': { name: 'Tropenfisch', shelf: 'wasser', tale: 'Bringt Farbe in jede Runde.' },
  '🐟': { name: 'Fisch', shelf: 'wasser', tale: 'Schweigt beim Spielen und verrät nie, was er auf der Hand hat.' },
  '🐬': { name: 'Delfin', shelf: 'wasser', tale: 'Der klügste Kopf im Wasser und der freundlichste am Tisch.' },
  '🐳': { name: 'Wal', shelf: 'wasser', tale: 'Singt nach jedem Sieg ein langes, tiefes Lied.' },
  '🦈': { name: 'Hai', shelf: 'wasser', tale: 'Schwimmt im Pokertopf immer obenauf.' },
  '🐊': { name: 'Krokodil', shelf: 'ferne', tale: 'Lächelt freundlich und wartet geduldig auf seine Chance.' },
  '🐝': { name: 'Biene', shelf: 'wald', tale: 'Sammelt fleißig Stiche, jeden einzeln.' },
  '🐛': { name: 'Raupe', shelf: 'wald', tale: 'Frisst sich durch jedes Kartenspiel und wird dabei immer besser.' },
  '🦋': { name: 'Schmetterling', shelf: 'wald', tale: 'Flattert von Spiel zu Spiel und probiert alles einmal aus.' },
  '🦄': { name: 'Einhorn', shelf: 'federn', tale: 'Glaubt fest an den Kartengeber und an das letzte Ass im Stapel.' },
};

/** Steckbrief zu einem Avatar; unbekannte Werte (z. B. alte Profile) bekommen keinen. */
export function guestOf(avatar: string): AvatarGuest | undefined {
  return (AVATAR_GUESTS as Record<string, AvatarGuest>)[avatar];
}

/** Gäste eines Regals in der Reihenfolge der Avatar-Liste. */
export function guestsOnShelf(shelf: ShelfId): Avatar[] {
  return AVATARS.filter((avatar) => AVATAR_GUESTS[avatar].shelf === shelf);
}

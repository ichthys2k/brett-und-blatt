/*
 * Sechs Aufträge in der Hochalb (#2452), Aufbau wie in `auftraege2.ts`. Orte und Mechaniken stehen in
 * `packages/worlds/mutschelbach/src/auftragsDaten.ts`; Zahlen, Lösungen und Plätze sichert `tests/quest-hochalb.test.ts`.
 * Sachaussagen: Quellen in `docs/spiele/quests.md`.
 */
import type { StoryChapter } from '../story';
import { errand, opts } from './auftraege2';

export const CAIRN_ERRAND = errand({
  id: 'steinmaennchen',
  title: 'Steinmännchen am Pass',
  text: 'Stapel Steine mit dem breitesten unten und markiere den Weg.',
  giver: 'Wegwartin Gams',
  learning: 'Längen vergleichen: m, dm, cm und mm; Höhenunterschied und Steigung',
  stamp: 'Steinstempel',
  gruss: 'Wegwartin Gams am Pass',
  talk: ['Meck! Bei Nebel finden Wandernde den Weg an kleinen Steintürmen, den Steinmännchen.', 'Drei sind umgefallen. Damit sie stehen, kommt der breiteste Stein nach unten. Echte Steinmännchen lässt man übrigens so stehen, wie man sie findet.'],
  antwort: 'Ich baue sie wieder auf.',
  tat: {
    title: 'Drei Steinmännchen bauen',
    lines: ['Die Breiten stehen in verschiedenen Einheiten auf den Schildern. Vergleiche gut.', 'Ein Stein, der noch nicht dran ist, bleibt einfach liegen.'],
    parts: ['mann1', 'mann2', 'mann3'],
    unit: 'Steinmännchen',
    where: 'In der Hochalb südwestlich von Mutschelbach auf der Passhöhe: die Steine vom breitesten zum schmalsten auflegen.',
    outro: 'Alle drei stehen. Jetzt verläuft sich hier keiner mehr.',
  },
  finale: {
    title: 'Am Wegweiser',
    line: 'Lies mit mir noch die Schilder an unserem Weg.',
    tasks: [
      { id: 'hoehe', prompt: 'Die Talstation liegt 10 m über dem Marktbrunnen, die Passhöhe 130 m. Wie viele Meter Höhenunterschied sind das?', answer: '120', hint: 'Zieh die kleinere Höhe von der größeren ab.', wrong: { '140': 'Nicht zusammenzählen: Gesucht ist der Unterschied.' } },
      { id: 'steigung', prompt: 'Ein Weg hat 12 % Steigung: Auf 100 m waagrecht geht es 12 m hinauf. Wie viele Meter hinauf sind es auf 500 m?', answer: '60', hint: '500 m sind fünfmal 100 m.', wrong: { '12': 'Das gilt für 100 m. Du gehst fünfmal so weit.' } },
      { id: 'steiler', prompt: 'Welcher Weg ist am steilsten?', answer: 'c', hint: 'Vergleiche: Wie viele Meter hinauf sind es jeweils auf 100 m?', options: opts(['a', '20 m hinauf auf 200 m'], ['b', '30 m hinauf auf 300 m'], ['c', '15 m hinauf auf 100 m']) },
    ],
    outro: 'Gut gerechnet. Komm heil wieder herunter!',
  },
});

export const SUMMIT_ERRAND = errand({
  id: 'gipfelblick',
  title: 'Gipfelblick',
  text: 'Finde vom Gipfel aus mit dem Fernrohr drei Ziele in den richtigen Himmelsrichtungen.',
  giver: 'Bergführer Kolk',
  learning: 'Acht Himmelsrichtungen auf der Windrose',
  stamp: 'Fernrohrstempel',
  gruss: 'Bergführer Kolk auf dem Gipfel',
  talk: ['Krah! Du stehst auf dem Mutschelhorn. Von hier sieht man weit.', 'Mein Fernrohr lässt sich in acht Richtungen drehen. Die rote Spitze der Windrose zeigt nach Norden.'],
  antwort: 'Lass mich durchschauen.',
  tat: {
    title: 'Drei Ziele finden',
    lines: ['Dreh, bis die Richtung stimmt. Erst dann sag: Das ist sie.', 'Falsch gepeilt macht nichts, du drehst einfach weiter.'],
    parts: ['blick1', 'blick2', 'blick3'],
    unit: 'Ziele',
    where: 'In der Hochalb auf dem Gipfel des Mutschelhorns, mit der Gondel von der Talstation: das Fernrohr drehen.',
    outro: 'Drei Treffer. Du verläufst dich nicht so schnell.',
  },
  finale: {
    title: 'Die Windrose des Raben',
    line: 'Und jetzt ohne Fernrohr.',
    tasks: [
      { id: 'rechts', prompt: 'Du schaust nach Süden. Welche Richtung liegt rechts von dir?', answer: 'westen', hint: 'Dreh in Gedanken die Karte: Wer nach Süden schaut, hat Osten links.', wrong: { osten: 'So wäre es beim Blick nach Norden.' }, options: opts(['osten', 'Osten'], ['westen', 'Westen'], ['norden', 'Norden']) },
      { id: 'mittag', prompt: 'In welcher Himmelsrichtung steht die Sonne bei uns mittags?', answer: 'sueden', hint: 'Im Osten geht sie auf, im Westen geht sie unter. Dazwischen …', options: opts(['norden', 'im Norden'], ['sueden', 'im Süden'], ['westen', 'im Westen']) },
      { id: 'zwischen', prompt: 'Welche Richtung liegt zwischen Süden und Westen?', answer: 'sw', hint: 'Setze die beiden Namen zusammen.', options: opts(['nw', 'Nordwesten'], ['so', 'Südosten'], ['sw', 'Südwesten']) },
    ],
    outro: 'Krah! Gute Sicht und bis bald.',
  },
});

export const WEATHER_ERRAND = errand({
  id: 'wetterfrosch',
  title: 'Kälter nach oben',
  text: 'Stelle an drei Messstellen am Berg das Thermometer richtig ein.',
  giver: 'Wetterfrosch Fridolin',
  learning: 'Mit der Höhe sinkt die Temperatur; Rechnen mit Höhen und Grad, auch unter null',
  stamp: 'Thermometerstempel',
  gruss: 'Wetterfrosch Fridolin an der Talstation',
  talk: ['Quak! Oben am Berg ist es kälter als unten. Als grobe Regel: je 1000 m höher etwa 6 Grad weniger.', 'Unser Berg ist klein. Deshalb tun wir so, als lägen unsere Messstellen höher: Die Höhe steht über jedem Thermometer.'],
  antwort: 'Ich stelle die Thermometer.',
  tat: {
    title: 'Drei Thermometer stellen',
    lines: ['Talstation, Passhöhe und Gipfel, in jeder Reihenfolge. Hinauf kommst du zu Fuß, mit der Gondel oder mit dem Greif.'],
    parts: ['mess-tal', 'mess-pass', 'mess-gipfel'],
    unit: 'Messstellen',
    where: 'In der Hochalb: die Thermometer an der Talstation, auf der Passhöhe und auf dem Gipfel einstellen.',
    outro: 'Alle Werte stehen. Mein Wetterbericht ist fertig.',
  },
  finale: {
    title: 'Fridolins Wetterfragen',
    line: 'Zum Schluss noch ein Blick auf einen wirklich hohen Berg.',
    tasks: [
      { id: 'viertausend', prompt: 'Auf 500 m sind es 20 °C. Je 1000 m höher sind es 6 Grad weniger. Wie warm ist es auf 4000 m?', answer: 'minus', hint: 'Von 500 m bis 4000 m sind es dreieinhalb mal 1000 m.', wrong: { plus: 'Zieh die 21 Grad ganz ab: Du kommst unter null.' }, options: opts(['plus', '1 °C'], ['minus', '−1 °C'], ['kalt', '−21 °C']) },
      { id: 'unterschied', prompt: 'Je 1000 m höher sind es 6 Grad weniger. Um wie viele Grad ist es auf 2500 m kälter als auf 500 m?', answer: '12', hint: 'Zwischen beiden liegen 2000 m.', wrong: { '6': 'Das gilt für 1000 m. Hier sind es 2000 m.' } },
      { id: 'jacke', prompt: 'Warum nimmst du auch im Sommer eine Jacke mit auf den Berg?', answer: 'kalt', hint: 'Denk an deine Thermometer.', options: opts(['nah', 'Weil man oben näher an der Sonne ist.'], ['kalt', 'Weil es oben meist kälter ist als im Tal.'], ['nie', 'Weil die Sonne oben nie scheint.']) },
    ],
    outro: 'Quak! Bleib schön warm.',
  },
});

export const ZONES_ERRAND = errand({
  id: 'hoehenstufen',
  title: 'Wer wohnt wo am Berg?',
  text: 'Trage Pflanzen und Tiere in die passende Höhenstufe der Alpen.',
  giver: 'Rangerin Senta',
  learning: 'Höhenstufen im Gebirge: Bergwald, Krummholz, Bergwiesen, Fels und Schnee',
  stamp: 'Almstempel',
  gruss: 'Rangerin Senta auf den Almwiesen',
  talk: ['Wuff! In den Alpen wachsen nicht überall die gleichen Pflanzen. Es wird nach oben immer kälter.', 'Unten steht Wald, darüber niedriges Krummholz, dann Wiesen und ganz oben Fels und Schnee.'],
  antwort: 'Ich sortiere die Karten.',
  tat: {
    title: 'Sechs Karten einsortieren',
    lines: ['Trag jede Karte an ihren Stand. Passt es noch nicht, bekommst du einen Tipp.'],
    parts: ['buche', 'murmel', 'latsche', 'hahnenfuss', 'tanne', 'enzian'],
    unit: 'Karten',
    where: 'In der Hochalb auf den Almwiesen südlich der Passhöhe: Karten aufheben und zum Stand tragen.',
    outro: 'Alle am richtigen Platz. So kennt man seinen Berg.',
  },
  finale: {
    title: 'Sentas Bergfragen',
    line: 'Was weißt du jetzt über die Stufen?',
    tasks: [
      { id: 'reihe', prompt: 'Welche Reihenfolge stimmt, von unten nach oben?', answer: 'a', hint: 'Große Bäume zuerst, Schnee zuletzt.', options: opts(['a', 'Wald, Krummholz, Wiesen, Schnee'], ['b', 'Wiesen, Wald, Schnee, Krummholz'], ['c', 'Krummholz, Wald, Wiesen, Schnee']) },
      { id: 'murmeltier', prompt: 'Was macht das Murmeltier im Winter?', answer: 'schlaf', hint: 'Im Sommer frisst es sich eine Fettschicht an.', options: opts(['zug', 'Es fliegt in den Süden.'], ['schlaf', 'Es hält Winterschlaf.'], ['jagd', 'Es jagt im Schnee.']) },
      { id: 'schneehuhn', prompt: 'Warum ist das Alpenschneehuhn im Winter fast weiß?', answer: 'tarnung', hint: 'Welche Farbe hat der Boden im Winter?', options: opts(['waerme', 'Damit es schneller laufen kann.'], ['tarnung', 'Damit man es im Schnee schlecht sieht.'], ['regen', 'Weil der Regen die Farbe abwäscht.']) },
    ],
    outro: 'Wuff! Du darfst jederzeit mit auf Streife.',
  },
});

export const FOSSIL_ERRAND = errand({
  id: 'versteinert',
  title: 'Versteinertes Meer',
  text: 'Bestimme drei Versteinerungen und finde heraus, woraus die Alb gemacht ist.',
  giver: 'Professorin Uhu',
  learning: 'Jura der Schwäbischen Alb: Meer, Kalkstein, Ammonit, Belemnit und Seelilie',
  stamp: 'Fossilstempel',
  gruss: 'Professorin Uhu im Gletscherkar',
  talk: ['Schuhu! Unsere Hochalb ist erfunden, aber die Schwäbische Alb gibt es wirklich.', 'In der Jurazeit war dort ein Meer. Wer in den Stein schaut, findet seine Bewohner.'],
  antwort: 'Zeig mir die Funde.',
  tat: {
    title: 'Drei Funde bestimmen',
    lines: ['Schau dir jeden Stein an. Ein falscher Name macht nichts kaputt.'],
    parts: ['ammonit', 'belemnit', 'seelilie'],
    unit: 'Funde',
    where: 'In der Hochalb im Gletscherkar westlich des Mutschelhorns, am Weg von den Bambusbergen: die Funde bestimmen.',
    outro: 'Drei alte Meeresbewohner, richtig erkannt.',
  },
  finale: {
    title: 'Uhus Steinfragen',
    line: 'Nun zum Fels unter deinen Füßen.',
    tasks: [
      { id: 'meer', prompt: 'Was war in der Jurazeit dort, wo heute die Schwäbische Alb ist?', answer: 'meer', hint: 'Denk an Ammoniten und Seelilien.', options: opts(['wueste', 'eine Wüste'], ['meer', 'ein Meer'], ['eis', 'ein Gletscher']) },
      { id: 'unten', prompt: 'Welche Jura-Schicht liegt ganz unten, ist also die älteste?', answer: 'schwarz', hint: 'Von unten nach oben wird es immer heller.', options: opts(['weiss', 'der Weiße Jura'], ['braun', 'der Braune Jura'], ['schwarz', 'der Schwarze Jura']) },
      { id: 'hoehle', prompt: 'Warum gibt es in der Alb so viele Höhlen?', answer: 'wasser', hint: 'Kalk kann sich im Wasser lösen, ganz langsam.', options: opts(['wasser', 'Wasser löst den Kalk langsam auf.'], ['tiere', 'Die Ammoniten haben sie gegraben.'], ['wind', 'Der Wind hat sie ausgeblasen.']) },
    ],
    outro: 'Schuhu! Schau beim nächsten Ausflug auf die Steine.',
  },
});

export const BACKPACK_ERRAND = errand({
  id: 'rucksack',
  title: 'Pack your backpack!',
  text: 'Sortiere englische Wörter in die drei Taschen für die Bergtour.',
  giver: 'Mr. Marmot',
  learning: 'Englisch: Wörter für eine Bergtour',
  stamp: 'Rucksackstempel',
  gruss: 'Mr. Marmot an der Talstation',
  talk: ['Hello! I am Mr. Marmot. Wir wollen auf den Berg, aber mein Gepäck ist durcheinander.', 'Drei Taschen: „Sun“ gegen die Sonne, „Cold“ gegen die Kälte, „Food“ für Essen und Trinken.'],
  antwort: 'Let’s pack!',
  tat: {
    title: 'Sechs Dinge packen',
    lines: ['Read the word, take the box and put it into the right bag.'],
    parts: ['sunglasses', 'gloves', 'water', 'cap', 'hat', 'sandwich'],
    unit: 'Dinge',
    where: 'In der Hochalb an der Talstation der Gondel: die Kisten in die Taschen SUN, COLD und FOOD tragen.',
    outro: 'Great! My backpack is ready.',
  },
  finale: {
    title: 'Marmot’s questions',
    line: 'Three little questions before we go.',
    tasks: [
      { id: 'gloves', prompt: 'You wear gloves on your …', answer: 'hands', hint: '„Gloves“ sind Handschuhe.', options: opts(['feet', 'feet'], ['hands', 'hands'], ['head', 'head']) },
      { id: 'boots', prompt: 'What are „hiking boots“?', answer: 'schuhe', hint: '„Hiking“ heißt wandern.', options: opts(['boot', 'Ruderboote'], ['schuhe', 'Wanderschuhe'], ['stock', 'Wanderstöcke']) },
      { id: 'warm', prompt: 'It is cold on the summit. What do you need?', answer: 'jacket', hint: 'Etwas Warmes zum Anziehen.', options: opts(['swimsuit', 'a swimsuit'], ['jacket', 'a warm jacket'], ['fan', 'a fan']) },
    ],
    outro: 'Have a nice trip! See you on the mountain.',
  },
});

export const ERRAND_CHAPTERS_5: readonly StoryChapter[] = [CAIRN_ERRAND, SUMMIT_ERRAND, WEATHER_ERRAND, ZONES_ERRAND, FOSSIL_ERRAND, BACKPACK_ERRAND];

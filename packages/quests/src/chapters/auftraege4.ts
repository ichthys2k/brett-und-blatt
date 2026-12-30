/*
 * Sechs Aufträge für Deutsch, Englisch, Naturkunde und Erdkunde (#2452), Aufbau wie in `auftraege2.ts`; die Mechaniken stehen
 * in `packages/worlds/mutschelbach/src/handgriffe2.ts`, Lösungen und Zeiten sichert `tests/quest-lernhandgriffe.test.ts`.
 */
import type { StoryChapter } from '../story';
import { errand, opts } from './auftraege2';

export const POT_ERRAND = errand({
  id: 'blumentoepfe',
  title: 'Durstige Blumen',
  text: 'Finde heraus, was jeder Pflanze fehlt, und hilf ihr.',
  giver: 'Gärtnerin Biene',
  learning: 'Was Pflanzen brauchen: Wasser, Licht, Mineralstoffe und Luft an den Wurzeln',
  stamp: 'Gießkannenstempel',
  gruss: 'Gärtnerin Biene bei den Töpfen',
  talk: ['Summ! Vier meiner Pflanzen sehen elend aus, und jeder fehlt etwas anderes.', 'Schau dir jede genau an, bevor du etwas tust. Nicht jede will gegossen werden!'],
  antwort: 'Ich sehe sie mir an.',
  tat: {
    title: 'Vier Pflanzen helfen',
    lines: ['Passt dein Mittel nicht, passiert der Pflanze nichts. Probier in Ruhe ein anderes.'],
    parts: ['topf-wasser', 'topf-licht', 'topf-salze', 'topf-luft'],
    unit: 'Pflanzen',
    where: 'In Gönningen, dem Tulpendorf im Südwesten: jeden Topf ansehen und das passende Mittel wählen.',
    outro: 'Alle vier erholen sich. Du hast einen grünen Daumen!',
  },
  finale: {
    title: 'Bienes Gartenfragen',
    line: 'Jetzt noch ein bisschen Pflanzenkunde.',
    tasks: [
      { id: 'gas', prompt: 'Welches Gas braucht eine Pflanze für die Fotosynthese?', answer: 'co2', hint: 'Es ist das Gas, das wir ausatmen.', wrong: { o2: 'Sauerstoff gibt die Pflanze bei der Fotosynthese ab.' }, options: opts(['o2', 'Sauerstoff'], ['co2', 'Kohlenstoffdioxid'], ['n2', 'Stickstoff']) },
      { id: 'wurzel', prompt: 'Womit nimmt eine Pflanze Wasser und Mineralstoffe auf?', answer: 'wurzel', hint: 'Sie stecken in der Erde.', options: opts(['bluete', 'mit der Blüte'], ['wurzel', 'mit den Wurzeln'], ['frucht', 'mit den Früchten']) },
      { id: 'dunkel', prompt: 'Was passiert mit einem Keimling, der im Dunkeln steht?', answer: 'lang', hint: 'Denk an Topf 2.', options: opts(['lang', 'Er wird lang, dünn und blass.'], ['dick', 'Er wird dick und dunkelgrün.'], ['bunt', 'Er bekommt bunte Blüten.']) },
    ],
    outro: 'Komm im Frühling wieder, dann säen wir!',
  },
});

export const BELL_SENTENCE_ERRAND = errand({
  id: 'satzglocken',
  title: 'Die Satzglocken',
  text: 'Läute die Glocken in der richtigen Reihenfolge und baue Sätze aus Satzgliedern.',
  giver: 'Küsterin Minka',
  learning: 'Satzglieder umstellen: Aussagesatz und Entscheidungsfrage',
  stamp: 'Glockenstempel',
  gruss: 'Küsterin Minka bei den Glocken',
  talk: ['Miau! Jede meiner vier Glocken trägt ein Stück von einem Satz.', 'Läute sie der Reihe nach, dann klingt ein ganzer Satz. Es gibt oft mehr als eine richtige Reihenfolge!'],
  antwort: 'Dann läute ich los.',
  tat: {
    title: 'Drei Sätze läuten',
    lines: ['Passt eine Glocke noch nicht, bleibt der Anfang stehen. Probier einfach die nächste.'],
    parts: ['satz1', 'satz2', 'satz3'],
    unit: 'Sätze',
    where: 'In Glems östlich von Mutschelbach: zu den vier Glocken gehen und läuten.',
    outro: 'Drei schöne Sätze, und jeder klingt anders.',
  },
  finale: {
    title: 'Minkas Satzfragen',
    line: 'Was hast du beim Läuten gemerkt?',
    tasks: [
      { id: 'zweite', prompt: 'Was steht im Aussagesatz an zweiter Stelle?', answer: 'verb', hint: 'Denk an „Am Abend bringt …“.', options: opts(['subjekt', 'das Subjekt'], ['verb', 'das gebeugte Verb'], ['zeit', 'die Zeitangabe']) },
      { id: 'probe', prompt: 'Wie heißt die Probe, bei der man Wörter umstellt, um Satzglieder zu finden?', answer: 'umstell', hint: 'Du hast sie gerade gemacht.', options: opts(['umstell', 'Umstellprobe'], ['weglass', 'Weglassprobe'], ['klang', 'Klangprobe']) },
      { id: 'frage', prompt: 'Welcher Satz ist eine Frage, auf die man mit Ja oder Nein antwortet?', answer: 'b', hint: 'Das Verb steht ganz vorn.', options: opts(['a', 'Wann läutet die Glocke?'], ['b', 'Läutet die Glocke heute?'], ['c', 'Die Glocke läutet heute.']) },
    ],
    outro: 'Schnurr! Du bist ein echter Satzmeister.',
  },
});

export const WAY_ERRAND = errand({
  id: 'wegweisung',
  title: 'Turn left, please!',
  text: 'Folge englischen Wegbeschreibungen über das Pflaster.',
  giver: 'Postman Pepper',
  learning: 'Englisch: turn left, turn right, go straight on',
  stamp: 'Wegestempel',
  gruss: 'Postman Pepper am Pflaster',
  talk: ['Hello! I am Pepper, the postman. Ich habe drei Briefe, aber meine Füße sind müde.', 'Ich sage dir den Weg auf Englisch: „Go straight on“, „Turn left“, „Turn right“. Links und rechts gelten so, wie der Pfeil schaut.'],
  antwort: 'Okay, let’s go!',
  tat: {
    title: 'Drei Briefe austragen',
    lines: ['Stell dich zuerst auf den gelben Stein. Ein falscher Stein macht nichts, geh einfach zurück.'],
    parts: ['bakery', 'school', 'station'],
    unit: 'Briefe',
    where: 'In Rommelsbach im Norden: beim gelben Stein beginnen und den englischen Anweisungen folgen.',
    outro: 'Thank you! Alle drei Briefe sind da.',
  },
  finale: {
    title: 'Pepper asks',
    line: 'Three little questions.',
    tasks: [
      { id: 'straight', prompt: 'What does „go straight on“ mean?', answer: 'gerade', hint: '„Straight“ heißt gerade.', options: opts(['zurueck', 'Geh zurück.'], ['gerade', 'Geh geradeaus.'], ['warte', 'Bleib stehen.']) },
      { id: 'left', prompt: 'Wie heißt „links“ auf Englisch?', answer: 'left', hint: 'Turn …, not right.' },
      { id: 'east', prompt: 'You look north and turn right. Which way do you look now?', answer: 'east', hint: 'Nord, dann nach rechts.', options: opts(['west', 'west'], ['east', 'east'], ['south', 'south']) },
    ],
    outro: 'You are a great postman! Goodbye!',
  },
});

export const TREASURE_ERRAND = errand({
  id: 'schatzkarte',
  title: 'Die Schatzkarte',
  text: 'Lies Planquadrate und Himmelsrichtungen und grabe drei Schätze aus.',
  giver: 'Kapitänin Schildkröte',
  learning: 'Planquadrate und Himmelsrichtungen auf einer Karte',
  stamp: 'Schatzstempel',
  gruss: 'Kapitänin Schildkröte am Grabfeld',
  talk: ['Ahoi! Die Wiese ist in Planquadrate geteilt: Die Buchstaben laufen nach Osten, die Zahlen nach Süden.', 'Norden ist dort, wo die Fahne mit dem N steht. Grab dort, wo die Karte es sagt!'],
  antwort: 'Ich hole die Schaufel.',
  tat: {
    title: 'Drei Schätze ausgraben',
    lines: ['Ein leeres Loch ist kein Unglück: Die Karte sagt dir, in welche Richtung du weitersuchen musst.'],
    parts: ['schatz1', 'schatz2', 'schatz3'],
    unit: 'Schätze',
    where: 'In Altenburg am römischen Landgut im Norden: auf ein Planquadrat gehen und graben.',
    outro: 'Alle drei Schätze geborgen. Was für eine Spürnase!',
  },
  finale: {
    title: 'Die Kartenprüfung',
    line: 'Ein guter Seemann liest jede Karte.',
    tasks: [
      { id: 'b4', prompt: 'Nach Süden werden die Zahlen größer. Du stehst in B2 und gehst zwei Felder nach Süden. Wo bist du?', answer: 'b4', hint: 'Nach Süden wird die Zahl größer, der Buchstabe bleibt.', wrong: { d2: 'Das wäre nach Osten gewesen.' }, options: opts(['b4', 'B4'], ['d2', 'D2'], ['b1', 'B1']) },
      { id: 'nordost', prompt: 'Welche Richtung liegt zwischen Norden und Osten?', answer: 'nordost', hint: 'Setze die beiden Namen zusammen.', options: opts(['nordwest', 'Nordwesten'], ['nordost', 'Nordosten'], ['suedost', 'Südosten']) },
      { id: 'sonne', prompt: 'In welcher Himmelsrichtung geht die Sonne auf?', answer: 'osten', hint: 'Im … geht die Sonne auf.', options: opts(['westen', 'im Westen'], ['osten', 'im Osten'], ['norden', 'im Norden']) },
    ],
    outro: 'Du darfst auf meinem Schiff anheuern!',
  },
});

export const SEPARATION_ERRAND = errand({
  id: 'trennstation',
  title: 'Die Trennstation',
  text: 'Trenne Steinchen, Sand, Salz und Eisen wieder voneinander.',
  giver: 'Professor Quak',
  learning: 'Stoffgemische trennen: Sieben, Magnet, Lösen, Filtern, Eindampfen',
  stamp: 'Forscherstempel',
  gruss: 'Professor Quak am Labortisch',
  talk: ['Quak! Mir ist alles in einen Topf gefallen: Steinchen, Sand, Salz und Eisenspäne.', 'Jeder Stoff hat eine Eigenschaft, an der du ihn packen kannst. Überlege, welches Verfahren wann passt.'],
  antwort: 'Ich trenne alles für dich.',
  tat: {
    title: 'Fünfmal trennen',
    lines: ['Passt ein Verfahren noch nicht, sage ich dir, warum. Kaputt geht nichts.'],
    parts: ['sieben', 'magnet', 'wasser', 'filtern', 'eindampfen'],
    unit: 'Schritte',
    where: 'In Hohbuch auf dem Hochschulcampus im Westen: am Labortisch die Verfahren wählen.',
    outro: 'Vier saubere Häufchen. Ein Meisterwerk!',
  },
  finale: {
    title: 'Quaks Forscherfragen',
    line: 'Erkläre mir noch, was du da getan hast.',
    tasks: [
      { id: 'magnet', prompt: 'Welchen Stoff hat der Magnet herausgeholt?', answer: 'eisen', hint: 'Er ist magnetisch.', options: opts(['salz', 'das Salz'], ['eisen', 'das Eisen'], ['sand', 'den Sand']) },
      { id: 'filter', prompt: 'Warum läuft das Salz mit durch den Filter?', answer: 'geloest', hint: 'Was hat das Wasser mit dem Salz gemacht?', options: opts(['geloest', 'Es ist im Wasser gelöst.'], ['magnet', 'Es ist magnetisch.'], ['gross', 'Die Körner sind größer als der Sand.']) },
      { id: 'dampf', prompt: 'Wie bekommst du das Salz aus dem Salzwasser zurück?', answer: 'eindampfen', hint: 'Das Wasser muss weg.', options: opts(['sieben', 'durch Sieben'], ['eindampfen', 'durch Eindampfen'], ['magnet', 'mit dem Magneten']) },
    ],
    outro: 'Quak und danke. Nächstes Mal stelle ich Deckel auf die Gläser.',
  },
});

export const CLOCK_ERRAND = errand({
  id: 'turmuhr',
  title: 'What time is it?',
  text: 'Stell die große Uhr nach englischen Zeitangaben.',
  giver: 'Mr. Raven',
  learning: 'Englisch: Uhrzeiten mit „past“ und „to“',
  stamp: 'Uhrenstempel',
  gruss: 'Mr. Raven an der Turmuhr',
  talk: ['Good day! My clock is all wrong. Ich nenne dir die Zeit auf Englisch, du stellst die Zeiger.', '„Past“ heißt nach der Stunde, „to“ heißt vor der nächsten.'],
  antwort: 'I will set the clock.',
  tat: {
    title: 'Vier Zeiten stellen',
    lines: ['Stimmt die Zeit, läute die Glocke. Stimmt sie noch nicht, gebe ich dir einen Tipp.'],
    parts: ['zeit1', 'zeit2', 'zeit3', 'zeit4'],
    unit: 'Uhrzeiten',
    where: 'In Wannweil, dem Dorf mit der Turmruine im Westen: an der Uhr die Zeiger stellen.',
    outro: 'Splendid! My clock is right again.',
  },
  finale: {
    title: 'Raven’s riddles',
    line: 'Now without the clock.',
    tasks: [
      { id: 'past', prompt: 'Which time is „quarter past two“?', answer: 'a', hint: '„Past“: nach zwei.', options: opts(['a', '2:15'], ['b', '1:45'], ['c', '2:45']) },
      { id: 'half', prompt: 'Which time is „half past ten“?', answer: 'b', hint: 'Eine halbe Stunde nach zehn.', wrong: { a: 'Im Deutschen sagt man „halb zehn“ für 9:30, im Englischen zählt „half past“ von der genannten Stunde weiter.' }, options: opts(['a', '9:30'], ['b', '10:30'], ['c', '10:15']) },
      { id: 'to', prompt: 'Which time is „quarter to six“?', answer: 'c', hint: '„To“: noch vor sechs.', options: opts(['a', '6:15'], ['b', '6:45'], ['c', '5:45']) },
    ],
    outro: 'See you at tea time!',
  },
});

export const ERRAND_CHAPTERS_4: readonly StoryChapter[] = [POT_ERRAND, BELL_SENTENCE_ERRAND, WAY_ERRAND, TREASURE_ERRAND, SEPARATION_ERRAND, CLOCK_ERRAND];

import { STILL_MEADOW, type QuestDef, type QuestGoal } from '@brett-und-blatt/quests';
import { CATEGORIES, type CategoryId } from './rubriken';

/*
 * Quest-Katalog (Vorhaben #1648, Q1.2): welche Quests gerade zählen dürfen. Die eingebauten Quests (Q2.1, #1664; Q4.1, #1667; Q5.1, #1668)
 * stehen in `BUILTIN_QUESTS`; weitere Quellen (Ausrufer, Klasse, Familie, Auszeichnungen, Q1.3) melden sich mit `registerQuestSource` an.
 */

/**
 * Für wen die Quests gerade gelten: die Pass-Kennung (Seed der Tagesauswahl, Q7) und was der Pass schon geschafft hat.
 * Fehlt `ctx`, gilt der aktive Pass. Ereignisse für einen anderen Pass (Hot-Seat) bringen den Kontext dieses Passes mit.
 */
export interface QuestContext {
  passId: string | null;
  done: Readonly<Record<string, number>>;
}

/** Liefert die Quests einer Quelle zum Zeitpunkt `now`. Darf nie werfen und nichts verändern. */
export type QuestSource = (now: number, ctx?: QuestContext) => readonly QuestDef[];

/** Drei verschiedene Spiele einer Rubrik; die Spiele kommen aus `rubriken.ts`, damit der Katalog nie ein unbekanntes Spiel nennt. */
function rubricGoal(category: CategoryId): QuestGoal {
  const spec = CATEGORIES.find((c) => c.id === category)!;
  return { id: 'spiele', text: 'Spiele 3 verschiedene Spiele dieser Rubrik', match: { kind: 'gameFinished', gameIds: [...spec.gameIds] }, target: 3, distinct: 'gameId' };
}

/*
 * Eingebaute Quests (Q2.1, #1664): „Erstes Mal“, Rubriken-Bündel und „mit Menschen“. Der Recorder zählt sie über
 * `gameFinished`. Acht davon (Erstes Mal, Rubriken) bieten drei Figurenteile zur Wahl (Q2.2, #1665; Teile der Stufe schlicht bzw. schön aus `player-figure-shop.ts`, Auswahl fest, kein Zufall); drei der „mit Menschen“-Quests schenken eine feste Backzeit (Q2.3, #1666: 10, 15 und 20 Minuten, gegen die Tagesration, abzuholen im Quest-Buch).
 * Auftraggeber sind Bewohner von Brezelbach (`packages/brezelbach/src/residents.ts`).
 */
export const BUILTIN_QUESTS: readonly QuestDef[] = [
  {
    id: 'erstes-mal:partie',
    title: 'Die erste Partie',
    text: 'Such dir ein Spiel aus und spiel es zu Ende, ganz in deinem Tempo.',
    giver: 'Der Ausrufer',
    source: 'builtin',
    goals: [{ id: 'partie', text: 'Spiele 1 Partie zu Ende', match: { kind: 'gameFinished' }, target: 1 }],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'hut:muetze' }, { kind: 'figurePart', part: 'brille:rund' }, { kind: 'figurePart', part: 'extra:schal' }],
  },
  {
    id: 'erstes-mal:sieg',
    title: 'Der erste Sieg',
    text: 'Bäckerin Gans freut sich, wenn dir eine Partie gelingt. Gewinnen darfst du gegen Bots oder gegen Mitspielende.',
    giver: 'Bäckerin Gans',
    source: 'builtin',
    requires: ['erstes-mal:partie'],
    goals: [{ id: 'sieg', text: 'Gewinne 1 Partie', match: { kind: 'gameFinished', outcome: 'win' }, target: 1 }],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'hut:kappe' }, { kind: 'figurePart', part: 'oben:ringel' }, { kind: 'figurePart', part: 'extra:fliege' }],
  },
  {
    id: 'erstes-mal:online',
    title: 'Online am Tisch',
    text: 'Die Schreiberin Eule trägt gern ein, wenn jemand zum ersten Mal mit anderen über das Netz spielt.',
    giver: 'Schreiberin Eule',
    source: 'builtin',
    goals: [{ id: 'online', text: 'Spiele 1 Partie online', match: { kind: 'gameFinished', modes: ['online'] }, target: 1 }],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'hut:barett' }, { kind: 'figurePart', part: 'extra:amulett' }, { kind: 'figurePart', part: 'brille:monokel' }],
  },
  {
    id: 'erstes-mal:schwer',
    title: 'Ein starker Gegner',
    text: 'Müller Dachs kennt einen Bot, der kräftig mahlt. Miss dich mit ihm, wann es dir passt.',
    giver: 'Müller Dachs',
    source: 'builtin',
    goals: [{ id: 'schwer', text: 'Spiele 1 Partie gegen einen Bot der Stufe schwer', match: { kind: 'gameFinished', minBotLevel: 'hard' }, target: 1 }],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'unten:reithose' }, { kind: 'figurePart', part: 'extra:halskrause' }, { kind: 'figurePart', part: 'hut:kapuze' }],
  },
  // Bot-Stufen und Turnier (Q2, #1654): weitere „Erstes Mal“-Quests mit fester Backzeit (die Teile der Stufe schlicht sind vergeben; nichts davon verfällt).
  {
    id: 'erstes-mal:mittel',
    title: 'Ein ebenbürtiger Gegner',
    text: 'Müller Dachs kennt einen Bot, der gut mitdenkt. Probiere dich an ihm aus, wann du magst; Verlieren gehört dazu.',
    giver: 'Müller Dachs',
    source: 'builtin',
    goals: [{ id: 'mittel', text: 'Spiele 1 Partie gegen einen Bot der Stufe mittel oder schwer', match: { kind: 'gameFinished', minBotLevel: 'medium' }, target: 1 }],
    rewards: [{ kind: 'backzeit', minutes: 10 }],
  },
  {
    id: 'erstes-mal:bezwinger',
    title: 'Den starken Gegner geschlagen',
    text: 'Müller Dachs ist beeindruckt. Wenn du den schweren Bot eines Tages besiegst, trägt er es ein; ein Übungsweg darf so lang sein, wie er will.',
    giver: 'Müller Dachs',
    source: 'builtin',
    requires: ['erstes-mal:schwer'],
    goals: [{ id: 'sieg', text: 'Gewinne 1 Partie gegen einen Bot der Stufe schwer', match: { kind: 'gameFinished', outcome: 'win', minBotLevel: 'hard' }, target: 1 }],
    rewards: [{ kind: 'backzeit', minutes: 15 }],
  },
  {
    id: 'erstes-mal:turnier',
    title: 'Am Turniertisch',
    text: 'König Nobel lädt zum Turnier. Sitz in einem Turnier mit anderen am Tisch und spiel eine Partie zu Ende; Platzierungen sind dabei nicht wichtig.',
    giver: 'König Nobel',
    source: 'builtin',
    goals: [{ id: 'turnier', text: 'Spiele 1 Partie in einem Turnier', match: { kind: 'gameFinished', modes: ['tournament'] }, target: 1 }],
    rewards: [{ kind: 'backzeit', minutes: 10 }],
  },
  {
    id: 'rubrik:brett',
    title: 'Auf dem Brett',
    text: 'Imker Igel hat in der Spielstube Strategie- und Brettspiele ausgelegt. Probiere ein paar verschiedene.',
    giver: 'Imker Igel',
    source: 'builtin',
    goals: [rubricGoal('board')],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'oben:lederwams' }, { kind: 'figurePart', part: 'schuhe:schnabelschuhe' }, { kind: 'figurePart', part: 'brille:augenklappe' }],
  },
  {
    id: 'rubrik:karten',
    title: 'Am Kartentisch',
    text: 'Krämerin Fuchs mischt gern Karten. Spiel verschiedene Karten- und Stichspiele mit.',
    giver: 'Krämerin Fuchs',
    source: 'builtin',
    goals: [rubricGoal('cards')],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'haare:dutt' }, { kind: 'figurePart', part: 'extra:marotte' }, { kind: 'figurePart', part: 'brille:maske' }],
  },
  {
    id: 'rubrik:familie',
    title: 'Im Festsaal',
    text: 'Der Abt lädt in den Festsaal zu Würfel-, Lege- und Ratespielen ein. Such dir drei verschiedene aus.',
    giver: 'Der Abt',
    source: 'builtin',
    goals: [rubricGoal('family')],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'hut:narrenkappe' }, { kind: 'figurePart', part: 'oben:kleid' }, { kind: 'figurePart', part: 'schuhe:stulpenstiefel' }],
  },
  {
    id: 'rubrik:mathe',
    title: 'In der Schreibstube',
    text: 'Baumeister Biber rechnet gern. Probiere verschiedene Rechenspiele aus, so oft und so lange du magst.',
    giver: 'Baumeister Biber',
    source: 'builtin',
    goals: [rubricGoal('math')],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'haare:locken' }, { kind: 'figurePart', part: 'haare:zopf' }, { kind: 'figurePart', part: 'haare:undercut' }],
  },
  {
    id: 'mit-menschen:zu-zweit',
    title: 'Zu zweit am Tisch',
    text: 'Der Hofnarr spielt am liebsten mit Gesellschaft: Reicht das Gerät weiter und spielt gemeinsam an einem Bildschirm.',
    giver: 'Der Hofnarr',
    source: 'builtin',
    goals: [{ id: 'hotseat', text: 'Spiele 1 Partie mit Mitspielenden an einem Gerät', match: { kind: 'gameFinished', modes: ['hotseat'] }, target: 1 }],
    rewards: [{ kind: 'backzeit', minutes: 10 }],
  },
  {
    id: 'mit-menschen:abwechslung',
    title: 'Reihum am Gerät',
    text: 'Hinze der Kater schaut gern zu, wenn verschiedene Spiele gemeinsam gespielt werden.',
    giver: 'Hinze der Kater',
    source: 'builtin',
    requires: ['mit-menschen:zu-zweit'],
    goals: [{ id: 'hotseat', text: 'Spiele 3 verschiedene Spiele mit Mitspielenden an einem Gerät', match: { kind: 'gameFinished', modes: ['hotseat'] }, target: 3, distinct: 'gameId' }],
    rewards: [{ kind: 'backzeit', minutes: 15 }],
  },
  {
    id: 'mit-menschen:online-vielfalt',
    title: 'Freunde im Netz',
    text: 'Der Ausrufer erzählt gern, wer wo mit wem gespielt hat. Probiere online verschiedene Spiele aus.',
    giver: 'Der Ausrufer',
    source: 'builtin',
    requires: ['erstes-mal:online'],
    goals: [{ id: 'online', text: 'Spiele 3 verschiedene Spiele online', match: { kind: 'gameFinished', modes: ['online'] }, target: 3, distinct: 'gameId' }],
    rewards: [{ kind: 'backzeit', minutes: 20 }],
  },
  {
    id: 'mit-menschen:sieg',
    title: 'Gemeinsam gewinnen',
    text: 'König Nobel schätzt faires Spiel. Wenn dir eine Partie gegen Menschen gelingt, trägt er sie ein.',
    giver: 'König Nobel',
    source: 'builtin',
    goals: [{ id: 'sieg', text: 'Gewinne 1 Partie gegen Menschen (am Gerät oder online)', match: { kind: 'gameFinished', outcome: 'win', modes: ['hotseat', 'online'] }, target: 1 }],
  },
  // Lernen (Q4.1, #1667): richtig beantwortete Lernfragen zählen als `answerCorrect` im eigenen Pass, das Thema ist der Paketname.
  {
    id: 'lernen:richtige-antworten',
    title: 'Zehn richtige Antworten',
    text: 'Die Schreiberin Eule sammelt gern kluge Antworten. Spiel ein Spiel mit eigenem Lernstoff, in deinem Tempo; jede richtige Antwort wird gezählt.',
    giver: 'Schreiberin Eule',
    source: 'builtin',
    goals: [{ id: 'antworten', text: 'Beantworte 10 Fragen richtig', match: { kind: 'answerCorrect' }, target: 10 }],
  },
  {
    id: 'lernen:themen',
    title: 'Drei Themen probiert',
    text: 'Imker Igel schaut gern in verschiedene Bücher. Spiel mit Lernstoff aus ein paar verschiedenen Themen und beantworte darin richtig.',
    giver: 'Imker Igel',
    source: 'builtin',
    goals: [{ id: 'themen', text: 'Beantworte in 3 verschiedenen Themen etwas richtig', match: { kind: 'answerCorrect' }, target: 3, distinct: 'topic' }],
  },
  // Lernen, Rest (#1656): zweite Stufen und der Karteikasten (`packId: 'karteikasten'`, nur gewusste Karten des Plans, nicht „Üben“).
  {
    id: 'lernen:25-antworten',
    title: 'Fünfundzwanzig richtige Antworten',
    text: 'Schreiberin Eule ist beeindruckt und hat ein größeres Büchlein für dich. Sammle weiter richtige Antworten, wie es dir passt.',
    giver: 'Schreiberin Eule',
    source: 'builtin',
    requires: ['lernen:richtige-antworten'],
    goals: [{ id: 'antworten', text: 'Beantworte 25 Fragen richtig', match: { kind: 'answerCorrect' }, target: 25 }],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'haare:lang' }, { kind: 'figurePart', part: 'haare:zoepfe' }, { kind: 'figurePart', part: 'haare:igel' }],
  },
  {
    id: 'lernen:5-themen',
    title: 'Fünf Themen entdeckt',
    text: 'Imker Igel hat noch mehr Bücher im Regal. Schau in fünf verschiedene Themen hinein und beantworte darin etwas richtig.',
    giver: 'Imker Igel',
    source: 'builtin',
    requires: ['lernen:themen'],
    goals: [{ id: 'themen', text: 'Beantworte in 5 verschiedenen Themen etwas richtig', match: { kind: 'answerCorrect' }, target: 5, distinct: 'topic' }],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'brille:eckig' }, { kind: 'figurePart', part: 'brille:sonne' }, { kind: 'figurePart', part: 'oben:pulli' }],
  },
  {
    id: 'lernen:karteikasten',
    title: 'Der Karteikasten raschelt',
    text: 'Müller Dachs ordnet gern kleine Karten. Wiederhole im Karteikasten Karten, die du gewusst hast, wann immer sie fällig sind.',
    giver: 'Müller Dachs',
    source: 'builtin',
    goals: [{ id: 'karten', text: 'Wiederhole 10 Karten im Karteikasten richtig', match: { kind: 'answerCorrect', packId: 'karteikasten' }, target: 10 }],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'unten:kurz' }, { kind: 'figurePart', part: 'unten:rock' }, { kind: 'figurePart', part: 'hut:schleife' }],
  },
  // Welten (Q5.1, #1668): Klötzchenland meldet echte eigene Aktionen als `worldEvent` (`mined`, `placed`, `crafted`).
  {
    id: 'welt:kloetzchenland:schuerfen',
    title: 'Ein Häuflein Klötzchen',
    text: 'Baumeister Biber braucht Material für seine Brücke. Bau im Klötzchenland Blöcke ab, wie es dir gefällt.',
    giver: 'Baumeister Biber',
    source: 'builtin',
    goals: [{ id: 'schuerfen', text: 'Baue 20 Blöcke im Klötzchenland ab', match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'mined' }, target: 20 }],
  },
  {
    id: 'welt:kloetzchenland:basteln',
    title: 'Etwas Eigenes basteln',
    text: 'Müller Dachs zeigt dir gern, wie aus Funden etwas Neues wird. Öffne im Klötzchenland den Beutel und bastle ein Rezept.',
    giver: 'Müller Dachs',
    source: 'builtin',
    goals: [{ id: 'basteln', text: 'Bastle 1 Rezept im Klötzchenland', match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'crafted' }, target: 1 }],
  },
  {
    id: 'welt:kloetzchenland:spitzhacke',
    title: 'Die erste Spitzhacke',
    text: 'Baumeister Biber zeigt dir die Werkbank: Stell eine auf, bastle dort aus Planken und Zweigen eine Holz-Spitzhacke und probier sie am Stein aus. Wenn sie Pflege braucht, macht die Werkbank sie wieder wie neu.',
    giver: 'Baumeister Biber',
    source: 'builtin',
    goals: [{ id: 'spitzhacke', text: 'Bastle eine Holz-Spitzhacke im Klötzchenland', match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'crafted:spitzhacke-holz' }, target: 1 }],
  },
  {
    id: 'welt:kloetzchenland:bauen',
    title: 'Der erste Mauerring',
    text: 'Bäckerin Gans träumt von einer kleinen Backstube. Setze im Klötzchenland Blöcke, so viele und so schön du magst.',
    giver: 'Bäckerin Gans',
    source: 'builtin',
    goals: [{ id: 'bauen', text: 'Setze 10 Blöcke im Klötzchenland', match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'placed' }, target: 10 }],
  },
  // Bewohner im Klötzchenland (Welten-Ausbau 3.G, #1846, Schalter `?zaehmen=1`): Der Bewohner zeigt den Auftrag nur an; die
  // Welt meldet `npc:<bewohner>` beim Ansprechen und `npc:<bewohner>:<auftrag>` beim Abgeben (`packages/worlds/kloetzchenland/src/bewohner.ts`).
  // Belohnung (Entscheidung zu Punkt 10): nur vorhandene Währungen, vorher festgelegt, kein Zufall: die Wahl aus Backzeit
  // (gegen die Tagesration), einem Laden-Teil (Fellmuster fürs Tier, sonst von keiner Quest vergeben) und einem Stempel.
  {
    id: 'welt:kloetzchenland:baeckerin',
    title: 'Sand für die Backstube',
    text: 'Bäckerin Gans steht im Klötzchenland am Marktstand und plant eine helle Backstube. Grab etwas Sand aus und bring ihn ihr, wann du magst.',
    giver: 'Bäckerin Gans',
    source: 'builtin',
    goals: [{ id: 'sand', text: 'Bring Bäckerin Gans 5 Sand im Klötzchenland', match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'npc:gans:sand' }, target: 1 }],
    rewardChoice: true,
    rewards: [{ kind: 'backzeit', minutes: 10 }, { kind: 'figurePart', part: 'muster:punkte' }, { kind: 'stamp', name: 'Backstuben-Stempel' }],
  },
  {
    id: 'welt:kloetzchenland:gans-hallo',
    title: 'Guten Tag in der Backstube',
    text: 'Bäckerin Gans freut sich über jeden, der vorbeischaut. Sag ihr im Klötzchenland guten Tag.',
    giver: 'Bäckerin Gans',
    source: 'builtin',
    goals: [{ id: 'hallo', text: 'Sprich im Klötzchenland mit Bäckerin Gans', match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'npc:gans' }, target: 1 }],
    rewards: [{ kind: 'stamp', name: 'Guten Tag, Gans' }],
  },
  {
    id: 'welt:kloetzchenland:biber',
    title: 'Holz für die Brücke',
    text: 'Baumeister Biber sammelt im Klötzchenland am Waldrand Holz für seine Brücke. Bring ihm ein paar Stämme, ganz in deinem Tempo.',
    giver: 'Baumeister Biber',
    source: 'builtin',
    goals: [{ id: 'holz', text: 'Bring Baumeister Biber 5 Holz im Klötzchenland', match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'npc:biber:holz' }, target: 1 }],
    rewardChoice: true,
    rewards: [{ kind: 'backzeit', minutes: 10 }, { kind: 'figurePart', part: 'muster:streifen' }, { kind: 'stamp', name: 'Brücken-Stempel' }],
  },
  {
    id: 'welt:kloetzchenland:biber-hallo',
    title: 'Guten Tag am Waldrand',
    text: 'Baumeister Biber zeigt gern, woran er gerade baut. Sag ihm im Klötzchenland guten Tag.',
    giver: 'Baumeister Biber',
    source: 'builtin',
    goals: [{ id: 'hallo', text: 'Sprich im Klötzchenland mit Baumeister Biber', match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'npc:biber' }, target: 1 }],
    rewards: [{ kind: 'stamp', name: 'Guten Tag, Biber' }],
  },
  // Welten (Q5.3, #1657): Gipfelhüpfer (`goal`, `star`, `checkpoint`) und Brezelbach 3D (`built`) melden eigene Aktionen wie Klötzchenland; Sammelfieber ist noch Entwurf, daher ohne Quest.
  {
    id: 'welt:gipfelhuepfer:ziel',
    title: 'Oben angekommen',
    text: 'Der Hofnarr hüpft selbst am liebsten über Stock und Stein. Lauf im Gipfelhüpfer eine Strecke bis ins Ziel, ganz ohne Eile.',
    giver: 'Der Hofnarr',
    source: 'builtin',
    goals: [{ id: 'ziel', text: 'Erreiche 1 Ziel im Gipfelhüpfer', match: { kind: 'worldEvent', worldId: 'gipfelhuepfer', name: 'goal' }, target: 1 }],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'schuhe:stiefel' }, { kind: 'figurePart', part: 'extra:rucksack' }, { kind: 'figurePart', part: 'hut:bandana' }],
  },
  {
    id: 'welt:gipfelhuepfer:sterne',
    title: 'Sterne am Wegesrand',
    text: 'Krämerin Fuchs zählt gern Glitzerndes. Sammle auf deinen Wegen im Gipfelhüpfer ein paar Sterne ein.',
    giver: 'Krämerin Fuchs',
    source: 'builtin',
    goals: [{ id: 'sterne', text: 'Sammle 10 Sterne im Gipfelhüpfer', match: { kind: 'worldEvent', worldId: 'gipfelhuepfer', name: 'star' }, target: 10 }],
  },
  {
    id: 'welt:brezelbach-3d:bauen',
    title: 'Ein Dorf wächst',
    text: 'Der Abt freut sich über jedes neue Dach. Stelle in Mutschelland 3D ein paar Gebäude auf, wo sie dir gefallen.',
    giver: 'Der Abt',
    source: 'builtin',
    goals: [{ id: 'bauen', text: 'Baue 5 Gebäude in Mutschelland 3D', match: { kind: 'worldEvent', worldId: 'brezelbach-3d', name: 'built' }, target: 5 }],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'hut:blumen' }, { kind: 'figurePart', part: 'unten:latz' }, { kind: 'figurePart', part: 'extra:halsband' }],
  },
  {
    id: 'welt:brezelbach-3d:erstes',
    title: 'Das erste Haus',
    text: 'Baumeister Biber sucht noch einen Platz für die nächste Brücke. Setze in Mutschelland 3D dein erstes Gebäude.',
    giver: 'Baumeister Biber',
    source: 'builtin',
    goals: [{ id: 'erstes', text: 'Baue 1 Gebäude in Mutschelland 3D', match: { kind: 'worldEvent', worldId: 'brezelbach-3d', name: 'built' }, target: 1 }],
  },
  // Dorf Brezelbach (G5 #1970): Die Web-App zählt das Öffnen eines Tischspiels im Dorf (`tisch`), die Welt selbst meldet nichts; so hat
  // die Questanzeige auch im Treffpunkt ein Ziel. Ohne Belohnung, ohne Zeitangebot.
  {
    id: 'welt:dorf:tisch',
    title: 'Ein Platz am Dorftisch',
    text: 'Müller Dachs spielt am Dorftisch gern eine Runde. Öffne im Dorf Mutschelland einen Tisch und probier ein Spiel aus, wann es dir passt.',
    giver: 'Müller Dachs',
    source: 'builtin',
    goals: [{ id: 'tisch', text: 'Öffne 1 Tischspiel im Dorf', match: { kind: 'worldEvent', worldId: 'dorf', name: 'tisch' }, target: 1 }],
  },
  // Neuere Welten (Refs #1648): Sammelfieber meldet eigene Lieferungen (`delivered`), Farbenland das Rundenende (`runde`), die beiden
  // Schneeball-Welten den Rundenstart (`round`). Alle ohne Belohnung und ohne Siegbedingung, mitmachen genügt.
  {
    id: 'welt:sammelfieber:liefern',
    title: 'Körbe voller Mutscheln',
    text: 'Bäckerin Gans braucht Nachschub. Sammle im Sammelfieber Mutscheln ein und bring sie ein paarmal zum Korb, allein oder im Team.',
    giver: 'Bäckerin Gans',
    source: 'builtin',
    goals: [{ id: 'liefern', text: 'Liefere 10-mal Mutscheln im Sammelfieber ab', match: { kind: 'worldEvent', worldId: 'sammelfieber', name: 'delivered' }, target: 10 }],
  },
  {
    id: 'welt:farbenland:runde',
    title: 'Bunte Wiesen',
    text: 'Krämerin Fuchs hätte das Land gern farbiger. Spiel im Farbenland eine Runde zu Ende, egal welche Farbe am Schluss vorn liegt.',
    giver: 'Krämerin Fuchs',
    source: 'builtin',
    goals: [{ id: 'runde', text: 'Spiele 1 Runde Farbenland zu Ende', match: { kind: 'worldEvent', worldId: 'farbenland', name: 'runde' }, target: 1 }],
  },
  {
    id: 'welt:schneeball-arena:runde',
    title: 'Schnee im Hof',
    text: 'Der Hofnarr hat die Fäustlinge schon an. Mach in der Schneeball-Arena bei einer Runde mit.',
    giver: 'Der Hofnarr',
    source: 'builtin',
    goals: [{ id: 'runde', text: 'Starte 1 Runde in der Schneeball-Arena', match: { kind: 'worldEvent', worldId: 'schneeball-arena', name: 'round' }, target: 1 }],
  },
  {
    id: 'welt:schneegestoeber:runden',
    title: 'Ins Schneegestöber',
    text: 'Baumeister Biber baut gern Schneemänner. Mach bei ein paar Runden Schneeball Royale mit, in welcher Spielart du magst.',
    giver: 'Baumeister Biber',
    source: 'builtin',
    goals: [{ id: 'runden', text: 'Starte 3 Runden in Schneeball Royale', match: { kind: 'worldEvent', worldId: 'schneegestoeber', name: 'round' }, target: 3 }],
  },
  // Rätselkette (#1770): „Die verschlossene Backstube“ mit drei Schlössern (Aufgaben aus Mathe-Paketen der Klasse 3 und Wortschloss);
  // gezählt wird jedes aufgegangene Schloss (`lockOpened`), nie ein Fehlversuch. Teile der Preisstufen schlicht und schön, die sonst keine Quest vergibt.
  {
    id: 'raetsel:backstube',
    title: 'Die verschlossene Backstube',
    text: 'Bäckerin Gans hat sich die Backstube zugeschlossen und die Schlüssel verlegt. Löse die Aufgaben, finde die Codes und öffne drei Schlösser, ganz in deinem Tempo.',
    giver: 'Bäckerin Gans',
    source: 'builtin',
    order: 'sequence',
    goals: [
      { id: 'schloss-1', text: 'Öffne das erste Schloss (die Hintertür)', match: { kind: 'lockOpened', chainId: 'backstube', lock: 1 }, target: 1 },
      { id: 'schloss-2', text: 'Öffne das zweite Schloss (die Vorratskammer)', match: { kind: 'lockOpened', chainId: 'backstube', lock: 2 }, target: 1 },
      { id: 'schloss-3', text: 'Öffne das dritte Schloss (den Ofen)', match: { kind: 'lockOpened', chainId: 'backstube', lock: 3 }, target: 1 },
    ],
    rewardChoice: true,
    rewards: [{ kind: 'figurePart', part: 'haare:stoppel' }, { kind: 'figurePart', part: 'haare:seitlich' }, { kind: 'figurePart', part: 'haare:wuschel' }],
  },
  // Brezelstand (#1769): fünf Kundinnen und Kunden mit Kassen-Aufgaben (Summe rechnen, Wechselgeld herausgeben). Gezählt wird nur, wer richtig
  // bedient wurde (`customerServed`), nie ein Fehlversuch; ohne Zeitdruck, ohne Verfall. Belohnung: feste Backzeit gegen die Tagesration.
  {
    id: 'stand:brezelstand',
    title: 'Führe den Mutschelstand einen Tag',
    text: 'Bäckerin Gans braucht eine Pause und überlässt dir den Mutschelstand. Rechne die Waren zusammen, nimm das Geld und gib das Wechselgeld heraus, ganz in deinem Tempo.',
    giver: 'Bäckerin Gans',
    source: 'builtin',
    goals: [{ id: 'kundschaft', text: 'Bediene 5 Kundinnen und Kunden am Mutschelstand', match: { kind: 'customerServed', stand: 'brezelstand' }, target: 5 }],
    rewards: [{ kind: 'backzeit', minutes: 15 }],
  },
  // Stillarbeits-Wiese (#1771): Solange es im Raum ruhig ist, kommen Tiere auf die Wiese (Ereignis `animalCame`, nur ganze Tiere, nie Lautstärke oder Zeit).
  // Bei Lärm ziehen Wolken auf, nichts geht verloren. Keine Rangliste, kein Kind wird einzeln gemessen; die Klasse sammelt gemeinsam.
  {
    id: 'stille:wiese',
    title: 'Die Stillarbeits-Wiese',
    text: 'Wenn es in der Klasse ruhig ist, kommen Tiere auf die Wiese. Ist es mal lauter, ziehen Wolken auf und die Tiere warten einfach. Sammelt gemeinsam zehn Tiere.',
    giver: 'Schreiberin Eule',
    source: 'builtin',
    goals: [{ id: 'tiere', text: 'Lockt 10 Tiere auf die Stillarbeits-Wiese', match: { kind: 'animalCame', meadow: STILL_MEADOW }, target: 10 }],
    // Belohnung: feste Backzeit für den eigenen Pass (wie andere Quests ohne Wahl; Laden-Teile vergibt jede Quest nur einmal und die
    // passenden sind schon vergeben). Keine Rangliste; Gäste zählen nicht, also zahlt auch nichts an sie aus.
    rewards: [{ kind: 'backzeit', minutes: 10 }],
  },
];

const sources = new Set<QuestSource>();

/** Meldet eine Quelle an; liefert die Funktion zum Abmelden. */
export function registerQuestSource(source: QuestSource): () => void {
  sources.add(source);
  return () => void sources.delete(source);
}

/** Alle Quests, die jetzt zählen dürfen; bei gleicher ID gilt die zuerst gefundene (eingebaute vor angemeldeten). */
export function activeQuestDefs(now: number, ctx?: QuestContext): QuestDef[] {
  const out: QuestDef[] = [];
  const ids = new Set<string>();
  const add = (defs: readonly QuestDef[]) => {
    for (const def of defs) {
      if (ids.has(def.id)) continue;
      ids.add(def.id);
      out.push(def);
    }
  };
  add(BUILTIN_QUESTS);
  for (const source of sources) {
    try {
      add(source(now, ctx));
    } catch {
      // Eine kaputte Quelle darf die anderen und den Tisch nicht stören.
    }
  }
  return out;
}

/** Quellen, deren Fortschritt anderswo gerechnet wird (Q1.3): Ereignisse zählen für sie nicht. */
export const EXTERNAL_SOURCES: ReadonlySet<QuestDef['source']> = new Set(['herald', 'class', 'honor']);

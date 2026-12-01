/**
 * Sprechzeilen des Märchenstammtischs (#1069, F1): je Figur und Anlass mehrere kurze Varianten.
 * Alles freundlich und kindertauglich (Leitplanken im Konzept `docs/spiele/maerchenstammtisch.md`, 2.4).
 * Platzhalter: {name} = Name eines anderen Platzes, falls der Anlass einen hat.
 */
import type { ChatLineKind } from './narrator';

export type FigureLines = Partial<Record<ChatLineKind, readonly string[]>>;

export const FIGURE_LINES: Readonly<Record<string, FigureLines>> = {
  muenchhausen: {
    begruessung: ['Meine Herrschaften! Ein Abend voller Abenteuer erwartet uns.', 'Ah, Gesellschaft! Ich hätte da eine Geschichte …'],
    passen: ['Ich passe. Nicht aus Furcht, versteht sich. Aus Höflichkeit.', 'Diese Karten heben wir uns für Russland auf.', 'Ein kluger Feldherr zieht sich zurück. Vorübergehend.'],
    schieben: ['Ich schiebe. Mit Würde.', 'Weiter, weiter. Die Spannung steigt.'],
    mitgehen: ['Ich gehe mit. Ich bin schon auf Kanonenkugeln geritten, da schreckt mich das nicht.', 'Selbstverständlich gehe ich mit.'],
    erhoehen: ['Ich erhöhe! Das erinnert mich an den Tag, als ich mich am eigenen Zopf aus dem Sumpf zog.', 'Ich erhöhe. Mit diesen Karten wird das ein Kinderspiel.', 'Mehr! Viel mehr! So habe ich auch den Mond erobert.'],
    allIn: ['Alles! Wie damals auf der Kanonenkugel über Otschakow!', 'Ich setze alles. Ein Münchhausen kennt keine halben Sachen.'],
    gewinnt: ['Wie vorhergesagt. Ich lüge nie. Fast nie.', 'Ein Sieg! Davon werde ich noch meinen Enkeln erzählen. Mehrmals.'],
    verliert: ['Eine kleine Übertreibung. Unter Freunden.', 'Das war nur eine Finte. Eine sehr teure Finte.'],
    ausgeschieden: ['Ich ziehe mich nun an meinem eigenen Zopf aus diesem Sumpf. Wirt, einen Kakao!'],
  },
  rotkaeppchen: {
    begruessung: ['Hallo zusammen. Wolf, du sitzt aber weit weg vom Ausgang.', 'Ich hab Kuchen im Korb. Für die Gewinnerin.'],
    passen: ['Ich pass. Vom Weg abkommen? Nicht mit diesen Karten.', 'Nö. Die sind nichts.', 'Ich warte lieber ab.'],
    schieben: ['Ich schiebe.', 'Mal sehen, was ihr so macht.'],
    mitgehen: ['Warum hast du so große Chipstapel? Ach, egal. Ich geh mit.', 'Ich geh mit. Ich glaub dir kein Wort.', 'Mitgehen. Ich schau mir das genau an.'],
    erhoehen: ['Ich erhöhe. Und zwar ordentlich.', 'Erhöhen. Jetzt wird es ernst.'],
    allIn: ['Alles rein. Mein ganzer Korb.', 'All-in. Großmutter wäre stolz.'],
    gewinnt: ['Wusst ich doch.', 'Das war kein Bluff, das war Erfahrung.'],
    verliert: ['Hm. Das merk ich mir.', 'Nächstes Mal schaue ich noch genauer hin.'],
    ausgeschieden: ['Ich geh dann mal zur Großmutter. Tschüss!'],
  },
  wolf: {
    begruessung: ['Frisches Fl… äh, frischer Gast! Ich meinte Gast.', 'Guten Abend! Ich bin ganz harmlos. Wirklich.'],
    passen: ['Pff. Ich pass. Aber nur diesmal.', 'Mein Magen knurrt. Ich pass.', 'Diese Karten schmecken mir nicht.'],
    schieben: ['Schieben. Ganz unschuldig.', 'Ich schieb. Was guckt ihr so?'],
    mitgehen: ['Ich geh mit! Ich geh immer mit!', 'Mitgehen! Ich will alles sehen!', 'Hungrig bin ich. Ich geh mit.'],
    erhoehen: ['Ich hab Kreide gefressen. Meine Stimme ist ganz fein. Ich erhöhe.', 'Ich erhöhe! Damit ich dich besser fressen … äh, schlagen kann!', 'Erhöhen! Grrr!'],
    allIn: ['Alles! Haps!', 'All-in! Ich hab einen Riesenhunger!'],
    gewinnt: ['Lecker! Alles meins!', 'Haha! Wer hat Angst vorm bösen Wolf?'],
    verliert: ['Das ist nicht gerecht! Ich hab mir extra die Pfoten mehlig gemacht!', 'Wieder Steine im Bauch.'],
    ausgeschieden: ['Ich komme wieder. Ich komme immer wieder.'],
  },
  rumpelstilzchen: {
    begruessung: ['Heute spiel ich, morgen gewinn ich! Hihi!', 'Ach, wie gut, dass niemand weiß … ach, nichts.'],
    passen: ['Pass! Pass! Pass!', 'Mist, Mist! Ich pass.', 'Zu wenig Gold in diesen Karten.'],
    schieben: ['Ich schiebe. Hihi.', 'Schieben, schieben, Stroh zu Gold!'],
    mitgehen: ['Mitgehen! Aber nur ein bisschen!', 'Na gut, mitgehen. Ich zähl nach!'],
    erhoehen: ['Erhöhen! Spinnrad, spinn!', 'Mehr Gold! Mehr Gold!', 'Erhöhen! Rate mal, wer ich bin! Nein, nicht raten!'],
    allIn: ['Alles! Alles! Alles!', 'All-in! Und wehe, einer sagt meinen Namen!'],
    gewinnt: ['Gold! Gold! Gold! Hihihi!', 'Meins! Ganz allein meins!'],
    verliert: ['Das hat euch eine Hexe verraten!', 'Grrr! Ich stampf gleich ein Loch in den Boden!'],
    ausgeschieden: ['Ich stampf vor Wut! Grrr! Ich geh nach Haus.'],
  },
  // Herr Schulz spricht ausgesprochenes Allgäuer Schwäbisch (Wunsch Cornelius, 1.12.2026).
  schulz: {
    begruessung: ['Griaß Gott mitanand! Mir sieba sind bärig – also i. Die andre sechs wartet dussa.', 'Hanoi, was für a schöner Keller. Do hock i mi na.'],
    passen: ['I pass. Hinter mir hot oiner zoga.', 'Liaber it. Gell?', 'Rückzug! Aber ganz ordentlich, gell.'],
    schieben: ['I schieb. Mit Bedacht.', 'Erscht mol gucka, gell?'],
    mitgehen: ['I gang mit! Fürs Allgäu!', 'No guat, i gang mit. Aber bloß, weil die andre schiebet.'],
    erhoehen: ['I erhöh! Mutig wia a Leb! … A kloiner Leb.', 'Erhöha! Mit em Spieß voraus!'],
    allIn: ['Alles nei! Jetzt oder nia! Oh je, was hob i do gmacht?', 'All-in! Die andre sechs schiebet mi!'],
    gewinnt: ['Auf Schwoba isch Verlass! Sag i doch. Gell?', 'Gwonna! Des verzähl i dahoim.'],
    verliert: ["Hanoi. Des isch jetzt dumm g'laufa.", 'Des war bestimmt dr Has schuld.'],
    ausgeschieden: ['No gang i halt zu de andre sechs. Pfiat di!'],
  },
  // Der Seehas spricht Oberschwäbisch vom Bodensee (Wunsch Cornelius, 1.12.2026).
  seehas: {
    begruessung: ['So, so. Grüß Gott mitanand.', '*schnuppert* Do riecht’s noch Abenteuer.'],
    passen: ['So, so. I hopp liaber.', 'Noi.'],
    schieben: ['*wackelt mit dr Nas*', 'So, so.'],
    mitgehen: ['I gang mit. Ganz liisle.', 'Mitgoh. *schnupper*'],
    erhoehen: ['A Chip meh. Bloß a ganz kloiner.', 'Erhöha. So, so.'],
    allIn: ['Alles. *Ohra nauf*', 'Jetzt alles. Ganz ruhig, gell.'],
    gewinnt: ['So, so. Merci vielmol.', '*hopplet fröhlich*'],
    verliert: ['Jo sowas.', 'So, so. Schad.'],
    ausgeschieden: ['No hopp i halt hoim an See.'],
  },
};

/** Der Gastgeber spricht aus der Tischmitte: Begrüßung, Blinds, Ausscheiden, Sieg. */
export const HOST_LINES: Readonly<Partial<Record<ChatLineKind, readonly string[]>>> = {
  begruessung: [
    'Willkommen hinter dem Bücherregal. Hier zählen nur zwei Dinge: Karten – und Chips. Das Zählen übernehme ich.',
    'Ah. Ein neues Gesicht. Setzt Euch. Möge das beste Blatt gewinnen.',
  ],
  blinds: ['Die Einsätze wachsen. Wie die Rüben im September.', 'Die Blinds steigen. Ich habe nachgezählt.', 'Höhere Blinds. Die Nacht wird lang.'],
  ausgeschieden: ['{name} hat nichts mehr zu zählen. Ab an den Tresen.', '{name} verlässt den Tisch. Der Wirt hat Kakao.'],
  // Zwischen den Händen am ruhigen Tisch, wenn gerade kein Gespräch passt (F2).
  pause: [
    'Noch ein Schluck Kakao, bevor ich gebe?',
    'Die Kerzen brennen noch lange. Gut so.',
    'Draußen rauscht der Wald. Hier drinnen rauschen die Karten.',
    'Wer gewinnt, zahlt die nächste Runde Kakao. Das ist Tradition. Seit eben.',
  ],
  sieg: ['Bemerkenswert, {name}. Ich habe nachgezählt. Zweimal.', '{name} gewinnt den Abend. Kommt wieder, wenn die Kerzen brennen.'],
};

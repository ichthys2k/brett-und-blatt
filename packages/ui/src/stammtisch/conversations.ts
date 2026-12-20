/**
 * Märchenstammtisch (#1069, F2): Gespräche zwischen den Händen. Ein Gespräch braucht alle genannten Figuren am Tisch.
 * Gespräche eines Fadens (`thread`) laufen über mehrere Abende Schritt für Schritt weiter; der Stand liegt auf dem
 * Gerät. Sprecher `host` ist Gastgeber Rübezahl. Texte kindertauglich (Leitplanken 2.4); Herr Schulz spricht
 * Allgäuer Schwäbisch, der Seehas Oberschwäbisch. Regieanweisungen stehen zwischen *Sternchen* und werden nicht gesprochen.
 */
export interface ConversationLine {
  who: string;
  text: string;
}

export interface Conversation {
  id: string;
  figures: readonly string[];
  /** Faden mit Schritten 1, 2, …: Schritt n kommt erst, wenn n − 1 gelaufen ist. */
  thread?: string;
  step?: number;
  /** Nur in diesen Spielen (z. B. wenn vom Pot die Rede ist); fehlt es, passt das Gespräch überall (F4). */
  games?: readonly string[];
  lines: readonly ConversationLine[];
}

/** Namen der Fäden für Anzeige und Doku. */
export const THREADS: Readonly<Record<string, string>> = {
  grossmutter: 'Die Großmutter-Frage',
  ungeheuer: 'Das Ungeheuer vom See',
  name: 'Wie heißt der eigentlich?',
  luegner: 'Lügner gegen Geizhals',
  vertrag: 'Der Vertrag',
  wahrerluegner: 'Der wahre Lügner',
};

export const CONVERSATIONS: readonly Conversation[] = [
  // ── Die Großmutter-Frage: Der Wolf verkleidet sich, Rotkäppchen erkennt ihn jedes Mal.
  {
    id: 'grossmutter-1',
    figures: ['rotkaeppchen', 'wolf'],
    thread: 'grossmutter',
    step: 1,
    lines: [
      { who: 'rotkaeppchen', text: 'Sag mal, Wolf. Seit wann trägst du eine Spitzenhaube?' },
      { who: 'wolf', text: 'Die? Die hab ich geschenkt bekommen. Von einer lieben alten Dame.' },
      { who: 'rotkaeppchen', text: 'Von welcher lieben alten Dame?' },
      { who: 'wolf', text: 'Von einer sehr lieben. Sehr alten. Sie wohnt im Wald. Kennst du sicher nicht.' },
      { who: 'rotkaeppchen', text: 'Das ist die Haube meiner Großmutter.' },
      { who: 'wolf', text: 'Zufälle gibt’s!' },
    ],
  },
  {
    id: 'grossmutter-2',
    figures: ['rotkaeppchen', 'wolf'],
    thread: 'grossmutter',
    step: 2,
    lines: [
      { who: 'wolf', text: 'Darf ich der jungen Dame etwas bringen? Ich bin heute … der Kellner.' },
      { who: 'rotkaeppchen', text: 'Kellner haben keine Pfoten.' },
      { who: 'wolf', text: 'Handschuhe. Sehr haarige Handschuhe.' },
      { who: 'rotkaeppchen', text: 'Und keinen Schwanz.' },
      { who: 'wolf', text: 'Das ist … eine Schürze.' },
    ],
  },
  {
    id: 'grossmutter-3',
    figures: ['rotkaeppchen', 'wolf'],
    thread: 'grossmutter',
    step: 3,
    lines: [
      { who: 'wolf', text: 'Liebe Kinder, macht auf, eure Mutter ist da!' },
      { who: 'rotkaeppchen', text: 'Ich bin nicht deine Kinder. Und du hast Mehl an der Nase.' },
      { who: 'wolf', text: 'Das ist Puder. Ganz feiner Puder.' },
      { who: 'host', text: 'Am Tisch wird gespielt, nicht verkleidet. Das gilt auch für Pfoten.' },
    ],
  },
  {
    id: 'grossmutter-4',
    figures: ['rotkaeppchen', 'wolf'],
    thread: 'grossmutter',
    step: 4,
    lines: [
      { who: 'rotkaeppchen', text: 'Weißt du was, Wolf? Ich lade dich auf einen Kakao ein.' },
      { who: 'wolf', text: 'Mich? Wirklich? Ohne Falle?' },
      { who: 'rotkaeppchen', text: 'Ohne Falle. Aber mit Sahne.' },
      { who: 'wolf', text: 'Das ist das Netteste, was je einer zu mir gesagt hat.' },
    ],
  },

  // ── Das Ungeheuer vom See: Die Sieben Schwaben hielten einst einen Hasen für ein Ungeheuer.
  {
    id: 'ungeheuer-1',
    figures: ['schulz', 'seehas'],
    thread: 'ungeheuer',
    step: 1,
    lines: [
      { who: 'schulz', text: 'Du, Has … bisch du vielleicht des Ungeheuer vom See?' },
      { who: 'seehas', text: 'So, so. I bin a Has.' },
      { who: 'schulz', text: 'Des hot dr letzte au gsagt. Und dann isch’s a Has gwä.' },
      { who: 'seehas', text: 'Jo, eba.' },
      { who: 'schulz', text: 'Gell, mir bleibet Freind.' },
    ],
  },
  {
    id: 'ungeheuer-2',
    figures: ['schulz', 'seehas'],
    thread: 'ungeheuer',
    step: 2,
    lines: [
      { who: 'seehas', text: 'Wo sind’n die andre sechs?' },
      { who: 'schulz', text: 'Dussa. Die haltet Wach.' },
      { who: 'seehas', text: 'Vor wem?' },
      { who: 'schulz', text: 'Vor dir, Has.' },
      { who: 'seehas', text: 'So, so.' },
    ],
  },
  {
    id: 'ungeheuer-3',
    figures: ['schulz', 'seehas'],
    thread: 'ungeheuer',
    step: 3,
    lines: [
      { who: 'schulz', text: 'I hob a Gschenk für di. A Rüebli.' },
      { who: 'seehas', text: 'Merci vielmol. Isch des a Falle?' },
      { who: 'schulz', text: 'Noi! … Bloß a ganz kloine.' },
      { who: 'seehas', text: 'No iss i’s halt glei. Dann isch se weg.' },
    ],
  },
  {
    id: 'ungeheuer-4',
    figures: ['schulz', 'seehas'],
    thread: 'ungeheuer',
    step: 4,
    lines: [
      { who: 'seehas', text: 'Mir könntet doch mol zamma Boot fahra. Auf’m See.' },
      { who: 'schulz', text: 'Mit dir? Allei?' },
      { who: 'seehas', text: 'Mit de andre sechs.' },
      { who: 'schulz', text: 'No guat. Aber i sitz hinta.' },
    ],
  },

  // ── Wie heißt der eigentlich? Rumpelstilzchen und der Gastgeber hören ihren Namen nicht gern.
  {
    id: 'name-1',
    figures: ['rumpelstilzchen', 'muenchhausen'],
    thread: 'name',
    step: 1,
    lines: [
      { who: 'muenchhausen', text: 'Verzeihung, mein Herr. Wie war doch gleich Ihr werter Name?' },
      { who: 'rumpelstilzchen', text: 'Den verrat ich nicht! Nie!' },
      { who: 'muenchhausen', text: 'Rumpelbart vielleicht?' },
      { who: 'rumpelstilzchen', text: 'Falsch! Falsch! Hihi!' },
      { who: 'host', text: 'Namen braucht hier keiner. Mich nennt man ja auch nur den Gastgeber.' },
    ],
  },
  {
    id: 'name-2',
    figures: ['rumpelstilzchen', 'wolf'],
    thread: 'name',
    step: 2,
    lines: [
      { who: 'wolf', text: 'He, Kleiner. Heißt du Kumpel? Rumpel? Stumpel?' },
      { who: 'rumpelstilzchen', text: 'Nein, nein und nochmals nein!' },
      { who: 'wolf', text: 'Und der Gastgeber? Rübenkopf?' },
      { who: 'host', text: '*Donnergrollen. Die Kerzen flackern.* Wir hatten eine Abmachung.' },
      { who: 'wolf', text: 'Schon gut, schon gut! Ich sag nix mehr.' },
    ],
  },
  {
    id: 'name-3',
    figures: ['rumpelstilzchen', 'rotkaeppchen'],
    thread: 'name',
    step: 3,
    lines: [
      { who: 'rotkaeppchen', text: 'Ich glaube, ich weiß, wie du heißt.' },
      { who: 'rumpelstilzchen', text: 'Gar nichts weißt du!' },
      { who: 'rotkaeppchen', text: 'Aber ich sag’s nicht. Versprochen.' },
      { who: 'rumpelstilzchen', text: 'Du bist die Netteste hier. Das sag ich aber auch keinem.' },
    ],
  },

  // ── Lügner gegen Geizhals: Münchhausen erzählt, Rumpelstilzchen zählt.
  {
    id: 'luegner-1',
    figures: ['muenchhausen', 'rumpelstilzchen'],
    thread: 'luegner',
    step: 1,
    lines: [
      { who: 'muenchhausen', text: 'Ich habe einmal Stroh zu Gold gesponnen. Mit einer Hand.' },
      { who: 'rumpelstilzchen', text: 'Lüge! Das kann nur einer! Und der sagt nicht, wer er ist!' },
      { who: 'muenchhausen', text: 'Dann eben mit zwei Händen.' },
    ],
  },
  {
    id: 'luegner-2',
    figures: ['muenchhausen', 'rumpelstilzchen'],
    thread: 'luegner',
    step: 2,
    lines: [
      { who: 'rumpelstilzchen', text: 'Was willst du für deine Kanonenkugel?' },
      { who: 'muenchhausen', text: 'Sie ist unverkäuflich. Sie hat mich bis zum Mond getragen.' },
      { who: 'rumpelstilzchen', text: 'Ich geb dir einen Strohhalm.' },
      { who: 'muenchhausen', text: 'Zwei. Und wir sind im Geschäft.' },
    ],
  },
  {
    id: 'luegner-3',
    figures: ['muenchhausen', 'rumpelstilzchen'],
    thread: 'luegner',
    step: 3,
    lines: [
      { who: 'muenchhausen', text: 'Heute sage ich nur die Wahrheit. Den ganzen Abend.' },
      { who: 'rumpelstilzchen', text: 'Das ist die größte Lüge von allen!' },
      { who: 'muenchhausen', text: 'Sehen Sie? Schon glaubt mir keiner.' },
    ],
  },

  // ── Einzelne Gespräche ohne Faden.
  {
    id: 'wolf-schulz',
    figures: ['wolf', 'schulz'],
    lines: [
      { who: 'schulz', text: 'Du, Wolf, du gucksch so hungrig.' },
      { who: 'wolf', text: 'Ich? Nein. Ich hab heute schon sieben … äh, gar nichts gegessen.' },
      { who: 'schulz', text: 'Sieba?! Mir sind sieba!' },
      { who: 'wolf', text: 'Zufall! Reiner Zufall!' },
    ],
  },
  {
    id: 'wolf-seehas',
    figures: ['wolf', 'seehas'],
    lines: [
      { who: 'wolf', text: 'Na, Häschen?' },
      { who: 'seehas', text: 'Seehas.' },
      { who: 'wolf', text: 'Na, Seehäschen?' },
      { who: 'seehas', text: 'So, so. I hopp liaber a Stückle weiter.' },
    ],
  },
  {
    id: 'rotkaeppchen-muenchhausen',
    figures: ['rotkaeppchen', 'muenchhausen'],
    lines: [
      { who: 'rotkaeppchen', text: 'Stimmt das mit der Kanonenkugel?' },
      { who: 'muenchhausen', text: 'Jedes Wort!' },
      { who: 'rotkaeppchen', text: 'Und das mit dem Mond?' },
      { who: 'muenchhausen', text: 'Jedes zweite.' },
    ],
  },
  {
    id: 'rotkaeppchen-seehas',
    figures: ['rotkaeppchen', 'seehas'],
    lines: [
      { who: 'rotkaeppchen', text: 'Du hast ja Punkte im Fell!' },
      { who: 'seehas', text: 'Jo. Vom Bodensee.' },
      { who: 'rotkaeppchen', text: 'Färbt der See ab?' },
      { who: 'seehas', text: 'Bloß bei Hasa.' },
    ],
  },
  {
    id: 'schulz-muenchhausen',
    figures: ['schulz', 'muenchhausen'],
    lines: [
      { who: 'muenchhausen', text: 'Ich habe einst ganz allein ein Ungeheuer besiegt.' },
      { who: 'schulz', text: 'Mir au! Zu siebt! … Also, es isch a Has gwä.' },
      { who: 'muenchhausen', text: 'Ein Hase ist auch ein Ungeheuer. Wenn man klein genug ist.' },
    ],
  },
  {
    id: 'rumpelstilzchen-seehas',
    figures: ['rumpelstilzchen', 'seehas'],
    lines: [
      { who: 'rumpelstilzchen', text: 'Hast du Gold, Hase? Ich tausch alles!' },
      { who: 'seehas', text: 'I hob a Rüebli.' },
      { who: 'rumpelstilzchen', text: 'Ein Rüebli! Zu Gold gesponnen wär das ein Vermögen!' },
      { who: 'seehas', text: 'So, so. I ess’s liaber.' },
    ],
  },
  {
    id: 'rotkaeppchen-schulz',
    figures: ['rotkaeppchen', 'schulz'],
    lines: [
      { who: 'rotkaeppchen', text: 'Wozu brauchst du eigentlich den langen Spieß?' },
      { who: 'schulz', text: 'Gega Ungeheuer. Und zum Kartahalta, wenn d’Händ zittret.' },
      { who: 'rotkaeppchen', text: 'Zittern sie oft?' },
      { who: 'schulz', text: 'Bloß beim Poker. Und bei Hasa.' },
    ],
  },
  // ── Der Vertrag (F2): Mephisto will, dass Faust etwas unterschreibt. Faust liest jedes Mal das Kleingedruckte.
  {
    id: 'vertrag-1',
    figures: ['faust', 'mephisto'],
    thread: 'vertrag',
    step: 1,
    lines: [
      { who: 'mephisto', text: 'Herr Doktor, ich hätte da eine Kleinigkeit. Ein Vertrag. Reine Formsache.' },
      { who: 'faust', text: 'Was steht drin?' },
      { who: 'mephisto', text: 'Dass Ihr mir die nächste Mutschel überlasst.' },
      { who: 'faust', text: 'Und auf der Rückseite?' },
      { who: 'mephisto', text: 'Auf der Rückseite? Da steht nichts. Fast nichts.' },
      { who: 'faust', text: 'Ich unterschreibe nichts, was ich nicht dreimal gelesen habe.' },
    ],
  },
  {
    id: 'vertrag-2',
    games: ['poker'],
    figures: ['faust', 'mephisto'],
    thread: 'vertrag',
    step: 2,
    lines: [
      { who: 'mephisto', text: 'Neuer Vorschlag: Wenn Ihr den nächsten Pot gewinnt, gehört er Euch.' },
      { who: 'faust', text: 'Das ist doch selbstverständlich.' },
      { who: 'mephisto', text: 'Und wenn ich ihn gewinne, gehört er mir.' },
      { who: 'faust', text: 'Auch selbstverständlich.' },
      { who: 'mephisto', text: 'Na also. Unterschreibt hier.' },
      { who: 'faust', text: 'Wozu brauche ich einen Vertrag über die Spielregeln?' },
      { who: 'mephisto', text: 'Gewohnheit.' },
    ],
  },
  {
    id: 'vertrag-3',
    figures: ['faust', 'mephisto'],
    thread: 'vertrag',
    step: 3,
    lines: [
      { who: 'faust', text: 'Mephisto, ich habe Euren Vertrag nachgerechnet.' },
      { who: 'mephisto', text: 'Wie fleißig.' },
      { who: 'faust', text: 'In Absatz sieben steht, dass Ihr bei jedem Unentschieden gewinnt.' },
      { who: 'mephisto', text: 'Ein Druckfehler.' },
      { who: 'faust', text: 'In Schönschrift?' },
      { who: 'mephisto', text: 'Ein sehr schöner Druckfehler.' },
    ],
  },
  {
    id: 'vertrag-4',
    games: ['poker'],
    figures: ['faust', 'mephisto'],
    thread: 'vertrag',
    step: 4,
    lines: [
      { who: 'faust', text: 'Verweile doch! Du bist so schön!' },
      { who: 'mephisto', text: 'Halt! Das war die Klausel! Jetzt gehört Ihr mir!' },
      { who: 'faust', text: 'Ich meinte den Pot, nicht den Augenblick.' },
      { who: 'mephisto', text: 'Hm. Darüber steht nichts im Vertrag.' },
      { who: 'faust', text: 'Ich weiß. Ich habe ihn gelesen.' },
      { who: 'host', text: 'Ich habe den Vertrag ebenfalls gelesen. Er gilt nicht in meinem Keller.' },
    ],
  },
  // ── Der wahre Lügner (F2): Münchhausen und Eulenspiegel streiten, wer die größere Geschichte erzählt.
  {
    id: 'wahrerluegner-1',
    figures: ['muenchhausen', 'eulenspiegel'],
    thread: 'wahrerluegner',
    step: 1,
    lines: [
      { who: 'muenchhausen', text: 'Meine Herrschaften, einmal ritt ich auf einer Kanonenkugel zum Feind und auf der nächsten wieder zurück.' },
      { who: 'eulenspiegel', text: 'Das glaub ich sofort.' },
      { who: 'muenchhausen', text: 'Wirklich?' },
      { who: 'eulenspiegel', text: 'Ja. Ich bin auch einmal auf einer Kanonenkugel geritten. Auf derselben. Ihr saßt vorne.' },
      { who: 'muenchhausen', text: 'Daran würde ich mich erinnern!' },
      { who: 'eulenspiegel', text: 'Ihr habt geschlafen. Ich hab Euch nicht geweckt.' },
    ],
  },
  {
    id: 'wahrerluegner-2',
    figures: ['muenchhausen', 'eulenspiegel'],
    thread: 'wahrerluegner',
    step: 2,
    lines: [
      { who: 'muenchhausen', text: 'Ich habe mich einst an meinem eigenen Zopf aus dem Sumpf gezogen.' },
      { who: 'eulenspiegel', text: 'Am eigenen Zopf? Wie langweilig.' },
      { who: 'muenchhausen', text: 'Langweilig?!' },
      { who: 'eulenspiegel', text: 'Ich hab mich an Eurem Zopf herausgezogen. Das ist viel schwerer.' },
      { who: 'muenchhausen', text: 'Ich habe gar keinen Zopf mehr!' },
      { who: 'eulenspiegel', text: 'Eben. Ich war sehr gründlich.' },
    ],
  },
  {
    id: 'wahrerluegner-3',
    figures: ['muenchhausen', 'eulenspiegel'],
    thread: 'wahrerluegner',
    step: 3,
    lines: [
      { who: 'muenchhausen', text: 'Gut, Eulenspiegel. Wer von uns beiden ist nun der größere Lügner?' },
      { who: 'eulenspiegel', text: 'Ihr. Ganz eindeutig.' },
      { who: 'muenchhausen', text: 'Ha! Danke!' },
      { who: 'eulenspiegel', text: 'Wartet. Wenn ich das sage, und ich lüge immer … dann bin ich es.' },
      { who: 'muenchhausen', text: 'Aber dann habt Ihr ja gelogen, und ich bin es doch!' },
      { who: 'eulenspiegel', text: 'Seht Ihr? Wir sind beide die Größten. Rübezahl, zähl nach.' },
      { who: 'host', text: 'Zwei Lügner. Null Wahrheiten. Ich habe nachgezählt.' },
    ],
  },
  // ── Einzelne Gespräche mit den neuen Figuren (F2).
  {
    id: 'eulenspiegel-rumpelstilzchen',
    figures: ['eulenspiegel', 'rumpelstilzchen'],
    lines: [
      { who: 'eulenspiegel', text: 'Wie heißt du eigentlich?' },
      { who: 'rumpelstilzchen', text: 'DAS SAG ICH NICHT!' },
      { who: 'eulenspiegel', text: 'Gut. Dann sag ich dir meinen auch nicht.' },
      { who: 'rumpelstilzchen', text: 'Du heißt Eulenspiegel! Das weiß doch jeder!' },
      { who: 'eulenspiegel', text: 'Siehst du. Jetzt bist du mir einen Namen schuldig.' },
      { who: 'rumpelstilzchen', text: 'Grrr!' },
    ],
  },
  {
    id: 'frauholle-wolf',
    figures: ['frauholle', 'wolf'],
    lines: [
      { who: 'frauholle', text: 'Wolf, du siehst so durchgefroren aus. Soll ich dir eine Decke bringen?' },
      { who: 'wolf', text: 'Eine Decke? Eine echte, kuschlige Decke?' },
      { who: 'frauholle', text: 'Eine Federdecke. Frisch geschüttelt.' },
      { who: 'wolf', text: 'Niemand bringt mir je eine Decke. Alle rennen immer nur weg.' },
      { who: 'frauholle', text: 'Ach, Wölfchen. Bei mir rennt keiner weg.' },
    ],
  },
  {
    id: 'frauholle-rumpelstilzchen',
    figures: ['frauholle', 'rumpelstilzchen'],
    lines: [
      { who: 'rumpelstilzchen', text: 'Frau Holle! Ich kann Stroh zu Gold spinnen!' },
      { who: 'frauholle', text: 'Wie schön, mein Kind. Ich lasse Gold regnen.' },
      { who: 'rumpelstilzchen', text: 'Einfach so?' },
      { who: 'frauholle', text: 'Wer fleißig ist, bekommt es geschenkt.' },
      { who: 'rumpelstilzchen', text: 'Geschenkt?! Ohne Handel? Ohne Erstgeborenes? Das ist ja … das ist ja unerhört!' },
    ],
  },
  {
    id: 'frauholle-rotkaeppchen',
    games: ['poker', 'skat'],
    figures: ['frauholle', 'rotkaeppchen'],
    lines: [
      { who: 'frauholle', text: 'Rotkäppchen, Kind, hast du auch warm genug an?' },
      { who: 'rotkaeppchen', text: 'Ich hab mein Käppchen.' },
      { who: 'frauholle', text: 'Draußen schneit es nämlich.' },
      { who: 'rotkaeppchen', text: 'Warum schneit es denn?' },
      { who: 'frauholle', text: 'Ich habe vorhin ein bisschen die Kissen geschüttelt. Ich hatte ein gutes Blatt.' },
      { who: 'rotkaeppchen', text: 'Ach so. Dann pass ich lieber.' },
    ],
  },
  {
    id: 'kater-wolf',
    figures: ['kater', 'wolf'],
    lines: [
      { who: 'kater', text: 'Verehrter Herr Wolf! Welch prächtiges Fell. Welch edle Zähne.' },
      { who: 'wolf', text: 'Echt? Findest du?' },
      { who: 'kater', text: 'Ganz außerordentlich. Ihr solltet Euch nur nicht so oft umsehen, wenn Ihr blufft.' },
      { who: 'wolf', text: 'Ich seh mich nicht um!' },
      { who: 'kater', text: 'Gerade eben. Zweimal.' },
      { who: 'wolf', text: '… Danke.' },
    ],
  },
  {
    id: 'kater-muenchhausen',
    figures: ['kater', 'muenchhausen'],
    lines: [
      { who: 'kater', text: 'Verehrter Baron, Ihr seht heute blendend aus.' },
      { who: 'muenchhausen', text: 'Ich weiß, mein Lieber. Ich weiß.' },
      { who: 'kater', text: 'Man munkelt, Ihr hättet ein Schloss.' },
      { who: 'muenchhausen', text: 'Drei! Eines davon auf dem Mond.' },
      { who: 'kater', text: 'Mein Herr, der Graf von Carabas, sucht noch eines. Gern auch auf dem Mond.' },
    ],
  },
  {
    id: 'kater-seehas',
    figures: ['kater', 'seehas'],
    lines: [
      { who: 'kater', text: 'Edler Hase! Welch elegante Ohren.' },
      { who: 'seehas', text: 'So, so.' },
      { who: 'kater', text: 'Und welch feines Fell. Wie Seide.' },
      { who: 'seehas', text: 'Mhm.' },
      { who: 'kater', text: 'Ihr seid ein schwieriges Publikum, Herr Hase.' },
      { who: 'seehas', text: 'I bin vom See. Do schwätzt mr it so viel.' },
    ],
  },
  {
    id: 'mephisto-eulenspiegel',
    figures: ['mephisto', 'eulenspiegel'],
    lines: [
      { who: 'mephisto', text: 'Eulenspiegel, wollt Ihr eine kleine Wette eingehen?' },
      { who: 'eulenspiegel', text: 'Gern. Ich wette, dass Ihr gleich eine Wette vorschlagt.' },
      { who: 'mephisto', text: 'Die habe ich gerade vorgeschlagen.' },
      { who: 'eulenspiegel', text: 'Dann hab ich gewonnen. Eine Mutschel, bitte.' },
      { who: 'mephisto', text: 'Das … war nicht so gemeint.' },
      { who: 'eulenspiegel', text: 'Ich nehme alles wörtlich. Das steht in meinem Vertrag.' },
    ],
  },
  {
    id: 'faust-muenchhausen',
    figures: ['faust', 'muenchhausen'],
    lines: [
      { who: 'muenchhausen', text: 'Doktor, ich habe einmal hundert Hände hintereinander gewonnen.' },
      { who: 'faust', text: 'Die Wahrscheinlichkeit dafür ist so klein, dass ich sie nicht aussprechen kann.' },
      { who: 'muenchhausen', text: 'Und doch ist es geschehen!' },
      { who: 'faust', text: 'Habt Ihr Zeugen?' },
      { who: 'muenchhausen', text: 'Ein Pferd. Es war allerdings nur zur Hälfte da.' },
      { who: 'faust', text: 'Dann zählt es nur zur Hälfte.' },
    ],
  },
  {
    id: 'faust-rotkaeppchen',
    figures: ['faust', 'rotkaeppchen'],
    lines: [
      { who: 'rotkaeppchen', text: 'Warum rechnest du so lange?' },
      { who: 'faust', text: 'Weil ich wissen will, was die Welt im Innersten zusammenhält.' },
      { who: 'rotkaeppchen', text: 'Und was hält sie zusammen?' },
      { who: 'faust', text: 'Ich bin noch nicht fertig.' },
      { who: 'rotkaeppchen', text: 'Du bist aber dran.' },
    ],
  },
  {
    id: 'mephisto-schulz',
    figures: ['mephisto', 'schulz'],
    lines: [
      { who: 'mephisto', text: 'Herr Schulz, ich hätte da einen Vertrag für Euch. Ruhm und Ehre für das ganze Allgäu.' },
      { who: 'schulz', text: 'Hanoi. Was koschtet des?' },
      { who: 'mephisto', text: 'Eine Kleinigkeit. Eine Unterschrift.' },
      { who: 'schulz', text: 'I unterschreib nix, bevor it die andre sechs zugstimmt hend.' },
      { who: 'mephisto', text: 'Und wo sind die anderen sechs?' },
      { who: 'schulz', text: 'Dussa. Des ka dauera.' },
    ],
  },
];

/**
 * Wählt das nächste Gespräch für die anwesenden Figuren: zuerst der nächste Schritt eines Fadens, sonst ein einzelnes
 * Gespräch, das an diesem Abend noch nicht lief. `null`, wenn nichts passt.
 */
export function pickConversation(
  present: readonly string[],
  progress: Readonly<Record<string, number>>,
  playedTonight: ReadonlySet<string>,
  random: () => number = Math.random,
  game?: string,
): Conversation | null {
  const here = new Set(present);
  const fits = (c: Conversation) => c.figures.every((f) => here.has(f)) && !playedTonight.has(c.id) && (!c.games || !game || c.games.includes(game));
  const nextSteps = CONVERSATIONS.filter((c) => c.thread && fits(c) && c.step === (progress[c.thread] ?? 0) + 1);
  const pool = nextSteps.length > 0 ? nextSteps : CONVERSATIONS.filter((c) => !c.thread && fits(c));
  if (pool.length === 0) return null;
  return pool[Math.floor(random() * pool.length)] ?? null;
}

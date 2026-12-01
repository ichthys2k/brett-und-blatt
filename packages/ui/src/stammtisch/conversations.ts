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
  lines: readonly ConversationLine[];
}

/** Namen der Fäden für Anzeige und Doku. */
export const THREADS: Readonly<Record<string, string>> = {
  grossmutter: 'Die Großmutter-Frage',
  ungeheuer: 'Das Ungeheuer vom See',
  name: 'Wie heißt der eigentlich?',
  luegner: 'Lügner gegen Geizhals',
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
): Conversation | null {
  const here = new Set(present);
  const fits = (c: Conversation) => c.figures.every((f) => here.has(f)) && !playedTonight.has(c.id);
  const nextSteps = CONVERSATIONS.filter((c) => c.thread && fits(c) && c.step === (progress[c.thread] ?? 0) + 1);
  const pool = nextSteps.length > 0 ? nextSteps : CONVERSATIONS.filter((c) => !c.thread && fits(c));
  if (pool.length === 0) return null;
  return pool[Math.floor(random() * pool.length)] ?? null;
}

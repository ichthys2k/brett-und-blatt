/*
 * Freigabepflichtige Schulfunktionen (#1359, Hintergrund #1180): Was für den Schuleinsatz eine Datenschutz-Freigabe braucht,
 * ist fertig gebaut, in Produktion aber ausgeschaltet, bis die Freigabe da ist. Diese Liste ist die einzige Stelle, die die
 * Schalter kennt; der Server liest sie aus der Variablen `FREIGABEN` (`apps/server/wrangler.jsonc`, Produktion nur freigegebene Schalter (welche, steht dort),
 * lokal `alle`), der Browser fragt sie über `GET /freigaben` ab und blendet Ausgeschaltetes aus.
 *
 * Ohne Schalter bleiben: Spiele gegen Bots, Räume mit Fantasienamen, der private Lernen-Hub und Klassen mit Pseudonym-Ausweisen
 * ohne Auswertung.
 */

export const FEATURES = {
  auswertung: {
    label: 'Lernstand und Auswertung je Kind',
    detail: 'Die Klassenleitung bekommt den (verschlüsselten) Lernstand jedes Kindes und die anonym gemeldeten fälligen Karten der Klasse.',
    issues: [224, 1176],
  },
  'ki-lehrkraefte': {
    label: 'KI über den Schlüssel von Brett & Blatt für Lehrkräfte',
    detail: 'Thema, Stufe und ggf. ein Foto gehen über den Spieleserver an Anthropic. Zusätzlich wirkt `AI_ALLOWED_ORGS`.',
    issues: [1055],
  },
  'ki-schueler': {
    label: 'KI über den Schlüssel von Brett & Blatt für Schüler',
    detail: 'Die Klassenleitung gibt Schülern 1–3 KI-Anfragen je Woche; Thema und Stufe gehen über den Spieleserver an Anthropic.',
    issues: [1057],
  },
  fotos: {
    label: 'Fotos von Tafel und Arbeitsblatt als KI-Vorlage',
    detail: 'Ein Foto (ohne Metadaten) geht an den KI-Anbieter, mit eigenem Schlüssel direkt, sonst über den Spieleserver.',
    issues: [1054],
  },
  mitleitung: {
    label: 'Mitleitung aus der Schule mit geteilten Klassenausweisen',
    detail: 'Lehrkräfte der Schule werden Mitleitung und bekommen die Klassenausweise (verschlüsselt) geteilt.',
    issues: [743],
  },
  schulzuordnung: {
    label: 'Klassen einer Schule zuordnen',
    detail: 'Eine Klasse beantragt die Zuordnung zu einer Schule; die Schulleitung sieht die Klassen ihrer Schule.',
    issues: [740, 741, 742],
  },
  bibliothek: {
    label: 'Einreichen in die öffentliche Lernpakete-Bibliothek',
    detail: 'Lehrkräfte reichen eigene Pakete ein; der Betreiber gibt sie frei. Ansehen und Herunterladen bleibt immer möglich.',
    issues: [1144],
  },
  'briefkasten-pass': {
    label: 'Passbild, Dorfstand und Lob über den Backzeit-Briefkasten',
    detail: 'Die App meldet Passbild und Mutschelland-Stand an den verbundenen Briefkasten, die Hausautomation liest beides; Eltern schicken unterschriebenes Lob. Seit Q3 (#1655, ohne eigenen Schalter auf Cornelius\' Wort vom 19.12.2026) auch Quests von zu Hause, Bestätigungen und der Elternschalter „erst Aufgabe, dann spielen“ (aus der App nur Quest-Kennung und Zähler, `docs/datenschutz-quest-familie.md`). Freigegeben am 14.12.2026 (#1715), in Produktion an.',
    issues: [1575, 1576, 1577, 1578],
  },
  'welten-speichern': {
    label: 'Eigene 3D-Welten und Bauwerke auf dem Server speichern',
    detail: 'Eigene Welten (Blöcke als Chunk-Abbilder, Kisteninhalt, Startwert) liegen auf bis zu drei Plätzen je Pass bzw. als Klassenwelt je Klasse auf dem Server – ohne Namen, Chat oder Verlauf, wer was gebaut hat. Löschen geht jederzeit, Auflösen der Klasse löscht ihre Welten. Ohne Schalter bleiben alle Welten lokal im Browser und als flüchtige Online-Runden spielbar. Freigegeben am 19.12.2026 (#1850), in Produktion an.',
    issues: [1611, 1621, 1850],
  },
  'welten-teilen': {
    label: 'Welt-Plätze zum gemeinsamen Bauen freigeben',
    detail: 'Bis zu acht Personen bauen auf Einladung an einer Klötzchenland-Welt, auch wenn die Besitzerin oder der Besitzer nicht da ist. Der Server speichert die Welt, je Person den selbst gewählten Namen und einen Prüfwert des Schlüssels; sehen können das nur Eingeladene. Verlassen und Beenden gehen jederzeit, nach 400 Tagen ohne Zugriff wird gelöscht. Beschreibung in `docs/datenschutz-welten-teilen.md`, freigegeben von Cornelius am 28.12.2026.',
    issues: [1850],
  },
  'welten-tausch': {
    label: 'Tauschfenster unter Freunden in privaten Welt-Räumen',
    detail: 'In privaten Räumen (Raumcode, Party, Klasse) können zwei Personen, die nah beieinander stehen, Gegenstände tauschen: Einladung, beide legen Angebote ins Fenster, beide bestätigen zweimal, der Server tauscht in einem Schritt. Nur feste Bausteine (Gegenstände, Zahlen, Knöpfe), kein Freitext; ein Verlauf der letzten Tausche steht im Raum, bis er endet. Nie in öffentlichen Welten und im Dorf. Datenschutztext: Freigabe ausstehend.',
    issues: [2041, 2037],
  },
  'speedrun-liste': {
    label: 'Bestenliste der Speedruns innerhalb einer Klasse',
    detail: 'Bestzeiten (mit Aufzeichnung der Eingaben) werden je Klasse und Strecke mit dem Namen der Klassenkarte gespeichert und nur den Mitgliedern der Klasse gezeigt; die Leitung muss Ranglisten zusätzlich einschalten. Datenschutztext freigegeben am 21.12.2026 (#2064), Schalter in Produktion noch aus.',
    issues: [1765],
  },
  weltsprache: {
    label: 'Sprache (Nahsprachchat) in privaten Welt-Räumen',
    detail: 'In privaten Räumen mit Raumcode (Klötzchenland, Rumpelpfad u. a.) kann die Raumleitung Sprache erlauben: Stimmen laufen direkt zwischen den Geräten, nur im Nahbereich der Figuren, per Tastendruck zum Sprechen, ohne Aufzeichnung. Unter 14 nur mit Elternschalter am Gerät. Nie in öffentlichen Welten und im Dorf. Datenschutztext: Freigabe ausstehend.',
    issues: [1873, 1865],
  },
  'klassenstadt-sprache': {
    label: 'Sprache (Nahsprachchat) in der Klassenstadt',
    detail: 'Wie `weltsprache`, aber nur im festen Raum einer Klasse in der Stadt (nur Mitglieder der Klasse): Stimmen laufen direkt zwischen den Geräten, nur im Nahbereich der Figuren, per Tastendruck zum Sprechen, ohne Aufzeichnung; die Klassenleitung kann mit „Ruhe bitte“ alle stumm stellen. Auf jedem Gerät nur mit Elternschalter. Von Cornelius am 25.12.2026 für alle Klassen freigegeben.',
    issues: [1873, 1865],
  },
  'klassenstadt-freitext': {
    label: 'Freitext im Klassenchat der Klassenstadt',
    detail: 'Mitglieder einer Klasse schreiben in ihrer geschlossenen Klassenstadt kurze Texte (höchstens 140 Zeichen, geprüft auf Links, Kontaktdaten und grobe Schimpfwörter, ohne Direktnachrichten). Der Verlauf liegt nur im Speicher des Raums und verschwindet nach 24 Stunden; Melden und Ausblenden wie im Klassenchat. Datenschutz-Folgenabschätzung: Freigabe ausstehend (#1874).',
    issues: [1874],
  },
  'tafelrunde-rangliste': {
    label: 'Rangliste der Tafelrunde in Klassen',
    detail: 'Nach einer Online-Partie der Tafelrunde, in der mindestens zwei Mitglieder saßen, speichert die Klasse je Mitglied Partien, Siege, Punkte und wie oft welcher Platz. Das Ergebnis liest der Server selbst aus dem Spielraum. Nur Mitglieder sehen die Liste (mit Namen und Bild aus der Klasse), und nur, wenn die Leitung Ranglisten eingeschaltet hat. Löschen beim Verlassen und Auflösen. Datenschutztext: Freigabe ausstehend.',
    issues: [1359],
  },
  'tafelrunde-rangliste-offen': {
    label: 'Öffentliche Rangliste der Tafelrunde',
    detail: 'Wer es am eigenen Gerät einschaltet, erscheint mit selbst gewähltem Namen, Partien, Siegen und Punkten in einer Liste, die alle sehen. Gezählt wird nur, was der Server aus dem Spielraum liest (mindestens zwei Menschen). Gespeichert wird unter einem Prüfwert der Gerätekennung; Austreten löscht den Eintrag. Vor dem Einschalten: Jugendschutz (Melden) und Datenschutztext klären.',
    issues: [1359],
  },
  'stillarbeit-mikrofon': {
    label: 'Mikrofon für die Stillarbeits-Tiere',
    detail: 'Der Browser misst im Klassenraum die Lautstärke (nur den Pegel, nichts wird aufgenommen, gespeichert oder gesendet); Tiere kommen auf die Wiese, solange es leise ist. Ohne Schalter gibt es nur den Handmodus (Lehrkraft tippt „leise“ oder „laut“). Freigegeben am 19.12.2026 (#1771), in Produktion an.',
    issues: [1771],
  },
  'stillarbeit-klassentiere': {
    label: 'Passtiere der Klasse auf der Stillarbeits-Wiese',
    detail: 'Der Server merkt sich je Mitglied das Passtier (Art, Fell, Muster) und den Zeitpunkt der letzten Anmeldung in der Klasse und gibt beides nur der Klassenleitung; die Wiese zeigt damit die Tiere der zuletzt angemeldeten Kinder, ohne Namen. Löschen beim Verlassen und Auflösen. Freigegeben am 19.12.2026 (#1771), in Produktion an.',
    issues: [1771],
  },
  'grosser-preis-freitext': {
    label: 'Getippte Antworten an der Wand (Der große Preis)',
    detail: 'Die Leitung kann einzelne getippte Antworten (oder Schätzungen) ohne Namen für alle im Raum und den Tisch-Bildschirm freigeben. Ohne Schalter sieht getippten Text nur die Leitung und das Kind selbst; Schätzzahlen der Teams (mittlerer Wert) werden weiterhin gezeigt. Datenschutztext und Jugendschutz: Freigabe ausstehend.',
    issues: [2297],
  },
  'blatt-abgabe': {
    label: 'Antworten zum digitalen Arbeitsblatt an die Klassenleitung abgeben',
    detail: 'Die Leitung gibt ein Blatt an eine Klasse; Kinder geben nach Einwilligung auf Knopfdruck ihre Antworten samt richtig oder noch nicht ab, ohne Zeiten, Versuche oder Noten. Der Inhalt wird im Browser für die Leitung verschlüsselt; der Server sieht, wer wann abgegeben hat. Löschen beim Zurückziehen, Verlassen, Auflösen, Zurücknehmen des Blatts und nach 90 Tagen. Datenschutztext freigegeben am 23.12.2026; in Produktion für alle aus, Probe nur über die Testliste `FREIGABEN_TEST`.',
    issues: [2247],
  },
  stadtbau: {
    label: 'Gemeinsame Baustelle in Mutschelbach',
    detail: 'Wer einen Einladungslink des Betreibers hat, baut live an der öffentlichen Stadt; alle anderen sehen zu. Nur feste Bauteile und Gelände, kein Text. Gespeichert werden der Bau, je Einladung ein vergebenes Kürzel und der Prüfwert des Links sowie 30 Tage lang, welche Einladung wann was geändert hat. Passnamen stehen nur live am Zeiger der anderen Bauenden. Datenschutztext freigegeben am 22.12.2026.',
    issues: [2116],
  },
  stadtwelt: {
    label: 'Gemeinsam bauen und graben in der ganzen Stadt',
    detail: 'Eine Klasse oder die öffentliche Stadt baut an einem gemeinsamen Stand. Der Server hält 30 Tage fest, wer wann welche Stelle geändert hat, damit die Leitung es zurücknehmen kann. Datenschutztext in `docs/datenschutz-stadtwelt.md`: Text und Schalter für Klassen und die öffentliche Stadt am 30.12.2026 von Cornelius freigegeben.',
    issues: [2577],
  },
  freundeswelt: {
    label: 'Private Welt mit Freunden im Aufbauspiel',
    detail: 'Bis zu acht Personen bauen auf Einladung an einem eigenen gemeinsamen Stand. Der Server speichert den selbst gewählten Namen, einen Prüfwert des Schlüssels, Beutel und Bauten und hält 30 Tage fest, wer wann welche Stelle geändert hat, damit die Leitung der Welt es zurücknehmen kann. Text in `docs/datenschutz-freundeswelt.md`, freigegeben am 30.12.2026.',
    issues: [2577],
  },
  'stadt-anlieferung': {
    label: 'Baustellen und Träger in gemeinsamen Städten und privaten Welten',
    detail: 'In Städten und Welten, die danach neu beginnen, ist ein Haus zuerst eine Baustelle, und Träger bringen das Material. Bestehende Stände bleiben, wie sie sind. In der öffentlichen Stadt steht bis zum Fertigwerden oder Abbrechen die Kennung der Person an der Baustelle, in Klassen und unter Freunden nicht. Datenschutztext (`docs/datenschutz-stadtwelt.md`, `docs/datenschutz-freundeswelt.md`) freigegeben am 1.1.2027.',
    issues: [2577],
  },
  'stadt-gleisplan': {
    label: 'Gleise in gemeinsamen Städten und privaten Welten erst planen, dann bauen',
    detail: 'Eine geplante Strecke steht im Stand der Klassenstadt, der öffentlichen Stadt oder der privaten Welt, bis sie gebaut oder verworfen ist; Preis und Fahrzeit rechnet der Server. In der öffentlichen Stadt steht so lange die Kennung der Person an der Planung. Planen, Bauen und Verwerfen stehen 30 Tage im Protokoll. Nicht über die Testliste einzuschalten. Datenschutztext (`docs/datenschutz-stadtwelt.md`, `docs/datenschutz-freundeswelt.md`) freigegeben am 1.1.2027.',
    issues: [2577],
  },
  abbauberge: {
    label: 'Gemeinsame Abbauberge im Aufbauspiel',
    detail: 'Alle in der Stadt graben an denselben vier Bergen. Der Server speichert den Boden und je zufälligem Schlüssel eines Geräts, wie viel von welchem Stoff insgesamt gegraben wurde, und den Zeitpunkt des letzten Stichs, ohne Namen und ohne Verlauf. Löschen auf Knopfdruck und 90 Tage nach dem letzten Stich. Datenschutztext (`docs/datenschutz-aufbau-gruppen.md`) freigegeben am 28.12.2026.',
    issues: [2577],
  },
  'push-hinweise': {
    label: 'Hinweise aufs Gerät (Turnier, Fernpartie, Brett)',
    detail: 'Die übrigen Web-Push-Hinweise (#242) zu Turnieren, Fernpartien und dem Schwarzen Brett. Von den Push-Schlüsseln getrennt, damit sich die Mitteilung bei Freundes-Einladungen allein erproben lässt. Datenschutzabschnitt freigegeben am 12.11.2026.',
    issues: [242],
  },
  'freunde-mitteilung': {
    label: 'Mitteilung bei Einladung von Freunden',
    detail: 'Wer es am eigenen Gerät einschaltet, bekommt eine Mitteilung mit festem Text, wenn jemand aus den Freunden an einen Tisch einlädt, auch bei geschlossener App. Gespeichert wird je Freundschaft nur das Push-Abo unter einer nur den beiden bekannten Kennung, 30 Tage nach dem letzten Öffnen der App gelöscht. Datenschutztext (`docs/datenschutz-freundes-mitteilung.md`) freigegeben am 24.12.2026, für alle eingeschaltet am 25.12.2026.',
    issues: [2383],
  },
} as const satisfies Record<string, { label: string; detail: string; issues: readonly number[] }>;

export type Feature = keyof typeof FEATURES;
export const FEATURE_NAMES = Object.keys(FEATURES) as Feature[];
export const isFeature = (value: unknown): value is Feature => typeof value === 'string' && Object.prototype.hasOwnProperty.call(FEATURES, value);

/** Eingeschaltete Freigaben. Leer (Standard) heißt: alle freigabepflichtigen Funktionen sind aus. */
export type Features = ReadonlySet<Feature>;
export const NO_FEATURES: Features = new Set<Feature>();
export const ALL_FEATURES: Features = new Set<Feature>(FEATURE_NAMES);

/**
 * Liest `FREIGABEN`: Namen durch Komma, Semikolon oder Leerzeichen getrennt, `alle` schaltet alles ein. Fehlt die Variable, ist sie
 * leer oder steht etwas Unbekanntes darin, bleibt das jeweils aus (lieber zu wenig als zu viel).
 */
export function featuresFromEnv(value: string | undefined): Features {
  const names = (value ?? '').split(/[\s,;]+/).map((n) => n.trim().toLowerCase()).filter((n) => n.length > 0);
  if (names.includes('alle')) return ALL_FEATURES;
  return new Set(names.filter(isFeature));
}

/** Antwort von `GET /freigaben` in einer festen Reihenfolge; der Browser liest sie mit `parseFeatures`. */
export const featuresMessage = (features: Features): { on: Feature[] } => ({ on: FEATURE_NAMES.filter((f) => features.has(f)) });

export function parseFeatures(data: unknown): Features {
  const on = data && typeof data === 'object' && Array.isArray((data as { on?: unknown }).on) ? (data as { on: unknown[] }).on : [];
  return new Set(on.filter(isFeature));
}

/** Meldung, wenn eine ausgeschaltete Funktion trotzdem angefragt wird (Server antwortet 403 mit `{ error, feature }`). */
export const FEATURE_OFF_MESSAGE = 'Diese Funktion ist auf Brett & Blatt noch nicht freigeschaltet (Datenschutz-Freigabe für Schulen steht aus).';

/**
 * Welche Aktion einer Klasse ein ausgeschalteter Schalter sperrt (#1359); `null` heißt erlaubt. Widerrufen und Löschen bleiben
 * immer möglich (leerer Lernstand, leere Meldung, Ausschalten), damit niemand auf Daten sitzen bleibt.
 */
export function classFeatureBlocked(body: Record<string, unknown>, state: { school?: unknown }, on: (feature: Feature) => boolean): Feature | null {
  const need = (feature: Feature): Feature | null => (on(feature) ? null : feature);
  switch (body.action) {
    case 'progress':
      return body.blob === '' ? null : need('auswertung');
    case 'due':
      return Array.isArray(body.cards) && body.cards.length > 0 ? need('auswertung') : null;
    case 'getProgress':
    case 'dueCards':
      return need('auswertung');
    case 'configure':
      if (body.learning === true || body.dueCards === true) return need('auswertung');
      if (typeof body.aiPerWeek === 'number' && body.aiPerWeek > 0) return need('ki-schueler');
      return null;
    case 'rankReport':
    case 'rankBoard':
      return need('tafelrunde-rangliste');
    case 'runStart':
    case 'runSubmit':
    case 'runBoard':
      return need('speedrun-liste');
    // Klassenwelten (#1850): Ansehen, Laden und Sichern nur mit `welten-speichern`; Löschen geht immer.
    case 'worldList':
    case 'worldLoad':
    case 'worldSave':
      return need('welten-speichern');
    // Passtiere der Klasse (#1771): Melden nur mit Schalter; ohne ihn wird nichts gespeichert.
    case 'seen':
      return need('stillarbeit-klassentiere');
    // Arbeitsblatt-Abgabe (#2247, Weg C): Zurückziehen und Zurücknehmen (`sheetWithdraw`, `sheetRemove`) löschen nur und gehen immer.
    case 'sheetAdd':
    case 'sheetSubmit':
    case 'sheetAnswers':
      return need('blatt-abgabe');
    case 'passes':
    case 'setPasses':
      return need('mitleitung');
    case 'lead':
      // Ohne Schule bleibt eine zweite Leitung wie bisher möglich; in einer Schulklasse ist es die Mitleitung aus #743.
      return body.lead === true && state.school ? need('mitleitung') : null;
    default:
      return null;
  }
}

/*
 * Testliste (#1359, Familien-Klasse): `FREIGABEN_TEST` nennt Klassen- und Schulcodes (Emojis, durch Komma getrennt), für die alle
 * Schalter an sind, auch wenn `FREIGABEN` leer ist. Als Wrangler-Secret, weil ein Klassencode zugleich der Zugang zur Klasse ist
 * und nicht ins öffentliche Repo gehört. Für eine Klasse zählt nur ihr eigener Code, für eine Schule der Code der Schule.
 *
 * Schalter in `OWN_TEST_LIST` gehören nicht dazu: Sie brauchen ein eigenes Secret (je Funktion ein Eintrag), damit eine für etwas
 * anderes eingetragene Klasse sie nicht mitbekommt. In der Menge der Testcodes stehen sie als `<Schalter>|<Code>`.
 */

/** Schalter mit eigener Testliste und der Name ihres Secrets. */
export const OWN_TEST_LIST = { 'freunde-mitteilung': 'FREIGABEN_TEST_MITTEILUNG' } as const satisfies Partial<Record<Feature, string>>;
export type OwnTestFeature = keyof typeof OWN_TEST_LIST;
const hasOwnList = (feature: string): feature is OwnTestFeature => Object.hasOwn(OWN_TEST_LIST, feature);
/** Schalter für den Stand einer ganzen Stadt: Sie gelten nur global, auf keiner Testliste. */
const GLOBAL_ONLY: ReadonlySet<Feature> = new Set<Feature>(['stadt-gleisplan']);
const testKey = (feature: Feature, code: string): string => (hasOwnList(feature) ? `${feature}|${normalizeFeatureCode(code)}` : normalizeFeatureCode(code));

/** Codes aus dem eigenen Secret eines Schalters, als Einträge für dieselbe Menge wie `testCodesFromEnv`. */
export function ownTestCodesFromEnv(feature: OwnTestFeature, value: string | undefined): string[] {
  return [...testCodesFromEnv(value)].map((code) => `${feature}|${code}`);
}

/** Leerzeichen, Bindestriche und unsichtbare Emoji-Zeichen zählen nicht (wie bei `AI_ALLOWED_ORGS`). */
export const normalizeFeatureCode = (code: string): string => code.normalize('NFC').toUpperCase().replace(/[\s\-︎️‍]/g, '');

export function testCodesFromEnv(value: string | undefined): ReadonlySet<string> {
  return new Set((value ?? '').split(/[,;]+/).map(normalizeFeatureCode).filter((c) => c.length > 0));
}

/** Ist der Schalter an, global oder für einen der Codes (Klasse, Schule) über die Testliste? */
export function featureOnFor(features: Features, testCodes: ReadonlySet<string>, feature: Feature, codes: readonly (string | null | undefined)[] = []): boolean {
  if (features.has(feature)) return true;
  if (GLOBAL_ONLY.has(feature)) return false;
  return codes.some((code) => typeof code === 'string' && code.length > 0 && testCodes.has(testKey(feature, code)));
}

/**
 * Wie `featureOnFor`, aber über die Testliste nur, wenn *jeder* genannte Code darauf steht (Audit SRV-A-6): Wo eine Klasse und
 * eine Schule zusammenkommen, darf ein bekannter Testcode nicht die Funktion für eine fremde Schule oder Klasse freischalten.
 * Ohne Codes gilt nur der globale Schalter.
 */
export function featureOnForAll(features: Features, testCodes: ReadonlySet<string>, feature: Feature, codes: readonly (string | null | undefined)[]): boolean {
  if (features.has(feature)) return true;
  if (GLOBAL_ONLY.has(feature)) return false;
  return codes.length > 0 && codes.every((code) => typeof code === 'string' && code.length > 0 && testCodes.has(testKey(feature, code)));
}

/** Antwort von `POST /freigaben`: globale Schalter und die der gefragten Codes, die auf der Testliste stehen. */
export const FEATURE_QUERY_MAX_CODES = 30;
export function featuresAnswer(features: Features, testCodes: ReadonlySet<string>, asked: unknown): { on: Feature[]; test: string[]; own?: Partial<Record<OwnTestFeature, string[]>> } {
  const codes = Array.isArray(asked) ? asked.filter((c): c is string => typeof c === 'string' && c.length > 0 && c.length <= 64).slice(0, FEATURE_QUERY_MAX_CODES) : [];
  const own: Partial<Record<OwnTestFeature, string[]>> = {};
  for (const feature of Object.keys(OWN_TEST_LIST) as OwnTestFeature[]) {
    const listed = codes.filter((c) => testCodes.has(testKey(feature, c)));
    if (listed.length > 0) own[feature] = listed;
  }
  return { ...featuresMessage(features), test: codes.filter((c) => testCodes.has(normalizeFeatureCode(c))), ...(Object.keys(own).length > 0 ? { own } : {}) };
}

export function parseFeatureTestCodes(data: unknown): ReadonlySet<string> {
  const answer = (data && typeof data === 'object' ? data : {}) as { test?: unknown; own?: unknown };
  const strings = (list: unknown): string[] => (Array.isArray(list) ? list.filter((c): c is string => typeof c === 'string') : []);
  const own = Object.entries(answer.own && typeof answer.own === 'object' ? answer.own : {});
  return new Set([...strings(answer.test).map(normalizeFeatureCode), ...own.flatMap(([feature, list]) => (hasOwnList(feature) ? strings(list).map((c) => testKey(feature, c)) : []))]);
}

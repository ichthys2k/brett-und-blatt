# Hausaufträge bringen Backzeit – Gutscheine aus Home Assistant

Stand: 13.12.2026, **Datenschutztext freigegeben, ausgeliefert 13.12.2026** (PR #1572; Secret `BACKZEIT_KEY` gesetzt, Schlüssel in Home Assistant unter `/config/brezelbach/backzeit.schluessel`). Entscheidung des Eigentümers: Sterne aus der Familien-Aufgaben-App (TaskMate in Home Assistant) kommen per Einlöse-Link bzw. QR-Code in Brett & Blatt an – zunächst **nur als Backzeit für Brezelbach** (`packages/brezelbach/src/reward.ts`), innerhalb der Tagesration. Der Pass-Schlüssel wird dafür nie verwendet oder weitergegeben.

## 1. Verfahren in Kürze

1. Home Assistant erzeugt für eine Belohnung einen **Gutschein-Code** `b1.<Minuten>.<Kennung>.<Unterschrift>`: Minuten 1–60, Kennung 64 Bit Zufall, Unterschrift = die ersten 128 Bit von HMAC-SHA256 über `brett-und-blatt:backzeit:b1.<Minuten>.<Kennung>` mit einem 32-Byte-Schlüssel, den **nur Home Assistant und der Spieleserver** kennen. Der Code steckt in einem Link `https://spiele.lipponer.de/#/einloesen/<Code>` (Link in einer Benachrichtigung oder als QR-Code).
2. Das Kind öffnet den Link, sieht „🥨 30 Min. Backzeit – in das Dorf von 🦊 Name“ und tippt **„Einlösen“**. Die App legt den Gutschein mit einem zufälligen Quittungs-Wert in die Liste „aufgehobene Gutscheine“ des Passes und schickt Code und Quittungs-Wert an `POST /einloesen`.
3. Der Spieleserver prüft die Unterschrift (Secret `BACKZEIT_KEY`) und lässt das Durable Object `RedeemLedger` die Kennung **genau einmal** vergeben. Erst nach seiner Zusage bucht Brezelbach die Minuten als Backzeit (`applyChoreReward`).

Der Teil hinter `#` geht nie an GitHub Pages; der Code erscheint nur beim Spieleserver.

## 2. Wo geprüft wird – und warum dort

| Ort | Geht? | Begründung |
|---|---|---|
| **Spieleserver (Cloudflare-Worker + Durable Object)** | **ja, gewählt** | Nur hier kann ein Geheimnis liegen (Wrangler-Secret) und nur ein Durable Object kann „genau einmal“ zuverlässig entscheiden (stark konsistent, ein Objekt `backzeit`). KV wäre nur „irgendwann konsistent“. |
| Browser mit geheimem Schlüssel | nein | Alles im Client ist öffentlich (AGPL-Quellcode, Bundle). |
| Browser mit öffentlichem Schlüssel (Signatur, z. B. Ed25519) | nur halb | Fälschungssicher ohne Geheimnis im Client, aber „nur einmal“ ließe sich nur je Pass und Gerät merken – derselbe Code ginge in jedem Pass und nach Löschen des Speichers wieder. Außerdem kann Home-Assistant-Jinja keine Signaturen (siehe 3). |

Der Pass bleibt ohne Konto: Der Server erfährt weder Pass noch Name noch Gerät, nur Code und Quittungs-Wert.

## 3. Was Home Assistant (Docker, ohne Add-ons) kann

- **Jinja-Vorlagen** kennen `md5`, `sha1`, `sha256`, `sha512` (Eingabe: Text, UTF-8; Ausgabe: Hex-Text), `base64_encode`, `pack`/`unpack`, `bitwise_xor`, `ord`, `random`, `now`. **Ein HMAC-Filter fehlt.** Echtes HMAC lässt sich daraus nicht bauen: Der äußere Hash bräuchte die *Bytes* des inneren Hashes, `sha256` liefert aber Hex-Text und kodiert seine Eingabe als UTF-8 (Bytes ab 0x80 würden verändert). Ein eigener „Doppelhash“ über Hex-Text wäre möglich, ist aber eine selbst erfundene Konstruktion, und der Schlüssel stünde als Variable in den Traces des Skripts.
- **Gewählte Alternative: Kern-Integration `shell_command` mit Python 3.** Im Home-Assistant-Container ist Python immer vorhanden (Home Assistant *ist* ein Python-Programm), `shell_command` gehört zum Kern (kein Add-on, kein HACS) und gibt seit 2023.7 `stdout` als Antwort zurück (`response_variable`). Das Referenzskript [`scripts/hausauftraege/einloese_code.py`](../../scripts/hausauftraege/einloese_code.py) nutzt nur die Standardbibliothek (`hmac`, `hashlib`, `secrets`), liest den Schlüssel **aus einer Datei** (taucht so weder in Traces noch in der Prozessliste auf) und gibt den fertigen Link aus. Mit Vorlage in `shell_command` startet Home Assistant den Befehl ohne Shell; die Minuten werden mit `| int` erzwungen.

Getestet: `packages/online/test/redeem.test.ts` ruft das Python-Skript mit einem Testschlüssel auf und prüft, dass der TypeScript-Prüfer seine Codes annimmt (und mit anderem Schlüssel ablehnt); dazu eine unabhängig mit Python berechnete feste Antwort.

## 4. Regeln für Kinder und Verhalten

- **Keine Verfallsfrist:** Codes haben kein Datum; der Server vergisst eingelöste Kennungen nie (etwa 100 Bytes je Aufgabe).
- **Keine Serien, keine Rangliste, kein Zufall:** Ein Gutschein bringt genau seine Minuten (ohne Faktoren, ohne Wiederholungs-Abzug) und zählt **nicht als gespieltes Spiel** (kein Ausrufer-Auftrag, kein Zunfttag, keine Erfolge, kein Klassenziel) – nur Backzeit samt Wissen für den Entdeckungsbaum, wie sie auch eine Partie bringt.
- **Tagesration:** Gutscheine teilen sich die 3 Stunden je Tag mit den Partien. Passt ein Gutschein heute **nicht vollständig** hinein, fragt die App den Server gar nicht erst: Der Gutschein bleibt aufgehoben und wird an einem Tag mit Platz eingelöst („Die Öfen sind für heute voll … er verfällt nicht“). Höchstens 60 Minuten je Code, damit er immer in einen Tag passt.
- **Offline:** Ohne Netz bleibt der Gutschein in der Liste (Pass-Schlüssel `brett-und-blatt:gutscheine` in `SCOPED_KEYS`, nur auf diesem Gerät) und wird beim Start der App, beim Passwechsel und beim Ereignis `online` von selbst eingelöst. Gebucht wird **nie ohne Zusage** des Servers.
- **Abbruch mitten im Einlösen:** Der Quittungs-Wert macht das Einlösen wiederholbar – dasselbe Gerät bekommt die Zusage erneut (`again`) und bucht, sofern noch nicht gebucht; jedes andere Gerät hört „schon eingelöst“.
- **Gast-Pass** und von der Klassenleitung abgeschaltetes Brezelbach: kein Einlösen, der Gutschein bleibt aufgehoben.

## 5. Grenzen der Fälschungssicherheit

1. **Wer den Schlüssel hat, kann Gutscheine machen:** Home-Assistant-Admins, wer die Schlüsseldatei oder ein HA-Backup liest, Cloudflare-Konto. Kinder dürfen keine HA-Admins sein.
2. **Ein Code ist ein Inhaber-Gutschein:** Er ist an keinen Pass gebunden (Absicht: Home Assistant kennt keinen Pass, der Pass-Schlüssel bleibt draußen). Wer den Link zuerst einlöst, bekommt die Backzeit – etwa ein Geschwisterkind mit einem Foto des QR-Codes. Abhilfe organisatorisch: Link nur an das Gerät des Kindes schicken.
3. **Der Dorfstand selbst ist nicht geschützt:** Brezelbach rechnet im Browser; wer den Speicher bearbeitet, kann sich ohne Gutschein Brezeln geben. Das Verfahren schützt nur den Weg „Aufgabe → Backzeit“ (es gibt bewusst keine Bestenliste).
4. **Gekürzte Unterschrift (128 Bit)** – Raten ist aussichtslos; zusätzlich bremst der vorhandene `AttemptLimiter` Fehlversuche je Absender.
5. **Verlust des Durable Objects** (z. B. gelöschte Klasse `RedeemLedger`) würde schon eingelöste Codes wieder gültig machen.
6. **Schlüsselwechsel** macht alle noch nicht eingelösten Codes ungültig (auch aufgehobene). Nur wechseln, wenn der Schlüssel verraten wurde. Ein Übergangsschlüssel (`BACKZEIT_KEY_ALT`) wäre eine kleine Erweiterung.
7. **Nur ein Aussteller:** Es gibt einen Schlüssel für die ganze Plattform, also nur eine Familie. Für mehrere Familien bräuchte es je Familie einen Schlüssel mit Kennung im Code (Fassung `b2`).

## 6. Was der Eigentümer zum Ausliefern tun muss

1. **Schlüssel erzeugen** (im Home-Assistant-Container, nicht im Repo, nicht im Chat):
   ```sh
   docker exec -it homeassistant sh -c 'mkdir -p /config/brezelbach && python3 -c "import secrets; print(secrets.token_hex(32))" > /config/brezelbach/backzeit.schluessel && chmod 600 /config/brezelbach/backzeit.schluessel'
   ```
   Sicherungskopie in KeePassXC („Brett & Blatt – BACKZEIT_KEY“). Achtung: HA-Backups enthalten die Datei.
2. **Referenzskript** nach `/config/brezelbach/einloese_code.py` kopieren (aus `scripts/hausauftraege/`).
3. **Secret beim Spieleserver setzen:** `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put BACKZEIT_KEY` und dieselben 64 Hex-Zeichen einfügen (lokal zum Ausprobieren in `apps/server/.dev.vars`, nie ins Repo). Ohne Secret antwortet `/einloesen` mit 404 `aus`; die App hebt Gutscheine dann auf.
4. **Migration:** Der Deploy legt mit `wrangler.jsonc` die neue Durable-Object-Klasse an (**Migration v17**, `RedeemLedger`, Bindung `REDEEMS`, EU-Jurisdiktion). Sonst ist nichts zu tun; die Migration ist nicht rückgängig zu machen, ohne die eingelösten Kennungen zu verlieren.
5. **Home Assistant einrichten** (YAML, z. B. in einem Paket `packages/brezelbach.yaml`):
   ```yaml
   shell_command:
     brezelbach_gutschein: "python3 /config/brezelbach/einloese_code.py {{ minuten | int }}"

   script:
     brezelbach_gutschein:
       alias: Backzeit-Gutschein schicken
       fields:
         minuten: { description: "Backzeit in Minuten (1–60)", example: 15 }
         benachrichtigung: { description: "notify-Dienst des Kindes", example: notify.mobile_app_pixel_kind }
       sequence:
         - action: shell_command.brezelbach_gutschein
           data: { minuten: "{{ minuten }}" }
           response_variable: antwort
         - condition: template
           value_template: "{{ antwort.returncode == 0 }}"
         - action: "{{ benachrichtigung }}"
           data:
             title: "🥨 Backzeit-Gutschein"
             message: "{{ minuten }} Min. Backzeit für Brezelbach – antippen zum Einlösen."
             data:
               url: "{{ antwort.stdout | trim }}"          # iOS
               clickAction: "{{ antwort.stdout | trim }}"  # Android
   ```
   Auslöser: eine Automation, wenn in TaskMate die Belohnung „Brezelbach-Backzeit“ eingelöst bzw. bestätigt wird (genaues Ereignis je nach TaskMate-Version im Ereignis-Monitor nachsehen), ruft `script.brezelbach_gutschein` mit den Minuten auf. Für einen QR-Code kein Online-QR-Dienst (er sähe den Code); besser den Link direkt aufs Gerät schicken. Der Trace zeigt `stdout` (den Code) – nur Admins sehen Traces.
6. **Datenschutztext:** in `apps/web/src/components/LegalTexts.tsx` (Abschnitt „Online-Partien über Cloudflare“, nach „Brezelbach in der Klasse“) ergänzt und von Cornelius freigegeben am 13.12.2026 mit diesem Wortlaut:

   > **Backzeit-Gutscheine:** Wer einen Gutschein für Brezelbach einlöst (Link `#/einloesen/…`), schickt den Gutschein-Code und einen zufälligen Quittungs-Wert an den Spieleserver. Der Server prüft, ob der Gutschein echt ist, und speichert dauerhaft nur die Kennung des Gutscheins, den Zeitpunkt und einen Hashwert des Quittungs-Werts, damit jeder Gutschein nur einmal gilt. Name, Pass, Gerät oder Brezelbach-Stand erfährt der Server dabei nicht. Wie bei jeder Anfrage verarbeitet Cloudflare dabei technisch die IP-Adresse; die Bremse gegen Fehlversuche merkt sich einen daraus abgeleiteten Absender für kurze Zeit. Noch nicht eingelöste Gutscheine bleiben nur in deinem Browser.
7. Danach im Browser prüfen (lokal: Server mit `.dev.vars`, Code mit dem Skript und `--basis http://localhost:5173/`), dann „deploy“.

## 7. Preisvorschlag (Sterne je Backzeit)

Eine gewonnene Partie bringt etwa 5–20 Minuten Backzeit (meist 10–15). Eine erledigte Aufgabe sollte sich wie „eine gute Partie“ anfühlen, aber das Spielen nicht ersetzen:

| TaskMate-Belohnung | Preis | Backzeit |
|---|---|---|
| Kleiner Backzeit-Gutschein | 2 ⭐ | 10 Min. |
| Backzeit-Gutschein | 5 ⭐ | 30 Min. |
| Großer Backzeit-Gutschein | 9 ⭐ | 60 Min. (Höchstwert je Code) |

Also etwa **1 Stern ≈ 5–7 Minuten**, mit leichtem Mengenrabatt. Die Tagesration (3 Stunden, geteilt mit den Partien) begrenzt alles Weitere; was nicht passt, wartet.

## 8. Dateien

- Format, Prüfung, Einmal-Entscheidung: `packages/online/src/redeem.ts`, Test `packages/online/test/redeem.test.ts` (inkl. Python-Referenz)
- Server: `apps/server/src/redeem.ts` (`handleRedeem`), in `apps/server/src/index.ts` Route `POST /einloesen` und Durable Object `RedeemLedger`, `apps/server/wrangler.jsonc` (Bindung `REDEEMS`, Migration v17), Test `apps/server/test/redeem.test.ts`
- Brezelbach: `choreRewardFor`, `applyChoreReward`, `choreFitsToday`, `rewardRoomSeconds` in `packages/brezelbach/src/reward.ts`, `bookChore` in `state.ts`, Test `packages/brezelbach/test/chore.test.ts`
- Web: `apps/web/src/lib/voucherCore.ts` (rein), `apps/web/src/lib/vouchers.ts` (Speicher, Hintergrund-Einlösen, `usePendingVoucherWatch` in `App.tsx`), Seite `apps/web/src/console/brezelbach/ConsoleRedeem.tsx`, Route `redeem` (`#/einloesen[/<Code>]`, Reiter Start), Test `apps/web/test/vouchers.test.ts`
- Referenz für Home Assistant: `scripts/hausauftraege/einloese_code.py` (auch `--briefkasten`, `--neue-briefkasten-kennung`, `--lesen`, `--lob`)
- Briefkasten: `packages/online/src/mailbox.ts` (Test `packages/online/test/mailbox.test.ts`), `apps/server/src/mailbox.ts` (`handleMailbox`, Test `apps/server/test/mailbox.test.ts`), Methoden `bind`/`deposit`/`collect`/`release`/`alarm` an `RedeemLedger` in `apps/server/src/index.ts`; App `apps/web/src/lib/mailbox.ts`, `lib/mailboxCore.ts`, Seite `console/brezelbach/ConsoleConnect.tsx` (Route `connect`, `#/verbinden/<Kennung>`), Abschnitt „Briefkasten von zu Hause“ in `ConsoleRedeem.tsx`, Test `apps/web/test/mailbox.test.ts`
- Belohnungen in Brezelbach: `apps/web/src/lib/missionRewards.ts`, `console/brezelbach/MissionRewards.tsx` (Karte oben im Dorf, Liste unten), Meldung in `console/Notices.tsx`

## 9. Briefkasten: Backzeit ohne Scannen (Stand 13.12.2026, **Datenschutztext freigegeben, ausgeliefert 13.12.2026**, PR #1573)

Entscheidung des Eigentümers (13.12.2026, Karte „Briefkasten: Backzeit direkt“): Jeder Kinder-Pass wird **einmal** per QR-Code mit Home Assistant verbunden; danach landet freigegebene Backzeit von selbst im Pass, ohne Scannen je Gutschein. Zusatzwunsch: Die Belohnung soll in Brezelbach **deutlich** zu sehen sein.

### 9.1 Ablauf

1. **Kennung erzeugen (Home Assistant, je Kind einmal):** `python3 einloese_code.py --neue-briefkasten-kennung` gibt eine Kennung (32 Hex-Zeichen = 128 Bit Zufall) und den Verbinde-Link `https://spiele.lipponer.de/#/verbinden/<Kennung>` aus. Home Assistant legt die Kennung in `input_text.backzeit_kN_briefkasten` und zeigt den Link als QR-Code **nur im Elternbereich**.
2. **Verbinden (App):** Das Kind scannt den QR-Code (Kamera oder „Code eingeben oder scannen“ auf `#/einloesen`) und tippt „Verbinden“. Die App erzeugt einen **Geräte-Schlüssel** (32 Hex-Zeichen Zufall), schickt ihn an `POST /briefkasten/<Kennung>/binden`; der Server speichert nur seinen Hash. **Das erste Verbinden gewinnt.** Scannt später ein Geschwisterkind denselben QR-Code, hört es „Dieser Briefkasten gehört schon jemandem“. Neu verbinden (anderes Gerät, Handy verloren) = in Home Assistant eine neue Kennung erzeugen.
3. **Einwerfen (Home Assistant):** Für eine Belohnung ruft Home Assistant `einloese_code.py <Minuten> --briefkasten <Kennung>` auf. Exit-Code 0 = eingeworfen (Listeneintrag als zugestellt abhaken), 2 = Einwerfen ging nicht (Link steht trotzdem in `stdout`, also wie bisher QR-Code in der Schatztruhe), 1 = sonstiger Fehler. Der Server nimmt **nur echt unterschriebene, noch nicht eingelöste** Gutscheine an (niemand kann Müll einwerfen) und höchstens 50 offene je Briefkasten. Einwerfen geht ohne `Origin` (Home Assistant ist kein Browser) – die Unterschrift ist der Schutz.
4. **Abholen (App):** beim Start, beim Passwechsel, wenn das Netz zurück ist, beim Zurückkehren in die App und alle 5 Minuten bei sichtbarer App: `POST …/abholen` mit dem Geräte-Schlüssel → offene Codes. Sie kommen in die Liste der aufgehobenen Gutscheine (mit Merkmal `box`) und werden **über den vorhandenen Weg** eingelöst (`POST /einloesen`, Tagesration, offline, Quittung). Eingelöste Codes verschwinden beim nächsten Zugriff aus dem Briefkasten.
5. **Lösen (App):** „Verbindung lösen“ auf `#/einloesen` holt erst noch einmal ab (damit nichts verloren geht) und löscht dann den Briefkasten (`POST …/loesen`). Ohne Zugriff verschwindet ein Briefkasten nach **13 Monaten** (täglicher Wecker im Durable Object).

Die Verbindung gilt **je Pass** (Pass-Schlüssel `brett-und-blatt:briefkasten` in `SCOPED_KEYS`, nur auf diesem Gerät); der Gast-Pass und ein von der Klasse abgeschaltetes Brezelbach können nicht verbinden und holen nichts ab.

### 9.2 Abweichungen vom Entwurf (und warum)

- **Kein neues Durable Object, keine neue Migration:** Die Briefkästen liegen als `box:<Kennung>` im vorhandenen `RedeemLedger`. So prüft dasselbe Objekt „noch nicht eingelöst“ ohne Wettlauf zwischen Einwerfen und Einlösen, und der Deploy braucht keine Migration v18. Für eine Familie (und auch für viele) reicht ein Objekt; wird es je zu groß, ließe sich nach Kennung aufteilen.
- **Einwerfen auch vor dem Verbinden:** Home Assistant darf schon einwerfen, bevor das Kind verbunden hat; die Gutscheine warten im Briefkasten. Die Antwort sagt mit `bound`, ob schon ein Gerät verbunden ist.
- **Abholen löscht nicht sofort:** Codes bleiben im Briefkasten, bis sie eingelöst sind. Stürzt die App zwischen Abholen und Einlösen ab, geht nichts verloren.
- **Lösen löscht den Briefkasten beim Server** (statt ihn nur zu entbinden) – danach braucht es ohnehin eine neue Kennung.

### 9.3 Belohnung deutlich zeigen (Wunsch von Cornelius)

- Was im Hintergrund gebucht wird (Briefkasten oder aufgehobene Gutscheine), kommt als **ungesehen** in die Liste `brett-und-blatt:belohnungen` (je Pass, höchstens 20 Einträge).
- **Brezelbach:** Oben im Dorf steht eine große, golden leuchtende Karte mit wackelnder Brezel: „Belohnung für deine Mission! 🥨 +15 Min. Backzeit – 1.234 Brezeln sind in deinem Dorf angekommen“ und dem Knopf **„Einsammeln!“**. Erst beim Tippen fliegen die Brezeln mit dem vorhandenen Belohnungs-Effekt (`RewardFx`, goldene Brezel, vorhandene Klänge `nh-wappen-stempel`, `skat-druecken`, `nh-gold-glanz`) in den Vorrat. Bei „weniger Bewegung“ leuchtet und wackelt nichts.
- Darunter: „⏳ Ein Gutschein über 30 Min. Backzeit wartet auf dich: Die Öfen sind für heute voll. Morgen kommt er in dein Dorf – nichts verfällt.“ bzw. „📨 … unterwegs, sobald Internet da ist“.
- Am Ende der Dorfseite die Liste **„Belohnungen für Missionen“** (letzte 5, mit Tag, Brezeln und „aus dem Briefkasten“).
- **Außerhalb des Dorfs** (Start, Pass, Gutschein-Seiten, nie in einer Partie): Meldung „🥨 15 Min. Backzeit sind in deinem Dorf angekommen“ mit Knopf „Zum Dorf“.
- Wer selbst auf „Einlösen“ tippt, sieht die Brezeln wie bisher sofort fliegen; der Eintrag gilt dann gleich als gesehen.
- Keine neuen Klangdateien.

### 9.4 Grenzen

1. Wer die Kennung **und** das verbundene Gerät hat, bekommt die Backzeit – das ist gewollt. Wer nur die Kennung hat (Foto des QR-Codes), kann nach dem ersten Verbinden nichts mehr tun, außer echte Gutscheine einzuwerfen (die dem Kind zugutekommen).
2. Vor dem ersten Verbinden ist der Briefkasten offen: Wer den QR-Code zuerst scannt, gewinnt. Deshalb den QR-Code nur im Elternbereich zeigen und gleich verbinden.
3. Der Geräte-Schlüssel liegt im Browser-Speicher des Passes. Wer den Speicher löscht, muss neu verbinden (neue Kennung).
4. Codes im Briefkasten sind bis zum Einlösen Inhaber-Gutscheine; der Server zeigt sie nur dem verbundenen Gerät.

### 9.5 Datenschutztext – **freigegeben 13.12.2026**

In `apps/web/src/components/LegalTexts.tsx` nach „Backzeit-Gutscheine“ eingebaut und von Cornelius am 13.12.2026 (mit „deploy“) freigegeben, mit diesem Wortlaut:

> **Backzeit-Briefkasten:** Verbindest du deinen Pass per QR-Code mit dem Briefkasten von zu Hause (Link `#/verbinden/…`), erzeugt dein Browser einen zufälligen Geräte-Schlüssel. Der Spieleserver in der EU speichert je Briefkasten nur dessen Kennung (eine Zufallszahl aus der Hausautomation deiner Familie), einen Hashwert des Geräte-Schlüssels, die noch nicht abgeholten Gutschein-Codes und ungefähr den Tag des letzten Zugriffs. Solange die App offen ist, fragt sie den Briefkasten alle paar Minuten ab. Name, Pass, Gerät oder Brezelbach-Stand erfährt der Server dabei nicht. Eingelöste Gutscheine verschwinden aus dem Briefkasten; mit „Verbindung lösen“ löschst du ihn, und nach 13 Monaten ohne Zugriff löscht der Server ihn von selbst. Wie bei jeder Anfrage verarbeitet Cloudflare technisch die IP-Adresse. Die Verbindung selbst bleibt nur in deinem Browser.

### 9.6 Beim Ausliefern

1. Datenschutztext freigeben, dann „deploy“. **Keine Migration, kein neues Secret** (`BACKZEIT_KEY` gilt weiter).
2. Neues Referenzskript nach `/config/brezelbach/einloese_code.py` kopieren.
3. Home Assistant: Paket aus dem Repo `startseite` (`docs/ha-backzeit.yaml`, Anleitung `docs/backzeit-einrichten.md`) übernehmen, je Kind eine Kennung erzeugen, QR-Code im Elternbereich zeigen, Kind verbinden lassen.

### 9.7 Verbinden über die Rettungskarte (Stand 13.12.2026, **Datenschutztext freigegeben, ausgeliefert 13.12.2026**, PR #1574)

Wunsch von Cornelius (13.12.2026): „Ich will, dass man auch verknüpfen kann, indem man den QR-Code von der Rettungskarte einscannt.“ Ziel: Die Eltern halten im Familienrat die Rettungskarte eines Kindes vor die Kamera; danach holen **alle** Geräte dieses Passes die Backzeit ab (auch ein gemeinsames Gerät mehrerer Kinder oder ein Kind ohne eigenes Gerät, sobald es irgendwo seinen Pass öffnet), ohne dass das Kind etwas scannt. Der Weg mit dem Verbinde-QR (9.1) bleibt.

**Entscheidung:** Auf der Karte hatte Cornelius „Rettungscode in HA speichern“ gewählt (statt den Pass am Bildschirm kurz zu öffnen). Umgesetzt ist eine Variante mit derselben Bequemlichkeit, bei der Home Assistant den Rettungscode **nicht** speichert: Kennung und Schlüssel werden aus dem Rettungscode **abgeleitet**. Das geht sauber, weil jedes Gerät eines Passes den Rettungscode ohnehin kennt (er reist mit `brett-und-blatt:farbensortierer:sicherung` beim Übertragen, Rettungskarte, Klassenkarte und Konto mit) und weil die Rettungskarte genau diesen Code als QR-Code trägt (`#/rettung/<Code>`). Den Pass muss dabei niemand öffnen, und der Familienrat spricht nicht mit dem Spieleserver.

- **Ableitung** (`packages/online/src/mailbox.ts`): Geräte-Schlüssel = HKDF-SHA-256(Rettungscode in Großbuchstaben ohne Bindestriche, Salt `brett-und-blatt/briefkasten/v1`, Info `geraete-schluessel`, 16 Byte) als 32 Hex-Zeichen; Kennung = die ersten **40** Hex-Zeichen von SHA-256(`briefkasten-kennung:<Schlüssel>`). Prüfwert: `ABCD2345EFGH6789` → Schlüssel `7547a7b87c88e067fe0d0ce7a81dd076`, Kennung `431f9e3c41b543bdbaaffbdbe5475bdd4a73579b` (gleich im Repo `startseite`, `dev/test-briefkasten-karte.mjs`).
- **Server:** Kennungen mit 40 Zeichen sind „Karten-Briefkästen“. `einwerfen` wie bisher; `abholen`/`loesen` nur, wenn die Kennung zum mitgeschickten Schlüssel passt (`ownsCardMailbox`), `binden` immer abgelehnt (403 `key`, zählt als Fehlversuch). Beim ersten Abholen merkt sich der Server den Hash des Schlüssels, damit `einwerfen` „verbunden“ melden kann. Wer nur die Kennung kennt (Home Assistant, jeder HA-Benutzer), kann einwerfen, aber nichts abholen; aus der Kennung lässt sich weder Schlüssel noch Rettungscode zurückrechnen.
- **App** (`lib/mailbox.ts`, `lib/mailboxCore.ts`): Hat der aktive Pass einen Rettungscode und wurde Brezelbach schon benutzt, rechnet sie die Kennung aus und sieht bei denselben Gelegenheiten wie das Abholen höchstens **alle 30 Minuten** nach (`POST …/abholen`; gibt es den Briefkasten nicht, antwortet der Server `none` und legt nichts an). Gibt es ihn, wird er die Verbindung des Passes – auf jedem Gerät. Ein bisheriger Briefkasten mit Zufallskennung wird dabei geleert und gelöst. Stand der Suche in `brett-und-blatt:briefkasten-karte` (je Pass). Auf `#/einloesen`: „Verbunden über deine Rettungskarte“, „Jetzt nachsehen“ (sofort, auch ohne Verbindung) und „Auf diesem Gerät nicht mehr abholen“ (nur lokal; „Wieder einschalten“).
- **Familienrat** (Repo `startseite`): „📷 Rettungskarte scannen“ (Kamera mit `BarcodeDetector` bzw. jsQR, Rückfall Foto aufnehmen oder Code abtippen), rechnet die Kennung im Browser aus und speichert nur sie über `script.backzeit_briefkasten_setzen` in `input_text.backzeit_kN_briefkasten` (jetzt bis 40 Zeichen). Der Rettungscode bleibt nur im Speicher des Dialogs.

**Nebenbei behoben:** Die Liste der Missions-Belohnungen lag unter `brett-und-blatt:belohnungen` – demselben Schlüssel wie der Schalter „Belohnungen nicht anzeigen“ (`rewards.ts`), der im Block `einstellungen` mit dem Pass reist. Sie heißt jetzt `brett-und-blatt:missionsbelohnungen`; eine alte Liste wird einmal übernommen.

**Grenzen:** (1) Stellt jemand eine neue Rettungskarte aus (neuer Rettungscode, etwa „🔁“ in der Klasse), ändert sich die Kennung: die neue Karte im Familienrat noch einmal scannen. (2) Ein Pass ohne Rettungscode („nur Name und Bild“, nie online gewesen) findet den Briefkasten nicht – dann bleibt der Verbinde-QR. (3) Abgeholt wird nur für den gerade aktiven Pass eines Geräts (wie bisher). (4) Wer die Rettungskarte hat, kommt an den ganzen Pass und damit auch an die Backzeit – das war schon vorher so.

**Datenschutztext – freigegeben 13.12.2026** (mit „deploy“), in `LegalTexts.tsx` nach „Backzeit-Briefkasten“:

> **Briefkasten über die Rettungskarte:** Deine Eltern können stattdessen deine Rettungskarte in ihrer Hausautomation scannen. Deren Browser rechnet aus dem Rettungscode eine Briefkasten-Kennung aus; gespeichert wird zu Hause und beim Spieleserver nur diese Kennung, nie der Rettungscode, und aus der Kennung lässt sich der Code nicht zurückrechnen. Hast du einen Rettungscode und Brezelbach schon benutzt, rechnet dein Browser dieselbe Kennung aus und fragt höchstens alle 30 Minuten beim Spieleserver nach, ob es diesen Briefkasten gibt. Gibt es ihn nicht, speichert der Server dabei nichts. Gibt es ihn, holt jedes Gerät mit deinem Pass die Gutscheine ab, und der Server merkt sich zusätzlich einen Hashwert des daraus abgeleiteten Schlüssels. „Auf diesem Gerät nicht mehr abholen“ schaltet das nur auf diesem Gerät ab; den Briefkasten selbst schalten deine Eltern ab.

**Beim Ausliefern:** Datenschutztext freigeben, dann „deploy“ (keine Migration, kein neues Secret). Danach das Referenzskript erneut nach `/config/brezelbach/einloese_code.py` kopieren (nimmt jetzt 40 Zeichen an) und das Paket aus dem Repo `startseite` einspielen (Anleitung dort).

### 9.8 Passbild, Dorfstand, Bote und Lob (Stand 14.12.2026, ausgeliefert, **Schalter `briefkasten-pass` an, Datenschutztext freigegeben am 14.12.2026**, Refs #1575–#1578)

Entscheidungen des Eigentümers (14.12.2026, Projekt „Home Assist“): Die Passtiere sollen auf dem Familienbildschirm (Repo `startseite`) erscheinen („Baukasten für alle 76“), das Tier bringt die Backzeit, Lob und Stempel aus dem Familienrat landen im Pass, und der Dorfstand (Brezeln, Brezeln pro Minute) wird dort nur angezeigt.

**Ablauf**
1. Die verbundene App meldet bei jedem Abholen, falls fällig (`reportDue` in `apps/web/src/lib/mailboxCore.ts`), `POST /briefkasten/<Kennung>/melden` mit Schlüssel: `{ bild, dorf: { brezeln, proMinute } }`. Neues Passbild oder anderer Briefkasten sofort, geänderter Dorfstand höchstens alle 5 Minuten, unveränderter alle 30 Minuten. Zuletzt Gemeldetes in `brett-und-blatt:briefkasten-meldung` (je Pass).
2. Home Assistant liest `POST /briefkasten/<Kennung>/lesen` ohne Schlüssel und ohne `Origin`: `{ ok, open, bild?, dorf?: { brezeln, proMinute, stand } }` – nie Codes. Im Skript: `einloese_code.py --lesen --briefkasten <Kennung>` (eine Zeile JSON).
3. Lob: `einloese_code.py --lob --briefkasten <Kennung> --text-b64 <Base64> --stempel <Name>` unterschreibt mit `BACKZEIT_KEY` (HMAC-SHA256, Vorspann `brett-und-blatt:lob:`, über Kennung, Lob-Kennung, Stempel und Text, also an den Briefkasten gebunden) und wirft per `POST …/lob` ein. Stempel: `stern`, `herz`, `daumen`, `krone`, `pokal`, `regenbogen`, `rakete`, `sonne`; Text höchstens 140 Zeichen ohne Steuerzeichen; höchstens 20 offen.
4. Die App bekommt offene Lobe beim Abholen (`lob: [...]`), legt sie im Pass ab (`apps/web/src/lib/homeNotes.ts`, Schlüssel `brett-und-blatt:lob`, Pass-Block `lob`), zeigt sie als Karte „Lob von zu Hause!“ mit dem Passtier als Boten und quittiert erst danach (`POST …/quittieren`); dann löscht der Server sie. Pass-Seite: Abschnitt „💌 Lob von zu Hause“ (`console/pass/PassRewards.tsx`).
5. Bote (#1577): Gutscheine aus dem Briefkasten und Lob zeigen auf der goldenen Belohnungskarte das Passbild, das von links hereinläuft (bewegte Schleife, sonst Porträt, sonst Emoji; bei „weniger Bewegung“ ruhig) – `console/RewardFx.tsx`, `lib/rewardFx.ts` (`messenger`, Art `praise`).

**Schalter:** `melden`, `lesen` und `lob` gibt es nur mit `briefkasten-pass` in `FREIGABEN` (`packages/online/src/features.ts`, Server 404 `aus`), die App meldet nur mit eingeschaltetem Schalter. Abholen und Quittieren gehen immer.

**Gespeichert beim Server (zusätzlich zu 9.4):** letztes Passbild, letzter Dorfstand mit Uhrzeit, offene Lobe (Text, Stempel, Eingang). „Verbindung lösen“ löscht alles; nach 13 Monaten ohne Zugriff ebenso.

#### 9.8.0 Aussehen des Tierbegleiters (`figur`, Entwurf zur Freigabe)

Auf Wunsch des Eigentümers (19.12.2026, Projekt „Home Assist“) reist neben dem Passbild auch das Aussehen des Begleiters (Fell, Muster, Hut, Brille, Halsteil) zum Familienbildschirm.
- **App:** `petFigureText` (`packages/engine/src/player-figure.ts`) macht aus dem Tier der Spielfigur einen kurzen Text, z. B. `tier:fuchs;fell:3;muster:punkte;hut:krone-2;brille:rund-5;hals:fliege-1` (`fell` = Platz in `FIGURE_FUR`, `-N` = Platz in `FIGURE_COLORS`; nichts vom Kind selbst). `reportDue` meldet ihn als `figur` zusammen mit Passbild und Dorfstand (neues Aussehen frühestens nach einer Minute, ein neues Passbild sofort), unter demselben Schalter `briefkasten-pass`. Zuletzt Gemeldetes: Feld `figure` in `brett-und-blatt:briefkasten-meldung`.
- **Server:** `melden` nimmt `figur` nur nach `sanitizeFigure` an (`packages/online/src/mailbox.ts`: höchstens 160 Zeichen aus `a-z0-9;:-`, bekannte Schlüssel `tier|fell|muster|hut|brille|hals` je einmal, `tier` zuerst); sonst 400. Gespeichert als `figure`, `lesen` gibt `figur` zurück. Der Body von `melden` darf jetzt 700 statt 400 Zeichen haben.
- **Home Assistant:** `einloese_code.py --lesen` reicht `figur` durch, das Paket `backzeit_pass.yaml` legt es als Attribut `figur` an den Sensor (Repo `startseite`, `docs/ha-backzeit-pass.yaml`); der Familienbildschirm zeichnet Fell, Muster und Zubehör. Unbekannte Teile lässt er weg.
- **Datenschutz:** `LegalTexts.tsx` nennt das Aussehen jetzt ausdrücklich (Entwurf, Freigabe durch Cornelius steht aus).

#### 9.8.1 Datenschutztext – **freigegeben am 14.12.2026**

In `apps/web/src/components/LegalTexts.tsx` nach „Briefkasten über die Rettungskarte“ eingebaut (freigegeben am 14.12.2026), mit diesem Wortlaut:

> **Passbild, Dorfstand und Lob über den Briefkasten:** Ist dein Pass mit einem Briefkasten von zu Hause verbunden, schickt dein Browser auch dein Passbild dorthin (nur das Tier-Emoji, nie deinen Namen). Spielst du Brezelbach, kommen zwei Zahlen deines Dorfs dazu: Brezeln im Vorrat und Brezeln pro Minute. Das geschieht nur bei offener App: nach einer Änderung höchstens alle 5 Minuten, ohne Änderung alle 30 Minuten. Der Spieleserver in der EU speichert beim Briefkasten jeweils nur den letzten Stand und dessen Uhrzeit. Die Hausautomation deiner Familie kann ihn mit der Briefkasten-Kennung lesen und auf dem Familienbildschirm zeigen. Deine Eltern können dir aus ihrer Hausautomation ein Lob schicken: einen kurzen Text (höchstens 140 Zeichen) und/oder einen Stempel. Die Hausautomation unterschreibt es, damit niemand sonst etwas einwerfen kann. Das Lob liegt beim Spieleserver, bis deine App es abgeholt hat, und wird dann dort gelöscht. In deinem Pass bleibt es und reist verschlüsselt mit dem Pass auf deine anderen Geräte. Ohne Briefkasten wird nichts davon geschickt. Mit „Verbindung lösen“ löschst du beim Server auch Passbild, Dorfstand und noch nicht abgeholtes Lob; einen Briefkasten über die Rettungskarte schalten deine Eltern ab. Nach 13 Monaten ohne Zugriff löscht der Server alles von selbst.

#### 9.8.2 Beim Ausliefern

1. Cornelius gibt den Text frei; dann in `LegalTexts.tsx` den Kommentar auf „freigegeben“ ändern und in `apps/server/wrangler.jsonc` `FREIGABEN` um `briefkasten-pass` ergänzen.
2. Deploy (Server und Seite).
3. Home Assistant: neues `einloese_code.py` nach `/config/brezelbach/` kopieren; Paket `backzeit_pass` aus dem Repo `startseite` (`docs/ha-backzeit-pass.yaml`) einrichten.

## Wertmarken für den Figuren-Laden (#1603)

Neben Backzeit-Gutscheinen (`b1.…`) gibt es **Wertmarken** `w1.<Stufe 1–3>.<Kennung>.<Unterschrift>` (Stufe 1 schlicht = 9 Sterne, 2 schön = 27, 3 selten = 90). Gleicher Schlüssel, eigene Domäne `brett-und-blatt:wertmarke:`; der Code nennt nur die Stufe, keinen Pass, keinen Namen. Sie laufen über denselben Weg (Briefkasten, Link, QR) und `POST /einloesen` (Antwort mit `tier`, `minutes: 0`). Im Beutel (`brett-und-blatt:gutscheine`, Feld `tier`) wird nichts eingelöst; erst im Laden („Mit Wertmarke bezahlen“) löst der Server sie einmal ein, dann gehört das Teil dem Pass. Ohne Netz bleibt die Marke im Beutel, nichts verfällt.

Erzeugen in Home Assistant: `einloese_code.py <Stufe> --wertmarke --briefkasten <kennung>`. Einrichtung (TaskMate): drei Belohnungen „Schneiderschein klein/mittel/groß“ (9/27/90 Sterne), die je ein Skript mit dieser Stufe aufrufen, analog zu den Backzeit-Belohnungen.

### 9.9 Quests von zu Hause und Elternschalter (Q3, #1655, 19.12.2026)

Der Briefkasten trägt zusätzlich unterschriebene Quest-Angebote, Bestätigungen und den Elternschalter „erst Aufgabe, dann spielen“ (Endpunkte `quest`, `bestaetigen`, `einstellung`; eigene Signatur-Domäne `brett-und-blatt:quest:`, ohne eigenen Schalter an `briefkasten-pass`) und nimmt von der App nur Quest-Kennung und Zähler (`melden` mit `stand`, `lesen` mit `zaehler`). Format, Testvektoren und Schritte für die Startseite: [`quests-familie-startseite.md`](quests-familie-startseite.md); Datenschutztext (Entwurf): [`../datenschutz-quest-familie.md`](../datenschutz-quest-familie.md); Umsetzung: [`quests.md`](quests.md), Abschnitt Q3.

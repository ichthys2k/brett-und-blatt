# Hausaufträge bringen Backzeit – Gutscheine aus Home Assistant

Stand: 13.12.2026, **gebaut auf dem Zweig `claude/project-thread-1u6w7y` (PR gegen `main`), Datenschutztext ergänzt, Freigabe durch Cornelius ausstehend, nicht ausgeliefert.** Entscheidung des Eigentümers: Sterne aus der Familien-Aufgaben-App (TaskMate in Home Assistant) kommen per Einlöse-Link bzw. QR-Code in Brett & Blatt an – zunächst **nur als Backzeit für Brezelbach** (`packages/brezelbach/src/reward.ts`), innerhalb der Tagesration. Der Pass-Schlüssel wird dafür nie verwendet oder weitergegeben.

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
6. **Datenschutztext:** in `apps/web/src/components/LegalTexts.tsx` (Abschnitt „Online-Partien über Cloudflare“, nach „Brezelbach in der Klasse“) ergänzt am 13.12.2026 mit diesem Wortlaut; **Freigabe durch Cornelius steht aus** (vor „deploy“ lesen):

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
- Referenz für Home Assistant: `scripts/hausauftraege/einloese_code.py`

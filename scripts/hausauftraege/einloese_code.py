#!/usr/bin/env python3
"""Backzeit-Gutschein für Brezelbach erzeugen (Referenz für Home Assistant).

Plan und Einrichtung: docs/spiele/hausauftraege-backzeit.md

Läuft im Home-Assistant-Container (Docker, ohne Add-ons) über die Kern-Integration `shell_command`;
dort ist Python 3 immer vorhanden. Nur die Standardbibliothek, kein Netz, keine Namen.

Aufruf:
    python3 einloese_code.py <minuten> [--schluessel-datei PFAD] [--basis URL] [--nur-code]
    python3 einloese_code.py <minuten> --briefkasten <kennung> [--server URL]
    python3 einloese_code.py <stufe 1-3> --wertmarke [--briefkasten <kennung>]   (Wertmarke für den Figuren-Laden)
    python3 einloese_code.py --neue-briefkasten-kennung [--basis URL]
    python3 einloese_code.py --lesen --briefkasten <kennung> [--server URL]
    python3 einloese_code.py --lob --briefkasten <kennung> [--text-b64 B64 | --text TEXT] [--stempel NAME] [--trocken]
    python3 einloese_code.py --quest-angebot --briefkasten <kennung> --vorlage ID --soll N --titel-b64 B64 [--text-b64 B64] [--von NAME] [--belohnung stempel:NAME|backzeit:MIN] [--koop] [--kennung ID] [--trocken]
    python3 einloese_code.py --quest-bestaetigen QUEST_KENNUNG --briefkasten <kennung> [--trocken]
    python3 einloese_code.py --erst-aufgabe 0|1 --briefkasten <kennung> [--trocken]

Gibt eine Zeile aus: den Einlöse-Link `<basis>#/einloesen/<code>`.

Briefkasten (Abschnitt 9 des Plans): Mit `--briefkasten <kennung>` wird der Gutschein zusätzlich in den
Briefkasten des Kindes auf dem Spieleserver eingeworfen; die verbundene App holt ihn von selbst ab.
Exit-Code 0 = eingeworfen, 2 = Einwerfen ging nicht (der Link wird trotzdem ausgegeben, damit Home Assistant
auf den QR-Code ausweichen kann), 1 = sonstiger Fehler. `--neue-briefkasten-kennung` gibt zwei Zeilen aus:
die neue Kennung (32 Hex-Zeichen Zufall) und den Verbinde-Link `<basis>#/verbinden/<kennung>` für den QR-Code.
Eine Kennung mit 40 Hex-Zeichen stammt aus der Rettungskarte (im Familienrat gescannt, Abschnitt 9.7); auch dort
wird nur eingeworfen – abholen können nur die Geräte mit diesem Pass.
Der Schlüssel (64 Hex-Zeichen) wird aus einer Datei gelesen, nie von der Kommandozeile –
so taucht er weder in Home-Assistant-Traces noch in der Prozessliste auf.

Form des Codes: b1.<minuten>.<kennung>.<unterschrift>
    kennung      16 Hex-Zeichen Zufall (secrets.token_hex(8))
    unterschrift die ersten 32 Hex-Zeichen von
                 HMAC-SHA256(schluessel, "brett-und-blatt:backzeit:" + "b1.<minuten>.<kennung>")
Gegenstück zum Prüfen: packages/online/src/redeem.ts (verifyRedeemCode).

Passbild und Dorfstand (#1575, #1576): `--lesen` fragt den Briefkasten (ohne etwas abzuholen) und gibt eine Zeile JSON
aus: {"bild": "🦒" oder null, "figur": Text oder null, "offen": <Zahl>, "dorf": {"brezeln", "proMinute", "stand"} oder null,
"zaehler": [{"quest": "<Quest-Kennung>", "n": <Zahl>}, …], "erstAufgabe": true/false/null} (Q3: die Zähler der Quests von zu Hause,
nur Kennung und Zahl, und der zuletzt gesetzte Elternschalter).
"figur" ist das Aussehen des Tierbegleiters (`tier:fuchs;fell:3;muster:punkte;hut:krone-2;brille:rund-5;hals:fliege-1`, höchstens
160 Zeichen aus a-z, 0-9, ; : -); was nicht in dieser Form ankommt, wird null. Exit-Code 0 = gelesen,
2 = nicht gelesen (Briefkasten unbekannt, Funktion aus oder Netz weg; die Zeile enthält dann "fehler").

Lob (#1578): `--lob` wirft ein Lob ein – Text (höchstens 140 Zeichen; am besten als Base64 über `--text-b64`, dann
stören Anführungszeichen in Home Assistant nicht) und/oder ein Stempel aus STEMPEL. Unterschrift: die ersten 32 Hex-Zeichen
von HMAC-SHA256(schluessel, "brett-und-blatt:lob:" + kennung + "\n" + lob_kennung + "\n" + stempel + "\n" + text), also an
den Briefkasten gebunden. Exit-Code 0 = eingeworfen, 2 = abgelehnt, 1 = Fehler. `--trocken` gibt nur das unterschriebene Lob
aus. Gegenstück: packages/online/src/mailbox.ts (verifyNote).

Quests von zu Hause und Elternschalter (Q3, #1655; Spezifikation `docs/spiele/quests-familie-startseite.md`): drei weitere
unterschriebene Nachrichten, alle mit der eigenen Domäne "brett-und-blatt:quest:" (so gilt keine Gutschein- oder Lob-Unterschrift
je als Quest-Unterschrift) und an die Briefkasten-Kennung gebunden. Die ersten 32 Hex-Zeichen von
HMAC-SHA256(schluessel, "brett-und-blatt:quest:" + Zeilen, getrennt durch "\n"):
    angebot       "angebot", kennung, quest_kennung, vorlage, soll, "familie" (bei --koop, sonst leer), belohnung, titel, text, von
    bestaetigung  "bestaetigt", kennung, quest_kennung
    einstellung   "einstellung", kennung, "erst-aufgabe", "1" oder "0", zeit (Unix-Sekunden)
`--trocken` gibt die unterschriebene Nachricht als JSON aus, ohne sie zu senden. Gegenstück: packages/online/src/mailboxQuest.ts.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import re
import secrets
import sys
import time
import urllib.error
import urllib.request

VERSION = "b1"
DOMAIN = "brett-und-blatt:backzeit:"
MAX_MINUTES = 60
DEFAULT_KEY_FILE = "/config/brezelbach/backzeit.schluessel"
# Aussehen des Tierbegleiters (Server prüft dasselbe in sanitizeFigure).
FIGUR_MUSTER = re.compile(r"[a-z0-9;:-]{1,160}")

DEFAULT_BASE = "https://spiele.lipponer.de/"
DEFAULT_SERVER = "https://brett-und-blatt.lipponer.workers.dev"
NOTE_DOMAIN = "brett-und-blatt:lob:"
NOTE_TEXT_MAX = 140
STEMPEL = ("stern", "herz", "daumen", "krone", "pokal", "regenbogen", "rakete", "sonne")
MAILBOX_PATTERN = r"[0-9a-f]{32}|[0-9a-f]{40}"
# Steuerzeichen und Richtungszeichen, die der Server ablehnt (wie cleanNoteText).
BAD_CHARS = re.compile("[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]")


def read_key(path: str) -> bytes:
    with open(path, encoding="ascii") as handle:
        text = handle.read().strip().lower()
    if not re.fullmatch(r"[0-9a-f]{64}", text):
        raise ValueError("Der Schlüssel muss aus genau 64 Hex-Zeichen bestehen.")
    return bytes.fromhex(text)


def make_code(key: bytes, minutes: int, ident: str | None = None) -> str:
    if not isinstance(minutes, int) or not 1 <= minutes <= MAX_MINUTES:
        raise ValueError(f"Minuten müssen zwischen 1 und {MAX_MINUTES} liegen.")
    ident = ident if ident is not None else secrets.token_hex(8)
    if not re.fullmatch(r"[0-9a-f]{16}", ident):
        raise ValueError("Die Kennung muss aus 16 Hex-Zeichen bestehen.")
    signed = f"{VERSION}.{minutes}.{ident}"
    mac = hmac.new(key, (DOMAIN + signed).encode("ascii"), hashlib.sha256).hexdigest()[:32]
    return f"{signed}.{mac}"


def make_token(key: bytes, tier: int, ident: str | None = None) -> str:
    """Wertmarke für den Figuren-Laden (#1603): w1.<stufe 1-3>.<kennung>.<unterschrift>, eigene Domäne."""
    if tier not in (1, 2, 3):
        raise ValueError("Die Stufe einer Wertmarke muss 1, 2 oder 3 sein.")
    ident = ident if ident is not None else secrets.token_hex(8)
    if not re.fullmatch(r"[0-9a-f]{16}", ident):
        raise ValueError("Die Kennung muss aus 16 Hex-Zeichen bestehen.")
    signed = f"w1.{tier}.{ident}"
    mac = hmac.new(key, ("brett-und-blatt:wertmarke:" + signed).encode("ascii"), hashlib.sha256).hexdigest()[:32]
    return f"{signed}.{mac}"


def new_mailbox_id() -> str:
    return secrets.token_hex(16)


def clean_text(text: str) -> str:
    """Text eines Lobs wie der Server ihn erwartet: Leerraum zusammengefasst, keine Steuerzeichen, höchstens 140 Zeichen."""
    if BAD_CHARS.search(text):
        raise ValueError("Der Text enthält Steuerzeichen.")
    text = " ".join(text.split())
    if len(text) > NOTE_TEXT_MAX:
        raise ValueError(f"Der Text darf höchstens {NOTE_TEXT_MAX} Zeichen lang sein.")
    return text


def make_note(key: bytes, mailbox: str, text: str, stamp: str, ident: str | None = None) -> dict:
    """Unterschriebenes Lob für diesen Briefkasten."""
    if not re.fullmatch(MAILBOX_PATTERN, mailbox):
        raise ValueError("Die Briefkasten-Kennung muss aus 32 oder 40 Hex-Zeichen bestehen.")
    text = clean_text(text)
    if stamp and stamp not in STEMPEL:
        raise ValueError(f"Unbekannter Stempel; erlaubt: {', '.join(STEMPEL)}")
    if not text and not stamp:
        raise ValueError("Ein Lob braucht einen Text oder einen Stempel.")
    ident = ident if ident is not None else secrets.token_hex(8)
    signed = f"{mailbox}\n{ident}\n{stamp}\n{text}"
    mac = hmac.new(key, (NOTE_DOMAIN + signed).encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    return {"id": ident, "text": text, "stempel": stamp, "mac": mac}


QUEST_DOMAIN = "brett-und-blatt:quest:"
QUEST_ID = re.compile(r"[a-z0-9-]{3,24}")
QUEST_TEMPLATE = re.compile(r"[a-z0-9]{1,16}")
QUEST_REWARD = re.compile(r"(?:|stempel:[^\n]{1,24}|backzeit:[1-9][0-9]?)")
QUEST_LIMITS = {"titel": 40, "text": 120, "von": 24}
SETTING_NAME = "erst-aufgabe"


def quest_mac(key: bytes, signed: str) -> str:
    return hmac.new(key, (QUEST_DOMAIN + signed).encode("utf-8"), hashlib.sha256).hexdigest()[:32]


def quest_field(value: str, name: str) -> str:
    """Kurzer Freitext in Normalform wie der Server ihn erwartet (einfache Leerzeichen, keine Steuerzeichen)."""
    if BAD_CHARS.search(value) or re.search("[\u0000-\u001f]", value):
        raise ValueError(f"{name}: enthält Steuerzeichen.")
    value = " ".join(value.split())
    if len(value) > QUEST_LIMITS[name]:
        raise ValueError(f"{name}: höchstens {QUEST_LIMITS[name]} Zeichen.")
    return value


def make_quest_offer(key: bytes, mailbox: str, vorlage: str, soll: int, titel: str, text: str = "", von: str = "", belohnung: str = "", koop: bool = False, ident: str | None = None) -> dict:
    """Unterschriebenes Quest-Angebot für diesen Briefkasten (`vorlage`: `bestaetigt` oder eine Vorlage der eigenen Quests)."""
    if not re.fullmatch(MAILBOX_PATTERN, mailbox):
        raise ValueError("Die Briefkasten-Kennung muss aus 32 oder 40 Hex-Zeichen bestehen.")
    ident = ident if ident is not None else secrets.token_hex(6)
    if not QUEST_ID.fullmatch(ident):
        raise ValueError("Die Quest-Kennung besteht aus 3 bis 24 Zeichen a-z, 0-9 und -.")
    if not QUEST_TEMPLATE.fullmatch(vorlage):
        raise ValueError("Ungültige Vorlage.")
    if not isinstance(soll, int) or isinstance(soll, bool) or not 1 <= soll <= 500:
        raise ValueError("Das Soll liegt zwischen 1 und 500.")
    titel, text, von = quest_field(titel, "titel"), quest_field(text, "text"), quest_field(von, "von")
    if not titel:
        raise ValueError("Der Titel fehlt.")
    if not QUEST_REWARD.fullmatch(belohnung):
        raise ValueError("Belohnung: leer, stempel:<Name> oder backzeit:<Minuten>.")
    signed = "\n".join(["angebot", mailbox, ident, vorlage, str(soll), "familie" if koop else "", belohnung, titel, text, von])
    return {"id": ident, "vorlage": vorlage, "soll": soll, "titel": titel, "text": text, "von": von, "belohnung": belohnung, "koop": bool(koop), "mac": quest_mac(key, signed)}


def make_quest_confirm(key: bytes, mailbox: str, quest_id: str) -> dict:
    """Unterschriebene Bestätigung der Eltern: Die Quest ist erledigt."""
    if not re.fullmatch(MAILBOX_PATTERN, mailbox) or not QUEST_ID.fullmatch(quest_id):
        raise ValueError("Briefkasten- oder Quest-Kennung ungültig.")
    return {"quest": quest_id, "mac": quest_mac(key, "\n".join(["bestaetigt", mailbox, quest_id]))}


def make_quest_setting(key: bytes, mailbox: str, on: bool, zeit: int | None = None) -> dict:
    """Unterschriebener Elternschalter „erst Aufgabe, dann spielen“; nur eine neuere `zeit` überschreibt die vorige Nachricht."""
    if not re.fullmatch(MAILBOX_PATTERN, mailbox):
        raise ValueError("Die Briefkasten-Kennung muss aus 32 oder 40 Hex-Zeichen bestehen.")
    zeit = int(time.time()) if zeit is None else zeit
    if not isinstance(zeit, int) or zeit < 1:
        raise ValueError("Ungültige Zeit.")
    wert = 1 if on else 0
    return {"name": SETTING_NAME, "wert": wert, "zeit": zeit, "mac": quest_mac(key, "\n".join(["einstellung", mailbox, SETTING_NAME, str(wert), str(zeit)]))}


def post(server: str, mailbox: str, action: str, body: dict, timeout: float = 10.0) -> dict:
    """Schickt eine Anfrage an den Briefkasten; gibt die Antwort zurück (bei HTTP-Fehlern die Fehlerantwort)."""
    if not re.fullmatch(MAILBOX_PATTERN, mailbox):
        raise ValueError("Die Briefkasten-Kennung muss aus 32 oder 40 Hex-Zeichen bestehen.")
    request = urllib.request.Request(
        f"{server.rstrip('/')}/briefkasten/{mailbox}/{action}",
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "brett-und-blatt-hausauftraege/1"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        try:
            return json.loads(err.read().decode("utf-8"))
        except ValueError:
            return {"ok": False, "error": f"http {err.code}"}


def read_mailbox(server: str, mailbox: str) -> dict:
    """Passbild, offene Gutscheine und Dorfstand (wirft bei Netzfehlern; Ablehnung steht in "fehler")."""
    reply = post(server, mailbox, "lesen", {})
    if not reply.get("ok"):
        return {"bild": None, "figur": None, "offen": 0, "dorf": None, "fehler": str(reply.get("error"))}
    dorf = reply.get("dorf")
    figur = reply.get("figur")
    return {
        "erstAufgabe": reply.get("erstAufgabe") if isinstance(reply.get("erstAufgabe"), bool) else None,
        "bild": reply.get("bild"),
        "figur": figur if isinstance(figur, str) and FIGUR_MUSTER.fullmatch(figur) else None,
        "offen": int(reply.get("open") or 0),
        "dorf": {"brezeln": dorf.get("brezeln"), "proMinute": dorf.get("proMinute"), "stand": dorf.get("stand")} if isinstance(dorf, dict) else None,
        "zaehler": [{"quest": z["quest"], "n": z["n"]} for z in (reply.get("zaehler") or []) if isinstance(z, dict) and QUEST_ID.fullmatch(str(z.get("quest", ""))) and isinstance(z.get("n"), int)],
    }


def deposit(server: str, mailbox: str, code: str, timeout: float = 10.0) -> dict:
    """Wirft einen Code in den Briefkasten; gibt die Antwort des Servers zurück (wirft bei Netz- oder Serverfehler)."""
    if not re.fullmatch(MAILBOX_PATTERN, mailbox):
        raise ValueError("Die Briefkasten-Kennung muss aus 32 oder 40 Hex-Zeichen bestehen.")
    request = urllib.request.Request(
        f"{server.rstrip('/')}/briefkasten/{mailbox}/einwerfen",
        data=json.dumps({"code": code}).encode("ascii"),
        headers={"Content-Type": "application/json", "User-Agent": "brett-und-blatt-hausauftraege/1"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            reply = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        try:
            reply = json.loads(err.read().decode("utf-8"))
        except ValueError:
            reply = {"ok": False, "error": f"http {err.code}"}
    if not reply.get("ok"):
        raise RuntimeError(f"Briefkasten lehnt ab: {reply.get('error')}")
    return reply


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Backzeit-Gutschein für Brezelbach erzeugen")
    parser.add_argument("minuten", type=int, nargs="?")
    parser.add_argument("--schluessel-datei", default=DEFAULT_KEY_FILE)
    parser.add_argument("--basis", default=DEFAULT_BASE)
    parser.add_argument("--wertmarke", action="store_true", help="statt Minuten ist das Argument die Stufe (1-3) einer Wertmarke für den Figuren-Laden")
    parser.add_argument("--nur-code", action="store_true", help="nur den Code ausgeben, keinen Link")
    parser.add_argument("--briefkasten", help="Kennung des Briefkastens: Gutschein dort einwerfen")
    parser.add_argument("--server", default=DEFAULT_SERVER, help="Adresse des Spieleservers")
    parser.add_argument("--neue-briefkasten-kennung", action="store_true", help="neue Kennung und Verbinde-Link ausgeben")
    parser.add_argument("--lesen", action="store_true", help="Passbild und Dorfstand des Briefkastens als JSON ausgeben")
    parser.add_argument("--lob", action="store_true", help="ein unterschriebenes Lob einwerfen")
    parser.add_argument("--text", default="", help="Text des Lobs")
    parser.add_argument("--text-b64", default=None, help="Text des Lobs als Base64 (UTF-8)")
    parser.add_argument("--stempel", default="", help="Stempel des Lobs")
    parser.add_argument("--trocken", action="store_true", help="beim Lob und bei Quests nur unterschreiben und ausgeben, nicht senden")
    parser.add_argument("--quest-angebot", action="store_true", help="eine Quest von zu Hause einwerfen")
    parser.add_argument("--quest-bestaetigen", default=None, metavar="QUEST_KENNUNG", help="eine Quest als erledigt bestätigen")
    parser.add_argument("--erst-aufgabe", default=None, choices=["0", "1"], help="Elternschalter „erst Aufgabe, dann spielen“ an (1) oder aus (0)")
    parser.add_argument("--vorlage", default="bestaetigt", help="Vorlage der Quest (bestaetigt, partien, siege, …)")
    parser.add_argument("--soll", type=int, default=1, help="Soll der Quest")
    parser.add_argument("--kennung", default=None, help="Kennung der Quest (3-24 Zeichen a-z, 0-9, -); sonst zufällig")
    parser.add_argument("--titel", default="", help="Titel der Quest")
    parser.add_argument("--titel-b64", default=None, help="Titel der Quest als Base64 (UTF-8)")
    parser.add_argument("--von", default="", help="Name nach „Von zu Hause“, freiwillig")
    parser.add_argument("--belohnung", default="", help="stempel:<Name> oder backzeit:<5|10|15>")
    parser.add_argument("--koop", action="store_true", help="gemeinsames Ziel der Familie")
    args = parser.parse_args(argv)
    if args.quest_angebot or args.quest_bestaetigen is not None or args.erst_aufgabe is not None:
        mailbox = (args.briefkasten or "").strip().lower()
        try:
            if not re.fullmatch(MAILBOX_PATTERN, mailbox):
                raise ValueError("--briefkasten mit 32 oder 40 Hex-Zeichen fehlt")
            key = read_key(args.schluessel_datei)
            if args.quest_angebot:
                titel = base64.b64decode(args.titel_b64, validate=True).decode("utf-8") if args.titel_b64 else args.titel
                text = base64.b64decode(args.text_b64, validate=True).decode("utf-8") if args.text_b64 else args.text
                action, field, message = "quest", "angebot", make_quest_offer(key, mailbox, args.vorlage, args.soll, titel, text, args.von, args.belohnung, args.koop, args.kennung)
            elif args.quest_bestaetigen is not None:
                action, field, message = "bestaetigen", "bestaetigt", make_quest_confirm(key, mailbox, args.quest_bestaetigen)
            else:
                action, field, message = "einstellung", "einstellung", make_quest_setting(key, mailbox, args.erst_aufgabe == "1")
        except (OSError, ValueError, UnicodeDecodeError) as err:
            print(f"Fehler: {err}", file=sys.stderr)
            return 1
        if args.trocken:
            print(json.dumps(message, ensure_ascii=False))
            return 0
        try:
            reply = post(args.server, mailbox, action, {field: message})
        except (OSError, ValueError) as err:
            print(f"Nicht eingeworfen: {err}", file=sys.stderr)
            return 2
        if not reply.get("ok"):
            print(f"Nicht eingeworfen: {reply.get('error')}", file=sys.stderr)
            return 2
        print(message.get("id") or message.get("quest") or message.get("name"))
        return 0
    if args.lesen or args.lob:
        mailbox = (args.briefkasten or "").strip().lower()
        if not re.fullmatch(MAILBOX_PATTERN, mailbox):
            print("Fehler: --briefkasten mit 32 oder 40 Hex-Zeichen fehlt", file=sys.stderr)
            return 1
        if args.lesen:
            try:
                result = read_mailbox(args.server, mailbox)
            except (OSError, ValueError) as err:
                result = {"bild": None, "figur": None, "offen": 0, "dorf": None, "fehler": str(err)}
            print(json.dumps(result, ensure_ascii=False))
            return 2 if "fehler" in result else 0
        try:
            text = base64.b64decode(args.text_b64, validate=True).decode("utf-8") if args.text_b64 else args.text
            note = make_note(read_key(args.schluessel_datei), mailbox, text, args.stempel.strip().lower())
        except (OSError, ValueError, UnicodeDecodeError) as err:
            print(f"Fehler: {err}", file=sys.stderr)
            return 1
        if args.trocken:
            print(json.dumps(note, ensure_ascii=False))
            return 0
        try:
            reply = post(args.server, mailbox, "lob", {"lob": note})
        except (OSError, ValueError) as err:
            print(f"Nicht eingeworfen: {err}", file=sys.stderr)
            return 2
        if not reply.get("ok"):
            print(f"Nicht eingeworfen: {reply.get('error')}", file=sys.stderr)
            return 2
        print(note["id"])
        return 0
    if args.neue_briefkasten_kennung:
        mailbox = new_mailbox_id()
        print(mailbox)
        print(f"{args.basis}#/verbinden/{mailbox}")
        return 0
    if args.minuten is None:
        parser.error("Minuten fehlen")
    try:
        code = (make_token if args.wertmarke else make_code)(read_key(args.schluessel_datei), args.minuten)
    except (OSError, ValueError) as err:
        print(f"Fehler: {err}", file=sys.stderr)
        return 1
    print(code if args.nur_code else f"{args.basis}#/einloesen/{code}")
    if args.briefkasten:
        try:
            deposit(args.server, args.briefkasten.strip().lower(), code)
        except (OSError, ValueError, RuntimeError) as err:
            print(f"Nicht eingeworfen: {err}", file=sys.stderr)
            return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

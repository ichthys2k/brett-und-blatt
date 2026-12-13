#!/usr/bin/env python3
"""Backzeit-Gutschein für Brezelbach erzeugen (Referenz für Home Assistant).

Plan und Einrichtung: docs/spiele/hausauftraege-backzeit.md

Läuft im Home-Assistant-Container (Docker, ohne Add-ons) über die Kern-Integration `shell_command`;
dort ist Python 3 immer vorhanden. Nur die Standardbibliothek, kein Netz, keine Namen.

Aufruf:
    python3 einloese_code.py <minuten> [--schluessel-datei PFAD] [--basis URL] [--nur-code]
    python3 einloese_code.py <minuten> --briefkasten <kennung> [--server URL]
    python3 einloese_code.py --neue-briefkasten-kennung [--basis URL]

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
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import re
import secrets
import sys
import urllib.error
import urllib.request

VERSION = "b1"
DOMAIN = "brett-und-blatt:backzeit:"
MAX_MINUTES = 60
DEFAULT_KEY_FILE = "/config/brezelbach/backzeit.schluessel"
DEFAULT_BASE = "https://spiele.lipponer.de/"
DEFAULT_SERVER = "https://brett-und-blatt.lipponer.workers.dev"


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


def new_mailbox_id() -> str:
    return secrets.token_hex(16)


def deposit(server: str, mailbox: str, code: str, timeout: float = 10.0) -> dict:
    """Wirft einen Code in den Briefkasten; gibt die Antwort des Servers zurück (wirft bei Netz- oder Serverfehler)."""
    if not re.fullmatch(r"[0-9a-f]{32}|[0-9a-f]{40}", mailbox):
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
    parser.add_argument("--nur-code", action="store_true", help="nur den Code ausgeben, keinen Link")
    parser.add_argument("--briefkasten", help="Kennung des Briefkastens: Gutschein dort einwerfen")
    parser.add_argument("--server", default=DEFAULT_SERVER, help="Adresse des Spieleservers")
    parser.add_argument("--neue-briefkasten-kennung", action="store_true", help="neue Kennung und Verbinde-Link ausgeben")
    args = parser.parse_args(argv)
    if args.neue_briefkasten_kennung:
        mailbox = new_mailbox_id()
        print(mailbox)
        print(f"{args.basis}#/verbinden/{mailbox}")
        return 0
    if args.minuten is None:
        parser.error("Minuten fehlen")
    try:
        code = make_code(read_key(args.schluessel_datei), args.minuten)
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

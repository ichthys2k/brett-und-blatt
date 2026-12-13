#!/usr/bin/env python3
"""Backzeit-Gutschein für Brezelbach erzeugen (Referenz für Home Assistant).

Plan und Einrichtung: docs/spiele/hausauftraege-backzeit.md

Läuft im Home-Assistant-Container (Docker, ohne Add-ons) über die Kern-Integration `shell_command`;
dort ist Python 3 immer vorhanden. Nur die Standardbibliothek, kein Netz, keine Namen.

Aufruf:
    python3 einloese_code.py <minuten> [--schluessel-datei PFAD] [--basis URL]

Gibt eine Zeile aus: den Einlöse-Link `<basis>#/einloesen/<code>`.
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
import re
import secrets
import sys

VERSION = "b1"
DOMAIN = "brett-und-blatt:backzeit:"
MAX_MINUTES = 60
DEFAULT_KEY_FILE = "/config/brezelbach/backzeit.schluessel"
DEFAULT_BASE = "https://spiele.lipponer.de/"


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


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Backzeit-Gutschein für Brezelbach erzeugen")
    parser.add_argument("minuten", type=int)
    parser.add_argument("--schluessel-datei", default=DEFAULT_KEY_FILE)
    parser.add_argument("--basis", default=DEFAULT_BASE)
    parser.add_argument("--nur-code", action="store_true", help="nur den Code ausgeben, keinen Link")
    args = parser.parse_args(argv)
    try:
        code = make_code(read_key(args.schluessel_datei), args.minuten)
    except (OSError, ValueError) as err:
        print(f"Fehler: {err}", file=sys.stderr)
        return 1
    print(code if args.nur_code else f"{args.basis}#/einloesen/{code}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

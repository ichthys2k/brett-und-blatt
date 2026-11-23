#!/usr/bin/env python3
"""
Noten mit Namen zusammenführen (#747) – offline, ohne Zusatzpakete.

Brett & Blatt exportiert in der Klasse (Leitung → „Pseudonyme für Noten exportieren“) zwei Dateien:
  zuordnung-<Klasse>.csv   Pseudonym;Spitzname   – nur für dich, nie in KI-Ordner oder Chats
  pseudonyme-<Klasse>.csv  Pseudonym             – Vorlage für die Notentabelle

Du (oder eine KI) trägst die Noten in die Vorlage ein, beliebig viele Spalten, zum Beispiel:
  Pseudonym;Test 1;Test 2;Mündlich;Endnote
  K-WJAP;2;1,5;2;2

Dieses Skript setzt die Spitznamen wieder ein und schreibt eine neue Datei. Es zeigt **keine Namen** auf dem Bildschirm,
nur Zählungen – so kann eine KI, die es ausführt oder die Ausgabe liest, die Zuordnung nicht sehen. Starte es am besten
selbst im Terminal:

  python3 zusammenfuehren.py zuordnung-6b.csv noten-6b.csv noten-6b-mit-namen.csv

Ohne dritte Angabe heißt die Ausgabe „<Notendatei>-mit-namen.csv“ neben der Notendatei. Eingaben dürfen Semikolon,
Komma oder Tab als Trenner haben (wie Excel sie speichert); die Ausgabe nutzt Semikolon und öffnet sich in deutschem
Excel mit Umlauten.
"""

import csv
import sys
from pathlib import Path

PSEUDONYM = "pseudonym"


class SemicolonDialect(csv.excel):
    """Rückfall, wenn sich der Trenner nicht erkennen lässt: Semikolon wie in deutschem Excel."""

    delimiter = ";"


def read_table(path: Path) -> tuple[list[str], list[list[str]]]:
    """Liest eine CSV-Datei (UTF-8 mit oder ohne BOM, sonst Windows-1252) und erkennt den Trenner."""
    raw = path.read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp1252")
    sample = text[:4096]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=";,\t")
    except csv.Error:
        dialect = SemicolonDialect
    rows = [row for row in csv.reader(text.splitlines(), dialect) if any(cell.strip() for cell in row)]
    if not rows:
        raise SystemExit(f"Die Datei {path.name} ist leer.")
    return [cell.strip() for cell in rows[0]], rows[1:]


def column(header: list[str], name: str, path: Path) -> int:
    for index, cell in enumerate(header):
        if cell.strip().lower() == name:
            return index
    raise SystemExit(f"In {path.name} fehlt die Spalte „{name.capitalize()}“ (erste Zeile).")


def main(argv: list[str]) -> int:
    if len(argv) not in (3, 4):
        print(__doc__)
        return 2
    mapping_path, grades_path = Path(argv[1]), Path(argv[2])
    out_path = Path(argv[3]) if len(argv) == 4 else grades_path.with_name(f"{grades_path.stem}-mit-namen.csv")
    if out_path.resolve() in (mapping_path.resolve(), grades_path.resolve()):
        raise SystemExit("Die Ausgabe darf keine der Eingabedateien überschreiben.")

    map_header, map_rows = read_table(mapping_path)
    map_alias = column(map_header, PSEUDONYM, mapping_path)
    map_name = column(map_header, "spitzname", mapping_path)
    names: dict[str, str] = {}
    for row in map_rows:
        alias = row[map_alias].strip().upper() if len(row) > map_alias else ""
        if alias:
            names[alias] = row[map_name].strip() if len(row) > map_name else ""

    header, rows = read_table(grades_path)
    alias_col = column(header, PSEUDONYM, grades_path)
    out_rows = []
    unknown = 0
    seen: set[str] = set()
    for row in rows:
        alias = row[alias_col].strip().upper() if len(row) > alias_col else ""
        seen.add(alias)
        name = names.get(alias)
        if name is None:
            unknown += 1
            name = "?"
        out_rows.append([name, *row])

    with out_path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle, delimiter=";", lineterminator="\r\n")
        writer.writerow(["Spitzname", *header])
        writer.writerows(out_rows)

    missing = len([alias for alias in names if alias not in seen])
    # Nur Zählungen, keine Namen – damit nichts Persönliches in Terminal-Ausgaben oder KI-Protokollen landet.
    print(f"{len(out_rows)} Zeilen zusammengeführt → {out_path.name}")
    if unknown:
        print(f"Achtung: {unknown} Pseudonym(e) in der Notendatei stehen nicht in der Zuordnung (Spitzname „?“).")
    if missing:
        print(f"Hinweis: {missing} Kind(er) aus der Zuordnung haben keine Zeile in der Notendatei.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

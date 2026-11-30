#!/bin/bash
# Setzt in Cloud-Sitzungen die Commit-Adresse des Projekts (siehe CLAUDE.md, „Commit-Adresse“).
# Hintergrund: In der Umgebung „Default“ steht global noreply@anthropic.com; die CI (scripts/commit-adresse-pruefen.sh)
# lässt dann jeden Push scheitern. Die Einstellung im Repo schlägt die globale; Umgebungsvariablen
# (GIT_AUTHOR_EMAIL u. a.) schlagen beide. Läuft nur in der Cloud, auf den eigenen Rechnern bleibt alles wie es ist.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"
git config user.email '855814+ichthys2k@users.noreply.github.com'
git config user.name 'ichthys2k'

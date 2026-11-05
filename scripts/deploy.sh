#!/bin/zsh
# Baut einen committeten Stand in einem eigenen Arbeitsbaum, prüft ihn und lädt
# dist/ per rsync auf den eigenen Webserver (Ziel in .deploy.env).
#
#   npm run deploy               baut HEAD
#   scripts/deploy.sh <commit>   baut den angegebenen Commit
#
# Läuft nur von Hand. Es gibt bewusst keinen Hook: Nicht jeder Zwischen-Commit
# soll live gehen. Einstellungen stehen in .deploy.env (nicht im Repo, Vorlage:
# .deploy.env.beispiel).
#
# Gebaut wird nicht im Arbeitsverzeichnis, sondern in einem getrennten
# Arbeitsbaum. So landen nur committete Stände auf dem Server.
set -euo pipefail

unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX

REPO=$(git -C "$(dirname "$0")/.." rev-parse --show-toplevel)
COMMIT=$(git -C "$REPO" rev-parse "${1:-HEAD}")
BAUM="$HOME/Library/Caches/codelia-deploy"
SPERRE="$REPO/.cache/deploy.sperre"
SEITE="https://codelia.lukaskoehl.de/"

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v npm >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh"
fi

echo "=== $(date '+%Y-%m-%d %H:%M:%S')  ${COMMIT:0:7}  $(git -C "$REPO" log -1 --format=%s "$COMMIT")"

if [[ ! -f "$REPO/.deploy.env" ]]; then
  echo "FEHLER: Keine .deploy.env. Vorlage: .deploy.env.beispiel" >&2
  exit 1
fi
source "$REPO/.deploy.env"
: "${DEPLOY_ZIEL:?DEPLOY_ZIEL fehlt in .deploy.env}"
DEPLOY_PORT=${DEPLOY_PORT:-22}
[[ "$DEPLOY_ZIEL" == *:*/ ]] || { echo "FEHLER: DEPLOY_ZIEL muss die Form benutzer@host:/pfad/ haben (Schrägstrich am Ende)." >&2; exit 1; }
ZIEL_HOST=${DEPLOY_ZIEL%%:*}
ZIEL_PFAD=${DEPLOY_ZIEL#*:}
SSH="ssh -p $DEPLOY_PORT -o BatchMode=yes"

# Nur ein Lauf gleichzeitig
mkdir -p "$REPO/.cache"
if ! mkdir "$SPERRE" 2>/dev/null; then
  echo "FEHLER: Es läuft schon ein Deploy (Sperre $SPERRE)." >&2
  exit 1
fi
trap 'rmdir "$SPERRE"' EXIT

# Arbeitsbaum auf den Commit setzen
if [[ ! -d "$BAUM" ]]; then
  git -C "$REPO" worktree prune
  git -C "$REPO" worktree add --detach "$BAUM" "$COMMIT"
else
  git -C "$BAUM" checkout --quiet --detach --force "$COMMIT"
  git -C "$BAUM" clean -fdq
fi
ln -sfn "$REPO/node_modules" "$BAUM/node_modules"
cd "$BAUM"

# Die Adresse für canonical, Open Graph, robots und sitemap kommt aus dem Standard
# in vite.config.ts. Eine geerbte Umgebungsvariable würde sie überschreiben.
unset CODELIA_SITE_URL

# Prüfungen wie im früheren Workflow. Scheitert eine, wird nichts hochgeladen.
npm run check:blocks
npm run check:hex
npm run check:regressions
npm run build

if ! grep -q "rel=\"canonical\" href=\"$SEITE\"" dist/index.html; then
  echo "FEHLER: dist/index.html trägt nicht die Adresse $SEITE als canonical." >&2
  exit 1
fi
[[ -f dist/index.html && -d dist/assets ]] || { echo "FEHLER: dist/ unvollständig." >&2; exit 1; }

RSYNC=(rsync -rlpt --checksum -e "$SSH")

# Reihenfolge wie im früheren Workflow. Ein Vite-Build hat Dateinamen mit
# Inhaltshash; index.html darf erst auf dem Server liegen, wenn alles, was sie
# lädt, schon da ist.
# 1. Neue Assets ergänzen, nichts löschen: Offene Seiten laden ältere
#    Firmware-Dateien aus assets/ noch nach.
echo "--- 1/3 assets/ (ohne Löschen)"
"${RSYNC[@]}" dist/assets/ "$DEPLOY_ZIEL"assets/
# 2. Alles außer assets/ und index.html (Service Worker, Manifest, Icons ...)
echo "--- 2/3 Service Worker, Manifest, Icons"
"${RSYNC[@]}" --exclude 'assets/' --exclude 'index.html' dist/ "$DEPLOY_ZIEL"
# 3. index.html als Letztes: Sie schaltet den neuen Stand frei.
echo "--- 3/3 index.html"
"${RSYNC[@]}" dist/index.html "$DEPLOY_ZIEL"index.html

# Jede Datei aus dist/ muss auf dem Server inhaltlich gleich sein.
echo "--- Prüfsummen vergleichen"
if ! (cd dist && find . -type f -print0 | sort -z | xargs -0 shasum -a 256) \
    | $=SSH "$ZIEL_HOST" "cd '$ZIEL_PFAD' && sha256sum -c --quiet"; then
  echo "FEHLER: Dateien auf dem Server weichen von dist/ ab." >&2
  exit 1
fi

echo "Fertig: ${COMMIT:0:7} liegt auf $ZIEL_HOST und stimmt Datei für Datei mit dem Build überein."

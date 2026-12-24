#!/bin/bash
# Publica web/ en gh-pages, encima de lo que haya (GitHub añade commits propios al tocar el dominio).
# Cada fichero propio se pide con ?v=<commit>: así un móvil no mezcla la página nueva con estilos o código viejos en caché.
set -e; cd "$(dirname "$0")"
git diff --quiet HEAD -- web || { echo "Hay cambios sin commit en web/"; exit 1; }
v=$(git rev-parse --short HEAD); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git archive HEAD web | tar x -C "$T"
sed -i '' -E "s#(estilo\.css|app\.js|sns\.svg)\"#\1?v=$v\"#g" "$T/web/index.html"
sed -i '' -E "s#(\./(surco|musica)\.js)'#\1?v=$v'#g; s#'ejemplo\.wav'#'ejemplo.wav?v=$v'#" "$T/web/app.js"
git fetch -q origin gh-pages
export GIT_INDEX_FILE="$T/indice"
git --work-tree="$T/web" add -A -f .
c=$(git commit-tree "$(git write-tree)" -p FETCH_HEAD -m "Publica $v")
git push -q origin "$c:refs/heads/gh-pages" && echo "Publicado $v"
